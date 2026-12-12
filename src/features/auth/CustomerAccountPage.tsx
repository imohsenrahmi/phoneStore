import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, ClipboardList, LogOut, MessageSquareText, PackageCheck, Smartphone, Star } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { StatusBadge } from '../../components/StatusBadge';
import { Field, Textarea } from '../../components/Field';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { CustomerTicket, TicketStatus } from '../../lib/types';
import { formatDate } from '../../lib/format';
import { useUIStore } from '../../stores/ui-store';

type CustomerRequests = { items: CustomerTicket[]; pending: Array<{ referenceNo: string; status: string; brand: string; model: string; fault: string; createdAt: string }> };

export function CustomerAccountPage() {
  const { customer, logoutCustomer } = useAuth();
  const [rating, setRating] = useState<Record<string, number>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const navigate = useNavigate();
  const client = useQueryClient();
  const notify = useUIStore((state) => state.notify);
  const query = useQuery({ queryKey: ['customer-tickets'], queryFn: () => api.get<CustomerRequests>('/customer-auth/tickets') });
  const reviewMutation = useMutation({
    mutationFn: ({ ticketId, value }: { ticketId: string; value: { rating: number; comment: string } }) => api.post(`/customer-auth/tickets/${ticketId}/review`, value),
    onSuccess: async () => { notify('نظر شما ثبت شد و پس از بررسی مدیریت نمایش داده می‌شود.'); await client.invalidateQueries({ queryKey: ['customer-tickets'] }); },
    onError: (error) => notify(error instanceof Error ? error.message : 'ثبت نظر انجام نشد.', 'error'),
  });
  async function signOut() { try { await logoutCustomer(); navigate('/repair', { replace: true }); } catch { notify('خروج از حساب انجام نشد.', 'error'); } }
  const items = query.data?.items ?? [];
  const delivered = items.filter((ticket) => ticket.status === 'DELIVERED').length;
  return <div className="ax-customer-account-page">
    <header className="ax-customer-account-welcome"><div><span className="ax-section-overline">فضای شخصی مشتری</span><h1>سلام {customer?.name}،<br/><em>وضعیت دستگاه‌هایتان اینجاست.</em></h1><p>درخواست‌های ثبت‌شده و پرونده‌های تعمیر خود را از یکجا دنبال کنید.</p></div><button className="ax-button ax-button--secondary" onClick={signOut}><LogOut size={16}/> خروج</button></header>
    <div className="ax-customer-account-stats"><article><span><ClipboardList size={19}/></span><b>{query.isLoading ? '—' : items.length + (query.data?.pending.length ?? 0)}</b><small>کل درخواست‌ها</small></article><article><span><PackageCheck size={19}/></span><b>{query.isLoading ? '—' : delivered}</b><small>دستگاه تحویل‌شده</small></article><article><span><MessageSquareText size={19}/></span><b>{query.isLoading ? '—' : items.filter((ticket) => ticket.reviewStatus === 'PENDING').length}</b><small>نظر در انتظار بررسی</small></article></div>
    <section className="ax-customer-account-section"><div className="ax-customer-account-heading"><div><span className="ax-section-overline">درخواست‌های شما</span><h2>پرونده‌های تعمیر</h2></div><Link to="/repair/booking" className="ax-button ax-button--primary ax-button--small">ثبت درخواست جدید <ArrowLeft size={15}/></Link></div>
      {query.isLoading ? <div className="ax-customer-ticket-skeleton"><i/><i/></div> : items.length ? <div className="ax-customer-ticket-list">{items.map((ticket) => <article className="ax-customer-ticket-card" key={ticket.id}>
        <div className="ax-customer-ticket-card__main"><div className="ax-customer-ticket-card__device"><span className="ax-customer-ticket-device-icon"><Smartphone size={24}/></span><div><b>{ticket.brand} · {ticket.model}</b><small dir="ltr">{ticket.ticketNo}</small><small>{ticket.fault}</small></div></div><div className="ax-customer-ticket-card__meta"><StatusBadge status={ticket.status as TicketStatus}/><small>ثبت: {formatDate(ticket.receivedAt)}</small></div></div>
        {ticket.status === 'DELIVERED' && !ticket.reviewStatus && <ReviewComposer rating={rating[ticket.id] ?? 5} comment={comments[ticket.id] ?? ''} busy={reviewMutation.isPending} onRating={(value) => setRating((old) => ({ ...old, [ticket.id]: value }))} onComment={(value) => setComments((old) => ({ ...old, [ticket.id]: value }))} onSubmit={(event) => { event.preventDefault(); reviewMutation.mutate({ ticketId: ticket.id, value: { rating: rating[ticket.id] ?? 5, comment: comments[ticket.id] ?? '' } }); }}/>} 
        {ticket.reviewStatus === 'PENDING' && <div className="ax-customer-review-state"><CheckCircle2 size={17}/> نظر شما ثبت شده و در انتظار بررسی مدیریت است.</div>}
        {ticket.reviewStatus === 'PUBLISHED' && <div className="ax-customer-review-state ax-is-published"><CheckCircle2 size={17}/> نظر شما منتشر شده است. ممنون از همراهی‌تان.</div>}
        {ticket.reviewStatus === 'HIDDEN' && <div className="ax-customer-review-state">نظر شما دریافت شده است. برای پیگیری با فروشگاه تماس بگیرید.</div>}
      </article>)}</div> : <EmptyState icon={<ClipboardList size={26}/>} title="هنوز پرونده‌ای در حساب شما نیست" description="می‌توانید اولین درخواست بررسی دستگاه را از طریق فرم آنلاین ثبت کنید." action={<Link className="ax-button ax-button--primary" to="/repair/booking">ثبت درخواست تعمیر</Link>}/>}
    </section>
    {Boolean(query.data?.pending.length) && <section className="ax-customer-account-section"><div className="ax-customer-account-heading"><div><span className="ax-section-overline">درخواست‌های اولیه</span><h2>در انتظار بررسی پذیرش</h2></div></div><div className="ax-customer-pending-list">{query.data?.pending.map((item) => <article key={item.referenceNo}><div><b>{item.brand} · {item.model}</b><small dir="ltr">{item.referenceNo}</small><small>{item.fault}</small></div><span>در انتظار بررسی</span></article>)}</div></section>}
  </div>;
}

