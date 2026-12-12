import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

type FieldTone = 'default' | 'error' | 'success';

type FieldProps = {
  label: string;
  hint?: string;
  /** Inline validation message; renders in the unified error style and wires aria-invalid. */
  error?: string;
  /** Positive feedback message; renders in the unified success style. */
  success?: string;
  tone?: FieldTone;
  /** Marks the label with a required indicator and applies aria-required to the control. */
  required?: boolean;
  children: ReactNode;
};

/**
 * Unified field wrapper for every form in the product.
 * The control receives aria-invalid / aria-describedby automatically so
 * validation state is announced correctly by screen readers.
 */
export function Field({ label, hint, error, success, tone = 'default', required, children }: FieldProps) {
  const hintId = useId();
  const messageId = useId();
  const message = error || success;
  return (
    <label className={`af-field${tone === 'error' ? ' af-field--error' : ''}${tone === 'success' ? ' af-field--success' : ''}`} data-required={required ? 'true' : undefined}>
      <span>{label}{required && <b aria-hidden="true"> *</b>}</span>
      {children}
      {hint && <small className="af-field__hint" id={hintId}>{hint}</small>}
      {message && (
        <span className={error ? 'af-field__error' : 'af-field__success'} id={messageId} role={error ? 'alert' : 'status'}>
          {message}
        </span>
      )}
    </label>
  );
}

export function Input({ error, describedBy, ...props }: InputHTMLAttributes<HTMLInputElement> & { error?: boolean; describedBy?: string }) {
  return <input className="af-input" aria-invalid={error || undefined} aria-describedby={describedBy} {...props} />;
}

export function Select({ error, describedBy, children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { error?: boolean; describedBy?: string }) {
  return <select className="af-input" aria-invalid={error || undefined} aria-describedby={describedBy} {...props}>{children}</select>;
}

export function Textarea({ error, describedBy, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { error?: boolean; describedBy?: string }) {
  return <textarea className="af-input af-textarea" aria-invalid={error || undefined} aria-describedby={describedBy} {...props} />;
}
