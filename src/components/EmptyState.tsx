import type { ReactNode } from 'react';

export function EmptyState({ icon, title, description, action }: {
  icon: ReactNode; title: string; description: string; action?: ReactNode;
}) {
  return <div className="ax-empty-state"><span className="ax-empty-state__icon">{icon}</span><h3>{title}</h3><p>{description}</p>{action}</div>;
}