function ReviewComposer({ rating, comment, busy, onRating, onComment, onSubmit }: { rating: number; comment: string; busy: boolean; onRating: (value: number) => void; onComment: (value: string) => void; onSubmit: (event: FormEvent) => void }) {
  return <form className="ax-customer-review-composer" onSubmit={onSubmit}>
    <div className="ax-customer-review-composer__intro"><span><Star size={18}/></span><div><b>درباره تجربه تعمیرتان بنویسید</b><small>این امکان پس از تحویل دستگاه فعال می‌شود. نظر شما پیش از انتشار بررسی خواهد شد.</small></div></div>
    <div className="ax-customer-rating-picker" role="group" aria-label="امتیاز شما">{[1,2,3,4,5].map((value) => <button key={value} type="button" onClick={() => onRating(value)} aria-label={`${value} از ۵`} aria-pressed={rating === value} className={value <= rating ? 'ax-is-active' : ''}><Star size={22} fill="currentColor"/></button>)}</div>
    <Field label="نظر شما"><Textarea required minLength={12} maxLength={1200} rows={3} value={comment} onChange={(event) => onComment(event.target.value)} placeholder="از روند بررسی، هماهنگی و نتیجه تعمیر برای ما بنویسید…"/></Field>
    <button className="ax-button ax-button--primary ax-button--small" disabled={busy || comment.trim().length < 12}>{busy ? 'در حال ثبت…' : 'ارسال نظر برای بررسی'} <ArrowLeft size={15}/></button>
  </form>;
}
