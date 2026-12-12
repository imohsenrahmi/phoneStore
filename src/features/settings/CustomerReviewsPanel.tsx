import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Eye, EyeOff, MessageSquareQuote, Star } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { useUIStore } from '../../stores/ui-store';

type ReviewItem = { id: string; rating: number; comment: string; status: 'PENDING' | 'PUBLISHED' | 'HIDDEN'; createdAt: string; customerName: string; customerPhone: string; ticketNo: string; brand: string; model: string };

export function CustomerReviewsPanel() {
  const [status, setStatus] = useState<'PENDING' | 'PUBLISHED' | 'HIDDEN'>('PENDING');
  const notify = useUIStore((state) => state.notify);
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['admin-reviews', status], queryFn: () => api.get<{ items: ReviewItem[] }>(`/reviews?status=${status}`) });
  const mutation = useMutation({
    mutationFn: ({ id, next }: { id: string; next: 'PUBLISHED' | 'HIDDEN' }) => api.patch(`/reviews/${id}/moderation`, { status: next }),
    onSuccess: async (_result, variables) => { notify(variables.next === 'PUBLISHED' ? 'نظر در صفحه عمومی منتشر شد.' : 'نظر از صفحه عمومی پنهان شد.'); await client.invalidateQueries({ queryKey: ['admin-reviews'] }); await client.invalidateQueries({ queryKey: ['public-reviews'] }); },
    onError: (error) => notify(error instanceof Error ? error.message : 'تغییر وضعیت نظر انجام نشد.', 'error'),
  });
  return <section className="ax-surface-card ax-settings-panel ax-reviews-admin-panel">
    <div className="ax-section-title-row"><div><span className="ax-eyebrow">صدای مشتریان</span><h2>مدیریت نظرها</h2><p className="ax-muted-copy">نظرهای ثبت‌شده بعد از تحویل دستگاه را بررسی و منتشر کنید.</p></div><span className="ax-reviews-admin-icon"><MessageSquareQuote size={21}/></span></div>
    <div className="ax-filter-chips"><button className={`ax-filter-chip${status === 'PENDING' ? ' ax-is-active' : ''}`} onClick={() => setStatus('PENDING')}>در انتظار بررسی</button><button className={`ax-filter-chip${status === 'PUBLISHED' ? ' ax-is-active' : ''}`} onClick={() => setStatus('PUBLISHED')}>منتشرشده</button><button className={`ax-filter-chip${status === 'HIDDEN' ? ' ax-is-active' : ''}`} onClick={() => setStatus('HIDDEN')}>پنهان‌شده</button></div>
    {query.isLoading ? <div className="ax-skeleton-list"><i className="ax-skeleton-row"/><i className="ax-skeleton-row"/></div> : query.data?.items.length ? <div className="ax-admin-review-list">{query.data.items.map((review) => <article className="ax-admin-review-card" key={review.id}>
      <header><div><b>{review.customerName}</b><small>{review.customerPhone} · {review.brand} {review.model} · <bdi dir="ltr">{review.ticketNo}</bdi></small></div><time>{formatDate(review.createdAt)}</time></header>
      <div className="ax-admin-review-stars">{[1,2,3,4,5].map((value) => <Star key={value} size={15} fill={value <= review.rating ? 'currentColor' : 'none'}/>)}</div>
      <p>{review.comment}</p>
      <footer>{review.status === 'PENDING' ? <><button className="ax-button ax-button--primary ax-button--small" disabled={mutation.isPending} onClick={() => mutation.mutate({ id: review.id, next: 'PUBLISHED' })}><Check size={15}/> انتشار در سایت</button><button className="ax-button ax-button--secondary ax-button--small" disabled={mutation.isPending} onClick={() => mutation.mutate({ id: review.id, next: 'HIDDEN' })}><EyeOff size={15}/> رد انتشار</button></> : review.status === 'PUBLISHED' ? <button className="ax-button ax-button--secondary ax-button--small" disabled={mutation.isPending} onClick={() => mutation.mutate({ id: review.id, next: 'HIDDEN' })}><EyeOff size={15}/> پنهان‌کردن</button> : <button className="ax-button ax-button--secondary ax-button--small" disabled={mutation.isPending} onClick={() => mutation.mutate({ id: review.id, next: 'PUBLISHED' })}><Eye size={15}/> انتشار مجدد</button>}</footer>
    </article>)}</div> : <EmptyState icon={<MessageSquareQuote size={25}/>} title="نظری در این فهرست نیست" description={status === 'PENDING' ? 'پس از تحویل تعمیرها، نظر مشتریان برای تأیید در این بخش نمایش داده می‌شود.' : 'در این وضعیت نظری ثبت نشده است.'}/>}
  </section>;
}
