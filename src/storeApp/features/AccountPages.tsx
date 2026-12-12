/**
 * Unified customer account — one dashboard across Store, Wholesale, SIM and
 * Repairs, plus the in-app notification center and loyalty wallet.
 */
import { Link, Navigate as RouterNavigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, Bell, Boxes, CheckCircle2, ClipboardList, Coins, LogOut,
  Search, ShoppingBag, Smartphone as SimIcon, Sparkles, UserRound, Wrench, X, Check,
} from 'lucide-react';
import { api } from '../lib/api';
import { money, shortDate, statusText } from '../lib/format';
import type { AccountOverview, AppNotification, LoyaltyAccount, LoyaltyTransaction, Order, RepairCase, SimReservation, SimTransferSummary, WholesaleOrderSummary } from '../lib/types';

const repairStatusText: Record<string, string> = {
  RECEIVED: 'دریافت‌شده', DIAGNOSING: 'در حال عیب‌یابی', AWAITING_PARTS: 'منتظر قطعه',
  IN_REPAIR: 'در حال تعمیر', READY: 'آماده تحویل', DELIVERED: 'تحویل‌شده', CANCELED: 'لغوشده',
};
const quoteStatusText: Record<string, string> = { NONE: 'بدون برآورد', SENT: 'در انتظار تأیید شما', APPROVED: 'تأییدشده', REJECTED: 'ردشده' };
const simTransferStatusText: Record<string, string> = {
  SUBMITTED: 'ثبت‌شده', UNDER_REVIEW: 'در حال بررسی', AWAITING_OFFICE_VISIT: 'در انتظار مراجعه حضوری',
  DOCUMENTS_REQUIRED: 'نیازمند مدارک', READY_FOR_IN_PERSON: 'آماده انجام حضوری',
  COMPLETED_IN_OFFICE: 'در دفتر تکمیل شد', REJECTED: 'ردشده', CANCELLED: 'لغوشده',
};
const wholesaleStatusText: Record<string, string> = {
  PENDING_REVIEW: 'در انتظار بررسی', APPROVED: 'تأییدشده', REJECTED: 'ردشده', AWAITING_PAYMENT: 'در انتظار پرداخت',
  PARTIALLY_PAID: 'پرداخت جزئی', PAID: 'پرداخت کامل', READY_FOR_DELIVERY: 'آماده ارسال', DELIVERED: 'تحویل‌شده',
  COMPLETED: 'تکمیل‌شده', CANCELLED: 'لغوشده', DRAFT: 'پیش‌نویس',
};
const moduleText: Record<string, string> = { STORE: 'فروشگاه', WHOLESALE: 'عمده', SIM: 'سیم‌کارت', REPAIR: 'تعمیرات', FINANCE: 'مالی', ACCOUNT: 'حساب', PLATFORM: 'پلتفرم' };

const TABS = [
  { key: 'overview', label: 'نمای کلی', icon: UserRound },
  { key: 'orders', label: 'سفارش‌ها', icon: ShoppingBag },
  { key: 'wholesale', label: 'عمده', icon: Boxes },
  { key: 'sim', label: 'سیم‌کارت', icon: SimIcon },
  { key: 'repairs', label: 'تعمیرات', icon: Wrench },
  { key: 'notifications', label: 'اعلان‌ها', icon: Bell },
  { key: 'loyalty', label: 'امتیازها', icon: Coins },
] as const;

