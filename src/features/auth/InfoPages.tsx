import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, BadgeCheck, BatteryCharging, Camera, CheckCircle2, ChevronDown,
  CircleHelp, Clock3, Cpu, MapPin, MonitorSmartphone, Smartphone, ShieldCheck,
  CircleDollarSign, ArrowUpLeft, ShoppingBag, Wrench, Phone, Navigation, FileText,
} from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { Field, Input, Select, Textarea } from '../../components/Field';
import { api } from '../../lib/api';
import { api as storeApi } from '../../storeApp/lib/api';
import { useUIStore } from '../../stores/ui-store';
import { useMutation } from '@tanstack/react-query';
import { Reveal } from '../../components/motion/Reveal';

function PublicPageIntro({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <Reveal className="ax-public-page-intro"><span className="ax-section-overline">{eyebrow}</span><h1>{title}</h1><p>{description}</p><div className="ax-public-page-intro__breadcrumb"><Link to="/">خانه</Link><ArrowLeft size={13}/><span>{eyebrow}</span></div></Reveal>;
}

function safeContactUrl(value?: string): string {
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

const serviceItems = [
  { title: 'نمایشگر و تاچ', detail: 'شکستگی، خطوط تصویر، تغییر رنگ یا اختلال لمس', icon: MonitorSmartphone, tone: 'violet' },
  { title: 'باتری و شارژ', detail: 'افت ظرفیت، خاموشی ناگهانی و اختلال درگاه شارژ', icon: BatteryCharging, tone: 'lime' },
  { title: 'دوربین و صدا', detail: 'بررسی عملکرد دوربین، میکروفن و بلندگو', icon: Camera, tone: 'orange' },
  { title: 'برد و قطعات داخلی', detail: 'عیب‌یابی تخصصی ایرادهای سخت‌افزاری', icon: Cpu, tone: 'blue' },
];

export function ServicesPage() {
  return <div className="ax-public-editorial-page">
    <PublicPageIntro eyebrow="خدمات تعمیر" title="هر ایرادی، از یک بررسی دقیق شروع می‌شود." description="حوزه‌ای را که به مشکل دستگاه شما نزدیک‌تر است انتخاب کنید. این دسته‌بندی برای ثبت شرح بهتر درخواست است؛ تشخیص نهایی پس از بررسی فنی انجام می‌شود."/>
    <div className="ax-public-service-grid">{serviceItems.map(({ title, detail, icon: Icon, tone }, index) => <Reveal key={title} delay={index * 65}><article className="ax-public-service-card"><span className={`ax-public-service-card__icon ax-public-service-card__icon--${tone}`}><Icon size={23}/></span><span className="ax-public-service-card__number">۰{index + 1}</span><h2>{title}</h2><p>{detail}</p></article></Reveal>)}</div>
    <section className="ax-public-note-panel"><span><ShieldCheck size={22}/></span><div><b>تشخیص و هزینه پس از بررسی مشخص می‌شود</b><p>نوع قطعه، شدت آسیب و مدل دستگاه بر هزینه و زمان تعمیر اثر دارند. پیش از آغاز کار هزینه و شرایط باید به شما اعلام شود.</p></div></section>
    <section className="ax-public-bottom-prompt"><div><span className="ax-section-overline">قدم بعدی</span><h2>نوع ایراد را می‌دانید؟ درخواست را ثبت کنید.</h2></div><Link className="ax-button ax-button--primary" to="/repair/booking">شروع ثبت درخواست <ArrowLeft size={17}/></Link></section>
  </div>;
}


export function PlatformServicesPage() {
  const offerings = [
    { title: 'فروشگاه دیجیتال', detail: 'گوشی، لوازم جانبی و تجهیزات هوشمند را بررسی و از کاتالوگ فروشگاه انتخاب کنید.', icon: ShoppingBag, tone: 'lime', to: '/shop', action: 'ورود به فروشگاه' },
    { title: 'شماره‌های اختصاصی', detail: 'شماره‌ها را بر اساس اپراتور و الگوی دلخواه جست‌وجو و برای تکمیل حضوری درخواست رزرو ثبت کنید.', icon: Smartphone, tone: 'blue', to: '/sim', action: 'مشاهده شماره‌ها' },
    { title: 'تعمیرات تخصصی', detail: 'درخواست بررسی دستگاه را ثبت کنید و مراحل عیب‌یابی، اعلام هزینه و تعمیر را پیگیری کنید.', icon: Wrench, tone: 'orange', to: '/repair', action: 'ورود به مرکز تعمیرات' },
  ];
  return <div className="ax-public-editorial-page">
    <PublicPageIntro eyebrow="خدمات مجموعه" title="سه مسیر روشن برای نیازهای دیجیتال شما." description="هر خدمت مسیر مستقل خود را دارد؛ از انتخاب محصول و شماره تا ثبت و پیگیری خدمات تخصصی تعمیر." />
    <div className="ax-public-service-grid ax-platform-service-grid">{offerings.map(({ title, detail, icon: Icon, tone, to, action }, index) => <Reveal key={title} delay={index * 65}><article className="ax-public-service-card"><span className={`ax-public-service-card__icon ax-public-service-card__icon--${tone}`}><Icon size={23}/></span><span className="ax-public-service-card__number">۰{index + 1}</span><h2>{title}</h2><p>{detail}</p><Link to={to}>{action} <ArrowLeft size={15}/></Link></article></Reveal>)}</div>
  </div>;
}

export function PricingPage() {
  const factors = [
    ['مدل و نسخه دستگاه', 'نسل دستگاه و نوع قطعه سازگار'],
    ['نوع و شدت خرابی', 'محل آسیب و نیاز به بررسی تکمیلی'],
    ['قطعه موردنیاز', 'نوع قطعه، کیفیت و امکان تأمین آن'],
    ['میزان و زمان کار', 'پیچیدگی باز و بسته‌کردن و تست نهایی'],
  ];
  return <div className="ax-public-editorial-page">
    <PublicPageIntro eyebrow="هزینه تعمیر" title="قیمت روشن، قبل از شروع تعمیر." description="برای اعلام مبلغ قابل اتکا، ابتدا باید مدل دستگاه و نوع خرابی بررسی شود. در حال حاضر فهرست قیمت تأییدشده‌ای در سامانه ثبت نشده است."/>
    <section className="ax-pricing-explainer"><div className="ax-pricing-explainer__icon"><CircleDollarSign size={27}/></div><div><span className="ax-section-overline">شفافیت هزینه</span><h2>هیچ مبلغی را حدس نمی‌زنیم.</h2><p>به‌جای نمایش قیمت تخمینی و گمراه‌کننده، درخواست شما بررسی می‌شود و هزینه نهایی پیش از شروع تعمیر اعلام خواهد شد. تصمیم برای ادامه کار با شماست.</p><Link to="/repair/booking">ثبت مشخصات برای بررسی <ArrowLeft size={15}/></Link></div><span className="ax-pricing-explainer__stamp">برآورد<br/>پس از<br/>بررسی</span></section>
    <section className="ax-pricing-factor-section"><div className="ax-public-block-heading"><span className="ax-section-overline">عوامل مؤثر بر هزینه</span><h2>چه چیزهایی در برآورد نهایی اثر دارند؟</h2><p>مبلغ تعمیر فقط به نام قطعه وابسته نیست؛ وضعیت واقعی دستگاه نیز اهمیت دارد.</p></div><div className="ax-pricing-factor-grid">{factors.map(([name, detail], index) => <article key={name}><span>۰{index + 1}</span><div><b>{name}</b><small>{detail}</small></div><ShieldCheck size={18}/></article>)}</div></section>
    <div className="ax-public-note-panel"><span><ShieldCheck size={22}/></span><div><b>تأیید شما پیش از انجام تعمیر</b><p>ثبت درخواست اولیه به‌معنی پذیرش هزینه یا شروع تعمیر نیست. پس از بررسی و اعلام برآورد، شرایط باید با شما هماهنگ شود.</p></div></div>
  </div>;
}

export function FaqPage() {
  const [expanded, setExpanded] = useState<number | null>(0);
  const { data, isLoading } = useQuery({
    queryKey: ['store-bootstrap'],
    queryFn: () => storeApi.get<{ policies?: { faqs?: Array<{ question: string; answer: string }> } }>('/store/bootstrap'),
    staleTime: 60_000,
  });
  const faqItems = data?.policies?.faqs ?? [];
  return <div className="ax-public-editorial-page af-info-page af-info-page--faq" dir="rtl">
    <PublicPageIntro eyebrow="راهنمای مشتریان" title="پاسخ پرسش‌های شما" description="پاسخ‌های ثبت‌شده توسط مدیریت را در این بخش بخوانید." />
    <div className="ax-faq-editorial-layout"><div className="ax-faq-editorial-list">
      {isLoading && <div className="af-info-loading">در حال دریافت پرسش‌ها…</div>}
      {!isLoading && faqItems.map(({ question, answer }, index) => <article className={`ax-faq-editorial-item${expanded === index ? ' ax-is-open' : ''}`} key={`${question}-${index}`}>
        <button type="button" aria-expanded={expanded === index} aria-controls={`af-faq-answer-${index}`} onClick={() => setExpanded(expanded === index ? null : index)}><span className="ax-faq-editorial-item__number">{String(index + 1).padStart(2, '0')}</span><b>{question}</b><span className="ax-faq-editorial-item__toggle"><ChevronDown size={18}/></span></button>
        <div id={`af-faq-answer-${index}`} className="ax-faq-editorial-answer" hidden={expanded !== index}><p>{answer}</p></div>
      </article>)}
      {!isLoading && faqItems.length === 0 && <EmptyState icon={<CircleHelp size={26}/>} title="پرسشی ثبت نشده است" description="پرسش‌ها و پاسخ‌ها پس از ثبت در تنظیمات مدیریت، در این صفحه نمایش داده می‌شوند." />}
    </div></div>
  </div>;
}

export function AboutPage() {
  const { data } = useQuery({ queryKey: ['store-bootstrap'], queryFn: () => storeApi.get<{ profile?: { name?: string; description?: string; aboutTitle?: string; aboutText?: string; serviceYears?: string } }>('/store/bootstrap'), staleTime: 60_000 });
  const profile = data?.profile;
  const name = profile?.name?.trim() || '';
  const intro = profile?.aboutText?.trim() || profile?.description?.trim() || 'اطلاعات معرفی کسب‌وکار هنوز توسط مدیر فروشگاه تکمیل نشده است.';
  const title = profile?.aboutTitle?.trim() || (name ? `درباره ${name}` : 'درباره فروشگاه');
  return <div className="ax-public-editorial-page af-info-page af-info-page--about ax-about-compact" dir="rtl">
    <header className="ax-about-compact__heading"><span className="ax-section-overline">درباره مجموعه</span><h1>{title}</h1><p>{intro}</p></header>
    <section className="ax-about-compact__story" aria-label="معرفی مجموعه">
      <div className="ax-about-compact__experience"><span className="ax-about-compact__experience-icon"><BadgeCheck size={23}/></span><strong>{profile?.serviceYears?.trim() || '—'}</strong><b>{profile?.serviceYears?.trim() ? 'سال سابقه اعلام‌شده' : 'سابقه ثبت نشده'}</b><small>این مقدار از تنظیمات فروشگاه خوانده می‌شود.</small></div>
      <div className="ax-about-compact__story-copy"><span className="ax-section-overline">رویکرد خدمات</span><h2>از انتخاب تا پیگیری، مسیر روشن باشد.</h2><p>فروشگاه، سیم‌کارت و تعمیرات در مسیرهای مشخص و قابل پیگیری ارائه می‌شوند. جزئیات معرفی و مشخصات کسب‌وکار از پنل مدیریت قابل تکمیل است.</p></div>
    </section>
    <section className="ax-about-compact__services" aria-label="مسیرهای خدمت">
      <article><span className="is-store"><ShoppingBag size={22}/></span><div><small>فروشگاه</small><h2>محصولات و لوازم جانبی</h2><p>بررسی کالاها، مشاهده مشخصات و ثبت سفارش.</p></div></article>
      <article><span className="is-sim"><Smartphone size={22}/></span><div><small>سیم‌کارت</small><h2>جست‌وجو و درخواست شماره</h2><p>مشاهده شماره‌های موجود و ثبت درخواست انتقال حضوری.</p></div></article>
      <article><span className="is-repair"><Wrench size={22}/></span><div><small>تعمیرات</small><h2>بررسی و پیگیری دستگاه</h2><p>ثبت درخواست، بررسی فنی و اعلام هزینه پیش از شروع تعمیر.</p></div></article>
    </section>
  </div>;
}

export function ContactPage() {
  const shop = useQuery({
    queryKey: ['store-bootstrap'],
    queryFn: () => storeApi.get<{ profile?: { name?: string; phone?: string; address?: string; workingHours?: string; description?: string; instagramUrl?: string; telegramUrl?: string; whatsappUrl?: string; websiteUrl?: string } }>('/store/bootstrap'),
    staleTime: 60_000,
  });
  const profile = shop.data?.profile;
  const address = profile?.address?.trim() ?? '';
  const phone = profile?.phone?.trim() ?? '';
  const workingHours = profile?.workingHours?.trim() ?? '';
  const shopName = profile?.name?.trim() ?? '';
  const mapSource = address ? `https://www.google.com/maps?q=${encodeURIComponent(address)}&output=embed` : '';
  const directions = address ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}` : '';
  const socials = [
    safeContactUrl(profile?.instagramUrl) ? { label: 'اینستاگرام', href: safeContactUrl(profile?.instagramUrl) } : null,
    safeContactUrl(profile?.telegramUrl) ? { label: 'تلگرام', href: safeContactUrl(profile?.telegramUrl) } : null,
    safeContactUrl(profile?.whatsappUrl) ? { label: 'واتس‌اپ', href: safeContactUrl(profile?.whatsappUrl) } : null,
    safeContactUrl(profile?.websiteUrl) ? { label: 'وب‌سایت', href: safeContactUrl(profile?.websiteUrl) } : null,
  ].filter((item): item is { label: string; href: string } => Boolean(item));
  return <div className="ax-public-editorial-page af-info-page af-info-page--contact ax-contact-compact" dir="rtl">
    <header className="af-info-page__heading"><span className="ax-section-overline">راه‌های ارتباط و مراجعه</span><h1>{shopName ? `تماس با ${shopName}` : 'ارتباط با مجموعه'}</h1><p>{profile?.description?.trim() || 'اطلاعات تماس و مسیرهای ارتباطی ثبت‌شده را از این بخش مشاهده کنید.'}</p></header>
    {shop.isLoading ? <div className="af-info-loading">در حال دریافت اطلاعات تماس…</div> : (phone || address || workingHours || socials.length > 0) ? <section className="ax-contact-card" aria-label="اطلاعات تماس کسب‌وکار">
      <div className="ax-contact-card__details">
        {phone && <a className="ax-contact-card__line" href={`tel:${phone}`}><span><Phone size={18}/></span><div><small>شماره تماس</small><b dir="ltr">{phone}</b></div><ArrowUpLeft size={16}/></a>}
        {address && <div className="ax-contact-card__line"><span><MapPin size={18}/></span><div><small>نشانی</small><b>{address}</b></div></div>}
        {workingHours && <div className="ax-contact-card__line"><span><Clock3 size={18}/></span><div><small>ساعات کاری</small><b>{workingHours}</b></div></div>}
        {socials.length > 0 && <div className="af-contact-social-list">{socials.map((social) => <a key={social.label} href={social.href} target="_blank" rel="noreferrer">{social.label}<ArrowUpLeft size={14}/></a>)}</div>}
        {address && <a className="ax-contact-card__directions" href={directions} target="_blank" rel="noreferrer"><Navigation size={16}/> مسیریابی <ArrowLeft size={15}/></a>}
        <nav className="ax-contact-card__services" aria-label="مسیرهای خدمات"><Link to="/shop"><ShoppingBag size={15}/> فروشگاه</Link><Link to="/sim"><Smartphone size={15}/> سیم‌کارت</Link><Link to="/repair"><Wrench size={15}/> تعمیرات</Link></nav>
      </div>
      <div className="ax-contact-card__map" aria-label="موقعیت روی نقشه">{address ? <iframe title={shopName ? `موقعیت ${shopName} روی نقشه` : 'موقعیت روی نقشه'} src={mapSource} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen/> : <div className="ax-contact-card__placeholder"><MapPin size={28}/><b>نشانی ثبت نشده است</b><small>با ثبت نشانی در تنظیمات، نقشه در این بخش نمایش داده می‌شود.</small></div>}</div>
    </section> : <EmptyState icon={<Phone size={26}/>} title="اطلاعات تماس ثبت نشده است" description="مدیر می‌تواند شماره تماس، نشانی و راه‌های ارتباطی را در تنظیمات کسب‌وکار ثبت کند." />}
  </div>;
}

export function LegalPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['store-bootstrap'],
    queryFn: () => storeApi.get<{ policies?: { privacy?: string; terms?: string; returns?: string; warranty?: string } }>('/store/bootstrap'),
    staleTime: 60_000,
  });
  const policies = data?.policies;
  const sections = [
    { title: 'حریم خصوصی', text: policies?.privacy?.trim() ?? '', icon: ShieldCheck },
    { title: 'قوانین و شرایط استفاده', text: policies?.terms?.trim() ?? '', icon: FileText },
    { title: 'شرایط مرجوعی', text: policies?.returns?.trim() ?? '', icon: ArrowLeft },
    { title: 'ضمانت و خدمات پس از فروش', text: policies?.warranty?.trim() ?? '', icon: BadgeCheck },
  ].filter((item) => item.text);
  return <div className="ax-public-editorial-page af-info-page af-info-page--legal" dir="rtl">
    <PublicPageIntro eyebrow="اطلاعات حقوقی" title="قوانین و حریم خصوصی" description="متن‌های منتشرشده و تأییدشده توسط مدیریت در این صفحه نمایش داده می‌شوند."/>
    {isLoading ? <div className="af-info-loading">در حال دریافت اطلاعات…</div> : sections.length > 0 ? <section className="ax-legal-editorial-card af-legal-dynamic">{sections.map(({ title, text, icon: Icon }) => <article key={title}><span className="af-legal-dynamic__icon"><Icon size={19}/></span><div><h2>{title}</h2><p>{text}</p></div></article>)}</section> : <EmptyState icon={<ShieldCheck size={26}/>} title="محتوای حقوقی ثبت نشده است" description="قوانین و متن حریم خصوصی پس از ثبت در تنظیمات مدیریت در این صفحه نمایش داده می‌شوند."/>}
  </div>;
}

export function BusinessRequestPage() {
  const notify = useUIStore((state) => state.notify);
  const [reference, setReference] = useState('');
  const [values, setValues] = useState({ organizationName: '', contactName: '', phone: '', quantityBand: '1_5', notes: '' });
  const update = (key: keyof typeof values, value: string) => setValues((current) => ({ ...current, [key]: value }));
  const mutation = useMutation({
    mutationFn: () => api.post<{ referenceNo: string }>('/public/organization-requests', values),
    onSuccess: (result) => setReference(result.referenceNo),
    onError: (error) => notify(error instanceof Error ? error.message : 'ثبت درخواست همکاری ناموفق بود.', 'error'),
  });
  if (reference) return <div className="ax-page-container ax-public-info-page"><section className="ax-surface-card ax-public-confirmation"><span><CheckCircle2 size={30} /></span><span className="ax-eyebrow">درخواست همکاری ثبت شد</span><h1>درخواست شما به مجموعه ارسال شد.</h1><p>شناسه زیر را برای پیگیری درخواست نگهداری کنید. ثبت درخواست به‌معنی تأیید قیمت یا زمان انجام همکاری نیست.</p><b className="ax-reference-code" dir="ltr">{reference}</b><Link className="ax-button ax-button--primary" to="/repair">بازگشت به خانه <ArrowLeft size={16} /></Link></section></div>;
  return <div className="ax-page-container ax-public-info-page"><PageHeader eyebrow="خدمات سازمانی" title="مدیریت درخواست‌های تعمیر سازمانی با فرآیندی شفاف و قابل پیگیری." description="برای آغاز بررسی همکاری، اطلاعات اولیه سازمان و تعداد تقریبی دستگاه‌ها را ثبت کنید." />
    <section className="ax-surface-card"><div className="ax-business-steps">{[['ثبت نیاز', 'نوع و تعداد دستگاه‌ها را مشخص کنید.'], ['بررسی درخواست', 'جزئیات فنی و شرایط اولیه همکاری بررسی خواهد شد.'], ['هماهنگی همکاری', 'برآورد هزینه و زمان پس از بررسی اعلام می‌شود.']].map(([title, description], index) => <div key={title}><span>{index + 1}</span><b>{title}</b><small>{description}</small></div>)}</div></section>
    <section className="ax-surface-card"><form className="ax-form-stack" onSubmit={(event: FormEvent) => { event.preventDefault(); mutation.mutate(); }}>
      <Field label="نام سازمان"><Input required minLength={2} value={values.organizationName} onChange={(event) => update('organizationName', event.target.value)} /></Field>
      <div className="ax-form-grid"><Field label="نام رابط"><Input required minLength={2} value={values.contactName} onChange={(event) => update('contactName', event.target.value)} /></Field><Field label="شماره تماس"><Input required inputMode="tel" dir="ltr" value={values.phone} onChange={(event) => update('phone', event.target.value)} placeholder="09xxxxxxxxx" /></Field></div>
      <Field label="تعداد تقریبی دستگاه‌ها"><Select value={values.quantityBand} onChange={(event) => update('quantityBand', event.target.value)}><option value="1_5">۱ تا ۵ دستگاه</option><option value="6_20">۶ تا ۲۰ دستگاه</option><option value="21_50">۲۱ تا ۵۰ دستگاه</option><option value="OVER_50">بیش از ۵۰ دستگاه</option></Select></Field>
      <Field label="توضیح نیاز (اختیاری)"><Textarea rows={4} maxLength={1500} value={values.notes} onChange={(event) => update('notes', event.target.value)} /></Field>
      <button className="ax-button ax-button--primary" disabled={mutation.isPending}>{mutation.isPending ? 'در حال ارسال…' : 'ارسال درخواست همکاری'}</button>
      <p className="ax-form-hint">اطلاعات برای بررسی درخواست همکاری در سامانه مجموعه ثبت می‌شود. هزینه و زمان‌بندی پس از بررسی تعداد و مدل دستگاه‌ها اعلام خواهد شد.</p>
    </form></section>
  </div>;
}

export function NotFoundPage() {
  return <div className="ax-page-container"><EmptyState icon={<CircleHelp size={26} />} title="صفحه پیدا نشد" description="نشانی واردشده معتبر نیست یا این صفحه جابه‌جا شده است." action={<Link className="ax-button ax-button--primary" to="/repair">بازگشت به خانه</Link>} /></div>;
}
