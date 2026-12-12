import type { ButtonHTMLAttributes, ReactNode } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  full?: boolean;
  loading?: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
}

export function Button({ variant = 'primary', size = 'md', full = false, loading = false, leading, trailing, className = '', children, disabled, ...props }: ButtonProps) {
  const variantClass = variant === 'danger' ? 'ax-button--danger-soft' : `ax-button--${variant}`;
  const sizeClass = size === 'sm' ? 'ax-button--small' : size === 'lg' ? 'ax-button--large' : '';
  const classes = ['ax-button', variantClass, sizeClass, full ? 'ax-button--full' : '', className].filter(Boolean).join(' ');
  return <button {...props} className={classes} disabled={disabled || loading} aria-busy={loading || undefined}>
    {leading}
    {loading ? 'در حال انجام…' : children}
    {trailing}
  </button>;
}
