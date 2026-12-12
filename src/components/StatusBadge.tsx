import type { TicketStatus } from '../lib/types';

const labels: Record<TicketStatus, string> = {
  RECEIVED: 'دریافت‌شده', DIAGNOSING: 'عیب‌یابی', AWAITING_PARTS: 'منتظر قطعه',
  IN_REPAIR: 'در حال تعمیر', READY: 'آماده تحویل', DELIVERED: 'تحویل‌شده', CANCELED: 'لغوشده',
};
export function StatusBadge({ status }: { status: TicketStatus }) {
  return <span className={`ax-status-badge ax-status-badge--${status.toLowerCase()}`}><i/>{labels[status]}</span>;
}
