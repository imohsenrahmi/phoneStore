import { create } from 'zustand';

type Theme = 'light' | 'dark' | 'system';
type Toast = { id: number; message: string; kind: 'success' | 'error' | 'info' };
type Direction = 'rtl' | 'ltr';

type UIState = {
  theme: Theme;
  direction: Direction;
  toast: Toast | null;
  setTheme: (theme: Theme) => void;
  setDirection: (direction: Direction) => void;
  notify: (message: string, kind?: Toast['kind']) => void;
  dismissToast: () => void;
};

function savedTheme(): Theme {
  const stored = localStorage.getItem('afshar-ui-theme');
  return stored === 'dark' || stored === 'light' || stored === 'system' ? stored : 'light';
}
function savedDirection(): Direction {
  return localStorage.getItem('afshar-direction') === 'ltr' ? 'ltr' : 'rtl';
}

export const useUIStore = create<UIState>((set) => ({
  theme: savedTheme(),
  direction: savedDirection(),
  toast: null,
  setTheme: (theme) => { localStorage.setItem('afshar-ui-theme', theme); set({ theme }); },
  setDirection: (direction) => {
    localStorage.setItem('afshar-direction', direction);
    document.documentElement.dir = direction;
    set({ direction });
  },
  notify: (message, kind = 'success') => {
    set({ toast: { id: Date.now(), message, kind } });
    window.setTimeout(() => set((state) => state.toast?.message === message ? { toast: null } : state), 3200);
  },
  dismissToast: () => set({ toast: null }),
}));
