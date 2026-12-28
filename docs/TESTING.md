# אסטרטגיית בדיקה

SmartMount נבדק **על המחשב**, בלי לוח ובלי תלויות (`npm test` → `node --test`).
הקושחה ב־`firmware/smart_mount.ino` **לא רצה מול חומרה**. הבדיקות לא טוענות אחרת.

## מה הבדיקות מוכיחות

| שכבה | קבצים | מה ננעל |
|---|---|---|
| חוק בקרה | `test/control.test.js`, `firmware-mirror.test.js` | יחס בוהק, דד-בנד, גבול פאנל, HOLD על כשל חיישן. המראה **קורא את ה־`.ino`** ומשווה נוסחה ל־JS |
| יעד מול מיקום | `test/deadband-target.test.js`, `set-panel-retarget.test.js`, `target-quantised.test.js` | דד-בנד ו־HOLD נמדדים מול `targetAngle`, לא מול `currentAngle` המפגר; `set-panel` מצמיד את היעד ולא הופך תנועה; היעד הוא הצעד המכומת (`angle == target` בהגעה) |
| קבועים | `test/control-params.test.js`, `firmware-min-types.test.js` | JSON = JS שנוצר = בלוק ב־`.ino`; אופרנדי `min`/`max` ב־`.ino` כולם float (בלי `(double)` ובלי ליטרל double) |
| קוונטיזציה | `test/target-quantised.test.js`, `lroundf-float32.test.js` | `moveToAngle` ב־JS מחשב כמו הלוח: מכפלה ב־float32 ואז `lroundf` (חצי **מתרחק מאפס**, לא `Math.round`); `target` הוא float32 כמו `targetAngle` |
| חוזה HTTP | `test/protocol.test.js`, `emergency-stop.test.js`, `protocol-demo-target.test.js`, `protocol-ui.test.js`, `protocol-methods-ui.test.js` | חמישה נתיבים (כל נתיב ב־`ROUTES` רשום ב־`.ino`), `parseFloatArg` = `strtof` (רווח לבן מוביל, hex, גלישת float32), `type` = `strtol` בצריכה מלאה (`type=foo` → 400), `/stop` = אוטו כבוי ואז `stepper.stop()`, נתיב לא מוכר או method שגוי → 404 בגוף JSON (`onNotFound`), לא text/plain; דף `protocol/` מדווח אחרי `set-angle`/`set-panel` את אותו `target` מוצמד ומכומת כמו הלוח (node:vm על הסקריפט שבדף); סנכרון כפתורי נתיב וקיצורי דוגמה עם מצב aria-pressed; סרגל השיטה מאפשר להגיע ל־405 (PUT על נתיב רשום) ול־404 (כל שיטה שגויה אחרת) בלי לשנות מצב, ובחירת נתיב מחזירה את השיטה שהנתיב רשום בה |
| חיישנים | `test/bh1750-begin-addr.test.js`, `status-lux-null.test.js` | שני ה־BH1750 מקבלים את הכתובת גם ב־`begin()` (ברירת המחדל של הספרייה דורסת את הבנאי ל־0x23 — שני האובייקטים קראו את החיישן העליון והיחס היה 1 תמיד); `begin()` שנכשל מדפיס שורה ל־Serial; `/status` מדווח קריאה כושלת כ־`null` ולא כ־lux שלילי (0 lux אמיתי עובר) |
| מעבדה | `test/lab-stop.test.js`, `lab-ui.test.js` | הסקריפט של `lab/` רץ ב־`node:vm` עם DOM מזויף: `/set-angle` ואז `/stop` → אוטו כבוי, יעד = הצעד הנוכחי, הטיקים הבאים לא מזיזים; הכפתור מחווט לאותה קריאה; סנכרון כפתורי כשל, מצב אוטו, ושקר אתחול עם מצב aria-pressed ונגישות; תרחישי תאורה בחדר מסונכרנים עם הסליידרים (כולל חזרה לתרחיש), הסליידרים נעוצים LTR מול סצנה LTR עם `aria-valuenow`/`aria-valuetext`, חצי המקלדת מזיזים את מקור האור, והיומן מדווח מספר הודעות ונקי בכפתור |
| מומנט | `test/torque.test.js`, `torque-tilt-domain.test.js`, `spec-presets.test.js`, `spec-torque-ui.test.js` | `τ=mgd cosθ`, נפילה בלי תולעת; הטיה מעבר ל־±90° נדחית (לא מומנט שלילי → «מחזיק»), `verdict` זורק על NaN; סנכרון כפתורי פריסט מסך, זווית הטיה ושחזור קושחה מול הסליידרים ומצב aria-pressed |
| אופטיקה | `test/optics.test.js`, `optics-params.test.js`, `geometry-ui.test.js` | lux ≠ nits, ארבעת מקרי אי-הסכמה; הסף ורצפת ה־lux באים מ־`CONTROL_PARAMS` ולא מעותק שני, ועמוד `geometry/` טוען את `control-params.js` לפני `optics.js`; סנכרון כפתורי תרחיש גאומטריה וסוג מקור בוהק עם הסליידרים ומצב aria-pressed |
| מכונת מצבים | `test/fsm.test.js`, `fsm-matrix.test.js`, `fsm-angle-error.test.js`, `fsm-stop.test.js`, `fsm-ui.test.js`, `fsm-events-ui.test.js` | `.ino` בלי enum/הומינג/WDT; **כל** תא 2×16 ו־11×16 מול הטבלה (כולל `STOP` = `POST /stop`); וריאנטים (אין מפסק, תקציב סטול, עצירה באמצע מהלך); סנכרון כפתורי תרחיש וטבלת FSM עם מצב aria-pressed; סרגלי קבוצות אירועים, מצב aria-pressed לאירועים וניקוי יומן |
| מעבדה — גרף יחס | `test/ratio-history.test.js`, `lab-ui.test.js` | חיתוך ל־150 דגימות, קריאה כושלת (`null`) פותחת רווח ולא נופלת לאפס, קנה מידה וקו סף; בדף: דגימה כל טיק חמישי |
| מעבדה — כיול בהדמיה | `test/lab-ui.test.js` | הסליידרים משנים את ההחלטה, את הזרוע ואת קו הסף; הערכים נשמרים, איפוס מחזיר 3.0 / 5.0 / 1.0, ותגית «שונה מהקושחה» מופיעה רק כשיש הבדל |
| מעבדה — מצב לילה (הצעה) | `test/quiet-hours.test.js`, `lab-ui.test.js` | חלון שחוצה חצות, חלון באותו יום, קצוות וקלט שגוי; בדף: בתוך החלון היעד 0° והזרוע לא זזה, מחוצה לו החוק הרגיל, ופקודה ידנית עדיין עובדת. אין לוח זמנים בקושחה |
| חוק עם ספים אחרים | `test/control-with-params.test.js`, `lab-params.test.js` | `withParams` על ערכי הקושחה זהה לחוק הקושחה על אותה רשת קלטים, סף נמוך מטה מוקדם יותר, דד-בנד נשמר; טווחים, עיגול לצעד, ואחסון שבור חוזר לערכי הקושחה |
| מעבדה — יעד | `test/lab-target-mirror.test.js` | הסקריפט של `lab/` רץ ב־`node:vm` עם DOM מזויף: היעד הוא הצעד המעוגל (`angle == target` בהגעה), `/set-panel` באמצע מהלך מצמיד את היעד ולא את הזווית המפגרת, דגימה בתוך הדד-בנד לא משכתבת `targetAngle`, HOLD מחזיק את היעד בזמן שהזרוע ממשיכה |
| תזמון | `test/timing.test.js`, `timing-summary.test.js`, `runtime-presets.test.js`, `runtime-loop-presets.test.js` | `setMaxSpeed(MAX_SPEED_SPS)` / `SAMPLE_PERIOD_MS` בקושחה, הערכים מ־`config/control-params.json` (500 / 2000 ms) ו־`timing.js` קורא אותם משם; 20–40° הם משולש; HTTP 20 ms מרעיב פולסים; הבזק 400 ms מתפספס ב־80%; סנכרון כפתורי פריסט תזמון, פאנל, תרחישי לולאה ותרחישי WiFi עם הסליידרים ומצב aria-pressed, תיקון כיוון סליידרים ב-RTL (‏dir=ltr ו-direction:ltr) ו-aria-valuetext עם יחידות; aria-live על ארבעת הפסקי הדין |
| הספק | `test/power.test.js`, `power-best-pack.test.js`, `power-peak-phase.test.js`, `power-ui.test.js`, `power-presets-ui.test.js` | I²R החזקה > USB 5 V; סלילים 24 שעות הם מחמם; פאוורבנק לא מזין 12 V; תולעת הופכת 3S ל־UPS; שיא `motorPhasePeakMa` הוא זרם הפאזה של הקורא ולא תווית 17HS4401; סנכרון כפתורי מצב צריכה וחבילת סוללה עם aria-pressed; פריסטי תרחישי יום עבודה ויעדי שעות סוללה מסונכרנים עם הסליידרים ומצב aria-pressed, סליידרים ב-dir=ltr עם aria-valuetext |
| HIL | `test/hil.test.js`, `hil-example-1.test.js`, `hil-ui.test.js`, `hil-hazard-ui.test.js` | 13 מקרים, `STATUS=never-run`, HIL-10 אוסר טלוויזיה; `docs/HIL.md` כולל לפחות דוגמה אחת עם תוצאה צפויה ומדומה; סנכרון כפתורי סינון מתקן HIL עם מצב aria-pressed, שימור DOM ומצב ריק; סינון לפי רמת סיכון (כפתורים + כרטיס KPI במקלדת) משולב עם סינון המתקן, מונה תוצאות aria-live ואיפוס מסננים במצב ריק |
| חלופות | `test/alts.test.js`, `alts-search.test.js`, `alts-ui.test.js` | הדמו בחר צעד+יחס+מסגרת+החזקה+שקר אפס; מפעיל קווי+תולעת+מפסק הם «למוצר»; סנכרון צ'יפים של חיפושים נפוצים, כפתור נקה, מצב ריק ומצב aria-pressed |
| הידור | `test/firmware-build.test.js` | אין `min(float, double)`; רשומת ההידור תואמת ל-sha256 של ה-`.ino` |
| מקרה הנדסי | `test/case.test.js`, `case-ui.test.js` | פסק דין portfolio-only; באגים «תוקנו במקור» לא «אומתו על חומרה»; סינון חומרה וגלילת טבלה; HIL נשאר never-run |
| דשבורד — ממשק וזווית | `test/dashboard-target-step.test.js`, `dashboard-ui.test.js` | הסקריפט של `dashboard/` רץ ב־`node:vm` עם DOM מזויף: הזווית המוצגת היא הצעד המעוגל (`moveToAngle().target`, 12.3° → 12.24°) באוטו, בידני ובהחלפת פאנל; CLAMP נקבע מפלט החוק, כי גבול QLED מעוגל ל־29.88°; HOLD מחזיק את המוצג; כפתורי תרחיש מהיר, תיקון כיוון סליידרים ב-RTL (‏dir=ltr ו-direction:ltr) וסנכרון נגישות aria-pressed ו-aria-live |
| רשימת חלקים | `test/bom.test.js`, `spec-bom-filter.test.js` | כל פריט עם מזהה ושם ייחודיים; `getBomItems` מחזיר עותק שאי אפשר להשחית דרכו; סנכרון כפתורי סינון חומרים ב-spec עם aria-pressed והודעות aria-live |
| בטיחות | `test/safety.test.js`, `spec-safety-ui.test.js` | `getSafetyGuidelines` מחזיר הנחיות חשמל ומכניקה עם מזהה יציב ומיטיגציה, כעותקים שלא משחיתים את המקור; `safety.js` בתבנית UMD + `SM_SAFETY`; סנכרון כפתורי סינון בטיחות ומצב aria-pressed בעמוד המפרט |
| משוב | `test/feedback.test.js` | `FEEDBACK_URL` שווה למחולל ונשאר קישור טופס קבוע בלי פרמטרים נוספים |
| התקנה | `test/install.test.js` | `package-lock.json` קיים ותואם ל־`package.json` (בלעדיו `npm ci` ו־`npm audit` נכשלים), אין תלויות npm, `engines.node` ≥ 20, ו־`.gitattributes` נועל LF כדי שצ׳קאאוט ב־Windows לא ישבור את ה־sha256 של ה־`.ino` |
| תיקוני CT-001 | `test/control-custom-limit.test.js`, `power-move-pulse.test.js`, `hil-board-log.test.js` | גבול CUSTOM חייב להיות מספר סופי ולא שלילי (NaN/Infinity/שלילי נדחים, לא זווית NaN או 235°); עם תולעת ופאוורבנק `sizeBattery` מחזיר `pack-cannot-move-pulse` ולא «סלילים דלוקים»; `validateBoardRunLog` מזהה את שורת `IP: ` שהקושחה באמת מדפיסה |
| גודל PR | `test/pr-split.test.js` | תקציב ה־400 שורות של auto_merger; `--numstat` מפוענח (בינארי = 0, שינוי שם → הנתיב החדש), פיצ'ר שנכנס בתקציב לא נחתך בין PR-ים, כל פלח ≤ התקציב, אף קובץ לא נעלם או מופיע פעמיים, וקובץ בודד שגדול מהתקציב מדווח ולא מוסתר |
| עמודים | `test/pages.test.js`, `404-ui.test.js`, `landing-ui.test.js` | כל עמוד RTL עם skip-link ובאנר כנות; דף 404 מסונכרן עם הניווט המלא של התיק ההנדסי; תפריט עוד מיושר עם inset-inline-end שלא יגלוש שמאלה; הדשבורד והמעבדה מריצים את חוק הבקרה המשותף; אין מוצר ענן מזויף; דף נחיתה עם נגישות מקלדת, ניגודיות כפתורים ומגבלות פאנל דינמיות |
| עמוד הבית | `test/room.test.js`, `home-flow.test.js` | כל דגימה בחדר היא `compute()` אחד של חוק הבקרה המשותף; זמן התנועה תואם ל־`timing.js`; חיישן מת מחזיק, 99° נעצר בגבול הפאנל, אתחול באמצע מוסיף על זווית שנשכחה; הזרוע מדברת לפי `sizeMount()`; הדף נלחץ מקצה לקצה על DOM מזויף, וכל הקבצים מקומיים ויחסיים. ערכי ה־lux בחדר מומצאים, לא נמדדו |
| ניטור וכיסוי | `test/sentryCodecov.test.js` | Sentry לא נטען ללא DSN תקף ולא שולח PII; Codecov מדלג בשקט ללא טוקן; אין סודות מקומטים |

