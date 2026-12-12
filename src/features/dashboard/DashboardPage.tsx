import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, ArrowUpLeft, Boxes, CalendarDays, CheckCircle2, ChevronLeft,
  ClipboardList, Plus, ReceiptText, ShieldAlert, Smartphone, Sparkles, Users,
  Wallet, Wrench, ArrowUpRight, CreditCard, type LucideIcon,
} from 'lucide-react';
import { StatusBadge } from '../../components/StatusBadge';
import { EmptyState } from '../../components/EmptyState';
import { AreaChart, DonutChart, RadialGauge } from '../../components/charts';
import { api } from '../../lib/api';
import { formatDate, formatMoney, formatNumber } from '../../lib/format';
import type { Ticket } from '../../lib/types';
import { useAuth } from '../../lib/auth';

interface DashboardData {
  kpis: { openTickets: number; revenueToday: number; outstanding: number; ready: number; lowStock: number };
  statusCounts: Record<string, number>;
  recent: Ticket[];
  technicians: Array<{ id: string; name: string; activeTickets: number }>;
  finance?: { monthRevenue: number; unpaidInvoices: number; weeklyRevenue: Array<{ day: string; amount: number }>; recentPayments: Array<{ id: string; amount: number; method: string; paidAt: string; invoiceNo: string; customerName: string; ticketNo: string }> } | null;
  intake14: Array<{ day: string; count: number }>;
  completedMonth: number;
}

const stages = [
  { key: 'RECEIVED', label: 'دریافت‌شده', color: 'received' },
  { key: 'DIAGNOSING', label: 'در حال عیب‌یابی', color: 'diagnosing' },
  { key: 'AWAITING_PARTS', label: 'منتظر قطعه', color: 'parts' },
  { key: 'IN_REPAIR', label: 'در حال تعمیر', color: 'repair' },
  { key: 'READY', label: 'آماده تحویل', color: 'ready' },
];

function Stat({ label, value, caption, icon: Icon, tone, loading }: {
  label: string; value: string; caption: string; icon: LucideIcon;
  tone: 'mint' | 'blue' | 'orange' | 'purple'; loading: boolean;
}) {
  return <article className={`ax-work-stat ax-work-stat--${tone}`}>
    <div className="ax-work-stat__top"><span>{label}</span><i><Icon size={19}/></i></div>
    {loading ? <span className="ax-work-stat__skeleton" aria-label="در حال دریافت اطلاعات"/> : <strong>{value}</strong>}
    <small>{caption}</small>
  </article>;
}

const stageTones: Record<string, string> = {
  RECEIVED: 'var(--lux-info)', DIAGNOSING: '#8B5CF6', AWAITING_PARTS: 'var(--lux-warn)',
  IN_REPAIR: 'var(--lux-accent)', READY: 'var(--lux-success)', DELIVERED: 'var(--lux-muted)', CANCELED: 'var(--lux-danger)',
};

