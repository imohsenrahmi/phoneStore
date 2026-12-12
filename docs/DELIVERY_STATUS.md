# Delivery status — 2026-11-22

- [x] Tailwind CSS 3.4 configured with PostCSS and Autoprefixer
- [x] Local Persian/Arabic-script font files bundled (six weights)
- [x] New light/dark design tokens and existing palette compatibility
- [x] Desktop admin workspace with persistent sidebar and multi-column layouts
- [x] Tablet navigation rail
- [x] Mobile app shell and bottom navigation
- [x] Desktop customer portal navigation and footer
- [x] Shared component and page styles expanded across feature areas
- [x] PWA cache version bumped and local font files precached
- [ ] `npm install` and production build must be run in an environment with npm registry access
- [ ] Browser visual QA on phone, tablet, desktop, and installed standalone PWA

Run `npm install && npm run typecheck && npm run lint && npm test && npm run build` before deployment.

## افزوده‌های راند رابط کاربری — ۲۵ نوامبر ۲۰۲۶

جزئیات راند چهارم شامل هرو رنگی، فوتر موجی سرمه‌ای، مودال حساب مشتری، بازطراحی داشبورد فلت، صفحات اطلاعاتی poster-fit و پیشنهادهای تخفیف‌دار در [یادداشت تحویل فارسی راند چهارم](./FINAL-ROUND-NOTES-2026-11-25-r4.fa.md) ثبت شده است. در این محیط typecheck/test/build کامل به‌دلیل نصب‌نشدن وابستگی‌های npm قابل اجرا نبود؛ کنترل‌های نحوی و smoke لایه CSS/DOM در همان یادداشت تفکیک شده‌اند.
