import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, ChevronLeft, ChevronRight, CreditCard,
  Headphones, ShieldCheck, Truck,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { PublicReview } from '../../lib/types';
import { api as storeApi } from '../../storeApp/lib/api';

/**
 * Single-screen landing — pixel-faithful to the approved reference poster.
 * The whole page lives inside one viewport (100dvh) and never scrolls on
 * desktop; every dimension is expressed in dvh units so the layout behaves
 * like a poster that scales with the screen.
 */

type HeroSlide = {
  title: string;
  emphasis: string;
  subtitle: string;
  description: string;
  image: string;
  alt: string;
  href: string;
  action: string;
  tone: 'welcome' | 'store' | 'sim' | 'repair';
};

const heroSlides: HeroSlide[] = [
  {
    title: 'خوش آمدید به', emphasis: '',
    subtitle: 'فروشگاه، سیم‌کارت و مرکز تخصصی تعمیرات موبایل',
    description: 'کیفیت، اعتماد، خدمات حرفه‌ای',
    image: '/images/lux/gen-hero-welcome.png', alt: 'ترکیب سه‌بعدی گوشی هوشمند، سیم‌کارت و پیچ‌گوشتی',
    href: '/shop', action: 'شروع خرید', tone: 'welcome',
  },
  {
    title: 'انتخابی هوشمند', emphasis: 'برای خرید',
    subtitle: 'محصولات دیجیتال و لوازم جانبی',
    description: 'جدیدترین گوشی‌ها و لوازم جانبی اصل و اورجینال',
    image: '/images/lux/gen-card-store.png', alt: 'هندزفری و ساعت هوشمند روی پس‌زمینه آبی روشن',
    href: '/shop/products', action: 'مشاهده محصولات', tone: 'store',
  },
  {
    title: 'شماره دلخواهتان را', emphasis: 'پیدا کنید',
    subtitle: 'انتخاب و خرید شماره دلخواه',
    description: 'شماره‌های رند و عادی، شفاف و با قیمت مشخص',
    image: '/images/lux/gen-card-sim.png', alt: 'سیم‌کارت‌ها روی پس‌زمینه سبز نعنایی',
    href: '/sim', action: 'جست‌وجوی شماره', tone: 'sim',
  },
  {
    title: 'تعمیر تخصصی موبایل', emphasis: 'با تأیید شما',
    subtitle: 'تعمیر سریع و مطمئن انواع موبایل',
    description: 'هزینه تعمیر پیش از شروع اعلام می‌شود و تصمیم نهایی با شماست',
    image: '/images/lux/gen-card-repair.png', alt: 'تعمیر گوشی با ابزار تخصصی روی پس‌زمینه هلویی',
    href: '/repair/booking', action: 'ثبت درخواست تعمیر', tone: 'repair',
  },
];

const trustItems = [
  { icon: ShieldCheck, label: 'مشخصات شفاف', tone: 'teal' },
  { icon: Headphones, label: 'پیگیری خدمات', tone: 'blue' },
  { icon: Truck, label: 'ثبت سفارش', tone: 'orange' },
  { icon: CreditCard, label: 'حساب یکپارچه', tone: 'amber' },
];

const serviceCards = [
  { to: '/repair', tone: 'repair', image: '/images/lux/gen-card-repair.png', label: 'تعمیرات موبایل', caption: 'تعمیر سریع و مطمئن انواع موبایل', alt: 'تعمیر تخصصی موبایل' },
  { to: '/sim', tone: 'sim', image: '/images/lux/gen-card-sim.png', label: 'سیم‌کارت', caption: 'انتخاب و خرید شماره دلخواه', alt: 'سیم‌کارت و شماره اختصاصی' },
  { to: '/shop', tone: 'store', image: '/images/lux/gen-card-store.png', label: 'فروشگاه', caption: 'مشاهده محصولات و ثبت سفارش', alt: 'فروشگاه موبایل و لوازم جانبی' },
];

