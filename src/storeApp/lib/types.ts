export type StaffRole = 'ADMIN' | 'MANAGER' | 'WAREHOUSE';
export type StaffUser = {
    id: string;
    name: string;
    email: string;
    role: StaffRole;
};
export type Category = {
    id: string;
    name: string;
    slug: string;
    description?: string | null;
    image?: string | null;
};
export type Product = {
    id: string;
    name: string;
    slug: string;
    sku: string;
    categoryId?: string | null;
    categoryName?: string | null;
    brand?: string | null;
    productType: 'PHONE' | 'ACCESSORY';
    shortDescription?: string | null;
    description?: string | null;
    specifications: Record<string, string>;
    price: number;
    comparePrice?: number | null;
    purchasePrice: number;
    stock: number;
    minStock: number;
    image?: string | null;
    featured: boolean;
    active: boolean;
    createdAt?: string;
    updatedAt?: string;
};
export type CartLine = {
    productId: string;
    product: Product;
    quantity: number;
};
export type OrderStatus = 'PENDING' | 'CONFIRMED' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELED' | 'RETURNED';
export type Order = {
    id: string;
    orderNo: string;
    customerName: string;
    customerPhone: string;
    total: number;
    status: OrderStatus;
    paymentMethod: 'COD' | 'BANK_TRANSFER';
    paymentStatus: 'UNPAID' | 'PAID' | 'REFUNDED' | 'FAILED';
    trackingCode?: string | null;
    createdAt: string;
};


// ---- Platform-wide types (SIM, wholesale, unified account) -----------------

export type StaffRoleExtended = 'ADMIN' | 'MANAGER' | 'WAREHOUSE' | 'SIM_MANAGER' | 'WHOLESALE_MANAGER' | 'ACCOUNTANT' | 'SUPPORT';
export type StaffUserExtended = { id: string; name: string; email: string; role: StaffRoleExtended };

export type SimCard = {
    id: string;
    number: string;
    operator: 'MCI' | 'IRANCELL' | 'RIGHTTEL' | 'OTHER';
    category: 'NORMAL' | 'GOLDEN' | 'SPECIAL' | 'PREMIUM' | 'CHEAP';
    price: number;
    status: string;
};

export type SimConfig = {
    operators: string[];
    reservationHours: number;
    officeNotice: string;
};

export type SimReservation = {
    id: string;
    status: string;
    expiresAt: string;
    createdAt: string;
    number: string;
    operator: string;
    price: number;
    cardId: string;
};

export type SimTransferSummary = {
    referenceNo: string;
    status: string;
    requestType: 'PURCHASE' | 'TRANSFER';
    createdAt: string;
    updatedAt: string;
};

export type WholesaleProduct = {
    id: string;
    name: string;
    slug: string;
    sku: string;
    brand: string | null;
    image: string | null;
    stock: number;
    reservedStock?: number;
    available: number;
    wholesaleMinOrder: number;
    wholesalePrice: number | null;
};

export type WholesaleOrderSummary = {
    id: string;
    orderNo: string;
    status: string;
    total: number;
    paidAmount: number;
    deliveryMethod: 'PICKUP' | 'SHIPPING';
    createdAt: string;
    updatedAt: string;
};

export type AppNotification = {
    id: string;
    module: string;
    category: string;
    priority: string;
    title: string;
    body: string;
    link: string | null;
    readAt: string | null;
    createdAt: string;
};

export type LoyaltyAccount = { points: number; lifetimeEarned: number; tier: string };
export type LoyaltyTransaction = { id: string; kind: string; points: number; direction: number; balanceAfter: number; sourceType: string | null; description: string; createdAt: string };

export type RepairCase = {
    id: string;
    ticketNo: string;
    status: string;
    fault: string;
    receivedAt: string;
    updatedAt: string;
    deliveredAt: string | null;
    quoteStatus: string;
    quotedAmount: number | null;
    approvedAmount: number | null;
    brand: string;
    model: string;
};

export type AccountOverview = {
    customer: { name: string; email: string; phone: string };
    wholesaleStatus: 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';
    loyalty: LoyaltyAccount;
    unreadNotifications: number;
    counts: { orders: number; wholesaleOrders: number; simRequests: number; repairs: number };
    loyaltyRules: { earnStep: number; redeemPointValue: number; minimumRedeemPoints: number; enabled: boolean };
};

export type WholesaleApplication = {
    id: string;
    status: string;
    businessName: string;
    reviewNote: string | null;
    createdAt: string;
    updatedAt: string;
} | null;

export type Banner = {
    id: string;
    title: string;
    description: string | null;
    image: string | null;
    ctaLabel: string | null;
    ctaLink: string | null;
    sortOrder?: number;
    startsAt?: string | null;
    endsAt?: string | null;
    active?: boolean | number;
};
