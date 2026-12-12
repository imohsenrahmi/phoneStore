import { useState, type FormEvent, useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock3, Smartphone } from 'lucide-react';
import { Field, Input } from '../../components/Field';
import { PageHeader } from '../../components/PageHeader';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { useUIStore } from '../../stores/ui-store';
import type { TicketStatus } from '../../lib/types';

interface TrackedTicket { ticketNo: string; status: TicketStatus|'PENDING'|'ACCEPTED'|'DECLINED'; statusLabel?: string; receivedAt: string; updatedAt?: string; deliveredAt?: string; brand:string; model:string; fault:string; }
const labels:Record<string,string>={RECEIVED:'دریافت‌شده',DIAGNOSING:'در حال عیب‌یابی',AWAITING_PARTS:'منتظر قطعه',IN_REPAIR:'در حال تعمیر',READY:'آماده تحویل',DELIVERED:'تحویل‌شده',CANCELED:'لغوشده',PENDING:'در انتظار پذیرش',ACCEPTED:'پذیرفته‌شده',DECLINED:'پذیرفته‌نشده'};
export function CustomerTrackPage() {
  const [params]=useSearchParams();const notify=useUIStore((s)=>s.notify);const [ticketNo,setTicketNo]=useState(params.get('reference')??'');const [phone,setPhone]=useState('');
  const mutation=useMutation({mutationFn:()=>api.post<{ticket:TrackedTicket}>('/public/track',{ticketNo,phone}),onError:(e)=>notify(e instanceof Error?e.message:'درخواست پیدا نشد.','error')});
  useEffect(()=>{if(params.get('reference'))setTicketNo(params.get('reference')!);},[params]);
  const status=mutation.data?.ticket.status;
  return <div className="ax-page-container ax-public-track-page"><PageHeader eyebrow="پیگیری آنلاین" title="وضعیت درخواست خود را پیگیری کنید" description="شناسه پیگیری و شماره موبایلی را وارد کنید که هنگام ثبت درخواست ثبت کرده‌اید."/>
    <section className="ax-surface-card ax-track-card"><form className="ax-form-stack" onSubmit={(e:FormEvent)=>{e.preventDefault();mutation.mutate();}}><Field label="شناسه پیگیری"><Input required dir="ltr" value={ticketNo} onChange={(e)=>setTicketNo(e.target.value.toUpperCase())} placeholder="REQ-XXXXXXXX"/></Field><Field label="شماره موبایل ثبت‌شده"><Input required dir="ltr" inputMode="tel" value={phone} onChange={(e)=>setPhone(e.target.value)} placeholder="09xxxxxxxxx"/></Field><button className="ax-button ax-button--primary" disabled={mutation.isPending}>{mutation.isPending?'در حال بررسی…':'پیگیری درخواست'} <ArrowLeft size={17}/></button></form></section>
    {mutation.data&&<section className="ax-surface-card ax-track-result"><div className="ax-track-result__head"><span><CheckCircle2 size={21}/></span><div><span className="ax-eyebrow">نتیجه پیگیری</span><h2><bdi dir="ltr">{mutation.data.ticket.ticketNo}</bdi></h2></div><strong className={`ax-status-badge ax-status-badge--${status?.toLowerCase()}`}>{mutation.data.ticket.statusLabel??labels[status??'']}</strong></div><div className="ax-track-device"><Smartphone size={20}/><div><b>{mutation.data.ticket.brand} {mutation.data.ticket.model}</b><small>{mutation.data.ticket.fault}</small></div></div><div className="ax-track-meta"><span>تاریخ ثبت</span><b>{formatDate(mutation.data.ticket.receivedAt)}</b>{mutation.data.ticket.updatedAt&&<><span>آخرین به‌روزرسانی</span><b>{formatDate(mutation.data.ticket.updatedAt)}</b></>}</div><div className="ax-track-status-note"><Clock3 size={18}/><p>{status==='PENDING'?'درخواست شما به تعمیرگاه ارسال شده و در انتظار بررسی پذیرش است.':status==='READY'?'دستگاه آماده تحویل است؛ برای هماهنگی با تعمیرگاه در تماس باشید.':status==='DELIVERED'?'دستگاه به مشتری تحویل شده است.':status==='CANCELED'?'این درخواست لغو شده است.':`وضعیت فعلی درخواست: ${mutation.data.ticket.statusLabel??labels[status??'']}`}</p></div></section>}
    <p className="ax-public-privacy-note">برای حفاظت از اطلاعات مشتریان، این صفحه فقط وضعیت کلی درخواست را نمایش می‌دهد و اطلاعات مالی یا شخصی دیگری در دسترس قرار نمی‌دهد.</p>
  </div>;
}
