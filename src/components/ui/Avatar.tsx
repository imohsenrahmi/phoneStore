import { initials } from '../../lib/format';

export function Avatar({ name, size = 'md', className = '' }: { name: string; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const sizeClass = size === 'sm' ? 'ax-avatar--small' : size === 'lg' ? 'ax-profile-avatar' : '';
  return <span className={['ax-avatar', sizeClass, className].filter(Boolean).join(' ')} aria-label={name} title={name}>{initials(name)}</span>;
}
