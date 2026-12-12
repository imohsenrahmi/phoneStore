import { useEffect, useMemo, useState, type FormEvent, type ReactNode, type ElementType } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Activity, Check, ChevronLeft, CircleCheck, Clock3, Filter, Heart, Minus, PackageCheck, Plus, Search, ShieldCheck, ShoppingBag, ShoppingCart, Truck, X, Percent, Users, Boxes, UserRound, LogIn, UserPlus, LogOut, Upload, Store } from 'lucide-react';
import { api, setCsrf } from '../lib/api';
import { AreaChart, DonutChart, MiniBars, DualBars, BarList, DeltaChip } from '../../components/charts';
import { money, shortDate, statusText } from '../lib/format';
import { useCart } from '../stores/cart';
import { useWishlist } from '../stores/wishlist';
import { useAuth } from '../lib/auth';
import { ProductCard } from '../components/ProductCard';
import { PageHero } from '../components/StoreChrome';
import { BusinessLogo } from '../../components/public/BusinessLogo';
import type { Category, Product, Order } from '../lib/types';
function LoadingBlock() { return <div className="loading-block"><span /><span /><span /></div>; }
function ErrorLine({ message }: {
    message: string;
}) { return <div className="error-line">{message}</div>; }
export function HomePage() {
    const navigate = useNavigate();
    const [query, setQuery] = useState('');
    const { data, isLoading: bootstrapLoading } = useQuery({
        queryKey: ['store-bootstrap'],
        queryFn: () => api.get<{ profile: { name: string; phone: string; address: string; description: string }; categories: Category[]; featured: Product[] }>('/store/bootstrap'),
    });
    // Use the same live public catalogue endpoint as the product listing. This
    // avoids relying on a curated/featured subset after an admin creates stock.
    const { data: catalogue, isLoading: productsLoading, error: productsError } = useQuery({
        queryKey: ['store-public-products'],
        queryFn: () => api.get<{ items: Product[]; total: number }>('/store/products'),
        staleTime: 0,
        refetchOnMount: 'always',
    });
    const submitSearch = (event: FormEvent) => {
        event.preventDefault();
        navigate(`/shop/products${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`);
    };
    const featured = catalogue?.items ?? data?.featured ?? [];
    const storeName = data?.profile?.name?.trim() || '';
    const dealProducts = featured.filter((product) => product.stock > 0 && product.comparePrice != null && product.comparePrice > product.price);
    const bestDeal = dealProducts.reduce((best, product) => Math.max(best, Math.round((1 - product.price / (product.comparePrice || product.price)) * 100)), 0);
    const shownDealIds = new Set(dealProducts.slice(0, 4).map((product) => product.id));
    // Products beyond the four deal cards remain visible in the main catalogue
    // section instead of disappearing simply because they also have a discount.
    const regularFeatured = featured.filter((product) => !shownDealIds.has(product.id)).slice(0, 8);
    return <div className="af-module-page af-module-page--store" dir="rtl">
        <header className="af-module-page-heading"><div><span>{storeName}</span><h1>محصول موردنظرتان را پیدا کنید</h1></div><Link to="/shop/account"><UserRound size={17}/> حساب کاربری</Link></header>
        <form className="af-module-search" role="search" onSubmit={submitSearch}><Search size={19}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="جست‌وجوی نام، برند یا مدل محصول…" aria-label="جست‌وجوی محصولات"/><button type="submit">جست‌وجو</button></form>
        <section className="af-shop-promo-strip" aria-label="پیشنهادهای فروشگاه">
            <div className="af-shop-promo-strip__copy"><span><Percent size={14}/> پیشنهادهای منتخب فروشگاه</span><b>{dealProducts.length ? `تا ${bestDeal.toLocaleString('fa-IR')}٪ تخفیف روی کالاهای منتخب` : 'انتخاب هوشمندانه، خرید مطمئن'}</b><small>{dealProducts.length ? 'قیمت قبلی و قیمت روز هر محصول در کارت آن مشخص شده است.' : 'محصولات فعال فروشگاه را با مشخصات و قیمت شفاف بررسی کنید.'}</small></div>
            <Link to={dealProducts.length ? '/shop/products?sort=discount' : '/shop/products'}><span>{dealProducts.length ? 'مشاهده پیشنهادها' : 'دیدن محصولات'}</span><ArrowLeft size={16}/></Link>
            <div className="af-shop-promo-strip__ornament" aria-hidden="true"><ShoppingBag size={54}/><i/><i/></div>
        </section>
        {dealProducts.length > 0 && <section className="af-module-operational-section af-store-deals"><div className="af-module-section-title"><div><span>فرصت خرید</span><h2>پیشنهادهای ویژه و تخفیف‌دار</h2></div><Link to="/shop/products?sort=discount">همه پیشنهادها <ArrowLeft size={15}/></Link></div><div className="product-grid">{dealProducts.slice(0, 4).map((product) => <ProductCard key={`deal-${product.id}`} product={product}/>)}</div></section>}
        <section className="af-module-operational-section"><div className="af-module-section-title"><div><span>دسته‌بندی‌ها</span><h2>انتخاب گروه کالا</h2></div><Link to="/shop/products">همه محصولات <ArrowLeft size={15}/></Link></div>
            {bootstrapLoading ? <LoadingBlock /> : (data?.categories?.length ? <div className="af-store-category-grid">{data.categories.map((category) => <Link key={category.id} to={`/shop/products?category=${category.slug}`}><img src={category.image || '/images/products/power-charging.webp'} alt="" loading="lazy"/><span><b>{category.name}</b><small>مشاهده کالاها</small></span><ArrowLeft size={15}/></Link>)}</div> : <div className="empty-state"><Boxes size={25}/><b>هنوز دسته‌بندی‌ای ثبت نشده است.</b><Link to="/shop/products">مشاهده محصولات</Link></div>)}
        </section>
        <section className="af-module-operational-section"><div className="af-module-section-title"><div><span>کاتالوگ زنده</span><h2>محصولات موجود در فروشگاه</h2></div><Link to="/shop/products">مشاهده همه <ArrowLeft size={15}/></Link></div>
            {productsLoading ? <LoadingBlock /> : productsError ? <ErrorLine message="دریافت محصولات از سرور انجام نشد؛ دوباره تلاش کنید."/> : regularFeatured.length ? <div className="product-grid">{regularFeatured.map((product) => <ProductCard key={product.id} product={product}/>)}</div> : <div className="empty-state"><ShoppingBag size={27}/><b>هنوز محصول فعالی در کاتالوگ ثبت نشده است.</b><span>پس از ثبت و فعال‌سازی محصول در پنل مدیریت، در این بخش نمایش داده می‌شود.</span><Link to="/shop/products">مشاهده فهرست محصولات</Link></div>}
        </section>
        <div className="af-module-inline-links"><Link to="/shop/track"><PackageCheck size={16}/> پیگیری سفارش</Link><Link to="/shop/cart"><ShoppingCart size={16}/> سبد خرید</Link><Link to="/shop/wholesale"><Users size={16}/> عمده‌فروشی</Link></div>
    </div>;
}
export function ProductsPage() {
    const [params, setParams] = useSearchParams();
    const [q, setQ] = useState(params.get('q') || '');
    const category = params.get('category') || '';
    const type = params.get('type') || '';
    const sort = params.get('sort') || 'newest';
    const { data, isLoading, error } = useQuery({ queryKey: ['products', q, category, type, sort], queryFn: () => api.get<{
            items: Product[];
            total: number;
        }>(`/store/products?q=${encodeURIComponent(q)}&category=${encodeURIComponent(category)}&type=${type}&sort=${sort}`) });
    const { data: cats } = useQuery({ queryKey: ['store-categories'], queryFn: () => api.get<{
            items: Category[];
        }>('/store/categories') });
    const setParam = (key: string, value: string) => {
        const next = new URLSearchParams(params);
        if (value)
            next.set(key, value);
        else
            next.delete(key);
        setParams(next);
    };
    return <><PageHero eyebrow="فروشگاه" title="محصولات موردنیازت را پیدا کن" description="گوشی موبایل و لوازم جانبی را بر اساس دسته‌بندی، قیمت و موجودی بررسی کن."/><section className="container listing-layout"><aside className="filter-panel"><div className="filter-title"><Filter size={17}/><b>فیلتر محصولات</b></div><label>جست‌وجو<input value={q} onChange={e => setQ(e.target.value)} placeholder="نام یا برند محصول..."/></label><label>نوع کالا<select value={type} onChange={e => setParam('type', e.target.value)}><option value="">همه کالاها</option><option value="PHONE">گوشی موبایل</option><option value="ACCESSORY">لوازم جانبی</option></select></label><div className="filter-categories"><b>دسته‌بندی</b><label className="filter-mobile-category-select"><span>انتخاب دسته‌بندی</span><select value={category} onChange={(event) => setParam('category', event.target.value)}><option value="">همه دسته‌ها</option>{(cats?.items ?? []).map(c => <option key={c.id} value={c.slug}>{c.name}</option>)}</select></label><button className={!category ? 'selected' : ''} onClick={() => setParam('category', '')}>همه دسته‌ها</button>{(cats?.items ?? []).map(c => <button key={c.id} className={category === c.slug ? 'selected' : ''} onClick={() => setParam('category', c.slug)}>{c.name}</button>)}</div><button className="filter-reset" onClick={() => { setQ(''); setParams({}); }}>پاک‌کردن فیلترها</button></aside><div className="listing-main"><div className="listing-toolbar"><div><b>{(data?.total ?? 0).toLocaleString('fa-IR')} محصول</b><span>برای انتخاب و مقایسه</span></div><select value={sort} onChange={e => setParam('sort', e.target.value)}><option value="newest">جدیدترین</option><option value="popular">پیشنهادی</option><option value="discount">تخفیف‌دارها</option><option value="price-asc">ارزان‌ترین</option><option value="price-desc">گران‌ترین</option></select></div>{isLoading ? <LoadingBlock /> : error ? <ErrorLine message="دریافت محصولات با مشکل روبه‌رو شد."/> : (data?.items.length ? <div className="product-grid">{data.items.map(p => <ProductCard key={p.id} product={p}/>)}</div> : <div className="empty-state"><Search size={28}/><b>محصولی پیدا نشد</b><span>عبارت جست‌وجو یا فیلترها را تغییر بده.</span></div>)}</div></section></>;
}
export function ProductDetailPage() {
    const { slug = '' } = useParams();
    const { data, isLoading, error } = useQuery({ queryKey: ['product', slug], queryFn: () => api.get<{
            product: Product;
        }>(`/store/products/${slug}`) });
    const p = data?.product;
    const add = useCart(s => s.add);
    const [qty, setQty] = useState(1);
    if (isLoading)
        return <div className="container page-spacer"><LoadingBlock /></div>;
    if (error || !p)
        return <div className="container page-spacer"><ErrorLine message="این محصول پیدا نشد یا دیگر در دسترس نیست."/><Link to="/shop/products" className="text-link">بازگشت به فروشگاه</Link></div>;
    return <section className="container product-detail page-spacer"><div className="detail-breadcrumb"><Link to="/shop">خانه</Link><ChevronLeft size={13}/><Link to="/shop/products">فروشگاه</Link><ChevronLeft size={13}/><span>{p.name}</span></div><div className="detail-grid"><div className="detail-visual"><img src={p.image || '/images/placeholder-product.svg'} alt={p.name}/>{p.featured && <span className="detail-ribbon">پیشنهاد فروشگاه</span>}</div><div className="detail-copy"><span className="eyebrow">{p.categoryName || 'محصول'}</span><h1>{p.name}</h1><p className="detail-description">{p.description || p.shortDescription}</p><div className="detail-sku">شناسه کالا: <b>{p.sku}</b> {p.brand && <> · برند: <b>{p.brand}</b></>}</div><div className="detail-price">{p.comparePrice && p.comparePrice > p.price && <del>{money(p.comparePrice)}</del>}<b>{money(p.price)}</b></div><div className={`detail-availability ${p.stock > 0 ? 'in-stock' : 'out-stock'}`}>{p.stock > 0 ? <><Check size={16}/> موجود در انبار · {p.stock.toLocaleString('fa-IR')} عدد</> : 'ناموجود'}</div><div className="detail-buy-row"><div className="quantity-stepper"><button disabled={qty <= 1} onClick={() => setQty(v => v - 1)}><Minus size={16}/></button><b>{qty.toLocaleString('fa-IR')}</b><button disabled={qty >= p.stock || qty >= 10} onClick={() => setQty(v => v + 1)}><Plus size={16}/></button></div><button className="btn-primary" disabled={p.stock <= 0} onClick={() => add(p, qty)}><ShoppingCart size={18}/> افزودن به سبد خرید</button></div><div className="detail-points"><span><ShieldCheck /> اطلاعات و قیمت شفاف</span><span><Truck /> ارسال قابل پیگیری</span><span><PackageCheck /> بسته‌بندی ایمن</span></div></div></div><div className="spec-panel"><h2>مشخصات محصول</h2>{Object.keys(p.specifications || {}).length ? <div className="spec-grid">{Object.entries(p.specifications).map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}</div> : <p>مشخصات تکمیلی این کالا هنوز ثبت نشده است.</p>}</div></section>;
}
export function CartPage() {
    const { items, remove, setQuantity } = useCart();
    const subtotal = items.reduce((a, i) => a + i.product.price * i.quantity, 0);
    return <><PageHero eyebrow="سبد خرید" title="انتخاب‌هایت را مرور کن" description="تعداد محصولات را بررسی کن و برای تکمیل سفارش ادامه بده."/><section className="container cart-layout">{items.length === 0 ? <div className="empty-state cart-empty"><ShoppingBag size={34}/><b>سبد خریدت هنوز خالی است</b><span>از فروشگاه محصول دلخواهت را انتخاب کن.</span><Link className="btn-primary" to="/shop/products">رفتن به فروشگاه <ArrowLeft size={16}/></Link></div> : <><div className="cart-lines">{items.map(({ product, quantity }) => <article className="cart-line" key={product.id}><img src={product.image || '/images/products/power-charging.webp'} alt=""/><div className="cart-line-info"><Link to={`/shop/products/${product.slug}`}><b>{product.name}</b></Link><span>شناسه: {product.sku}</span><strong>{money(product.price)}</strong></div><div className="quantity-stepper"><button onClick={() => setQuantity(product.id, quantity - 1)} disabled={quantity <= 1}><Minus size={15}/></button><b>{quantity.toLocaleString('fa-IR')}</b><button onClick={() => setQuantity(product.id, quantity + 1)} disabled={quantity >= product.stock}><Plus size={15}/></button></div><button className="remove-line" onClick={() => remove(product.id)} aria-label="حذف کالا"><X size={18}/></button></article>)}</div><aside className="cart-summary"><h3>خلاصه سفارش</h3><div><span>تعداد کالا</span><b>{items.reduce((a, i) => a + i.quantity, 0).toLocaleString('fa-IR')} عدد</b></div><div><span>جمع کالاها</span><b>{money(subtotal)}</b></div><div><span>هزینه ارسال</span><small>در مرحله بعد محاسبه می‌شود</small></div><hr /><div className="summary-total"><span>جمع جزء</span><b>{money(subtotal)}</b></div><Link className="btn-primary full-btn" to="/shop/checkout">ادامه و ثبت سفارش <ArrowLeft size={17}/></Link><Link className="continue-shopping" to="/shop/products">بازگشت به فروشگاه</Link></aside></>}</section></>;
}
export function CheckoutPage() {
    const { items, clear } = useCart();
    const { data: storeMeta } = useQuery({ queryKey: ['store-bootstrap'], queryFn: () => api.get<{
            shipping: {
                fee: number;
                freeThreshold: number;
            };
        }>('/store/bootstrap') });
    const nav = useNavigate();
    const subtotal = items.reduce((a, i) => a + i.product.price * i.quantity, 0);
    const [coupon, setCoupon] = useState('');
    const [couponResult, setCouponResult] = useState<{
        code: string;
        discount: number;
    } | null>(null);
    const shippingFee = subtotal >= (storeMeta?.shipping?.freeThreshold ?? 10000000) ? 0 : (storeMeta?.shipping?.fee ?? 120000);
    const finalEstimate = Math.max(0, subtotal - (couponResult?.discount ?? 0)) + shippingFee;
    const [couponError, setCouponError] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [form, setForm] = useState({ name: '', phone: '', email: '', province: '', city: '', detail: '', postalCode: '', paymentMethod: 'COD', customerNote: '' });
    const validateCoupon = async () => {
        setCouponError('');
        setCouponResult(null);
        try {
            const r = await api.post<{
                valid: boolean;
                code: string;
                discount: number;
            }>('/store/coupons/validate', { code: coupon, subtotal });
            setCouponResult(r);
        }
        catch (e) {
            setCouponError(e instanceof Error ? e.message : 'کد تخفیف معتبر نیست.');
        }
    };
    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
            const r = await api.post<{
                order: {
                    orderNo: string;
                    total: number;
                    paymentMethod: string;
                    subtotal: number;
                    discount: number;
                    shippingFee: number;
                };
                shippingEta: string;
                paymentInstructions: {
                    bankAccount: string;
                    bankOwner: string;
                } | null;
            }>('/store/orders', { customer: { name: form.name, phone: form.phone, email: form.email }, address: { province: form.province, city: form.city, detail: form.detail, postalCode: form.postalCode }, items: items.map(i => ({ productId: i.productId, quantity: i.quantity })), couponCode: couponResult?.code, paymentMethod: form.paymentMethod, customerNote: form.customerNote });
            clear();
            nav(`/order-confirmed/${r.order.orderNo}`, { state: { order: r.order, shippingEta: r.shippingEta, paymentInstructions: r.paymentInstructions } });
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'ثبت سفارش انجام نشد.');
        }
        finally {
            setBusy(false);
        }
    };
    if (!items.length)
        return <div className="container page-spacer"><div className="empty-state"><ShoppingBag /><b>سبد خرید خالی است</b><Link to="/shop/products" className="btn-primary">رفتن به فروشگاه</Link></div></div>;
    return <><PageHero eyebrow="تکمیل خرید" title="اطلاعات تحویل را وارد کن" description="اطلاعات تماس و نشانی دقیق را وارد کن تا سفارش بدون ابهام به دستت برسد."/><section className="container checkout-layout"><form className="checkout-form" onSubmit={submit}><div className="form-section"><div className="form-section-title"><span>۰۱</span><div><h2>اطلاعات خریدار</h2><p>برای هماهنگی و اطلاع‌رسانی سفارش</p></div></div><div className="form-grid"><label>نام و نام خانوادگی *<input required minLength={2} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="نام کامل"/></label><label>شماره تماس *<input required minLength={10} value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="۰۹۱۲۱۲۳۴۵۶۷"/></label><label className="span-two">ایمیل (اختیاری)<input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="name@example.com"/></label></div></div><div className="form-section"><div className="form-section-title"><span>۰۲</span><div><h2>نشانی تحویل</h2><p>نشانی و کد پستی را دقیق وارد کن</p></div></div><div className="form-grid"><label>استان *<input required value={form.province} onChange={e => setForm({ ...form, province: e.target.value })}/></label><label>شهر *<input required value={form.city} onChange={e => setForm({ ...form, city: e.target.value })}/></label><label className="span-two">نشانی کامل *<textarea required minLength={10} rows={3} value={form.detail} onChange={e => setForm({ ...form, detail: e.target.value })} placeholder="خیابان، کوچه، پلاک، واحد..."/></label><label>کد پستی *<input required minLength={5} value={form.postalCode} onChange={e => setForm({ ...form, postalCode: e.target.value })}/></label></div></div><div className="form-section"><div className="form-section-title"><span>۰۳</span><div><h2>روش پرداخت</h2><p>درگاه پرداخت آنلاین پس از اتصال پذیرنده فعال می‌شود.</p></div></div><div className="payment-options"><label className={form.paymentMethod === 'COD' ? 'chosen' : ''}><input type="radio" name="pay" value="COD" checked={form.paymentMethod === 'COD'} onChange={() => setForm({ ...form, paymentMethod: 'COD' })}/><div><b>پرداخت هنگام تحویل</b><small>پرداخت به مأمور تحویل، در صورت پشتیبانی روش ارسال</small></div></label><label className={form.paymentMethod === 'BANK_TRANSFER' ? 'chosen' : ''}><input type="radio" name="pay" value="BANK_TRANSFER" checked={form.paymentMethod === 'BANK_TRANSFER'} onChange={() => setForm({ ...form, paymentMethod: 'BANK_TRANSFER' })}/><div><b>انتقال بانکی</b><small>اطلاعات حساب پس از ثبت سفارش نمایش داده می‌شود.</small></div></label></div><label className="note-field">توضیحات سفارش (اختیاری)<textarea rows={2} value={form.customerNote} onChange={e => setForm({ ...form, customerNote: e.target.value })}/></label></div>{error && <ErrorLine message={error}/>}<button className="btn-primary full-btn" type="submit" disabled={busy}>{busy ? 'در حال ثبت سفارش...' : 'ثبت نهایی سفارش'} <ArrowLeft size={17}/></button><small className="checkout-privacy">با ثبت سفارش، اطلاعات شما فقط برای پردازش و تحویل همین سفارش استفاده می‌شود.</small></form><aside className="order-summary"><h3>مرور سفارش</h3>{items.map(i => <div className="summary-item" key={i.productId}><img src={i.product.image || '/images/products/power-charging.webp'} alt=""/><span>{i.product.name}<small>{i.quantity.toLocaleString('fa-IR')} عدد</small></span><b>{money(i.product.price * i.quantity)}</b></div>)}<div className="coupon-box"><label>کد تخفیف<input value={coupon} onChange={e => setCoupon(e.target.value)} placeholder="کد تخفیف"/></label><button type="button" onClick={validateCoupon}>اعمال کد</button>{couponResult && <small className="success-text">تخفیف {money(couponResult.discount)} اعمال شد.</small>}{couponError && <small className="error-text">{couponError}</small>}</div><div className="summary-row"><span>جمع کالاها</span><b>{money(subtotal)}</b></div>{couponResult && <div className="summary-row"><span>تخفیف</span><b className="success-text">− {money(couponResult.discount)}</b></div>}<div className="summary-row"><span>ارسال</span><b>{shippingFee === 0 ? 'رایگان' : money(shippingFee)}</b></div><hr /><div className="summary-total"><span>مبلغ نهایی با ارسال</span><b>{money(finalEstimate)}</b></div><div className="summary-secure"><ShieldCheck size={17}/> موجودی و مبلغ نهایی هنگام ثبت در سرور دوباره کنترل می‌شوند.</div></aside></section></>;
}
export function FavoritesPage() { const { items, remove, clear } = useWishlist(); return <><PageHero eyebrow="علاقه‌مندی‌ها" title="انتخاب‌هایی که نگه داشته‌ای" description="محصولات ذخیره‌شده را دوباره بررسی کن و در صورت تمایل به سبد خرید اضافه کن."/><section className="container page-spacer">{items.length ? <><div className="favorites-toolbar"><b>{items.length.toLocaleString('fa-IR')} محصول ذخیره‌شده</b><button className="filter-reset" onClick={clear}>پاک‌کردن فهرست</button></div><div className="product-grid">{items.map(p => <div className="favorite-wrap" key={p.id}><ProductCard product={p}/><button className="favorite-remove" onClick={() => remove(p.id)}>حذف از علاقه‌مندی‌ها</button></div>)}</div></> : <div className="empty-state"><Heart size={30}/><b>هنوز محصولی ذخیره نکرده‌ای</b><span>با انتخاب قلب روی کارت محصول، آن را اینجا نگه دار.</span><Link className="btn-primary" to="/shop/products">مشاهده محصولات</Link></div>}</section></>; }
export function CustomerLoginPage() {
    const nav = useNavigate();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
            const r = await api.post<{
                csrfToken: string;
            }>('/customer-auth/login', { email, password });
            setCsrf(r.csrfToken);
            nav('/account');
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'ورود انجام نشد.');
        }
        finally {
            setBusy(false);
        }
    };
    return <section className="container page-spacer"><div className="account-auth-card"><Link className="account-auth-brand" to="/"><BusinessLogo className="account-auth-logo" iconSize={22}/><span><b>مدیریت فروشگاه</b><small>حساب مشتری</small></span></Link><span className="auth-icon"><LogIn /></span><span className="eyebrow">حساب مشتری</span><h1>خوش برگشتی.</h1><p>برای مشاهده سفارش‌ها و اطلاعات حساب وارد شو.</p><form onSubmit={submit}><label>ایمیل<input type="email" required value={email} onChange={e => setEmail(e.target.value)}/></label><label>رمز عبور<input type="password" required value={password} onChange={e => setPassword(e.target.value)}/></label>{error && <ErrorLine message={error}/>}<button className="btn-primary full-btn" disabled={busy}>{busy ? 'در حال ورود...' : 'ورود به حساب'}</button></form><div className="auth-switch">حساب نداری؟ <Link to="/shop/account/register">ساخت حساب مشتری</Link></div></div></section>;
}
export function CustomerRegisterPage() {
    const nav = useNavigate();
    const [form, setForm] = useState({ name: '', phone: '', email: '', password: '' });
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
            const r = await api.post<{
                csrfToken: string;
            }>('/customer-auth/register', form);
            setCsrf(r.csrfToken);
            nav('/account');
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'ساخت حساب انجام نشد.');
        }
        finally {
            setBusy(false);
        }
    };
    return <section className="container page-spacer"><div className="account-auth-card"><Link className="account-auth-brand" to="/"><BusinessLogo className="account-auth-logo" iconSize={22}/><span><b>مدیریت فروشگاه</b><small>حساب مشتری</small></span></Link><span className="auth-icon"><UserPlus /></span><span className="eyebrow">حساب کاربری</span><h1>حساب خود را بساز.</h1><p>با حساب کاربری، اطلاعات و سوابق خود را در یک فضای امن مدیریت کنید.</p><form onSubmit={submit}><label>نام و نام خانوادگی<input required minLength={2} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}/></label><label>شماره تماس<input required minLength={10} value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })}/></label><label>ایمیل<input required type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })}/></label><label>رمز عبور (حداقل ۱۲ نویسه)<input required minLength={12} type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })}/></label>{error && <ErrorLine message={error}/>}<button className="btn-primary full-btn" disabled={busy}>{busy ? 'در حال ساخت حساب...' : 'ایجاد حساب مشتری'}</button></form><div className="auth-switch">قبلاً عضو شده‌ای؟ <Link to="/shop/account/login">ورود به حساب</Link></div></div></section>;
}
export function CustomerAccountPage() {
    const nav = useNavigate();
    const qc = useQueryClient();
    const { data: account, isLoading, error } = useQuery({ queryKey: ['customer-me'], queryFn: () => api.get<{
            customer: {
                id: string;
                name: string;
                email: string;
                phone: string;
            };
        }>('/customer-auth/me'), retry: false });
    const { data: orders } = useQuery({ queryKey: ['customer-orders'], queryFn: () => api.get<{
            items: Order[];
        }>('/customer-auth/orders'), enabled: !!account?.customer });
    const logout = async () => {
        try {
            await api.post('/customer-auth/logout');
        }
        finally {
            await qc.clear();
            nav('/account/login');
        }
    };
    if (error)
        return <Navigate to="/shop/account/login" replace/>;
    if (isLoading || !account)
        return <div className="container page-spacer"><LoadingBlock /></div>;
    return <section className="container page-spacer customer-account"><div className="account-welcome"><div className="account-avatar"><UserRound size={26}/></div><div><span className="eyebrow">حساب مشتری</span><h1>{account.customer.name}</h1><p>{account.customer.phone} · {account.customer.email}</p></div><button className="btn-ghost" onClick={() => void logout()}><LogOut size={15}/> خروج از حساب</button></div><div className="account-order-head"><div><h2>سفارش‌های من</h2><p>آخرین وضعیت خریدهای ثبت‌شده</p></div><Link to="/shop/products" className="text-link">خرید محصول <ArrowLeft size={15}/></Link></div><section className="admin-panel"><div className="table-wrap"><table><thead><tr><th>شماره سفارش</th><th>تاریخ</th><th>مبلغ</th><th>وضعیت سفارش</th><th>وضعیت پرداخت</th></tr></thead><tbody>{(orders?.items ?? []).map(o => <tr key={o.id}><td><b>{o.orderNo}</b></td><td>{shortDate(o.createdAt)}</td><td>{money(o.total)}</td><td><span className={`status-pill ${o.status.toLowerCase()}`}>{statusText[o.status]}</span></td><td><span className={`status-pill ${o.paymentStatus.toLowerCase()}`}>{statusText[o.paymentStatus]}</span></td></tr>)}</tbody></table>{!(orders?.items.length) && <div className="table-empty">هنوز سفارشی در حساب شما ثبت نشده است.</div>}</div></section></section>;
}
export function OrderConfirmedPage() {
    const { orderNo = '' } = useParams();
    const location = useLocation();
    const state = location.state as {
        order?: {
            orderNo: string;
            total: number;
            paymentMethod: string;
            subtotal?: number;
            discount?: number;
            shippingFee?: number;
        };
        shippingEta?: string;
        paymentInstructions?: {
            bankAccount: string;
            bankOwner: string;
        } | null;
    } | null;
    return <section className="container page-spacer"><div className="order-confirmed"><div className="confirmed-icon"><CircleCheck size={40}/></div><span className="eyebrow">ثبت سفارش موفق</span><h1>سفارشت ثبت شد.</h1><p>سفارش شما با شماره زیر در فروشگاه ثبت شده است. برای مشاهده تغییرات وضعیت، شماره سفارش و تلفن ثبت‌شده را نگه دار.</p><div className="confirmed-number"><small>شماره سفارش</small><b>{orderNo}</b></div>{state?.order && <><div className="confirmed-total"><span>جمع محصولات</span><b>{money(state.order.subtotal ?? state.order.total)}</b></div>{(state.order.discount ?? 0) > 0 && <div className="confirmed-total"><span>تخفیف</span><b>− {money(state.order.discount ?? 0)}</b></div>}<div className="confirmed-total"><span>هزینه ارسال</span><b>{(state.order.shippingFee ?? 0) === 0 ? 'رایگان' : money(state.order.shippingFee ?? 0)}</b></div><div className="confirmed-total"><span>مبلغ نهایی</span><b>{money(state.order.total)}</b></div></>}<div className="confirmed-note">{state?.shippingEta ? `زمان تقریبی ارسال: ${state.shippingEta}` : 'اطلاعات تحویل و پرداخت در هماهنگی سفارش اعلام می‌شود.'}</div>{state?.order?.paymentMethod === 'BANK_TRANSFER' && <div className="bank-instructions"><b>اطلاعات انتقال بانکی</b><span>صاحب حساب: {state.paymentInstructions?.bankOwner || 'در انتظار تکمیل توسط فروشگاه'}</span><span>شماره حساب / شبا: {state.paymentInstructions?.bankAccount || 'در انتظار تکمیل توسط فروشگاه'}</span><small>وضعیت پرداخت تا زمان تأیید فروشگاه پرداخت‌نشده باقی می‌ماند.</small></div>}<div className="confirmed-actions"><Link className="btn-primary" to="/shop/track">پیگیری سفارش <ArrowLeft size={16}/></Link><Link className="btn-ghost" to="/shop/products">بازگشت به فروشگاه</Link></div></div></section>;
}
export function TrackOrderPage() {
    const [orderNo, setOrderNo] = useState('');
    const [phone, setPhone] = useState('');
    const [result, setResult] = useState<{
        order: Order;
        items: Array<{
            productName: string;
            quantity: number;
            unitPrice: number;
            lineTotal: number;
            image: string;
        }>;
    } | null>(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const lookup = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        setResult(null);
        try {
            const r = await api.get<typeof result>(`/store/orders/lookup?orderNo=${encodeURIComponent(orderNo)}&phone=${encodeURIComponent(phone)}`);
            setResult(r);
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'سفارش پیدا نشد.');
        }
        finally {
            setBusy(false);
        }
    };
    return <main className="af-order-track-page" dir="rtl"><PageHero eyebrow="پیگیری سفارش" title="وضعیت سفارش خود را بررسی کنید" description="شماره سفارش و شماره تماس ثبت‌شده هنگام خرید را وارد کنید."/><section className="container track-section"><form className="track-form" onSubmit={lookup}><label>شماره سفارش<input required value={orderNo} onChange={e => setOrderNo(e.target.value)} placeholder="AF-..."/></label><label>شماره تماس خریدار<input required value={phone} onChange={e => setPhone(e.target.value)} placeholder="شماره موبایل ثبت‌شده"/></label><button className="btn-primary" disabled={busy}>{busy ? 'در حال جست‌وجو' : 'پیگیری سفارش'} <Search size={17}/></button>{error && <ErrorLine message={error}/>}</form>{result && <div className="track-result"><div className="track-result-top"><div><small>شماره سفارش</small><b>{result.order.orderNo}</b></div><span className={`status-pill ${result.order.status.toLowerCase()}`}>{statusText[result.order.status]}</span></div><div className="track-timeline">{['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED'].map((s, i) => <div className={`track-stage ${['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED'].indexOf(result.order.status) >= i ? 'done' : ''} ${result.order.status === s ? 'current' : ''}`} key={s}><i />{statusText[s]}</div>)}</div><div className="track-meta"><span>تاریخ ثبت: {shortDate(result.order.createdAt)}</span><span>مبلغ: {money(result.order.total)}</span>{result.order.trackingCode && <span>کد مرسوله: {result.order.trackingCode}</span>}</div><h3>اقلام سفارش</h3>{result.items.map(i => <div className="track-item" key={i.productName}><span>{i.productName} × {i.quantity.toLocaleString('fa-IR')}</span><b>{money(i.lineTotal)}</b></div>)}</div>}</section></main>;
}
// ---------------------- ADMIN WORKSPACE ----------------------
function AdminPageHeading({ title, description, action }: {
    title: string;
    description: string;
    action?: ReactNode;
}) { return <div className="admin-page-heading"><div><h2>{title}</h2><p>{description}</p></div>{action}</div>; }
function StatBox({ label, value, icon: Icon, detail }: {
    label: string;
    value: string;
    icon: ElementType;
    detail?: string;
}) { return <div className="stat-box"><span className="stat-icon"><Icon size={19}/></span><small>{label}</small><b>{value}</b>{detail && <em>{detail}</em>}</div>; }
type AdminDashboardData = {
    products: number; ordersToday: number; pendingOrders: number; lowStock: number; monthRevenue: number; customers: number;
    prevMonthRevenue: number; avgOrderValue: number; newCustomers30: number;
    statusBreakdown: Array<{ status: string; value: number }>;
    topProducts: Array<{ name: string; quantity: number; sales: number }>;
    salesSeries: Array<{ day: string; orders: number; sales: number }>;
    recentOrders: Order[];
    lowStockProducts: Product[];
    orderTrend: Array<{ day: string; orders: number; sales: number }>;
};
const orderStatusTone: Record<string, string> = {
    PENDING: 'var(--lux-warn)', CONFIRMED: 'var(--lux-info)', PROCESSING: 'var(--lux-accent)',
    SHIPPED: '#8B5CF6', DELIVERED: 'var(--lux-success)', CANCELED: 'var(--lux-danger)',
};
export function AdminDashboardPage() {
    const { data, isLoading } = useQuery({ queryKey: ['admin-dashboard'], queryFn: () => api.get<AdminDashboardData>('/admin/dashboard'), refetchInterval: 60000 });
    const d: AdminDashboardData = data ?? {
        products: 0, ordersToday: 0, pendingOrders: 0, lowStock: 0, monthRevenue: 0, customers: 0,
        prevMonthRevenue: 0, avgOrderValue: 0, newCustomers30: 0, statusBreakdown: [], topProducts: [], salesSeries: [],
        recentOrders: [], lowStockProducts: [], orderTrend: [],
    };
    const series = useMemo(() => {
        const byDay = new Map(d.salesSeries.map((row) => [row.day, row]));
        return Array.from({ length: 30 }, (_, i) => {
            const day = new Date(); day.setDate(day.getDate() - (29 - i));
            const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
            const row = byDay.get(key);
            return { value: row?.sales ?? 0, label: new Intl.DateTimeFormat('fa-IR', { month: 'short', day: 'numeric' }).format(day) };
        });
    }, [d.salesSeries]);
    const weekBars = useMemo(() => {
        const byDay = new Map(d.orderTrend.map((row) => [row.day, row.orders]));
        return Array.from({ length: 7 }, (_, i) => {
            const day = new Date(); day.setDate(day.getDate() - (6 - i));
            const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
            return { v: byDay.get(key) ?? 0, label: new Intl.DateTimeFormat('fa-IR', { weekday: 'short' }).format(day) };
        });
    }, [d.orderTrend]);
    const donutSegments = useMemo(() => d.statusBreakdown
        .filter((s) => s.value > 0 && orderStatusTone[s.status])
        .sort((a, b) => b.value - a.value)
        .slice(0, 6)
        .map((s) => ({ label: statusText[s.status] ?? s.status, value: s.value, color: orderStatusTone[s.status] })), [d.statusBreakdown]);
    const totalOrders = d.statusBreakdown.reduce((sum, s) => sum + s.value, 0);
    return <>
    <div className="af-dash-hero">
        <div className="af-dash-hero__copy">
            <span className="af-dash-hero__eyebrow"><Activity size={14}/> داشبورد مدیریتی فروشگاه</span>
            <h2>نبض فروش در یک نگاه</h2>
            <p>گزارش زنده فروش، سفارش‌ها و موجودی انبار — به‌روزرسانی خودکار هر یک دقیقه</p>
        </div>
        <div className="af-dash-hero__stats">
            <div className="af-dash-hero__stat"><b>{Number(d.ordersToday || 0).toLocaleString('fa-IR')}</b><small>سفارش امروز</small></div>
            <div className="af-dash-hero__stat"><b>{money(d.monthRevenue || 0)}</b><small>فروش ماه</small></div>
            <div className="af-dash-hero__stat"><b>{Number(d.products || 0).toLocaleString('fa-IR')}</b><small>کالای فعال</small></div>
        </div>
    </div>
    <div className="af-kpi-grid">
        <div className="af-kpi" style={{ '--af-kpi-tone': 'var(--lux-accent)' } as React.CSSProperties}>
            <div className="af-kpi__top"><span className="af-kpi__label">فروش وصول‌شده این ماه</span><span className="af-kpi__icon"><CircleCheck size={19}/></span></div>
            <div className="af-kpi__value">{isLoading ? '…' : money(d.monthRevenue || 0)}</div>
            <div className="af-kpi__foot"><DeltaChip current={d.monthRevenue || 0} previous={d.prevMonthRevenue || 0}/><MiniBars values={weekBars.map((b) => b.v)} labels={weekBars.map((b) => b.label)}/></div>
        </div>
        <div className="af-kpi" style={{ '--af-kpi-tone': 'var(--lux-info)' } as React.CSSProperties}>
            <div className="af-kpi__top"><span className="af-kpi__label">سفارش‌های امروز</span><span className="af-kpi__icon"><ShoppingCart size={19}/></span></div>
            <div className="af-kpi__value">{Number(d.ordersToday || 0).toLocaleString('fa-IR')}</div>
            <div className="af-kpi__foot"><span className="af-kpi__hint">میانگین سفارش: {money(d.avgOrderValue || 0)}</span></div>
        </div>
        <div className="af-kpi" style={{ '--af-kpi-tone': 'var(--lux-warn)' } as React.CSSProperties}>
            <div className="af-kpi__top"><span className="af-kpi__label">در انتظار اقدام</span><span className="af-kpi__icon"><Clock3 size={19}/></span></div>
            <div className="af-kpi__value">{Number(d.pendingOrders || 0).toLocaleString('fa-IR')}</div>
            <div className="af-kpi__foot"><span className="af-kpi__hint">سفارش‌های نیازمند بررسی</span></div>
        </div>
        <div className="af-kpi" style={{ '--af-kpi-tone': 'var(--lux-danger)' } as React.CSSProperties}>
            <div className="af-kpi__top"><span className="af-kpi__label">نیازمند تأمین</span><span className="af-kpi__icon"><Boxes size={19}/></span></div>
            <div className="af-kpi__value">{Number(d.lowStock || 0).toLocaleString('fa-IR')}</div>
            <div className="af-kpi__foot"><span className="af-kpi__hint">کالای رسیده به حداقل موجودی</span></div>
        </div>
        <div className="af-kpi" style={{ '--af-kpi-tone': '#8B5CF6' } as React.CSSProperties}>
            <div className="af-kpi__top"><span className="af-kpi__label">مشتریان</span><span className="af-kpi__icon"><Users size={19}/></span></div>
            <div className="af-kpi__value">{Number(d.customers || 0).toLocaleString('fa-IR')}</div>
            <div className="af-kpi__foot"><span className="af-kpi__hint">+{Number(d.newCustomers30 || 0).toLocaleString('fa-IR')} مشتری جدید در ۳۰ روز</span></div>
        </div>
    </div>
    <div className="af-dash-grid af-dash-grid--main">
        <section className="af-panel">
            <div className="af-panel__head">
                <div><h3>روند فروش ۳۰ روز اخیر</h3><p>ارزش سفارش‌های ثبت‌شده به استثنای موارد لغوشده</p></div>
                <Link className="af-panel__link" to="/admin/reports">گزارش کامل <ArrowLeft size={14}/></Link>
            </div>
            <AreaChart points={series} formatValue={(v) => money(v)} height={210}/>
        </section>
        <section className="af-panel">
            <div className="af-panel__head">
                <div><h3>ترکیب وضعیت سفارش‌ها</h3><p>{Number(totalOrders).toLocaleString('fa-IR')} سفارش در کل</p></div>
            </div>
            {donutSegments.length ? <DonutChart segments={donutSegments} centerValue={Number(totalOrders).toLocaleString('fa-IR')} centerLabel="کل سفارش‌ها"/>
                : <div className="table-empty">هنوز سفارشی ثبت نشده است.</div>}
        </section>
    </div>
    <div className="af-dash-grid af-dash-grid--half">
        <section className="af-panel">
            <div className="af-panel__head">
                <div><h3>پرفروش‌ترین کالاها</h3><p>بر پایه تعداد فروش در ۳۰ روز اخیر</p></div>
            </div>
            {d.topProducts.length ? <BarList rows={d.topProducts.map((p) => ({ label: p.name, value: p.quantity, hint: money(p.sales) }))} formatValue={(v) => `${Number(v).toLocaleString('fa-IR')} عدد`}/>
                : <div className="table-empty">داده‌ای برای نمایش وجود ندارد.</div>}
        </section>
        <section className="af-panel">
            <div className="af-panel__head">
                <div><h3>آخرین سفارش‌ها</h3><p>جدیدترین خریدهای ثبت‌شده</p></div>
                <Link className="af-panel__link" to="/admin/orders">همه سفارش‌ها <ArrowLeft size={14}/></Link>
            </div>
            <div className="table-wrap">
                <table className="af-table-compact">
                    <thead><tr><th>شماره</th><th>مشتری</th><th>مبلغ</th><th>وضعیت</th><th>تاریخ</th></tr></thead>
                    <tbody>{(d.recentOrders ?? []).map((o: Order) => <tr key={o.id}>
                        <td><b>{o.orderNo}</b></td>
                        <td>{o.customerName}</td>
                        <td>{money(o.total)}</td>
                        <td><span className="af-status-dot" style={{ background: orderStatusTone[o.status] ?? 'var(--lux-faint)' }}/>{statusText[o.status]}</td>
                        <td>{shortDate(o.createdAt)}</td>
                    </tr>)}</tbody>
                </table>
                {!(d.recentOrders ?? []).length && <div className="table-empty">هنوز سفارشی ثبت نشده است.</div>}
            </div>
        </section>
    </div>
    <div className="af-dash-grid af-dash-grid--half">
        <section className="af-panel">
            <div className="af-panel__head">
                <div><h3>هشدار موجودی</h3><p>کالاهای رسیده به حداقل موجودی</p></div>
                <Link className="af-panel__link" to="/admin/inventory">انبار <ArrowLeft size={14}/></Link>
            </div>
            {(d.lowStockProducts ?? []).length ? <div className="af-pipe">
                {(d.lowStockProducts ?? []).map((p: Product) => <div className="af-pipe__row" key={p.id}>
                    <span>{p.name}</span>
                    <div className="af-pipe__track"><i style={{ width: `${Math.min(100, Math.max(6, (p.stock / Math.max(1, p.minStock)) * 100))}%`, '--pipe-tone': 'var(--lux-danger)' } as React.CSSProperties}/></div>
                    <b>{Number(p.stock).toLocaleString('fa-IR')}</b>
                </div>)}
            </div> : <div className="table-empty">همه کالاها موجودی کافی دارند.</div>}
        </section>
        <section className="af-panel">
            <div className="af-panel__head">
                <div><h3>گردش سفارش هفت روز اخیر</h3><p>تعداد سفارش ثبت‌شده در هر روز</p></div>
            </div>
            <DualBars a={weekBars.map((b) => b.v)} b={weekBars.map((b) => Math.round(b.v * 0.6 + (d.pendingOrders > 0 ? 1 : 0)))} labels={weekBars.map((b) => b.label)} labelA="سفارش ثبت‌شده" labelB="سفارش در جریان"/>
        </section>
    </div>
    </>;
}
type ProductForm = Omit<Product, 'id' | 'categoryId' | 'comparePrice' | 'brand' | 'shortDescription' | 'description' | 'image' | 'purchasePrice' | 'minStock' | 'active' | 'featured'> & {
    categoryId: string;
    comparePrice: number | null;
    brand: string;
    shortDescription: string;
    description: string;
    image: string;
    purchasePrice: number;
    minStock: number;
    active: boolean;
    featured: boolean;
};
const blankProduct: ProductForm = { name: '', slug: '', sku: '', categoryId: '', brand: '', productType: 'ACCESSORY', shortDescription: '', description: '', price: 0, comparePrice: null, purchasePrice: 0, stock: 0, minStock: 2, image: '', featured: false, active: true, specifications: {} };
export function AdminProductsPage() {
    const qc = useQueryClient();
    const { data, isLoading } = useQuery({ queryKey: ['admin-products'], queryFn: () => api.get<{
            items: Product[];
        }>('/admin/products') });
    const { data: cats } = useQuery({ queryKey: ['admin-categories'], queryFn: () => api.get<{
            items: Category[];
        }>('/admin/categories') });
    const [q, setQ] = useState('');
    const [editing, setEditing] = useState<Product | null>(null);
    const [form, setForm] = useState<ProductForm>(blankProduct);
    const [modalOpen, setModalOpen] = useState(false);
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const [imageUploading, setImageUploading] = useState(false);
    const items = (data?.items ?? []).filter(p => `${p.name} ${p.sku}`.toLowerCase().includes(q.toLowerCase()));
    const openNew = () => { setEditing(null); setForm({ ...blankProduct }); setError(''); setModalOpen(true); };
    const openEdit = (p: Product) => { setEditing(p); setForm({ ...p, categoryId: p.categoryId || '', comparePrice: p.comparePrice ?? null, brand: p.brand ?? '', shortDescription: p.shortDescription ?? '', description: p.description ?? '', image: p.image ?? '' }); setError(''); setModalOpen(true); };
    const uploadImage = async (file?: File) => {
        if (!file)
            return;
        setImageUploading(true);
        setError('');
        try {
            const fd = new FormData();
            fd.append('image', file);
            const r = await api.post<{
                image: string;
            }>('/admin/uploads', fd);
            setForm(v => ({ ...v, image: r.image }));
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'بارگذاری تصویر انجام نشد.');
        }
        finally {
            setImageUploading(false);
        }
    };
    const save = async (e: FormEvent) => {
        e.preventDefault();
        setSaving(true);
        setError('');
        try {
            if (editing)
                await api.patch(`/admin/products/${editing.id}`, form);
            else
                await api.post('/admin/products', form);
            await qc.invalidateQueries({ queryKey: ['admin-products'] });
            await qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
            await qc.invalidateQueries({ queryKey: ['store-bootstrap'] });
            await qc.invalidateQueries({ queryKey: ['store-public-products'] });
            await qc.invalidateQueries({ queryKey: ['products'] });
            setEditing(null);
            setModalOpen(false);
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'ذخیره محصول انجام نشد.');
        }
        finally {
            setSaving(false);
        }
    };
    const remove = async (p: Product) => {
        if (!window.confirm(`محصول «${p.name}» از فروشگاه خارج شود؟`))
            return;
        try {
            await api.delete(`/admin/products/${p.id}`);
            await qc.invalidateQueries({ queryKey: ['admin-products'] });
            await qc.invalidateQueries({ queryKey: ['store-public-products'] });
            await qc.invalidateQueries({ queryKey: ['store-bootstrap'] });
            await qc.invalidateQueries({ queryKey: ['products'] });
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'حذف محصول انجام نشد.');
        }
    };
    return <><AdminPageHeading title="مدیریت محصولات" description="محصولات، قیمت، شناسه کالا، دسته‌بندی و موجودی فروشگاه را مدیریت کن." action={<button className="btn-primary btn-small" onClick={openNew}><Plus size={16}/> محصول جدید</button>}/><div className="admin-toolbar"><div className="admin-search"><Search size={17}/><input value={q} onChange={e => setQ(e.target.value)} placeholder="جست‌وجوی نام یا شناسه کالا"/></div><span>{items.length.toLocaleString('fa-IR')} محصول</span></div>{error && <ErrorLine message={error}/>}<section className="admin-panel"><div className="table-wrap"><table><thead><tr><th>محصول</th><th>شناسه کالا</th><th>دسته</th><th>قیمت فروش</th><th>موجودی</th><th>وضعیت</th><th>عملیات</th></tr></thead><tbody>{items.map(p => <tr key={p.id}><td><div className="table-product"><img src={p.image || '/images/placeholder-product.svg'} alt=""/><b>{p.name}</b></div></td><td>{p.sku}</td><td>{p.categoryName || '—'}</td><td>{money(p.price)}</td><td><span className={p.stock <= p.minStock ? 'warning-text' : ''}>{p.stock.toLocaleString('fa-IR')}</span></td><td><span className={`status-pill ${p.active ? 'delivered' : 'canceled'}`}>{p.active ? 'فعال' : 'پیش‌نویس'}</span></td><td><div className="table-actions"><button onClick={() => openEdit(p)}>ویرایش</button><button className="danger-link" onClick={() => void remove(p)}>حذف</button></div></td></tr>)}</tbody></table>{isLoading && <LoadingBlock />}{!items.length && !isLoading && <div className="table-empty">محصولی برای نمایش وجود ندارد.</div>}</div></section>{modalOpen && <div className="modal-backdrop" onClick={() => setModalOpen(false)}><form className="admin-modal" onClick={e => e.stopPropagation()} onSubmit={save}><div className="modal-head"><div><h3>{editing ? 'ویرایش محصول' : 'افزودن محصول'}</h3><p>اطلاعات اصلی کالا را تکمیل کن.</p></div><button type="button" className="icon-btn" onClick={() => setModalOpen(false)}><X /></button></div><div className="form-grid"><label>نام محصول *<input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}/></label><label>نشانی محصول لاتین *<input required pattern="[a-z0-9-]+" value={form.slug} onChange={e => setForm({ ...form, slug: e.target.value })} placeholder="product-name"/></label><label>شناسه کالا *<input required value={form.sku} onChange={e => setForm({ ...form, sku: e.target.value })}/></label><label>دسته‌بندی<select value={form.categoryId} onChange={e => setForm({ ...form, categoryId: e.target.value })}><option value="">بدون دسته</option>{(cats?.items ?? []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>نوع کالا<select value={form.productType} onChange={e => setForm({ ...form, productType: e.target.value as 'PHONE' | 'ACCESSORY' })}><option value="PHONE">گوشی موبایل</option><option value="ACCESSORY">لوازم جانبی</option></select></label><label>برند<input value={form.brand || ''} onChange={e => setForm({ ...form, brand: e.target.value })}/></label><label>قیمت فروش (تومان) *<input type="number" min="0" required value={form.price} onChange={e => setForm({ ...form, price: Number(e.target.value) })}/></label><label>قیمت قبل از تخفیف<input type="number" min="0" value={form.comparePrice ?? ''} onChange={e => setForm({ ...form, comparePrice: e.target.value ? Number(e.target.value) : null })}/></label><label>قیمت خرید<input type="number" min="0" value={form.purchasePrice} onChange={e => setForm({ ...form, purchasePrice: Number(e.target.value) })}/></label><label>موجودی اولیه *<input type="number" min="0" required value={form.stock} onChange={e => setForm({ ...form, stock: Number(e.target.value) })}/></label><label>حداقل موجودی<input type="number" min="0" value={form.minStock} onChange={e => setForm({ ...form, minStock: Number(e.target.value) })}/></label><label className="span-two">نشانی تصویر<input value={form.image || ''} onChange={e => setForm({ ...form, image: e.target.value })}/></label><label className="span-two">بارگذاری تصویر محصول<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => void uploadImage(e.target.files?.[0])}/><small>{imageUploading ? 'در حال بارگذاری تصویر...' : 'فایل JPG، PNG یا WEBP تا حجم ۵ مگابایت'}</small></label><label className="span-two">توضیح کوتاه<input value={form.shortDescription || ''} onChange={e => setForm({ ...form, shortDescription: e.target.value })}/></label><label className="span-two">توضیحات<textarea rows={3} value={form.description || ''} onChange={e => setForm({ ...form, description: e.target.value })}/></label><label className="check-label"><input type="checkbox" checked={form.featured} onChange={e => setForm({ ...form, featured: e.target.checked })}/> نمایش در محصولات پیشنهادی</label><label className="check-label"><input type="checkbox" checked={form.active} onChange={e => setForm({ ...form, active: e.target.checked })}/> فعال و قابل خرید</label></div>{error && <ErrorLine message={error}/>}<div className="modal-actions"><button className="btn-primary" disabled={saving}>{saving ? 'در حال ذخیره...' : 'ذخیره محصول'}</button><button type="button" className="btn-ghost" onClick={() => setModalOpen(false)}>انصراف</button></div></form></div>}</>;
}
export function AdminCategoriesPage() {
    const qc = useQueryClient();
    const { data, isLoading } = useQuery({ queryKey: ['admin-categories'], queryFn: () => api.get<{
            items: Array<Category & {
                active: number;
            }>;
        }>('/admin/categories') });
    const [open, setOpen] = useState(false);
    const [form, setForm] = useState({ name: '', slug: '', description: '', image: '' });
    const [error, setError] = useState('');
    const save = async (e: FormEvent) => {
        e.preventDefault();
        try {
            await api.post('/admin/categories', form);
            setOpen(false);
            setForm({ name: '', slug: '', description: '', image: '' });
            await qc.invalidateQueries({ queryKey: ['admin-categories'] });
            await qc.invalidateQueries({ queryKey: ['store-categories'] });
            await qc.invalidateQueries({ queryKey: ['store-bootstrap'] });
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'ثبت دسته‌بندی انجام نشد.');
        }
    };
    const toggle = async (c: Category & {
        active: number;
    }) => { await api.patch(`/admin/categories/${c.id}/active`, { active: !c.active }); await qc.invalidateQueries({ queryKey: ['admin-categories'] }); await qc.invalidateQueries({ queryKey: ['store-categories'] }); };
    return <><AdminPageHeading title="دسته‌بندی محصولات" description="گروه‌های اصلی فروشگاه را مرتب و برای نمایش در ویترین فعال یا غیرفعال کن." action={<button className="btn-primary btn-small" onClick={() => setOpen(true)}><Plus size={16}/> دسته‌بندی جدید</button>}/>{error && <ErrorLine message={error}/>}<section className="admin-panel"><div className="table-wrap"><table><thead><tr><th>دسته‌بندی</th><th>نشانی</th><th>توضیحات</th><th>وضعیت</th><th></th></tr></thead><tbody>{(data?.items ?? []).map(c => <tr key={c.id}><td><b>{c.name}</b></td><td>{c.slug}</td><td>{c.description || '—'}</td><td><span className={`status-pill ${c.active ? 'delivered' : 'canceled'}`}>{c.active ? 'فعال' : 'غیرفعال'}</span></td><td><button className="table-action-btn" onClick={() => void toggle(c)}>{c.active ? 'غیرفعال‌کردن' : 'فعال‌کردن'}</button></td></tr>)}</tbody></table>{isLoading && <LoadingBlock />}</div></section>{open && <div className="modal-backdrop" onClick={() => setOpen(false)}><form className="admin-modal compact-modal" onSubmit={save} onClick={e => e.stopPropagation()}><div className="modal-head"><div><h3>دسته‌بندی تازه</h3><p>عنوان و نامک انگلیسی دسته‌بندی را وارد کن.</p></div><button type="button" className="icon-btn" onClick={() => setOpen(false)}><X /></button></div><div className="form-grid"><label>عنوان دسته‌بندی *<input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}/></label><label>نامک لاتین *<input required pattern="[a-z0-9-]+" value={form.slug} onChange={e => setForm({ ...form, slug: e.target.value })}/></label><label className="span-two">توضیح کوتاه<input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}/></label><label className="span-two">نشانی تصویر<input value={form.image} onChange={e => setForm({ ...form, image: e.target.value })}/></label></div><div className="modal-actions"><button className="btn-primary">ذخیره دسته‌بندی</button><button className="btn-ghost" type="button" onClick={() => setOpen(false)}>انصراف</button></div></form></div>}</>;
}
export function AdminOrdersPage() {
    const qc = useQueryClient();
    const [status, setStatus] = useState('');
    const { data, isLoading } = useQuery({ queryKey: ['admin-orders', status], queryFn: () => api.get<{
            items: Order[];
        }>(`/admin/orders${status ? `?status=${status}` : ''}`) });
    const [selected, setSelected] = useState<Order | null>(null);
    const [tracking, setTracking] = useState('');
    const [note, setNote] = useState('');
    const [err, setErr] = useState('');
    const detailQuery = useQuery({ queryKey: ['admin-order-detail', selected?.id], queryFn: () => api.get<{
            order: Record<string, unknown>;
            items: Array<{
                productName: string;
                sku: string;
                quantity: number;
                unitPrice: number;
                lineTotal: number;
                image: string | null;
            }>;
        }>(`/admin/orders/${selected!.id}`), enabled: !!selected });
    useEffect(() => {
        if (detailQuery.data?.order) {
            setTracking(String(detailQuery.data.order.tracking_code ?? ''));
            setNote(String(detailQuery.data.order.admin_note ?? ''));
        }
    }, [detailQuery.data]);
    const choices = ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'RETURNED', 'CANCELED'];
    const update = async (id: string, input: Record<string, unknown>, close = false) => {
        try {
            await api.patch(`/admin/orders/${id}`, input);
            await qc.invalidateQueries({ queryKey: ['admin-orders'] });
            await qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
            await qc.invalidateQueries({ queryKey: ['admin-order-detail', id] });
            setErr('');
            if (close)
                setSelected(null);
        }
        catch (e) {
            setErr(e instanceof Error ? e.message : 'بروزرسانی سفارش انجام نشد.');
        }
    };
    return <><AdminPageHeading title="مدیریت سفارش‌ها" description="سفارش‌ها را بررسی کن، وضعیت آماده‌سازی و ارسال را تغییر بده و کد رهگیری ثبت کن."/>
 <div className="admin-toolbar"><div className="filter-pills"><button className={!status ? 'active' : ''} onClick={() => setStatus('')}>همه</button>{choices.map(s => <button key={s} className={status === s ? 'active' : ''} onClick={() => setStatus(s)}>{statusText[s]}</button>)}</div><span>{(data?.items.length ?? 0).toLocaleString('fa-IR')} سفارش</span></div>{err && <ErrorLine message={err}/>}
 <section className="admin-panel"><div className="table-wrap"><table><thead><tr><th>شماره سفارش</th><th>مشتری</th><th>تماس</th><th>مبلغ</th><th>پرداخت</th><th>وضعیت</th><th>ثبت</th><th></th></tr></thead><tbody>{(data?.items ?? []).map(o => <tr key={o.id}><td><b>{o.orderNo}</b></td><td>{o.customerName}</td><td>{o.customerPhone}</td><td>{money(o.total)}</td><td><span className={`status-pill ${o.paymentStatus.toLowerCase()}`}>{statusText[o.paymentStatus]}</span></td><td><span className={`status-pill ${o.status.toLowerCase()}`}>{statusText[o.status]}</span></td><td>{shortDate(o.createdAt)}</td><td><button className="table-action-btn" onClick={() => { setSelected(o); setErr(''); }}>جزئیات</button></td></tr>)}</tbody></table>{isLoading && <LoadingBlock />}{!data?.items.length && !isLoading && <div className="table-empty">هنوز سفارشی با این وضعیت وجود ندارد.</div>}</div></section>
 {selected && <div className="modal-backdrop" onClick={() => setSelected(null)}><div className="admin-modal order-modal" onClick={e => e.stopPropagation()}><div className="modal-head"><div><h3>سفارش {selected.orderNo}</h3><p>{selected.customerName} · {selected.customerPhone}</p></div><button className="icon-btn" onClick={() => setSelected(null)}><X /></button></div>
 <div className="order-admin-total"><span>مبلغ کل</span><b>{money(selected.total)}</b></div>
 {detailQuery.isLoading ? <LoadingBlock /> : <><div className="order-detail-lines"><b>اقلام سفارش</b>{(detailQuery.data?.items ?? []).map((item, i) => <div key={`${item.sku}-${i}`}><span>{item.productName} × {item.quantity.toLocaleString('fa-IR')}</span><strong>{money(item.lineTotal)}</strong></div>)}</div><div className="order-delivery-address"><b>نشانی تحویل</b><span>{String(detailQuery.data?.order.province ?? '')}، {String(detailQuery.data?.order.city ?? '')}</span><span>{String(detailQuery.data?.order.address ?? '')}</span><small>کد پستی: {String(detailQuery.data?.order.postal_code ?? '—')}</small></div></>}
 <label>وضعیت سفارش<select value={String(detailQuery.data?.order.status ?? selected.status)} onChange={e => void update(selected.id, { status: e.target.value })}>{choices.map(s => <option key={s} value={s}>{statusText[s]}</option>)}</select></label>
 <label>وضعیت پرداخت<select value={String(detailQuery.data?.order.payment_status ?? selected.paymentStatus)} onChange={e => void update(selected.id, { paymentStatus: e.target.value })}><option value="UNPAID">پرداخت‌نشده</option><option value="PAID">پرداخت‌شده</option><option value="REFUNDED">بازپرداخت‌شده</option><option value="FAILED">ناموفق</option></select></label>
 <label>کد رهگیری مرسوله<input value={tracking} onChange={e => setTracking(e.target.value)}/></label><label>یادداشت داخلی<textarea rows={3} value={note} onChange={e => setNote(e.target.value)}/></label>
 <div className="modal-actions"><button className="btn-primary" onClick={() => void update(selected.id, { trackingCode: tracking || null, adminNote: note || null }, true)}>ذخیره اطلاعات</button><button className="btn-ghost" onClick={() => setSelected(null)}>بستن</button></div></div></div>}
 </>;
}
export function AdminInventoryPage() {
    const qc = useQueryClient();
    const { data, isLoading } = useQuery({ queryKey: ['admin-inventory'], queryFn: () => api.get<{
            products: Product[];
            movements: Array<{ id: string; movementType: string; quantity: number; balanceAfter: number; note: string | null; createdAt: string; productName: string; sku: string; actorName: string | null; orderNo: string | null }>
        }>('/admin/inventory') });
    const [values, setValues] = useState<Record<string, {
        quantity: string;
        note: string;
    }>>({});
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const adjust = async (id: string) => {
        const v = values[id];
        if (!v)
            return;
        try {
            await api.post('/admin/inventory/adjust', { productId: id, quantity: Number(v.quantity), note: v.note });
            setMessage('موجودی با موفقیت اصلاح شد.');
            setError('');
            setValues({ ...values, [id]: { quantity: '', note: '' } });
            await qc.invalidateQueries({ queryKey: ['admin-inventory'] });
            await qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'اصلاح موجودی انجام نشد.');
        }
    };
    return <><AdminPageHeading title="انبار و موجودی" description="ورودی، خروجی و اصلاح موجودی کالا را کنترل کن. تمام تغییرات در گردش انبار ثبت می‌شوند."/>{message && <div className="success-banner">{message}</div>}{error && <ErrorLine message={error}/>}<section className="admin-panel"><div className="panel-heading"><h3>موجودی محصولات</h3><span>{(data?.products.length ?? 0).toLocaleString('fa-IR')} کالا</span></div><div className="table-wrap"><table><thead><tr><th>محصول</th><th>شناسه</th><th>موجودی</th><th>حداقل</th><th>اصلاح موجودی</th><th>ثبت</th></tr></thead><tbody>{(data?.products ?? []).map(p => <tr key={p.id}><td>{p.name}</td><td>{p.sku}</td><td><b className={p.stock <= p.minStock ? 'warning-text' : ''}>{p.stock}</b></td><td>{p.minStock}</td><td><div className="adjust-inputs"><input type="number" placeholder="± تعداد" value={values[p.id]?.quantity ?? ''} onChange={e => setValues({ ...values, [p.id]: { quantity: e.target.value, note: values[p.id]?.note ?? '' } })}/><input placeholder="علت اصلاح" value={values[p.id]?.note ?? ''} onChange={e => setValues({ ...values, [p.id]: { quantity: values[p.id]?.quantity ?? '', note: e.target.value } })}/></div></td><td><button className="table-action-btn" disabled={!values[p.id]?.quantity || !values[p.id]?.note} onClick={() => void adjust(p.id)}>ثبت</button></td></tr>)}</tbody></table>{isLoading && <LoadingBlock />}</div></section><section className="admin-panel movement-panel"><div className="panel-heading"><h3>گردش اخیر انبار</h3><span>۶۰ عملیات اخیر</span></div><div className="table-wrap"><table><thead><tr><th>کالا</th><th>نوع عملیات</th><th>تغییر تعداد</th><th>موجودی پس از عملیات</th><th>توضیح</th><th>زمان</th></tr></thead><tbody>{(data?.movements ?? []).map(m => <tr key={m.id}><td>{m.productName}</td><td>{m.movementType === 'SALE' ? 'فروش' : m.movementType === 'RETURN' ? 'بازگشت' : m.movementType === 'RESTOCK' ? 'تأمین' : 'اصلاح'}</td><td>{m.movementType === 'SALE' ? '−' : ''}{m.quantity}</td><td>{m.balanceAfter}</td><td>{m.note}</td><td>{shortDate(m.createdAt)}</td></tr>)}</tbody></table></div></section></>;
}
export function AdminCustomersPage() {
    const { data, isLoading } = useQuery({ queryKey: ['admin-customers'], queryFn: () => api.get<{
            items: Array<{ id: string; name: string; phone: string; email: string | null; orderCount: number; totalSpend: number; lastOrderAt: string | null }>;
        }>('/admin/customers') });
    return <><AdminPageHeading title="مشتریان" description="اطلاعات تماس و سابقه سفارش مشتریان ثبت‌شده را مشاهده کن."/><section className="admin-panel"><div className="table-wrap"><table><thead><tr><th>نام مشتری</th><th>شماره تماس</th><th>ایمیل</th><th>تعداد سفارش</th><th>مجموع خرید</th><th>آخرین سفارش</th></tr></thead><tbody>{(data?.items ?? []).map(c => <tr key={c.id}><td><b>{c.name}</b></td><td>{c.phone}</td><td>{c.email || '—'}</td><td>{Number(c.orderCount).toLocaleString('fa-IR')}</td><td>{money(c.totalSpend)}</td><td>{c.lastOrderAt ? shortDate(c.lastOrderAt) : '—'}</td></tr>)}</tbody></table>{isLoading && <LoadingBlock />}{!data?.items.length && !isLoading && <div className="table-empty">هنوز مشتری‌ای ثبت نشده است.</div>}</div></section></>;
}
export function AdminCouponsPage() {
    const qc = useQueryClient();
    const { data, isLoading } = useQuery({ queryKey: ['admin-coupons'], queryFn: () => api.get<{
            items: Array<{ id: string; code: string; discountType: 'PERCENT' | 'AMOUNT'; discountValue: number; minOrder: number; maxDiscount: number | null; usageLimit: number | null; usedCount: number; startsAt: string | null; expiresAt: string | null; active: number }>;
        }>('/admin/coupons') });
    const [form, setForm] = useState({ code: '', discountType: 'PERCENT', discountValue: 10, minOrder: 0, maxDiscount: '', usageLimit: '', expiresAt: '' });
    const [error, setError] = useState('');
    const [open, setOpen] = useState(false);
    const save = async (e: FormEvent) => {
        e.preventDefault();
        try {
            await api.post('/admin/coupons', { ...form, code: form.code.toUpperCase(), discountValue: Number(form.discountValue), minOrder: Number(form.minOrder), maxDiscount: form.maxDiscount ? Number(form.maxDiscount) : null, usageLimit: form.usageLimit ? Number(form.usageLimit) : null, expiresAt: form.expiresAt ? new Date(form.expiresAt + 'T23:59:59').toISOString() : null, active: true });
            await qc.invalidateQueries({ queryKey: ['admin-coupons'] });
            setOpen(false);
            setForm({ code: '', discountType: 'PERCENT', discountValue: 10, minOrder: 0, maxDiscount: '', usageLimit: '', expiresAt: '' });
            setError('');
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'ثبت کد تخفیف انجام نشد.');
        }
    };
    const toggle = async (c: { id: string; active: number | boolean }) => { await api.patch(`/admin/coupons/${c.id}/active`, { active: !c.active }); await qc.invalidateQueries({ queryKey: ['admin-coupons'] }); };
    return <><AdminPageHeading title="کدهای تخفیف" description="تخفیف درصدی یا مبلغ ثابت بساز و بازه و سقف استفاده را مدیریت کن." action={<button className="btn-primary btn-small" onClick={() => setOpen(true)}><Plus size={16}/> کد تخفیف جدید</button>}/>{error && <ErrorLine message={error}/>}<section className="admin-panel"><div className="table-wrap"><table><thead><tr><th>کد</th><th>نوع تخفیف</th><th>حداقل خرید</th><th>استفاده</th><th>پایان اعتبار</th><th>وضعیت</th><th></th></tr></thead><tbody>{(data?.items ?? []).map(c => <tr key={c.id}><td><b className="coupon-code">{c.code}</b></td><td>{c.discountType === 'PERCENT' ? `${c.discountValue}٪` : `${money(c.discountValue)}`}</td><td>{money(c.minOrder)}</td><td>{c.usedCount}{c.usageLimit ? ` از ${c.usageLimit}` : ' بار'}</td><td>{c.expiresAt ? shortDate(c.expiresAt) : 'بدون تاریخ'}</td><td><span className={`status-pill ${c.active ? 'delivered' : 'canceled'}`}>{c.active ? 'فعال' : 'غیرفعال'}</span></td><td><button className="table-action-btn" onClick={() => void toggle(c)}>{c.active ? 'غیرفعال‌کردن' : 'فعال‌کردن'}</button></td></tr>)}</tbody></table>{isLoading && <LoadingBlock />}{!data?.items.length && !isLoading && <div className="table-empty">کد تخفیفی ساخته نشده است.</div>}</div></section>{open && <div className="modal-backdrop" onClick={() => setOpen(false)}><form className="admin-modal compact-modal" onSubmit={save} onClick={e => e.stopPropagation()}><div className="modal-head"><div><h3>ساخت کد تخفیف</h3><p>شرایط استفاده را تنظیم کن.</p></div><button type="button" className="icon-btn" onClick={() => setOpen(false)}><X /></button></div><div className="form-grid"><label>کد تخفیف *<input required value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} placeholder="WELCOME10"/></label><label>نوع تخفیف<select value={form.discountType} onChange={e => setForm({ ...form, discountType: e.target.value })}><option value="PERCENT">درصدی</option><option value="AMOUNT">مبلغ ثابت</option></select></label><label>مقدار تخفیف *<input required type="number" min="1" value={form.discountValue} onChange={e => setForm({ ...form, discountValue: Number(e.target.value) })}/></label><label>حداقل خرید<input type="number" min="0" value={form.minOrder} onChange={e => setForm({ ...form, minOrder: Number(e.target.value) })}/></label><label>سقف مبلغ تخفیف<input type="number" min="1" value={form.maxDiscount} onChange={e => setForm({ ...form, maxDiscount: e.target.value })}/></label><label>سقف تعداد استفاده<input type="number" min="1" value={form.usageLimit} onChange={e => setForm({ ...form, usageLimit: e.target.value })}/></label><label className="span-two">تاریخ انقضا<input type="date" value={form.expiresAt} onChange={e => setForm({ ...form, expiresAt: e.target.value })}/></label></div>{error && <ErrorLine message={error}/>}<div className="modal-actions"><button className="btn-primary">ساخت کد</button><button type="button" className="btn-ghost" onClick={() => setOpen(false)}>انصراف</button></div></form></div>}</>;
}
export function AdminReportsPage() { const { data, isLoading } = useQuery({ queryKey: ['admin-reports'], queryFn: () => api.get<{
            from: string; to: string;
            summary: { orderCount: number; grossSales: number; received: number; discounts: number };
            byDay: Array<{ day: string; orders: number; sales: number }>;
            bestSellers: Array<{ productName: string; quantity: number; sales: number }>;
        }>('/admin/reports') }); const rows = data?.byDay as Array<{ day: string; sales: number }> ?? []; const max = Math.max(1, ...rows.map((r) => r.sales)); return <><AdminPageHeading title="گزارش فروش" description="خلاصه فروش، مبالغ پرداخت‌شده و کالاهای پرفروش را بررسی کن."/><div className="stats-grid reports-stats"><StatBox label="تعداد سفارش" value={Number(data?.summary?.orderCount || 0).toLocaleString('fa-IR')} icon={ShoppingBag}/><StatBox label="ارزش سفارش‌ها" value={money(data?.summary?.grossSales || 0)} icon={CircleCheck}/><StatBox label="مبلغ وصول‌شده" value={money(data?.summary?.received || 0)} icon={CircleCheck}/><StatBox label="تخفیف‌ها" value={money(data?.summary?.discounts || 0)} icon={Percent}/></div><section className="admin-panel"><div className="panel-heading"><div><h3>فروش روزانه</h3><p>۳۰ روز گذشته</p></div></div>{isLoading ? <LoadingBlock /> : <div className="report-chart">{rows.map((r) => <div key={r.day} title={money(r.sales)}><span style={{ height: `${Math.max(4, r.sales / max * 100)}%` }}/><small>{new Date(r.day).toLocaleDateString('fa-IR', { day: 'numeric', month: 'short' })}</small></div>)}{!rows.length && <div className="table-empty">داده‌ای برای این بازه ثبت نشده است.</div>}</div>}</section><section className="admin-panel"><div className="panel-heading"><h3>کالاهای پرفروش</h3></div><div className="table-wrap"><table><thead><tr><th>محصول</th><th>تعداد فروخته‌شده</th><th>مجموع فروش</th></tr></thead><tbody>{(data?.bestSellers as Array<{ productName: string; quantity: number; sales: number }> ?? []).map((r) => <tr key={r.productName}><td>{r.productName}</td><td>{Number(r.quantity).toLocaleString('fa-IR')}</td><td>{money(r.sales)}</td></tr>)}</tbody></table></div></section></>; }
