import { useEffect, useRef, useState, type TouchEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight, Bell, Boxes, Building2, ChartNoAxesCombined, CircleUserRound,
  ClipboardList, LayoutDashboard, Menu, Moon, ReceiptText, Settings, Sun,
  Users, X, ChevronLeft, ShieldCheck,
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api as storeApi } from '../storeApp/lib/api';
import { useAuth } from '../lib/auth';
import { useUIStore } from '../stores/ui-store';
import { BusinessLogo } from './public/BusinessLogo';

const primary = [
  { to: '/workspace', label: 'خانه', icon: LayoutDashboard, end: true },
  { to: '/workspace/tickets', label: 'تعمیرها', icon: ClipboardList },
  { to: '/workspace/inventory', label: 'انبار', icon: Boxes },
  { to: '/workspace/reports', label: 'گزارش', icon: ChartNoAxesCombined, owner: true },
  { to: '/workspace/profile', label: 'حساب من', icon: CircleUserRound },
];
const secondary = [
  { to: '/workspace/customers', label: 'دفتر مشتریان', icon: Users },
  { to: '/workspace/invoices', label: 'مالی و ضمانت', icon: ReceiptText, ownerOrCashier: true },
  { to: '/workspace/organization-requests', label: 'درخواست سازمانی', icon: Building2, ownerOrCashier: true },
  { to: '/workspace/settings', label: 'تنظیمات مجموعه', icon: Settings, owner: true },
  { to: '/repair/track', label: 'پیگیری مشتری', icon: ShieldCheck },
];
const routeTitles: Array<{ match: (path: string) => boolean; title: string }> = [
  { match: (p) => p === '/workspace', title: 'نمای کلی' },
  { match: (p) => p === '/workspace/tickets', title: 'پرونده‌های تعمیر' },
  { match: (p) => p.startsWith('/workspace/tickets/'), title: 'جزئیات پرونده' },
  { match: (p) => p === '/workspace/inventory', title: 'انبار قطعات' },
  { match: (p) => p === '/workspace/reports', title: 'گزارش عملکرد' },
  { match: (p) => p === '/workspace/profile', title: 'حساب کاربری' },
  { match: (p) => p === '/workspace/customers', title: 'دفتر مشتریان' },
  { match: (p) => p === '/workspace/invoices', title: 'مالی و ضمانت' },
  { match: (p) => p === '/workspace/settings', title: 'تنظیمات مجموعه' },
  { match: (p) => p === '/workspace/organization-requests', title: 'درخواست‌های سازمانی' },
];

