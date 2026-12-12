import { db } from '../db.js';
import { calculateInvoice, calculateInvoiceStatus, DomainError, type TicketStatus } from '../domain/rules.js';
import { audit, newId, newInvoiceNumber, parseSetting } from '../utils.js';
import { dispatchNotification } from './notifications.js';
import { platformAudit } from '../../shared/core.js';
import { recordLedgerEntry, awardLoyaltyPoints, notify, storeAccountIdForRepairCustomer } from '../../shared/services.js';

type Actor = { id: string; role: 'OWNER' | 'TECHNICIAN' | 'CASHIER' };
type ShopProfile = { taxRate: number; warrantyMonths: number };

export function deliverTicket(actor: Actor, ticketId: string, options: { warrantyMonths?: number; warrantyNotes?: string }) {
  const deliver = db.transaction(() => {
    const ticket = db.prepare(`SELECT t.id, t.ticket_no AS ticketNo, t.status, t.labor_amount AS laborAmount,
      t.customer_id AS customerId, c.phone AS customerPhone
      FROM tickets t JOIN customers c ON c.id=t.customer_id WHERE t.id=?`).get(ticketId) as
      { id: string; ticketNo: string; status: TicketStatus; laborAmount: number; customerId: string; customerPhone: string } | undefined;
    if (!ticket) throw new DomainError('تعمیر پیدا نشد.', 404, 'TICKET_NOT_FOUND');
    if (ticket.status === 'DELIVERED') {
      const invoice = db.prepare('SELECT id, invoice_no AS invoiceNo, total, paid_amount AS paidAmount, status FROM invoices WHERE ticket_id=?').get(ticketId);
      const warranty = db.prepare('SELECT id, expires_at AS expiresAt FROM warranties WHERE ticket_id=?').get(ticketId);
      return { invoice, warranty, alreadyDelivered: true, ticketNo: ticket.ticketNo, customerPhone: ticket.customerPhone };
    }
    if (ticket.status !== 'READY') throw new DomainError('فقط تعمیر آماده تحویل قابل تحویل نهایی است.', 409, 'TICKET_NOT_READY');
    const existing = db.prepare('SELECT id FROM invoices WHERE ticket_id=?').get(ticketId) as { id: string } | undefined;
    let invoiceId = existing?.id;
    if (!invoiceId) {
      const settings = parseSetting<ShopProfile>('profile', { taxRate: 0, warrantyMonths: 0 });
      const parts = db.prepare('SELECT quantity, unit_price AS unitPrice, total FROM ticket_parts WHERE ticket_id=?').all(ticketId) as Array<{ quantity: number; unitPrice: number; total: number }>;
      const calculated = calculateInvoice({ laborAmount: ticket.laborAmount, parts, taxRate: settings.taxRate });
      invoiceId = newId();
      const invoiceNo = newInvoiceNumber();
      db.prepare(`INSERT INTO invoices (id, invoice_no, ticket_id, customer_id, subtotal, discount, tax_rate, tax_amount, total, paid_amount, status, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`)
        .run(invoiceId, invoiceNo, ticketId, ticket.customerId, calculated.subtotal, calculated.discount, settings.taxRate, calculated.taxAmount, calculated.total, calculateInvoiceStatus(calculated.total, 0), actor.id);
      if (ticket.laborAmount > 0) {
        db.prepare(`INSERT INTO invoice_items (id, invoice_id, item_type, description, quantity, unit_price, total)
          VALUES (?, ?, 'LABOR', 'اجرت تعمیر', 1, ?, ?)`).run(newId(), invoiceId, ticket.laborAmount, ticket.laborAmount);
      }
      for (const part of db.prepare(`SELECT p.name, tp.quantity, tp.unit_price AS unitPrice, tp.total
        FROM ticket_parts tp JOIN parts p ON p.id=tp.part_id WHERE tp.ticket_id=?`).all(ticketId) as Array<{ name: string; quantity: number; unitPrice: number; total: number }>) {
        db.prepare(`INSERT INTO invoice_items (id, invoice_id, item_type, description, quantity, unit_price, total)
          VALUES (?, ?, 'PART', ?, ?, ?, ?)`).run(newId(), invoiceId, part.name, part.quantity, part.unitPrice, part.total);
      }
    }

    const warrantyMonths = options.warrantyMonths ?? parseSetting<ShopProfile>('profile', { taxRate: 0, warrantyMonths: 0 }).warrantyMonths;
    let warranty: { id: string; expiresAt: string } | null = null;
    if (warrantyMonths > 0) {
      const starts = new Date();
      const expires = new Date(starts);
      expires.setMonth(expires.getMonth() + warrantyMonths);
      const id = newId();
      db.prepare(`INSERT INTO warranties (id, ticket_id, invoice_id, starts_at, expires_at, duration_months, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?)`).run(id, ticketId, invoiceId, starts.toISOString(), expires.toISOString(), warrantyMonths, options.warrantyNotes || null);
      warranty = { id, expiresAt: expires.toISOString() };
    }
    db.prepare(`UPDATE tickets SET status='DELIVERED', delivered_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(ticketId);
    audit(actor.id, 'TICKET_DELIVERED', 'ticket', ticketId, { invoiceId, warrantyMonths });
    const invoice = db.prepare('SELECT id, invoice_no AS invoiceNo, total, paid_amount AS paidAmount, status FROM invoices WHERE id=?').get(invoiceId);
    return { invoice, warranty, alreadyDelivered: false, ticketNo: ticket.ticketNo, customerPhone: ticket.customerPhone };
  });
  const result = deliver();
  if (!result.alreadyDelivered) void dispatchNotification('ticket.delivered', result.customerPhone, { ticketNo: result.ticketNo, invoice: result.invoice });
  return result;
}

export function listInvoices(limit = 80) {
  return db.prepare(`SELECT i.id, i.invoice_no AS invoiceNo, i.subtotal, i.tax_amount AS taxAmount, i.total,
    i.paid_amount AS paidAmount, i.status, i.created_at AS createdAt, t.ticket_no AS ticketNo,
    c.name AS customerName, c.phone AS customerPhone
    FROM invoices i JOIN tickets t ON t.id=i.ticket_id JOIN customers c ON c.id=i.customer_id
    ORDER BY i.created_at DESC LIMIT ?`).all(Math.max(1, Math.min(limit, 100)));
}

export function getInvoice(invoiceId: string) {
  const invoice = db.prepare(`SELECT i.*, i.invoice_no AS invoiceNo, i.tax_amount AS taxAmount, i.paid_amount AS paidAmount,
    i.tax_rate AS taxRate, i.created_at AS createdAt, t.ticket_no AS ticketNo, c.name AS customerName, c.phone AS customerPhone
    FROM invoices i JOIN tickets t ON t.id=i.ticket_id JOIN customers c ON c.id=i.customer_id WHERE i.id=?`).get(invoiceId) as Record<string, unknown> | undefined;
  if (!invoice) throw new DomainError('فاکتور پیدا نشد.', 404, 'INVOICE_NOT_FOUND');
  const items = db.prepare('SELECT id, item_type AS type, description, quantity, unit_price AS unitPrice, total FROM invoice_items WHERE invoice_id=?').all(invoiceId);
  const payments = db.prepare('SELECT id, amount, method, reference, paid_at AS paidAt FROM payments WHERE invoice_id=? ORDER BY paid_at DESC').all(invoiceId);
  return { ...invoice, items, payments };
}

export function addPayment(actor: Actor, invoiceId: string, input: { amount: number; method: string; reference?: string; note?: string }) {
  const add = db.transaction(() => {
    const invoice = db.prepare(`SELECT total, paid_amount AS paidAmount, status, customer_id AS customerId FROM invoices WHERE id=?`).get(invoiceId) as
      { total: number; paidAmount: number; status: string; customerId: string } | undefined;
    if (!invoice) throw new DomainError('فاکتور پیدا نشد.', 404, 'INVOICE_NOT_FOUND');
    const outstanding = invoice.total - invoice.paidAmount;
    if (input.amount > outstanding) throw new DomainError('مبلغ پرداخت از مانده فاکتور بیشتر است.', 409, 'OVERPAYMENT');
    const paymentId = newId();
    const newPaid = invoice.paidAmount + input.amount;
    const newStatus = calculateInvoiceStatus(invoice.total, newPaid);
    db.prepare(`INSERT INTO payments (id, invoice_id, amount, method, reference, note, received_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(paymentId, invoiceId, input.amount, input.method, input.reference || null, input.note || null, actor.id);
    db.prepare(`UPDATE invoices SET paid_amount=?, status=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .run(newPaid, newStatus, invoiceId);
    audit(actor.id, 'PAYMENT_RECEIVED', 'invoice', invoiceId, { amount: input.amount, method: input.method, paymentId });
    // Central financial ledger entry for the Repair business unit.
    recordLedgerEntry({
      direction: 'INCOME',
      businessUnit: 'REPAIR',
      amount: input.amount,
      method: input.method === 'CASH' ? 'CASH' : input.method === 'CARD' ? 'CARD' : 'TRANSFER',
      sourceType: 'REPAIR_PAYMENT',
      sourceId: invoiceId,
      reference: input.reference ?? `repair-invoice:${invoiceId}:${paymentId}`,
      idempotencyKey: `repair-payment:${paymentId}`,
      description: 'دریافت وجه فاکتور تعمیر',
      actorId: actor.id,
      actorName: actor.id,
    });
    // Loyalty points are granted once per invoice, when it is fully settled.
    if (newStatus === 'PAID') {
      const accountId = storeAccountIdForRepairCustomer(invoice.customerId);
      if (accountId) {
        awardLoyaltyPoints({
          customerAccountId: accountId,
          storeCustomerId: invoice.customerId,
          paidAmount: invoice.total,
          sourceType: 'REPAIR_INVOICE',
          sourceId: invoiceId,
          description: 'امتیاز تسویه فاکتور تعمیر',
        });
        notify({
          audience: 'CUSTOMER', customerAccountId: accountId, module: 'REPAIR', category: 'FINANCE',
          title: 'فاکتور تعمیر تسویه شد', body: 'پرداخت شما کامل شد. در صورت داشتن شرایط، امتیاز وفاداری اعتبار گرفت.',
          link: '/shop/account?tab=repairs',
        });
      }
    }
    const info = db.prepare(`SELECT i.invoice_no AS invoiceNo, t.ticket_no AS ticketNo, c.phone AS customerPhone
      FROM invoices i JOIN tickets t ON t.id=i.ticket_id JOIN customers c ON c.id=i.customer_id WHERE i.id=?`).get(invoiceId) as
      { invoiceNo: string; ticketNo: string; customerPhone: string };
    return { paymentId, paidAmount: newPaid, outstanding: invoice.total - newPaid, ...info };
  });
  const result = add();
  platformAudit(actor.id, 'REPAIR_PAYMENT_RECORDED', 'invoice', invoiceId, { amount: input.amount, method: input.method }, { module: 'REPAIR' });
  void dispatchNotification('invoice.payment_received', result.customerPhone, { invoiceNo: result.invoiceNo, ticketNo: result.ticketNo, amount: input.amount });
  return result;
}

export function listWarranties() {
  return db.prepare(`SELECT w.id, w.starts_at AS startsAt, w.expires_at AS expiresAt, w.duration_months AS durationMonths,
    t.ticket_no AS ticketNo, c.name AS customerName, c.phone AS customerPhone, d.brand, d.model
    FROM warranties w JOIN tickets t ON t.id=w.ticket_id JOIN customers c ON c.id=t.customer_id
    JOIN devices d ON d.id=t.device_id ORDER BY w.expires_at`).all();
}
