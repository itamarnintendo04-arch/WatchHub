<p align="center"><img src="assets/logo-wordmark.svg" alt="WatchHub" width="420"></p>

# WatchHub

מרכז מדיה לסרטים וסדרות בסגנון Stremio: קטלוג **TMDB** מובנה, ומערכת **תוספים תואמת Stremio** –
מתקינים תוסף עם קישור `manifest.json` והקטלוגים, המידע, מקורות הצפייה והכתוביות שלו מתווספים לאפליקציה.

רץ כ**אתר** (PWA שאפשר להתקין), וכ**אפליקציות** ל-Android, Android TV, iOS, Windows, macOS ו-Linux – מאותו קוד.

## מה יש

| מסך | תיאור |
|---|---|
| ראשי | שורות מכל הקטלוגים של התוספים הפעילים + "המשך צפייה" |
| גלה | סינון לפי סוג, קטלוג וז׳אנר, עם טעינת עוד (pagination) |
| חיפוש | חיפוש מקביל בכל הקטלוגים שתומכים ב-`search` |
| דף פריט | מידע, טריילר, עונות ופרקים, ומקורות צפייה מכל תוספי ה-stream |
| נגן | פקדים משלו: **כפתור רצועת שמע**, **כפתור כתוביות** (מהתוספים – טקסט לבן עם צל שחור קטן ובלי רקע, השהיה וגודל), וידאו ישיר, HLS, YouTube, טורנטים דרך שרת סטרימינג, שמירת מיקום |
| חשבון | התחברות עם **Google** או **אימייל וסיסמה** (Supabase), איפוס סיסמה, וסנכרון ספרייה/תוספים/הגדרות/המשך צפייה בין מכשירים |
| תוספים | התקנה בקישור (`https://` או `stremio://`), הפעלה/כיבוי, סדר עדיפויות, הגדרה (`/configure`), הסרה |
| ספרייה | פריטים שמורים |
| הגדרות | מפתח TMDB, שפה (עברית/אנגלית, RTL), שרת סטרימינג, שפת כתוביות מועדפת |

ניווט מלא בשלט/מקלדת (חיצים, Enter, Back) – מתאים לטלוויזיה.

## התחלה מהירה

```bash
npm install
npm run dev          # http://localhost:5173
```

1. פתח **הגדרות** והדבק מפתח TMDB (חינם: themoviedb.org ← Settings ← API; עובד גם API Key וגם Read Access Token).
   אפשר גם לקבוע מראש: `VITE_TMDB_API_KEY=... npm run build`.
2. פתח **תוספים** והדבק קישור `manifest.json` של כל תוסף Stremio.

## פרוטוקול התוספים