export function UnifiedAccountPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'overview';
  const nav = useNavigate();
  const qc = useQueryClient();
  const me = useQuery({ queryKey: ['customer-me'], queryFn: () => api.get<{ customer: { id: string; name: string; email: string; phone: string } }>('/customer-auth/me'), retry: false });
  const overview = useQuery({ queryKey: ['account-overview'], queryFn: () => api.get<AccountOverview>('/account/overview'), enabled: !!me.data?.customer });

  const logout = async () => {
    try { await api.post('/customer-auth/logout'); } finally { await qc.clear(); nav('/shop/account/login'); }
  };

  if (me.isLoading) return <div className="container page-spacer"><div className="loading-block"><span /><span /><span /></div></div>;
  if (me.error) return <RouterNavigate to="/shop/account/login" replace />;
  const customer = me.data!.customer;

  return <section className="container page-spacer unified-account">
    <div className="account-welcome">
      <div className="account-avatar"><UserRound size={26} /></div>
      <div><span className="eyebrow">حساب یکپارچه</span><h1>{customer.name}</h1><p>{customer.phone} · {customer.email}</p></div>
      <button className="btn-ghost" onClick={() => void logout()}><LogOut size={15} /> خروج</button>
    </div>

    <nav className="account-tabs" aria-label="بخش‌های حساب">
      {TABS.map((entry) => {
        const Icon = entry.icon;
        const active = tab === entry.key;
        const badge = entry.key === 'notifications' && overview.data?.unreadNotifications ? overview.data.unreadNotifications : null;
        return <button key={entry.key} type="button" className={active ? 'active' : ''} onClick={() => setParams({ tab: entry.key }, { replace: true })}>
          <Icon size={16} /> {entry.label}
          {badge ? <b>{badge.toLocaleString('fa-IR')}</b> : null}
        </button>;
      })}
    </nav>

    {tab === 'overview' && <OverviewTab overview={overview.data} />}
    {tab === 'orders' && <OrdersTab />}
    {tab === 'wholesale' && <WholesaleTab status={overview.data?.wholesaleStatus ?? 'NONE'} />}
    {tab === 'sim' && <SimTab />}
    {tab === 'repairs' && <RepairsTab />}
    {tab === 'notifications' && <NotificationsTab />}
    {tab === 'loyalty' && <LoyaltyTab rules={overview.data?.loyaltyRules} />}
  </section>;
}

function OverviewTab({ overview }: { overview?: AccountOverview }) {
  if (!overview) return <div className="loading-block"><span /><span /><span /></div>;
  const tierText = overview.loyalty.tier === 'GOLD' ? 'طلایی' : overview.loyalty.tier === 'SILVER' ? 'نقره‌ای' : 'برنزی';
  return <div className="account-cards">
    <div className="account-stat"><ShoppingBag size={19} /><b>{overview.counts.orders.toLocaleString('fa-IR')}</b><span>سفارش فروشگاه</span><Link to="/shop/products">خرید جدید</Link></div>
    <div className="account-stat"><Boxes size={19} /><b>{overview.counts.wholesaleOrders.toLocaleString('fa-IR')}</b><span>سفارش عمده</span><Link to="/shop/wholesale/account">مشاهده</Link></div>
    <div className="account-stat"><SimIcon size={19} /><b>{overview.counts.simRequests.toLocaleString('fa-IR')}</b><span>درخواست سیم‌کارت</span><Link to="/sim">کاتالوگ شماره‌ها</Link></div>
    <div className="account-stat"><Wrench size={19} /><b>{overview.counts.repairs.toLocaleString('fa-IR')}</b><span>پرونده تعمیر</span><Link to="/repair">مرکز تعمیرات</Link></div>
    <div className="account-stat account-stat--loyalty"><Coins size={19} /><b>{overview.loyalty.points.toLocaleString('fa-IR')}</b><span>امتیاز وفاداری ({tierText})</span><Link to="/shop/account?tab=loyalty">موجودی و تاریخچه</Link></div>
    <div className="account-stat"><Bell size={19} /><b>{overview.unreadNotifications.toLocaleString('fa-IR')}</b><span>اعلان خوانده‌نشده</span><Link to="/shop/account?tab=notifications">مرکز اعلان‌ها</Link></div>
    <div className="account-stat account-stat--wide">
      <Sparkles size={19} />
      <div className="account-stat-note">
        <b>وضعیت همکاری عمده: {overview.wholesaleStatus === 'APPROVED' ? 'تأییدشده' : overview.wholesaleStatus === 'PENDING' ? 'در حال بررسی' : overview.wholesaleStatus === 'REJECTED' ? 'ردشده' : 'فعال نیست'}</b>
        <p>شرکای تأییدشده به قیمت‌های عمده و سفارش عمده دسترسی دارند.</p>
        {overview.wholesaleStatus === 'NONE' && <Link to="/shop/wholesale">ثبت درخواست همکاری عمده</Link>}
      </div>
    </div>
  </div>;
}

