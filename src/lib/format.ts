export const numberFormat = new Intl.NumberFormat('fa-IR');
export function formatNumber(value: number): string { return numberFormat.format(value); }
export function formatMoney(value: number, currency?: 'IRR' | 'IRT'): string {
  const selected = currency ?? (typeof document !== 'undefined' && document.documentElement.dataset.currency === 'IRT' ? 'IRT' : 'IRR');
  const amount = selected === 'IRT' ? value / 10 : value;
  return `${formatNumber(Math.round(amount))} ${selected === 'IRT' ? 'تومان' : 'ریال'}`;
}
export function formatDate(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(date);
}
export function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('');
}

const persianDigits = '۰۱۲۳۴۵۶۷۸۹';
const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
export function normalizeIranianMobile(value: string): string {
  return value
    .replace(/[۰-۹]/g, (digit) => String(persianDigits.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(arabicDigits.indexOf(digit)))
    .replace(/[\s()-]/g, '');
}
export function isValidIranianMobile(value: string): boolean {
  return /^09\d{9}$/.test(normalizeIranianMobile(value));
}
