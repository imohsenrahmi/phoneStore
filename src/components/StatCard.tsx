import type { ReactNode } from 'react';

export function StatCard({ label, value, caption, icon, tone = 'default', loading = false }: {
  label: string; value: string; caption?: string; icon: ReactNode;
  tone?: 'default' | 'warning' | 'success' | 'accent'; loading?: boolean;
}) {
  return <article className={`ax-stat-card ax-stat-card--${tone}`}>
    <div className="ax-stat-card__top"><span>{label}</span><span className="ax-stat-card__icon">{icon}</span></div>
    {loading ? <span className="ax-stat-card__skeleton" aria-label="در حال بارگذاری"/> : <strong>{value}</strong>}
    {caption && <small>{caption}</small>}
  </article>;
}
