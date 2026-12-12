import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { useAuth } from './lib/auth';
import { useQuery } from '@tanstack/react-query';
import { api } from './lib/api';
import { StoreLayout } from './components/StoreChrome';
import { AdminLayout } from './components/AdminChrome';
import { HomePage, ProductsPage, ProductDetailPage, CartPage, CheckoutPage, FavoritesPage, OrderConfirmedPage, TrackOrderPage, AdminDashboardPage, AdminProductsPage, AdminOrdersPage, AdminInventoryPage, AdminCustomersPage, AdminCategoriesPage, AdminCouponsPage, AdminReportsPage, AdminSettingsPage, AdminStaffPage, AdminLoginPage } from './features/StorePages';
import { UnifiedAccountPage } from './features/AccountPages';
import { CustomerAccessPage } from '../features/auth/CustomerAccessPage';
import { SearchPage } from './features/SearchPage';
import { SimLayout, SimHomePage, SimTransfersPage } from './features/SimPages';
import { WholesaleHomePage, WholesaleAccountPage } from './features/WholesalePages';
import { BusinessLogo } from '../components/public/BusinessLogo';
import { AdminPlatformDashboardPage, AdminSimPage, AdminWholesalePage, AdminFinancePage, AdminLoyaltyPage, AdminNotificationsPage, AdminBannersPage, AdminPlatformAuditPage } from './features/AdminPlatformPages';
function Boot({ text }: {
    text: string;
}) { return <div className="boot-screen"><BusinessLogo className="boot-screen__business-logo" iconSize={30}/><div className="loading-block"><span /><span /><span /></div><small>{text}</small></div>; }
function ProtectedAdmin() { const { user, loading } = useAuth(); const { data: setup, isLoading: setupLoading } = useQuery({ queryKey: ['store-bootstrap'], queryFn: () => api.get<{ profile?: { setupComplete?: boolean } }>('/store/bootstrap'), enabled: Boolean(user), retry: 1 }); if (loading || (user && setupLoading))
    return <Boot text="در حال بررسی دسترسی..."/>; if (!user)
    return <Navigate to="/admin/login" replace/>; if (setup && !setup.profile?.setupComplete && window.location.pathname !== '/admin/settings') return <Navigate to="/admin/settings?setup=1" replace/>; return <Outlet />; }
function PublicOnly() { const { user, loading } = useAuth(); if (loading)
    return <Boot text="در حال آماده‌سازی فروشگاه..."/>; if (user)
    return <Navigate to="/admin" replace/>; return <AdminLoginPage />; }
export function StoreRoutes() {
    return <Routes>
 <Route path="/shop" element={<StoreLayout />}><Route index element={<HomePage />}/><Route path="products" element={<ProductsPage />}/><Route path="products/:slug" element={<ProductDetailPage />}/><Route path="search" element={<SearchPage />}/><Route path="cart" element={<CartPage />}/><Route path="favorites" element={<FavoritesPage />}/><Route path="checkout" element={<CheckoutPage />}/><Route path="order-confirmed/:orderNo" element={<OrderConfirmedPage />}/><Route path="track" element={<TrackOrderPage />}/><Route path="account" element={<UnifiedAccountPage />}/><Route path="account/login" element={<CustomerAccessPage initialMode="login" />}/><Route path="account/register" element={<CustomerAccessPage initialMode="register" />}/><Route path="wholesale" element={<WholesaleHomePage />}/><Route path="wholesale/account" element={<WholesaleAccountPage />}/></Route>
 <Route path="/sim" element={<SimLayout />}><Route index element={<SimHomePage />}/><Route path="transfers" element={<SimTransfersPage />}/></Route>
 <Route path="/admin/login" element={<div className="store-site store-site--admin"><PublicOnly /></div>}/>
 <Route path="/admin" element={<div className="store-site store-site--admin"><ProtectedAdmin /></div>}><Route element={<AdminLayout />}><Route index element={<AdminDashboardPage />}/><Route path="products" element={<AdminProductsPage />}/><Route path="categories" element={<AdminCategoriesPage />}/><Route path="orders" element={<AdminOrdersPage />}/><Route path="inventory" element={<AdminInventoryPage />}/><Route path="customers" element={<AdminCustomersPage />}/><Route path="coupons" element={<AdminCouponsPage />}/><Route path="reports" element={<AdminReportsPage />}/><Route path="platform" element={<AdminPlatformDashboardPage />}/><Route path="sim" element={<AdminSimPage />}/><Route path="wholesale" element={<AdminWholesalePage />}/><Route path="finance" element={<AdminFinancePage />}/><Route path="loyalty" element={<AdminLoyaltyPage />}/><Route path="notifications" element={<AdminNotificationsPage />}/><Route path="banners" element={<AdminBannersPage />}/><Route path="audit" element={<AdminPlatformAuditPage />}/><Route path="settings" element={<AdminSettingsPage />}/><Route path="staff" element={<AdminStaffPage />}/></Route></Route>
 <Route path="*" element={<Navigate to="/" replace/>}/>
 </Routes>;
}
