import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, setCsrfToken } from './api';
import type { CustomerAccount, User } from './types';
import type { StaffUser } from '../storeApp/lib/types';
import { api as storeApi, setCsrf as setStoreCsrf } from '../storeApp/lib/api';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  customer: CustomerAccount | null;
  customerLoading: boolean;
  storeStaff: StaffUser | null;
  storeStaffLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  loginCustomer: (email: string, password: string) => Promise<void>;
  registerCustomer: (input: { name: string; phone: string; email: string; password: string }) => Promise<{ pendingApproval: boolean; signedIn: boolean }>;
  logoutCustomer: () => Promise<void>;
  refreshCustomer: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [customer, setCustomer] = useState<CustomerAccount | null>(null);
  const [customerLoading, setCustomerLoading] = useState(true);
  const [storeStaff, setStoreStaff] = useState<StaffUser | null>(null);
  const [storeStaffLoading, setStoreStaffLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const response = await api.get<{ user: User }>('/auth/me');
      setUser(response.user);
    } catch { setUser(null); }
    finally { setLoading(false); }
  }, []);

  const refreshStoreStaff = useCallback(async () => {
    try {
      const response = await storeApi.get<{ user: StaffUser }>('/auth/me');
      setStoreStaff(response.user);
    } catch {
      setStoreStaff(null);
    } finally {
      setStoreStaffLoading(false);
    }
  }, []);

  const refreshCustomer = useCallback(async () => {
    try {
      const response = await api.get<{ customer: CustomerAccount }>('/customer-auth/me');
      setCustomer(response.customer);
    } catch {
      try {
        const response = await storeApi.get<{ customer: CustomerAccount }>('/customer-auth/me');
        setCustomer(response.customer);
      } catch { setCustomer(null); }
    } finally { setCustomerLoading(false); }
  }, []);

  useEffect(() => { void refresh(); void refreshCustomer(); void refreshStoreStaff(); }, [refresh, refreshCustomer, refreshStoreStaff]);

  useEffect(() => {
    const syncStoreStaff = () => { void refreshStoreStaff(); };
    window.addEventListener('store-auth-changed', syncStoreStaff);
    return () => window.removeEventListener('store-auth-changed', syncStoreStaff);
  }, [refreshStoreStaff]);

  const login = useCallback(async (email: string, password: string) => {
    const response = await api.post<{ user: User; csrfToken: string }>('/auth/login', { email, password });
    setCsrfToken(response.csrfToken);
    setCustomer(null);
    setUser(response.user);
  }, []);

  const logout = useCallback(async () => {
    try { await api.post('/auth/logout'); }
    finally { setCsrfToken(''); setUser(null); }
  }, []);

  const loginCustomer = useCallback(async (email: string, password: string) => {
    let storeCustomer: CustomerAccount | null = null;
    let storeLoginError: unknown = null;
    try {
      const storeResponse = await storeApi.post<{ customer: CustomerAccount; csrfToken: string }>('/customer-auth/login', { email, password });
      setStoreCsrf(storeResponse.csrfToken);
      storeCustomer = storeResponse.customer;
    } catch (error) { storeLoginError = error; }

    try {
      const response = await api.post<{ customer: CustomerAccount; csrfToken: string }>('/customer-auth/login', { email, password });
      setCsrfToken(response.csrfToken);
      // Upgrade a legacy repair-only account by creating its store session too.
      if (!storeCustomer) {
        try {
          const created = await storeApi.post<{ customer: CustomerAccount; csrfToken: string }>('/customer-auth/register', {
            name: response.customer.name, phone: response.customer.phone, email: response.customer.email, password,
          });
          setStoreCsrf(created.csrfToken);
        } catch (creationError) {
          if ((creationError as { status?: number })?.status === 409) {
            const existing = await storeApi.post<{ customer: CustomerAccount; csrfToken: string }>('/customer-auth/login', { email, password });
            setStoreCsrf(existing.csrfToken);
          } else {
            throw creationError;
          }
        }
      }
      setUser(null);
      setCustomer(response.customer);
      return;
    } catch (repairError) {
      if (storeCustomer) {
        // The store account is the canonical platform identity. A repair-side
        // outage or a pending legacy-link approval must not block storefront
        // access after the canonical credentials have already been verified.
        const code = (repairError as { code?: string })?.code;
        const status = (repairError as { status?: number })?.status;
        if (!['CUSTOMER_ACCOUNT_PENDING', 'CUSTOMER_LOGIN_FAILED'].includes(code ?? '') && status !== 403) {
          console.error('[auth] Store login succeeded but repair session could not be established.', repairError);
        }
        setUser(null);
        setCustomer(storeCustomer);
        setCustomerLoading(false);
        return;
      }
      throw storeLoginError ?? repairError;
    }
  }, []);

  const registerCustomer = useCallback(async (input: { name: string; phone: string; email: string; password: string }) => {
    let response: { pendingApproval: boolean; customer?: CustomerAccount; csrfToken?: string };
    try {
      response = await api.post<{ pendingApproval: boolean; customer?: CustomerAccount; csrfToken?: string }>('/customer-auth/register', input);
    } catch (registrationError) {
      // Recover a partially completed registration (for example, the canonical
      // store account was committed but the repair-side response was interrupted).
      const status = (registrationError as { status?: number })?.status;
      const code = (registrationError as { code?: string })?.code;
      if (status !== 409 && !(status && status >= 500)) throw registrationError;
      try {
        const existing = await storeApi.post<{ customer: CustomerAccount; csrfToken: string }>('/customer-auth/login', { email: input.email, password: input.password });
        setStoreCsrf(existing.csrfToken);
        setUser(null);
        setCustomer(existing.customer);
        setCustomerLoading(false);
        if (code !== 'CUSTOMER_EMAIL_EXISTS' && status !== 409) {
          console.error('[auth] Recovered storefront access after an interrupted registration.', registrationError);
        }
        return { pendingApproval: false, signedIn: true };
      } catch {
        throw registrationError;
      }
    }
    // Both modules use separate session cookies; establish both after the
    // shared canonical identity has been created.
    const storeResponse = await storeApi.post<{ customer: CustomerAccount; csrfToken: string }>('/customer-auth/login', { email: input.email, password: input.password });
    setStoreCsrf(storeResponse.csrfToken);
    if (response.csrfToken) setCsrfToken(response.csrfToken);
    setUser(null);
    setCustomer(response.customer ?? storeResponse.customer);
    setCustomerLoading(false);
    return { pendingApproval: Boolean(response.pendingApproval), signedIn: true };
  }, []);

  const logoutCustomer = useCallback(async () => {
    await Promise.allSettled([api.post('/customer-auth/logout'), storeApi.post('/customer-auth/logout')]);
    setCsrfToken('');
    setStoreCsrf('');
    setCustomer(null);
  }, []);

  const value = useMemo(() => ({ user, loading, customer, customerLoading, storeStaff, storeStaffLoading, login, logout, refresh, loginCustomer, registerCustomer, logoutCustomer, refreshCustomer }),
    [user, loading, customer, customerLoading, storeStaff, storeStaffLoading, login, logout, refresh, loginCustomer, registerCustomer, logoutCustomer, refreshCustomer]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
