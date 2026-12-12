import { Outlet, useLocation } from 'react-router-dom';
import { PublicSiteHeader } from '../../components/public/PublicSiteHeader';
import { PublicSiteFooter } from '../../components/public/PublicSiteFooter';
export function StoreHeader() { return <PublicSiteHeader variant="store" />; }
export function StoreFooter() { return <PublicSiteFooter variant="store" />; }
export function StoreLayout() {
  const location = useLocation();
  const isStandaloneAuth = /^\/shop\/account\/(login|register)\/?$/.test(location.pathname);
  return <div className={`store-site${isStandaloneAuth ? ' store-site--auth' : ''}`}>
    {!isStandaloneAuth && <StoreHeader />}
    <main><Outlet /></main>
    {!isStandaloneAuth && <StoreFooter />}
  </div>;
}
export function PageHero({ eyebrow, title, description }: { eyebrow: string; title: string; description: string; }) {
  return <div className="page-hero"><div className="container"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div></div>;
}
