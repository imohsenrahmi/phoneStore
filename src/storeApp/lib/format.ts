export const money = (value: number) => new Intl.NumberFormat('fa-IR').format(Math.max(0, Math.round(value))) + ' تومان';
export const shortDate = (value: string) => new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(value));
export const statusText: Record<string, string> = { PENDING: 'در انتظار تأیید', CONFIRMED: 'تأیید شده', PROCESSING: 'در حال آماده‌سازی', SHIPPED: 'ارسال شده', DELIVERED: 'تحویل شده', CANCELED: 'لغو شده', RETURNED: 'مرجوع شده', UNPAID: 'پرداخت‌نشده', PAID: 'پرداخت‌شده', REFUNDED: 'بازپرداخت‌شده', FAILED: 'ناموفق' };

