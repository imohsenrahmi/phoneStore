import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ReceiptText, ShieldCheck, Wallet } from 'lucide-react';
import { BottomSheet } from '../../components/BottomSheet';
import { EmptyState } from '../../components/EmptyState';
import { Field, Input, Select } from '../../components/Field';
import { PageHeader } from '../../components/PageHeader';
import { api } from '../../lib/api';
import { formatDate, formatMoney, formatNumber } from '../../lib/format';
import type { ApiList, Invoice } from '../../lib/types';
import { useUIStore } from '../../stores/ui-store';

type Warranty = {
  id: string;
  startsAt: string;
  expiresAt: string;
  durationMonths: number;
  ticketNo: string;
  customerName: string;
  customerPhone: string;
  brand: string;
  model: string;
};

type InvoiceDetails = Invoice & {
  taxRate: number;
  items: Array<{ id: string; type: string; description: string; quantity: number; unitPrice: number; total: number }>;
  payments: Array<{ id: string; amount: number; method: string; reference?: string; paidAt: string }>;
};

export function InvoicesPage() {
  const [selected, setSelected] = useState<Invoice | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [filter, setFilter] = useState('ALL');
  const [tab, setTab] = useState<'invoices' | 'warranties'>('invoices');
  const { data, isLoading } = useQuery({ queryKey: ['invoices'], queryFn: () => api.get<ApiList<Invoice>>('/invoices'), enabled: tab === 'invoices' });
  const warranties = useQuery({ queryKey: ['warranties'], queryFn: () => api.get<ApiList<Warranty>>('/warranties'), enabled: tab === 'warranties' });
  const items = (data?.items ?? []).filter((item) => filter === 'ALL' || item.status === filter);

  return (
    <div className="ax-page-container">
      <PageHeader eyebrow="امور مالی" title="مالی و ضمانت" description="فاکتورها، دریافت‌های مرحله‌ای و تعهدهای ضمانت را یکجا پیگیری کن." />
      <div className="ax-filter-chips ax-settings-tabs" role="tablist" aria-label="بخش مالی">
        <button role="tab" aria-selected={tab === 'invoices'} className={`ax-filter-chip${tab === 'invoices' ? ' ax-is-active' : ''}`} onClick={() => setTab('invoices')}><ReceiptText size={15} /> فاکتورها و دریافت‌ها</button>
        <button role="tab" aria-selected={tab === 'warranties'} className={`ax-filter-chip${tab === 'warranties' ? ' ax-is-active' : ''}`} onClick={() => setTab('warranties')}><ShieldCheck size={15} /> ضمانت‌ها</button>
      </div>

      {tab === 'invoices' && <>
        <div className="ax-finance-summary">
          <div><span>مجموع فاکتورها</span><b>{formatNumber(data?.items.length ?? 0)}</b></div>
          <div><span>تسویه‌شده</span><b>{formatNumber(data?.items.filter((i) => i.status === 'PAID').length ?? 0)}</b></div>
          <div><span>مانده دریافتنی</span><b>{formatMoney((data?.items ?? []).reduce((sum, i) => sum + i.total - i.paidAmount, 0))}</b></div>
        </div>
        <div className="ax-filter-chips" aria-label="فیلتر وضعیت فاکتور">
          {[
            ['ALL', 'همه'], ['UNPAID', 'پرداخت‌نشده'], ['PARTIAL', 'نیمه‌پرداخت'], ['PAID', 'تسویه‌شده'],
          ].map(([value, label]) => <button key={value} className={`ax-filter-chip${filter === value ? ' ax-is-active' : ''}`} onClick={() => setFilter(value)}>{label}</button>)}
        </div>
        <section className="ax-surface-card ax-list-surface">
          {isLoading ? <div className="ax-skeleton-list">{[1, 2, 3].map((n) => <div className="ax-skeleton-row" key={n} />)}</div> : items.length ? (
            <div className="ax-invoice-list">{items.map((invoice) => (
              <article className="ax-invoice-row" key={invoice.id}>
                <span className="ax-invoice-icon"><ReceiptText size={19} /></span>
                <div className="ax-invoice-row__main">
                  <b>{invoice.customerName}</b>
                  <small><bdi dir="ltr">{invoice.invoiceNo}</bdi> · پرونده <bdi dir="ltr">{invoice.ticketNo}</bdi></small>
                  <small>{formatDate(invoice.createdAt)}</small>
                </div>
                <div className="ax-invoice-row__amount">
                  <b>{formatMoney(invoice.total)}</b>
                  <small>مانده {formatMoney(invoice.total - invoice.paidAmount)}</small>
                  <span className={`ax-invoice-state ax-invoice-state--${invoice.status.toLowerCase()}`}>{invoice.status === 'PAID' ? 'تسویه‌شده' : invoice.status === 'PARTIAL' ? 'نیمه‌پرداخت' : 'پرداخت‌نشده'}</span>
                </div>
                <div className="ax-invoice-row__actions">
                  <button className="ax-button ax-button--secondary ax-button--small" onClick={() => setDetailId(invoice.id)}>جزئیات</button>
                  {invoice.status !== 'PAID' && <button className="ax-button ax-button--primary ax-button--small" onClick={() => setSelected(invoice)}>دریافت وجه</button>}
                </div>
              </article>
            ))}</div>
          ) : <EmptyState icon={<ReceiptText size={25} />} title="فاکتوری وجود ندارد" description="پس از ثبت تحویل تعمیر آماده، فاکتور به‌صورت خودکار صادر می‌شود." />}
        </section>
      </>}

      {tab === 'warranties' && <section className="ax-surface-card ax-list-surface">
        {warranties.isLoading ? <div className="ax-skeleton-list"><div className="ax-skeleton-row" /><div className="ax-skeleton-row" /></div> : warranties.data?.items.length ? (
          <div className="ax-invoice-list">{warranties.data.items.map((warranty) => {
            const expired = new Date(warranty.expiresAt).getTime() < Date.now();
            return <article className="ax-invoice-row" key={warranty.id}>
              <span className="ax-invoice-icon"><ShieldCheck size={19} /></span>
              <div className="ax-invoice-row__main">
                <b>{warranty.customerName}</b>
                <small>{warranty.brand} {warranty.model} · <bdi dir="ltr">{warranty.ticketNo}</bdi></small>
                <small>{formatDate(warranty.startsAt)} تا {formatDate(warranty.expiresAt)} · {formatNumber(warranty.durationMonths)} ماه</small>
              </div>
              <span className={`ax-connection-pill${expired ? ' ax-is-failed' : ' ax-is-connected'}`}>{expired ? 'منقضی‌شده' : 'فعال'}</span>
            </article>;
          })}</div>
        ) : <EmptyState icon={<ShieldCheck size={25} />} title="سابقه ضمانتی ثبت نشده" description="هنگام تحویل تعمیر، مدت ضمانت را مشخص کنید تا در این بخش پیگیری شود." />}
      </section>}

      <PaymentSheet invoice={selected} onClose={() => setSelected(null)} />
      <InvoiceDetailSheet invoiceId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
}

function PaymentSheet({ invoice, onClose }: { invoice: Invoice | null; onClose: () => void }) {
  const client = useQueryClient();
  const notify = useUIStore((s) => s.notify);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('CARD');
  const [reference, setReference] = useState('');
  const mutation = useMutation({
    mutationFn: () => api.post(`/invoices/${invoice?.id}/payments`, { amount: Number(amount), method, reference }),
    onSuccess: async () => {
      notify('پرداخت ثبت شد و مانده فاکتور به‌روزرسانی شد.');
      await client.invalidateQueries({ queryKey: ['invoices'] });
      await client.invalidateQueries({ queryKey: ['dashboard'] });
      onClose(); setAmount(''); setReference('');
    },
    onError: (error) => notify(error instanceof Error ? error.message : 'ثبت پرداخت ناموفق بود.', 'error'),
  });
  const due = invoice ? invoice.total - invoice.paidAmount : 0;
  return <BottomSheet open={Boolean(invoice)} title="ثبت دریافت وجه" onClose={onClose}>
    <form className="ax-form-stack" onSubmit={(event: FormEvent) => { event.preventDefault(); mutation.mutate(); }}>
      {invoice && <div className="ax-payment-total-card"><span>مانده قابل پرداخت</span><b>{formatMoney(due)}</b><small>فاکتور {invoice.invoiceNo}</small></div>}
      <Field label="مبلغ دریافتی"><Input type="number" min="1" max={due} required value={amount} onChange={(event) => setAmount(event.target.value)} placeholder={String(due)} /></Field>
      <Field label="روش پرداخت"><Select value={method} onChange={(event) => setMethod(event.target.value)}><option value="CARD">کارت‌خوان</option><option value="CASH">نقدی</option><option value="TRANSFER">انتقال بانکی</option></Select></Field>
      <Field label="شماره پیگیری (اختیاری)"><Input value={reference} onChange={(event) => setReference(event.target.value)} dir="ltr" placeholder="شماره رسید یا مرجع تراکنش" /></Field>
      <button className="ax-button ax-button--primary" disabled={!amount || Number(amount) <= 0 || Number(amount) > due || mutation.isPending}><Wallet size={17} />{mutation.isPending ? 'در حال ثبت…' : 'ثبت پرداخت'}</button>
      <p className="ax-form-hint">پرداخت ثبت‌شده قابل حذف نیست؛ اصلاح مالی باید توسط مدیر و از مسیر رویداد اصلاحی انجام شود.</p>
    </form>
  </BottomSheet>;
}

function InvoiceDetailSheet({ invoiceId, onClose }: { invoiceId: string | null; onClose: () => void }) {
  const { data, isLoading, error } = useQuery({ queryKey: ['invoice', invoiceId], queryFn: () => api.get<{ invoice: InvoiceDetails }>(`/invoices/${invoiceId}`), enabled: Boolean(invoiceId) });
  const invoice = data?.invoice;
  return <BottomSheet open={Boolean(invoiceId)} title="جزئیات فاکتور" onClose={onClose} wide>
    {isLoading ? <div className="ax-skeleton-block" /> : error ? <p className="ax-form-hint ax-text-danger">دریافت جزئیات فاکتور ناموفق بود.</p> : invoice ? <div className="ax-form-stack">
      <div className="ax-payment-total-card"><span>{invoice.customerName} · {invoice.ticketNo}</span><b>{formatMoney(invoice.total)}</b><small>{invoice.invoiceNo} · {formatDate(invoice.createdAt)}</small></div>
      <h3>اقلام فاکتور</h3>
      {invoice.items.map((item) => <div className="ax-detail-list-row" key={item.id}><div><b>{item.description}</b><small>{formatNumber(item.quantity)} × {formatMoney(item.unitPrice)}</small></div><b>{formatMoney(item.total)}</b></div>)}
      <div className="ax-detail-list-row"><span>مالیات ({formatNumber(invoice.taxRate)}٪)</span><b>{formatMoney(invoice.taxAmount)}</b></div>
      <div className="ax-detail-list-row"><span>پرداخت‌شده</span><b>{formatMoney(invoice.paidAmount)}</b></div>
      <div className="ax-detail-list-row"><span>مانده</span><b>{formatMoney(invoice.total - invoice.paidAmount)}</b></div>
      <h3>سوابق پرداخت</h3>
      {invoice.payments.length ? invoice.payments.map((payment) => <div className="ax-detail-list-row" key={payment.id}><div><b>{formatMoney(payment.amount)}</b><small>{payment.method === 'CASH' ? 'نقدی' : payment.method === 'CARD' ? 'کارت‌خوان' : 'انتقال بانکی'} · {formatDate(payment.paidAt)}</small>{payment.reference && <small>مرجع: {payment.reference}</small>}</div></div>) : <p className="ax-muted-copy">هنوز پرداختی ثبت نشده است.</p>}
    </div> : null}
  </BottomSheet>;
}
