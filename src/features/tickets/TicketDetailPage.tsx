import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Camera, Check, Clock, Package, Plus, Receipt, ShieldCheck, Smartphone, UserRound, Wrench } from 'lucide-react';
import { BottomSheet } from '../../components/BottomSheet';
import { Field, Input, Select, Textarea } from '../../components/Field';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { api } from '../../lib/api';
import { formatDate, formatMoney, formatNumber } from '../../lib/format';
import type { TicketStatus, Part } from '../../lib/types';
import { useUIStore } from '../../stores/ui-store';
import { useAuth } from '../../lib/auth';

interface TicketDetails {
  id: string; ticketNo: string; status: TicketStatus; priority: string; fault: string; description?: string; diagnosis?: string;
  intake_condition?: string; accessories?: string; labor_amount: number; receivedAt: string; deliveredAt?: string;
  customerName: string; customerPhone: string; deviceType: string; brand: string; model: string; imei?: string; serialNumber?: string;
  technicianName?: string; parts: Array<{ id: string; sku: string; name: string; quantity: number; unitPrice?: number; total?: number }>;
  photos: Array<{ id: string; fileName: string; mimeType: string }>;
  invoice?: { id: string; invoiceNo: string; total: number; paidAmount: number; status: string } | null;
  warranty?: { id: string; expiresAt: string; durationMonths: number } | null;
}

const nextStatuses: Partial<Record<TicketStatus, TicketStatus[]>> = {
  RECEIVED: ['DIAGNOSING', 'CANCELED'], DIAGNOSING: ['AWAITING_PARTS', 'IN_REPAIR', 'CANCELED'],
  AWAITING_PARTS: ['IN_REPAIR', 'CANCELED'], IN_REPAIR: ['AWAITING_PARTS', 'READY', 'CANCELED'], READY: ['IN_REPAIR'],
};
const statusLabels: Record<TicketStatus, string> = { RECEIVED: 'دریافت‌شده', DIAGNOSING: 'در حال عیب‌یابی', AWAITING_PARTS: 'منتظر قطعه', IN_REPAIR: 'در حال تعمیر', READY: 'آماده تحویل', DELIVERED: 'تحویل‌شده', CANCELED: 'لغوشده' };

