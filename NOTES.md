# ملاحظات المشروع والتحديثات المستقبلية — مؤمن للحوم الحمراء والبيضاء

## 1. ملخص البنية والعزل الكامل
- **المجلد المحلي:** `C:\Users\anwra\.gemini\antigravity\scratch\momen-meats`
- **مستودع GitHub المنفصل:** `https://github.com/abraredg756-sudo/momen-meats` (إعدادات Git مضبوطة محلياً فقط `--local` على `abraredg756@gmail.com` بدون المساس بالإعدادات العامة للجهاز).
- **مشروع Supabase المنفصل:** `momen-meats` (`https://iocuifklnracrkwblrki.supabase.co`) مع جداول `products`, `daily_inventory`, `customers`, `debt_transactions`, `app_settings` وسياسات RLS مفعّلة ومختبرة.
- **رابط الآيفون والويب (Cloudflare Pages):** `https://momen-meats.pages.dev`
- **معرّف تطبيق الأندرويد الثابت:** `com.momen.meats`

## 2. ملاحظة ربط التحديث التلقائي لـ Cloudflare Pages مع مستودع `abraredg756-sudo/momen-meats`
- تم نشر الموقع بنجاح على `https://momen-meats.pages.dev` (مشروع Cloudflare Pages منفصل باسم `momen-meats`).
- عند محاولة ربط Git المباشر عبر Cloudflare API ظهرت رسالة Cloudflare `8000011` لأن تثبيت GitHub App في حساب Cloudflare الحالي (`adstorea7@gmail.com`) مرتبط بحساب GitHub آخر (`adstorea7-eng`) وليس بحساب `abraredg756-sudo`.
- **لتفعيل النشر التلقائي عند كل `git push` إلى `main`، لديك طريقتان سهلتان:**
  1. **عبر GitHub Actions الجاهز في المستودع** (`.github/workflows/deploy-cloudflare-pages.yml`): أضف Secret واحد باسم `CLOUDFLARE_API_TOKEN` (بصلاحية `Cloudflare Pages: Edit`) في إعدادات مستودع `abraredg756-sudo/momen-meats` وسيُنشر كل تحديث تلقائياً على `https://momen-meats.pages.dev`.
  2. **أو عبر لوحة Cloudflare Dashboard:** افتح Pages ← `Create application` ← `Connect to Git` وأضف حساب `abraredg756-sudo` لتثبيت Cloudflare Pages GitHub App (أو أنشئ مشروع Cloudflare Pages بحساب Cloudflare منفصل مرتبط بـ `abraredg756@gmail.com`).

## 3. طريقة إصدار تحديث جديد لتطبيق الأندرويد (v1.0.1 مثلاً)
1. تأكد من وجود `release-keystore.jks` و `android/keystore.properties` (بياناتهما محفوظة في `KEYSTORE_BACKUP.txt`).
2. ارفع `versionCode` (إلى `2`) و `versionName` (إلى `"1.0.1"`) في `android/app/build.gradle` و `VITE_APP_VERSION=1.0.1` في `.env` و `src/constants/app.ts`.
3. نفّذ:
   ```powershell
   npm run build
   npx cap sync android
   cd android
   .\gradlew.bat assembleRelease
   ```
4. أنشئ Release جديد على `https://github.com/abraredg756-sudo/momen-meats/releases` برقم `v1.0.1` وارفع ملف `app-release.apk` بداخله؛ سيكتشف التطبيق التحديث تلقائياً عند فتحه ويعرض نافذة التحديث للزبون.
