import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ShieldCheck, UserCheck, UserX } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { useUIStore } from '../../stores/ui-store';

type AccountRequest = { id: string; email: string; requestedAt: string; customerId: string; customerName: string; phone: string };

export function CustomerAccountRequestsPanel() {
  const client = useQueryClient();
  const notify = useUIStore((state) => state.notify);
  const query = useQuery({ queryKey: ['customer-account-requests'], queryFn: () => api.get<{ items: AccountRequest[] }>('/customer-account-requests') });
  const mutation = useMutation({
    mutationFn: ({ id, approved }: { id: string; approved: boolean }) => api.patch(`/customer-account-requests/${id}/approval`, { approved }),
    onSuccess: async (_data, variables) => { notify(variables.approved ? 'اتصال حساب به سابقه مشتری تأیید شد.' : 'درخواست اتصال رد شد.'); await client.invalidateQueries({ queryKey: ['customer-account-requests'] }); },
    onError: (error) => notify(error instanceof Error ? error.message : 'بررسی درخواست انجام نشد.', 'error'),
  });
  return <section className="ax-surface-card ax-settings-panel ax-customer-account-requests-panel">
    <div className="ax-section-title-row"><div><span className="ax-eyebrow">حفظ حریم خصوصی مشتریان</span><h2>درخواست‌های اتصال سوابق</h2><p className="ax-muted-copy">مشتریانی که شماره آن‌ها در پرونده‌های قبلی ثبت شده، برای اتصال حساب درخواست می‌فرستند.</p></div><span className="ax-reviews-admin-icon"><ShieldCheck size={21}/></span></div>
    <div className="ax-notice-panel"><ShieldCheck size={18}/><p>پیش از تأیید، مالکیت شماره همراه و هویت مشتری را از راه قابل اطمینان بررسی کنید. تأیید این درخواست دسترسی حساب به سابقه تعمیرهای مرتبط با آن شماره را فعال می‌کند.</p></div>
    {query.isLoading ? <div className="ax-skeleton-list"><i className="ax-skeleton-row"/><i className="ax-skeleton-row"/></div> : query.data?.items.length ? <div className="ax-admin-review-list">{query.data.items.map((item) => <article className="ax-admin-review-card" key={item.id}><header><div><b>{item.customerName}</b><small>{item.phone} · {item.email}</small></div><time>{formatDate(item.requestedAt)}</time></header><div className="ax-account-request-note">شناسه پرونده مشتری: <bdi dir="ltr">{item.customerId}</bdi></div><footer><button className="ax-button ax-button--primary ax-button--small" disabled={mutation.isPending} onClick={() => mutation.mutate({ id: item.id, approved: true })}><UserCheck size={15}/> تأیید پس از احراز هویت</button><button className="ax-button ax-button--secondary ax-button--small" disabled={mutation.isPending} onClick={() => mutation.mutate({ id: item.id, approved: false })}><UserX size={15}/> رد درخواست</button></footer></article>)}</div> : <EmptyState icon={<Check size={25}/>} title="درخواست اتصالی در انتظار نیست" description="اگر مشتری با شماره‌ای دارای سابقه ثبت‌نام کند، درخواست او در این بخش ظاهر می‌شود."/>}
  </section>;
}
