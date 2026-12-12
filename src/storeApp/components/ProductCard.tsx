import { Link } from 'react-router-dom';
import { Check, Heart, ShoppingBag } from 'lucide-react';
import { useState } from 'react';
import { money } from '../lib/format';
import { useCart } from '../stores/cart';
import { useWishlist } from '../stores/wishlist';
import type { Product } from '../lib/types';
export function ProductCard({ product }: {
    product: Product;
}) {
    const add = useCart(s => s.add);
    const toggleFavorite = useWishlist(s => s.toggle);
    const favorite = useWishlist(s => s.items.some(p => p.id === product.id));
    const [added, setAdded] = useState(false);
    const off = product.comparePrice && product.comparePrice > product.price ? Math.round((1 - product.price / product.comparePrice) * 100) : 0;
    return <article className="product-card">
  <div className="product-image"><Link className="product-image-link" to={`/shop/products/${product.slug}`}><img src={product.image || '/images/products/power-charging.webp'} alt={product.name} loading="lazy"/>{off > 0 && <span className="discount-tag">{off.toLocaleString('fa-IR')}٪ تخفیف</span>}{product.stock <= 0 && <span className="sold-out-tag">ناموجود</span>}</Link><button className={`favorite-btn ${favorite ? 'is-favorite' : ''}`} aria-label={favorite ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها'} onClick={() => toggleFavorite(product)}><Heart size={17} fill={favorite ? 'currentColor' : 'none'}/></button></div>
  <div className="product-info"><div className="product-meta"><span>{product.categoryName || (product.productType === 'PHONE' ? 'گوشی موبایل' : 'لوازم جانبی')}</span>{product.brand && <span>{product.brand}</span>}</div><Link to={`/shop/products/${product.slug}`} className="product-title">{product.name}</Link><p className="product-caption">{product.shortDescription || 'مشاهده مشخصات و جزئیات محصول'}</p><div className="product-card-bottom"><div className="product-price">{product.comparePrice && product.comparePrice > product.price && <del>{money(product.comparePrice)}</del>}<b>{money(product.price)}</b></div><button className={`quick-add ${added ? 'added' : ''}`} disabled={product.stock <= 0} onClick={() => { add(product); setAdded(true); window.setTimeout(() => setAdded(false), 1200); }}>{added ? <Check size={17}/> : <ShoppingBag size={17}/>}<span>{added ? 'اضافه شد' : 'افزودن'}</span></button></div><div className={`stock-note ${product.stock <= product.minStock ? 'low' : ''}`}>{product.stock > 0 ? `موجودی: ${product.stock.toLocaleString('fa-IR')} عدد` : 'در حال حاضر ناموجود'}</div></div>
 </article>;
}

