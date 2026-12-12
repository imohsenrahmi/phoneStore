import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function BottomSheet({ open, title, onClose, children, wide = false }: {
  open: boolean; title: string; onClose: () => void; children: ReactNode; wide?: boolean;
}) {
  const titleId = useId();
  const sheetRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { onClose(); return; }
      if (event.key !== 'Tab' || !sheetRef.current) return;
      const controls = [...sheetRef.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')];
      if (!controls.length) { event.preventDefault(); sheetRef.current.focus(); return; }
      const first = controls[0]; const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.requestAnimationFrame(() => {
      const first = sheetRef.current?.querySelector<HTMLElement>('input:not([disabled]),button:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]');
      (first ?? sheetRef.current)?.focus({ preventScroll: true });
    });
    document.addEventListener('keydown', onKeyDown);
    document.body.classList.add('ax-has-sheet');
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.classList.remove('ax-has-sheet');
      previous?.focus({ preventScroll: true });
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="ax-sheet-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={sheetRef} tabIndex={-1} className={`ax-bottom-sheet${wide ? ' ax-bottom-sheet--wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="ax-sheet-handle" aria-hidden="true" />
        <header className="ax-sheet-header">
          <h2 id={titleId}>{title}</h2>
          <button className="ax-icon-button" onClick={onClose} aria-label="بستن پنجره"><X size={20}/></button>
        </header>
        <div className="ax-sheet-body">{children}</div>
      </section>
    </div>
  );
}
