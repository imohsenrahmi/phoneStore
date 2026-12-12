import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, ArrowUpLeft, ChevronDown, ClipboardCheck, Home,
  Menu, Moon, Search, ShoppingBag, Smartphone as SimIcon,
  Sun, UserRound, Wrench, X,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useUIStore } from '../../stores/ui-store';
import { useAuth } from '../../lib/auth';
import { CustomerAuthModal } from './CustomerAuthModal';
import { api } from '../../storeApp/lib/api';
import { BusinessLogo } from './BusinessLogo';
import type { Category } from '../../storeApp/lib/types';
import { useOptionalStoreAuth } from '../../storeApp/lib/auth';

type PublicVariant = 'store' | 'repair' | 'sim' | 'global';
type PublicSiteHeaderProps = { variant: PublicVariant };
type HeaderLink = { to: string; label: string; end?: boolean; icon: typeof Home };

const storeLinks = [
  { to: '/shop', label: 'خانه', end: true },
  { to: '/shop/products', label: 'محصولات' },
  { to: '/shop/track', label: 'پیگیری سفارش' },
];
const repairLinks = [
  { to: '/repair', label: 'خانه', end: true },
  { to: '/repair/booking', label: 'ثبت درخواست' },
  { to: '/repair/track', label: 'پیگیری' },
];
const simLinks = [
  { to: '/sim', label: 'شماره‌ها', end: true },
  { to: '/sim/transfers', label: 'رزرو و انتقال' },
];
const globalLinks = [
  { to: '/', label: 'خانه', end: true },
  { to: '/shop', label: 'فروشگاه' },
  { to: '/sim', label: 'سیم‌کارت' },
  { to: '/repair', label: 'تعمیرات' },
  { to: '/about', label: 'درباره مجموعه' },
  { to: '/contact', label: 'تماس با ما' },
];

