import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Phone, Plus, Search, UserRound, X } from 'lucide-react';
import { BottomSheet } from '../../components/BottomSheet';
import { EmptyState } from '../../components/EmptyState';
import { Field, Input, Textarea } from '../../components/Field';
import { PageHeader } from '../../components/PageHeader';
import { api } from '../../lib/api';
import { formatDate, formatMoney, formatNumber } from '../../lib/format';
import type { ApiList, TicketStatus } from '../../lib/types';
import { useUIStore } from '../../stores/ui-store';
import { useAuth } from '../../lib/auth';
import { StatusBadge } from '../../components/StatusBadge';

type Customer = { id: string; name: string; phone: string; email?: string; address?: string; ticketCount: number; invoicedTotal?: number; createdAt: string };
export function CustomersPage() {
  const { user } = useAuth();
  const canManage = user?.role === 'OWNER' || user?.role === 'CASHIER';
  const canSeeFinancials = user?.role === 'OWNER' || user?.role === 'CASHIER';
  const [search, setSearch] = useState(''); const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Customer | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ['customers', search], queryFn: () => api.get<ApiList<Customer>>(`/customers?search=${encodeURIComponent(search)}`) });
  return <div className="ax-page-container"><PageHeader eyebrow="ارتباط با مشتری" title="دفتر مشتریان" description="پروفایل مشتری، راه‌های تماس و سابقه دستگاه‌هایی که برای تعمیر ثبت کرده است." action={canManage ? <button className="ax-button ax-button--primary" onClick={() => setOpen(true)}><Plus size={17}/>مشتری جدید</button> : undefined}/>
    <div className="ax-list-toolbar"><div className="ax-search-box"><Search size={18}/><input placeholder="جستجو بر اساس نام یا شماره موبایل…" value={search} onChange={(e) => setSearch(e.target.value)}/>{search && <button onClick={() => setSearch('')} aria-label="پاک کردن جستجو"><X size={16}/></button>}</div><span className="ax-result-count">{formatNumber(data?.items.length ?? 0)} مشتری</span></div>
    <section className="ax-surface-card ax-list-surface">{isLoading ? <div className="ax-skeleton-list">{[1,2,3].map((x) => <div className="ax-skeleton-row" key={x}/>)}</div> : data?.items.length ? <div className="ax-customer-list">{data.items.map((customer) => <button type="button" className="ax-customer-row ax-customer-row--button" key={customer.id} onClick={() => setSelected(customer)}><span className="ax-avatar"><UserRound size={18}/></span><span className="ax-customer-row__main"><b>{customer.name}</b><span className="ax-customer-phone" dir="ltr"><Phone size={13}/>{customer.phone}</span><small>{formatNumber(customer.ticketCount)} تعمیر · عضویت {formatDate(customer.createdAt)}</small></span>{canSeeFinancials && <span className="ax-customer-row__totals"><b>{formatMoney(customer.invoicedTotal ?? 0)}</b><small>مجموع فاکتور</small></span>}</button>)}</div> : <EmptyState icon={<UserRound size={25}/>} title="مشتری ثبت نشده" description="با ثبت نخستین تعمیر، مشتری به‌صورت خودکار ایجاد می‌شود." action={canManage ? <button className="ax-button ax-button--secondary" onClick={() => setOpen(true)}>افزودن مشتری</button> : undefined}/>}</section>
    {canManage && <CustomerSheet open={open} onClose={() => setOpen(false)}/>}
    <CustomerDetailSheet key={selected?.id ?? 'none'} customer={selected} onClose={() => setSelected(null)} canManage={canManage} canArchive={user?.role === 'OWNER'} canSeeFinancials={canSeeFinancials}/>
  </div>;
}
function CustomerSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const client = useQueryClient(); const notify = useUIStore((s) => s.notify); const [name,setName]=useState(''); const [phone,setPhone]=useState(''); const [email,setEmail]=useState(''); const [address,setAddress]=useState(''); const [notes,setNotes]=useState('');
  const mutation = useMutation({ mutationFn: () => api.post('/customers',{name,phone,email,address,notes}), onSuccess: async () => { notify('مشتری ثبت شد.'); await client.invalidateQueries({queryKey:['customers']}); onClose(); }, onError: (e) => notify(e instanceof Error ? e.message : 'ثبت مشتری ناموفق بود.','error') });
  return <BottomSheet open={open} title="ثبت مشتری جدید" onClose={onClose}><form className="ax-form-stack" onSubmit={(e:FormEvent)=>{e.preventDefault();mutation.mutate();}}><Field label="نام و نام خانوادگی"><Input required value={name} onChange={(e)=>setName(e.target.value)}/></Field><Field label="شماره موبایل"><Input required inputMode="tel" dir="ltr" value={phone} onChange={(e)=>setPhone(e.target.value)} placeholder="09xxxxxxxxx"/></Field><Field label="ایمیل (اختیاری)"><Input type="email" dir="ltr" value={email} onChange={(e)=>setEmail(e.target.value)}/></Field><Field label="نشانی"><Textarea value={address} onChange={(e)=>setAddress(e.target.value)} rows={2}/></Field><Field label="یادداشت"><Textarea value={notes} onChange={(e)=>setNotes(e.target.value)} rows={2}/></Field><button className="ax-button ax-button--primary" disabled={mutation.isPending}>ذخیره مشتری</button></form></BottomSheet>;
}


type CustomerHistoryItem = { id: string; ticketNo: string; status: TicketStatus; fault: string; receivedAt: string; brand: string; model: string; invoiceTotal?: number; paidAmount?: number };
type CustomerDetail = { customer: Customer & { notes?: string; address?: string; email?: string }; tickets: CustomerHistoryItem[] };

