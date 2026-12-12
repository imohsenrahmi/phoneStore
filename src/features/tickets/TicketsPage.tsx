import { useState, type FormEvent } from 'react';
import { useAuth } from '../../lib/auth';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ClipboardList, Plus, Search, Smartphone, UserRound, X } from 'lucide-react';
import { BottomSheet } from '../../components/BottomSheet';
import { EmptyState } from '../../components/EmptyState';
import { Field, Input, Select, Textarea } from '../../components/Field';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { api } from '../../lib/api';
import { formatDate, formatNumber, isValidIranianMobile } from '../../lib/format';
import type { ApiList, Ticket } from '../../lib/types';
import { brandsFor, modelsFor, type DeviceType } from '../../lib/device-catalog';
import { useUIStore } from '../../stores/ui-store';

type TicketPageData = ApiList<Ticket>;
type IntakeRequest = { id: string; referenceNo: string; customerName: string; phone: string; deviceType: string; brand: string; model: string; fault: string; createdAt: string };
const filters: Array<{ value: string; label: string }> = [
  { value: 'ALL', label: 'همه' }, { value: 'RECEIVED', label: 'دریافت‌شده' }, { value: 'DIAGNOSING', label: 'عیب‌یابی' },
  { value: 'AWAITING_PARTS', label: 'منتظر قطعه' }, { value: 'IN_REPAIR', label: 'در حال تعمیر' }, { value: 'READY', label: 'آماده تحویل' },
];

