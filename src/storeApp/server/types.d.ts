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
            adminUser?: {
                id: string;
                name: string;
                email: string;
                role: 'ADMIN' | 'MANAGER' | 'WAREHOUSE' | 'SIM_MANAGER' | 'WHOLESALE_MANAGER' | 'ACCOUNTANT' | 'SUPPORT';
            };
            customer?: {
                id: string;
                customerId: string;
                name: string;
                email: string;
                phone: string;
                wholesaleStatus: 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';
            };
        }
    }
}