function OrdersTab() {
  const { data, isLoading } = useQuery({ queryKey: ['customer-orders'], queryFn: () => api.get<{ items: Order[] }>('/customer-auth/orders') });
  if (isLoading) return <div className="loading-block"><span /><span /><span /></div>;
  return <section className="admin-panel"><div className="table-wrap"><table>
    <thead><tr><th>شماره سفارش</th><th>تاریخ</th><th>مبلغ</th><th>وضعیت</th><th>پرداخت</th></tr></thead>
    <tbody>{(data?.items ?? []).map((order) => <tr key={order.id}>
      <td><b>{order.orderNo}</b></td><td>{shortDate(order.createdAt)}</td><td>{money(order.total)}</td>
      <td><span className={`status-pill ${order.status.toLowerCase()}`}>{statusText[order.status]}</span></td>
      <td><span className={`status-pill ${order.paymentStatus.toLowerCase()}`}>{statusText[order.paymentStatus]}</span></td>
    </tr>)}</tbody>
  </table>{!(data?.items.length) && <div className="table-empty">هنوز سفارشی ثبت نکرده‌اید. <Link to="/shop/products">شروع خرید</Link></div>}</div></section>;
}

function WholesaleTab({ status }: { status: string }) {
  const { data, isLoading } = useQuery({ queryKey: ['wholesale-orders'], queryFn: () => api.get<{ items: WholesaleOrderSummary[] }>('/wholesale/orders') });
  return <>
    <div className="wholesale-status-band"><span className={status === 'APPROVED' ? 'is-approved' : 'is-none'}>
      {status === 'APPROVED' ? 'همکاری عمده شما فعال است؛ سفارش جدید از کاتالوگ عمده ثبت کنید.' : 'برای ثبت سفارش عمده، همکاری شما باید تأیید شود.'}
      <Link to="/shop/wholesale">کاتالوگ عمده</Link></span></div>
    {isLoading && <div className="loading-block"><span /><span /><span /></div>}
    <div className="wholesale-orders">{(data?.items ?? []).map((order) => (
      <div key={order.id} className="wholesale-order-row">
        <b dir="ltr">{order.orderNo}</b>
        <span className="status-pill">{wholesaleStatusText[order.status] ?? order.status}</span>
        <span>{money(order.total)}</span>
        <span>پرداخت‌شده: {money(order.paidAmount)}</span>
        <span className="sim-request-date">{shortDate(order.createdAt)}</span>
      </div>
    ))}{!isLoading && !data?.items.length && <div className="table-empty">سفارش عمده‌ای ثبت نشده است.</div>}</div>
  </>;
}

function SimTab() {
  const qc = useQueryClient();
  const reservations = useQuery({ queryKey: ['sim-reservations'], queryFn: () => api.get<{ items: SimReservation[] }>('/sim/reservations') });
  const requests = useQuery({ queryKey: ['my-sim-requests'], queryFn: () => api.get<{ items: SimTransferSummary[] }>('/my-sim-requests') });
  const cancel = useMutation({
    mutationFn: (id: string) => api.post(`/sim/reservations/${id}/cancel`, {}),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ['sim-reservations'] }); },
  });
  return <>
    <div className="account-section-head"><h2><SimIcon size={17} /> رزروهای فعال من</h2><Link className="text-link" to="/sim">کاتالوگ شماره‌ها <ArrowLeft size={14} /></Link></div>
    {reservations.isLoading && <div className="loading-block"><span /><span /><span /></div>}
    {!reservations.isLoading && !reservations.data?.items.length && <div className="table-empty">رزرو فعالی ندارید. از کاتالوگ شماره‌ها می‌توانید رزرو کنید.</div>}
    <div className="wholesale-orders">
      {(reservations.data?.items ?? []).map((reservation) => (
        <div key={reservation.id} className="wholesale-order-row">
          <b dir="ltr">{reservation.number}</b>
          <span className="status-pill">{reservation.status === 'ACTIVE' ? 'رزرو فعال' : reservation.status === 'EXPIRED' ? 'منقضی‌شده' : reservation.status === 'CONVERTED' ? 'تکمیل‌شده' : 'لغوشده'}</span>
          {reservation.status === 'ACTIVE' && <span>اعتبار تا {shortDate(reservation.expiresAt)}</span>}
          <span>{money(reservation.price)}</span>
          {reservation.status === 'ACTIVE' && <button type="button" className="btn-ghost sim-cancel-btn" disabled={cancel.isPending} onClick={() => cancel.mutate(reservation.id)}><X size={13} /> لغو رزرو</button>}
        </div>
      ))}
    </div>
    {cancel.error && <div className="sim-error">{(cancel.error as Error).message}</div>}
    <div className="account-section-head"><h2><ClipboardList size={17} /> درخواست‌های خرید و انتقال</h2><Link className="text-link" to="/sim/transfers">ثبت درخواست جدید <ArrowLeft size={14} /></Link></div>
    <div className="wholesale-orders">
      {(requests.data?.items ?? []).map((request) => (
        <div key={request.referenceNo} className="wholesale-order-row">
          <b dir="ltr">{request.referenceNo}</b>
          <span className="status-pill">{simTransferStatusText[request.status] ?? request.status}</span>
          <span>{request.requestType === 'TRANSFER' ? 'انتقال مالیت' : 'خرید'}</span>
          <span className="sim-request-date">{shortDate(request.updatedAt)}</span>
        </div>
      ))}{!(requests.data?.items.length) && <div className="table-empty">درخواستی ثبت نشده است.</div>}
    </div>
    <div className="sim-office-notice"><CheckCircle2 size={15} /> تکمیل خرید، پرداخت و امضای مدارک فقط حضوری در محل ارائه خدمت انجام می‌شود.</div>
  </>;
}

