import { Link, useLocation } from 'react-router-dom';
import {
  ArrowUpLeft, CircleHelp, Clock3, FileText, Globe, Instagram, MapPin,
  MessageCircle, Phone, Send, ShoppingBag, Smartphone, Store, Wrench,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../storeApp/lib/api';
import { BusinessLogo } from './BusinessLogo';

type FooterVariant = 'store' | 'repair' | 'sim' | 'global' | 'about' | 'faq' | 'legal' | 'contact';
type FooterProfile = {
  name?: string;
  description?: string;
  logoUrl?: string;
  phone?: string;
  address?: string;
  workingHours?: string;
  instagramUrl?: string;
  telegramUrl?: string;
  whatsappUrl?: string;
  websiteUrl?: string;
};

type SocialLink = {
  href: string;
  label: string;
  Icon: typeof Globe;
};

function safeExternalUrl(value?: string): string {
  const raw = value?.trim();
  if (!raw) return '';
  const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

function phoneHref(value: string): string {
  const normalized = value.replace(/[^\d+۰-۹٠-٩]/g, '');
  return normalized ? `tel:${normalized}` : '';
}

export function PublicSiteFooter({ variant = 'global' }: { variant?: FooterVariant }) {
  const location = useLocation();
  const pathVariant: FooterVariant = location.pathname === '/about' || location.pathname.endsWith('/about')
    ? 'about'
    : location.pathname === '/faq' || location.pathname.endsWith('/faq')
      ? 'faq'
      : location.pathname === '/legal' || location.pathname.endsWith('/legal')
        ? 'legal'
        : location.pathname === '/contact' || location.pathname.endsWith('/contact')
          ? 'contact'
          : location.pathname.startsWith('/shop')
            ? 'store'
            : location.pathname.startsWith('/sim')
              ? 'sim'
              : location.pathname.startsWith('/repair')
                ? 'repair'
                : variant;

  const { data } = useQuery({
    queryKey: ['store-bootstrap'],
    queryFn: () => api.get<{ profile?: FooterProfile }>('/store/bootstrap'),
    staleTime: 60_000,
  });

  const profile = data?.profile;
  const businessName = profile?.name?.trim() ?? '';
  const description = profile?.description?.trim() ?? '';
  const phone = profile?.phone?.trim() ?? '';
  const address = profile?.address?.trim() ?? '';
  const workingHours = profile?.workingHours?.trim() ?? '';
  const tel = phone ? phoneHref(phone) : '';

  const socials: SocialLink[] = [
    { href: safeExternalUrl(profile?.instagramUrl), label: 'اینستاگرام', Icon: Instagram },
    { href: safeExternalUrl(profile?.telegramUrl), label: 'تلگرام', Icon: Send },
    { href: safeExternalUrl(profile?.whatsappUrl), label: 'واتس‌اپ', Icon: MessageCircle },
    { href: safeExternalUrl(profile?.websiteUrl), label: 'وب‌سایت', Icon: Globe },
  ].filter((item) => Boolean(item.href));

  return (
    <footer key={pathVariant} className={`afsr-footer afsr-footer--${pathVariant}`} data-variant={pathVariant} dir="rtl">
      <div className="afsr-footer__container">
        <div className="afsr-footer__grid">
          <section className="afsr-footer__identity" aria-label="اطلاعات کسب‌وکار">
            <span className="afsr-footer__mark" aria-hidden="true"><BusinessLogo className="afsr-footer__logo" iconSize={23} /></span>
            <div className="afsr-footer__identity-copy">
              {businessName && <strong>{businessName}</strong>}
              {description && <p>{description}</p>}
            </div>
          </section>

          <nav className="afsr-footer__column afsr-footer__column--services" aria-label="بخش‌های خدماتی">
            <h2>خدمات</h2>
            <Link to="/shop"><ShoppingBag size={16} /> فروشگاه <ArrowUpLeft size={13} /></Link>
            <Link to="/sim"><Smartphone size={16} /> سیم‌کارت <ArrowUpLeft size={13} /></Link>
            <Link to="/repair"><Wrench size={16} /> تعمیرات <ArrowUpLeft size={13} /></Link>
          </nav>

          <nav className="afsr-footer__column afsr-footer__column--guides" aria-label="راهنمای مشتریان">
            <h2>راهنمای مشتریان</h2>
            <Link to="/about"><Store size={16} /> درباره مجموعه <ArrowUpLeft size={13} /></Link>
            <Link to="/faq"><CircleHelp size={16} /> پرسش‌های متداول <ArrowUpLeft size={13} /></Link>
            <Link to="/legal"><FileText size={16} /> قوانین و حریم خصوصی <ArrowUpLeft size={13} /></Link>
            <Link to="/contact"><Phone size={16} /> تماس با ما <ArrowUpLeft size={13} /></Link>
          </nav>

          <section className="afsr-footer__contact" aria-label="راه‌های ارتباطی">
            <h2>با ما در ارتباط باشید</h2>
            {tel && <a className="afsr-footer__contact-item" href={tel}><Phone size={16} /><span dir="ltr">{phone}</span></a>}
            {address && <span className="afsr-footer__contact-item"><MapPin size={16} /><span>{address}</span></span>}
            {workingHours && <span className="afsr-footer__contact-item"><Clock3 size={16} /><span>{workingHours}</span></span>}
            {socials.length > 0 && (
              <div className="afsr-footer__socials" aria-label="شبکه‌های اجتماعی">
                {socials.map(({ href, label, Icon }) => (
                  <a href={href} key={label} target="_blank" rel="noopener noreferrer" aria-label={label} title={label}>
                    <Icon size={17} strokeWidth={1.8} />
                  </a>
                ))}
              </div>
            )}
            <Link to="/contact" className="afsr-footer__contact-link">اطلاعات بیشتر <ArrowUpLeft size={14} /></Link>
          </section>
        </div>

        <div className="afsr-footer__bottom">
          <span>© {new Date().getFullYear().toLocaleString('fa-IR')} {businessName ? `${businessName} · ` : ''}تمامی حقوق محفوظ است.</span>
          <Link to="/contact">ارتباط با ما <ArrowUpLeft size={13} /></Link>
        </div>
      </div>
    </footer>
  );
}
