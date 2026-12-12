import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, LockKeyhole, LogIn, UserPlus, X } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { isValidIranianMobile } from '../../lib/format';
import { useUIStore } from '../../stores/ui-store';
import { BusinessLogo } from './BusinessLogo';

type AuthMode = 'login' | 'register';

export function CustomerAuthModal({ open, onClose, initialMode = 'login' }: {
  open: boolean;
  onClose: () => void;
  initialMode?: AuthMode;
}) {
  const navigate = useNavigate();
  const notify = useUIStore((state) => state.notify);
  const { loginCustomer, registerCustomer } = useAuth();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [values, setValues] = useState({ name: '', phone: '', email: '', password: '', confirmPassword: '' });

  useEffect(() => { if (open) { setMode(initialMode); setError(''); } }, [open, initialMode]);
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener('keydown', onKeyDown); };
  }, [open, busy, onClose]);

  if (!open) return null;
  const set = (key: keyof typeof values, value: string) => setValues((current) => ({ ...current, [key]: value }));
  const valid = mode === 'login'
    ? values.email.includes('@') && values.password.length > 0
    : values.name.trim().length >= 2 && isValidIranianMobile(values.phone) && values.email.includes('@') && values.password.length >= 12 && values.password === values.confirmPassword;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!valid || busy) return;
    setBusy(true); setError('');
    try {
      if (mode === 'login') {
        await loginCustomer(values.email.trim(), values.password);
        onClose();
        navigate('/shop/account');
      } else {
        const result = await registerCustomer({ name: values.name.trim(), phone: values.phone.trim(), email: values.email.trim(), password: values.password });
        if (result.pendingApproval) {
          notify('حساب فروشگاه ساخته شد؛ اتصال سوابق قبلی تعمیرات پس از تأیید پذیرش فعال می‌شود.', 'success');
          onClose();
          navigate('/shop/account');
        } else {
          notify('حساب مشتری با موفقیت ساخته شد.', 'success');
          onClose();
          navigate('/shop/account');
        }
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'عملیات انجام نشد؛ اطلاعات را بررسی کنید.';
      const details = (cause as { details?: unknown })?.details;
      const detailMessages = Array.isArray(details) ? details.map((item) => item && typeof item === 'object' && 'message' in item ? String((item as { message: unknown }).message) : '').filter(Boolean) : [];
      setError([message, ...detailMessages].join(' '));
    } finally { setBusy(false); }
  };

  return <div className="af-auth-modal" dir="rtl" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <section className="af-auth-modal__dialog" role="dialog" aria-modal="true" aria-labelledby="af-auth-title">
      <button type="button" className="af-auth-modal__close" onClick={onClose} disabled={busy} aria-label="بستن پنجره ورود"><X size={20}/></button>
      <aside className="af-auth-modal__visual">
        <BusinessLogo className="af-auth-modal__business-logo" iconSize={28} />
        <span className="af-auth-modal__eyebrow">حساب مشتریان</span>
        <h2>همه خدمات،<br/><em>در یک حساب.</em></h2>
        <p>سفارش‌ها، درخواست‌های تعمیر و پیگیری‌های شما در فضای شخصی و امن در دسترس هستند.</p>
        <div className="af-auth-modal__visual-foot"><LockKeyhole size={15}/> دسترسی امن و یکپارچه</div>
      </aside>
      <div className="af-auth-modal__panel">
        <div className="af-auth-modal__brand"><BusinessLogo className="af-auth-modal__business-logo" iconSize={28} /><span><b>خوش آمدید</b><small>ورود و عضویت در فروشگاه</small></span></div>
        <div className="af-auth-modal__switch" role="tablist" aria-label="انتخاب حالت حساب">
          <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'is-active' : ''} onClick={() => { setMode('login'); setError(''); }}><LogIn size={16}/> ورود</button>
          <button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'is-active' : ''} onClick={() => { setMode('register'); setError(''); }}><UserPlus size={16}/> ثبت‌نام</button>
        </div>
        <div className="af-auth-modal__heading"><span>{mode === 'login' ? 'حساب کاربری شما' : 'عضویت مشتریان'}</span><h1 id="af-auth-title">{mode === 'login' ? 'وارد حساب شوید' : 'حساب جدید بسازید'}</h1><p>{mode === 'login' ? 'برای مشاهده سفارش‌ها و درخواست‌ها اطلاعات ورود را وارد کنید.' : 'اطلاعات زیر برای ساخت حساب مشتری لازم است.'}</p></div>
        <form className="af-auth-modal__form" onSubmit={submit}>
          {mode === 'register' && <>
            <label>نام و نام خانوادگی<input autoComplete="name" required minLength={2} value={values.name} onChange={(event) => set('name', event.target.value)} placeholder="نام شما"/></label>
            <label>شماره موبایل<input autoComplete="tel" inputMode="tel" dir="ltr" required value={values.phone} onChange={(event) => set('phone', event.target.value)} placeholder="09xxxxxxxxx"/></label>
          </>}
          <label>ایمیل<input type="email" autoComplete="email" dir="ltr" required value={values.email} onChange={(event) => set('email', event.target.value)} placeholder="name@example.com"/></label>
          <label>{mode === 'login' ? 'گذرواژه' : 'گذرواژه (حداقل ۱۲ کاراکتر)'}<span className="af-auth-modal__password"><input type={showPassword ? 'text' : 'password'} dir="ltr" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'register' ? 12 : 1} required value={values.password} onChange={(event) => set('password', event.target.value)} placeholder="گذرواژه"/><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'مخفی کردن گذرواژه' : 'نمایش گذرواژه'}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></span></label>
          {mode === 'register' && <label>تکرار گذرواژه<input type="password" dir="ltr" autoComplete="new-password" minLength={12} required value={values.confirmPassword} onChange={(event) => set('confirmPassword', event.target.value)} placeholder="تکرار گذرواژه"/></label>}
          {error && <p className="af-auth-modal__error" role="alert">{error}</p>}
          <button className="af-auth-modal__submit" type="submit" disabled={!valid || busy}>{busy ? 'در حال انجام…' : mode === 'login' ? 'ورود به حساب' : 'ساخت حساب مشتری'} <ArrowLeft size={17}/></button>
        </form>
        <div className="af-auth-modal__privacy"><LockKeyhole size={14}/> اطلاعات حساب برای مدیریت سفارش‌ها و خدمات شما استفاده می‌شود.</div>
      </div>
    </section>
  </div>;
}
