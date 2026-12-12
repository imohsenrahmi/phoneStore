export function Skeleton({ className = '', width = '100%', height = 16, rounded = true }: { className?: string; width?: string | number; height?: number; rounded?: boolean }) {
  void width;
  void height;
  return <span className={['ax-ui-skeleton', rounded ? 'ax-ui-skeleton--rounded' : '', className].filter(Boolean).join(' ')} aria-hidden="true"/>;
}