function CustomerDetailSheet({ customer, onClose, canManage, canArchive, canSeeFinancials }: { customer: Customer | null; onClose: () => void; canManage: boolean; canArchive: boolean; canSeeFinancials: boolean }) {
  const id = customer?.id ?? '';
  const { data, isLoading } = useQuery({ queryKey: ['customer', id], queryFn: () => api.get<CustomerDetail>(`/customers/${id}`), enabled: Boolean(customer) });
  const [editing, setEditing] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [values, setValues] = useState<{ name: string; phone: string; email: string; address: string; notes: string } | null>(null);
  const client = useQueryClient();
  const notify = useUIStore((s) => s.notify);
  const current = values ?? (data?.customer ? { name: data.customer.name, phone: data.customer.phone, email: data.customer.email ?? '', address: data.customer.address ?? '', notes: data.customer.notes ?? '' } : null);
  const save = useMutation({
    mutationFn: () => api.patch(`/customers/${id}`, current),
    onSuccess: async () => { notify('اطلاعات مشتری به‌روزرسانی شد.'); setEditing(false); setValues(null); await client.invalidateQueries({ queryKey: ['customer', id] }); await client.invalidateQueries({ queryKey: ['customers'] }); },
    onError: (e) => notify(e instanceof Error ? e.message : 'ذخیره اطلاعات مشتری ناموفق بود.', 'error'),
  });
  const archive = useMutation({
    mutationFn: () => api.delete(`/customers/${id}`),
    onSuccess: async () => { notify('پرونده مشتری بایگانی شد.'); await client.invalidateQueries({ queryKey: ['customers'] }); onClose(); },
    onError: (e) => notify(e instanceof Error ? e.message : 'بایگانی مشتری ناموفق بود.', 'error'),
  });
  const update = (key: keyof NonNullable<typeof current>, value: string) => setValues((old) => ({ ...(old ?? current!), [key]: value }));

  return <BottomSheet open={Boolean(customer)} title="پرونده مشتری" onClose={onClose} wide>
    {isLoading || !data || !current ? <div className="ax-skeleton-list"><div className="ax-skeleton-row"/><div className="ax-skeleton-row"/></div> : <div className="ax-customer-detail-sheet">
      <div className="ax-customer-detail-head"><span className="ax-profile-avatar"><UserRound size={24}/></span><div><b>{data.customer.name}</b><a href={`tel:${data.customer.phone}`} dir="ltr">{data.customer.phone}</a><small>{formatNumber(data.tickets.length)} پرونده قابل مشاهده</small></div>{canManage && <button className="ax-button ax-button--secondary ax-button--small" onClick={() => { setEditing((v) => !v); setValues(null); }}>{editing ? 'لغو ویرایش' : 'ویرایش'}</button>}</div>
      {editing ? <form className="ax-form-stack" onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate(); }}>
        <Field label="نام مشتری"><Input required value={current.name} onChange={(e) => update('name', e.target.value)}/></Field>
        <Field label="شماره موبایل"><Input required dir="ltr" inputMode="tel" value={current.phone} onChange={(e) => update('phone', e.target.value)}/></Field>
        <Field label="ایمیل"><Input type="email" dir="ltr" value={current.email} onChange={(e) => update('email', e.target.value)}/></Field>
        <Field label="نشانی"><Textarea rows={2} value={current.address} onChange={(e) => update('address', e.target.value)}/></Field>
        <Field label="یادداشت"><Textarea rows={2} value={current.notes} onChange={(e) => update('notes', e.target.value)}/></Field>
        <button className="ax-button ax-button--primary" disabled={save.isPending}>{save.isPending ? 'در حال ذخیره…' : 'ذخیره تغییرات'}</button>
      </form> : <div className="ax-customer-contact-grid"><div><small>ایمیل</small><b dir="ltr">{data.customer.email || '—'}</b></div><div><small>نشانی</small><b>{data.customer.address || '—'}</b></div><div><small>یادداشت</small><b>{data.customer.notes || '—'}</b></div></div>}
      <div className="ax-section-title-row"><div><span className="ax-eyebrow">سوابق خدمات</span><h2>تاریخچه تعمیرها</h2></div></div>
      {data.tickets.length ? <div className="ax-customer-history-list">{data.tickets.map((ticket) => <Link to={`/workspace/tickets/${ticket.id}`} className="ax-customer-history-row" key={ticket.id} onClick={onClose}><div><b><bdi dir="ltr">{ticket.ticketNo}</bdi></b><small>{ticket.brand} {ticket.model} · {ticket.fault}</small><small>{formatDate(ticket.receivedAt)}</small></div><div><StatusBadge status={ticket.status}/>{canSeeFinancials && ticket.invoiceTotal !== undefined && <small>{formatMoney(ticket.invoiceTotal)}</small>}</div></Link>)}</div> : <EmptyState icon={<UserRound size={23}/>} title="سابقه تعمیر ثبت نشده" description="پس از ایجاد اولین پرونده، تاریخچه این مشتری نمایش داده می‌شود."/>}
      {canArchive && !editing && (confirmArchive ? <div className="ax-archive-confirmation" role="alert"><p>این مشتری بایگانی شود؟ سوابق تعمیر و مالی حذف نخواهند شد.</p><div><button type="button" className="ax-button ax-button--secondary" onClick={() => setConfirmArchive(false)}>انصراف</button><button type="button" className="ax-button ax-button--danger-soft" disabled={archive.isPending} onClick={() => archive.mutate()}>{archive.isPending ? 'در حال بایگانی…' : 'تأیید بایگانی'}</button></div></div> : <button className="ax-button ax-button--danger-soft ax-button--full" onClick={() => setConfirmArchive(true)}>بایگانی مشتری</button>)}
    </div>}
  </BottomSheet>;
}