export function DashboardPage() {
  const { user } = useAuth();
  const { data, isLoading, error } = useQuery({ queryKey: ['dashboard'], queryFn: () => api.get<DashboardData>('/dashboard') });
  const canSeeMoney = user?.role === 'OWNER' || user?.role === 'CASHIER';
  const firstName = user?.name?.trim().split(/\s+/)[0] ?? 'همکار';
  const today = useMemo(() => new Intl.DateTimeFormat('fa-IR', { dateStyle: 'full' }).format(new Date()), []);
  const counts = data?.statusCounts ?? {};
  const finance = data?.finance ?? null;
  const maxStage = Math.max(1, ...stages.map((stage) => counts[stage.key] ?? 0));
  const attentionCount = (data?.kpis.ready ?? 0) + (user?.role === 'OWNER' ? (data?.kpis.lowStock ?? 0) : 0);

  return <div className="ax-page-container ax-workspace-dashboard">
    <section className="ax-workspace-heading">
      <div><span className="ax-workspace-eyebrow"><Sparkles size={14}/> فضای کاری</span><h1>سلام {firstName}، <em>خوش آمدید.</em></h1><p>در یک نگاه ببینید امروز چه کارهایی در تعمیرگاه جریان دارد و کدام مورد به پیگیری نیاز دارد.</p></div>
      <div className="ax-workspace-heading__meta"><span><CalendarDays size={16}/>{today}</span><span className={`ax-role-pill ax-role-pill--${user?.role?.toLowerCase()}`}>{user?.role === 'OWNER' ? 'مدیر مجموعه' : user?.role === 'CASHIER' ? 'پذیرش و صندوق' : 'تیم فنی'}</span></div>
    </section>

    <section className="ax-work-hero">
      <div className="ax-work-hero__content"><span className="ax-work-hero__kicker"><i/> نمای کلی عملیات</span><h2>کارها را جلو ببرید،<br/><em>نه اینکه دنبالشان بگردید.</em></h2><p>پرونده‌های جاری، وضعیت تعمیرها و موارد آماده تحویل از همین میز کار قابل دسترسی‌اند.</p>
        <div className="ax-work-hero__actions">{user?.role !== 'TECHNICIAN' && <Link className="ax-button ax-button--work-primary" to="/workspace/tickets?new=1"><Plus size={18}/> پذیرش دستگاه جدید</Link>}<Link className="ax-button ax-button--work-ghost" to="/workspace/tickets">مشاهده پرونده‌ها <ArrowLeft size={17}/></Link></div>
      </div>
      <div className="ax-work-hero__visual" aria-hidden="true"><div className="ax-work-hero__ring ax-work-hero__ring--one"/><div className="ax-work-hero__ring ax-work-hero__ring--two"/><div className="ax-work-hero__device"><div/><span><Wrench size={28}/></span><b>مدیریت</b><small>مدیریت تعمیرات</small></div><div className="ax-work-hero__floating"><CheckCircle2 size={16}/><span>فرآیندها تحت کنترل شما</span></div></div>
      <span className="ax-work-hero__index">۰۱ / کنترل روزانه</span>
    </section>

    {error && <div className="ax-inline-alert ax-inline-alert--error">دریافت اطلاعات داشبورد ناموفق بود. اتصال به سرور را بررسی کنید و دوباره تلاش کنید.</div>}

    <section className={`ax-work-stats${canSeeMoney ? '' : ' ax-work-stats--technician'}`} aria-label="شاخص‌های کلیدی تعمیرگاه">
      <Stat label="پرونده‌های باز" value={formatNumber(data?.kpis.openTickets ?? 0)} caption="در جریان پذیرش، بررسی یا تعمیر" icon={ClipboardList} tone="mint" loading={isLoading}/>
      {canSeeMoney && <Stat label="دریافتی امروز" value={formatMoney(data?.kpis.revenueToday ?? 0)} caption="مجموع پرداخت‌های ثبت‌شده امروز" icon={Wallet} tone="blue" loading={isLoading}/ >}
      {canSeeMoney && <Stat label="مانده دریافتنی" value={formatMoney(data?.kpis.outstanding ?? 0)} caption="مانده فاکتورهای تسویه‌نشده" icon={ReceiptText} tone="orange" loading={isLoading}/ >}
      <Stat label="آماده تحویل" value={formatNumber(data?.kpis.ready ?? 0)} caption="منتظر هماهنگی و مراجعه مشتری" icon={Smartphone} tone="purple" loading={isLoading}/>
    </section>

    {canSeeMoney && <section className="ax-finance-overview-panel">
      <div className="ax-finance-overview-heading"><div><span className="ax-work-section-kicker">نمای مالی</span><h2>نبض مالی فروشگاه</h2><p>مبالغ بر اساس پرداخت‌هایی است که در سیستم ثبت شده‌اند؛ نه صرفاً فاکتورهای صادرشده.</p></div><Link to="/workspace/invoices" className="ax-finance-overview-link">مدیریت فاکتورها <ArrowLeft size={15}/></Link></div>
      <div className="ax-finance-overview-grid">
        <article className="ax-finance-balance-card"><div className="ax-finance-balance-card__top"><span>دریافتی این ماه</span><span><Wallet size={18}/></span></div><strong>{isLoading ? '—' : formatMoney(finance?.monthRevenue ?? 0)}</strong><small><ArrowUpRight size={13}/> بر پایه تراکنش‌های ثبت‌شده از ابتدای ماه</small><div className="ax-finance-balance-card__bottom"><span>دریافتی امروز</span><b>{formatMoney(data?.kpis.revenueToday ?? 0)}</b></div></article>
        <article className="ax-finance-outstanding-card"><div><span>مطالبات باز</span><i><ReceiptText size={18}/></i></div><strong>{isLoading ? '—' : formatMoney(data?.kpis.outstanding ?? 0)}</strong><small>{formatNumber(finance?.unpaidInvoices ?? 0)} فاکتور با مانده پرداخت</small><Link to="/workspace/invoices">بررسی مانده‌ها <ArrowLeft size={14}/></Link></article>
        <article className="ax-finance-week-card"><div className="ax-finance-week-card__heading"><div><span>دریافتی هفت روز اخیر</span><small>جمع روزانه پرداخت‌ها</small></div><CreditCard size={18}/></div>{isLoading ? <div className="ax-finance-chart-skeleton"/> : <div className="ax-finance-week-chart">{Array.from({ length: 7 }, (_, index) => { const day = new Date(); day.setDate(day.getDate() - (6 - index)); const key = `${day.getFullYear()}-${String(day.getMonth()+1).padStart(2,'0')}-${String(day.getDate()).padStart(2,'0')}`; const amount = finance?.weeklyRevenue.find((item) => item.day === key)?.amount ?? 0; const max = Math.max(1, ...(finance?.weeklyRevenue.map((item) => item.amount) ?? [0])); return <div className="ax-finance-chart-day" key={key} title={formatMoney(amount)}><progress className="ax-chart-meter ax-chart-meter--vertical" max={100} value={amount ? Math.max(8, amount / max * 100) : 3} aria-label={formatMoney(amount)}/><small>{new Intl.DateTimeFormat('fa-IR', { day: 'numeric' }).format(day)}</small></div>; })}</div>}</article>
      </div>
      <div className="ax-finance-recent-payments"><div className="ax-finance-recent-payments__heading"><div><b>آخرین دریافت‌ها</b><small>تراکنش‌های ثبت‌شده در صندوق</small></div><Link to="/workspace/invoices">مشاهده همه <ArrowLeft size={14}/></Link></div>{finance?.recentPayments.length ? finance.recentPayments.slice(0,5).map((payment) => <div className="ax-finance-payment-row" key={payment.id}><span className="ax-finance-payment-icon"><CreditCard size={17}/></span><span><b>{payment.customerName}</b><small><bdi dir="ltr">{payment.invoiceNo}</bdi> · {payment.method === 'CASH' ? 'نقدی' : payment.method === 'CARD' ? 'کارت' : 'انتقال'}</small></span><strong>{formatMoney(payment.amount)}</strong><time>{formatDate(payment.paidAt)}</time></div>) : <div className="ax-finance-payments-empty">تاکنون پرداختی در سیستم ثبت نشده است.</div>}</div>
    </section>}

    <section className="af-dash-grid af-dash-grid--half">
      <section className="af-panel">
        <div className="af-panel__head">
          <div><span className="ax-work-section-kicker">روند ورودی</span><h3>پذیرش دستگاه در ۱۴ روز اخیر</h3><p>تعداد دستگاه‌های پذیرش‌شده در هر روز</p></div>
          <Link to="/workspace/tickets" className="af-panel__link">پرونده‌ها <ArrowLeft size={14}/></Link>
        </div>
        <AreaChart
          points={(() => {
            const byDay = new Map((data?.intake14 ?? []).map((row) => [row.day, row.count]));
            return Array.from({ length: 14 }, (_, i) => {
              const day = new Date(); day.setDate(day.getDate() - (13 - i));
              const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
              return { value: byDay.get(key) ?? 0, label: new Intl.DateTimeFormat('fa-IR', { month: 'short', day: 'numeric' }).format(day) };
            });
          })()}
          formatValue={(v) => `${formatNumber(v)} دستگاه`} height={178}/>
      </section>
      <section className="af-panel">
        <div className="af-panel__head">
          <div><span className="ax-work-section-kicker">چرخه عمر پرونده</span><h3>توزیع کامل وضعیت‌ها</h3><p>همه پرونده‌ها از پذیرش تا تحویل</p></div>
          <div className="af-donut-side-gauges">
            <RadialGauge value={data?.completedMonth ?? 0} max={Math.max(1, (data?.completedMonth ?? 0) + (data?.kpis.openTickets ?? 0))} label="تحویل این ماه" size={104}/>
          </div>
        </div>
        {(() => {
          const segments = Object.entries(counts).filter(([, value]) => value > 0).map(([key, value]) => ({ label: stages.find((s) => s.key === key)?.label ?? key, value, color: stageTones[key] ?? 'var(--lux-faint)' }));
          const delivered = (data?.statusCounts ?? {}) as Record<string, number>;
          const deliveredCount = (delivered as Record<string, number>).DELIVERED ?? 0;
          const canceledCount = (delivered as Record<string, number>).CANCELED ?? 0;
          const allSegments = [...segments];
          if (deliveredCount > 0) allSegments.push({ label: 'تحویل‌شده', value: deliveredCount, color: stageTones.DELIVERED });
          if (canceledCount > 0) allSegments.push({ label: 'لغوشده', value: canceledCount, color: stageTones.CANCELED });
          const total = allSegments.reduce((sum, s) => sum + s.value, 0);
          return allSegments.length ? <DonutChart segments={allSegments} centerValue={formatNumber(total)} centerLabel="کل پرونده‌ها" size={158} thickness={20}/>
            : <div className="ax-work-empty"><EmptyState icon={<ClipboardList size={24}/>} title="پرونده‌ای ثبت نشده است" description="با ثبت اولین دستگاه، این نمودار شکل می‌گیرد."/></div>;
        })()}
      </section>
    </section>

    <section className="ax-work-content-grid">
      <div className="ax-work-panel ax-work-panel--recent">
        <div className="ax-work-panel__heading"><div><span className="ax-work-section-kicker">آخرین فعالیت‌ها</span><h2>پرونده‌های اخیر</h2><p>آخرین پرونده‌هایی که در تعمیرگاه به‌روزرسانی شده‌اند.</p></div><Link to="/workspace/tickets" className="ax-work-inline-link">همه پرونده‌ها <ArrowLeft size={16}/></Link></div>
        {isLoading ? <div className="ax-work-skeleton-list">{[1,2,3,4].map((item) => <div className="ax-work-skeleton-row" key={item}><i/><span/><b/></div>)}</div>
          : data?.recent.length ? <div className="ax-work-recent-list">{data.recent.map((ticket) => <Link to={`/workspace/tickets/${ticket.id}`} className="ax-work-ticket-row" key={ticket.id}>
            <span className="ax-work-ticket-device"><Smartphone size={21}/></span><span className="ax-work-ticket-main"><b>{ticket.customerName}</b><small>{ticket.brand} {ticket.model} <i>·</i> {ticket.fault}</small><small className="ax-work-ticket-code" dir="ltr">{ticket.ticketNo}</small></span><span className="ax-work-ticket-end"><StatusBadge status={ticket.status}/><small>{formatDate(ticket.updatedAt)}</small></span><ChevronLeft className="ax-work-ticket-arrow" size={17}/>
          </Link>)}</div>
          : <div className="ax-work-empty"><EmptyState icon={<ClipboardList size={25}/>} title="هنوز پرونده‌ای ثبت نشده" description="با ثبت اولین دستگاه، فهرست فعالیت‌های تعمیرگاه در این بخش شکل می‌گیرد." action={user?.role !== 'TECHNICIAN' ? <Link className="ax-button ax-button--secondary" to="/workspace/tickets?new=1">ثبت اولین پرونده</Link> : undefined}/></div>}
      </div>

      <div className="ax-work-sidebar-stack">
        <section className="ax-work-panel ax-work-flow-panel">
          <div className="ax-work-panel__heading ax-work-panel__heading--compact"><div><span className="ax-work-section-kicker">گردش کار</span><h2>وضعیت پرونده‌ها</h2></div><span className="ax-work-total-badge">{formatNumber(data?.kpis.openTickets ?? 0)} باز</span></div>
          {isLoading ? <div className="ax-work-flow-skeleton"/> : <div className="ax-work-stage-list">{stages.map((stage) => {
            const count = counts[stage.key] ?? 0;
            const width = count === 0 ? 0 : Math.max(4, Math.round((count / maxStage) * 100));
            return <div className={`ax-work-stage ax-work-stage--${stage.color}`} key={stage.key}><div><span>{stage.label}</span><b>{formatNumber(count)}</b></div><div className="ax-work-stage__track"><progress className="ax-chart-meter" max={100} value={width} aria-label={`${width}%`}/></div></div>;
          })}</div>}
          <Link to="/workspace/tickets" className="ax-work-panel-footer-link">مدیریت گردش تعمیرها <ArrowLeft size={15}/></Link>
        </section>

        <section className={`ax-work-attention-panel${attentionCount ? ' ax-has-attention' : ''}`}>
          <div className="ax-work-attention-panel__top"><span><ShieldAlert size={19}/></span><small>نیازمند توجه</small></div>
          {isLoading ? <div className="ax-work-attention-skeleton"/> : <>
            <b>{attentionCount ? `${formatNumber(attentionCount)} مورد برای پیگیری` : 'همه‌چیز آرام است'}</b>
            <p>{data?.kpis.ready ? `${formatNumber(data.kpis.ready)} دستگاه آماده تحویل است.` : 'در حال حاضر دستگاه آماده تحویل ثبت نشده است.'}{user?.role === 'OWNER' && data?.kpis.lowStock ? ` ${formatNumber(data.kpis.lowStock)} قلم قطعه نیز به نقطه سفارش رسیده است.` : ''}</p>
            <div className="ax-work-attention-links">{(data?.kpis.ready ?? 0) > 0 && <Link to="/workspace/tickets?status=READY">پیگیری تحویل <ArrowLeft size={14}/></Link>}{user?.role === 'OWNER' && (data?.kpis.lowStock ?? 0) > 0 && <Link to="/workspace/inventory">بررسی موجودی <ArrowLeft size={14}/></Link>}</div>
          </>}
        </section>
      </div>
    </section>

    {user?.role === 'OWNER' && <section className="ax-work-team-panel">
      <div className="ax-work-panel__heading"><div><span className="ax-work-section-kicker">منابع انسانی</span><h2>توزیع پرونده‌های تیم فنی</h2><p>تعداد پرونده‌های باز تخصیص‌یافته به هر تعمیرکار.</p></div><Link to="/workspace/settings" className="ax-work-inline-link">مدیریت کاربران <ArrowLeft size={16}/></Link></div>
      {isLoading ? <div className="ax-work-team-grid">{[1,2,3].map((item) => <div className="ax-work-team-skeleton" key={item}/>)}</div>
        : data?.technicians.length ? <div className="ax-work-team-grid">{data.technicians.map((technician, index) => <article className="ax-work-team-card" key={technician.id}><span className={`ax-work-team-avatar ax-work-team-avatar--${index % 4}`}>{technician.name.trim().charAt(0)}</span><div><b>{technician.name}</b><small>تعمیرکار فعال</small></div><strong>{formatNumber(technician.activeTickets)} <small>پرونده</small></strong></article>)}</div>
        : <p className="ax-work-muted-note">هنوز تعمیرکاری در سامانه تعریف نشده است.</p>}
    </section>}

    <section className="ax-work-quick-section"><div className="ax-work-panel__heading"><div><span className="ax-work-section-kicker">دسترسی سریع</span><h2>کار بعدی را انتخاب کنید</h2></div></div><div className="ax-work-quick-grid">
      {user?.role !== 'TECHNICIAN' && <Link to="/workspace/tickets?new=1" className="ax-work-quick-card"><span className="ax-work-quick-card__icon ax-work-quick-card__icon--mint"><Plus size={20}/></span><span><b>پذیرش دستگاه</b><small>ایجاد پرونده جدید</small></span><ArrowUpLeft size={17}/></Link>}
      <Link to="/workspace/customers" className="ax-work-quick-card"><span className="ax-work-quick-card__icon ax-work-quick-card__icon--blue"><Users size={20}/></span><span><b>دفتر مشتریان</b><small>اطلاعات و سوابق</small></span><ArrowUpLeft size={17}/></Link>
      {user?.role !== 'TECHNICIAN' && <Link to="/workspace/invoices" className="ax-work-quick-card"><span className="ax-work-quick-card__icon ax-work-quick-card__icon--orange"><ReceiptText size={20}/></span><span><b>فاکتورها و دریافت‌ها</b><small>تسویه و ضمانت</small></span><ArrowUpLeft size={17}/></Link>}
      <Link to="/workspace/inventory" className="ax-work-quick-card"><span className="ax-work-quick-card__icon ax-work-quick-card__icon--purple"><Boxes size={20}/></span><span><b>انبار قطعات</b><small>موجودی و ورود کالا</small></span><ArrowUpLeft size={17}/></Link>
    </div></section>
  </div>;
}
