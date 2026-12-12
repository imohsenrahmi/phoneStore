export type Role = 'OWNER' | 'TECHNICIAN' | 'CASHIER';
export type CustomerAccount = { id: string; customerId: string; name: string; email: string; phone: string };
export type CustomerTicket = { id: string; ticketNo: string; status: TicketStatus; fault: string; receivedAt: string; updatedAt: string; deliveredAt?: string | null; deviceType: string; brand: string; model: string; reviewStatus?: 'PENDING' | 'PUBLISHED' | 'HIDDEN' | null; reviewRating?: number | null };
export type PublicReview = { id: string; rating: number; comment: string; createdAt: string; brand: string; model: string; customerName: string };
export type User = { id: string; name: string; email: string; role: Role; active: boolean };
export type TicketStatus = 'RECEIVED' | 'DIAGNOSING' | 'AWAITING_PARTS' | 'IN_REPAIR' | 'READY' | 'DELIVERED' | 'CANCELED';
export type Ticket = {
  id: string; ticketNo: string; status: TicketStatus; priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'; fault: string;
  customerName: string; customerPhone: string; deviceType: string; brand: string; model: string;
  technicianName?: string | null; updatedAt?: string; receivedAt?: string;
};
export type Part = {
  id: string; sku: string; name: string; category?: string | null; brandCompatibility?: string | null;
  costPrice?: number; sellPrice?: number; stock: number; minStock: number; supplierId?: string | null;
  supplierName?: string | null; lowStock: number;
};
export type Invoice = {
  id: string; invoiceNo: string; ticketNo: string; customerName: string; customerPhone: string;
  subtotal: number; taxAmount: number; total: number; paidAmount: number; status: 'UNPAID' | 'PARTIAL' | 'PAID'; createdAt: string;
};
export type ShopProfile = {
  shopName: string; phone: string; address: string; workingHours?: string; currency: 'IRR' | 'IRT'; locale: 'fa-IR' | 'en-US';
  direction: 'rtl' | 'ltr'; taxRate: number; warrantyMonths: number;
};
export type ApiList<T> = { items: T[]; total?: number };
