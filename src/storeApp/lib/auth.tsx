import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, setCsrf, ApiError } from './api';
import type { StaffUser } from './types';
type AuthValue = {
    user: StaffUser | null;
    loading: boolean;
    login: (email: string, password: string) => Promise<void>;
    logout: () => Promise<void>;
    refresh: () => Promise<void>;
};
const Context = createContext<AuthValue | null>(null);
export function StoreAuthProvider({ children }: {
    children: ReactNode;
}) {
    const [user, setUser] = useState<StaffUser | null>(null);
    const [loading, setLoading] = useState(true);
    const refresh = useCallback(async () => { try {
        const r = await api.get<{
            user: StaffUser;
        }>('/auth/me');
        setUser(r.user);
    }
    catch (e) {
        if (e instanceof ApiError && e.status === 401)
            setUser(null);
        else
            setUser(null);
    }
    finally {
        setLoading(false);
    } }, []);
    useEffect(() => { void refresh(); }, [refresh]);
    const login = useCallback(async (email: string, password: string) => { const r = await api.post<{
        user: StaffUser;
        csrfToken: string;
    }>('/auth/login', { email, password }); setCsrf(r.csrfToken); setUser(r.user); window.dispatchEvent(new Event('store-auth-changed')); }, []);
    const logout = useCallback(async () => { try {
        await api.post('/auth/logout');
    }
    finally {
        setCsrf('');
        setUser(null);
        window.dispatchEvent(new Event('store-auth-changed'));
    } }, []);
    const value = useMemo(() => ({ user, loading, login, logout, refresh }), [user, loading, login, logout, refresh]);
    return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useAuth() { const v = useContext(Context); if (!v)
    throw new Error('useAuth must be inside AuthProvider'); return v; }

/** Optional bridge for shared public components that also render outside StoreAuthProvider. */
export function useOptionalStoreAuth() { return useContext(Context); }