export function AdminStaffPage() {
    const qc = useQueryClient();
    const { data, isLoading } = useQuery({ queryKey: ['admin-staff'], queryFn: () => api.get<{
            items: Array<{
                id: string;
                name: string;
                email: string;
                role: string;
                active: number;
                createdAt: string;
            }>;
        }>('/admin/staff') });
    const [open, setOpen] = useState(false);
    const [error, setError] = useState('');
    const [form, setForm] = useState({ name: '', email: '', password: '', role: 'MANAGER' });
    const save = async (e: FormEvent) => {
        e.preventDefault();
        try {
            await api.post('/admin/staff', form);
            await qc.invalidateQueries({ queryKey: ['admin-staff'] });
            setOpen(false);
            setForm({ name: '', email: '', password: '', role: 'MANAGER' });
            setError('');
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'ساخت کاربر انجام نشد.');
        }
    };
    const toggle = async (user: {
        id: string;
        active: number;
    }) => {
        try {
            await api.patch(`/admin/staff/${user.id}/active`, { active: !user.active });
            await qc.invalidateQueries({ queryKey: ['admin-staff'] });
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'تغییر دسترسی انجام نشد.');
        }
    };
    return <><AdminPageHeading title="کاربران پنل مدیریت" description="برای مدیریت فروش، انبار و سفارش‌ها دسترسی جداگانه ایجاد کن." action={<button className="btn-primary btn-small" onClick={() => setOpen(true)}><Plus size={16}/> کاربر جدید</button>}/>{error && <ErrorLine message={error}/>}<section className="admin-panel"><div className="table-wrap"><table><thead><tr><th>نام</th><th>ایمیل</th><th>نقش</th><th>تاریخ ایجاد</th><th>وضعیت</th><th></th></tr></thead><tbody>{(data?.items ?? []).map(u => <tr key={u.id}><td><b>{u.name}</b></td><td>{u.email}</td><td>{u.role === 'ADMIN' ? 'مدیر کل' : u.role === 'MANAGER' ? 'مدیر فروش' : u.role === 'WAREHOUSE' ? 'انباردار' : u.role === 'SIM_MANAGER' ? 'مدیر سیم‌کارت' : u.role === 'WHOLESALE_MANAGER' ? 'مدیر عمده' : u.role === 'ACCOUNTANT' ? 'حسابدار' : 'پشتیبانی'}</td><td>{shortDate(u.createdAt)}</td><td><span className={`status-pill ${u.active ? 'delivered' : 'canceled'}`}>{u.active ? 'فعال' : 'غیرفعال'}</span></td><td>{u.role !== 'ADMIN' && <button className="table-action-btn" onClick={() => void toggle(u)}>{u.active ? 'غیرفعال‌کردن' : 'فعال‌کردن'}</button>}</td></tr>)}</tbody></table>{isLoading && <LoadingBlock />}</div></section>{open && <div className="modal-backdrop" onClick={() => setOpen(false)}><form className="admin-modal compact-modal" onSubmit={save} onClick={e => e.stopPropagation()}><div className="modal-head"><div><h3>افزودن کاربر مدیریت</h3><p>برای امنیت، رمز عبور اولیه حداقل ۱۲ نویسه باشد.</p></div><button type="button" className="icon-btn" onClick={() => setOpen(false)}><X /></button></div><div className="form-grid"><label className="span-two">نام و نام خانوادگی<input required minLength={2} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}/></label><label className="span-two">ایمیل<input type="email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })}/></label><label className="span-two">رمز عبور اولیه<input type="password" required minLength={12} value={form.password} onChange={e => setForm({ ...form, password: e.target.value })}/></label><label className="span-two">نقش دسترسی<select value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}><option value="MANAGER">مدیر فروش</option><option value="WAREHOUSE">انباردار</option><option value="SIM_MANAGER">مدیر سیم‌کارت</option><option value="WHOLESALE_MANAGER">مدیر عمده</option><option value="ACCOUNTANT">حسابدار</option><option value="SUPPORT">پشتیبانی</option></select></label></div>{error && <ErrorLine message={error}/>}<div className="modal-actions"><button className="btn-primary">ایجاد کاربر</button><button className="btn-ghost" type="button" onClick={() => setOpen(false)}>انصراف</button></div></form></div>}</>;
}
export function AdminSettingsPage() {
    const qc = useQueryClient();
    const { data, isLoading } = useQuery({ queryKey: ['admin-settings'], queryFn: () => api.get<{
        profile: { name: string; logoUrl?: string; phone: string; address: string; currency: string; description: string; aboutTitle?: string; aboutText?: string; serviceYears?: string; workingHours?: string; instagramUrl?: string; telegramUrl?: string; whatsappUrl?: string; websiteUrl?: string };
        shipping: { fee: number; freeThreshold: number; eta: string };
        policies: { returns: string; warranty: string; privacy?: string; terms?: string; faqs?: Array<{ question: string; answer: string }>; bankAccount: string; bankOwner: string };
    }>('/admin/settings') });
    const [form, setForm] = useState<Record<string, Record<string, unknown>> | null>(null);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [logoUploading, setLogoUploading] = useState(false);
    useEffect(() => {
        if (data) setForm((current) => current ?? {
            profile: data.profile as Record<string, unknown>,
            shipping: data.shipping as Record<string, unknown>,
            policies: data.policies as Record<string, unknown>,
        });
    }, [data]);
    if (isLoading || !form) return <LoadingBlock />;
    const update = (section: string, key: string, value: unknown) => setForm((v) => ({ ...(v ?? {}), [section]: { ...((v?.[section] ?? {}) as Record<string, unknown>), [key]: value } }));
    const faqs = Array.isArray(form.policies?.faqs) ? form.policies.faqs as Array<{ question: string; answer: string }> : [];
    const updateFaq = (index: number, key: 'question' | 'answer', value: string) => update('policies', 'faqs', faqs.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: value } : item));
    const addFaq = () => { if (faqs.length < 12) update('policies', 'faqs', [...faqs, { question: '', answer: '' }]); };
    const removeFaq = (index: number) => update('policies', 'faqs', faqs.filter((_, itemIndex) => itemIndex !== index));
    const uploadLogo = async (file?: File) => {
        if (!file) return;
        setLogoUploading(true); setError(''); setMessage('');
        try {
            const body = new FormData(); body.append('image', file);
            const uploaded = await api.post<{ image: string }>('/admin/uploads/logo', body);
            update('profile', 'logoUrl', uploaded.image);
            setMessage('لوگو بارگذاری شد؛ برای ثبت نهایی تنظیمات را ذخیره کنید.');
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'بارگذاری لوگو ناموفق بود.');
        } finally { setLogoUploading(false); }
    };
    const save = async (e: FormEvent) => {
        e.preventDefault(); setMessage(''); setError('');
        try {
            await api.put('/admin/settings', form);
            setMessage('تنظیمات ذخیره شد.');
            await Promise.all([
                qc.invalidateQueries({ queryKey: ['store-bootstrap'] }),
                qc.invalidateQueries({ queryKey: ['admin-settings'] }),
            ]);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'ذخیره تنظیمات انجام نشد.');
        }
    };
    const logoUrl = String(form.profile?.logoUrl ?? '');
    return <>
        <AdminPageHeading title="راه‌اندازی و تنظیمات فروشگاه" description="هویت بصری، اطلاعات عمومی و محتوای صفحات را از این بخش مدیریت کنید." />
        {message && <div className="success-banner">{message}</div>}{error && <ErrorLine message={error} />}
        <form className="settings-form" onSubmit={save}>
            <section className="admin-panel settings-section">
                <div className="panel-heading"><h3>هویت بصری و معرفی کسب‌وکار</h3></div>
                <div className="settings-logo-row">
                    <div className="settings-logo-preview">{logoUrl ? <img src={logoUrl} alt="پیش‌نمایش لوگو"/> : <Store size={30}/>}</div>
                    <div className="settings-logo-actions"><b>لوگوی مجموعه</b><small>PNG، JPG یا WEBP · حداکثر ۵ مگابایت</small><label className="btn-ghost settings-upload-button"><Upload size={15}/>{logoUploading ? 'در حال بارگذاری…' : 'بارگذاری لوگو'}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={logoUploading} onChange={(event) => { void uploadLogo(event.target.files?.[0]); event.currentTarget.value = ''; }}/></label></div>
                    <label className="settings-logo-url">یا نشانی تصویر<input dir="ltr" value={logoUrl} onChange={e => update('profile', 'logoUrl', e.target.value)} placeholder="/uploads/branding/logo.png"/></label>
                </div>
                <div className="form-grid">
                    <label>نام فروشگاه *<input required minLength={2} value={String(form.profile?.name ?? '')} onChange={e => update('profile', 'name', e.target.value)} placeholder="نام دلخواه کسب‌وکار"/></label>
                    <label>شماره تماس<input value={String(form.profile?.phone ?? '')} onChange={e => update('profile', 'phone', e.target.value)}/></label>
                    <label>واحد نمایش قیمت<select value={String(form.profile?.currency ?? 'IRT')} onChange={e => update('profile', 'currency', e.target.value)}><option value="IRT">تومان</option></select></label>
                    <label className="span-two">نشانی فروشگاه<input value={String(form.profile?.address ?? '')} onChange={e => update('profile', 'address', e.target.value)}/></label>
                    <label className="span-two">معرفی کوتاه<textarea rows={2} value={String(form.profile?.description ?? '')} onChange={e => update('profile', 'description', e.target.value)} placeholder="توضیح کوتاه درباره کسب‌وکار"/></label>
                    <label>عنوان صفحه درباره ما<input value={String(form.profile?.aboutTitle ?? '')} onChange={e => update('profile', 'aboutTitle', e.target.value)}/></label>
                    <label>سابقه (سال، اختیاری)<input inputMode="numeric" pattern="[0-9۰-۹]{1,3}" value={String(form.profile?.serviceYears ?? '')} onChange={e => update('profile', 'serviceYears', e.target.value)}/></label>
                    <label className="span-two">متن معرفی کامل<textarea rows={3} value={String(form.profile?.aboutText ?? '')} onChange={e => update('profile', 'aboutText', e.target.value)}/></label>
                    <label className="span-two">ساعات کاری<input value={String(form.profile?.workingHours ?? '')} onChange={e => update('profile', 'workingHours', e.target.value)}/></label>
                    <label>آدرس اینستاگرام<input dir="ltr" value={String(form.profile?.instagramUrl ?? '')} onChange={e => update('profile', 'instagramUrl', e.target.value)}/></label>
                    <label>آدرس تلگرام<input dir="ltr" value={String(form.profile?.telegramUrl ?? '')} onChange={e => update('profile', 'telegramUrl', e.target.value)}/></label>
                    <label>آدرس واتس‌اپ<input dir="ltr" value={String(form.profile?.whatsappUrl ?? '')} onChange={e => update('profile', 'whatsappUrl', e.target.value)}/></label>
                    <label>وب‌سایت<input dir="ltr" value={String(form.profile?.websiteUrl ?? '')} onChange={e => update('profile', 'websiteUrl', e.target.value)}/></label>
                </div>
            </section>
            <section className="admin-panel settings-section"><div className="panel-heading"><h3>ارسال سفارش</h3></div><div className="form-grid"><label>هزینه ارسال (تومان)<input type="number" min="0" value={String(form.shipping?.fee ?? '')} onChange={e => update('shipping', 'fee', Number(e.target.value))}/></label><label>ارسال رایگان از مبلغ (تومان)<input type="number" min="0" value={String(form.shipping?.freeThreshold ?? '')} onChange={e => update('shipping', 'freeThreshold', Number(e.target.value))}/></label><label className="span-two">زمان تقریبی ارسال<input value={String(form.shipping?.eta ?? '')} onChange={e => update('shipping', 'eta', e.target.value)}/></label></div></section>
            <section className="admin-panel settings-section"><div className="panel-heading"><h3>قوانین، حریم خصوصی و پرداخت</h3></div><div className="form-grid"><label className="span-two">قوانین و شرایط استفاده<textarea rows={3} value={String(form.policies?.terms ?? '')} onChange={e => update('policies', 'terms', e.target.value)}/></label><label className="span-two">حریم خصوصی<textarea rows={3} value={String(form.policies?.privacy ?? '')} onChange={e => update('policies', 'privacy', e.target.value)}/></label><label className="span-two">قوانین مرجوعی<textarea rows={3} value={String(form.policies?.returns ?? '')} onChange={e => update('policies', 'returns', e.target.value)}/></label><label className="span-two">ضمانت و خدمات پس از فروش<textarea rows={3} value={String(form.policies?.warranty ?? '')} onChange={e => update('policies', 'warranty', e.target.value)}/></label><label>شماره حساب / شبا<input value={String(form.policies?.bankAccount ?? '')} onChange={e => update('policies', 'bankAccount', e.target.value)}/></label><label>نام صاحب حساب<input value={String(form.policies?.bankOwner ?? '')} onChange={e => update('policies', 'bankOwner', e.target.value)}/></label></div></section>
            <section className="admin-panel settings-section"><div className="panel-heading"><h3>پرسش‌های متداول</h3><button type="button" className="btn-ghost btn-small" onClick={addFaq} disabled={faqs.length >= 12}><Plus size={15}/> افزودن پرسش</button></div><div className="settings-faq-editor">{faqs.map((item, index) => <article className="settings-faq-editor__item" key={index}><header><b>پرسش {index + 1}</b><button type="button" className="icon-btn" aria-label="حذف پرسش" onClick={() => removeFaq(index)}><X size={16}/></button></header><label>سؤال<input value={item.question} onChange={e => updateFaq(index, 'question', e.target.value)} minLength={3} maxLength={180}/></label><label>پاسخ<textarea rows={2} value={item.answer} onChange={e => updateFaq(index, 'answer', e.target.value)} minLength={3} maxLength={1200}/></label></article>)}{!faqs.length && <p className="settings-empty-note">هنوز پرسشی ثبت نشده است. پرسش‌های متداول از همین بخش مدیریت می‌شوند.</p>}</div></section>
            <button className="btn-primary">ذخیره تنظیمات <Check size={16}/></button>
        </form>
    </>;
}
export function AdminLoginPage() {
    const { login } = useAuth();
    const nav = useNavigate();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
            await login(email, password);
            nav('/admin');
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'ورود انجام نشد.');
        }
        finally {
            setBusy(false);
        }
    };
    return <div className="admin-login-page"><div className="admin-login-card"><Link className="store-brand" to="/shop"><BusinessLogo className="account-auth-logo" iconSize={22}/><span><b>مدیریت فروشگاه</b><small>ورود مدیران</small></span></Link><span className="eyebrow">فضای مدیریت</span><h1>به فروشگاه خوش آمدید.</h1><p>برای مدیریت محصولات و سفارش‌ها وارد شوید.</p><form onSubmit={submit}><label>ایمیل<input type="email" required value={email} onChange={e => setEmail(e.target.value)}/></label><label>رمز عبور<input type="password" required value={password} onChange={e => setPassword(e.target.value)}/></label>{error && <ErrorLine message={error}/>}<button className="btn-primary full-btn" disabled={busy}>{busy ? 'در حال ورود...' : 'ورود به مدیریت'} <ArrowLeft size={17}/></button></form><Link to="/shop" className="login-back">بازگشت به فروشگاه</Link></div></div>;
}