export function PortalChoicePage() {
  const [activeSlide, setActiveSlide] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [reviewPaused, setReviewPaused] = useState(false);
  const storeInfo = useQuery({ queryKey: ['store-bootstrap'], queryFn: () => storeApi.get<{ profile?: { name?: string; description?: string; aboutText?: string } }>('/store/bootstrap'), staleTime: 60_000 });
  const storeName = storeInfo.data?.profile?.name?.trim() || '';
  const reviews = useQuery({
    queryKey: ['public-reviews'],
    queryFn: () => api.get<{ items: PublicReview[]; count: number; average: number }>('/public/reviews'),
    staleTime: 120_000,
  });
  const apiReviews = Array.isArray(reviews.data?.items) ? reviews.data.items : [];
  const reviewItems = apiReviews;
  const currentSlide = heroSlides[activeSlide];
  const visibleReviews = Array.from({ length: Math.min(3, reviewItems.length) }, (_, index) => reviewItems[(reviewIndex + index) % reviewItems.length]);

  useEffect(() => {
    if (heroPaused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setActiveSlide((current) => (current + 1) % heroSlides.length), 6500);
    return () => window.clearInterval(timer);
  }, [heroPaused]);

  useEffect(() => {
    if (reviewItems.length <= 3 || reviewPaused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setReviewIndex((current) => (current + 1) % reviewItems.length), 5600);
    return () => window.clearInterval(timer);
  }, [reviewItems.length, reviewPaused]);

  const changeHero = (direction: -1 | 1) => setActiveSlide((current) => (current + direction + heroSlides.length) % heroSlides.length);
  const changeReview = (direction: -1 | 1) => setReviewIndex((current) => reviewItems.length ? (current + direction + reviewItems.length) % reviewItems.length : 0);

  return <div className="af-land" dir="rtl">

    {/* ---- HERO ---- */}
    <section
      className="af-land-hero"
      data-tone={currentSlide.tone}
      aria-label="معرفی خدمات فروشگاه و خدمات"
      onMouseEnter={() => setHeroPaused(true)}
      onMouseLeave={() => setHeroPaused(false)}
      onFocus={() => setHeroPaused(true)}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHeroPaused(false); }}
    >
      <div className="af-land-hero__stage" key={`slide-${activeSlide}`}>
        <img className="af-land-hero__visual" src={currentSlide.image} alt={currentSlide.alt} fetchPriority={activeSlide === 0 ? 'high' : 'auto'} />
        <div className="af-land-hero__waves" aria-hidden="true"><i /><i /></div>
        <div className="af-land-hero__copy">
          <h1>{currentSlide.title} <em>{activeSlide === 0 ? (storeName || 'نام کسب‌وکار شما') : currentSlide.emphasis}</em></h1>
          <h2>{currentSlide.subtitle}</h2>
          <p>{currentSlide.description}</p>
          <Link className="af-land-hero__cta" to={currentSlide.href}>{currentSlide.action}<ArrowLeft size={16}/></Link>
        </div>
      </div>
      <button className="af-land-hero__arrow af-land-hero__arrow--start" type="button" onClick={() => changeHero(-1)} aria-label="اسلاید قبلی"><ChevronRight size={18}/></button>
      <button className="af-land-hero__arrow af-land-hero__arrow--end" type="button" onClick={() => changeHero(1)} aria-label="اسلاید بعدی"><ChevronLeft size={18}/></button>
      <div className="af-land-hero__dots" role="group" aria-label="انتخاب اسلاید بنر">
        {heroSlides.map((slide, index) => <button key={slide.href} type="button" className={activeSlide === index ? 'is-active' : ''} onClick={() => setActiveSlide(index)} aria-label={`نمایش اسلاید ${index + 1}`} aria-pressed={activeSlide === index}/>) }
      </div>
    </section>

    {/* ---- SERVICE CARDS ---- */}
    <section className="af-land-cards" aria-label="سه خدمت اصلی">
      {serviceCards.map((card) => (
        <Link key={card.to} to={card.to} className={`af-land-card af-land-card--${card.tone}`} aria-label={`${card.label}؛ ${card.caption}`}>
          <span className="af-land-card__body">
            <span className="af-land-card__arrow" aria-hidden="true"><ArrowLeft size={14} strokeWidth={2.6}/></span>
            <span className="af-land-card__text"><b>{card.label}</b><small>{card.caption}</small></span>
          </span>
          <span className="af-land-card__visual" aria-hidden="true"><img src={card.image} alt="" loading="lazy"/></span>
        </Link>
      ))}
    </section>

    {/* ---- TRUST STRIP ---- */}
    <section className="af-land-trust" aria-label="مزیت‌های خدمات">
      {trustItems.map((item) => {
        const Icon = item.icon;
        return <article key={item.label} className={`af-land-trust__item af-land-trust__item--${item.tone}`}><span className="af-land-trust__icon"><Icon size={17}/></span><b>{item.label}</b></article>;
      })}
    </section>

    {/* ---- PROMO + REVIEWS ---- */}
    <section className="af-land-bottom" aria-label="درباره مجموعه و تجربه مشتریان">
      <Link to="/about" className="af-land-promo" aria-label="همراه شما در دنیای دیجیتال">
        <span className="af-land-promo__visual" aria-hidden="true"><img src="/images/lux/gen-showroom.png" alt="" loading="lazy"/></span>
        <span className="af-land-promo__copy">
          <b>همراه شما در دنیای دیجیتال</b>
          <small>{storeInfo.data?.profile?.aboutText?.trim() || storeInfo.data?.profile?.description?.trim() || 'اطلاعات معرفی این کسب‌وکار هنوز توسط مدیر فروشگاه تکمیل نشده است.'}</small>
          <span className="af-land-promo__cta">بیشتر بدانید <ArrowLeft size={13}/></span>
        </span>
      </Link>

      <section className="af-land-reviews" aria-label="نظرات مشتریان" onMouseEnter={() => setReviewPaused(true)} onMouseLeave={() => setReviewPaused(false)} onFocus={() => setReviewPaused(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setReviewPaused(false); }}>
        <div className="af-land-reviews__head">
          <b>نظرات مشتریان</b>
          <Link to="/about" className="af-land-reviews__all">مشاهده همه <ArrowLeft size={13}/></Link>
        </div>
        {visibleReviews.length ? <div className="af-land-reviews__list">
          {visibleReviews.map((review) => <article className="af-land-review" key={review.id}>
            <span className="af-land-review__avatar" aria-hidden="true">{(review.customerName || 'م').trim().slice(0, 1)}</span>
            <span className="af-land-review__stars" aria-label={`${Math.max(0, Math.min(5, review.rating))} از ۵ ستاره`}>{'★'.repeat(Math.max(0, Math.min(5, review.rating)))}</span>
            <p>{review.comment}</p>
          </article>)}
        </div> : <div className="af-land-reviews__empty">هنوز دیدگاه تأییدشده‌ای ثبت نشده است.</div>}
        {reviewItems.length > 3 && <div className="af-land-reviews__controls">
          <div className="af-land-reviews__dots" role="group" aria-label="انتخاب گروه نظرات">
            {reviewItems.map((review, index) => <button key={review.id} type="button" className={index === reviewIndex ? 'is-active' : ''} onClick={() => setReviewIndex(index)} aria-label={`نمایش نظر ${index + 1}`} aria-pressed={index === reviewIndex}/>)}
          </div>
          <div className="af-land-reviews__nav">
            <button type="button" onClick={() => changeReview(-1)} aria-label="نظرات قبلی"><ChevronRight size={14}/></button>
            <button type="button" onClick={() => changeReview(1)} aria-label="نظرات بعدی"><ChevronLeft size={14}/></button>
          </div>
        </div>}
      </section>
    </section>
  </div>;
}
