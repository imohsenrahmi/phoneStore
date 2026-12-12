# حساب‌های آزمایشی محلی (Local Test Accounts)

> **هشدار:** این حساب‌ها فقط برای اجرای محلی و آزمایش ساخته شده‌اند. هیچ‌کدام را در محیط production اجرا یا فعال نکنید.
> اسکریپت seed در صورت `NODE_ENV=production` با خطا متوقف می‌شود.

## ساخت حساب‌ها

```bash
npm install
cp .env.example .env      # سپس مقادیر TEST_* را در .env تنظیم کنید
npm run seed:test         # فقط حساب‌های آزمایشی
npm run seed:demo         # حساب‌ها + محتوای نمونه (نظرات، تیکت‌ها، سیم‌کارت‌های نمونه)
```

اسکریپت idempotent است؛ اجرای دوباره فقط گذرواژه/نقش/وضعیت را به‌روز می‌کند.
گذرواژه‌ها از `.env` خوانده و فقط به‌صورت bcrypt ذخیره می‌شوند.

## ورود

| پنل | نشانی ورود |
|---|---|
| داشبورد تعمیرات (OWNER/TECHNICIAN/CASHIER) | `/login` |
| پنل مدیریت فروشگاه/پلتفرم | `/admin/login` |

## پنل تعمیرات — `/login`

| نقش | ایمیل | گذرواژه | دسترسی خلاصه |
|---|---|---|---|
| OWNER | `owner@afshar.test` | `Owner#Afshar2026` | کامل (تنظیمات، گزارش‌ها، فاکتور، کاربران) |
| TECHNICIAN | `tech@afshar.test` | `Tech#Afshar2026` | تیکت‌های واگذارشده، قطعات |
| CASHIER | `cashier@afshar.test` | `Cashier#Afshar2026` | تیکت، مشتری، فاکتور، درخواست سازمانی |

## پنل فروشگاه/پلتفرم — `/admin/login`

| نقش | ایمیل | گذرواژه | دسترسی خلاصه |
|---|---|---|---|
| ADMIN | `admin@afshar.test` | `Admin#Afshar2026` | کامل (کارکنان، همه بخش‌ها) |
| MANAGER | `manager@afshar.test` | `Manager#Afshar2026` | فروش، انبار، عمده، وفاداری، حسابرسی |
| WAREHOUSE | `warehouse@afshar.test` | `Warehouse#Afshar2026` | فروش + تعدیل انبار |
| SIM_MANAGER | `sim@afshar.test` | `SimManager#Afshar2026` | کاتالوگ سیم‌کارت، فروش دفتری، انتقال مالیت |
| WHOLESALE_MANAGER | `wholesale@afshar.test` | `WholesaleManager#Afshar2026` | بررسی شرکا، سفارش عمده، رزرو موجودی |
| ACCOUNTANT | `accountant@afshar.test` | `Accountant#Afshar2026` | دفتر مرکزی مالی، وفاداری، حسابرسی |
| SUPPORT | `support@afshar.test` | `Support#Afshar2026` | مشاهده مشتریان، فروشگاه، سیم‌کارت، تعمیرات |

مجوزهای دقیق هر نقش در `src/shared/rbac.ts` متمرکز شده است و در سرور اعمال می‌شود.

## محتوای نمونه (`SEED_DEMO_CONTENT=1`)

- سه مشتری + تیکت تحویل‌شده + نظر منتشرشده (نمایش در «نظرات مشتریان» صفحه اول).
- شش شماره سیم‌کارت نمونه در کاتالوگ `/sim`.
- کاتالوگ محصولات عمداً خالی می‌ماند (قاعده کسب‌وکار) و باید از پنل مدیریت تکمیل شود.

## تغییر گذرواژه‌ها

۱. مقدار `TEST_*_PASSWORD` را در `.env` تغییر دهید (حداقل ۱۲ نویسه).
۲. `npm run seed:test` را دوباره اجرا کنید تا هش‌ها به‌روز شوند.

## داده‌های نمایشی داشبورد (`scripts/seed-demo-analytics.mjs`)

```bash
node scripts/seed-demo-analytics.mjs   # از ریشه پروژه اجرا شود
```

برای زنده‌بودن نمودارهای داشبورد در محیط توسعه: کاتالوگ نمونه (۸ کالا)، ۱۲ مشتری،
~۵۵ سفارش خرده‌فروشی ۳۰ روز اخیر، تراکنش‌های دفتر مرکزی مالی، ۶ درخواست سیم‌کارت،
۲ سفارش عمده و ~۱۴ پرونده تعمیر با فاکتور/دریافت اضافه می‌کند. Idempotent است
(پرچم `demo-analytics-seeded` در `store_settings`) و هرگز در production اجرا نشود.
