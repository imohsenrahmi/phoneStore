export const TICKET_STATUSES = [
  'RECEIVED', 'DIAGNOSING', 'AWAITING_PARTS', 'IN_REPAIR', 'READY', 'DELIVERED', 'CANCELED',
] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

const transitions: Record<TicketStatus, readonly TicketStatus[]> = {
  RECEIVED: ['DIAGNOSING', 'CANCELED'],
  DIAGNOSING: ['AWAITING_PARTS', 'IN_REPAIR', 'CANCELED'],
  AWAITING_PARTS: ['IN_REPAIR', 'CANCELED'],
  IN_REPAIR: ['AWAITING_PARTS', 'READY', 'CANCELED'],
  READY: ['IN_REPAIR', 'DELIVERED'],
  DELIVERED: [],
  CANCELED: [],
};

export class DomainError extends Error {
  constructor(message: string, readonly statusCode = 400, readonly code = 'BUSINESS_RULE') {
    super(message);
    this.name = 'DomainError';
  }
}

export function assertTicketTransition(current: TicketStatus, next: TicketStatus): void {
  if (!TICKET_STATUSES.includes(next) || !transitions[current].includes(next)) {
    throw new DomainError(`تغییر وضعیت از ${current} به ${next} مجاز نیست.`, 409, 'INVALID_STATUS_TRANSITION');
  }
}

export function calculateInvoice(input: {
  laborAmount: number;
  parts: Array<{ quantity: number; unitPrice: number }>;
  discount?: number;
  taxRate: number;
}): { subtotal: number; discount: number; taxable: number; taxAmount: number; total: number } {
  const labor = Math.max(0, Math.round(input.laborAmount));
  const partsTotal = input.parts.reduce((sum, part) => {
    if (!Number.isInteger(part.quantity) || part.quantity <= 0 || !Number.isFinite(part.unitPrice) || part.unitPrice < 0) {
      throw new DomainError('اقلام فاکتور معتبر نیستند.');
    }
    const next = sum + part.quantity * Math.round(part.unitPrice);
    if (!Number.isSafeInteger(next)) throw new DomainError('مبلغ اقلام فاکتور از محدوده مجاز بیشتر است.');
    return next;
  }, 0);
  const subtotal = labor + partsTotal;
  if (!Number.isSafeInteger(subtotal)) throw new DomainError('مبلغ فاکتور از محدوده مجاز بیشتر است.');
  const discount = Math.round(input.discount ?? 0);
  if (discount < 0 || discount > subtotal) throw new DomainError('تخفیف باید بین صفر و مبلغ فاکتور باشد.');
  if (!Number.isFinite(input.taxRate) || input.taxRate < 0 || input.taxRate > 100) throw new DomainError('نرخ مالیات معتبر نیست.');
  const taxable = subtotal - discount;
  const taxAmount = Math.round(taxable * input.taxRate / 100);
  return { subtotal, discount, taxable, taxAmount, total: taxable + taxAmount };
}

export function calculateStockAfterDeduction(currentStock: number, quantity: number): number {
  if (!Number.isInteger(quantity) || quantity <= 0) throw new DomainError('تعداد مصرف باید یک عدد صحیح مثبت باشد.');
  if (!Number.isInteger(currentStock) || currentStock < 0) throw new DomainError('موجودی فعلی معتبر نیست.');
  if (quantity > currentStock) throw new DomainError('موجودی کافی نیست؛ امکان ثبت مصرف وجود ندارد.', 409, 'INSUFFICIENT_STOCK');
  return currentStock - quantity;
}

export function normalizeIranianPhone(value: string): string {
  const persian = '۰۱۲۳۴۵۶۷۸۹';
  const arabic = '٠١٢٣٤٥٦٧٨٩';
  const normalizedDigits = value
    .replace(/[۰-۹]/g, (digit) => String(persian.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(arabic.indexOf(digit)));
  return normalizedDigits.replace(/[\s()-]/g, '');
}

export function isValidIranianMobile(value: string): boolean {
  return /^09\d{9}$/.test(normalizeIranianPhone(value));
}

export function calculateInvoiceStatus(total: number, paidAmount: number): 'UNPAID' | 'PARTIAL' | 'PAID' {
  if (total === 0 || paidAmount >= total) return 'PAID';
  if (paidAmount <= 0) return 'UNPAID';
  return 'PARTIAL';
}