export function TicketsPage() {
  const { user } = useAuth();
  const canCreate = user?.role === 'OWNER' || user?.role === 'CASHIER';
  const [searchParams, setSearchParams] = useSearchParams();
  const [status, setStatus] = useState('ALL');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(searchParams.get('new') === '1');
  const [declineTarget, setDeclineTarget] = useState<IntakeRequest | null>(null);
  const notify = useUIStore((state) => state.notify);
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['tickets', status, search], queryFn: () => api.get<TicketPageData>(`/tickets?status=${status}&search=${encodeURIComponent(search)}`) });
  const intake = useQuery({ queryKey: ['intake-requests'], queryFn: () => api.get<ApiList<IntakeRequest>>('/intake-requests'), enabled: canCreate });
  const convert = useMutation({ mutationFn: (id: string) => api.post<{ ticketNo: string; ticketId: string }>(`/intake-requests/${id}/convert`), onSuccess: async (result) => {
    notify(`درخواست به پرونده ${result.ticketNo} تبدیل شد.`); await queryClient.invalidateQueries({ queryKey: ['intake-requests'] }); await queryClient.invalidateQueries({ queryKey: ['tickets'] }); await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  }, onError: (error) => notify(error instanceof Error ? error.message : 'تبدیل درخواست انجام نشد.', 'error') });
  const decline = useMutation({ mutationFn: (id: string) => api.post(`/intake-requests/${id}/decline`), onSuccess: async () => { notify('درخواست به‌عنوان پذیرفته‌نشده ثبت شد.'); setDeclineTarget(null); await queryClient.invalidateQueries({ queryKey: ['intake-requests'] }); }, onError: (error) => notify(error instanceof Error ? error.message : 'ثبت عدم پذیرش ناموفق بود.', 'error') });

  function openCreate() { setCreateOpen(true); setSearchParams({ new: '1' }); }
  function closeCreate() { setCreateOpen(false); setSearchParams({}); }

  return <div className="ax-page-container">
    <PageHeader eyebrow="میز کار تعمیرگاه" title="پرونده‌های تعمیر" description="درخواست‌های ورودی، وضعیت هر دستگاه و مراحل انجام تعمیر را از یکجا مدیریت کن." action={canCreate ? <button className="ax-button ax-button--primary" onClick={openCreate}><Plus size={18}/>ثبت تعمیر</button> : undefined}/>

    {!!intake.data?.items.length && <section className="ax-surface-card ax-intake-card">
      <div className="ax-section-title-row"><div><span className="ax-eyebrow">درخواست‌های اینترنتی</span><h2>در انتظار پذیرش <span className="ax-count-pill">{formatNumber(intake.data.items.length)}</span></h2></div><span className="ax-live-dot">درخواست جدید</span></div>
      <div className="ax-intake-list">{intake.data.items.map((item) => <div className="ax-intake-row" key={item.id}><div className="ax-intake-row__main"><b>{item.customerName}</b><small>{item.brand} {item.model} · {item.fault}</small><small dir="ltr">{item.phone} · {item.referenceNo}</small></div><div className="ax-intake-row__actions"><button className="ax-button ax-button--secondary ax-button--small" disabled={convert.isPending || decline.isPending} onClick={() => convert.mutate(item.id)}>پذیرش و ایجاد پرونده</button><button className="ax-button ax-button--danger-soft ax-button--small" disabled={convert.isPending || decline.isPending} onClick={() => setDeclineTarget(item)}>عدم پذیرش</button></div></div>)}</div>
    </section>}

    <div className="ax-list-toolbar"><div className="ax-search-box"><Search size={18}/><input aria-label="جستجو در تعمیرها" placeholder="کد پرونده، نام مشتری یا مدل دستگاه را جستجو کن…" value={search} onChange={(e) => setSearch(e.target.value)}/>{search && <button onClick={() => setSearch('')} aria-label="پاک کردن جستجو"><X size={16}/></button>}</div><span className="ax-result-count">{formatNumber(query.data?.total ?? 0)} پرونده</span></div>
    <div className="ax-filter-chips" role="tablist" aria-label="فیلتر وضعیت تعمیر">{filters.map((item) => <button key={item.value} role="tab" aria-selected={status === item.value} className={`ax-filter-chip${status === item.value ? ' ax-is-active' : ''}`} onClick={() => setStatus(item.value)}>{item.label}</button>)}</div>

    <section className="ax-surface-card ax-list-surface">
      {query.isLoading ? <div className="ax-skeleton-list">{[1,2,3,4].map((n) => <div className="ax-skeleton-row" key={n}/>)}</div> : query.error ? <div className="ax-inline-alert ax-inline-alert--error">دریافت فهرست تعمیرها ناموفق بود.</div> : query.data?.items.length ? <div className="ax-ticket-list">{query.data.items.map((ticket) => <TicketListRow ticket={ticket} key={ticket.id}/>)}</div> : <EmptyState icon={<ClipboardList size={26}/>} title="پرونده‌ای پیدا نشد" description="جستجو یا فیلتر را تغییر دهید، یا یک تعمیر جدید ثبت کنید." action={canCreate ? <button className="ax-button ax-button--secondary" onClick={openCreate}><Plus size={16}/>ثبت تعمیر جدید</button> : undefined}/>}</section>
    {canCreate && <CreateTicketSheet open={createOpen} onClose={closeCreate}/>}
    <BottomSheet open={Boolean(declineTarget)} title="عدم پذیرش درخواست اینترنتی" onClose={() => setDeclineTarget(null)}>
      <div className="ax-form-stack">
        <p>درخواست <bdi dir="ltr">{declineTarget?.referenceNo}</bdi> برای {declineTarget?.customerName} به پرونده تعمیر تبدیل نمی‌شود و از فهرست درخواست‌های در انتظار خارج خواهد شد.</p>
        <div className="ax-sheet-actions"><button type="button" className="ax-button ax-button--secondary" onClick={() => setDeclineTarget(null)}>بازگشت</button><button type="button" className="ax-button ax-button--danger-soft" disabled={decline.isPending || !declineTarget} onClick={() => declineTarget && decline.mutate(declineTarget.id)}>{decline.isPending ? 'در حال ثبت…' : 'تأیید عدم پذیرش'}</button></div>
      </div>
    </BottomSheet>
  </div>;
}


