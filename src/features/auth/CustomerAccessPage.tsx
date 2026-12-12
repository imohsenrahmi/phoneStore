import { Navigate } from 'react-router-dom';

type Mode = 'login' | 'register';

/** Legacy deep links now open the site-wide customer access dialog. */
export function CustomerAccessPage({ initialMode = 'login' }: { initialMode?: Mode }) {
  return <Navigate to={`/shop?auth=${initialMode}`} replace />;
}