export function TicketDetailPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const notify = useUIStore((state) => state.notify);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [partSheet, setPartSheet] = useState(false);
  const [warrantyMonths, setWarrantyMonths] = useState('0');
  const { data, isLoading, error } = useQuery({ queryKey: ['ticket', id], queryFn: () => api.get<{ ticket: TicketDetails }>(`/tickets/${id}`) });
  const ticket = data?.ticket;
  const statusMutation = useMutation({ mutationFn: (status: TicketStatus) => api.patch(`/tickets/${id}/status`, { status }), onSuccess: async () => {
    notify('وضعیت تعمیر به‌روزرسانی شد.'); await queryClient.invalidateQueries({ queryKey: ['ticket', id] }); await queryClient.invalidateQueries({ queryKey: ['tickets'] }); await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  }, onError: (e) => notify(e instanceof Error ? e.message : 'تغییر وضعیت ناموفق بود.', 'error') });
  const deliveryMutation = useMutation({ mutationFn: () => api.post<{ invoice?: { invoiceNo: string } }>(`/tickets/${id}/deliver`, { warrantyMonths: Number(warrantyMonths) }), onSuccess: async (result) => {
    notify(result.invoice ? `تحویل ثبت شد؛ فاکتور ${result.invoice.invoiceNo} ایجاد شد.` : 'تحویل ثبت شد.'); await queryClient.invalidateQueries({ queryKey: ['ticket', id] }); await queryClient.invalidateQueries({ queryKey: ['tickets'] }); await queryClient.invalidateQueries({ queryKey: ['invoices'] }); await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  }, onError: (e) => notify(e instanceof Error ? e.message : 'ثبت تحویل ناموفق بود.', 'error') });
  const canSetFinancials = user?.role === 'OWNER' || user?.role === 'CASHIER';

  if (isLoading) return <div className="ax-page-container"><div className="ax-skeleton-block ax-skeleton-block--large"/></div>;
  if (error || !ticket) return <div className="ax-page-container"><div className="ax-inline-alert ax-inline-alert--error">پرونده تعمیر دریافت نشد. <button onClick={() => navigate(-1)}>بازگشت</button></div></div>;

  return <div className="ax-page-container ax-ticket-detail-page">
    <PageHeader eyebrow="پرونده تعمیر" title={<bdi dir="ltr">{ticket.ticketNo}</bdi>} description={`${ticket.brand} ${ticket.model} · ${ticket.customerName}`} action={<StatusBadge status={ticket.status}/>}/>
    <div className="ax-ticket-detail-workbench"><img src="/images/repair-workbench.webp" alt="نمونه‌ای از میز کار و ابزار تعمیر"/><div><b>محیط کار تعمیرات</b><small>تصویر مفهومی؛ تصاویر واقعی این پرونده در بخش مستندات ثبت می‌شوند.</small></div></div>
    <div className="ax-detail-layout">
      <div className="ax-detail-main-column">
        <section className="ax-surface-card ax-detail-device-card">
          <div className="ax-detail-device-visual"><Smartphone size={34}/></div>
          <div className="ax-detail-device-info"><span className="ax-eyebrow">دستگاه پذیرش‌شده</span><h2>{ticket.brand} {ticket.model}</h2><p>{ticket.deviceType === 'MOBILE' ? 'موبایل' : ticket.deviceType === 'TABLET' ? 'تبلت' : ticket.deviceType === 'WATCH' ? 'ساعت هوشمند' : 'دستگاه دیگر'}</p>
            <div className="ax-device-identifiers">{ticket.imei && <span>شناسه IMEI <bdi dir="ltr">{ticket.imei}</bdi></span>}{ticket.serialNumber && <span>شماره سریال <bdi dir="ltr">{ticket.serialNumber}</bdi></span>}</div>
          </div>
        </section>

        <section className="ax-surface-card ax-detail-section">
          <div className="ax-section-title-row"><div><span className="ax-eyebrow">گردش کار</span><h2>وضعیت تعمیر</h2></div><Clock size={18} className="ax-muted-icon"/></div>
          <div className="ax-workflow-track">{(['RECEIVED','DIAGNOSING','AWAITING_PARTS','IN_REPAIR','READY','DELIVERED'] as TicketStatus[]).map((status, index) => {
            const activeIndex = ['RECEIVED','DIAGNOSING','AWAITING_PARTS','IN_REPAIR','READY','DELIVERED'].indexOf(ticket.status);
            const done = ticket.status === 'DELIVERED' || (ticket.status !== 'CANCELED' && activeIndex >= index);
            return <div className={`ax-workflow-step${done ? ' ax-is-done' : ''}${ticket.status === status ? ' ax-is-current' : ''}`} key={status}><span>{done ? <Check size={13}/> : formatNumber(index + 1)}</span><small>{statusLabels[status]}</small></div>;
          })}</div>
          {ticket.status === 'CANCELED' && <div className="ax-inline-alert ax-inline-alert--error">این پرونده لغو شده است.</div>}
          {!!nextStatuses[ticket.status]?.length && <div className="ax-status-actions">{nextStatuses[ticket.status]!.map((status) => <button key={status} className={`ax-button ${status === 'CANCELED' ? 'ax-button--danger-soft' : 'ax-button--secondary'}`} disabled={statusMutation.isPending} onClick={() => statusMutation.mutate(status)}>{statusLabels[status]}</button>)}</div>}
          {ticket.status === 'READY' && user?.role !== 'TECHNICIAN' && <div className="ax-delivery-panel"><div className="ax-delivery-panel__copy"><b>ثبت تحویل دستگاه</b><p>با ثبت تحویل، فاکتور نهایی به‌صورت خودکار صادر می‌شود.</p></div><Field label="مدت ضمانت (ماه)"><Select value={warrantyMonths} onChange={(e) => setWarrantyMonths(e.target.value)}><option value="0">بدون ضمانت</option>{[1,3,6,9,12].map((v) => <option value={v} key={v}>{formatNumber(v)} ماه</option>)}</Select></Field><button className="ax-button ax-button--primary" disabled={deliveryMutation.isPending} onClick={() => deliveryMutation.mutate()}>{deliveryMutation.isPending ? 'در حال ثبت…' : 'تأیید تحویل و صدور فاکتور'}</button></div>}
        </section>

        <DiagnosisSection ticket={ticket} ticketId={id} canEdit={ticket.status !== 'DELIVERED' && ticket.status !== 'CANCELED'} canSetFinancials={canSetFinancials}/>

        <section className="ax-surface-card ax-detail-section">
          <div className="ax-section-title-row"><div><span className="ax-eyebrow">قطعات مصرفی</span><h2>قطعات استفاده‌شده</h2></div>{['OWNER','TECHNICIAN'].includes(user?.role ?? '') && <button className="ax-button ax-button--secondary ax-button--small" onClick={() => setPartSheet(true)} disabled={['DELIVERED','CANCELED'].includes(ticket.status)}><Plus size={16}/>افزودن قطعه</button>}</div>
          {ticket.parts.length ? <div className="ax-parts-used-list">{ticket.parts.map((part) => <div className="ax-parts-used-row" key={part.id}><Package size={17}/><div><b>{part.name}</b><small dir="ltr">{part.sku} · {formatNumber(part.quantity)} عدد</small></div>{canSetFinancials && <strong>{formatMoney(part.total ?? 0)}</strong>}</div>)}</div> : <p className="ax-muted-copy">هنوز قطعه‌ای برای این تعمیر مصرف نشده است.</p>}
        </section>

        <section className="ax-surface-card ax-detail-section">
          <div className="ax-section-title-row"><div><span className="ax-eyebrow">مستندات</span><h2>تصاویر دستگاه</h2></div><label className="ax-button ax-button--secondary ax-button--small ax-upload-button"><Camera size={16}/>افزودن تصویر<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadPhoto(id, f, notify, queryClient); e.currentTarget.value = ''; }}/></label></div>
          {ticket.photos.length ? <div className="ax-photo-list">{ticket.photos.map((photo) => <a key={photo.id} href={`/api/tickets/${id}/photos/${photo.id}`} target="_blank" rel="noreferrer"><img src={`/api/tickets/${id}/photos/${photo.id}`} alt={photo.fileName}/><small>{photo.fileName}</small></a>)}</div> : <p className="ax-muted-copy">تصویری برای این پرونده ثبت نشده است.</p>}
        </section>
      </div>

      <aside className="ax-detail-side-column">
        <section className="ax-surface-card ax-detail-section ax-customer-detail-card"><div className="ax-section-title-row"><div><span className="ax-eyebrow">اطلاعات تماس</span><h2>مشتری</h2></div><UserRound size={18} className="ax-muted-icon"/></div><b>{ticket.customerName}</b><a className="ax-phone-link" href={`tel:${ticket.customerPhone}`} dir="ltr">{ticket.customerPhone}</a></section>
        <section className="ax-surface-card ax-detail-section"><div className="ax-section-title-row"><div><span className="ax-eyebrow">ثبت و پذیرش</span><h2>جزئیات پرونده</h2></div><ClipboardListIcon/></div><dl className="ax-definition-list"><div><dt>تاریخ پذیرش</dt><dd>{formatDate(ticket.receivedAt)}</dd></div><div><dt>اولویت</dt><dd>{ticket.priority === 'URGENT' ? 'فوری' : ticket.priority === 'HIGH' ? 'بالا' : ticket.priority === 'LOW' ? 'کم' : 'عادی'}</dd></div><div><dt>تعمیرکار</dt><dd>{ticket.technicianName || 'تخصیص داده نشده'}</dd></div><div><dt>لوازم همراه</dt><dd>{ticket.accessories || '—'}</dd></div></dl></section>
        {ticket.invoice && <section className="ax-surface-card ax-invoice-preview"><span className="ax-eyebrow">صورتحساب</span><h2>{ticket.invoice.invoiceNo}</h2><div><span>مبلغ کل</span><b>{formatMoney(ticket.invoice.total)}</b></div><div><span>پرداخت‌شده</span><b>{formatMoney(ticket.invoice.paidAmount)}</b></div><div><span>مانده</span><strong>{formatMoney(ticket.invoice.total-ticket.invoice.paidAmount)}</strong></div><a className="ax-button ax-button--secondary ax-button--full" href={`/invoices?invoice=${ticket.invoice.id}`}>مشاهده فاکتور <ArrowLeft size={16}/></a></section>}
        {ticket.warranty && <section className="ax-surface-card ax-warranty-card"><span><ShieldCheck size={20}/></span><div><b>ضمانت فعال</b><p>{formatNumber(ticket.warranty.durationMonths)} ماه · پایان {formatDate(ticket.warranty.expiresAt)}</p></div></section>}
      </aside>
    </div>
    <AddPartSheet open={partSheet} ticketId={id} onClose={() => setPartSheet(false)}/>
  </div>;
}

