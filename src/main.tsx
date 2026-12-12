import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './lib/auth';
import { queryClient } from './lib/query-client';
import { App } from './App';
import './app.css';
import './precision.css';
import './storeApp/app.css';
import './public-redesign.css';
import './brand-refresh.css';
import './final-responsive-polish.css';
import './forms-system.css';
import './theme/luxury-base.css';
import './theme/luxury-public.css';
import './theme/luxury-home.css';
import './theme/module-palettes.css';
import './theme/af-dashboard.css';
import './theme/af-final-polish.css';
import './theme/af-platform-integration.css';
import './theme/af-style-quality-pass.css';
import './theme/footer-complete-rebuild.css';
import './theme/final-public-experience.css';

const root = document.documentElement;
const theme = localStorage.getItem('afshar-ui-theme') ?? 'light';
root.dataset.currency = localStorage.getItem('afshar-currency') === 'IRT' ? 'IRT' : 'IRR';
root.dir = localStorage.getItem('afshar-direction') === 'ltr' ? 'ltr' : 'rtl';
if (theme === 'light' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: light)').matches)) {
  root.dataset.theme = 'light';
} else {
  root.dataset.theme = 'dark';
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/service-worker.js', { scope: '/', updateViaCache: 'none' })
      .then(async () => {
        try {
          if ('storage' in navigator && 'persist' in navigator.storage) {
            await navigator.storage.persist();
          }
        } catch {
          // Persistent storage is an optional browser capability; the app remains functional without it.
        }
      })
      .catch(() => {
        // Online use remains available even when service-worker registration is blocked.
      });
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider><App /></AuthProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);