function RepairsTab() {
  const qc = useQueryClient();
  const repairs = useQuery({ queryKey: ['account-repairs'], queryFn: () => api.get<{ items: RepairCase[] }>('/account/repairs') });
  const decide = useMutation({
    mutationFn: (input: { ticketId: string; decision: 'APPROVED' | 'REJECTED'; note?: string }) =>
      api.post(`/account/repairs/${input.ticketId}/quote-decision`, { decision: input.decision, note: input.note }),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ['account-repairs'] }); },
  });
  if (repairs.isLoading) return <div className="loading-block"><span /><span /><span /></div>;
  if (!repairs.data?.items.length) {
    return <div className="table-empty">پرونده تعمیری برای حساب شما ثبت نشده است. برای ثبت درخواست به <Link to="/repair/booking">مرکز تعمیرات</Link> مراجعه کنید؛ با همین حساب وارد شوید تا پرونده‌ها اینجا نمایش داده شود.</div>;
  }
  return <>
    <div className="repair-list">
      {repairs.data.items.map((repair) => (
        <article key={repair.id} className="repair-card">
          <header><b dir="ltr">{repair.ticketNo}</b><span className="status-pill">{repairStatusText[repair.status] ?? repair.status}</span></header>
          <p>{repair.brand} {repair.model} — {repair.fault}</p>
          <span className="repair-date">آخرین به‌روزرسانی: {shortDate(repair.updatedAt)}</span>
          {repair.quoteStatus === 'SENT' && repair.quotedAmount ? (
            <div className="repair-quote-actions">
              <span>برآورد تعمیر: <b>{money(repair.quotedAmount)}</b> — برای ادامه تعمیر، تأیید شما لازم است.</span>
              <div className="sim-segment">
                <button type="button" disabled={decide.isPending} onClick={() => decide.mutate({ ticketId: repair.id, decision: 'APPROVED' })}><Check size={14} /> تأیید هزینه</button>
                <button type="button" className="danger" disabled={decide.isPending} onClick={() => decide.mutate({ ticketId: repair.id, decision: 'REJECTED', note: 'رد از حساب کاربری' })}><X size={14} /> رد برآورد</button>
              </div>
            </div>
          ) : repair.quotedAmount ? (
            <span className="repair-quote-info">برآورد: {money(repair.quotedAmount)} — {quoteStatusText[repair.quoteStatus]}</span>
          ) : null}
        </article>
      ))}
    </div>
    {decide.error && <div className="sim-error">{(decide.error as Error).message}</div>}
    {decide.isSuccess && <div className="sim-success"><CheckCircle2 size={15} /> پاسخ شما ثبت شد و به کارشناس تعمیرات اطلاع داده شد.</div>}
  </>;
}

