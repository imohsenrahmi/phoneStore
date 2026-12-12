import { db } from '../db.js';
import { calculateStockAfterDeduction, DomainError } from '../domain/rules.js';
import { audit, newId } from '../utils.js';

type Actor = { id: string; role: 'OWNER' | 'TECHNICIAN' | 'CASHIER' };
type PartRow = {
  id: string; sku: string; name: string; category: string | null; brandCompatibility: string | null;
  costPrice: number; sellPrice: number; stock: number; minStock: number; supplierId: string | null;
  supplierName: string | null; active: number; lowStock: number;
};

export function listParts(): PartRow[] {
  return db.prepare(`SELECT p.id, p.sku, p.name, p.category, p.brand_compatibility AS brandCompatibility,
    p.cost_price AS costPrice, p.sell_price AS sellPrice, p.stock, p.min_stock AS minStock,
    p.supplier_id AS supplierId, s.name AS supplierName, p.active,
    CASE WHEN p.stock <= p.min_stock THEN 1 ELSE 0 END AS lowStock
    FROM parts p LEFT JOIN suppliers s ON s.id=p.supplier_id WHERE p.active=1 ORDER BY lowStock DESC, p.name COLLATE NOCASE`).all() as PartRow[];
}

export function createPart(actor: Actor, input: {
  sku: string; name: string; category?: string; brandCompatibility?: string; costPrice: number; sellPrice: number; minStock: number; supplierId?: string | null;
}) {
  const id = newId();
  db.prepare(`INSERT INTO parts (id, sku, name, category, brand_compatibility, cost_price, sell_price, min_stock, supplier_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(id, input.sku.trim(), input.name.trim(), input.category || null,
      input.brandCompatibility || null, input.costPrice, input.sellPrice, input.minStock, input.supplierId || null);
  audit(actor.id, 'PART_CREATED', 'part', id, { sku: input.sku });
  return { id };
}

export function updatePart(actor: Actor, partId: string, values: Partial<{
  sku: string; name: string; category: string; brandCompatibility: string; costPrice: number; sellPrice: number; minStock: number; supplierId: string | null;
}>) {
  const mapping: Record<string, string> = {
    sku: 'sku', name: 'name', category: 'category', brandCompatibility: 'brand_compatibility', costPrice: 'cost_price',
    sellPrice: 'sell_price', minStock: 'min_stock', supplierId: 'supplier_id',
  };
  const assignments: string[] = [];
  const params: Array<string | number | null> = [];
  Object.entries(values).forEach(([key, value]) => {
    const column = mapping[key];
    if (!column) return;
    assignments.push(`${column}=?`);
    params.push(value === '' ? null : value as string | number | null);
  });
  if (!assignments.length) return;
  assignments.push('updated_at=CURRENT_TIMESTAMP');
  params.push(partId);
  const result = db.prepare(`UPDATE parts SET ${assignments.join(', ')} WHERE id=? AND active=1`).run(...params);
  if (!result.changes) throw new DomainError('قطعه پیدا نشد.', 404, 'PART_NOT_FOUND');
  audit(actor.id, 'PART_UPDATED', 'part', partId, values);
}

export function receiveStock(actor: Actor, input: { partId: string; quantity: number; unitCost: number; note?: string }) {
  const receive = db.transaction(() => {
    const part = db.prepare('SELECT stock, name FROM parts WHERE id=? AND active=1').get(input.partId) as { stock: number; name: string } | undefined;
    if (!part) throw new DomainError('قطعه پیدا نشد.', 404, 'PART_NOT_FOUND');
    const balance = part.stock + input.quantity;
    if (!Number.isSafeInteger(balance)) throw new DomainError('موجودی نهایی از محدوده مجاز بیشتر است.');
    db.prepare('UPDATE parts SET stock=?, cost_price=?, updated_at=CURRENT_TIMESTAMP WHERE id=?').run(balance, input.unitCost, input.partId);
    db.prepare(`INSERT INTO stock_movements (id, part_id, movement_type, quantity, balance_after, unit_cost, source_type, note, created_by)
      VALUES (?, ?, 'PURCHASE', ?, ?, ?, 'RECEIPT', ?, ?)`).run(newId(), input.partId, input.quantity, balance, input.unitCost, input.note || null, actor.id);
    audit(actor.id, 'STOCK_RECEIVED', 'part', input.partId, { quantity: input.quantity, balance });
    return { partName: part.name, balance };
  });
  return receive();
}

export function addPartToTicket(actor: Actor, ticketId: string, input: { partId: string; quantity: number }) {
  const consume = db.transaction(() => {
    const ticket = db.prepare('SELECT status, assigned_to FROM tickets WHERE id=?').get(ticketId) as { status: string; assigned_to: string | null } | undefined;
    if (!ticket) throw new DomainError('تعمیر پیدا نشد.', 404, 'TICKET_NOT_FOUND');
    if (actor.role === 'TECHNICIAN' && ticket.assigned_to !== actor.id) throw new DomainError('فقط برای تعمیرهای واگذارشده به شما امکان مصرف قطعه وجود دارد.', 403, 'FORBIDDEN');
    if (!['DIAGNOSING', 'AWAITING_PARTS', 'IN_REPAIR'].includes(ticket.status)) {
      throw new DomainError('مصرف قطعه فقط هنگام عیب‌یابی یا تعمیر مجاز است.', 409, 'TICKET_NOT_ACTIVE');
    }
    const part = db.prepare('SELECT id, name, stock, sell_price AS sellPrice FROM parts WHERE id=? AND active=1').get(input.partId) as
      { id: string; name: string; stock: number; sellPrice: number } | undefined;
    if (!part) throw new DomainError('قطعه پیدا نشد.', 404, 'PART_NOT_FOUND');
    const balance = calculateStockAfterDeduction(part.stock, input.quantity);
    const total = part.sellPrice * input.quantity;
    if (!Number.isSafeInteger(total)) throw new DomainError('مبلغ قطعات از محدوده مجاز بیشتر است.');
    db.prepare('UPDATE parts SET stock=?, updated_at=CURRENT_TIMESTAMP WHERE id=?').run(balance, part.id);
    db.prepare(`INSERT INTO ticket_parts (id, ticket_id, part_id, quantity, unit_price, total, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(newId(), ticketId, part.id, input.quantity, part.sellPrice, total, actor.id);
    db.prepare(`INSERT INTO stock_movements (id, part_id, movement_type, quantity, balance_after, source_type, source_id, note, created_by)
      VALUES (?, ?, 'TICKET_USAGE', ?, ?, 'TICKET', ?, ?, ?)`).run(newId(), part.id, input.quantity, balance, ticketId, `مصرف در تعمیر ${ticketId}`, actor.id);
    audit(actor.id, 'PART_USED_ON_TICKET', 'ticket', ticketId, { partId: part.id, quantity: input.quantity, balance });
    return { partName: part.name, quantity: input.quantity, balance, total };
  });
  return consume();
}

