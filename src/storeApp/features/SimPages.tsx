/**
 * SIM Card section — an independent main section with a turquoise visual identity.
 * Mobile-first: compact app header, bottom navigation, bottom-sheet details.
 * The office-only ownership-transfer rule remains enforced by the existing flow.
 */
import { useMemo, useState, type CSSProperties } from 'react';
import { Link, Outlet, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowUpLeft, BadgeCheck, Building2, ClipboardList, Clock3, Hash, Search, ShieldCheck, SlidersHorizontal, Smartphone as SimIcon, X, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import { api, setCsrf } from '../lib/api';
import { money, shortDate } from '../lib/format';
import type { SimCard, SimConfig, SimTransferSummary } from '../lib/types';
import { PublicSiteHeader } from '../../components/public/PublicSiteHeader';
import { PublicSiteFooter } from '../../components/public/PublicSiteFooter';

const operatorLabel: Record<string, string> = { MCI: 'همراه اول', IRANCELL: 'ایرانسل', RIGHTTEL: 'رایتل', OTHER: 'سایر' };
const categoryLabel: Record<string, string> = { NORMAL: 'معمولی', GOLDEN: 'طلایی', SPECIAL: 'سری‌دار', PREMIUM: 'ویژه', CHEAP: 'اقتصادی' };
const operatorTheme: Record<string, string> = { MCI: '#1f6fb2', IRANCELL: '#f2a900', RIGHTTEL: '#7b2d8b', OTHER: '#5b6b7a' };

export function SimLayout() {
    return <div className="sim-site" dir="rtl">
        <PublicSiteHeader variant="sim" />
        <main className="sim-main"><Outlet /></main>
        <PublicSiteFooter variant="sim" />
    </div>;
}

export function SimHomePage() {
    const [params, setParams] = useSearchParams();
    const [detail, setDetail] = useState<SimCard | null>(null);
    const qc = useQueryClient();
    const nav = useNavigate();
    const filters = useMemo(() => ({
        operator: params.get('operator') ?? '',
        category: params.get('category') ?? '',
        maxPrice: params.get('maxPrice') ?? '',
        q: params.get('q') ?? '',
        sort: params.get('sort') ?? '',
    }), [params]);
    const { data: config } = useQuery({ queryKey: ['sim-config'], queryFn: () => api.get<SimConfig>('/sim/config'), staleTime: 300000 });
    const { data, isLoading, isError, refetch } = useQuery({
        queryKey: ['sim-catalog', filters],
        queryFn: () => api.get<{ items: SimCard[] }>(`/sim/catalog?${new URLSearchParams(Object.entries(filters).filter(([, value]) => value) as [string, string][]).toString()}`),
    });
    const me = useQuery({ queryKey: ['customer-me'], queryFn: () => api.get<{ customer: { id: string } }>('/customer-auth/me'), retry: false });

    const reserve = useMutation({
        mutationFn: (cardId: string) => api.post<{ reservationId: string; expiresAt: string; cardNumber: string }>(`/sim/catalog/${cardId}/reserve`, {}),
        onSuccess: async () => {
            setDetail(null);
            await qc.invalidateQueries({ queryKey: ['sim-catalog'] });
            nav('/shop/account?tab=sim');
        },
    });

    const activeFilterCount = [filters.operator, filters.category, filters.maxPrice, filters.sort, filters.q].filter(Boolean).length;

    const updateFilter = (key: string, value: string) => {
        const next = new URLSearchParams(params);
        if (value) next.set(key, value); else next.delete(key);
        setParams(next, { replace: true });
    };

    return <div className="sim-page sim-home-page af-module-page af-module-page--sim" dir="rtl">
        <header className="sim-page-intro">
            <span className="sim-page-intro__mark"><SimIcon size={27}/></span>
            <span className="sim-page-intro__eyebrow">خدمات سیم‌کارت</span>
            <h1>شماره‌های موجود را پیدا کنید</h1>
            <p>شماره دلخواه را جست‌وجو کنید، اپراتور و الگو را فیلتر کنید و پیش از رزرو جزئیات و قیمت را ببینید.</p>
            <Link to="/shop/account?tab=sim" className="sim-page-intro__account"><ClipboardList size={16}/> درخواست‌های من <ArrowUpLeft size={14}/></Link>
        </header>
        <section className="sim-catalog-section" id="sim-catalog">
        <div className="sim-catalog-heading"><div><span className="sim-section-kicker">فهرست به‌روز</span><h2>شماره‌های موجود</h2><p>شماره را انتخاب کنید تا جزئیات و امکان رزرو را ببینید. تکمیل انتقال مالکیت در دفتر انجام می‌شود.</p></div><span className="sim-catalog-count">{isLoading ? 'در حال بارگذاری…' : `${(data?.items ?? []).length.toLocaleString('fa-IR')} شماره`}</span></div>
        <section className="sim-search-bar" role="search">
            <Search size={17} />
            <input
                value={filters.q}
                onChange={(event) => updateFilter('q', event.target.value)}
                placeholder="جست‌وجوی الگوی عدد؛ مثلاً ۰۹۱۲ یا ۲۲۳۳"
                inputMode="numeric"
                aria-label="جست‌وجوی شماره"
            />
            {filters.q && <button type="button" onClick={() => updateFilter('q', '')} aria-label="پاک‌کردن جست‌وجو"><X size={15} /></button>}
        </section>

        <section className="sim-filter-panel" aria-label="فیلتر و مرتب‌سازی شماره‌ها">
            <div className="sim-filter-panel__head">
                <div><span><SlidersHorizontal size={15}/> فیلتر نتایج</span><b>{activeFilterCount ? `${activeFilterCount.toLocaleString('fa-IR')} فیلتر فعال` : 'شماره دلخواهت را دقیق‌تر پیدا کن'}</b></div>
                {activeFilterCount > 0 && <button type="button" className="sim-filter-clear" onClick={() => setParams({}, { replace: true })}><X size={14}/> پاک‌کردن فیلترها</button>}
            </div>
            <div className="sim-filter-groups">
                <div className="sim-filter-group">
                    <b className="sim-filter-group__label"><span><Building2 size={15}/></span> اپراتور</b>
                    <div className="sim-filter-group__choices">
                        <button type="button" className={!filters.operator ? 'active' : ''} aria-pressed={!filters.operator} onClick={() => updateFilter('operator', '')}>همه</button>
                        {['MCI', 'IRANCELL', 'RIGHTTEL'].map((operator) => <button key={operator} type="button" className={filters.operator === operator ? 'active' : ''} aria-pressed={filters.operator === operator} onClick={() => updateFilter('operator', operator)}>{operatorLabel[operator]}</button>)}
                    </div>
                </div>
                <div className="sim-filter-group">
                    <b className="sim-filter-group__label"><span><BadgeCheck size={15}/></span> نوع شماره</b>
                    <div className="sim-filter-group__choices">
                        <button type="button" className={!filters.category ? 'active' : ''} aria-pressed={!filters.category} onClick={() => updateFilter('category', '')}>همه</button>
                        {['GOLDEN', 'SPECIAL', 'PREMIUM', 'NORMAL', 'CHEAP'].map((category) => <button key={category} type="button" className={filters.category === category ? 'active' : ''} aria-pressed={filters.category === category} onClick={() => updateFilter('category', category)}>{categoryLabel[category]}</button>)}
                    </div>
                </div>
                <div className="sim-filter-group sim-filter-group--sort">
                    <b className="sim-filter-group__label"><span><ArrowLeft size={15}/></span> مرتب‌سازی قیمت</b>
                    <div className="sim-filter-group__choices">
                        <button type="button" className={!filters.sort ? 'active' : ''} aria-pressed={!filters.sort} onClick={() => updateFilter('sort', '')}>پیش‌فرض</button>
                        <button type="button" className={filters.sort === 'price-asc' ? 'active' : ''} aria-pressed={filters.sort === 'price-asc'} onClick={() => updateFilter('sort', filters.sort === 'price-asc' ? '' : 'price-asc')}>ارزان‌تر</button>
                        <button type="button" className={filters.sort === 'price-desc' ? 'active' : ''} aria-pressed={filters.sort === 'price-desc'} onClick={() => updateFilter('sort', filters.sort === 'price-desc' ? '' : 'price-desc')}>گران‌تر</button>
                    </div>
                </div>
            </div>
            <div className="sim-mobile-filter-selects" aria-label="فیلترهای انتخابی شماره‌ها">
                <label><span>اپراتور</span><select value={filters.operator} onChange={(event) => updateFilter('operator', event.target.value)}><option value="">همه اپراتورها</option><option value="MCI">همراه اول</option><option value="IRANCELL">ایرانسل</option><option value="RIGHTTEL">رایتل</option></select></label>
                <label><span>نوع شماره</span><select value={filters.category} onChange={(event) => updateFilter('category', event.target.value)}><option value="">همه انواع</option>{['GOLDEN', 'SPECIAL', 'PREMIUM', 'NORMAL', 'CHEAP'].map((category) => <option key={category} value={category}>{categoryLabel[category]}</option>)}</select></label>
                <label><span>مرتب‌سازی قیمت</span><select value={filters.sort} onChange={(event) => updateFilter('sort', event.target.value)}><option value="">پیش‌فرض</option><option value="price-asc">ارزان‌تر</option><option value="price-desc">گران‌تر</option></select></label>
            </div>
        </section>

        <div className="sim-catalog-table-wrap" role="region" aria-label="جدول شماره‌های موجود" tabIndex={0}>
            <table className="sim-catalog-table">
                <thead><tr><th scope="col">شماره</th><th scope="col">اپراتور</th><th scope="col">دسته‌بندی</th><th scope="col">قیمت</th><th scope="col">جزئیات</th></tr></thead>
                <tbody>
                    {isLoading && Array.from({ length: 5 }).map((_, index) => <tr key={`loading-${index}`} className="sim-table-loading"><td colSpan={5}><span/></td></tr>)}
                    {!isLoading && isError && <tr><td colSpan={5}><div className="sim-empty" role="status"><span className="sim-empty__icon"><RefreshCw size={25}/></span><b>دریافت فهرست شماره‌ها ممکن نشد</b><p>اتصال به فهرست را بررسی کنید و دوباره تلاش کنید.</p><button type="button" onClick={() => void refetch()}>تلاش دوباره <RefreshCw size={14}/></button></div></td></tr>}
                    {!isLoading && !isError && !data?.items.length && <tr><td colSpan={5}><div className="sim-empty" role="status"><span className="sim-empty__icon"><SimIcon size={28}/></span><b>{(filters.operator || filters.category || filters.maxPrice || filters.sort || filters.q) ? 'شماره‌ای با این فیلترها پیدا نشد' : 'فعلاً شماره‌ای برای نمایش ثبت نشده است'}</b><p>{(filters.operator || filters.category || filters.maxPrice || filters.sort || filters.q) ? 'فیلترها را بردارید یا الگوی جست‌وجو را تغییر دهید.' : 'شماره‌های قابل عرضه پس از ثبت در فهرست، در همین بخش نمایش داده می‌شوند.'}</p>{(filters.operator || filters.category || filters.maxPrice || filters.sort || filters.q) && <button type="button" onClick={() => setParams({}, { replace: true })}>نمایش همه شماره‌ها <ArrowLeft size={14}/></button>}</div></td></tr>}
                    {(data?.items ?? []).map((card) => <tr key={card.id} className={`sim-table-row sim-table-row--${card.category.toLowerCase()}`}>
                        <td><button type="button" className="sim-table-number" dir="ltr" onClick={() => setDetail(card)}>{card.number}</button></td>
                        <td><span className="sim-table-operator" style={{ '--operator-color': operatorTheme[card.operator] } as CSSProperties}><i/>{operatorLabel[card.operator]}</span></td>
                        <td><span className="sim-table-category">{categoryLabel[card.category]}</span></td>
                        <td><b className="sim-table-price">{money(card.price)}</b></td>
                        <td><button type="button" className="sim-table-action" onClick={() => setDetail(card)}>مشاهده و رزرو <ArrowLeft size={14}/></button></td>
                    </tr>)}
                </tbody>
            </table>
        </div>
        <div className="sim-mobile-results" aria-label="شماره‌های موجود برای نمایش موبایل">
            {isLoading && <div className="sim-mobile-skeletons">{Array.from({ length: 3 }).map((_, index) => <div key={index} />)}</div>}
            {!isLoading && isError && <div className="sim-mobile-empty"><span><RefreshCw size={22}/></span><b>دریافت شماره‌ها ممکن نشد</b><p>اتصال را بررسی کنید و دوباره تلاش کنید.</p><button type="button" onClick={() => void refetch()}>تلاش دوباره</button></div>}
            {!isLoading && !isError && !data?.items.length && <div className="sim-mobile-empty"><span><SimIcon size={24}/></span><b>{activeFilterCount ? 'شماره‌ای با این فیلترها پیدا نشد' : 'فعلاً شماره‌ای برای نمایش ثبت نشده است'}</b><p>{activeFilterCount ? 'فیلترها را پاک کنید یا الگوی جست‌وجو را تغییر دهید.' : 'شماره‌های قابل عرضه پس از ثبت در فهرست، اینجا نمایش داده می‌شوند.'}</p>{activeFilterCount > 0 && <button type="button" onClick={() => setParams({}, { replace: true })}>نمایش همه شماره‌ها</button>}</div>}
            {(data?.items ?? []).map((card) => <article className="sim-mobile-card" key={`mobile-${card.id}`}>
                <div className="sim-mobile-card__top"><b dir="ltr">{card.number}</b><span className="sim-mobile-card__category">{categoryLabel[card.category]}</span></div>
                <div className="sim-mobile-card__meta"><span className="sim-table-operator" style={{ '--operator-color': operatorTheme[card.operator] } as CSSProperties}><i/>{operatorLabel[card.operator]}</span><span className="sim-mobile-card__price-label">قیمت شماره</span><strong>{money(card.price)}</strong></div>
                <button type="button" onClick={() => setDetail(card)}>مشاهده جزئیات و رزرو <ArrowLeft size={15}/></button>
            </article>)}
        </div>
        </section>
        <div className="sim-intro-features" aria-label="مراحل استفاده از خدمات سیم‌کارت">
            <div><span><Hash size={19}/></span><b>جست‌وجوی الگو</b><small>شماره دلخواه خود را پیدا کنید</small></div>
            <div><span><SlidersHorizontal size={19}/></span><b>فیلتر و مقایسه</b><small>بر اساس اپراتور و دسته‌بندی</small></div>
            <div><span><Building2 size={19}/></span><b>تکمیل حضوری</b><small>احراز هویت و انتقال در دفتر</small></div>
        </div>
        {detail && <div className="sheet-backdrop" onClick={() => setDetail(null)} role="presentation">
            <div className="sheet sim-detail-sheet" role="dialog" aria-modal="true" aria-label={`جزئیات شماره ${detail.number}`} onClick={(event) => event.stopPropagation()}>
                <div className="sheet-handle" aria-hidden="true" />
                <header><b className="sim-detail-number" dir="ltr">{detail.number}</b><span className="sim-detail-meta">{operatorLabel[detail.operator]} · {categoryLabel[detail.category]}</span></header>
                <div className="sim-detail-price">{money(detail.price)}</div>
                <ul className="sim-detail-points">
                    <li><Clock3 size={15} /> رزرو آنلاین تا {config?.reservationHours ?? 48} ساعت</li>
                    <li><Building2 size={15} /> پرداخت و امضای مدارک فقط در دفتر مجموعه</li>
                    <li><ShieldCheck size={15} /> انتقال مالیت پس از احراز هویت حضوری نهایی می‌شود</li>
                </ul>
                {me.data?.customer ? (
                    <button type="button" className="sim-primary-btn" disabled={reserve.isPending} onClick={() => reserve.mutate(detail.id)}>
                        {reserve.isPending ? <Loader2 size={16} className="spin" /> : <BadgeCheck size={16} />}
                        {reserve.isPending ? 'در حال ثبت رزرو…' : 'رزرو این شماره'}
                    </button>
                ) : (
                    <Link to="/shop/account/login" className="sim-primary-btn">برای رزرو وارد حساب شوید <ArrowLeft size={15} /></Link>
                )}
                {reserve.error && <div className="sim-error">{(reserve.error as Error).message}</div>}
                <button type="button" className="sheet-close" onClick={() => setDetail(null)} aria-label="بستن"><X size={17} /></button>
            </div>
        </div>}
    </div>;
}

export function SimTransfersPage() {
    const qc = useQueryClient();
    const me = useQuery({ queryKey: ['customer-me'], queryFn: () => api.get<{ customer: { id: string; name: string; phone: string } }>('/customer-auth/me'), retry: false });
    const myRequests = useQuery({
        queryKey: ['my-sim-requests'],
        queryFn: () => api.get<{ items: SimTransferSummary[] }>('/my-sim-requests'),
        enabled: !!me.data?.customer,
    });
    const [form, setForm] = useState({ requestType: 'PURCHASE' as 'PURCHASE' | 'TRANSFER', requesterName: '', requesterPhone: '', receiverName: '', receiverNationalId: '', note: '', cardNumber: '' });
    const [submitted, setSubmitted] = useState<{ referenceNo: string } | null>(null);
    const [trackForm, setTrackForm] = useState({ referenceNo: '', phone: '' });
    const [trackResult, setTrackResult] = useState<Record<string, unknown> | null>(null);
    const [trackError, setTrackError] = useState('');

    const submit = useMutation({
        mutationFn: () => api.post<{ referenceNo: string; officeNotice: string }>('/sim/requests', {
            requestType: form.requestType,
            requesterName: form.requesterName,
            requesterPhone: form.requesterPhone,
            receiverName: form.requestType === 'TRANSFER' ? form.receiverName : undefined,
            receiverNationalId: form.requestType === 'TRANSFER' ? form.receiverNationalId : undefined,
            note: form.note || undefined,
        }),
        onSuccess: async (result) => {
            setSubmitted(result);
            setForm((previous) => ({ ...previous, note: '' }));
            await qc.invalidateQueries({ queryKey: ['my-sim-requests'] });
        },
    });
    const track = useMutation({
        mutationFn: () => api.post<{ request: Record<string, unknown> }>('/sim/track', trackForm),
        onSuccess: (result) => { setTrackResult(result.request); setTrackError(''); },
        onError: (error) => { setTrackResult(null); setTrackError((error as Error).message); },
    });

    return <div className="sim-page sim-transfer-page af-module-page af-module-page--sim">
        <header className="af-module-page-heading"><div><span>خدمات سیم‌کارت</span><h1>ثبت درخواست و پیگیری</h1></div><Link to="/sim"><SimIcon size={17}/> بازگشت به شماره‌ها</Link></header>

        <div className="sim-two-col">
            <section className="sim-panel">
                <h2><SimIcon size={17} /> ثبت درخواست جدید</h2>
                {submitted && <div className="sim-success" role="status"><CheckCircle2 size={16} /> درخواست با شناسه <b dir="ltr">{submitted.referenceNo}</b> ثبت شد. برای تکمیل، به دفتر مجموعه مراجعه کنید.</div>}
                <form className="af-form" onSubmit={(event) => { event.preventDefault(); if (form.requesterName && form.requesterPhone) submit.mutate(); }}>
                    <div className="af-form-grid">
                        <label className="af-field"><span>نوع درخواست</span>
                            <div className="sim-segment" role="group" aria-label="نوع درخواست">
                                <button type="button" className={form.requestType === 'PURCHASE' ? 'active' : ''} aria-pressed={form.requestType === 'PURCHASE'} onClick={() => setForm({ ...form, requestType: 'PURCHASE' })}>خرید شماره</button>
                                <button type="button" className={form.requestType === 'TRANSFER' ? 'active' : ''} aria-pressed={form.requestType === 'TRANSFER'} onClick={() => setForm({ ...form, requestType: 'TRANSFER' })}>انتقال مالیت</button>
                            </div>
                        </label>
                        <label className="af-field"><span>نام درخواست‌دهنده <b aria-hidden="true">*</b></span><input className="af-input" required minLength={2} maxLength={80} value={form.requesterName} onChange={(event) => setForm({ ...form, requesterName: event.target.value })} placeholder="نام و نام خانوادگی" /></label>
                        <label className="af-field"><span>شماره تماس <b aria-hidden="true">*</b></span><input className="af-input" required minLength={10} inputMode="tel" dir="ltr" value={form.requesterPhone} onChange={(event) => setForm({ ...form, requesterPhone: event.target.value })} placeholder="09121234567" /></label>
                        {form.requestType === 'TRANSFER' && <>
                            <label className="af-field"><span>نام مالک جدید <b aria-hidden="true">*</b></span><input className="af-input" required minLength={2} maxLength={80} value={form.receiverName} onChange={(event) => setForm({ ...form, receiverName: event.target.value })} placeholder="نام مالک جدید" /></label>
                            <label className="af-field"><span>کد ملی مالک جدید</span><input className="af-input" inputMode="numeric" dir="ltr" maxLength={10} value={form.receiverNationalId} onChange={(event) => setForm({ ...form, receiverNationalId: event.target.value })} placeholder="کد ملی ۱۰ رقمی" /></label>
                        </>}
                        <label className="af-field af-field--wide"><span>توضیحات</span><textarea className="af-input af-textarea" value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} rows={3} maxLength={600} placeholder="شماره موردنظر یا نکات مورد نیاز" /></label>
                    </div>
                    <div className="af-form-actions">
                        <button type="submit" className="sim-primary-btn" disabled={submit.isPending || !form.requesterName || !form.requesterPhone}>
                            {submit.isPending ? <Loader2 size={16} className="spin" /> : <ArrowUpLeft size={16} />} ثبت درخواست
                        </button>
                    </div>
                    {submit.error && <div className="sim-error" role="alert">{(submit.error as Error).message}</div>}
                </form>
                {me.data?.customer && myRequests.data?.items.length ? (
                    <div className="sim-my-requests">
                        <h3>درخواست‌های من</h3>
                        {myRequests.data.items.map((request) => (
                            <div key={request.referenceNo} className="sim-request-row">
                                <b dir="ltr">{request.referenceNo}</b>
                                <span>{request.requestType === 'TRANSFER' ? 'انتقال مالیت' : 'خرید'}</span>
                                <span className="sim-request-date">{shortDate(request.createdAt)}</span>
                            </div>
                        ))}
                    </div>
                ) : null}
            </section>

            <section className="sim-panel">
                <h2><Search size={17} /> پیگیری درخواست</h2>
                <form className="af-form" onSubmit={(event) => { event.preventDefault(); if (trackForm.referenceNo && trackForm.phone) track.mutate(); }}>
                    <div className="af-form-grid">
                        <label className="af-field"><span>شناسه پیگیری <b aria-hidden="true">*</b></span><input className="af-input" required dir="ltr" value={trackForm.referenceNo} onChange={(event) => setTrackForm({ ...trackForm, referenceNo: event.target.value })} placeholder="SIM-XXXX" /></label>
                        <label className="af-field"><span>شماره تماس <b aria-hidden="true">*</b></span><input className="af-input" required minLength={10} inputMode="tel" dir="ltr" value={trackForm.phone} onChange={(event) => setTrackForm({ ...trackForm, phone: event.target.value })} placeholder="09121234567" /></label>
                    </div>
                    <div className="af-form-actions">
                        <button type="submit" className="sim-secondary-btn" disabled={track.isPending || !trackForm.referenceNo || !trackForm.phone}>
                            {track.isPending ? <Loader2 size={15} className="spin" /> : <Search size={15} />} پیگیری
                        </button>
                    </div>
                    {trackError && <div className="sim-error" role="alert">{trackError}</div>}
                    {trackResult && <div className="sim-track-result">
                        <b>وضعیت: {String(trackResult.statusLabel ?? trackResult.status)}</b>
                        <span>شناسه: <i dir="ltr">{String(trackResult.referenceNo)}</i></span>
                        <span>آخرین به‌روزرسانی: {shortDate(String(trackResult.updatedAt))}</span>
                        {trackResult.adminNote ? <span>یادداشت کارشناس: {String(trackResult.adminNote)}</span> : null}
                        {trackResult.finalizedAt ? <span className="sim-track-done"><CheckCircle2 size={14} /> در دفتر تکمیل شد: {shortDate(String(trackResult.finalizedAt))}</span> : null}
                    </div>}
                </form>
            </section>
        </div>


    </div>;
}

export function setSimCsrf(value: string) { setCsrf(value); }
