import 'express-session';

declare module 'express-session' {
  interface SessionData {
    userId?: string;
    customerId?: string;
    csrfToken?: string;
  }
}

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        name: string;
        email: string;
        role: 'OWNER' | 'TECHNICIAN' | 'CASHIER';
        active: boolean;
      };
      customerAccount?: {
        id: string;
        customerId: string;
        name: string;
        email: string;
        phone: string;
        unified?: boolean;
      };
    }
  }
}

export {};
