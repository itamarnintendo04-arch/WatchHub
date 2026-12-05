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
| נגן | וידאו ישיר, HLS (`.m3u8`), YouTube, טורנטים דרך שרת סטרימינג, כתוביות מתוספים (SRT→VTT אוטומטי) ושמירת מיקום |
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

## מבנה הקוד

```
src/addons/types.ts      טיפוסי הפרוטוקול
src/addons/client.ts     לקוח HTTP לתוספים, בניית URL, ניתוח manifest
src/addons/tmdb.ts       תוסף TMDB מובנה
src/addons/registry.ts   ניהול תוספים מותקנים + איסוף קטלוגים/מידע/מקורות/כתוביות
src/pages/*              המסכים
src/utils/spatialNav.ts  ניווט בשלט
android/                 אפליקציית Android / Android TV
desktop/                 אפליקציית Electron
```

## הערה משפטית
WatchHub לא מארח ולא מספק תוכן. כל התוכן מגיע מהתוספים שהמשתמש בוחר להתקין, והאחריות עליו היא של ספקי התוספים.
מוצר זה משתמש ב-TMDB API אך אינו מאושר או מוסמך על ידי TMDB.