function DiagnosisSection({ ticket, ticketId, canEdit, canSetFinancials }: { ticket: TicketDetails; ticketId: string; canEdit: boolean; canSetFinancials: boolean }) {
  const [diagnosis, setDiagnosis] = useState(ticket.diagnosis ?? '');
  const [labor, setLabor] = useState(String(ticket.labor_amount ?? 0));
  const notify = useUIStore((state) => state.notify);
  const client = useQueryClient();
  const mutation = useMutation({ mutationFn: () => api.patch(`/tickets/${ticketId}`, { diagnosis, ...(canSetFinancials ? { laborAmount: Number(labor) } : {}) }), onSuccess: async () => { notify('اطلاعات فنی ذخیره شد.'); await client.invalidateQueries({ queryKey: ['ticket', ticketId] }); }, onError: (error) => notify(error instanceof Error ? error.message : 'ذخیره اطلاعات انجام نشد.', 'error') });
  return <section className="ax-surface-card ax-detail-section"><div className="ax-section-title-row"><div><span className="ax-eyebrow">عیب‌یابی فنی</span><h2>شرح و تشخیص</h2></div><Wrench size={18} className="ax-muted-icon"/></div><div className="ax-fault-callout"><b>شرح خرابی مشتری</b><p>{ticket.fault}</p>{ticket.description && <small>{ticket.description}</small>}{ticket.intake_condition && <small>وضعیت ظاهری: {ticket.intake_condition}</small>}</div><Field label="نتیجه عیب‌یابی"><Textarea rows={4} value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} disabled={!canEdit} placeholder="علت خرابی و اقدامات پیشنهادی…"/></Field>{canSetFinancials && <Field label="اجرت تعمیر (ریال)"><Input type="number" min="0" value={labor} onChange={(e) => setLabor(e.target.value)} disabled={!canEdit}/></Field>}{canEdit && <button className="ax-button ax-button--secondary" disabled={mutation.isPending} onClick={() => mutation.mutate()}>{mutation.isPending ? 'در حال ذخیره…' : 'ذخیره اطلاعات فنی'}</button>}</section>;
}

