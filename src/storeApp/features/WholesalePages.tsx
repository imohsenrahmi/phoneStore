/**
 * Wholesale environment — an independent environment inside the Store section.
 * Wholesale prices are only rendered when the server confirms partner approval;
 * guests see a "request approval" call-to-action instead of prices.
 */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Boxes, Building2, CheckCircle2, Clock3, FileText, Info, Loader2, Minus, Plus, Search, ShieldCheck, Truck, Wallet, X } from 'lucide-react';
import { api } from '../lib/api';
import { money, shortDate } from '../lib/format';
import type { WholesaleApplication, WholesaleOrderSummary, WholesaleProduct } from '../lib/types';

const wholesaleStatusLabel: Record<string, string> = {
    DRAFT: 'پیش‌نویس', PENDING_REVIEW: 'در انتظار بررسی', APPROVED: 'تأییدشده', REJECTED: 'ردشده',
    AWAITING_PAYMENT: 'در انتظار پرداخت', PARTIALLY_PAID: 'پرداخت جزئی', PAID: 'پرداخت کامل',
    READY_FOR_DELIVERY: 'آماده ارسال', DELIVERED: 'تحویل‌شده', COMPLETED: 'تکمیل‌شده', CANCELLED: 'لغوشده',
};

type PartnerState = { status: 'GUEST' | 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED'; application: WholesaleApplication };

export function WholesaleHomePage() {
    const qc = useQueryClient();
    const nav = useNavigate();
    const [search, setSearch] = useState('');
    const [cart, setCart] = useState<Record<string, number>>({});
    const [note, setNote] = useState('');
    const [delivery, setDelivery] = useState<'PICKUP' | 'SHIPPING'>('PICKUP');
    const [address, setAddress] = useState('');

    const me = useQuery({ queryKey: ['customer-me'], queryFn: () => api.get<{ customer: { id: string } }>('/customer-auth/me'), retry: false });
    const partner = useQuery({
        queryKey: ['wholesale-application'],
        queryFn: () => api.get<{ application: WholesaleApplication; partnerStatus: PartnerState['status'] }>('/wholesale/application'),
        enabled: !!me.data?.customer,
    });
    const products = useQuery({
        queryKey: ['wholesale-products', search],
        queryFn: () => api.get<{ items: WholesaleProduct[]; pricingVisible: boolean; partnerStatus: string }>(`/wholesale/products${search ? `?q=${encodeURIComponent(search)}` : ''}`),
    });

    const apply = useMutation({
        mutationFn: (input: { businessName: string; contactName: string; phone: string; city?: string; address?: string }) =>
            api.post<{ id: string }>('/wholesale/application', { ...input, businessType: 'RETAIL' }),
        onSuccess: async () => { await qc.invalidateQueries({ queryKey: ['wholesale-application'] }); },
    });
    const submitOrder = useMutation({
        mutationFn: () => api.post<{ orderNo: string }>('/wholesale/orders', {
            items: Object.entries(cart).map(([productId, quantity]) => ({ productId, quantity })),
            deliveryMethod: delivery,
            shippingAddress: delivery === 'SHIPPING' ? address : undefined,
            customerNote: note || undefined,
        }),
        onSuccess: async () => {
            setCart({});
            await qc.invalidateQueries({ queryKey: ['wholesale-orders'] });
            nav('/shop/wholesale/account');
        },
    });

    const isApproved = partner.data?.partnerStatus === 'APPROVED' || products.data?.pricingVisible;
    const cartItems = Object.entries(cart).filter(([, quantity]) => quantity > 0);
    const cartTotal = cartItems.reduce((sum, [productId, quantity]) => {
        const product = products.data?.items.find((item) => item.id === productId);
        return sum + (product?.wholesalePrice ?? 0) * quantity;
    }, 0);

    return <div className="wholesale-site container page-spacer">
        <section className="wholesale-hero">
            <span className="wholesale-kicker">فروش عمده</span>
            <h1>محیط عمده‌فروشی فروشگاه</h1>
            <p>کاتالوگ عمده برای همه بازدیدکنندگان قابل مشاهده است؛ قیمت‌های عمده فقط برای شرکای تأییدشده نمایش داده می‌شود و سفارش‌ها پس از بررسی مدیریت و رزرو رسمی موجودی نهایی می‌شوند.</p>
            <div className="wholesale-rules">
                <span><ShieldCheck size={15} /> قیمت عمده فقط برای شرکای تأییدشده</span>
                <span><Boxes size={15} /> رزرو موجودی پس از تأیید مدیر</span>
                <span><Wallet size={15} /> بدون خرید اعتباری؛ تسویه کامل پیش از تحویل</span>
            </div>
        </section>

        {me.data?.customer && partner.data && (
            <section className="wholesale-status-band">
                {partner.data.partnerStatus === 'APPROVED' && <span className="is-approved"><CheckCircle2 size={15} /> همکاری عمده شما تأیید شده است — قیمت‌های عمده فعال است.</span>}
                {partner.data.partnerStatus === 'PENDING' && <span className="is-pending"><Clock3 size={15} /> درخواست همکاری شما در حال بررسی است.</span>}
                {partner.data.partnerStatus === 'REJECTED' && <span className="is-rejected"><Info size={15} /> درخواست همکاری شما تأیید نشد{partner.data.application?.reviewNote ? `: ${partner.data.application.reviewNote}` : ''}.</span>}
                {(partner.data.partnerStatus === 'NONE' || partner.data.partnerStatus === 'GUEST') && <span className="is-none"><Building2 size={15} /> برای مشاهده قیمت عمده و ثبت سفارش، درخواست همکاری بدهید.</span>}
            </section>
        )}
        {!me.data?.customer && <section className="wholesale-status-band"><span className="is-none"><Building2 size={15} /> برای همکاری عمده <Link to="/shop/account/login">وارد حساب شوید</Link> یا <Link to="/shop/account/register">ثبت‌نام کنید</Link>.</span></section>}

        {me.data?.customer && partner.data?.partnerStatus === 'NONE' && (
            <PartnerApplyForm onSubmit={(input) => apply.mutate(input)} pending={apply.isPending} error={apply.error as Error | null} />
        )}
        {apply.isSuccess && <div className="sim-success"><CheckCircle2 size={16} /> درخواست همکاری ثبت شد و در نوبت بررسی مدیریت است.</div>}

        <section className="wholesale-catalog">
            <div className="wholesale-catalog-head">
                <h2>کاتالوگ عمده</h2>
                <div className="sim-search-bar wholesale-search">
                    <Search size={16} />
                    <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="جست‌وجوی نام، برند یا کد کالا" aria-label="جست‌وجوی کاتالوگ عمده" />
                </div>
            </div>
            {products.isLoading && <div className="loading-block"><span /><span /><span /></div>}
            {!products.isLoading && !products.data?.items.length && <div className="sim-empty"><Boxes size={30} /><b>کالای عمده‌ای یافت نشد</b><p>فهرست عمده توسط مدیریت فروشگاه تکمیل می‌شود.</p></div>}
            <div className="wholesale-grid">
                {(products.data?.items ?? []).map((product) => (
                    <article key={product.id} className="wholesale-card">
                        <div className="wholesale-card-image"><img src={product.image || '/images/products/cases-protection.webp'} alt={product.name} loading="lazy" /></div>
                        <div className="wholesale-card-body">
                            <b className="wholesale-name">{product.name}</b>
                            <span className="wholesale-sku" dir="ltr">{product.sku}</span>
                            {isApproved && product.wholesalePrice !== null ? (
                                <b className="wholesale-price">{money(product.wholesalePrice)}</b>
                            ) : (
                                <span className="wholesale-locked"><ShieldCheck size={14} /> قیمت عمده فقط برای شرکای تأییدشده</span>
                            )}
                            <span className="wholesale-available">موجودی آزاد: {product.available.toLocaleString('fa-IR')} · حداقل سفارش: {product.wholesaleMinOrder.toLocaleString('fa-IR')}</span>
                            {isApproved && product.wholesalePrice !== null && (
                                <div className="wholesale-qty">
                                    <button type="button" aria-label="کاهش" onClick={() => setCart((previous) => ({ ...previous, [product.id]: Math.max(0, (previous[product.id] ?? 0) - 1) }))}><Minus size={14} /></button>
                                    <b>{(cart[product.id] ?? 0).toLocaleString('fa-IR')}</b>
                                    <button type="button" aria-label="افزایش" onClick={() => setCart((previous) => ({ ...previous, [product.id]: Math.min(product.available, (previous[product.id] ?? 0) + 1) }))}><Plus size={14} /></button>
                                </div>
                            )}
                        </div>
                    </article>
                ))}
            </div>
        </section>

        {isApproved && cartItems.length > 0 && (
            <section className="wholesale-cart">
                <h2><Boxes size={18} /> درخواست سفارش عمده</h2>
                <ul className="wholesale-cart-lines">
                    {cartItems.map(([productId, quantity]) => {
                        const product = products.data?.items.find((item) => item.id === productId);
                        if (!product) return null;
                        return <li key={productId}><span>{product.name} × {quantity.toLocaleString('fa-IR')}</span><b>{money((product.wholesalePrice ?? 0) * quantity)}</b></li>;
                    })}
                </ul>
                <div className="wholesale-cart-total"><span>جمع سفارش</span><b>{money(cartTotal)}</b></div>
                <form className="af-form" onSubmit={(event) => { event.preventDefault(); submitOrder.mutate(); }}>
                    <div className="af-form-grid">
                        <label className="af-field"><span>روش تحویل</span>
                            <div className="sim-segment" role="group" aria-label="روش تحویل">
                                <button type="button" className={delivery === 'PICKUP' ? 'active' : ''} aria-pressed={delivery === 'PICKUP'} onClick={() => setDelivery('PICKUP')}>تحویل حضوری</button>
                                <button type="button" className={delivery === 'SHIPPING' ? 'active' : ''} aria-pressed={delivery === 'SHIPPING'} onClick={() => setDelivery('SHIPPING')}><Truck size={14} /> ارسال</button>
                            </div>
                        </label>
                        {delivery === 'SHIPPING' && <label className="af-field af-field--wide"><span>نشانی تحویل <b aria-hidden="true">*</b></span><textarea className="af-input af-textarea" required minLength={10} value={address} onChange={(event) => setAddress(event.target.value)} rows={2} placeholder="استان، شهر، نشانی کامل" /></label>}
                        <label className="af-field af-field--wide"><span>یادداشت سفارش</span><textarea className="af-input af-textarea" value={note} onChange={(event) => setNote(event.target.value)} rows={2} maxLength={600} placeholder="نکات هماهنگی سفارش" /></label>
                    </div>
                    <div className="af-form-actions">
                        <button type="submit" className="sim-primary-btn" disabled={submitOrder.isPending}>
                            {submitOrder.isPending ? <Loader2 size={16} className="spin" /> : <FileText size={16} />} ارسال برای بررسی مدیریت
                        </button>
                    </div>
                    {submitOrder.error && <div className="sim-error" role="alert">{(submitOrder.error as Error).message}</div>}
                </form>
            </section>
        )}

        <section className="wholesale-info">
            <div><Clock3 size={18} /><b>بررسی و رزرو موجودی</b><p>پس از ثبت درخواست، مدیر فروشگاه سفارش را بررسی می‌کند؛ تنها پس از تأیید او، موجودی به‌صورت رسمی برای شما رزرو می‌شود.</p></div>
            <div><Wallet size={18} /><b>تسویه و تحویل</b><p>پرداخت کامل پیش از تحویل الزام است (حضوری، کارت‌خوان یا حواله). خرید اعتباری فعال نیست.</p></div>
            <div><FileText size={18} /><b>پیش‌فاکتور و پیگیری</b><p>وضعیت سفارش، پرداخت‌ها و مانده از بخش «عمده من» در حساب کاربری قابل پیگیری است.</p></div>
        </section>
        <div className="wholesale-account-link"><Link className="sim-secondary-btn" to="/shop/wholesale/account">عمده من و پیگیری سفارش‌ها <ArrowLeft size={15} /></Link></div>
    </div>;
}

function PartnerApplyForm({ onSubmit, pending, error }: { onSubmit: (input: { businessName: string; contactName: string; phone: string; city?: string; address?: string }) => void; pending: boolean; error: Error | null }) {
    const [form, setForm] = useState({ businessName: '', contactName: '', phone: '', city: '', address: '' });
    return <section className="sim-panel wholesale-apply">
        <h2><Building2 size={17} /> درخواست همکاری عمده</h2>
        <form className="af-form" onSubmit={(event) => { event.preventDefault(); onSubmit(form); }}>
            <div className="af-form-grid">
                <label className="af-field"><span>نام کسب‌وکار <b aria-hidden="true">*</b></span><input className="af-input" required minLength={2} maxLength={120} value={form.businessName} onChange={(event) => setForm({ ...form, businessName: event.target.value })} placeholder="نام رسمی کسب‌وکار" /></label>
                <label className="af-field"><span>نام رابط <b aria-hidden="true">*</b></span><input className="af-input" required minLength={2} maxLength={80} value={form.contactName} onChange={(event) => setForm({ ...form, contactName: event.target.value })} placeholder="نام و نام خانوادگی" /></label>
                <label className="af-field"><span>شماره تماس <b aria-hidden="true">*</b></span><input className="af-input" required minLength={10} inputMode="tel" dir="ltr" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} placeholder="09121234567" /></label>
                <label className="af-field"><span>شهر</span><input className="af-input" maxLength={60} value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} placeholder="شهر" /></label>
                <label className="af-field af-field--wide"><span>نشانی</span><textarea className="af-input af-textarea" maxLength={400} value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} rows={2} placeholder="نشانی کامل محل کسب‌وکار" /></label>
            </div>
            <div className="af-form-actions">
                <button type="submit" className="sim-primary-btn" disabled={pending || !form.businessName || !form.contactName || !form.phone}>
                    {pending ? <Loader2 size={16} className="spin" /> : <Building2 size={16} />} ارسال درخواست همکاری
                </button>
            </div>
            {error && <div className="sim-error" role="alert">{error.message}</div>}
        </form>
    </section>;
}

