import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, BatteryCharging, Check, CheckCircle2, MapPin,
  PackageCheck, ScanSearch, ShieldCheck, Smartphone, Tablet, UserRound,
} from 'lucide-react';
import { Field, Input, Select, Textarea } from '../../components/Field';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { brandsFor, modelsFor, type DeviceType } from '../../lib/device-catalog';
import { isValidIranianMobile } from '../../lib/format';
import { useUIStore } from '../../stores/ui-store';

const deviceTypes: Array<{ value: DeviceType; label: string; icon: typeof Smartphone; hint: string }> = [
  { value: 'MOBILE', label: 'گوشی موبایل', icon: Smartphone, hint: 'آیفون و اندروید' },
  { value: 'TABLET', label: 'تبلت', icon: Tablet, hint: 'آیپد و تبلت‌های دیگر' },
];

const faultOptions = [
  'شکستگی نمایشگر یا اختلال لمس',
  'ضعف باتری یا مشکل شارژ',
  'ایراد دوربین، میکروفن یا بلندگو',
  'روشن نشدن یا خاموشی ناگهانی',
  'آسیب آب‌خوردگی یا رطوبت',
  'مشکل نرم‌افزاری یا کندی دستگاه',
  'سایر موارد',
];

const steps = [
  { title: 'دستگاه و مدل', short: 'دستگاه', detail: 'برند و مدل را مشخص کنید', icon: Smartphone },
  { title: 'شرح خرابی', short: 'خرابی', detail: 'ایراد دستگاه را توضیح دهید', icon: ScanSearch },
  { title: 'روش تحویل', short: 'تحویل', detail: 'روش تحویل را انتخاب کنید', icon: PackageCheck },
  { title: 'اطلاعات تماس', short: 'تماس', detail: 'اطلاعات را تأیید کنید', icon: UserRound },
];

type BookingValues = {
  name: string; phone: string; deviceType: DeviceType; brand: string; model: string; customBrand: string; customModel: string;
  imei: string; serialNumber: string; fault: string; description: string; deliveryMethod: 'COUNTER' | 'COURIER'; deliveryAddress: string; consent: boolean;
};

