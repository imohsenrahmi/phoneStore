import { useEffect, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './lib/auth';
import type { Role } from './lib/types';
import { AppShell } from './components/AppShell';
import { ToastStack } from './components/ToastStack';
import { LoginPage } from './features/auth/LoginPage';
import { PublicPortalLayout } from './features/auth/PublicPortalLayout';
import { CustomerHomePage } from './features/auth/CustomerHomePage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { TicketsPage } from './features/tickets/TicketsPage';
import { TicketDetailPage } from './features/tickets/TicketDetailPage';
import { CustomerBookingPage } from './features/tickets/CustomerBookingPage';
import { CustomerTrackPage } from './features/tickets/CustomerTrackPage';
import { InventoryPage } from './features/inventory/InventoryPage';
import { ReportsPage } from './features/reports/ReportsPage';
import { ProfilePage } from './features/profile/ProfilePage';
import { CustomersPage } from './features/customers/CustomersPage';
import { InvoicesPage } from './features/invoices/InvoicesPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { OrganizationRequestsPage } from './features/customers/OrganizationRequestsPage';
import { AboutPage, BusinessRequestPage, ContactPage, FaqPage, LegalPage, PlatformServicesPage, PricingPage, ServicesPage } from './features/auth/InfoPages';
import { useUIStore } from './stores/ui-store';
import { PortalChoicePage } from './features/auth/PortalChoicePage';
import { RequestCenterPage } from './features/auth/RequestCenterPage';
import { StoreAuthProvider } from './storeApp/lib/auth';
import { api as storeApi } from './storeApp/lib/api';
import { safeBrandImageUrl } from './storeApp/lib/branding';
import { StoreRoutes } from './storeApp/App';
import { ScrollRevealObserver } from './components/public/ScrollRevealObserver';
import { PWAInstallPrompt } from './components/public/PWAInstallPrompt';
import { BusinessLogo } from './components/public/BusinessLogo';

function BootScreen({ label }: { label: string }) {
  return <div className="ax-boot-screen"><span className="ax-boot-logo"><BusinessLogo className="ax-boot-business-logo" iconSize={28}/></span><div className="ax-loading-dots"/><small>{label}</small></div>;
}


/** Updates browser title, social metadata and favicon from the active business profile. */
function DynamicBusinessMetadata() {
  const { data } = useQuery({
    queryKey: ['store-bootstrap'],
    queryFn: () => storeApi.get<{ profile?: { name?: string; description?: string; logoUrl?: string } }>('/store/bootstrap'),
    staleTime: 60_000,
  });
  const profile = data?.profile;
  useEffect(() => {
    const name = profile?.name?.trim() || '';
    const description = profile?.description?.trim() || 'فروشگاه و خدمات دیجیتال';
    const title = name || 'فروشگاه و خدمات دیجیتال';
    document.title = title;
    const setMeta = (selector: string, attr: 'name' | 'property', key: string, content: string) => {
      let element = document.querySelector<HTMLMetaElement>(selector);
      if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attr, key);
        document.head.appendChild(element);
      }
      element.content = content;
    };
    setMeta('meta[name="description"]', 'name', 'description', description);
    setMeta('meta[name="application-name"]', 'name', 'application-name', title);
    setMeta('meta[name="apple-mobile-web-app-title"]', 'name', 'apple-mobile-web-app-title', title);
    setMeta('meta[property="og:title"]', 'property', 'og:title', title);
    setMeta('meta[property="og:description"]', 'property', 'og:description', description);
    const logo = safeBrandImageUrl(profile?.logoUrl) || '/icons/icon.svg';
    document.querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="apple-touch-icon"]').forEach((link) => { link.href = logo; });
    setMeta('meta[property="og:image"]', 'property', 'og:image', safeBrandImageUrl(profile?.logoUrl) || '/icons/icon-512.png');
  }, [profile?.name, profile?.description, profile?.logoUrl]);
  return null;
}

function ProtectedLayout() {
  const { user, loading } = useAuth();
  if (loading) return <BootScreen label="در حال آماده‌سازی فضای کاری…" />;
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}


function PublicOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <BootScreen label="در حال بارگذاری…" />;
  if (user) return <Navigate to="/workspace" replace />;
  return children;
}