function NotificationsTab() {
  const qc = useQueryClient();
  const notifications = useQuery({ queryKey: ['account-notifications'], queryFn: () => api.get<{ items: AppNotification[]; unread: number }>('/account/notifications') });
  const markRead = useMutation({
    mutationFn: (id?: string) => id ? api.post(`/account/notifications/${id}/read`, {}) : api.post('/account/notifications/read-all', {}),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ['account-notifications'] }); await qc.invalidateQueries({ queryKey: ['account-overview'] }); },
  });
  return <>
    <div className="account-section-head">
      <h2><Bell size={17} /> مرکز اعلان‌ها</h2>
      <button type="button" className="btn-ghost" disabled={markRead.isPending} onClick={() => markRead.mutate(undefined)}><Check size={14} /> علامت‌گذاری همه به‌عنوان خوانده‌شده</button>
    </div>
    {notifications.isLoading && <div className="loading-block"><span /><span /><span /></div>}
    {!notifications.isLoading && !notifications.data?.items.length && <div className="table-empty">اعلانی وجود ندارد.</div>}
    <div className="notification-list">
      {(notifications.data?.items ?? []).map((notification) => (
        <article key={notification.id} className={`notification-card ${notification.readAt ? '' : 'unread'} prio-${notification.priority.toLowerCase()}`}>
          <header>
            <span className="notification-module">{moduleText[notification.module] ?? notification.module}</span>
            {notification.priority !== 'NORMAL' && <span className={`notification-priority prio-${notification.priority.toLowerCase()}`}>{notification.priority === 'CRITICAL' ? 'فوری' : 'مهم'}</span>}
            <time>{shortDate(notification.createdAt)}</time>
          </header>
          <b>{notification.title}</b>
          {notification.body && <p>{notification.body}</p>}
          <footer>
            {notification.link && <Link to={notification.link}>مشاهده <ArrowLeft size={13} /></Link>}
            {!notification.readAt && <button type="button" onClick={() => markRead.mutate(notification.id)}>خوانده شد</button>}
          </footer>
        </article>
      ))}
    </div>
  </>;
}

function LoyaltyTab({ rules }: { rules?: AccountOverview['loyaltyRules'] }) {
  const loyalty = useQuery({ queryKey: ['account-loyalty'], queryFn: () => api.get<{ account: LoyaltyAccount; transactions: LoyaltyTransaction[] }>('/account/loyalty') });
  if (loyalty.isLoading) return <div className="loading-block"><span /><span /><span /></div>;
  const account = loyalty.data?.account;
  const tierText = account?.tier === 'GOLD' ? 'طلایی' : account?.tier === 'SILVER' ? 'نقره‌ای' : 'برنزی';
  return <>
    <div className="loyalty-hero">
      <Coins size={22} />
      <div><b>{(account?.points ?? 0).toLocaleString('fa-IR')} امتیاز</b><span>سطح {tierText} · مجموع کسب‌شده: {(account?.lifetimeEarned ?? 0).toLocaleString('fa-IR')}</span></div>
      {rules?.enabled && <p>هر {rules.earnStep.toLocaleString('fa-IR')} تومان پرداخت‌شده = ۱ امتیاز · ارزش هر امتیاز هنگام خرید {rules.redeemPointValue.toLocaleString('fa-IR')} تومان</p>}
    </div>
    <div className="notification-list">
      {(loyalty.data?.transactions ?? []).map((transaction) => (
        <article key={transaction.id} className={`notification-card ${transaction.direction === 1 ? 'prio-important' : 'prio-normal'}`}>
          <header><span className="notification-module">{transaction.kind === 'EARN' ? 'کسب امتیاز' : transaction.kind === 'REDEEM' ? 'استفاده' : 'اصلاح'}</span><time>{shortDate(transaction.createdAt)}</time></header>
          <b>{transaction.direction === 1 ? '+' : '−'}{transaction.points.toLocaleString('fa-IR')} امتیاز</b>
          {transaction.description && <p>{transaction.description}</p>}
          <footer><span>موجودی پس از این عملیات: {transaction.balanceAfter.toLocaleString('fa-IR')}</span></footer>
        </article>
      ))}
      {!loyalty.data?.transactions.length && <div className="table-empty">با نخستین خرید، امتیاز شما در این بخش ثبت می‌شود. امتیازها هنگام تکمیل خرید قابل استفاده‌اند.</div>}
    </div>
    <div className="sim-office-notice"><Search size={15} /> هنگام ثبت سفارش فروشگاه، در مرحله پرداخت می‌توانید امتیازهای خود را خرج کنید.</div>
  </>;
}
