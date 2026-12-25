# REPLIK Desktop

نسخه ویندوزی با Tauri 2 ساخته می‌شود. رابط کاربری از مخزن `rjrbyjtj-creator/Madar-F` در زمان ساخت دریافت و داخل برنامه بسته‌بندی می‌شود؛ بنابراین در زمان اجرا برای نمایش صفحات به GitHub Pages وابسته نیست.


## Desktop 0.5.0 — new REPLIK workspace

- The Windows application now packages the exact workspace page from `Madar-F/ai/codex_workspace_settings (2).html` as its main `/ai/index.html` entry point.
- The old desktop-specific workspace renderer is no longer used by the build. The page's existing authenticated REPLIK backend integration handles sign-in, chat, conversations, and model catalog requests.
- Native Tauri integration remains enabled through the ORBIT bridge, the MARK embedded workspace, and the signed desktop updater.
- The login flow opens the packaged desktop workspace after successful authentication. The website's own route is not changed.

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

## دو موتور مستقل MARK LVIII

- هر دو موتور از یک نسخه ثابت و یکسان از سورس اصلی FatihMakes/Mark-LVIII با revision `87ae1c6c50acbbee19020fe646b0f04512a70635` ساخته می‌شوند. فایل‌های Python و قابلیت‌های خود MARK LVIII تغییر نمی‌کنند؛ فقط راه‌انداز و اتصال به ORBIT در پروژه REPLIK قرار دارند.
- سورس اصلی از submodule دریافت و هنگام ساخت، بدون تغییر در دو بسته مستقل `engine1/Mark-LVIII` و `engine2/Mark-LVIII` کپی می‌شود.
- پنل ORBIT کنترل‌های جداگانه راه‌اندازی، وضعیت و توقف برای موتور اول و دوم دارد. هر موتور پردازش، پوشه اجرایی، محیط مجازی Python، پیکربندی، حافظه و گزارش‌های مستقل خودش را دارد.
- داده‌های موتور اول در `%LOCALAPPDATA%/ir.madar.robo.desktop/engine1` و داده‌های موتور دوم در `%LOCALAPPDATA%/ir.madar.robo.desktop/engine2` نگهداری می‌شوند. اجرای یک موتور به‌تنهایی، پردازش یا وضعیت موتور دیگر را تغییر نمی‌دهد.
- در اولین اجرا، هر موتور محیط مجازی Python جداگانه می‌سازد و وابستگی‌های MARK LVIII و مرورگرهای Playwright را نصب می‌کند. راه‌انداز Python را از مسیرهای نصب استاندارد، PATH، Python Launcher و رجیستری ویندوز پیدا می‌کند. پیام WinGet مبنی بر نبود ارتقای جدید، در صورت پیدا شدن یک مفسر معتبر، دیگر باعث شکست راه‌اندازی نمی‌شود.
- فایل‌های شخصی و تنظیمات، از جمله `config/api_keys.json` و حافظه، در پوشه همان موتور قرار می‌گیرند و بین دو موتور مشترک نیستند.
- بستن REPLIK هر دو پردازش متعلق به خودش را متوقف می‌کند؛ هر موتور را نیز می‌توان جداگانه از پنل ORBIT متوقف کرد.
- MARK LVIII با مجوز CC BY-NC 4.0 از FatihMakes استفاده می‌شود؛ این مجوز استفاده تجاری را مجاز نمی‌کند و انتساب نویسنده باید حفظ شود.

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

### قابلیت‌های فعلی ORBIT

- نشست و مجوزهای مستقل برای کنترل موس، اجرای برنامه‌های مجاز، مرورگر مدیریت‌شده، پیش‌نمایش صفحه و میکروفون.
- حرکت نشانگر و کلیک اصلی ویندوز با تأیید کاربر؛ فعالیت فیزیکی موس و صفحه‌کلید کنترل را به کاربر برمی‌گرداند و پس از مکث بی‌حرکتی، ORBIT می‌تواند دوباره کنترل را دریافت کند.
- آزمون حرکت موس به مرکز نمایشگر برای بررسی ارتباط UI، پل Tauri و ورودی بومی.
- پیش‌نمایش یک نمایشگر کامل؛ در حال حاضر عملیات نسبی نشانگر به یک نمایشگر نیاز دارد و فقط یک فریم ثابت هنگام ارسال هر پیام به مدل فرستاده می‌شود.
- بازکردن فهرست مجاز برنامه‌ها و کنترل مرورگر اختصاصی Chrome، از جمله مشاهده کنترل‌های قابل‌مشاهده و ورود متن در کادرها.
- شنود صوتی پس از فعال‌سازی صریح میکروفون؛ ORBIT کلمه بیدارباش «اوربیت» یا «ORBIT» را تشخیص می‌دهد، فرمان بعدی را به گفت‌وگوی REPLIK می‌فرستد و در صورت فعال بودن گزینه پاسخ صوتی، پاسخ را با موتور گفتار سیستم می‌خواند.
- تنظیمات زبان و ترجیحات در فضای ذخیره‌سازی محلی محیط کار نگهداری می‌شوند.

### مرزهای فعلی و حریم خصوصی

- میکروفون با تأیید جداگانه کاربر فعال می‌شود. هنگام شنود، قطعه‌های کوتاه صدا برای تشخیص کلمه بیدارباش به سرویس احراز هویت‌شده تبدیل گفتار REPLIK ارسال می‌شوند. توقف شنود یا توقف اضطراری جریان صوتی را می‌بندد.
- دوربین فعال نمی‌شود و مجوز آن رد می‌شود.
- کنترل موس به پیش‌نمایش یک نمایشگر کامل و یک مانیتور متصل نیاز دارد. اجرای کلیک نیازمند تأیید صریح کاربر است.
- تزریق عمومی صفحه‌کلید در همه برنامه‌های ویندوزی هنوز پیاده‌سازی نشده است؛ ورود متن در مرورگر اختصاصی ORBIT محدود به کادرهای متنی قابل‌مشاهده است.
- پیش‌نمایش صفحه و صدای میکروفون به‌صورت پیوسته ذخیره یا پخش نمی‌شوند؛ جزئیات ارسال صوت برای تبدیل گفتار در رابط فعال‌سازی میکروفون نمایش داده می‌شود.
