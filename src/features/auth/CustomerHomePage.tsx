import { Link } from 'react-router-dom';
import { ArrowLeft, ClipboardCheck, Search, Smartphone, Wrench } from 'lucide-react';

const actions = [
  { title: 'ثبت درخواست تعمیر', detail: 'مشخصات دستگاه و شرح مشکل را ثبت کنید.', to: '/repair/booking', icon: ClipboardCheck, primary: true },
  { title: 'پیگیری تعمیر', detail: 'آخرین وضعیت درخواست و دستگاه را ببینید.', to: '/repair/track', icon: Search },
  { title: 'تعمیرات من', detail: 'سوابق و درخواست‌های متصل به حساب خود را ببینید.', to: '/shop/account?tab=repairs', icon: Smartphone },
];

export function CustomerHomePage() {
  return <div className="af-module-page af-module-page--repair af-repair-center" dir="rtl">
    <header className="af-repair-center__heading">
      <span className="af-repair-center__mark"><Wrench size={24}/></span>
      <span className="af-repair-center__eyebrow">مرکز تعمیرات</span>
      <h1>چه کاری می‌خواهید انجام دهید؟</h1>
      <p>از اینجا می‌توانید درخواست تعمیر ثبت کنید یا وضعیت خدمات خود را دنبال کنید.</p>
    </header>
    <section className="af-repair-action-grid" aria-label="عملیات مرکز تعمیرات">
      {actions.map(({ title, detail, to, icon: Icon, primary }) => <Link key={title} to={to} className={`af-repair-action-card${primary ? ' is-primary' : ''}`}>
        <span className="af-repair-action-card__icon"><Icon size={23}/></span>
        <b>{title}</b>
        <small>{detail}</small>
        <span className="af-repair-action-card__go"><ArrowLeft size={16}/></span>
      </Link>)}
    </section>
    <div className="af-module-note"><Wrench size={17}/><span>هزینه تعمیر پیش از شروع اعلام می‌شود و انجام تعمیر هزینه‌دار به تأیید شما نیاز دارد.</span></div>
  </div>;
}