הבדיקות של ה־FSM והתזמון **קוראות את ה־`.ino`**. אם מישהו יוסיף הומינג או ישנה את 500/200/2000 בלי לעדכן את המודל — `npm test` ייכשל.

כל קובץ בדיקה שהטבלה מזכירה חייב להתקיים (`test/testing-doc.test.js`), כדי שהמפה לא תצביע על בדיקה שנמחקה או ששמה שונה.

## הידור ל-ESP32 (בלי לוח)

נמדד ב־27.9.2026 עם `scripts/compile-firmware.sh` (arduino-cli 1.3.1, FQBN `esp32:esp32:esp32`, ‏BH1750 1.3.0, ‏AccelStepper 1.64, ‏ArduinoJson 7.4.3).

| | core 3.3.12 | core 2.0.17 |
|---|---|---|
| לפני (master ‏1cdee92) | **נכשל**: `smart_mount.ino:114: no matching function for call to 'min(float, double)'` | **נכשל**: אותה שגיאה |
| אחרי (הסרת `(double)` בשורה 114) | עובר. Flash ‏964,756 בתים (73%), RAM ‏48,888 בתים (14%) | עובר. Flash ‏786,933 בתים (60%), RAM ‏45,516 בתים (13%) |

השגיאה נכנסה בקומיט התיקון `bd675fd` (13.8.2026). כלומר, עד 27.9.2026 הקושחה לא התקמפלה בכלל.
`test/firmware-build.test.js` נועל את זה בשתי דרכים: אין `min`/`max` עם `(double)`, וה-sha256 של ה-`.ino` שווה למה שנרשם ב-`BUILD` ב-`src/lib/case.js`. משנים את הקושחה? צריך להדר מחדש ולעדכן את הרשומה, או להוריד את הטענה.

