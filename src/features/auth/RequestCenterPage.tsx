import { Link } from 'react-router-dom';
import { ArrowLeft, ClipboardList, Package, Smartphone, Wrench } from 'lucide-react';

const trackingPaths = [
  { title: 'سفارش فروشگاه', description: 'پیگیری سفارش با شماره سفارش و شماره تماس ثبت‌شده', to: '/shop/track', icon: Package, tone: 'store' },
  { title: 'درخواست سیم‌کارت', description: 'پیگیری رزرو، خرید یا انتقال با شناسه درخواست و شماره تماس', to: '/sim/transfers', icon: Smartphone, tone: 'sim' },
  { title: 'تعمیرات', description: 'مشاهده وضعیت دستگاه با کد پذیرش و شماره موبایل', to: '/repair/track', icon: Wrench, tone: 'repair' },
];

export function RequestCenterPage() {
  return <div className="af-request-center" dir="rtl">
    <header className="af-module-page-heading"><div><span>مرکز پیگیری</span><h1>درخواست خود را پیگیری کنید</h1><p>نوع درخواست را انتخاب کنید؛ برای پیگیری سریع نیازی به ورود به حساب نیست.</p></div><ClipboardList size={26}/></header>
    <div className="af-request-center-list">{trackingPaths.map(({ title, description, to, icon: Icon, tone }) => <Link key={to} to={to} className={`af-request-center-card af-request-center-card--${tone}`}><span><Icon size={22}/></span><div><b>{title}</b><small>{description}</small></div><ArrowLeft size={18}/></Link>)}</div>
    <div className="af-request-center-account"><div><b>همه درخواست‌ها در یکجا</b><p>با ورود به حساب کاربری، سفارش‌ها، تعمیرات و درخواست‌های سیم‌کارت خود را یکجا ببینید.</p></div><Link to="/shop/account">ورود به حساب کاربری <ArrowLeft size={16}/></Link></div>
  </div>;
}