function RoleGuard({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <BootScreen label="در حال بررسی دسترسی…" />;
  if (!user || !roles.includes(user.role)) return <Navigate to="/workspace" replace />;
  return children;
}

function ThemeSync() {
  const location = useLocation();
  const theme = useUIStore((state) => state.theme);
  const direction = useUIStore((state) => state.direction);
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => {
      const resolved = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme;
      document.documentElement.dataset.theme = resolved;
      const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
      const inStore = location.pathname.startsWith('/shop') || location.pathname.startsWith('/admin');
      const inSim = location.pathname.startsWith('/sim');
      const inRepair = location.pathname.startsWith('/repair') || location.pathname.startsWith('/workspace');
      const activeModule = inStore ? 'store' : inSim ? 'sim' : inRepair ? 'repair' : 'global';
      document.documentElement.dataset.module = activeModule;
      if (themeColor) {
        themeColor.content = inStore
          ? (resolved === 'dark' ? '#0A1611' : '#EFF6F1')
          : inSim
            ? (resolved === 'dark' ? '#0A1220' : '#EFF4FB')
            : inRepair
              ? (resolved === 'dark' ? '#1B120A' : '#FAF3EB')
              : (resolved === 'dark' ? '#0B1A2D' : '#E7F0FA');
      }
    };
    document.documentElement.dir = direction;
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [theme, direction, location.pathname]);
  return null;
}

function StoreExperience() { return <StoreAuthProvider><StoreRoutes /></StoreAuthProvider>; }

export function App() {
  return <BrowserRouter><DynamicBusinessMetadata /><ThemeSync /><Routes>
    <Route element={<PublicPortalLayout variant="global" />}><Route path="/" element={<PortalChoicePage />} /><Route path="/track" element={<RequestCenterPage />} /><Route path="/about" element={<AboutPage />} /><Route path="/contact" element={<ContactPage />} /><Route path="/faq" element={<FaqPage />} /><Route path="/legal" element={<LegalPage />} /><Route path="/services" element={<PlatformServicesPage />} /></Route>
    <Route path="/repair" element={<PublicPortalLayout />}>
      <Route index element={<CustomerHomePage />} />
      <Route path="login" element={<Navigate to="/shop/account/login" replace />} />
      <Route path="register" element={<Navigate to="/shop/account/register" replace />} />
      <Route path="account" element={<Navigate to="/shop/account" replace />} />
      <Route path="booking" element={<CustomerBookingPage />} />
      <Route path="track" element={<CustomerTrackPage />} />
      <Route path="services" element={<ServicesPage />} />
      <Route path="pricing" element={<PricingPage />} />
      <Route path="b2b" element={<BusinessRequestPage />} />
      <Route path="faq" element={<FaqPage />} />
      <Route path="about" element={<AboutPage />} />
      <Route path="contact" element={<ContactPage />} />
      <Route path="legal" element={<LegalPage />} />
    </Route>
    <Route path="/login" element={<PublicOnly><LoginPage /></PublicOnly>} />
    <Route element={<ProtectedLayout />}>
      <Route path="/workspace" element={<AppShell />}>
        <Route index element={<DashboardPage />} />
        <Route path="tickets" element={<TicketsPage />} />
        <Route path="tickets/:id" element={<TicketDetailPage />} />
        <Route path="inventory" element={<InventoryPage />} />
        <Route path="reports" element={<RoleGuard roles={['OWNER']}><ReportsPage /></RoleGuard>} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="customers" element={<CustomersPage />} />
        <Route path="organization-requests" element={<RoleGuard roles={['OWNER', 'CASHIER']}><OrganizationRequestsPage /></RoleGuard>} />
        <Route path="invoices" element={<RoleGuard roles={['OWNER', 'CASHIER']}><InvoicesPage /></RoleGuard>} />
        <Route path="settings" element={<RoleGuard roles={['OWNER']}><SettingsPage /></RoleGuard>} />
      </Route>
    </Route>
    <Route path="/customer/*" element={<Navigate to="/repair" replace />} />
    <Route path="/tickets/*" element={<Navigate to="/workspace/tickets" replace />} />
    <Route path="/inventory" element={<Navigate to="/workspace/inventory" replace />} />
    <Route path="/reports" element={<Navigate to="/workspace/reports" replace />} />
    <Route path="/profile" element={<Navigate to="/workspace/profile" replace />} />
    <Route path="/customers" element={<Navigate to="/workspace/customers" replace />} />
    <Route path="/organization-requests" element={<Navigate to="/workspace/organization-requests" replace />} />
    <Route path="/invoices" element={<Navigate to="/workspace/invoices" replace />} />
    <Route path="/settings" element={<Navigate to="/workspace/settings" replace />} />
    <Route path="/*" element={<StoreExperience />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes><ScrollRevealObserver /><PWAInstallPrompt /><ToastStack /></BrowserRouter>;
}
