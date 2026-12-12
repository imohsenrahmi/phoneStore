/** Full-screen, data-driven product search for the storefront. */
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Clock3, Search, Sparkles, X, Layers3 } from 'lucide-react';
import { api } from '../lib/api';
import { ProductCard } from '../components/ProductCard';
import { BusinessLogo } from '../../components/public/BusinessLogo';
import type { Category, Product } from '../lib/types';

type SearchBootstrap = {
  profile?: { name?: string; description?: string };
  categories?: Category[];
  featured?: Product[];
};

const HISTORY_KEY = 'store-search-history';
function readHistory(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]') as unknown;
    return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string').slice(0, 8) : [];
  } catch { return []; }
}

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const initial = params.get('q') ?? '';
  const [term, setTerm] = useState(initial);
  const [history, setHistory] = useState<string[]>(readHistory);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => { setTerm(params.get('q') ?? ''); }, [params]);

  const bootstrap = useQuery({
    queryKey: ['store-bootstrap'],
    queryFn: () => api.get<SearchBootstrap>('/store/bootstrap'),
    staleTime: 60_000,
  });
  const categoriesQuery = useQuery({
    queryKey: ['store-categories'],
    queryFn: () => api.get<{ items: Category[] }>('/store/categories'),
    staleTime: 60_000,
  });
  const products = useQuery({
    queryKey: ['search', term.trim()],
    queryFn: () => api.get<{ items: Product[] }>(`/store/products?q=${encodeURIComponent(term.trim())}`),
    enabled: term.trim().length >= 2,
  });
  const results = products.data?.items ?? [];
  const categories = categoriesQuery.data?.items ?? bootstrap.data?.categories ?? [];
  const featured = (bootstrap.data?.featured ?? []).filter((item) => item.active !== false).slice(0, 4);
  const storeName = bootstrap.data?.profile?.name?.trim() ?? '';

  const saveHistory = (value: string) => {
    const next = [value, ...readHistory().filter((entry) => entry !== value)].slice(0, 8);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    setHistory(next);
  };
  const commit = (value: string) => {
    const clean = value.trim();
    if (clean.length < 2) return;
    setTerm(clean);
    saveHistory(clean);
    setParams({ q: clean }, { replace: true });
  };

  return <main className="search-screen af-search-screen" role="search" aria-label="جست‌وجوی محصولات" dir="rtl">
    <header className="search-screen-header af-search-header">
      <button type="button" className="icon-btn" aria-label="بازگشت" onClick={() => navigate(-1)}><ArrowLeft size={19} /></button>
      <div className="search-header-business"><BusinessLogo className="search-header-business__logo" iconSize={22}/><span>{storeName || 'جست‌وجوی محصولات'}<small>کالا را بر اساس نام، برند یا مدل پیدا کنید</small></span></div>
      <div className="search-input-wrap af-search-input-wrap"><Search size={17} />
        <input ref={inputRef} value={term} onChange={(event) => setTerm(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') commit(term); }} placeholder="نام، برند، مدل یا کد کالا…" enterKeyHint="search" />
        {term && <button type="button" aria-label="پاک‌کردن" onClick={() => { setTerm(''); setParams({}, { replace: true }); inputRef.current?.focus(); }}><X size={15} /></button>}
      </div>
      <button type="button" className="search-commit af-search-commit" onClick={() => commit(term)}>جست‌وجو</button>
    </header>

    <div className="search-screen-body af-search-body">
      {term.trim().length < 2 ? <>
        <section className="af-search-intro"><div><span className="af-search-overline"><Sparkles size={14}/> جست‌وجوی هوشمند</span><h1>چه محصولی دنبالش هستید؟</h1><p>نام یا مدل کالا را وارد کنید یا از دسته‌بندی‌های موجود شروع کنید.</p></div><div className="af-search-intro-icon"><Search size={32}/></div></section>
        {!!history.length && <section className="search-section af-search-panel"><div className="af-search-section-heading"><h2><Clock3 size={16}/> جست‌وجوهای اخیر</h2><button type="button" onClick={() => { localStorage.removeItem(HISTORY_KEY); setHistory([]); }}>پاک‌کردن سابقه</button></div><div className="search-chips">{history.map((entry) => <button key={entry} type="button" onClick={() => commit(entry)}>{entry}</button>)}</div></section>}
        {categories.length > 0 && <section className="search-section af-search-panel"><div className="af-search-section-heading"><h2><Layers3 size={16}/> دسته‌بندی‌های فروشگاه</h2><Link to="/shop/products">همه کالاها <ArrowLeft size={14}/></Link></div><div className="af-search-category-grid">{categories.map((category) => <Link key={category.id} to={`/shop/products?category=${encodeURIComponent(category.slug)}`}><span>{category.image ? <img src={category.image} alt="" loading="lazy"/> : <Layers3 size={20}/>}</span><b>{category.name}</b><ArrowLeft size={14}/></Link>)}</div></section>}
        {featured.length > 0 && <section className="search-section af-search-featured"><div className="af-search-section-heading"><h2><Sparkles size={16}/> محصولات منتخب</h2><Link to="/shop/products">مشاهده همه <ArrowLeft size={14}/></Link></div><div className="product-grid">{featured.map((product) => <ProductCard key={product.id} product={product}/>)}</div></section>}
        {bootstrap.isLoading && <div className="af-search-loading">در حال دریافت دسته‌بندی‌ها و محصولات…</div>}
      </> : <>
        <div className="af-search-results-heading"><div><span>نتایج جست‌وجو</span><h1>«{term.trim()}»</h1></div><span className="af-search-result-count">{products.isLoading ? 'در حال جست‌وجو…' : `${results.length.toLocaleString('fa-IR')} نتیجه`}</span></div>
        {products.isError && <div className="af-search-empty"><Search size={24}/><b>دریافت نتایج انجام نشد</b><p>ارتباط با فروشگاه را بررسی کنید و دوباره تلاش کنید.</p><button type="button" onClick={() => void products.refetch()}>تلاش مجدد</button></div>}
        {products.isLoading ? <div className="af-search-loading">در حال جست‌وجوی محصولات…</div> : results.length > 0 ? <div className="product-grid af-search-results-grid">{results.map((product) => <ProductCard key={product.id} product={product}/>)}</div> : !products.isError && <div className="af-search-empty"><Search size={26}/><b>محصولی با این مشخصات پیدا نشد</b><p>عبارت دیگری امتحان کنید یا دسته‌بندی‌های فروشگاه را بررسی کنید.</p><button type="button" onClick={() => { setTerm(''); setParams({}, { replace: true }); }}>جست‌وجوی تازه</button><Link to="/shop/products">مرور همه محصولات <ArrowLeft size={14}/></Link></div>}
      </>}
    </div>
  </main>;
}