function AddPartSheet({ open, ticketId, onClose }: { open: boolean; ticketId: string; onClose: () => void }) {
  const { data } = useQuery({ queryKey: ['parts'], queryFn: () => api.get<{ items: Part[] }>('/parts'), enabled: open });
  const [partId, setPartId] = useState(''); const [quantity, setQuantity] = useState('1');
  const notify = useUIStore((state) => state.notify); const client = useQueryClient();
  const mutation = useMutation({ mutationFn: () => api.post(`/tickets/${ticketId}/parts`, { partId, quantity: Number(quantity) }), onSuccess: async () => { notify('مصرف قطعه ثبت و موجودی انبار به‌روزرسانی شد.'); await client.invalidateQueries({ queryKey: ['ticket', ticketId] }); await client.invalidateQueries({ queryKey: ['parts'] }); await client.invalidateQueries({ queryKey: ['dashboard'] }); onClose(); }, onError: (e) => notify(e instanceof Error ? e.message : 'ثبت مصرف قطعه ناموفق بود.', 'error') });
  return <BottomSheet open={open} onClose={onClose} title="ثبت مصرف قطعه"><form className="ax-form-stack" onSubmit={(e: FormEvent) => { e.preventDefault(); mutation.mutate(); }}><Field label="قطعه"><Select required value={partId} onChange={(e) => setPartId(e.target.value)}><option value="">انتخاب قطعه از انبار</option>{(data?.items ?? []).filter((p) => p.stock > 0).map((p) => <option key={p.id} value={p.id}>{p.name} · موجودی {formatNumber(p.stock)}</option>)}</Select></Field><Field label="تعداد مصرف"><Input type="number" min="1" step="1" required value={quantity} onChange={(e) => setQuantity(e.target.value)}/></Field><p className="ax-form-hint">موجودی انبار هنگام ثبت مصرف، به‌صورت اتمیک کاهش پیدا می‌کند.</p><button className="ax-button ax-button--primary" disabled={!partId || mutation.isPending}>ثبت مصرف قطعه</button></form></BottomSheet>;
}

async function uploadPhoto(ticketId: string, file: File, notify: (message: string, kind?: 'success' | 'error' | 'info') => void, client: ReturnType<typeof useQueryClient>) {
  const form = new FormData(); form.append('photo', file);
  try { await api.post(`/tickets/${ticketId}/photos`, form); notify('تصویر به پرونده اضافه شد.'); await client.invalidateQueries({ queryKey: ['ticket', ticketId] }); }
  catch (e) { notify(e instanceof Error ? e.message : 'بارگذاری تصویر ناموفق بود.', 'error'); }
}
function ClipboardListIcon() { return <Receipt size={18} className="ax-muted-icon"/>; }
