# SmartMount

> **[דמו חי](https://swissystem7.github.io/SmartMount/)** — סימולציה בדפדפן, בלי חומרה מחוברת.

SmartMount היא **הדגמת קונספט חומרה לפריט תיק עבודות**: קושחת ESP32 + דפים סטטיים בעברית (RTL). הרעיון — שני חיישני BH1750 מודדים יחס אור, ומנוע צעד מטה את המסך כשיש בוהק.

זה **לא** מוצר, לא תושבת שנבדקה על הקיר, ולא שירות. הקושחה ב־`firmware/smart_mount.ino` נכתבה ללוח אמיתי **אך טרם רצה מול חומרה**. אלגוריתם הבוהק **לא כויל מול מדידה**. אין ענן, אין חשבונות ואין סליקה.

## In English

SmartMount is a **portfolio piece, not a product** (market verdict: PARK). It is ESP32 firmware (`firmware/smart_mount.ino`) that reads two BH1750 light sensors and tilts a screen with a stepper when their ratio suggests glare, plus a static Hebrew site that runs the same control law in the browser.

- **What is measured:** the firmware compiles for ESP32 (arduino-cli, esp32 core 3.3.12 and 2.0.17, 27.9.2026). Before that fix it did not compile at all. About 500 host tests pin the control law, the HTTP contract and every cell of the state machine.
- **What is not:** it has never been flashed to a board. The glare threshold is not calibrated. There is no homing switch, so position zero is a guess. The 12-case bench plan (HIL) has not run.
- **Start here (90 seconds):** https://swissystem7.github.io/SmartMount/case/ (Hebrew).
- **Contact:** a public GitHub issue form, https://github.com/Swissystem7/SmartMount/issues/new?template=recruiter.yml. Please do not post a phone number or email there.

## דפים

| עמוד | מה יש בו |
|---|---|
| [בית](https://swissystem7.github.io/SmartMount/) | חדר חי: גוררים את השמש והמסך נוטה (חוק הבקרה המשותף), ארבע תקלות (`#break`), והזרוע מול משקל המסך (`#arm`). הדמיה בדפדפן, לא מדידה |
| [התיק בקצרה](https://swissystem7.github.io/SmartMount/about.html) | 30 שניות: מה זה, PARK, מה לא נבדק (עמוד הבית הקודם) |
| [מקרה הנדסי](https://swissystem7.github.io/SmartMount/case/) | תיק למגייסים: באגי בטיחות, FSM, פשרות. הקושחה לא רצה על לוח |
| [מעבדה הנדסית](https://swissystem7.github.io/SmartMount/lab/) | חדר וירטואלי + קונסולת תקלות (חיישן / WiFi / גבול פאנל) על חוק `smart_mount.ino`. גרף חי של יחס החיישנים בדקה האחרונה מול סף הבוהק; חיישן שנכשל משאיר רווח בקו. כיול בהדמיה: שלושה סליידרים לספים, בלי לגעת בערכי הקושחה. מצב לילה (שעות שקט) הוא הצעה שקיימת רק במעבדה, לא בקושחה |
| [מפרט בנייה](https://swissystem7.github.io/SmartMount/spec/) | BOM כנה, מחשבון מומנט מול NEMA17, חיווט SVG |
| [גאומטריית בוהק](https://swissystem7.github.io/SmartMount/geometry/) | חוק ההחזרה + למה יחס lux אינו בהירות לצופה |
| [חוזה API](https://swissystem7.github.io/SmartMount/protocol/) | חמישה נתיבי HTTP + Serial 115200 — בדיוק מה שבקושחה |
| [מכונת מצבים](https://swissystem7.github.io/SmartMount/fsm/) | מה שה־`.ino` עושה (auto + moveTo) מול FSM בטוח מוצע — 32 + 176 תאים מ־`step()` |
| [תזמון והספק](https://swissystem7.github.io/SmartMount/runtime/) | פרופיל AccelStepper, גנט של `loop()`, הבזק שמש שמתפספס בין דגימות |
| [תוכנית HIL](https://swissystem7.github.io/SmartMount/hil/) | שלושה-עשר מקרים על השולחן. אפס רצו. HIL-10 אוסר טלוויזיה |

**הוצאו מהניווט ב-28.9.2026** (נשארים באוויר לקישור ישיר; התוכן המרכזי עבר לעמוד אחר, כדי שהתיק ייקרא ב-90 שניות. בעמוד הבית הם תחת «עוד»):

| עמוד | מה יש בו | איפה התוכן המרכזי |
|---|---|---|
| [תקציב הספק](https://swissystem7.github.io/SmartMount/power/) | זרם idle / תנועה / WiFi וחישוב סוללה — דפי נתונים, לא מד-זרם | תזמון והספק |
| [חלופות](https://swissystem7.github.io/SmartMount/alts/) | צעד מול סרבו מול מפעיל קווי; יחס lux מול מוחלט; למה המסגרת | מקרה הנדסי |
| [לוח בקרה](https://swissystem7.github.io/SmartMount/dashboard/) | סליידרי lux על `control.js` — בלי Cloud ובלי חשבון | מעבדה |

קוד: [Swissystem7/SmartMount](https://github.com/Swissystem7/SmartMount).

## מה באמת עובד

בדיקות יחידה רצות על המחשב בלי תלויות (`node --test`): חוק ההטיה, חוזה ה־HTTP, מומנט המנוע, הפער בין lux לבהירות, **כל תא** במכונת המצבים (2×15 + 11×15), תקציב תזמון/הספק/סוללה, תוכנית HIL שמוגדרת כ־never-run, וחלופות שנדחו. פירוט מה נבדק ומה **אי אפשר** לבדוק בלי לוח: [docs/TESTING.md](docs/TESTING.md). תוכנית השולחן: [docs/HIL.md](docs/HIL.md).

בדיקת סגנון מקומית (לא רצה ב־CI): `npm run check:style`.

בקושחה ובדשבורד תוקנו באגים שהיו מסוכנים או מטעים:

- **קריאת חיישן כושלת** (BH1750 מחזיר ערך שלילי) מחזיקה זווית — לא מטה למקסימום.
- **מנוע:** `stepper.moveTo` ממיקום מוחלט; `currentAngle` לא מתעדכן לפני שהמנוע מגיע. `targetAngle` הוא הצעד המעוגל חלקי `STEPS_PER_DEGREE` (כמו `currentAngle`), כך ש־`/status` מראה `angle == target` בדיוק כשהתנועה נגמרת. המראה ב־JS מעגלת כמו הלוח: מכפלת float32 ואז `lroundf` (חצי מתרחק מאפס), לא `Math.round` על double.
- **API:** `set-angle` / `set-mode` דוחים ארגומנט חסר/לא תקין; סוג פאנל נפרס ב־`strtol` עם צריכה מלאה, כמו `deg`: `type=foo` → 400, לא OLED. `set-panel` מצמיד את היעד לגבול החדש, לא את הזווית הנוכחית — תנועה באמצע ממשיכה. `POST /stop` מכבה אוטו ומאט עד עצירה (`stepper.stop()`), לא קופץ למיקום הנוכחי. ב־`/status` קריאת BH1750 כושלת יוצאת כ־`lux_top: null` / `lux_bot: null`, לא כ־`-1` lux. נתיב לא מוכר או מתודה שגויה (`GET /stop`) מקבלים 404 בעטיפת ה־JSON של כל שגיאה, `{"ok":false,"error":"not found"}`, לא `Not found` בטקסט.
- **WiFi:** timeout — המצב האוטומטי המקומי ממשיך גם בלי רשת.
- **דשבורד:** סימולציית חוק בקרה בלבד (`control.js`). אין Cloud, אין התחברות, אין לוח זמנים — אלה לא קיימים בקושחה.
- **גבולות צפייה:** OLED 40° (הרחב ביותר), QLED 30°, LED/VA 20°.

**הידור:** הקושחה מתקמפלת ל־ESP32 (core 3.3.12 ו־2.0.17, נמדד 27.9.2026). לפני כן היא לא התקמפלה בגלל `min(float, double)`. זה הידור בלבד, לא ריצה על לוח. פירוט: [docs/TESTING.md](docs/TESTING.md).

מה **לא** עובד: אין ESP32 מחובר לדמו, אין מדידת בוהק אמיתית, ואין הרכבה מכנית שנשאה מסך. הומינג, מפעיל נעילה עצמית וגאומטריית הכתם — פתוחים (ראו [מפרט](https://swissystem7.github.io/SmartMount/spec/)). מכונת המצבים ה«בטוחה», מספרי התזמון/הספק/הסוללה ותוכנית ה-HIL הם מודלים ומסמכים על המחשב, לא קושחה שרצה ולא מדידת מעבדה.

## מה המחקר מצא

פסק דין שוק: **PARK** — לא לבנות חומרה מסחרית סביב הסיפור הזה. הפירוט: [RESEARCH.md](RESEARCH.md).

פסק דין הכנסה: **אין נתיב הכנסה.** לא רישוי, לא ערכת מייקרים, לא ספונסרשיפ. זה פריט תיק עבודות. הפירוט עם מחירים וקישורים: [MONETIZATION.md](MONETIZATION.md). הדף למגייסים: [מקרה הנדסי](https://swissystem7.github.io/SmartMount/case/).

1. **אף תושבת ממונעת מסחרית לא עושה הטיה אוטומטית לפי חיישן אור.** [Vogel's MotionMount TVM 7675](https://manuals.vogels.com/en-us/tvm7675_pro.html) מסתובב בהדלקה ובמדריך כתוב במפורש שאין הטיה. הקרוב ביותר היה [Sanus LMT15](https://www.sanus.com/en_US/products/tv-mounts/lmt15/) (2009) והוא **הופסק**.
2. **השוק פתר בוהק בציפוי הפאנל, לא בזרוע.** [Samsung Glare Free OLED](https://www.samsung.com/us/tvs/oled-tv/highlights/) ודירוגי [RTINGS לחדר בהיר](https://www.rtings.com/tv/reviews/best/bright-room).
3. **מה היה פותח את זה מחדש:** ראיון עם 10 בעלי [MantelMount](https://www.mantelmount.com/products/mm815-motorized-drop-down-swivel-tv-mount) או MotionMount — «האם היית משלם עוד $150–$300 על הטיה אוטומטית לפי חיישן אור?» אם פחות משניים אומרים כן בלי היסוס — לגנוז סופית.

## סנכרון קבועים

מקור האמת: [`config/control-params.json`](config/control-params.json). אחרי עריכה:

```
node scripts/sync-control-params.js
```

הסקריפט ממלא בלוק מסומן ב־`firmware/smart_mount.ino` ומייצר את `src/lib/control-params.js`. הדשבורד והמעבדה טוענים את אותו קובץ JS (בלי bundler). הבדיקות נכשלות אם ה־JSON והקוד שנוצר מתפצלים.

## Sentry ו־Codecov

- **Sentry:** מוגדר דרך `<meta name="sentry-dsn" content="__SENTRY_DSN__">` ב־`index.html` וב־`about.html` ומודול `src/lib/sentryLoader.js`. ללא DSN תקף (סוד `SENTRY_DSN`), Sentry אינו מופעל ואינו שולח דבר.
- **Codecov:** צעד העלאת כיסוי בדיקות ב־CI (`.github/workflows/validate.yml`) ופקודת `npm run coverage` (`tools/codecov.js`). בהיעדר `CODECOV_TOKEN`, ההעלאה מדולגת בשקט והבדיקות מצליחות.

## כנות

- הדמו מציג נתוני סימולציה. הבאנר בדשבורד אומר את זה במפורש.
- BOM של ₪35–50 שהופיע בהאקתון הוא ESP32 + חיישן + מנוע בסיסי — בלי פלדה, בלמים, UL/TÜV או אחריות לנפילת מסך. הטווח הכנה במפרט: אלקטרוניקה ≈₪110–220; תושבת שנשאת מסך הרבה יותר.
- אין מנוי, אין אחריות יצרן, אין סליקה. מסמך ההאקתון שדיבר על Cloud ₪9.90 הועבר ל־[docs/archive/](docs/archive/).

## Development (English)

Node 20 or later, no npm dependencies. Works the same on Windows, macOS and Linux.

```
npm ci       # uses package-lock.json; installs nothing
npm test     # node --test
npm run smoke        # optional: 390px headless check, needs Playwright installed
npm run sync-params  # after editing config/control-params.json
```

End-to-end tests (Playwright, desktop + 360px mobile, no network) live in `e2e/` with their own `package.json`, so the site and `npm test` stay dependency-free:

```
npm --prefix e2e ci && npm --prefix e2e exec playwright install chromium   # once per machine
npm run test:e2e     # installs e2e/ from its lockfile, serves the repo on 127.0.0.1:4174, runs e2e/tests
```

They cover the home page (room, faults, arm) and navigation, every page in Hebrew RTL without sideways scroll, the case filter, the dashboard control law (glare, failed sensor, manual), the lab fault console (dead sensor, `deg=99`, WiFi cut, panel switch) and the torque calculator.

How the pieces fit: [ARCHITECTURE.md](ARCHITECTURE.md). What the tests prove: [docs/TESTING.md](docs/TESTING.md). On Windows, keep LF line endings (`.gitattributes` enforces them); a CRLF checkout breaks the firmware hash test.
