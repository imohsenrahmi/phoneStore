import type { ReactNode } from 'react';

export function Chip({ children, tone = 'neutral', className = '' }: { children: ReactNode; tone?: 'neutral' | 'primary' | 'success' | 'warning' | 'danger'; className?: string }) {
  return <span className={['ax-ui-chip', `ax-ui-chip--${tone}`, className].filter(Boolean).join(' ')}>{children}</span>;
}