function TechnicianAssignment({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { data } = useQuery({ queryKey: ['technicians'], queryFn: () => api.get<{ items: Array<{ id: string; name: string }> }>('/technicians') });
  return <Field label="تعمیرکار مسئول (اختیاری)"><Select value={value} onChange={(e) => onChange(e.target.value)}><option value="">بدون تخصیص فعلی</option>{(data?.items ?? []).map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</Select></Field>;
}

function TicketListRow({ ticket }: { ticket: Ticket }) {
  const priority = ticket.priority === 'URGENT' ? 'فوری' : ticket.priority === 'HIGH' ? 'بالا' : ticket.priority === 'LOW' ? 'کم' : 'عادی';
  return <Link className="ax-ticket-row ax-ticket-row--large" to={`/workspace/tickets/${ticket.id}`}>
    <span className="ax-device-avatar"><Smartphone size={19}/></span>
    <span className="ax-ticket-row__main"><b>{ticket.customerName}</b><small>{ticket.brand} {ticket.model} · {ticket.fault}</small><small className="ax-ticket-row__code" dir="ltr">{ticket.ticketNo} · اولویت {priority}</small></span>
    <span className="ax-ticket-row__end"><StatusBadge status={ticket.status}/><small>{formatDate(ticket.updatedAt)}</small><ArrowLeft className="ax-row-arrow" size={16}/></span>
  </Link>;
}

function CreateTicketSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const notify = useUIStore((state) => state.notify);
  const queryClient = useQueryClient();
  const [values, setValues] = useState({ customerName: '', customerPhone: '', deviceType: 'MOBILE' as DeviceType, brand: 'Apple', model: '', customBrand: '', customModel: '', imei: '', serialNumber: '', fault: '', description: '', intakeCondition: '', accessories: '', deliveryMethod: 'COUNTER', deliveryAddress: '', priority: 'NORMAL', assignedTo: '' });
  const [step, setStep] = useState(0);
  const mutation = useMutation({ mutationFn: () => api.post<{ ticketNo: string }>('/tickets', { ...values, brand: values.brand === 'Other' ? values.customBrand.trim() : values.brand, model: values.model === '__OTHER__' ? values.customModel.trim() : values.model }), onSuccess: async (result) => {
    notify(`پرونده ${result.ticketNo} با موفقیت ثبت شد.`); await queryClient.invalidateQueries({ queryKey: ['tickets'] }); await queryClient.invalidateQueries({ queryKey: ['dashboard'] }); onClose();
    setStep(0); setValues({ customerName: '', customerPhone: '', deviceType: 'MOBILE', brand: 'Apple', model: '', customBrand: '', customModel: '', imei: '', serialNumber: '', fault: '', description: '', intakeCondition: '', accessories: '', deliveryMethod: 'COUNTER', deliveryAddress: '', priority: 'NORMAL', assignedTo: '' });
  }, onError: (error) => notify(error instanceof Error ? error.message : 'ثبت پرونده ناموفق بود.', 'error') });
  const set = (key: keyof typeof values, value: string) => setValues((current) => ({ ...current, [key]: value }));
  const canContinue = step === 0 ? values.customerName.trim().length >= 2 && isValidIranianMobile(values.customerPhone) : (values.model === '__OTHER__' ? values.customModel.trim().length > 0 : values.model.trim().length > 0) && (values.brand !== 'Other' || values.customBrand.trim().length > 0) && values.fault.trim().length >= 3 && (values.deliveryMethod !== 'COURIER' || values.deliveryAddress.trim().length >= 5);

  return <BottomSheet open={open} title="ثبت پرونده تعمیر" onClose={onClose} wide>
    <div className="ax-sheet-stepper"><span className={step === 0 ? 'ax-is-active' : 'ax-is-done'}/><span className={step === 1 ? 'ax-is-active' : ''}/><small>مرحله {formatNumber(step + 1)} از ۲</small></div>
    <form className="ax-form-stack" onSubmit={(event: FormEvent) => { event.preventDefault(); if (step === 0) setStep(1); else mutation.mutate(); }}>
      {step === 0 ? <>
        <div className="ax-form-section-intro"><span className="ax-form-section-icon"><UserRound size={19}/></span><div><b>اطلاعات مشتری</b><small>مشتری با شماره موبایل شناسایی می‌شود.</small></div></div>
        <div className="ax-form-grid"><Field label="نام مشتری"><Input required value={values.customerName} onChange={(e) => set('customerName', e.target.value)} placeholder="نام و نام خانوادگی"/></Field><Field label="شماره موبایل"><Input required inputMode="tel" dir="ltr" value={values.customerPhone} onChange={(e) => set('customerPhone', e.target.value)} placeholder="09xxxxxxxxx"/></Field></div>
        <div className="ax-form-section-intro"><span className="ax-form-section-icon"><Smartphone size={19}/></span><div><b>مشخصات دستگاه</b><small>مدل، شناسه و نوع دستگاه را وارد کنید.</small></div></div>
        <div className="ax-form-grid"><Field label="نوع دستگاه"><Select value={values.deviceType} onChange={(e) => { const type = e.target.value as DeviceType; set('deviceType', type); set('brand', brandsFor(type)[0]?.value ?? 'Other'); set('model', ''); set('customBrand', ''); set('customModel', ''); }}><option value="MOBILE">موبایل</option><option value="TABLET">تبلت</option><option value="WATCH">ساعت هوشمند</option><option value="OTHER">سایر</option></Select></Field><Field label="برند"><Select required value={values.brand} onChange={(e) => { set('brand', e.target.value); set('model', ''); set('customBrand', ''); }}><option value="">انتخاب برند</option>{brandsFor(values.deviceType).map((brand) => <option value={brand.value} key={brand.value}>{brand.label}</option>)}</Select></Field></div>
        {values.brand === 'Other' && <Field label="نام برند"><Input required value={values.customBrand} onChange={(e) => set('customBrand', e.target.value)}/></Field>}
        <Field label="مدل دستگاه"><Select required value={values.model} onChange={(e) => set('model', e.target.value)}><option value="">انتخاب مدل</option>{modelsFor(values.deviceType, values.brand).map((model) => <option key={model} value={model}>{model}</option>)}<option value="__OTHER__">مدل در فهرست نیست</option></Select></Field>
        {values.model === '__OTHER__' && <Field label="نام دقیق مدل"><Input required value={values.customModel} onChange={(e) => set('customModel', e.target.value)}/></Field>}
        <div className="ax-form-grid"><Field label="IMEI (اختیاری)"><Input dir="ltr" value={values.imei} onChange={(e) => set('imei', e.target.value)} placeholder="شناسه IMEI"/></Field><Field label="شماره سریال (اختیاری)"><Input dir="ltr" value={values.serialNumber} onChange={(e) => set('serialNumber', e.target.value)}/></Field></div>
      </> : <>
        <div className="ax-form-section-intro"><span className="ax-form-section-icon"><ClipboardList size={19}/></span><div><b>شرح خرابی و پذیرش</b><small>اطلاعات لازم برای شروع عیب‌یابی را ثبت کنید.</small></div></div>
        <Field label="نوع خرابی"><Input required value={values.fault} onChange={(e) => set('fault', e.target.value)} placeholder="مثلاً شکستگی نمایشگر، روشن نشدن…"/></Field>
        <Field label="توضیحات مشتری"><Textarea value={values.description} onChange={(e) => set('description', e.target.value)} placeholder="علائم و توضیحات تکمیلی" rows={3}/></Field>
        <Field label="وضعیت ظاهری دستگاه در زمان پذیرش"><Textarea value={values.intakeCondition} onChange={(e) => set('intakeCondition', e.target.value)} placeholder="خط و خش، شکستگی، سلامت ظاهری…" rows={2}/></Field>
        <Field label="لوازم همراه"><Input value={values.accessories} onChange={(e) => set('accessories', e.target.value)} placeholder="مثلاً جعبه، شارژر، سیم‌کارت"/></Field>
        <div className="ax-form-grid"><Field label="روش تحویل"><Select value={values.deliveryMethod} onChange={(e) => set('deliveryMethod', e.target.value)}><option value="COUNTER">تحویل حضوری</option><option value="COURIER">ارسال با پیک</option></Select></Field><Field label="اولویت"><Select value={values.priority} onChange={(e) => set('priority', e.target.value)}><option value="LOW">کم</option><option value="NORMAL">عادی</option><option value="HIGH">بالا</option><option value="URGENT">فوری</option></Select></Field></div>
        {values.deliveryMethod === 'COURIER' && <Field label="نشانی دریافت دستگاه"><Textarea required value={values.deliveryAddress} onChange={(e) => set('deliveryAddress', e.target.value)} rows={2}/></Field>}
        <TechnicianAssignment value={values.assignedTo} onChange={(value) => set('assignedTo', value)}/>
      </>}
      <div className="ax-sheet-actions">{step === 1 && <button type="button" className="ax-button ax-button--secondary" onClick={() => setStep(0)}>مرحله قبل</button>}{step === 0 ? <button type="submit" className="ax-button ax-button--primary" disabled={!canContinue}>ادامه <ArrowLeft size={17}/></button> : <button type="submit" className="ax-button ax-button--primary" disabled={mutation.isPending || !canContinue}>{mutation.isPending ? 'در حال ثبت…' : 'ثبت پرونده تعمیر'}</button>}</div>
    </form>
  </BottomSheet>;
}
