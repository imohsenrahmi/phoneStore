import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, LockKeyhole, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { useUIStore } from '../../stores/ui-store';
import { useQuery } from '@tanstack/react-query';
import { api as storeApi } from '../../storeApp/lib/api';
import { Field, Input } from '../../components/Field';
import { BusinessLogo } from '../../components/public/BusinessLogo';

export function LoginPage() {
  const { user, login, loading } = useAuth();
  const navigate = useNavigate();
  const notify = useUIStore((state) => state.notify);
  const { data: storeInfo } = useQuery({ queryKey: ['store-bootstrap'], queryFn: () => storeApi.get<{ profile?: { name?: string } }>('/store/bootstrap'), staleTime: 60_000 });
  const storeName = storeInfo?.profile?.name?.trim() || 'فضای کاری فروشگاه';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  if (!loading && user) return <Navigate to="/workspace" replace/>;

  async function submit(event: FormEvent) {
    event.preventDefault(); setSubmitting(true);
    try { await login(email, password); navigate('/workspace', { replace: true }); }
    catch (error) { notify(error instanceof Error ? error.message : 'ورود انجام نشد.', 'error'); }
    finally { setSubmitting(false); }
  }

  return <main className="ax-login-page" dir="rtl">
    <div className="ax-login-layout-art" aria-hidden="true"><div/><div/><div/></div>
    <div className="ax-login-brand"><span className="ax-login-brand__mark"><BusinessLogo className="ax-login-brand__logo" iconSize={24}/></span><div><b>{storeName}</b><small>ورود امن به فضای کاری</small></div></div>
    <section className="ax-login-card">
      <div className="ax-login-card__icon"><LockKeyhole size={23}/></div>
      <span className="ax-eyebrow">ورود همکاران</span>
      <h1>به فضای کاری خوش آمدی</h1>
      <p>برای دسترسی امن به فضای کاری و امکانات متناسب با سطح دسترسی خود وارد شوید.</p>
      <form onSubmit={submit} className="ax-form-stack">
        <Field label="ایمیل حساب کاربری">
          <Input autoComplete="username" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" dir="ltr"/>
        </Field>
        <Field label="گذرواژه">
          <div className="ax-password-field">
            <Input autoComplete="current-password" type={showPassword ? 'text' : 'password'} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="گذرواژه حساب" dir="ltr"/>
            <button type="button" className="ax-icon-button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'پنهان کردن گذرواژه' : 'نمایش گذرواژه'}>{showPassword ? <EyeOff size={18}/> : <Eye size={18}/>}</button>
          </div>
        </Field>
        <button className="ax-button ax-button--primary ax-button--large" type="submit" disabled={submitting}>{submitting ? 'در حال بررسی اطلاعات…' : 'ورود به پنل'}<ArrowLeft size={18}/></button>
      </form>
      <div className="ax-login-security"><ShieldCheck size={16}/><span>اتصال امن · سطح دسترسی متناسب با نقش کاربری</span></div>
    </section>
    <div className="ax-login-public-link"><Link to="/repair/booking">ثبت درخواست تعمیر</Link><span>·</span><Link to="/repair/track">پیگیری درخواست مشتری</Link></div>
    <small className="ax-login-version">فضای کاری</small>
  </main>;
}
