import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { useLocation } from 'react-router-dom';

type InstallChoice = { outcome: 'accepted' | 'dismissed'; platform: string };
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<InstallChoice>;
};

export function PWAInstallPrompt() {
  const location = useLocation();
  const isLanding = location.pathname === '/';
  const isCustomerFacing = location.pathname.startsWith('/shop') || location.pathname.startsWith('/repair');
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches ||
      ('standalone' in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    const dismissed = sessionStorage.getItem('afshar-install-dismissed') === '1';
    if (standalone || dismissed) return;

    const isIosDevice = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setIos(isIosDevice);
    if (isIosDevice) setVisible(true);

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallPromptEvent);
      setVisible(true);
    };
    const onInstalled = () => {
      setVisible(false);
      setInstallEvent(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const dismiss = () => {
    sessionStorage.setItem('afshar-install-dismissed', '1');
    setVisible(false);
  };

  const install = async () => {
    if (!installEvent) return;
    try {
      await installEvent.prompt();
      await installEvent.userChoice;
      setVisible(false);
    } catch {
      setVisible(false);
    } finally {
      setInstallEvent(null);
    }
  };

  if (!visible || !isCustomerFacing || isLanding) return null;

  return <aside className="af-pwa-prompt" aria-label="نصب اپلیکیشن فروشگاه">
    <span className="af-pwa-prompt__icon"><Download size={19} /></span>
    <div className="af-pwa-prompt__copy">
      <b>فروشگاه را مثل اپلیکیشن نصب کن</b>
      <small>{ios ? <>از دکمه <Share size={12} /> اشتراک‌گذاری، گزینه «افزودن به صفحه اصلی» را انتخاب کن.</> : 'دسترسی سریع‌تر به فروشگاه و خدمات تعمیرات'}</small>
    </div>
    {installEvent && <button type="button" className="af-pwa-prompt__install" onClick={() => void install()}>نصب</button>}
    <button type="button" className="af-pwa-prompt__close" onClick={dismiss} aria-label="بستن راهنمای نصب"><X size={16} /></button>
  </aside>;
}