export function AppShell() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: storeInfo } = useQuery({ queryKey: ['store-bootstrap'], queryFn: () => storeApi.get<{ profile?: { name?: string } }>('/store/bootstrap'), staleTime: 60_000 });
  const storeName = storeInfo?.profile?.name?.trim() || '';
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const theme = useUIStore((state) => state.theme);
  const setTheme = useUIStore((state) => state.setTheme);
  const direction = useUIStore((state) => state.direction);
  const isMain = ['/workspace', '/workspace/tickets', '/workspace/inventory', '/workspace/reports', '/workspace/profile'].includes(location.pathname);
  const title = routeTitles.find((item) => item.match(location.pathname))?.title ?? 'فضای کاری';
  const allowed = (item: { owner?: boolean; ownerOrCashier?: boolean }) => {
    if (item.owner) return user?.role === 'OWNER';
    if (item.ownerOrCashier) return user?.role === 'OWNER' || user?.role === 'CASHIER';
    return true;
  };
  const visiblePrimary = primary.filter((item) => allowed(item));
  const isActive = (path: string) => location.pathname === path || (path === '/workspace/tickets' && location.pathname.startsWith('/workspace/tickets/'));

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const scroller = document.querySelector('.ax-app-content') as HTMLElement | null;
    if (!scroller) return;
    const update = () => setScrolled(scroller.scrollTop > 4);
    update();
    scroller.addEventListener('scroll', update, { passive: true });
    return () => scroller.removeEventListener('scroll', update);
  }, [location.pathname]);

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.dataset.theme = next;
  }
  async function refreshWorkspace() {
    setRefreshing(true);
    await queryClient.invalidateQueries();
    window.setTimeout(() => setRefreshing(false), 420);
  }
  function onTouchStart(event: TouchEvent<HTMLElement>) {
    const touch = event.touches[0];
    touchStart.current = { x: touch.clientX, y: touch.clientY };
  }
  function onTouchEnd(event: TouchEvent<HTMLElement>) {
    if (!touchStart.current) return;
    const start = touchStart.current;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const target = event.currentTarget;
    if (target.scrollTop <= 0 && dy > 84 && Math.abs(dx) < 55) void refreshWorkspace();
    if (Math.abs(dx) > 105 && Math.abs(dy) < 55) {
      const current = visiblePrimary.findIndex((item) => isActive(item.to));
      const rtl = direction === 'rtl';
      const nextIndex = current + (dx > 0 ? (rtl ? 1 : -1) : (rtl ? -1 : 1));
      if (nextIndex >= 0 && nextIndex < visiblePrimary.length) navigate(visiblePrimary[nextIndex].to);
    }
    touchStart.current = null;
  }

  return (
    <div className="ax-app-root" dir={direction}>
      <header className={`ax-app-header${scrolled ? ' ax-is-scrolled' : ''}`}>
        <div className="ax-app-header__start">
          {!isMain ? (
            <button className="ax-icon-button ax-back-button" onClick={() => navigate(-1)} aria-label="بازگشت"><ArrowRight size={20} /></button>
          ) : (
            <button className="ax-icon-button ax-mobile-menu-button" onClick={() => setSidebarOpen(true)} aria-label="باز کردن منو"><Menu size={21} /></button>
          )}
          <Link className="ax-portal-brand" to="/workspace" aria-label={storeName || 'صفحه اصلی فضای کاری'}>
            <BusinessLogo className="ax-portal-brand-mark-image" iconSize={21} />
            <span>{storeName && <b>{storeName}</b>}<small>مدیریت تعمیرات</small></span>
          </Link>
          <span className="ax-app-header__divider" />
          <div className="ax-app-header__context"><b>{title}</b><small>فضای کاری · نسخه ۱</small></div>
        </div>
        <div className="ax-app-header__end">
          <span className="ax-header-greeting">خوش آمدید، {user?.name?.split(' ')[0]}</span>
          {user?.role === 'OWNER' && <Link className="ax-icon-button ax-notification-button" to="/workspace/settings?tab=notifications" aria-label="اعلان‌ها"><Bell size={18} /></Link>}
          <button className="ax-icon-button" onClick={toggleTheme} aria-label="تغییر پوسته" title="تغییر پوسته">{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
          <Link className="ax-header-user" to="/workspace/profile" aria-label="نمایش پروفایل"><span>{user?.name?.trim().charAt(0) ?? 'ا'}</span><small>{user?.role === 'OWNER' ? 'مدیر' : user?.role === 'CASHIER' ? 'صندوق‌دار' : 'تیم فنی'}</small></Link>
        </div>
      </header>

      <aside className={`ax-sidebar${sidebarOpen ? ' ax-is-open' : ''}`} aria-label="منوی اصلی">
        <div className="ax-sidebar-head"><div><b>فضای کاری</b><small>ناوبری محیط کار</small></div><button className="ax-icon-button" onClick={() => setSidebarOpen(false)} aria-label="بستن منو"><X size={20} /></button></div>
        <div className="ax-sidebar-shop-card"><BusinessLogo className="ax-sidebar-shop-mark-image" iconSize={21} /><div>{storeName && <b>{storeName}</b>}<small>مدیریت تعمیرات</small></div><span className="ax-online-indicator" title="محیط کاری" /></div>
        <div className="ax-sidebar-section-label">منوی اصلی</div>
        <nav className="ax-sidebar-nav" aria-label="ناوبری اصلی">
          {visiblePrimary.map((item) => (
            <NavLink key={item.to} to={item.to} end={'end' in item} onClick={() => setSidebarOpen(false)} className={({ isActive: active }) => `ax-sidebar-link${active ? ' ax-is-active' : ''}`}>
              <span className="ax-sidebar-link__icon"><item.icon size={18} /></span><span>{item.label}</span>{item.to === '/workspace/tickets' && <ChevronLeft className="ax-sidebar-link__chevron" size={15} />}
            </NavLink>
          ))}
        </nav>
        <div className="ax-sidebar-section-label ax-sidebar-section-label--spaced">ابزارها</div>
        <nav className="ax-sidebar-nav" aria-label="ابزارهای مدیریت">
          {secondary.filter((item) => allowed(item)).map((item) => (
            <NavLink key={item.to} to={item.to} onClick={() => setSidebarOpen(false)} className={({ isActive: active }) => `ax-sidebar-link${active ? ' ax-is-active' : ''}`}>
              <span className="ax-sidebar-link__icon"><item.icon size={18} /></span><span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="ax-sidebar-bottom">
          <div className="ax-sidebar-support"><span><ShieldCheck size={16} /></span><div><b>محیط کاری امن</b><small>دسترسی بر اساس نقش</small></div></div>
          <div className="ax-sidebar-user"><span className="ax-sidebar-user__avatar">{user?.name?.trim().charAt(0) ?? 'ا'}</span><div><b>{user?.name}</b><small>{user?.email}</small></div></div>
          <div className="ax-sidebar-version">مدیریت تعمیرات <span>1.0</span></div>
        </div>
      </aside>
      {sidebarOpen && <button className="ax-sidebar-backdrop" aria-label="بستن منو" onClick={() => setSidebarOpen(false)} />}

      <main className="ax-app-content" key={location.pathname} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {refreshing && <div className="ax-refresh-indicator"><span /><b>در حال به‌روزرسانی اطلاعات</b></div>}
        <Outlet />
      </main>

      <nav className="ax-bottom-tabs" aria-label="ناوبری پایین برنامه">
        {visiblePrimary.map((item) => (
          <NavLink key={item.to} to={item.to} end={'end' in item} className={({ isActive: active }) => `ax-bottom-tab${active || (item.to === '/workspace/tickets' && location.pathname.startsWith('/workspace/tickets/')) ? ' ax-is-active' : ''}`}>
            <span className="ax-bottom-tab__icon"><item.icon size={20} strokeWidth={1.9} /></span><span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
