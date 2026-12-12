import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, ChartNoAxesCombined, CreditCard, Wallet } from 'lucide-react';
import { PageHeader } from '../../components/PageHeader';
import { EmptyState } from '../../components/EmptyState';
import { api } from '../../lib/api';
import { formatMoney, formatNumber } from '../../lib/format';
import { useAuth } from '../../lib/auth';

interface ReportData {
  from: string; to: string;
  revenueByDay: Array<{ day: string; revenue: number }>;
  topFaults: Array<{ fault: string; count: number }>;
  technicianPerformance: Array<{ id: string; name: string; totalTickets: number; deliveredTickets: number }>;
  paymentMethods: Array<{ method: string; amount: number; count: number }>;
}

export function ReportsPage() {
  const { user } = useAuth();
  const [days, setDays] = useState('30');
  const from = new Date(Date.now() - (Number(days) - 1) * 86400000).toISOString().slice(0, 10);
  const to = new Date().toISOString().slice(0, 10);
  const { data, isLoading } = useQuery({ queryKey: ['reports', days], queryFn: () => api.get<ReportData>(`/reports?from=${from}&to=${to}`), enabled: user?.role === 'OWNER' });
  const maxRevenue = Math.max(1, ...(data?.revenueByDay.map((d) => d.revenue) ?? [0]));
  const maxFault = Math.max(1, ...(data?.topFaults.map((d) => d.count) ?? [0]));
  if (user?.role !== 'OWNER') return <div className="ax-page-container"><EmptyState icon={<ChartNoAxesCombined size={26}/>} title="دسترسی مدیریتی لازم است" description="گزارش‌های مالی و عملکرد فقط برای مدیر تعمیرات در دسترس هستند."/></div>;
  return <div className="ax-page-container">
    <PageHeader eyebrow="بینش مدیریتی" title="گزارش عملکرد" description="روند دریافتی، الگوی خرابی‌ها و میزان تحویل پرونده‌ها در بازه انتخاب‌شده." action={<div className="ax-period-select"><CalendarDays size={16}/><select value={days} onChange={(e) => setDays(e.target.value)} aria-label="بازه گزارش"><option value="7">۷ روز اخیر</option><option value="30">۳۰ روز اخیر</option><option value="90">۹۰ روز اخیر</option></select></div>}/>
    <section className="ax-report-grid">
      <article className="ax-surface-card ax-report-card ax-report-card--wide"><div className="ax-section-title-row"><div><span className="ax-eyebrow">دریافت واقعی</span><h2>روند درآمد روزانه</h2></div><Wallet size={19} className="ax-muted-icon"/></div>
        {isLoading ? <div className="ax-skeleton-block"/> : data?.revenueByDay.length ? <div className="ax-revenue-chart">{data.revenueByDay.map((day) => <div className="ax-revenue-bar" key={day.day} title={`${day.day}: ${formatMoney(day.revenue)}`}><progress className="ax-chart-meter ax-chart-meter--vertical" max={100} value={Math.max(3, day.revenue / maxRevenue * 100)} aria-label={formatMoney(day.revenue)}/><small>{new Intl.DateTimeFormat('fa-IR', { day: 'numeric', month: 'short' }).format(new Date(day.day))}</small></div>)}</div> : <EmptyState icon={<Wallet size={24}/>} title="دریافتی ثبت نشده" description="پس از ثبت پرداخت‌ها، نمودار درآمد نمایش داده می‌شود."/>}
      </article>
      <article className="ax-surface-card ax-report-card"><div className="ax-section-title-row"><div><span className="ax-eyebrow">توزیع خرابی</span><h2>رایج‌ترین ایرادها</h2></div><ChartNoAxesCombined size={19} className="ax-muted-icon"/></div>
        {data?.topFaults.length ? <div className="ax-horizontal-bars">{data.topFaults.map((item) => <div className="ax-horizontal-bar" key={item.fault}><div><b>{item.fault}</b><small>{formatNumber(item.count)} مورد</small></div><span><progress className="ax-chart-meter" max={100} value={item.count / maxFault * 100} aria-label={`${item.count} مورد`}/></span></div>)}</div> : <p className="ax-muted-copy">داده‌ای برای این بازه وجود ندارد.</p>}
      </article>
      <article className="ax-surface-card ax-report-card"><div className="ax-section-title-row"><div><span className="ax-eyebrow">روش دریافت</span><h2>پرداخت‌ها</h2></div><CreditCard size={19} className="ax-muted-icon"/></div>
        <div className="ax-payment-method-list">{(data?.paymentMethods ?? []).map((item) => <div key={item.method}><span className="ax-payment-method-icon">{item.method === 'CASH' ? <Wallet size={17}/> : <CreditCard size={17}/>}</span><div><b>{item.method === 'CASH' ? 'نقدی' : item.method === 'CARD' ? 'کارت‌خوان' : 'انتقال بانکی'}</b><small>{formatNumber(item.count)} تراکنش</small></div><strong>{formatMoney(item.amount)}</strong></div>)}</div>
        {!data?.paymentMethods.length && <p className="ax-muted-copy">پرداختی برای این بازه ثبت نشده است.</p>}
      </article>
      <article className="ax-surface-card ax-report-card ax-report-card--wide"><div className="ax-section-title-row"><div><span className="ax-eyebrow">بهره‌وری تیم</span><h2>عملکرد تعمیرکاران</h2></div></div>
        {data?.technicianPerformance.length ? <div className="ax-performance-table">{data.technicianPerformance.map((person) => <div className="ax-performance-row" key={person.id}><span className="ax-avatar ax-avatar--small">{person.name.slice(0,1)}</span><b>{person.name}</b><span>{formatNumber(person.totalTickets)} پرونده</span><strong>{formatNumber(person.deliveredTickets)} تحویل‌شده</strong><progress className="ax-chart-meter ax-performance-track" max={100} value={person.totalTickets ? person.deliveredTickets/person.totalTickets*100 : 0} aria-label="درصد پرونده‌های تحویل‌شده"/></div>)}</div> : <p className="ax-muted-copy">تعمیرکاری برای این بازه ثبت نشده است.</p>}
      </article>
    </section>
  </div>;
}
