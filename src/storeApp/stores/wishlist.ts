import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Product } from '../lib/types';
type WishlistState = {
    items: Product[];
    toggle: (product: Product) => void;
    remove: (id: string) => void;
    clear: () => void;
};
export const useWishlist = create<WishlistState>()(persist((set) => ({
    items: [],
    toggle: (product) => set((s) => ({ items: s.items.some(p => p.id === product.id) ? s.items.filter(p => p.id !== product.id) : [...s.items, product] })),
    remove: (id) => set((s) => ({ items: s.items.filter(p => p.id !== id) })),
    clear: () => set({ items: [] }),
}), { name: 'afshar-store-wishlist', version: 1 }));

