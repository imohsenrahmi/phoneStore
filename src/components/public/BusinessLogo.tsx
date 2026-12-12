import { useQuery } from '@tanstack/react-query';
import { Store } from 'lucide-react';
import { api } from '../../storeApp/lib/api';
import { safeBrandImageUrl } from '../../storeApp/lib/branding';

/** Business logo is configured in the admin profile; the fallback is neutral, not a fixed brand asset. */
export function BusinessLogo({ className = '', iconSize = 22 }: { className?: string; iconSize?: number }) {
  const { data } = useQuery({
    queryKey: ['store-bootstrap'],
    queryFn: () => api.get<{ profile?: { logoUrl?: string } }>('/store/bootstrap'),
    staleTime: 60_000,
  });
  const image = safeBrandImageUrl(data?.profile?.logoUrl);
  return image
    ? <img className={className} src={image} alt="" />
    : <span className={`${className} af-business-logo-fallback`} aria-hidden="true"><Store size={iconSize} strokeWidth={1.7} /></span>;
}
