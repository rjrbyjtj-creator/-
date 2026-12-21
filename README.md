# REPLIK Desktop

نسخه ویندوزی با Tauri 2 ساخته می‌شود. رابط کاربری از مخزن `rjrbyjtj-creator/Madar-F` در زمان ساخت دریافت و داخل برنامه بسته‌بندی می‌شود؛ بنابراین در زمان اجرا برای نمایش صفحات به GitHub Pages وابسته نیست.

## ساخت محلی در ویندوز

1. این مخزن را clone کنید.
2. رابط کاربری را در پوشه `frontend-source` دریافت کنید:
   `git clone https://github.com/rjrbyjtj-creator/Madar-F frontend-source`
3. وابستگی‌ها را نصب کنید: `npm install`
4. برنامه را بسازید: `npm run build`

خروجی نصب‌کننده در `src-tauri/target/release/bundle` قرار می‌گیرد.

## به‌روزرسانی

- برنامه هنگام شروع، نسخه جدید را از GitHub Releases بررسی می‌کند.
- نصب آپدیت فقط با امضای معتبر Tauri انجام می‌شود.
- نسخه باید در `package.json`، `src-tauri/tauri.conf.json` و `src-tauri/Cargo.toml` هماهنگ افزایش یابد و تگ `vX.Y.Z` منتشر شود.
- workflow ویندوز، آخرین نسخه شاخه `main` مخزن Madar-F را داخل نصب‌کننده قرار می‌دهد و manifest و امضای لازم را به Release اضافه می‌کند.
- کلید خصوصی فقط در GitHub Actions Secret با نام `TAURI_SIGNING_PRIVATE_KEY` نگهداری شود و هرگز وارد مخزن نشود.

## محدوده استقلال

صفحه‌ها و فایل‌های رابط کاربری داخل نصب‌کننده‌اند. ورود، حساب کاربری، هوش مصنوعی و همگام‌سازی داده‌ها همچنان به اینترنت و APIهای REPLIK نیاز دارند.

## Desktop 0.2.7

- Corrected REPLIK chat sidebar positioning in the bundled Windows frontend.
- Published through the signed Windows installer and updater workflow.

## توسعه ORBIT و رابط قابل‌تعویض

- قرارداد معماری دسکتاپ و مدل دسترسی‌ها: `docs/ORBIT-DESKTOP-FOUNDATION.md`
- قرارداد پل بومی ORBIT و وضعیت قابلیت‌های پیاده‌سازی‌شده: `docs/ORBIT-BRIDGE-CONTRACT.md`
- قرارداد اتصال طراحی جدید چت به APIهای فعلی: `docs/REPLIK-UI-INTEGRATION-CONTRACT.md`
- اجرای تست‌های JavaScript: `npm test`

در وضعیت فعلی، مدیریت مجوزها، پل Tauri و توقف اضطراری آماده‌اند. کنترل واقعی نشانگر، کلیک/تایپ بومی، ضبط صفحه و نشانگر شناور ORBIT هنوز پیاده‌سازی نشده‌اند و نباید به‌عنوان قابلیت فعال نمایش داده شوند.