export function PublicSiteHeader({ variant }: PublicSiteHeaderProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { customer, customerLoading, user, loading: userLoading, storeStaff: globalStoreStaff, storeStaffLoading } = useAuth();
  const storeAuth = useOptionalStoreAuth();
  const storeStaff = storeAuth?.user ?? globalStoreStaff;
  const isStore = variant === 'store';
  const isSim = variant === 'sim';
  const isRepair = variant === 'repair';
  const isGlobal = variant === 'global';
  const isLandingPage = isGlobal && location.pathname === '/';
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [switchbarFaded, setSwitchbarFaded] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const theme = useUIStore((state) => state.theme);
  const setTheme = useUIStore((state) => state.setTheme);
  const { data: storeBootstrap } = useQuery({
    queryKey: ['store-bootstrap'],
    queryFn: () => api.get<{ profile?: { name?: string; description?: string; logoUrl?: string } }>('/store/bootstrap'),
    staleTime: 60_000,
  });
  const storeName = storeBootstrap?.profile?.name?.trim() || '';
  const storeDescription = storeBootstrap?.profile?.description?.trim() || '';
  const signedIn = Boolean(customer || user || storeStaff);
  const signedInName = customer?.name?.trim() || user?.name?.trim() || storeStaff?.name?.trim() || '';
  const isAuthLoading = customerLoading || userLoading || storeStaffLoading || Boolean(storeAuth?.loading);
  const { data: categories } = useQuery({
    queryKey: ['store-categories'],
    queryFn: () => api.get<{ items: Category[] }>('/store/categories'),
    enabled: isStore || isLandingPage,
    staleTime: 60_000,
  });


  useEffect(() => {
    let lastY = window.scrollY;
    const update = () => {
      const currentY = window.scrollY;
      setScrolled(currentY > 8);
      if (currentY < 64 || currentY < lastY - 3) setSwitchbarFaded(false);
      else if (currentY > 120 && currentY > lastY + 3) setSwitchbarFaded(true);
      lastY = currentY;
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  useEffect(() => {
    const requestedMode = new URLSearchParams(location.search).get('auth');
    if ((requestedMode === 'login' || requestedMode === 'register') && !isAuthLoading) {
      if (customer) navigate('/shop/account', { replace: true });
      else if (user) navigate('/workspace', { replace: true });
      else if (storeStaff) navigate('/admin', { replace: true });
      else { setAuthMode(requestedMode); setAuthOpen(true); }
    }
  }, [location.pathname, location.search, customer, user, storeStaff, isAuthLoading, navigate]);
  useEffect(() => { setMenuOpen(false); }, [location.pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [menuOpen]);

  const activeTheme = document.documentElement.dataset.theme || (theme === 'dark' ? 'dark' : 'light');
  const toggleTheme = () => {
    const next = activeTheme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.dataset.theme = next;
  };
  const links = isLandingPage ? globalLinks : isStore ? storeLinks : isSim ? simLinks : isRepair ? repairLinks : [];
  const rootTo = isStore ? '/shop' : isSim ? '/sim' : isRepair ? '/repair' : '/';
  const accountTo = customer ? '/shop/account' : user ? '/workspace' : storeStaff ? '/admin' : '/shop/account';
  const openAccount = () => { if (customer) navigate('/shop/account'); else if (user) navigate('/workspace'); else if (storeStaff) navigate('/admin'); else { setAuthMode('login'); setAuthOpen(true); } };
  const closeAuth = useCallback(() => { setAuthOpen(false); if (new URLSearchParams(location.search).has('auth')) navigate(location.pathname, { replace: true }); }, [location.pathname, location.search, navigate]);
  const accountLabel = signedIn ? (signedInName || 'حساب فعال') : 'ورود به حساب';
  const actionTo = isStore ? '/shop/products' : isSim ? '/sim/transfers' : isRepair ? '/repair/booking' : '/track';
  const actionLabel = isStore ? 'مشاهده محصولات' : isSim ? 'ثبت درخواست' : isRepair ? 'ثبت درخواست تعمیر' : 'پیگیری درخواست‌ها';
  const bottomLinks: HeaderLink[] = [
    { to: '/', label: 'پیشخوان', end: true, icon: Home },
    { to: '/shop', label: 'فروشگاه', icon: ShoppingBag },
    { to: '/sim', label: 'سیم‌کارت', icon: SimIcon },
    { to: '/repair', label: 'تعمیرات', icon: Wrench },
    { to: accountTo, label: signedIn ? 'حساب من' : 'ورود', icon: UserRound },
  ];

  return <>
    <header className={`af-public-header af-public-header--${variant}${isLandingPage ? ' af-public-header--home' : ''}${scrolled ? ' is-scrolled' : ''}`}>
      <div className="af-public-container af-public-header__inner">
        <button className="af-public-menu-toggle" type="button" onClick={() => setMenuOpen((open) => !open)} aria-label={menuOpen ? 'بستن منو' : 'باز کردن منو'} aria-expanded={menuOpen} aria-controls="af-public-mobile-menu">
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
        <Link to={rootTo} className={`af-public-brand${isLandingPage ? ' af-public-brand--home' : ''}`} aria-label={storeName ? `${storeName}؛ خانه` : 'صفحه اصلی'}>
          <BusinessLogo className="af-public-brand__logo" iconSize={24} />
          {(storeName || storeDescription) && <span>{storeName && <b>{storeName}</b>}{storeDescription && <small>{storeDescription}</small>}</span>}
        </Link>
        <nav className="af-public-nav" aria-label="پیوندهای اصلی">
          {isLandingPage ? <>
            <NavLink to="/" end>خانه</NavLink>
            <div className="af-public-nav-dropdown af-public-nav-dropdown--home">
              <NavLink to="/shop">فروشگاه <ChevronDown size={13}/></NavLink>
              <div className="af-public-nav-dropdown__menu">
                <Link to="/shop/products">همه محصولات</Link>
                <span className="af-public-nav-dropdown__caption">دسته‌بندی کالا</span>
                {(categories?.items ?? []).map((category) => <Link key={category.id} to={`/shop/products?category=${encodeURIComponent(category.slug)}`}>{category.name}</Link>)}
                <Link to="/shop/track">پیگیری سفارش</Link>
              </div>
            </div>
            <div className="af-public-nav-dropdown af-public-nav-dropdown--home">
              <NavLink to="/sim">سیم‌کارت <ChevronDown size={13}/></NavLink>
              <div className="af-public-nav-dropdown__menu">
                <Link to="/sim#sim-catalog">شماره‌های موجود</Link>
                <Link to="/sim/transfers">رزرو و انتقال</Link>
                <Link to="/shop/account?tab=sim">درخواست‌های من</Link>
              </div>
            </div>
            <div className="af-public-nav-dropdown af-public-nav-dropdown--home">
              <NavLink to="/repair">تعمیرات <ChevronDown size={13}/></NavLink>
              <div className="af-public-nav-dropdown__menu">
                <Link to="/repair">مرکز تعمیرات</Link>
                <Link to="/repair/booking">ثبت درخواست تعمیر</Link>
                <Link to="/repair/track">پیگیری تعمیر</Link>
              </div>
            </div>
            <NavLink to="/about">درباره مجموعه</NavLink>
            <NavLink to="/contact">تماس با ما</NavLink>
          </> : <>
            {links.map((item) => <NavLink key={item.to} to={item.to} end={'end' in item ? item.end : false}>{item.label}</NavLink>)}
            {isStore && <div className="af-public-nav-dropdown">
              <button type="button">دسته‌بندی‌ها <ChevronDown size={14} /></button>
              <div className="af-public-nav-dropdown__menu">
                {(categories?.items ?? []).map((category) => <Link key={category.id} to={`/shop/products?category=${encodeURIComponent(category.slug)}`}>{category.name}</Link>)}
                {!categories?.items?.length && <Link to="/shop/products">مشاهده همه محصولات</Link>}
              </div>
            </div>}
            <Link to="/about">درباره مجموعه</Link>
            <Link to="/contact">تماس با ما</Link>
          </>}
        </nav>
        <div className={`af-public-actions${isLandingPage ? ' af-public-actions--home' : ''}`}>
          {isLandingPage ? <>
            <Link className="af-global-header-search" to="/shop/search" aria-label="جست‌وجو در فروشگاه"><Search size={17}/><span>جست‌وجو در فروشگاه...</span></Link>
            <button type="button" className="af-global-header-icon af-global-header-theme" onClick={toggleTheme} aria-label={activeTheme === 'dark' ? 'فعال‌سازی پوسته روشن' : 'فعال‌سازی پوسته تاریک'} title={activeTheme === 'dark' ? 'پوسته روشن' : 'پوسته تاریک'}>
              {activeTheme === 'dark' ? <Sun size={18}/> : <Moon size={18}/>}
            </button>
            <button type="button" className={`af-global-header-icon af-header-account${signedIn ? ' is-authenticated' : ''}`} onClick={openAccount} aria-label={accountLabel} title={accountLabel}><UserRound size={18}/>{signedIn && <span className="af-header-account__status"><i/>وارد شده{signedInName ? ` · ${signedInName}` : ''}</span>}{!signedIn && !isAuthLoading && <span className="af-header-account__status">ورود</span>}</button>
          </> : <>
            <Link className="af-public-icon-link af-public-track-link" to={isStore ? '/shop/search' : isSim ? '/sim' : isRepair ? '/repair/track' : '/track'} aria-label={isStore ? 'جست‌وجوی محصولات' : isSim ? 'جست‌وجوی شماره' : 'پیگیری'} title={isStore ? 'جست‌وجوی محصولات' : isSim ? 'جست‌وجوی شماره' : 'پیگیری'}>
              <Search size={17} /><span>{isStore ? 'جست‌وجوی محصول' : isSim ? 'جست‌وجوی شماره' : 'پیگیری'}</span>
            </Link>
            <button type="button" className={`af-public-icon-link af-public-account-action${signedIn ? ' is-authenticated' : ''}`} onClick={openAccount} aria-label={accountLabel} title={accountLabel}><UserRound size={17} /><span className="af-public-action-label">{signedIn ? (signedInName ? `وارد شده · ${signedInName}` : 'وارد شده') : 'ورود / عضویت'}</span>{signedIn && <i aria-label="وارد شده"/>}</button>
            <button type="button" className="af-public-theme-toggle" onClick={toggleTheme} aria-label={activeTheme === 'dark' ? 'فعال‌سازی پوسته روشن' : 'فعال‌سازی پوسته تاریک'} title={activeTheme === 'dark' ? 'پوسته روشن' : 'پوسته تاریک'}>
              {activeTheme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <Link className="af-public-primary-action" to={actionTo} aria-label={actionLabel}>
              {isStore ? <Search size={17} /> : isSim ? <SimIcon size={16} /> : isRepair ? <ClipboardCheck size={16} /> : <Search size={16} />}
              <span>{actionLabel}</span>
              {(isSim || isRepair) && <ArrowLeft size={15} />}
            </Link>
          </>}
        </div>
      </div>
      <div id="af-public-mobile-menu" className={`af-public-mobile-menu${menuOpen ? ' is-open' : ''}`} aria-hidden={!menuOpen}>
        <nav className="af-public-container" aria-label="صفحات عمومی سایت">
          <Link to="/shop">فروشگاه<ArrowUpLeft size={15}/></Link>
          <Link to="/shop/products">دسته‌بندی محصولات<ArrowUpLeft size={15}/></Link>
          <Link to="/sim">شماره‌های سیم‌کارت<ArrowUpLeft size={15}/></Link>
          <Link to="/repair">مرکز تعمیرات<ArrowUpLeft size={15}/></Link>
          <Link to="/about">درباره مجموعه<ArrowUpLeft size={15}/></Link>
          <Link to="/contact">تماس با ما<ArrowUpLeft size={15}/></Link>
          <Link to="/faq">پرسش‌های متداول<ArrowUpLeft size={15}/></Link>
          <Link to="/services">خدمات مجموعه<ArrowUpLeft size={15}/></Link>
          <Link to="/legal">قوانین و حریم خصوصی<ArrowUpLeft size={15}/></Link>
          <Link to="/login">ورود همکاران<ArrowUpLeft size={15}/></Link>
          <button type="button" onClick={toggleTheme}>{activeTheme === 'dark' ? 'پوسته روشن' : 'پوسته تاریک'} {activeTheme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}</button>
        </nav>
      </div>
    </header>
    {!isLandingPage && <nav className={`af-public-module-switchbar af-public-module-switchbar--${variant}${switchbarFaded ? ' af-is-faded' : ''}`} aria-label="انتخاب بخش اصلی">
      <div className="af-public-module-switchbar__inner">
        <Link to="/shop" className={isStore ? 'is-active' : ''}><ShoppingBag size={15}/><span>فروشگاه</span><small>محصولات و خرید</small></Link>
        <Link to="/sim" className={isSim ? 'is-active' : ''}><SimIcon size={15}/><span>سیم‌کارت</span><small>شماره‌های اختصاصی</small></Link>
        <Link to="/repair" className={isRepair ? 'is-active' : ''}><Wrench size={15}/><span>تعمیرات</span><small>خدمات تخصصی</small></Link>
      </div>
    </nav>}
    <nav className={`af-public-bottom-nav af-public-bottom-nav--${variant}`} aria-label="ناوبری سریع">
      {bottomLinks.map((item) => {
        const Icon = item.icon;
        const path = location.pathname;
        const active = item.to === '/' ? path === '/' : item.to === '/shop' ? path.startsWith('/shop') && !path.startsWith('/shop/account') : item.to === '/sim' ? path.startsWith('/sim') : item.to === '/repair' ? path.startsWith('/repair') : path.startsWith('/shop/account') || path.startsWith('/workspace');
        const accountItem = item.icon === UserRound;
        return <NavLink key={`${variant}-${item.to}`} to={accountItem ? (signedIn ? accountTo : '#') : item.to} end={item.end} onClick={(event) => { if (accountItem) { event.preventDefault(); openAccount(); } }} className={`af-public-bottom-nav__item${active ? ' is-active' : ''}${accountItem && signedIn ? ' is-authenticated' : ''}`}>
          <Icon size={19} strokeWidth={1.9} />
          <span>{item.label}</span>
        </NavLink>;
      })}
    </nav>
    <CustomerAuthModal open={authOpen} onClose={closeAuth} initialMode={authMode} />
  </>;
}