WatchHub מממש את [פרוטוקול התוספים של Stremio](https://github.com/Stremio/stremio-addon-sdk/tree/master/docs/api):

```
{base}/manifest.json
{base}/catalog/{type}/{id}.json              {base}/catalog/{type}/{id}/genre=Action&skip=20.json
{base}/meta/{type}/{id}.json
{base}/stream/{type}/{id}.json               (סדרות: tt1234567:{season}:{episode})
{base}/subtitles/{type}/{id}.json
```

- תמיכה ב-`resources` כמחרוזות או כאובייקטים עם `types` / `idPrefixes`, ב-`extra` (כולל הפורמט הישן `extraSupported`/`extraRequired`) וב-`behaviorHints.configurable`.
- המידע על פריט נלקח קודם מהתוסף שממנו הגיע, ואז מתוספי `meta` אחרים לפי הסדר.
- מקורות צפייה וכתוביות נשאלים **מכל** התוספים במקביל ומוצגים ברגע שכל אחד עונה.
- קטלוג TMDB הוא "תוסף מובנה" (`src/addons/tmdb.ts`) שמממש את אותו ממשק. פריטי TMDB מתורגמים למזהי IMDb (`tt...`),
  כך שתוספי stream רגילים עובדים גם עליהם.

### טורנטים
מקורות עם `infoHash` מנוגנים דרך שרת סטרימינג תואם Stremio (ברירת מחדל `http://127.0.0.1:11470`, ניתן לשינוי בהגדרות).
אפשר גם לפתוח את קישור ה-magnet (🧲) באפליקציה חיצונית.

## אתר / PWA

```bash
npm run build        # הפלט ב-dist/ – אתר סטטי שאפשר להעלות לכל אחסון (Vercel, Netlify, GitHub Pages...)
```
הניתוב מבוסס `#`, כך שאין צורך בהגדרות שרת. בדפדפן אפשר "להתקין" את האתר כאפליקציה.

> באתר, תוסף שלא שולח כותרות CORS לא יעבוד (רוב התוספים כן שולחים). באפליקציות זה לא מגבלה.

## Android, Android TV, iOS (Capacitor)

```bash
npm run android      # בונה, מסנכרן ופותח ב-Android Studio
npm run ios          # (macOS + Xcode) – בפעם הראשונה: npx cap add ios
```
- פרויקט Android כבר נמצא ב-`android/`. אותו APK רץ על טלפונים, טאבלטים ו-**Android TV** (Leanback launcher + באנר).
- `CapacitorHttp` מופעל, כך שבקשות לתוספים עוברות דרך HTTP נייטיב (בלי מגבלות CORS), ומותרת תעבורת `http://` לתוספים מקומיים.
- בניית APK משורת פקודה: `cd android && ./gradlew assembleDebug`.

## Windows / macOS / Linux (Electron)

```bash
cd desktop
npm install
npm start            # הרצה
npm run dist         # התקנה: NSIS (Windows), DMG (macOS), AppImage/deb (Linux) → desktop/release/
```

## חשבונות וסנכרון (Supabase)

1. צור פרויקט ב-Supabase והרץ את `supabase/migrations/20261205000000_user_data.sql` (SQL Editor, או `supabase db push`).
2. **Authentication → URL Configuration**: Site URL = כתובת האתר, ו-Redirect URLs:
   `https://itamarnintendo04-arch.github.io/WatchHub/`, `http://localhost:5173/`, `watchhub://login-callback`
3. **Google**: ב-Google Cloud Console צור OAuth Client (Web) עם Redirect URI
   `https://<project-ref>.supabase.co/auth/v1/callback`, והדבק Client ID/Secret ב-Supabase → Authentication → Providers → Google.
   באפליקציות (Android, TV, iPhone, מחשב) ההתחברות עם Google נעשית **דרך האתר**: הכפתור פותח בדפדפן את
   `…/WatchHub/#/app-login`, מתחברים שם, וחוזרים לאפליקציה מחוברים (`watchhub://login-callback`).
   לכן האתר (GitHub Pages) חייב להיות פעיל. אם האתר בכתובת אחרת – הגדר Variable בשם `VITE_WEB_URL`.
4. **SMTP**: Authentication → Emails → SMTP Settings (למשל Resend / Brevo / Gmail App Password).
   תבניות מייל בעברית נמצאות ב-`supabase/templates/`. אפשר להחיל הכל בפקודה אחת – ראה `supabase/config.toml`:
   ```bash
   supabase link --project-ref <ref>
   SMTP_PASSWORD=... GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... supabase config push
   ```
5. הגדר `VITE_SUPABASE_URL` ו-`VITE_SUPABASE_ANON_KEY` (ב-`.env.local` לפיתוח, וכ-Variables ב-GitHub לבנייה).

בלי Supabase האפליקציה עובדת רגיל, רק בלי חשבונות.

## GitHub Actions – בנייה אוטומטית לכל הפלטפורמות

`.github/workflows/build.yml` בונה בכל push:

| פלטפורמה | קובץ | חתימה |
|---|---|---|
| אתר / PWA | נפרס ל-GitHub Pages | – |
| Android + Android TV | `WatchHub-android.apk` | keystore מה-Secrets, אחרת debug |
| iOS | `WatchHub-ios-unsigned.ipa` + `WatchHub-ios.ipa` | התעודה שלך (Flarestore וכו׳) מה-Secrets |
| Windows / macOS / Linux | `.exe` / `.dmg` / `.AppImage` `.deb` | אופציונלי |

**Release** עם כל הקבצים: Actions → Build & Release → Run workflow → `v0.2.0`, או `git tag v0.2.0 && git push --tags`.
מהאפליקציה: הגדרות → "הורדת אפליקציות".

### Secrets / Variables
Settings → Secrets and variables → Actions:

| שם | סוג | מה |
|---|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Variable | חשבונות |
| `VITE_TMDB_API_KEY` | Variable | מפתח TMDB ברירת מחדל (גלוי למשתמשים) |
| `IOS_P12_BASE64`, `IOS_P12_PASSWORD`, `IOS_PROVISION_BASE64` | Secret | תעודת iOS: `base64 -i cert.p12` ו-`base64 -i profile.mobileprovision` |
| `IOS_BUNDLE_ID` | Variable | אם הפרופיל לא wildcard – ה-Bundle ID שלו (נקבע אוטומטית מהפרופיל) |
| `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | Secret | חתימת APK קבועה (מאפשרת עדכונים בלי הסרה) |
| `WIN_CSC_LINK`, `WIN_CSC_KEY_PASSWORD` | Secret | חתימת קוד ל-Windows |

יצירת keystore ל-Android (פעם אחת):
```bash
keytool -genkeypair -v -keystore watchhub.keystore -alias watchhub -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 watchhub.keystore   # → ANDROID_KEYSTORE_BASE64
```

### התקנה באייפון
- **עם תעודה (Flarestore):** הורד `WatchHub-ios.ipa` (נחתם ב-CI אם הגדרת את ה-Secrets) והתקן, או העלה את `WatchHub-ios-unsigned.ipa` לשירות החתימה של Flarestore.
- **בלי תעודה – PWA:** פתח את האתר ב-Safari ← שיתוף ← "הוסף למסך הבית". זה נפתח כאפליקציה במסך מלא עם אייקון.

## לוגו
מקור הלוגו ב-`assets/` (וקטור). כל האייקונים (PWA, Android, Android TV, iOS, Desktop, ספלאש) נוצרים ממנו:
```bash
node scripts/generate-icons.cjs
```

## מבנה הקוד

```
src/addons/types.ts      טיפוסי הפרוטוקול
src/addons/client.ts     לקוח HTTP לתוספים, בניית URL, ניתוח manifest
src/addons/tmdb.ts       תוסף TMDB מובנה
src/addons/registry.ts   ניהול תוספים מותקנים + איסוף קטלוגים/מידע/מקורות/כתוביות
src/pages/*              המסכים
src/utils/spatialNav.ts  ניווט בשלט
src/utils/subtitles.ts   קריאת SRT/VTT (כולל עברית Windows-1255)
src/lib/auth.ts, sync.ts חשבונות וסנכרון (Supabase)
supabase/                מיגרציה, תבניות מייל, config.toml
.github/workflows/       בנייה ו-Release לכל הפלטפורמות
android/                 אפליקציית Android / Android TV
desktop/                 אפליקציית Electron
```

## הערה משפטית
WatchHub לא מארח ולא מספק תוכן. כל התוכן מגיע מהתוספים שהמשתמש בוחר להתקין, והאחריות עליו היא של ספקי התוספים.
מוצר זה משתמש ב-TMDB API אך אינו מאושר או מוסמך על ידי TMDB.
