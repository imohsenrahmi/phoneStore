/**
 * Administrative pages for the platform-level systems: SIM management,
 * wholesale management, central finance, loyalty, notification center,
 * banners, platform dashboard and the unified audit log.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Bell, CheckCircle2, Loader2, Plus, RefreshCw, ShieldCheck, Smartphone, ShoppingBag,
  Undo2, Wallet, Wrench, Boxes, ArrowLeft, X,
} from 'lucide-react';
import { api } from '../lib/api';
import { money, shortDate } from '../lib/format';
import { AreaChart, DualBars, DonutChart, MiniBars } from '../../components/charts';

function Panel({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return <section className="admin-panel"><div className="panel-head"><h2>{title}</h2>{action}</div>{children}</section>;
}
function Loading() { return <div className="loading-block"><span /><span /><span /></div>; }
function Empty({ text }: { text: string }) { return <div className="table-empty">{text}</div>; }

// ---------------------------------------------------------------- dashboard

type PlatformDashboard = {
  store: { ordersToday: number; pendingOrders: number; monthRevenue: number; lowStock: number };
  wholesale: { pendingOrders: number; awaitingPayment: number; pendingApplications: number; partners: number };
  sim: { available: number; reserved: number; pendingTransfers: number; sold: number };
  repairs: { openTickets: number; quotesPending: number; deliveredMonth: number };
  finance: { todayIncome: number; todayExpense: number; monthIncome: number; monthExpense: number; trend: Array<{ day: string; income: number; expense: number }> };
  storeTrend: Array<{ day: string; orders: number; sales: number }>;
  simStatuses: Array<{ status: string; value: number }>;
  repairStages: Array<{ status: string; value: number }>;
  customers: number;
  unreadNotifications: number;
};

const simStatusTone: Record<string, string> = {
  AVAILABLE: 'var(--lux-accent)', RESERVED: 'var(--lux-warn)', SOLD: 'var(--lux-success)', INACTIVE: 'var(--lux-faint)',
};
const simStatusText: Record<string, string> = {
  AVAILABLE: 'آزاد', RESERVED: 'رزروشده', SOLD: 'فروخته‌شده', INACTIVE: 'غیرفعال',
};
const repairStageTone: Record<string, string> = {
  RECEIVED: 'var(--lux-info)', DIAGNOSING: '#8B5CF6', AWAITING_PARTS: 'var(--lux-warn)',
  IN_REPAIR: 'var(--lux-accent)', READY: 'var(--lux-success)', DELIVERED: 'var(--lux-muted)', CANCELED: 'var(--lux-danger)',
};
const repairStageText: Record<string, string> = {
  RECEIVED: 'دریافت‌شده', DIAGNOSING: 'عیب‌یابی', AWAITING_PARTS: 'منتظر قطعه',
  IN_REPAIR: 'در حال تعمیر', READY: 'آماده تحویل', DELIVERED: 'تحویل‌شده', CANCELED: 'لغوشده',
};

const modCardIcons = { store: ShoppingBag, sim: Smartphone, wholesale: Boxes, repairs: Wrench };

function ModuleCard({ tone, title, subtitle, stats, trend, to, icon: Icon }: {
  tone: string; ink: string; title: string; subtitle: string;
  stats: Array<{ value: string; label: string }>;
  trend?: Array<{ label: string; value: number }>;
  to: string; icon: typeof ShoppingBag;
}) {
  return <Link className="af-mod-card" to={to} style={{ '--mod-tone': tone } as React.CSSProperties}>
    <span className="af-mod-card__glow" aria-hidden="true"/>
    <div className="af-mod-card__top">
      <span className="af-mod-card__badge"><Icon size={15}/>{title}</span>
      <small>{subtitle}</small>
    </div>
    <div className="af-mod-card__stats">
      {stats.map((stat) => <div className="af-mod-card__stat" key={stat.label}><b>{stat.value}</b><small>{stat.label}</small></div>)}
    </div>
    {trend && <div className="af-mod-card__chart"><MiniBars values={trend.map((t) => t.value)} labels={trend.map((t) => t.label)}/></div>}
  </Link>;
}

export function AdminPlatformDashboardPage() {
  const { data, isLoading } = useQuery({ queryKey: ['platform-dashboard'], queryFn: () => api.get<PlatformDashboard>('/admin/platform/dashboard'), refetchInterval: 30000 });
  if (isLoading || !data) return <Loading />;
  const fa = new Intl.DateTimeFormat('fa-IR', { weekday: 'short' });
  const financeTrend = data.finance.trend ?? [];
  const trendLabels = financeTrend.map((row) => fa.format(new Date(row.day)));
  const storeTrend = (data.storeTrend ?? []).slice(-7);
  const simSegments = (data.simStatuses ?? []).map((row) => ({ label: simStatusText[row.status] ?? row.status, value: row.value, color: simStatusTone[row.status] ?? 'var(--lux-faint)' }));
  const simTotal = (data.simStatuses ?? []).reduce((sum, row) => sum + row.value, 0);
  const repairRows = (data.repairStages ?? []).filter((row) => row.status !== 'DELIVERED' && row.status !== 'CANCELED');
  const repairMax = Math.max(1, ...repairRows.map((row) => row.value));
  return <div className="platform-dashboard af-platform-dash">
    <div className="af-dash-hero">
      <div className="af-dash-hero__copy">
        <span className="af-dash-hero__eyebrow"><ShieldCheck size={14}/> مرکز فرماندهی پلتفرم</span>
        <h2>سه کسب‌وکار، یک نمای واحد</h2>
        <p>پایش زنده فروشگاه، سیم‌کارت، عمده و تعمیرات — به‌روزرسانی خودکار هر ۳۰ ثانیه</p>
      </div>
      <div className="af-dash-hero__stats">
        <div className="af-dash-hero__stat"><b>{data.customers.toLocaleString('fa-IR')}</b><small>مشتریان</small></div>
        <div className="af-dash-hero__stat"><b>{money(data.finance.todayIncome)}</b><small>درآمد امروز</small></div>
        <div className="af-dash-hero__stat"><b>{data.unreadNotifications.toLocaleString('fa-IR')}</b><small>اعلان خوانده‌نشده</small></div>
      </div>
    </div>

    <div className="af-mod-cards">
      <ModuleCard tone="#0F9D6C" ink="#fff" icon={modCardIcons.store} title="فروشگاه" subtitle="خرده‌فروشی آنلاین"
        stats={[
          { value: money(data.store.monthRevenue), label: 'فروش ماه' },
          { value: data.store.ordersToday.toLocaleString('fa-IR'), label: 'سفارش امروز' },
          { value: data.store.pendingOrders.toLocaleString('fa-IR'), label: 'در جریان' },
        ]}
        trend={storeTrend.map((row) => ({ label: fa.format(new Date(row.day)), value: row.orders }))}
        to="/admin"/>
      <ModuleCard tone="#1F6FEB" ink="#fff" icon={modCardIcons.sim} title="سیم‌کارت" subtitle="شماره‌های اختصاصی"
        stats={[
          { value: data.sim.available.toLocaleString('fa-IR'), label: 'شماره آزاد' },
          { value: data.sim.reserved.toLocaleString('fa-IR'), label: 'رزروشده' },
          { value: data.sim.pendingTransfers.toLocaleString('fa-IR'), label: 'درخواست باز' },
        ]}
        to="/admin/sim"/>
      <ModuleCard tone="#E06A1B" ink="#fff" icon={modCardIcons.wholesale} title="عمده‌فروشی" subtitle="شرکای کسب‌وکاری"
        stats={[
          { value: data.wholesale.partners.toLocaleString('fa-IR'), label: 'شریک فعال' },
          { value: data.wholesale.pendingOrders.toLocaleString('fa-IR'), label: 'در انتظار بررسی' },
          { value: data.wholesale.awaitingPayment.toLocaleString('fa-IR'), label: 'در انتظار پرداخت' },
        ]}
        to="/admin/wholesale"/>
      <ModuleCard tone="#8B5CF6" ink="#fff" icon={modCardIcons.repairs} title="تعمیرات" subtitle="مرکز خدمات فنی"
        stats={[
          { value: data.repairs.openTickets.toLocaleString('fa-IR'), label: 'پرونده باز' },
          { value: data.repairs.deliveredMonth.toLocaleString('fa-IR'), label: 'تحویل این ماه' },
          { value: data.repairs.quotesPending.toLocaleString('fa-IR'), label: 'برآورد در انتظار' },
        ]}
        to="/workspace"/>
    </div>

    {data.store.lowStock > 0 && <div className="af-alert-band"><ShieldCheck size={15} /> {data.store.lowStock.toLocaleString('fa-IR')} کالا در آستانه اتمام موجودی است — <Link to="/admin/inventory">بررسی انبار</Link></div>}

    <div className="af-dash-grid af-dash-grid--main">
      <section className="af-panel">
        <div className="af-panel__head">
          <div><h3>دفتر مرکزی مالی — ۱۴ روز اخیر</h3><p>مقایسه روزانه درآمد و هزینه در همه واحدها</p></div>
          <Link className="af-panel__link" to="/admin/finance">دفتر مالی <ArrowLeft size={14}/></Link>
        </div>
        <div className="af-finance-strip">
          <div className="af-finance-pill af-finance-pill--income"><small>درآمد امروز</small><b>{money(data.finance.todayIncome)}</b></div>
          <div className="af-finance-pill af-finance-pill--expense"><small>هزینه امروز</small><b>{money(data.finance.todayExpense)}</b></div>
          <div className="af-finance-pill af-finance-pill--income"><small>درآمد این ماه</small><b>{money(data.finance.monthIncome)}</b></div>
          <div className="af-finance-pill af-finance-pill--expense"><small>هزینه این ماه</small><b>{money(data.finance.monthExpense)}</b></div>
        </div>
        <div style={{ marginTop: 14 }}>
          {financeTrend.length ? <DualBars
            a={financeTrend.map((row) => row.income)}
            b={financeTrend.map((row) => row.expense)}
            labels={trendLabels}
            labelA="درآمد" labelB="هزینه"/>
            : <Empty text="تراکنش مالی ثبت‌شده‌ای در ۱۴ روز اخیر وجود ندارد."/>}
        </div>
      </section>
      <section className="af-panel">
        <div className="af-panel__head">
          <div><h3>وضعیت سیم‌کارت‌ها</h3><p>{simTotal.toLocaleString('fa-IR')} شماره در کاتالوگ</p></div>
          <Link className="af-panel__link" to="/admin/sim">مدیریت <ArrowLeft size={14}/></Link>
        </div>
        {simSegments.length ? <DonutChart segments={simSegments} centerValue={simTotal.toLocaleString('fa-IR')} centerLabel="کل شماره‌ها" size={150} thickness={19}/>
          : <Empty text="کاتالوگ سیم‌کارت خالی است."/>}
        <div className="af-notify-pill" style={{ marginTop: 14 }}>
          <span className="af-notify-pill__icon"><Bell size={18}/></span>
          <div><b>{data.unreadNotifications.toLocaleString('fa-IR')} اعلان خوانده‌نشده</b><small>در مرکز اعلان‌های پنل</small></div>
          <Link className="af-panel__link" style={{ marginInlineStart: 'auto' }} to="/admin/notifications">مشاهده <ArrowLeft size={13}/></Link>
        </div>
      </section>
    </div>

    <div className="af-dash-grid af-dash-grid--half">
      <section className="af-panel">
        <div className="af-panel__head">
          <div><h3>گردش پرونده‌های تعمیرات</h3><p>توزیع پرونده‌ها در مراحل کاری</p></div>
        </div>
        {repairRows.length ? <div className="af-pipe">
          {repairRows.map((row) => <div className="af-pipe__row" key={row.status}>
            <span>{repairStageText[row.status] ?? row.status}</span>
            <div className="af-pipe__track"><i style={{ width: `${Math.max(5, (row.value / repairMax) * 100)}%`, '--pipe-tone': repairStageTone[row.status] ?? 'var(--lux-accent)' } as React.CSSProperties}/></div>
            <b>{row.value.toLocaleString('fa-IR')}</b>
          </div>)}
        </div> : <Empty text="پرونده تعمیراتی ثبت نشده است."/>}
      </section>
      <section className="af-panel">
        <div className="af-panel__head">
          <div><h3>سفارش‌های فروشگاه — هفت روز اخیر</h3><p>تعداد و ارزش سفارش‌های روزانه</p></div>
        </div>
        {storeTrend.length ? <AreaChart
          points={storeTrend.map((row) => ({ label: fa.format(new Date(row.day)), value: row.orders, hint: `${row.orders.toLocaleString('fa-IR')} سفارش · ${money(row.sales)}` }))}
          formatValue={(v) => v.toLocaleString('fa-IR')} height={172}/>
          : <Empty text="سفارشی در هفت روز اخیر ثبت نشده است."/>}
      </section>
    </div>
  </div>;
}

// ---------------------------------------------------------------- SIM admin

type SimStaffRow = {
  id: string; number: string; operator: string; category: string; price: number; status: string; note: string | null;
  activeReservationId: string | null; reservationExpiresAt: string | null; reservationCustomer: string | null;
};
type SimTransferRow = { id: string; referenceNo: string; status: string; requestType: string; requesterName: string; requesterPhone: string; receiverName: string | null; number: string | null; createdAt: string; finalizedAt: string | null };

const simTransferStatusText: Record<string, string> = {
  SUBMITTED: 'ثبت‌شده', UNDER_REVIEW: 'در حال بررسی', AWAITING_OFFICE_VISIT: 'در انتظار مراجعه حضوری',
  DOCUMENTS_REQUIRED: 'نیازمند مدارک', READY_FOR_IN_PERSON: 'آماده انجام حضوری',
  COMPLETED_IN_OFFICE: 'در دفتر تکمیل شد', REJECTED: 'ردشده', CANCELLED: 'لغوشده',
};

export function AdminSimPage() {
  const qc = useQueryClient();
  const [form, setForm] = useState({ number: '', operator: 'MCI', category: 'NORMAL', price: '' });
  const [sellForm, setSellForm] = useState({ cardId: '', customerName: '', customerPhone: '', method: 'CASH' });
  const cards = useQuery({ queryKey: ['admin-sim-cards'], queryFn: () => api.get<{ items: SimStaffRow[] }>('/admin/sim/cards') });
  const transfers = useQuery({ queryKey: ['admin-sim-transfers'], queryFn: () => api.get<{ items: SimTransferRow[] }>('/admin/sim/transfers') });

  const invalidate = async () => {
    await qc.invalidateQueries({ queryKey: ['admin-sim-cards'] });
    await qc.invalidateQueries({ queryKey: ['admin-sim-transfers'] });
    await qc.invalidateQueries({ queryKey: ['platform-dashboard'] });
  };
  const importCard = useMutation({
    mutationFn: () => api.post('/admin/sim/cards', { cards: [{ number: form.number.replace(/\s/g, ''), operator: form.operator, category: form.category, price: Number(form.price) }] }),
    onSuccess: async () => { setForm({ ...form, number: '', price: '' }); await invalidate(); },
  });
  const sell = useMutation({
    mutationFn: () => api.post(`/admin/sim/cards/${sellForm.cardId}/sell`, { customerName: sellForm.customerName, customerPhone: sellForm.customerPhone, method: sellForm.method }),
    onSuccess: async () => { setSellForm({ ...sellForm, cardId: '', customerName: '', customerPhone: '' }); await invalidate(); },
  });
  const setCardStatus = useMutation({
    mutationFn: (input: { id: string; status: string }) => api.patch(`/admin/sim/cards/${input.id}`, { status: input.status }),
    onSuccess: invalidate,
  });
  const setStatus = useMutation({
    mutationFn: (input: { id: string; status: string }) => api.patch(`/admin/sim/transfers/${input.id}/status`, { status: input.status }),
    onSuccess: invalidate,
  });
  const finalize = useMutation({
    mutationFn: (input: { id: string; evidence: string }) => api.post(`/admin/sim/transfers/${input.id}/finalize`, { evidence: input.evidence }),
    onSuccess: invalidate,
  });

  return <div className="admin-stack">
    <Panel title="افزودن شماره به کاتالوگ">
      <div className="admin-form-row">
        <input aria-label="شماره سیم‌کارت" placeholder="شماره (مثلاً 0912…)" value={form.number} onChange={(event) => setForm({ ...form, number: event.target.value })} dir="ltr" />
        <select value={form.operator} onChange={(event) => setForm({ ...form, operator: event.target.value })}>
          <option value="MCI">همراه اول</option><option value="IRANCELL">ایرانسل</option><option value="RIGHTTEL">رایتل</option><option value="OTHER">سایر</option>
        </select>
        <select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
          <option value="NORMAL">معمولی</option><option value="GOLDEN">طلایی</option><option value="SPECIAL">سری‌دار</option><option value="PREMIUM">ویژه</option><option value="CHEAP">اقتصادی</option>
        </select>
        <input aria-label="قیمت به تومان" placeholder="قیمت (تومان)" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} inputMode="numeric" dir="ltr" />
        <button type="button" className="primary-btn" disabled={importCard.isPending || !form.number || !form.price}
          onClick={() => importCard.mutate()}>{importCard.isPending ? <Loader2 size={15} className="spin" /> : <Plus size={15} />} افزودن</button>
      </div>
      {importCard.error && <div className="sim-error">{(importCard.error as Error).message}</div>}
    </Panel>

    <Panel title="کاتالوگ سیم‌کارت">
      {cards.isLoading ? <Loading /> : <div className="table-wrap"><table>
        <thead><tr><th>شماره</th><th>اپراتور</th><th>دسته</th><th>قیمت</th><th>وضعیت</th><th>رزرو</th><th>عملیات</th></tr></thead>
        <tbody>{(cards.data?.items ?? []).map((card) => <tr key={card.id}>
          <td><b dir="ltr">{card.number}</b></td>
          <td>{card.operator === 'MCI' ? 'همراه اول' : card.operator === 'IRANCELL' ? 'ایرانسل' : card.operator === 'RIGHTTEL' ? 'رایتل' : 'سایر'}</td>
          <td>{card.category === 'GOLDEN' ? 'طلایی' : card.category === 'SPECIAL' ? 'سری‌دار' : card.category === 'PREMIUM' ? 'ویژه' : card.category === 'CHEAP' ? 'اقتصادی' : 'معمولی'}</td>
          <td>{money(card.price)}</td>
          <td><span className="status-pill">{card.status === 'AVAILABLE' ? 'آزاد' : card.status === 'RESERVED' ? 'رزروشده' : card.status === 'SOLD' ? 'فروخته‌شده' : 'غیرفعال'}</span></td>
          <td>{card.reservationCustomer ? <span>{card.reservationCustomer}<small> تا {shortDate(card.reservationExpiresAt!)}</small></span> : '—'}</td>
          <td className="table-actions">
            {card.status === 'AVAILABLE' && <button type="button" className="btn-ghost" onClick={() => setCardStatus.mutate({ id: card.id, status: 'UNAVAILABLE' })}>غیرفعال</button>}
            {(card.status === 'UNAVAILABLE' || card.status === 'INACTIVE') && <button type="button" className="btn-ghost" onClick={() => setCardStatus.mutate({ id: card.id, status: 'AVAILABLE' })}>فعال‌سازی</button>}
            {card.status !== 'SOLD' && <button type="button" className="btn-ghost" onClick={() => setSellForm({ ...sellForm, cardId: card.id })}>ثبت فروش حضوری</button>}
          </td>
        </tr>)}</tbody>
      </table>{!cards.data?.items.length && <Empty text="هنوز شماره‌ای ثبت نشده است." />}</div>}
    </Panel>

    {sellForm.cardId && <Panel title="ثبت فروش حضوری و پرداخت دفتری">
      <div className="admin-form-row">
        <input aria-label="نام خریدار" placeholder="نام خریدار" value={sellForm.customerName} onChange={(event) => setSellForm({ ...sellForm, customerName: event.target.value })} />
        <input aria-label="شماره تماس خریدار" placeholder="شماره تماس خریدار" value={sellForm.customerPhone} onChange={(event) => setSellForm({ ...sellForm, customerPhone: event.target.value })} dir="ltr" />
        <select value={sellForm.method} onChange={(event) => setSellForm({ ...sellForm, method: event.target.value })}>
          <option value="CASH">نقدی</option><option value="CARD">کارت‌خوان</option><option value="TRANSFER">حواله</option>
        </select>
        <button type="button" className="primary-btn" disabled={sell.isPending || !sellForm.customerName || !sellForm.customerPhone} onClick={() => sell.mutate()}>{sell.isPending ? <Loader2 size={15} className="spin" /> : <Wallet size={15} />} ثبت فروش</button>
        <button type="button" className="btn-ghost" onClick={() => setSellForm({ cardId: '', customerName: '', customerPhone: '', method: 'CASH' })}><X size={14} /> انصراف</button>
      </div>
      <p className="form-note">ثبت فروش، وجه را در دفتر مرکزی مالی با واحد «سیم‌کارت» ثبت می‌کند. پرداخت آنلاین سیم‌کارت وجود ندارد.</p>
      {sell.error && <div className="sim-error">{(sell.error as Error).message}</div>}
    </Panel>}

    <Panel title="درخواست‌های خرید و انتقال مالیت">
      {transfers.isLoading ? <Loading /> : <div className="table-wrap"><table>
        <thead><tr><th>شناسه</th><th>نوع</th><th>درخواست‌دهنده</th><th>شماره</th><th>وضعیت</th><th>عملیات</th></tr></thead>
        <tbody>{(transfers.data?.items ?? []).map((request) => <tr key={request.id}>
          <td><b dir="ltr">{request.referenceNo}</b></td>
          <td>{request.requestType === 'TRANSFER' ? 'انتقال مالیت' : 'خرید'}</td>
          <td>{request.requesterName}<small>{request.requesterPhone}</small></td>
          <td dir="ltr">{request.number ?? '—'}</td>
          <td><span className="status-pill">{simTransferStatusText[request.status] ?? request.status}</span></td>
          <td className="table-actions">
            {request.status === 'SUBMITTED' && <button type="button" className="btn-ghost" onClick={() => setStatus.mutate({ id: request.id, status: 'UNDER_REVIEW' })}>بررسی</button>}
            {['UNDER_REVIEW', 'DOCUMENTS_REQUIRED'].includes(request.status) && <button type="button" className="btn-ghost" onClick={() => setStatus.mutate({ id: request.id, status: 'AWAITING_OFFICE_VISIT' })}>دعوت حضوری</button>}
            {['AWAITING_OFFICE_VISIT', 'DOCUMENTS_REQUIRED'].includes(request.status) && <button type="button" className="btn-ghost" onClick={() => setStatus.mutate({ id: request.id, status: 'READY_FOR_IN_PERSON' })}>آماده حضوری</button>}
            {['SUBMITTED', 'UNDER_REVIEW', 'AWAITING_OFFICE_VISIT', 'DOCUMENTS_REQUIRED'].includes(request.status) && <button type="button" className="btn-ghost danger" onClick={() => setStatus.mutate({ id: request.id, status: 'REJECTED' })}>رد</button>}
            {request.status === 'READY_FOR_IN_PERSON' && <button type="button" className="primary-btn" disabled={finalize.isPending}
              onClick={() => { const evidence = window.prompt('شرح اقدام حضوری (احراز هویت، امضای مدارک):'); if (evidence && evidence.trim().length >= 5) finalize.mutate({ id: request.id, evidence }); }}>تکمیل در دفتر</button>}
            {request.finalizedAt && <span className="status-pill">{shortDate(request.finalizedAt)}</span>}
          </td>
        </tr>)}</tbody>
      </table>{!transfers.data?.items.length && <Empty text="درخواستی ثبت نشده است." />}</div>}
    </Panel>
    {finalize.error && <div className="sim-error">{(finalize.error as Error).message}</div>}
  </div>;
}

// ---------------------------------------------------------------- wholesale admin

type WholesaleApplicationRow = { id: string; status: string; businessName: string; businessType: string; contactName: string; phone: string; city: string | null; reviewNote: string | null; createdAt: string; customerName: string; email: string };
type WholesaleOrderAdminRow = { id: string; orderNo: string; status: string; total: number; paidAmount: number; businessName: string; deliveryMethod: string; createdAt: string; customerPhone: string };

const wholesaleStatusText: Record<string, string> = {
  PENDING_REVIEW: 'در انتظار بررسی', APPROVED: 'تأییدشده', REJECTED: 'ردشده', AWAITING_PAYMENT: 'در انتظار پرداخت',
  PARTIALLY_PAID: 'پرداخت جزئی', PAID: 'پرداخت کامل', READY_FOR_DELIVERY: 'آماده ارسال', DELIVERED: 'تحویل‌شده',
  COMPLETED: 'تکمیل‌شده', CANCELLED: 'لغوشده',
};

export function AdminWholesalePage() {
  const qc = useQueryClient();
  const applications = useQuery({ queryKey: ['admin-ws-applications'], queryFn: () => api.get<{ items: WholesaleApplicationRow[] }>('/admin/wholesale/applications') });
  const orders = useQuery({ queryKey: ['admin-ws-orders'], queryFn: () => api.get<{ items: WholesaleOrderAdminRow[] }>('/admin/wholesale/orders') });
  const [paymentForm, setPaymentForm] = useState({ orderId: '', amount: '', method: 'IN_PERSON' });
  const invalidate = async () => {
    await qc.invalidateQueries({ queryKey: ['admin-ws-applications'] });
    await qc.invalidateQueries({ queryKey: ['admin-ws-orders'] });
    await qc.invalidateQueries({ queryKey: ['platform-dashboard'] });
  };
  const review = useMutation({
    mutationFn: (input: { id: string; decision: string; note?: string }) => api.post(`/admin/wholesale/applications/${input.id}/review`, { decision: input.decision, note: input.note }),
    onSuccess: invalidate,
  });
  const orderAction = useMutation({
    mutationFn: (input: { id: string; action: 'approve' | 'reject' | 'status'; status?: string }) => {
      if (input.action === 'approve') return api.post(`/admin/wholesale/orders/${input.id}/approve`, {});
      if (input.action === 'reject') return api.post(`/admin/wholesale/orders/${input.id}/reject`, { note: 'رد توسط مدیریت' });
      return api.post(`/admin/wholesale/orders/${input.id}/status`, { status: input.status });
    },
    onSuccess: invalidate,
  });
  const payment = useMutation({
    mutationFn: () => api.post(`/admin/wholesale/orders/${paymentForm.orderId}/payments`, { amount: Number(paymentForm.amount), method: paymentForm.method }),
    onSuccess: async () => { setPaymentForm({ ...paymentForm, orderId: '', amount: '' }); await invalidate(); },
  });

  return <div className="admin-stack">
    <Panel title="درخواست‌های همکاری عمده">
      {applications.isLoading ? <Loading /> : <div className="table-wrap"><table>
        <thead><tr><th>کسب‌وکار</th><th>رابط</th><th>تماس</th><th>وضعیت</th><th>عملیات</th></tr></thead>
        <tbody>{(applications.data?.items ?? []).map((application) => <tr key={application.id}>
          <td><b>{application.businessName}</b><small>{application.city ?? ''}</small></td>
          <td>{application.contactName}</td>
          <td dir="ltr">{application.phone}</td>
          <td><span className="status-pill">{application.status === 'PENDING' ? 'در انتظار بررسی' : application.status === 'UNDER_REVIEW' ? 'در حال بررسی' : application.status === 'APPROVED' ? 'تأییدشده' : 'ردشده'}</span></td>
          <td className="table-actions">
            {['PENDING', 'UNDER_REVIEW'].includes(application.status) && <>
              <button type="button" className="primary-btn" disabled={review.isPending} onClick={() => review.mutate({ id: application.id, decision: 'APPROVED' })}><CheckCircle2 size={14} /> تأیید</button>
              <button type="button" className="btn-ghost danger" disabled={review.isPending} onClick={() => review.mutate({ id: application.id, decision: 'REJECTED', note: 'عدم احراز شرایط همکاری' })}><X size={14} /> رد</button>
            </>}
          </td>
        </tr>)}</tbody>
      </table>{!applications.data?.items.length && <Empty text="درخواست همکاری جدیدی وجود ندارد." />}</div>}
      {review.error && <div className="sim-error">{(review.error as Error).message}</div>}
    </Panel>

    <Panel title="سفارش‌های عمده">
      {orders.isLoading ? <Loading /> : <div className="table-wrap"><table>
        <thead><tr><th>شماره</th><th>کسب‌وکار</th><th>مبلغ</th><th>پرداخت‌شده</th><th>وضعیت</th><th>عملیات</th></tr></thead>
        <tbody>{(orders.data?.items ?? []).map((order) => <tr key={order.id}>
          <td><b dir="ltr">{order.orderNo}</b></td>
          <td>{order.businessName}<small>{order.customerPhone}</small></td>
          <td>{money(order.total)}</td>
          <td>{money(order.paidAmount)}</td>
          <td><span className="status-pill">{wholesaleStatusText[order.status] ?? order.status}</span></td>
          <td className="table-actions">
            {order.status === 'PENDING_REVIEW' && <>
              <button type="button" className="primary-btn" disabled={orderAction.isPending} onClick={() => orderAction.mutate({ id: order.id, action: 'approve' })}>تأیید و رزرو موجودی</button>
              <button type="button" className="btn-ghost danger" disabled={orderAction.isPending} onClick={() => orderAction.mutate({ id: order.id, action: 'reject' })}>رد</button>
            </>}
            {['AWAITING_PAYMENT', 'PARTIALLY_PAID'].includes(order.status) && <button type="button" className="btn-ghost" onClick={() => setPaymentForm({ ...paymentForm, orderId: order.id, amount: String(order.total - order.paidAmount) })}>ثبت پرداخت</button>}
            {order.status === 'PAID' && <button type="button" className="btn-ghost" disabled={orderAction.isPending} onClick={() => orderAction.mutate({ id: order.id, action: 'status', status: 'READY_FOR_DELIVERY' })}>آماده ارسال</button>}
            {order.status === 'READY_FOR_DELIVERY' && <button type="button" className="primary-btn" disabled={orderAction.isPending} onClick={() => orderAction.mutate({ id: order.id, action: 'status', status: 'DELIVERED' })}>تحویل و کسر از انبار</button>}
            {order.status === 'DELIVERED' && <button type="button" className="btn-ghost" disabled={orderAction.isPending} onClick={() => orderAction.mutate({ id: order.id, action: 'status', status: 'COMPLETED' })}>تکمیل</button>}
          </td>
        </tr>)}</tbody>
      </table>{!orders.data?.items.length && <Empty text="سفارش عمده‌ای ثبت نشده است." />}</div>}
      {orderAction.error && <div className="sim-error">{(orderAction.error as Error).message}</div>}
    </Panel>

    {paymentForm.orderId && <Panel title="ثبت پرداخت سفارش عمده">
      <div className="admin-form-row">
        <input aria-label="مبلغ پرداخت به تومان" placeholder="مبلغ (تومان)" value={paymentForm.amount} onChange={(event) => setPaymentForm({ ...paymentForm, amount: event.target.value })} inputMode="numeric" dir="ltr" />
        <select value={paymentForm.method} onChange={(event) => setPaymentForm({ ...paymentForm, method: event.target.value })}>
          <option value="IN_PERSON">حضوری</option><option value="BANK_TRANSFER">حواله بانکی</option><option value="ONLINE">درگاه آنلاین</option>
        </select>
        <button type="button" className="primary-btn" disabled={payment.isPending || !paymentForm.amount} onClick={() => payment.mutate()}>{payment.isPending ? <Loader2 size={15} className="spin" /> : <Wallet size={15} />} ثبت پرداخت</button>
        <button type="button" className="btn-ghost" onClick={() => setPaymentForm({ orderId: '', amount: '', method: 'IN_PERSON' })}><X size={14} /> انصراف</button>
      </div>
      <p className="form-note">تحویل فقط پس از تسویه کامل امکان‌پذیر است؛ خرید اعتباری فعال نیست.</p>
      {payment.error && <div className="sim-error">{(payment.error as Error).message}</div>}
    </Panel>}
  </div>;
}

// ---------------------------------------------------------------- finance admin

type FinanceSummary = { byUnit: Array<{ businessUnit: string; income: number; expense: number; reversal: number }>; totals: { income: number; expense: number; reversal: number }; accounts: Array<{ id: string; name: string; kind: string; balance: number; active: number }> };
type LedgerRow = { id: string; direction: string; businessUnit: string; amount: number; method: string; sourceType: string; reference: string | null; description: string; actorName: string | null; createdAt: string };

export function AdminFinancePage() {
  const qc = useQueryClient();
  const summary = useQuery({ queryKey: ['finance-summary'], queryFn: () => api.get<FinanceSummary>('/admin/finance/summary') });
  const transactions = useQuery({ queryKey: ['finance-transactions'], queryFn: () => api.get<{ items: LedgerRow[] }>('/admin/finance/transactions?limit=120') });
  const [manual, setManual] = useState({ direction: 'EXPENSE', businessUnit: 'GENERAL', amount: '', description: '' });
  const invalidate = async () => {
    await qc.invalidateQueries({ queryKey: ['finance-summary'] });
    await qc.invalidateQueries({ queryKey: ['finance-transactions'] });
    await qc.invalidateQueries({ queryKey: ['platform-dashboard'] });
  };
  const record = useMutation({
    mutationFn: () => api.post('/admin/finance/transactions', { direction: manual.direction, businessUnit: manual.businessUnit, amount: Number(manual.amount), description: manual.description }),
    onSuccess: async () => { setManual({ ...manual, amount: '', description: '' }); await invalidate(); },
  });
  const reverse = useMutation({
    mutationFn: (input: { id: string; description: string }) => api.post(`/admin/finance/transactions/${input.id}/reversal`, { description: input.description }),
    onSuccess: invalidate,
  });

  const unitText: Record<string, string> = { STORE: 'فروشگاه', WHOLESALE: 'عمده', SIM: 'سیم‌کارت', REPAIR: 'تعمیرات', GENERAL: 'عمومی' };
  return <div className="admin-stack">
    <div className="stat-grid stat-grid--finance">
      <div className="stat-card"><small>درآمد کل</small><b>{money(summary.data?.totals.income ?? 0)}</b></div>
      <div className="stat-card"><small>هزینه کل</small><b>{money(summary.data?.totals.expense ?? 0)}</b></div>
      <div className="stat-card"><small>اصلاحات</small><b>{money(summary.data?.totals.reversal ?? 0)}</b></div>
    </div>
    <div className="stat-grid">
      {(summary.data?.byUnit ?? []).map((unit) => <div key={unit.businessUnit} className="stat-card"><small>{unitText[unit.businessUnit] ?? unit.businessUnit}</small><b>{money(unit.income - unit.expense - unit.reversal)}</b><span>درآمد: {money(unit.income)} · هزینه: {money(unit.expense)}</span></div>)}
    </div>
    <Panel title="ثبت دستی تراکنش (هزینه/درآمد عمومی)">
      <div className="admin-form-row">
        <select value={manual.direction} onChange={(event) => setManual({ ...manual, direction: event.target.value })}>
          <option value="EXPENSE">هزینه</option><option value="INCOME">درآمد</option>
        </select>
        <select value={manual.businessUnit} onChange={(event) => setManual({ ...manual, businessUnit: event.target.value })}>
          {Object.entries(unitText).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <input aria-label="مبلغ تراکنش به تومان" placeholder="مبلغ (تومان)" value={manual.amount} onChange={(event) => setManual({ ...manual, amount: event.target.value })} inputMode="numeric" dir="ltr" />
        <input aria-label="شرح تراکنش" placeholder="شرح تراکنش" value={manual.description} onChange={(event) => setManual({ ...manual, description: event.target.value })} />
        <button type="button" className="primary-btn" disabled={record.isPending || !manual.amount || !manual.description} onClick={() => record.mutate()}>{record.isPending ? <Loader2 size={15} className="spin" /> : <Plus size={15} />} ثبت</button>
      </div>
      {record.error && <div className="sim-error">{(record.error as Error).message}</div>}
    </Panel>
    <Panel title="دفتر مرکزی مالی (تاریخچه تغییرناپذیر)">
      {transactions.isLoading ? <Loading /> : <div className="table-wrap"><table>
        <thead><tr><th>تاریخ</th><th>واحد</th><th>نوع</th><th>مبلغ</th><th>روش</th><th>منبع</th><th>شرح</th><th>عملیات</th></tr></thead>
        <tbody>{(transactions.data?.items ?? []).map((entry) => <tr key={entry.id}>
          <td>{shortDate(entry.createdAt)}</td>
          <td>{unitText[entry.businessUnit] ?? entry.businessUnit}</td>
          <td><span className="status-pill">{entry.direction === 'INCOME' ? 'درآمد' : entry.direction === 'EXPENSE' ? 'هزینه' : 'اصلاح'}</span></td>
          <td>{money(entry.amount)}</td>
          <td>{entry.method === 'CASH' ? 'نقدی' : entry.method === 'CARD' ? 'کارت' : entry.method === 'TRANSFER' ? 'حواله' : entry.method === 'ONLINE' ? 'آنلاین' : 'سایر'}</td>
          <td dir="ltr">{entry.sourceType}</td>
          <td>{entry.description}</td>
          <td className="table-actions">{entry.direction !== 'REVERSAL' && <button type="button" className="btn-ghost" disabled={reverse.isPending}
            onClick={() => { const description = window.prompt('شرح اصلاح:'); if (description && description.trim().length >= 3) reverse.mutate({ id: entry.id, description }); }}><Undo2 size={14} /> اصلاح</button>}</td>
        </tr>)}</tbody>
      </table>{!transactions.data?.items.length && <Empty text="هنوز تراکنشی ثبت نشده است." />}</div>}
      {reverse.error && <div className="sim-error">{(reverse.error as Error).message}</div>}
    </Panel>
  </div>;
}

// ---------------------------------------------------------------- loyalty admin

type LoyaltyRow = { accountId: string; points: number; lifetimeEarned: number; tier: string; customerName: string; phone: string; email: string };
type LoyaltySettings = { rules: { earnStep: number; redeemPointValue: number; minimumRedeemPoints: number; enabled: boolean } };

export function AdminLoyaltyPage() {
  const qc = useQueryClient();
  const accounts = useQuery({ queryKey: ['loyalty-accounts'], queryFn: () => api.get<{ items: LoyaltyRow[]; rules: LoyaltySettings['rules'] }>('/admin/loyalty/accounts') });
  const [adjust, setAdjust] = useState({ accountId: '', points: '', direction: 'EARN', description: '' });
  const [rules, setRules] = useState<LoyaltySettings['rules'] | null>(null);
  const invalidate = async () => { await qc.invalidateQueries({ queryKey: ['loyalty-accounts'] }); };
  const adjustMutation = useMutation({
    mutationFn: () => api.post('/admin/loyalty/adjust', { customerAccountId: adjust.accountId, points: Number(adjust.points), direction: adjust.direction, description: adjust.description }),
    onSuccess: async () => { setAdjust({ accountId: '', points: '', direction: 'EARN', description: '' }); await invalidate(); },
  });
  const saveRules = useMutation({
    mutationFn: () => api.put('/admin/loyalty/settings', rules),
    onSuccess: invalidate,
  });
  const currentRules = rules ?? accounts.data?.rules ?? null;
  return <div className="admin-stack">
    {currentRules && <Panel title="قواعد امتیازدهی">
      <div className="admin-form-row">
        <label className="admin-inline-field"><span>گام کسب امتیاز (تومان)</span><input value={currentRules.earnStep} onChange={(event) => setRules({ ...currentRules, earnStep: Number(event.target.value) || 0 })} inputMode="numeric" dir="ltr" /></label>
        <label className="admin-inline-field"><span>ارزش هر امتیاز (تومان)</span><input value={currentRules.redeemPointValue} onChange={(event) => setRules({ ...currentRules, redeemPointValue: Number(event.target.value) || 0 })} inputMode="numeric" dir="ltr" /></label>
        <label className="admin-inline-field"><span>حداقل امتیاز قابل استفاده</span><input value={currentRules.minimumRedeemPoints} onChange={(event) => setRules({ ...currentRules, minimumRedeemPoints: Number(event.target.value) || 1 })} inputMode="numeric" dir="ltr" /></label>
        <label className="admin-inline-field admin-inline-field--check"><span>فعال</span><input type="checkbox" checked={currentRules.enabled} onChange={(event) => setRules({ ...currentRules, enabled: event.target.checked })} /></label>
        <button type="button" className="primary-btn" disabled={saveRules.isPending} onClick={() => saveRules.mutate()}>ذخیره قواعد</button>
      </div>
      {saveRules.isSuccess && <div className="sim-success"><CheckCircle2 size={15} /> قواعد ذخیره شد.</div>}
    </Panel>}
    <Panel title="حساب‌های امتیازی مشتریان">
      {accounts.isLoading ? <Loading /> : <div className="table-wrap"><table>
        <thead><tr><th>مشتری</th><th>تماس</th><th>امتیاز</th><th>مجموع</th><th>سطح</th><th>عملیات</th></tr></thead>
        <tbody>{(accounts.data?.items ?? []).map((account) => <tr key={account.accountId}>
          <td><b>{account.customerName}</b></td><td dir="ltr">{account.phone}</td>
          <td><b>{account.points.toLocaleString('fa-IR')}</b></td><td>{account.lifetimeEarned.toLocaleString('fa-IR')}</td>
          <td>{account.tier === 'GOLD' ? 'طلایی' : account.tier === 'SILVER' ? 'نقره‌ای' : 'برنزی'}</td>
          <td className="table-actions"><button type="button" className="btn-ghost" onClick={() => setAdjust({ ...adjust, accountId: account.accountId })}>اصلاح امتیاز</button></td>
        </tr>)}</tbody>
      </table>{!accounts.data?.items.length && <Empty text="هنوز حساب امتیازی ایجاد نشده است." />}</div>}
    </Panel>
    {adjust.accountId && <Panel title="اصلاح دستی امتیاز">
      <div className="admin-form-row">
        <select value={adjust.direction} onChange={(event) => setAdjust({ ...adjust, direction: event.target.value })}>
          <option value="EARN">افزایش</option><option value="REDEEM">کاهش</option>
        </select>
        <input aria-label="تعداد امتیاز" placeholder="تعداد امتیاز" value={adjust.points} onChange={(event) => setAdjust({ ...adjust, points: event.target.value })} inputMode="numeric" dir="ltr" />
        <input aria-label="شرح اصلاح امتیاز" placeholder="شرح اصلاح" value={adjust.description} onChange={(event) => setAdjust({ ...adjust, description: event.target.value })} />
        <button type="button" className="primary-btn" disabled={adjustMutation.isPending || !adjust.points || !adjust.description} onClick={() => adjustMutation.mutate()}>ثبت اصلاح</button>
        <button type="button" className="btn-ghost" onClick={() => setAdjust({ accountId: '', points: '', direction: 'EARN', description: '' })}><X size={14} /> انصراف</button>
      </div>
      {adjustMutation.error && <div className="sim-error">{(adjustMutation.error as Error).message}</div>}
    </Panel>}
  </div>;
}

// ---------------------------------------------------------------- notifications admin

type AdminNotification = { id: string; audience: string; module: string; category: string; priority: string; title: string; body: string; readAt: string | null; createdAt: string };
type OutboxRow = { id: string; channel: string; recipient: string; module: string; status: string; provider: string | null; errorMessage: string | null; createdAt: string; sentAt: string | null };

export function AdminNotificationsPage() {
  const qc = useQueryClient();
  const [moduleFilter, setModuleFilter] = useState('');
  const notifications = useQuery({
    queryKey: ['admin-notifications', moduleFilter],
    queryFn: () => api.get<{ items: AdminNotification[]; unread: number }>(`/admin/notifications${moduleFilter ? `?module=${moduleFilter}` : ''}`),
  });
  const outbox = useQuery({ queryKey: ['admin-outbox'], queryFn: () => api.get<{ items: OutboxRow[]; providerConfigured: boolean }>('/admin/messages') });
  const markRead = useMutation({
    mutationFn: (id: string) => api.post(`/admin/notifications/${id}/read`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-notifications'] }),
  });
  const processOutbox = useMutation({
    mutationFn: () => api.post('/admin/messages/process', {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-outbox'] }),
  });
  const moduleText: Record<string, string> = { STORE: 'فروشگاه', WHOLESALE: 'عمده', SIM: 'سیم‌کارت', REPAIR: 'تعمیرات', FINANCE: 'مالی', ACCOUNT: 'حساب', PLATFORM: 'پلتفرم' };
  return <div className="admin-stack">
    <Panel title="مرکز اعلان‌ها" action={
      <div className="panel-filter">{['', 'STORE', 'WHOLESALE', 'SIM', 'REPAIR', 'FINANCE'].map((module) => (
        <button key={module || 'all'} type="button" className={moduleFilter === module ? 'active' : ''} onClick={() => setModuleFilter(module)}>{module ? moduleText[module] : 'همه'}</button>
      ))}</div>
    }>
      {notifications.isLoading ? <Loading /> : <div className="notification-list">
        {(notifications.data?.items ?? []).map((notification) => (
          <article key={notification.id} className={`notification-card ${notification.readAt ? '' : 'unread'}`}>
            <header><span className="notification-module">{moduleText[notification.module] ?? notification.module}</span>
              <span className="notification-module">{notification.audience === 'STAFF' ? 'پنل' : 'مشتری'}</span>
              {notification.priority !== 'NORMAL' && <span className={`notification-priority prio-${notification.priority.toLowerCase()}`}>{notification.priority === 'CRITICAL' ? 'فوری' : 'مهم'}</span>}
              <time>{shortDate(notification.createdAt)}</time></header>
            <b>{notification.title}</b>
            {notification.body && <p>{notification.body}</p>}
            {!notification.readAt && <footer><button type="button" onClick={() => markRead.mutate(notification.id)}><CheckCircle2 size={13} /> خوانده شد</button></footer>}
          </article>
        ))}
        {!notifications.data?.items.length && <Empty text="اعلانی وجود ندارد." />}
      </div>}
    </Panel>
    <Panel title="صف پیام‌های خروجی (SMS)" action={
      <button type="button" className="btn-ghost" disabled={processOutbox.isPending || !outbox.data?.providerConfigured} onClick={() => processOutbox.mutate()}><RefreshCw size={14} /> تلاش برای ارسال صف</button>
    }>
      {!outbox.data?.providerConfigured && <div className="sim-office-notice"><Bell size={15} /> ارائه‌دهنده پیامک پیکربندی نشده است؛ پیام‌ها فقط در صف ثبت می‌شوند و وضعیت «ارسال‌شده» به‌دروغ ثبت نمی‌شود.</div>}
      {outbox.isLoading ? <Loading /> : <div className="table-wrap"><table>
        <thead><tr><th>گیرنده</th><th>واحد</th><th>وضعیت</th><th>ارائه‌دهنده</th><th>تاریخ</th></tr></thead>
        <tbody>{(outbox.data?.items ?? []).map((message) => <tr key={message.id}>
          <td dir="ltr">{message.recipient}</td>
          <td>{moduleText[message.module] ?? message.module}</td>
          <td><span className="status-pill">{message.status === 'SENT' ? 'ارسال‌شده' : message.status === 'PENDING' ? 'در صف' : message.status === 'FAILED' ? 'ناموفق' : 'رد‌شده (بدون ارائه‌دهنده)'}</span></td>
          <td>{message.provider ?? '—'}</td>
          <td>{shortDate(message.createdAt)}</td>
        </tr>)}</tbody>
      </table>{!outbox.data?.items.length && <Empty text="صف پیام خالی است." />}</div>}
    </Panel>
  </div>;
}

// ---------------------------------------------------------------- banners admin

type AdminBanner = { id: string; title: string; description: string | null; image: string | null; ctaLabel: string | null; ctaLink: string | null; sortOrder: number; startsAt: string | null; endsAt: string | null; active: boolean | number };

export function AdminBannersPage() {
  const qc = useQueryClient();
  const banners = useQuery({ queryKey: ['admin-banners'], queryFn: () => api.get<{ items: AdminBanner[] }>('/admin/banners') });
  const [form, setForm] = useState({ title: '', description: '', ctaLabel: '', ctaLink: '', sortOrder: '0', image: '' });
  const invalidate = () => qc.invalidateQueries({ queryKey: ['admin-banners'] });
  const create = useMutation({
    mutationFn: () => api.post('/admin/banners', {
      title: form.title, description: form.description || undefined, ctaLabel: form.ctaLabel || undefined,
      ctaLink: form.ctaLink || undefined, image: form.image || undefined, sortOrder: Number(form.sortOrder) || 0, active: true,
    }),
    onSuccess: async () => { setForm({ title: '', description: '', ctaLabel: '', ctaLink: '', sortOrder: '0', image: '' }); invalidate(); },
  });
  const toggle = useMutation({
    mutationFn: (input: { id: string; active: boolean }) => api.patch(`/admin/banners/${input.id}`, { active: input.active }),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/banners/${id}`),
    onSuccess: invalidate,
  });
  return <div className="admin-stack">
    <Panel title="بنر تبلیغاتی جدید">
      <div className="admin-form-row">
        <input aria-label="عنوان بنر" placeholder="عنوان بنر" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
        <input aria-label="متن کوتاه بنر" placeholder="متن کوتاه" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
        <input aria-label="متن دکمه بنر" placeholder="متن دکمه" value={form.ctaLabel} onChange={(event) => setForm({ ...form, ctaLabel: event.target.value })} />
        <input aria-label="مقصد دکمه بنر" placeholder="مقصد دکمه (/shop/products …)" value={form.ctaLink} onChange={(event) => setForm({ ...form, ctaLink: event.target.value })} dir="ltr" />
        <input aria-label="ترتیب نمایش بنر" placeholder="ترتیب" value={form.sortOrder} onChange={(event) => setForm({ ...form, sortOrder: event.target.value })} inputMode="numeric" dir="ltr" />
        <button type="button" className="primary-btn" disabled={create.isPending || !form.title} onClick={() => create.mutate()}>{create.isPending ? <Loader2 size={15} className="spin" /> : <Plus size={15} />} افزودن</button>
      </div>
      {create.error && <div className="sim-error">{(create.error as Error).message}</div>}
    </Panel>
    <Panel title="بنرهای ثبت‌شده">
      {banners.isLoading ? <Loading /> : <div className="table-wrap"><table>
        <thead><tr><th>عنوان</th><th>دکمه</th><th>ترتیب</th><th>وضعیت</th><th>عملیات</th></tr></thead>
        <tbody>{(banners.data?.items ?? []).map((banner) => <tr key={banner.id}>
          <td><b>{banner.title}</b><small>{banner.description ?? ''}</small></td>
          <td>{banner.ctaLabel ? `${banner.ctaLabel} → ${banner.ctaLink ?? ''}` : '—'}</td>
          <td>{banner.sortOrder.toLocaleString('fa-IR')}</td>
          <td><span className="status-pill">{banner.active ? 'فعال' : 'غیرفعال'}</span></td>
          <td className="table-actions">
            <button type="button" className="btn-ghost" onClick={() => toggle.mutate({ id: banner.id, active: !banner.active })}>{banner.active ? 'غیرفعال' : 'فعال'}</button>
            <button type="button" className="btn-ghost danger" onClick={() => remove.mutate(banner.id)}><X size={14} /> حذف</button>
          </td>
        </tr>)}</tbody>
      </table>{!banners.data?.items.length && <Empty text="بنری ثبت نشده است." />}</div>}
    </Panel>
  </div>;
}

// ---------------------------------------------------------------- audit admin

type PlatformAuditRow = { id: string; actorType: string; actorName: string | null; module: string; action: string; entityType: string; entityId: string | null; createdAt: string };

export function AdminPlatformAuditPage() {
  const [moduleFilter, setModuleFilter] = useState('');
  const audit = useQuery({
    queryKey: ['platform-audit', moduleFilter],
    queryFn: () => api.get<{ items: PlatformAuditRow[] }>(`/admin/audit${moduleFilter ? `?module=${moduleFilter}` : ''}`),
  });
  const moduleText: Record<string, string> = { STORE: 'فروشگاه', WHOLESALE: 'عمده', SIM: 'سیم‌کارت', REPAIR: 'تعمیرات', FINANCE: 'مالی', LOYALTY: 'امتیاز', PLATFORM: 'پلتفرم' };
  return <div className="admin-stack">
    <Panel title="گزارش حسابرسی پلتفرم" action={
      <div className="panel-filter">{['', 'STORE', 'WHOLESALE', 'SIM', 'REPAIR', 'FINANCE'].map((module) => (
        <button key={module || 'all'} type="button" className={moduleFilter === module ? 'active' : ''} onClick={() => setModuleFilter(module)}>{module ? moduleText[module] : 'همه'}</button>
      ))}</div>
    }>
      {audit.isLoading ? <Loading /> : <div className="table-wrap"><table>
        <thead><tr><th>زمان</th><th>بخش</th><th>اقدام</th><th>موضوع</th><th>عامل</th></tr></thead>
        <tbody>{(audit.data?.items ?? []).map((entry) => <tr key={entry.id}>
          <td>{shortDate(entry.createdAt)}</td>
          <td>{moduleText[entry.module] ?? entry.module}</td>
          <td dir="ltr"><b>{entry.action}</b></td>
          <td dir="ltr">{entry.entityType}<small>{entry.entityId?.slice(0, 8)}</small></td>
          <td>{entry.actorName ?? (entry.actorType === 'CUSTOMER' ? 'مشتری' : entry.actorType === 'SYSTEM' ? 'سیستم' : '—')}</td>
        </tr>)}</tbody>
      </table>{!audit.data?.items.length && <Empty text="رویدادی ثبت نشده است." />}</div>}
    </Panel>
  </div>;
}
