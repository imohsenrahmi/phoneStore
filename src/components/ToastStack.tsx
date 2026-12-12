import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useUIStore } from '../stores/ui-store';

export function ToastStack() {
  const toast = useUIStore((state) => state.toast);
  const dismiss = useUIStore((state) => state.dismissToast);
  if (!toast) return null;
  const Icon = toast.kind === 'success' ? CheckCircle2 : toast.kind === 'error' ? XCircle : Info;
  return <div className={`ax-toast-stack ax-toast-stack--${toast.kind}`} role="status" aria-live="polite">
    <Icon size={19}/><span>{toast.message}</span><button onClick={dismiss} aria-label="بستن"><X size={16}/></button>
  </div>;
}
