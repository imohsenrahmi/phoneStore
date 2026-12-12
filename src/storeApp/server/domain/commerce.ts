export type CouponPolicy = {
    discountType: 'PERCENT' | 'AMOUNT';
    discountValue: number;
    minOrder: number;
    maxDiscount: number | null;
    usageLimit: number | null;
    usedCount: number;
    startsAt: string | null;
    expiresAt: string | null;
    active: boolean;
};
export function normalizeIranianPhone(value: string): string {
    const latin = value.replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
    return latin.replace(/\D/g, '').replace(/^0098/, '0').replace(/^98/, '0');
}
export function calculateCouponDiscount(coupon: CouponPolicy, subtotal: number, now = new Date()): number {
    if (!coupon.active)
        throw new Error('کد تخفیف غیرفعال است.');
    if (!Number.isSafeInteger(subtotal) || subtotal < 0)
        throw new Error('مبلغ سفارش معتبر نیست.');
    const current = now.toISOString();
    if ((coupon.startsAt && coupon.startsAt > current) || (coupon.expiresAt && coupon.expiresAt < current))
        throw new Error('مهلت استفاده از این کد تخفیف تمام شده است.');
    if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit)
        throw new Error('ظرفیت استفاده از این کد تخفیف تکمیل شده است.');
    if (subtotal < coupon.minOrder)
        throw new Error(`حداقل مبلغ سفارش برای این کد ${coupon.minOrder.toLocaleString('fa-IR')} تومان است.`);
    const raw = coupon.discountType === 'PERCENT' ? Math.floor(subtotal * coupon.discountValue / 100) : coupon.discountValue;
    return Math.min(subtotal, coupon.maxDiscount === null ? raw : Math.min(raw, coupon.maxDiscount));
}
export function calculateShippingFee(subtotal: number, fee: number, freeThreshold: number): number {
    return freeThreshold > 0 && subtotal >= freeThreshold ? 0 : Math.max(0, fee);
}
export function calculateOrderTotal(subtotal: number, discount: number, shippingFee: number, tax = 0): number {
    return Math.max(0, subtotal - discount) + Math.max(0, shippingFee) + Math.max(0, tax);
}

