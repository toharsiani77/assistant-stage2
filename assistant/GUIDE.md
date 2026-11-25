# מדריך העלאה והתקנה (שלב אחר שלב)

## 1. Supabase (מסד נתונים)
1. היכנס ל-supabase.com ← New project (חינמי).
2. SQL Editor ← הדבק את כל `supabase/schema.sql` ← Run.
3. Project Settings ← API: העתק `Project URL` (= SUPABASE_URL) ו-`service_role` key (= SUPABASE_SERVICE_ROLE_KEY). המפתח הזה סודי, לעולם לא לשתף.

## 2. יצירת המפתחות במחשב (פעם אחת)
```bash
npm install
npx web-push generate-vapid-keys                       # VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY
node -e "console.log(require('crypto').createHash('sha256').update('1234').digest('hex'))"   # APP_PIN_HASH  (החלף 1234 ב-PIN שלך)
openssl rand -hex 32                                   # הרץ 3 פעמים: SESSION_SECRET, CRON_SECRET, CALENDAR_FEED_TOKEN
```
מפתח Claude API: console.anthropic.com ← API Keys ← ANTHROPIC_API_KEY.

## 3. העלאה ל-Vercel
1. העלה את התיקייה ל-GitHub (repo פרטי).
2. vercel.com ← Add New Project ← בחר את ה-repo.
3. Environment Variables: הוסף את כל המשתנים מ-`.env.example` (כולל `NEXT_PUBLIC_VAPID_PUBLIC_KEY` = אותו ערך של VAPID_PUBLIC_KEY, ו-`VAPID_SUBJECT=mailto:המייל-שלך`).
4. Deploy. תקבל קישור כמו `https://your-app.vercel.app`.

## 4. תזמון התראות (חובה להתראות בזמן)
Vercel החינמי מריץ cron פעם ביום בלבד, לכן:
1. הירשם חינם ב-cron-job.org.
2. Create cronjob: כתובת `https://your-app.vercel.app/api/cron/tick`, כל 5 דקות.
3. Advanced ← Headers: `Authorization` = `Bearer <ה-CRON_SECRET שלך>`.

## 5. התקנה באייפון (Safari)
1. פתח את הקישור ב-**Safari** (לא בדפדפן אחר), הזן PIN.
2. כפתור שיתוף ← **הוסף למסך הבית** ← הוסף.
3. פתח את האפליקציה **מהאייקון** במסך הבית.

## 6. הפעלת התראות (iOS 16.4 ומעלה)
בתוך האפליקציה: ⚙️ הגדרות ← **הפעל התראות** ← אשר. אם נדחה: הגדרות האייפון ← התראות ← העוזר.

## 7. סנכרון ללוח השנה של אפל
1. באפליקציה: ⚙️ הגדרות ← **העתק קישור**.
2. אייפון: הגדרות ← יומן ← חשבונות ← הוסף חשבון ← אחר ← **הוסף יומן מנוי** ← הדבק ← שמור.
3. היומן מתרענן אוטומטית (אפל קובעת את התדירות, בדרך כלל כל 15 דקות עד שעה).

## בדיקה מהירה
- הוסף משימה לעוד דקה-שתיים עם תזכורת 1 דקה לפני, וודא שמגיעה התראה.
- הוסף שתי משימות חופפות וודא שקופצת התנגשות.