הידור הוא לא ריצה. אזהרה שנשארה ב-`--warnings all`: ‏`StaticJsonDocument` מסומן deprecated ב-ArduinoJson 7.

## גודל ה-PR: תקציב 400 שורות

auto_merger (‏control#42) ממזג PR רק אם הוא משנה **עד 400 שורות** (הוספות + מחיקות). ‏PR גדול מזה פשוט נשאר פתוח — ‏`#158` עמד על 508 שורות ולא נגעו בו. לכן מודדים **לפני** שפותחים:

```sh
npm run pr-size                      # master...HEAD; גם --budget N ו---json
npm run pr-size -- master...my-br    # כל טווח git
```

יציאה 0 = נכנס בתקציב, 1 = לא נכנס (אפשר לחסום דחיפה), 2 = שגיאת שימוש או git. כשהדיף גדול מדי הסקריפט מציע חלוקה לפלחים שכל אחד נכנס בתקציב. יחידת החלוקה היא **פיצ'ר ולא תיקייה**: ‏`power/index.html`, ‏`src/lib/power.js` ו-`test/power-ui.test.js` נשארים יחד, אחרת היה יוצא PR עם עמוד בלי המודול שהוא טוען. פיצ'ר שלבדו גדול מהתקציב נחתך לפי קבצים, וקובץ בודד שגדול מהתקציב מדווח בנפרד — אין חלוקה שתציל אותו, צריך לכתוב אותו קטן יותר או למזג ביד.

החלוקה מודדת שורות, לא תלויות. היא מציעה; מי שפותח את ה-PR-ים אחראי שכל אחד יעבור `npm test` בנפרד.

## מה אי אפשר לבדוק בלי לוח

- BH1750 באמת מחזיר ערך שלילי בכשל (הספרייה טוענת; לא ראינו על האוסצילוסקופ).
- מתיחת שעון I²C / תקיעת `Wire` מול שני כתובות 0x23/0x5C.
- פולסי STEP אבודים כש־`handleClient` חוסם — המודל אומר שזה אפשרי; אין לכידת לוגיקה.
- חריקת תמסורת, הילוך חוזר, פספוס מפסק קצה (אין מפסק).
- כיול יחס lux מול כתם השתקפות אמיתי. האלגוריתם **לא כויל**.
- מומנט החזקה אמיתי של מק״ט NEMA17 מסוים, או זרם chopper במנהל.

## תוכנית HIL

שלושה-עשר מקרים, אפס רצו. המסמך: [HIL.md](HIL.md). העמוד: [`hil/`](../hil/). הנתונים: `src/lib/hil.js`.

ה-GitHub Actions היחיד כאן הוא `.github/workflows/validate.yml`: מריץ את אותה חבילת בדיקות (`npm test`) על כל push ו-pull request. הוא לא ממזג, לא דוחף בכוח ולא פורס. הבדיקות רצות גם במכונה המקומית.
