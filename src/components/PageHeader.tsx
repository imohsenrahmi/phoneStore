import type { ReactNode } from 'react';

export function PageHeader({ eyebrow, title, description, action }: {
  eyebrow?: string; title: ReactNode; description?: string; action?: ReactNode;
}) {
  return <header className="ax-page-heading flex w-full items-end justify-between gap-4">
    <div className="ax-page-heading__copy">
      {eyebrow && <span className="ax-eyebrow">{eyebrow}</span>}
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </div>
    {action && <div className="ax-page-heading__action">{action}</div>}
  </header>;
}
