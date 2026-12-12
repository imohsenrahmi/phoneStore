import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Product } from '../lib/types';
type CartLine = {
    productId: string;
    product: Product;
    quantity: number;
};
type CartState = {
    items: CartLine[];
    add: (product: Product, quantity?: number) => void;
    remove: (id: string) => void;
    setQuantity: (id: string, quantity: number) => void;
    clear: () => void;
};
export const useCart = create<CartState>()(persist((set) => ({
    items: [],
    add: (product, quantity = 1) => set((state) => { const existing = state.items.find((i) => i.productId === product.id); return { items: existing ? state.items.map((i) => i.productId === product.id ? { ...i, quantity: Math.min(product.stock, 10, i.quantity + quantity) } : i) : [...state.items, { productId: product.id, product, quantity: Math.min(product.stock, 10, quantity) }] }; }),
    remove: (id) => set((state) => ({ items: state.items.filter((i) => i.productId !== id) })),
    setQuantity: (id, quantity) => set((state) => ({ items: state.items.map((i) => i.productId === id ? { ...i, quantity: Math.max(1, Math.min(i.product.stock, 10, quantity)) } : i) })),
    clear: () => set({ items: [] }),
}), { name: 'afshar-store-cart', version: 1 }));