export function WholesaleAccountPage() {
    const me = useQuery({ queryKey: ['customer-me'], queryFn: () => api.get<{ customer: { id: string } }>('/customer-auth/me'), retry: false });
    const orders = useQuery({
        queryKey: ['wholesale-orders'],
        queryFn: () => api.get<{ items: WholesaleOrderSummary[] }>('/wholesale/orders'),
        enabled: !!me.data?.customer,
    });
    const [detailId, setDetailId] = useState<string | null>(null);
    const detail = useQuery({
        queryKey: ['wholesale-order', detailId],
        queryFn: () => api.get<{ order: Record<string, unknown>; items: Array<{ productName: string; sku: string; quantity: number; unitPrice: number; lineTotal: number }>; payments: Array<{ amount: number; method: string; createdAt: string; reference: string | null }> }>(`/wholesale/orders/${detailId}`),
        enabled: !!detailId,
    });

    if (!me.data?.customer) return <div className="container page-spacer"><Link className="sim-secondary-btn" to="/shop/account/login">برای مشاهده سفارش‌های عمده وارد حساب شوید</Link></div>;

    return <div className="container page-spacer wholesale-site">
        <div className="account-welcome"><div><span className="eyebrow">محیط عمده</span><h1>عمده من</h1><p>سفارش‌ها، پرداخت‌ها و وضعیت رزرو موجودی</p></div><Link to="/shop/wholesale" className="text-link">بازگشت به کاتالوگ عمده <ArrowLeft size={15} /></Link></div>
        {orders.isLoading && <div className="loading-block"><span /><span /><span /></div>}
        {!orders.isLoading && !orders.data?.items.length && <div className="sim-empty"><Boxes size={30} /><b>هنوز سفارش عمده‌ای ثبت نکرده‌اید</b><p>از کاتالوگ عمده شروع کنید.</p></div>}
        <div className="wholesale-orders">
            {(orders.data?.items ?? []).map((order) => (
                <button key={order.id} type="button" className="wholesale-order-row" onClick={() => setDetailId(order.id)}>
                    <b dir="ltr">{order.orderNo}</b>
                    <span className={`status-pill ws-${order.status.toLowerCase()}`}>{wholesaleStatusLabel[order.status]}</span>
                    <span>{money(order.total)}</span>
                    <span>پرداخت‌شده: {money(order.paidAmount)}</span>
                    <span className="sim-request-date">{shortDate(order.createdAt)}</span>
                </button>
            ))}
        </div>
        {detailId && <div className="sheet-backdrop" onClick={() => setDetailId(null)} role="presentation">
            <div className="sheet sim-detail-sheet" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
                <div className="sheet-handle" aria-hidden="true" />
                {detail.isLoading && <LoadingBlock />}
                {detail.data && <>
                    <header><b dir="ltr">{String(detail.data.order.orderNo)}</b><span className="sim-detail-meta">{wholesaleStatusLabel[String(detail.data.order.status)]}</span></header>
                    <table className="wholesale-detail-table">
                        <thead><tr><th>کالا</th><th>تعداد</th><th>قیمت واحد</th><th>جمع</th></tr></thead>
                        <tbody>{detail.data.items.map((item, index) => <tr key={index}><td>{item.productName}</td><td>{item.quantity.toLocaleString('fa-IR')}</td><td>{money(item.unitPrice)}</td><td>{money(item.lineTotal)}</td></tr>)}</tbody>
                    </table>
                    <div className="wholesale-cart-total"><span>جمع سفارش</span><b>{money(Number(detail.data.order.total))}</b></div>
                    <div className="wholesale-cart-total"><span>پرداخت‌شده</span><b>{money(Number(detail.data.order.paidAmount))}</b></div>
                    {detail.data.payments.length > 0 && <div className="sim-my-requests">
                        <h3>پرداخت‌ها</h3>
                        {detail.data.payments.map((payment, index) => <div key={index} className="sim-request-row"><span>{money(payment.amount)}</span><span>{payment.method === 'IN_PERSON' ? 'حضوری' : payment.method === 'ONLINE' ? 'آنلاین' : 'حواله'}</span><span className="sim-request-date">{shortDate(payment.createdAt)}</span></div>)}
                    </div>}
                </>}
                <button type="button" className="sheet-close" onClick={() => setDetailId(null)} aria-label="بستن"><X size={17} /></button>
            </div>
        </div>}
    </div>;
}

function LoadingBlock() { return <div className="loading-block"><span /><span /><span /></div>; }
