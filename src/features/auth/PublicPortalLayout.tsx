import { Outlet, useLocation } from 'react-router-dom';
import { PublicSiteHeader } from '../../components/public/PublicSiteHeader';
import { PublicSiteFooter } from '../../components/public/PublicSiteFooter';

type PortalVariant = 'repair' | 'global';
export function PublicPortalLayout({ variant = 'repair' }: { variant?: PortalVariant }) {
  const location = useLocation();
  const isAuthPage = location.pathname === '/repair/login' || location.pathname === '/repair/register';
  const isLanding = location.pathname === '/' && variant === 'global';
  return <div className={`ax-public-app precision-app ax-public-app--${variant}${isAuthPage ? ' ax-public-app--auth' : ''}${isLanding ? ' ax-public-app--home' : ''}`} dir="rtl">
    {!isAuthPage && <PublicSiteHeader variant={variant} />}
    <main className={`ax-public-content precision-content${isAuthPage ? ' ax-public-content--auth' : ''}`}><Outlet /></main>
    {!isAuthPage && <PublicSiteFooter variant={variant} />}
  </div>;
}
