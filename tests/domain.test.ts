import { describe, expect, it } from 'vitest';
import { brandsFor, modelsFor } from '../src/lib/device-catalog.js';
import {
  assertTicketTransition,
  calculateInvoice,
  calculateInvoiceStatus,
  calculateStockAfterDeduction,
  normalizeIranianPhone,
  DomainError,
} from '../src/server/domain/rules.js';

describe('repair ticket status rules', () => {
  it('allows only the declared next step in the repair workflow', () => {
    expect(() => assertTicketTransition('RECEIVED', 'DIAGNOSING')).not.toThrow();
    expect(() => assertTicketTransition('DIAGNOSING', 'AWAITING_PARTS')).not.toThrow();
    expect(() => assertTicketTransition('AWAITING_PARTS', 'IN_REPAIR')).not.toThrow();
    expect(() => assertTicketTransition('IN_REPAIR', 'READY')).not.toThrow();
    expect(() => assertTicketTransition('READY', 'DELIVERED')).not.toThrow();
  });

  it('rejects skipping diagnosis and reopening a delivered repair', () => {
    expect(() => assertTicketTransition('RECEIVED', 'READY')).toThrow(DomainError);
    expect(() => assertTicketTransition('DELIVERED', 'IN_REPAIR')).toThrow(DomainError);
    expect(() => assertTicketTransition('CANCELED', 'DIAGNOSING')).toThrow(DomainError);
  });

  it('allows a quality-control return from ready to repair', () => {
    expect(() => assertTicketTransition('READY', 'IN_REPAIR')).not.toThrow();
  });
});

describe('invoice calculations', () => {
  it('calculates labor, parts, tax and totals using integer currency units', () => {
    expect(calculateInvoice({
      laborAmount: 10_000,
      parts: [{ quantity: 2, unitPrice: 5_000 }],
      taxRate: 10,
    })).toEqual({ subtotal: 20_000, discount: 0, taxable: 20_000, taxAmount: 2_000, total: 22_000 });
  });

  it('keeps the payment state consistent for partial and full payment', () => {
    expect(calculateInvoiceStatus(22_000, 0)).toBe('UNPAID');
    expect(calculateInvoiceStatus(22_000, 8_000)).toBe('PARTIAL');
    expect(calculateInvoiceStatus(22_000, 22_000)).toBe('PAID');
    expect(calculateInvoiceStatus(0, 0)).toBe('PAID');
  });
});

describe('inventory deduction', () => {
  it('returns the remaining balance after part usage', () => {
    expect(calculateStockAfterDeduction(10, 3)).toBe(7);
  });

  it('prevents stock from becoming negative', () => {
    expect(() => calculateStockAfterDeduction(2, 3)).toThrow(DomainError);
    expect(() => calculateStockAfterDeduction(0, 1)).toThrow(DomainError);
  });
});


describe('Iranian mobile normalization', () => {
  it('normalizes Persian and Arabic digits before validation', () => {
    expect(normalizeIranianPhone('۰۹۱۲ ۳۴۵ ۶۷۸۹')).toBe('09123456789');
    expect(normalizeIranianPhone('٠٩١٢٣٤٥٦٧٨٩')).toBe('09123456789');
  });
});

describe('device selection catalog', () => {
  it('offers brand-dependent models for mobile and tablet devices', () => {
    expect(brandsFor('MOBILE').some((brand) => brand.value === 'Samsung')).toBe(true);
    expect(modelsFor('MOBILE', 'Apple')).toContain('iPhone 17');
    expect(modelsFor('MOBILE', 'Samsung')).toContain('Galaxy S26 Ultra');
    expect(modelsFor('TABLET', 'Apple')).toContain('iPad Pro 13-inch (M4)');
  });

  it('keeps a manual fallback for unlisted brands and models', () => {
    expect(brandsFor('OTHER')).toHaveLength(1);
    expect(modelsFor('OTHER', 'Other')).toEqual([]);
  });
});