export function listSuppliers() {
  return db.prepare(`SELECT s.id, s.name, s.contact_name AS contactName, s.phone, s.email, s.address, s.notes,
    COUNT(p.id) AS partCount FROM suppliers s LEFT JOIN parts p ON p.supplier_id=s.id AND p.active=1
    WHERE s.active=1 GROUP BY s.id ORDER BY s.name COLLATE NOCASE`).all();
}

export function createSupplier(actor: Actor, input: { name: string; contactName?: string; phone?: string; email?: string; address?: string; notes?: string }) {
  const id = newId();
  db.prepare(`INSERT INTO suppliers (id, name, contact_name, phone, email, address, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(id, input.name, input.contactName || null, input.phone || null, input.email || null, input.address || null, input.notes || null);
  audit(actor.id, 'SUPPLIER_CREATED', 'supplier', id);
  return { id };
}

export function listStockMovements(limit = 60) {
  return db.prepare(`SELECT sm.id, sm.movement_type AS type, sm.quantity, sm.balance_after AS balanceAfter,
    sm.unit_cost AS unitCost, sm.note, sm.created_at AS createdAt, p.name AS partName, p.sku, u.name AS actorName
    FROM stock_movements sm JOIN parts p ON p.id=sm.part_id JOIN users u ON u.id=sm.created_by
    ORDER BY sm.created_at DESC LIMIT ?`).all(Math.max(1, Math.min(limit, 100)));
}
