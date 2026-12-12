import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { useUIStore } from '../../stores/ui-store';
import { ChevronLeft, CircleHelp, Globe2, LogOut, Moon, Settings, ShieldCheck, Sun, UserRound } from 'lucide-react';
import { PageHeader } from '../../components/PageHeader';
import { Avatar } from '../../components/ui/Avatar';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';

export function ProfilePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const theme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);
  const notify = useUIStore((s) => s.notify);
  async function signOut() { try { await logout(); navigate('/login', { replace: true }); } catch { notify('خروج از حساب با خطا روبه‌رو شد.', 'error'); } }
  const role = user?.role === 'OWNER' ? 'مدیر تعمیرات' : user?.role === 'TECHNICIAN' ? 'تعمیرکار' : 'پذیرش و صندوق';
  return <div className="ax-page-container"><PageHeader eyebrow="فضای شخصی" title="حساب کاربری" description="مشخصات حساب و ترجیحات نمایش برنامه را مدیریت کنید." />
    <section className="ax-surface-card ax-profile-card"><Avatar name={user?.name ?? 'نام کاربر'} size="lg" /><div><h2>{user?.name}</h2><p>{user?.email}</p><Chip tone="primary" className="ax-role-pill">{role}</Chip></div></section>
    <section className="ax-surface-card ax-profile-section"><span className="ax-eyebrow">نمایش برنامه</span><h2>پوسته ظاهری</h2><div className="ax-preference-options"><button className={theme === 'light' ? 'ax-is-selected' : ''} onClick={() => { setTheme('light'); document.documentElement.dataset.theme = 'light'; }}><Sun size={18} />روشن</button><button className={theme === 'dark' ? 'ax-is-selected' : ''} onClick={() => { setTheme('dark'); document.documentElement.dataset.theme = 'dark'; }}><Moon size={18} />تیره</button><button className={theme === 'system' ? 'ax-is-selected' : ''} onClick={() => { setTheme('system'); document.documentElement.dataset.theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; }}><Globe2 size={18} />سیستم</button></div>
    </section>
    <section className="ax-surface-card ax-profile-links"><Link to="/workspace/customers"><span><UserRound size={18} /></span><div><b>مشتریان</b><small>پرونده‌ها و اطلاعات تماس</small></div><ChevronLeft size={18} /></Link>{user?.role !== 'TECHNICIAN' && <Link to="/workspace/invoices"><span><ShieldCheck size={18} /></span><div><b>فاکتورها و پرداخت‌ها</b><small>سوابق مالی تعمیرها</small></div><ChevronLeft size={18} /></Link>}{user?.role === 'OWNER' && <Link to="/workspace/settings"><span><Settings size={18} /></span><div><b>تنظیمات فروشگاه</b><small>اطلاعات مجموعه و کارکنان</small></div><ChevronLeft size={18} /></Link>}<Link to="/repair/track"><span><CircleHelp size={18} /></span><div><b>پیگیری مشتری</b><small>جستجو با شناسه و شماره تماس</small></div><ChevronLeft size={18} /></Link></section>
    <Button variant="danger" full className="ax-signout-button" onClick={signOut} leading={<LogOut size={18} />}>خروج از حساب کاربری</Button>
    <small className="ax-profile-version">سامانه مدیریت تعمیرات · نسخه ۱.۰.۰</small>
  </div>;
}