export function CustomerBookingPage() {
  const { customer } = useAuth();
  const [searchParams] = useSearchParams();
  const requestedDevice = searchParams.get('device');
  const initialDevice = deviceTypes.some(({ value }) => value === requestedDevice) ? requestedDevice as DeviceType : 'MOBILE';
  const requestedFault = searchParams.get('fault');
  const initialFault = faultOptions.includes(requestedFault ?? '') ? requestedFault ?? '' : '';
  const [step, setStep] = useState(0);
  const [result, setResult] = useState('');
  const notify = useUIStore((state) => state.notify);
  const [values, setValues] = useState<BookingValues>({ name: '', phone: '', deviceType: initialDevice, brand: brandsFor(initialDevice)[0]?.value ?? 'Other', model: '', customBrand: '', customModel: '', imei: '', serialNumber: '', fault: initialFault, description: '', deliveryMethod: 'COUNTER', deliveryAddress: '', consent: false });
  const brandOptions = useMemo(() => brandsFor(values.deviceType), [values.deviceType]);
  const modelOptions = useMemo(() => modelsFor(values.deviceType, values.brand), [values.deviceType, values.brand]);

  useEffect(() => {
    if (customer) setValues((current) => ({ ...current, name: customer.name, phone: customer.phone }));
  }, [customer]);

  function update<K extends keyof BookingValues>(key: K, value: BookingValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function changeDeviceType(deviceType: DeviceType) {
    const firstBrand = brandsFor(deviceType)[0]?.value ?? 'Other';
    setValues((current) => ({ ...current, deviceType, brand: firstBrand, model: '', customBrand: '', customModel: '' }));
  }

  const resolvedBrand = values.brand === 'Other' ? values.customBrand.trim() : values.brand;
  const resolvedModel = values.model === '__OTHER__' ? values.customModel.trim() : values.model;
  const selectedDevice = deviceTypes.find(({ value }) => value === values.deviceType)?.label ?? 'دستگاه';
  const selectedBrand = values.brand === 'Other' ? values.customBrand : brandOptions.find(({ value }) => value === values.brand)?.label ?? values.brand;
  const mutation = useMutation({
    mutationFn: () => api.post<{ referenceNo: string }>('/public/booking', {
      name: values.name, phone: values.phone, deviceType: values.deviceType, brand: resolvedBrand, model: resolvedModel,
      imei: values.imei, serialNumber: values.serialNumber, fault: values.fault, description: values.description,
      deliveryMethod: values.deliveryMethod, deliveryAddress: values.deliveryAddress, consent: values.consent,
    }),
    onSuccess: (data) => setResult(data.referenceNo),
    onError: (error) => notify(error instanceof Error ? error.message : 'ارسال درخواست ناموفق بود.', 'error'),
  });

  const canGo = step === 0
    ? Boolean(resolvedBrand && resolvedModel && (values.model !== '__OTHER__' || values.customModel.trim()))
    : step === 1 ? Boolean(values.fault.trim().length >= 3 && (values.fault !== 'سایر موارد' || values.description.trim().length >= 10))
      : step === 2 ? (values.deliveryMethod === 'COUNTER' || Boolean(values.deliveryAddress.trim().length >= 5))
        : Boolean(values.name.trim().length >= 2 && isValidIranianMobile(values.phone) && values.consent);

  if (result) return <div className="ax-booking-success">
    <div className="ax-booking-success__visual"><CheckCircle2 size={46}/><span>درخواست با موفقیت دریافت شد</span></div>
    <div className="ax-booking-success__copy"><span className="ax-booking-kicker">ثبت درخواست کامل شد</span><h1>درخواست شما ثبت شد.</h1><p>درخواست اولیه برای بررسی پذیرش به تعمیرگاه ارسال شد. ثبت درخواست به‌معنی پذیرش قطعی دستگاه یا آغاز تعمیر نیست؛ هزینه و شرایط پس از بررسی و با تأیید شما مشخص می‌شود.</p><div className="ax-booking-reference"><small>شناسه پیگیری شما</small><b dir="ltr">{result}</b></div><div className="ax-booking-success__actions"><Link className="ax-booking-primary" to={`/repair/track?reference=${result}`}>پیگیری درخواست <ArrowLeft size={17}/></Link><Link className="ax-booking-secondary" to="/repair">بازگشت به خانه</Link></div></div>
  </div>;

  return <div className="ax-booking-page ax-booking-page--form-only">
    <section className="ax-booking-workspace" aria-label="فرم ثبت درخواست تعمیر">
      <header className="ax-booking-workspace__heading"><div><span className="ax-booking-kicker">پذیرش آنلاین تعمیر</span><h1>درخواست بررسی دستگاه</h1><p>اطلاعات زیر را تکمیل کنید تا درخواست شما برای بررسی اولیه ثبت شود.</p></div></header>
      <div className="ax-booking-layout ax-booking-layout--single">
        <div className="ax-booking-form-panel">
          <div className="ax-booking-progress-nav" aria-label="مراحل ثبت درخواست">
            {steps.map(({ title, short }, index) => <div className={`ax-booking-progress-nav__item${step === index ? ' is-active' : ''}${step > index ? ' is-done' : ''}`} key={title} aria-current={step === index ? 'step' : undefined}><span>{step > index ? <Check size={14}/> : `۰${index + 1}`}</span><b>{short}</b></div>)}
          </div>
          <div className="ax-booking-form-panel__top"><div><span>مرحله ۰{step + 1} از ۰۴</span><h2>{steps[step].title}</h2></div><div className="ax-booking-progress-track"><span style={{ width: `${(step + 1) * 25}%` }}/></div></div>
          <form className="ax-booking-form" onSubmit={(event: FormEvent) => { event.preventDefault(); if (step < 3) setStep(step + 1); else mutation.mutate(); }}>
            {step === 0 && <div className="ax-booking-stage">
              <div className="ax-booking-stage__intro"><span className="ax-booking-stage__icon"><Smartphone size={21}/></span><div><h3>دستگاه خود را انتخاب کنید</h3><p>با انتخاب نوع دستگاه، فهرست برند و مدل مرتبط نمایش داده می‌شود.</p></div></div>
              <div className="ax-booking-device-grid">{deviceTypes.map(({ value, label, icon: Icon, hint }) => <button type="button" key={value} className={`ax-booking-device${values.deviceType === value ? ' is-selected' : ''}`} onClick={() => changeDeviceType(value)} aria-pressed={values.deviceType === value}><span className="ax-booking-device__icon"><Icon size={25} strokeWidth={1.6}/></span><b>{label}</b><small>{hint}</small>{values.deviceType === value && <span className="ax-booking-device__check"><Check size={13}/></span>}</button>)}</div>
              <div className="ax-booking-fields"><div className="ax-form-grid"><Field label="برند دستگاه"><Select required value={values.brand} onChange={(event) => { update('brand', event.target.value); update('model', ''); update('customBrand', ''); }}><option value="">انتخاب برند</option>{brandOptions.map((brand) => <option key={brand.value} value={brand.value}>{brand.label}</option>)}</Select></Field>{values.brand === 'Other' && <Field label="نام برند"><Input required value={values.customBrand} onChange={(event) => update('customBrand', event.target.value)} placeholder="نام برند دستگاه"/></Field>}<Field label="مدل دستگاه"><Select required value={values.model} onChange={(event) => update('model', event.target.value)} disabled={!values.brand}><option value="">انتخاب مدل دستگاه</option>{modelOptions.map((model) => <option key={model} value={model}>{model}</option>)}<option value="__OTHER__">مدل در فهرست نیست</option></Select></Field></div>{values.model === '__OTHER__' && <Field label="نام دقیق مدل"><Input required value={values.customModel} onChange={(event) => update('customModel', event.target.value)} placeholder="مدل دستگاه را وارد کنید"/></Field>}<div className="ax-form-grid"><Field label="شناسه دستگاه (اختیاری)"><Input dir="ltr" inputMode="numeric" value={values.imei} onChange={(event) => update('imei', event.target.value)} placeholder="شناسه ۱۵ رقمی"/></Field><Field label="شماره سریال (اختیاری)"><Input dir="ltr" value={values.serialNumber} onChange={(event) => update('serialNumber', event.target.value)} placeholder="شماره سریال دستگاه"/></Field></div></div>
            </div>}
            {step === 1 && <div className="ax-booking-stage"><div className="ax-booking-stage__intro"><span className="ax-booking-stage__icon"><BatteryCharging size={21}/></span><div><h3>خرابی دستگاه را مشخص کنید</h3><p>نوع مشکل را انتخاب کنید و در صورت نیاز جزئیات بیشتری بنویسید.</p></div></div><Field label="نوع خرابی"><Select required value={values.fault} onChange={(event) => update('fault', event.target.value)}><option value="">انتخاب نوع خرابی</option>{faultOptions.map((fault) => <option key={fault} value={fault}>{fault}</option>)}</Select></Field><Field label={values.fault === 'سایر موارد' ? 'شرح دقیق خرابی (ضروری)' : 'توضیحات تکمیلی (اختیاری)'}><Textarea required={values.fault === 'سایر موارد'} value={values.description} onChange={(event) => update('description', event.target.value)} rows={4} maxLength={1500} placeholder="چه زمانی و چگونه مشکل ایجاد شد؟ هر نکته‌ای که به بررسی بهتر کمک می‌کند بنویسید…"/></Field><div className="ax-booking-inline-note"><ShieldCheck size={18}/><p>رمز عبور یا اطلاعات خصوصی دستگاه را در این فرم وارد نکنید.</p></div></div>}
            {step === 2 && <div className="ax-booking-stage"><div className="ax-booking-stage__intro"><span className="ax-booking-stage__icon"><MapPin size={21}/></span><div><h3>روش تحویل دستگاه را انتخاب کنید</h3><p>پس از ثبت درخواست، هماهنگی لازم با شما انجام می‌شود.</p></div></div><div className="ax-booking-delivery-grid"><button type="button" className={`ax-booking-delivery${values.deliveryMethod === 'COUNTER' ? ' is-selected' : ''}`} onClick={() => update('deliveryMethod', 'COUNTER')} aria-pressed={values.deliveryMethod === 'COUNTER'}><span><MapPin size={22}/></span><b>تحویل حضوری</b><small>پس از هماهنگی، دستگاه را به مجموعه تحویل می‌دهید.</small><i>{values.deliveryMethod === 'COUNTER' ? 'انتخاب شده' : 'انتخاب روش'}</i></button><button type="button" className={`ax-booking-delivery${values.deliveryMethod === 'COURIER' ? ' is-selected' : ''}`} onClick={() => update('deliveryMethod', 'COURIER')} aria-pressed={values.deliveryMethod === 'COURIER'}><span><PackageCheck size={22}/></span><b>هماهنگی پیک</b><small>برای دریافت دستگاه، پس از ثبت درخواست با شما هماهنگ می‌شود.</small><i>{values.deliveryMethod === 'COURIER' ? 'انتخاب شده' : 'انتخاب روش'}</i></button></div>{values.deliveryMethod === 'COURIER' && <Field label="نشانی دریافت دستگاه"><Textarea required value={values.deliveryAddress} onChange={(event) => update('deliveryAddress', event.target.value)} rows={3} placeholder="نشانی کامل و شماره پلاک را وارد کنید"/></Field>}<div className="ax-booking-inline-note"><CheckCircle2 size={18}/><p>نحوه دریافت دستگاه و زمان مراجعه پیش از انجام هماهنگی نهایی با شما تأیید می‌شود.</p></div></div>}
            {step === 3 && <div className="ax-booking-stage"><div className="ax-booking-stage__intro"><span className="ax-booking-stage__icon"><UserRound size={21}/></span><div><h3>اطلاعات تماس و تأیید نهایی</h3><p>اطلاعات را بررسی کنید تا نتیجه پذیرش به شما اطلاع داده شود.</p></div></div><div className="ax-form-grid"><Field label="نام و نام خانوادگی"><Input required minLength={2} value={values.name} readOnly={Boolean(customer)} onChange={(event) => update('name', event.target.value)} placeholder="نام و نام خانوادگی"/></Field><Field label="شماره موبایل"><Input required inputMode="tel" dir="ltr" value={values.phone} readOnly={Boolean(customer)} onChange={(event) => update('phone', event.target.value)} placeholder="09xxxxxxxxx"/></Field></div><div className="ax-booking-review-summary"><b>خلاصه درخواست</b><div><span>دستگاه</span><strong>{selectedDevice} · {selectedBrand} · {resolvedModel}</strong></div><div><span>خرابی</span><strong>{values.fault}</strong></div><div><span>روش تحویل</span><strong>{values.deliveryMethod === 'COUNTER' ? 'تحویل حضوری' : 'هماهنگی پیک'}</strong></div></div>{customer && <p className="ax-booking-inline-note"><CheckCircle2 size={17}/> این درخواست به حساب مشتری شما متصل خواهد شد.</p>}<label className="ax-booking-consent"><input type="checkbox" checked={values.consent} onChange={(event) => update('consent', event.target.checked)}/><span>با استفاده از اطلاعات تماس من برای بررسی و پیگیری این درخواست موافقم.</span></label><div className="ax-booking-inline-note"><ShieldCheck size={18}/><p>ثبت درخواست به‌معنی شروع تعمیر نیست؛ هزینه و شرایط پیش از آغاز کار اعلام می‌شود.</p></div></div>}
            <div className="ax-booking-form__actions">{step > 0 && <button type="button" className="ax-booking-back" onClick={() => setStep(step - 1)}><ArrowRight size={17}/> مرحله قبل</button>}{step < 3 ? <button type="submit" className="ax-booking-primary" disabled={!canGo}>ادامه <ArrowLeft size={17}/></button> : <button type="submit" className="ax-booking-primary" disabled={!canGo || mutation.isPending}>{mutation.isPending ? 'در حال ثبت درخواست…' : 'ثبت نهایی درخواست'} <ArrowLeft size={17}/></button>}</div>
          </form>
        </div>
      </div>
    </section>
  </div>;
}
