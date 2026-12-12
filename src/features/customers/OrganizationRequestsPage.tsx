import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, CheckCircle2, Clock3 } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { api } from '../../lib/api';
import { formatDate, formatNumber } from '../../lib/format';
import type { ApiList } from '../../lib/types';
import { useUIStore } from '../../stores/ui-store';

type OrganizationRequest = {
  id: string;
  referenceNo: string;
  organizationName: string;
  contactName: string;
  phone: string;
  quantityBand: '1_5' | '6_20' | '21_50' | 'OVER_50';
  notes?: string;
  status: 'NEW' | 'CONTACTED' | 'CLOSED';
  createdAt: string;
};

const quantityLabels: Record<OrganizationRequest['quantityBand'], string> = {
  '1_5': '۱ تا ۵ دستگاه',
  '6_20': '۶ تا ۲۰ دستگاه',
  '21_50': '۲۱ تا ۵۰ دستگاه',
  OVER_50: 'بیش از ۵۰ دستگاه',
};
const statusLabels: Record<OrganizationRequest['status'], string> = {
  NEW: 'جدید', CONTACTED: 'تماس گرفته شد', CLOSED: 'بسته‌شده',
};

export function OrganizationRequestsPage() {
  const client = useQueryClient();
  const notify = useUIStore((state) => state.notify);
  const { data, isLoading } = useQuery({ queryKey: ['organization-requests'], queryFn: () => api.get<ApiList<OrganizationRequest>>('/organization-requests') });
  const update = useMutation({
    mutationFn: ({ id, status }: { id: string; status: OrganizationRequest['status'] }) => api.patch(`/organization-requests/${id}/status`, { status }),
    onSuccess: async () => { notify('وضعیت درخواست همکاری به‌روزرسانی شد.'); await client.invalidateQueries({ queryKey: ['organization-requests'] }); },
    onError: (error) => notify(error instanceof Error ? error.message : 'به‌روزرسانی درخواست ناموفق بود.', 'error'),
  });
  const items = data?.items ?? [];
  return <div className="ax-page-container">
    <PageHeader eyebrow="ارتباط با سازمان‌ها" title="درخواست‌های همکاری" description="درخواست‌های دریافت‌شده از سازمان‌ها را بررسی و پیگیری کنید." />
    <div className="ax-finance-summary"><div><span>کل درخواست‌ها</span><b>{formatNumber(items.length)}</b></div><div><span>جدید</span><b>{formatNumber(items.filter((item) => item.status === 'NEW').length)}</b></div><div><span>در حال پیگیری</span><b>{formatNumber(items.filter((item) => item.status === 'CONTACTED').length)}</b></div></div>
    <section className="ax-surface-card ax-list-surface">
      {isLoading ? <div className="ax-skeleton-list"><div className="ax-skeleton-row"/><div className="ax-skeleton-row"/></div> : items.length ? <div className="ax-organization-request-list">{items.map((item) => <article className="ax-organization-request-row" key={item.id}>
        <span className="ax-invoice-icon"><Building2 size={19}/></span>
        <div className="ax-invoice-row__main"><b>{item.organizationName}</b><small>{item.contactName} · <a href={`tel:${item.phone}`} dir="ltr">{item.phone}</a></small><small><bdi dir="ltr">{item.referenceNo}</bdi> · {formatDate(item.createdAt)}</small>{item.notes && <p>{item.notes}</p>}</div>
        <div className="ax-invoice-row__amount"><b>{quantityLabels[item.quantityBand]}</b><span className={`ax-connection-pill${item.status === 'CLOSED' ? '' : ' ax-is-connected'}`}>{statusLabels[item.status]}</span></div>
        {item.status !== 'CLOSED' && <div className="ax-invoice-row__actions"><a className="ax-button ax-button--secondary ax-button--small" href={`tel:${item.phone}`}><Clock3 size={15}/>تماس</a>{item.status === 'NEW' ? <button className="ax-button ax-button--primary ax-button--small" disabled={update.isPending} onClick={() => update.mutate({ id: item.id, status: 'CONTACTED' })}>ثبت تماس</button> : <button className="ax-button ax-button--secondary ax-button--small" disabled={update.isPending} onClick={() => update.mutate({ id: item.id, status: 'CLOSED' })}><CheckCircle2 size={15}/>بستن درخواست</button>}</div>}
      </article>)}</div> : <EmptyState icon={<Building2 size={25}/>} title="درخواست همکاری ثبت نشده" description="درخواست‌های جدید سازمانی از طریق صفحه خدمات سازمانی در این بخش نمایش داده می‌شوند."/>}
    </section>
  </div>;
}
