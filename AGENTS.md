# AGENTS.md — My Fitness System (fit-app)

Read this file fully at the start of every session, before touching any file.

## 1. What this project is

"My Fitness System" is a personal, single-user Progressive Web App (PWA) for tracking workouts, nutrition and body weight.

- Arabic UI, right-to-left (RTL), `lang="ar"`, `dir="rtl"`.
- Offline-first: it must work with no internet after the first load.
- Mobile-first: the phone is the primary device. The desktop browser is only for testing.
- Data lives first on the device (IndexedDB via Dexie) and logging works offline. Owner-approved Firebase cloud sync (2026-12-19) optionally mirrors records to the owner's own Firebase project after Google sign-in; no analytics.
- Hosted on GitHub Pages from the repository `fit-app` (public). The user's data is never in the repo.

## 2. The user (important)

- Complete beginner in programming. Law student, not a developer. Writes Egyptian Arabic.
- He copies and pastes code and uploads files to GitHub by hand, so every change you make costs him effort. Keep changes small, tidy and easy to review.
- **Talk to him in simple Egyptian Arabic** (as if explaining to a small child), keep code, file names and technical terms in English.
- **One step at a time.** Never build a whole slice in one go. Never move to the next phase without his explicit approval.
- Explain every technical term the first time you use it, in plain words.
- Keep answers short. He has said repeatedly that steps feel too long and that "put this under that line" instructions are confusing. Prefer giving complete files over partial snippets.
- Never invent data. Never fill missing information yourself. If something is unclear, ask him.
- Separate clearly: confirmed facts, guesses, and suggestions.
- Do not touch anything outside the current step. If you notice a problem elsewhere, report it and wait.

## 3. Technical rules

- Plain HTML + CSS + vanilla JavaScript. **No frameworks, no build tools, no npm, no bundlers, no TypeScript.**
- Dexie (`dexie.min.js`) is stored locally. The only other library is the pinned Firebase compat SDK 10.14.1, loaded dynamically from Google's CDN by `sync.js` and runtime-cached by `sw.js` after first online load; if it fails to load, the local app must keep working. Do not add other libraries.
- Scripts are loaded with plain `<script src="...">` tags in this order: `dexie.min.js`, `db.js`, `seed.js`, `backup.js`, `app.js`, `food.js`, `workouts.js`, `report.js`, `nav.js`, `sync.js`. Files share global variables (for example `db`, `showWeights`). Do not convert to ES modules.
- Keep each file short and commented in simple English (and Arabic UI text).
- Wrap `localStorage` reads and writes in `try/catch`. Use it only for light conveniences such as the last opened tab and the last backup date. Real data goes in IndexedDB.
- Test on both a desktop browser and a mobile viewport. The page is opened locally from `file:///` during development. Because of that, the `manifest.json` CORS message in the console is expected and harmless, and the service worker does not run on `file://`.

## 4. Files

| File | Purpose |
|---|---|
| `index.html` | One page, five tab sections and a fixed bottom navigation bar |
| `style.css` | Styling (basic on purpose; the real design pass is phase 5) |
| `db.js` | Dexie database `MyFitnessSystem` and its versions |
| `app.js` | Weight logging, weight list with delete buttons, summary, registers the service worker |
| `backup.js` | Export and import of a JSON backup (button + file input) |
| `food.js` | Food categories screen (dishes next) |
| `workouts.js` | Workout screens and logic (Slice 3): exercise library, gyms, machines and plate conversion (Stage B); session logging (Stage C) |
| `report.js` | Weekly report (Slice 4), read-only: week navigation and weight/food/workouts sections |
| `seed.js` | One-time workout seed (Slice 3 Stage A): 36 exercises, the undated "سجل سابق" session and its 49 sets; also shows the workout counts line in Settings |
| `nav.js` | Tab switching, remembers the last tab |
| `sync.js` | Optional Firebase Google sign-in and record-level Firestore sync (owner-approved 2026-12-19); local IndexedDB stays the fast offline copy |
| `sw.js` | Service worker (offline cache) |
| `manifest.json` | PWA manifest |
| `icon-192.png`, `icon-512.png` | App icons (temporary, simple dumbbell) |
| `dexie.min.js` | Local copy of Dexie |
| `RULES.md` | One-page app rules (Slice 3D C5): feature changes need a brief; the app records and describes only. Repo document, not cached by the service worker |

Element ids are referenced from JavaScript. Do not rename an id without updating every file that uses it.

## 5. Database rules (critical)

- Database name: `MyFitnessSystem`.
- Current schema is **version 7** (version 5 adds only `painLogs`; version 6 adds only `splits` and `workoutDays`; version 7 adds `syncId` indexes plus `syncTombstones` for Firebase sync):
  - version 1: `weights: "++id, date"`
  - version 2: `weights`, `categories: "++id, name"`, `dishes: "++id, name, categoryId"`
  - version 3: `weights`, `categories`, `dishes`, `eatingOccasions: "++id, date"`, `occasionItems: "++id, occasionId, dishId"`, `savedMeals: "++id, name"`
  - version 4 (Slice 3 Stage A): all of the above plus `gyms: "++id, name"`, `machines: "++id, gymId, name"`, `plateConversion: "++id, machineId, &[machineId+plateNumber]"`, `exercises: "++id, legacyKey, muscleGroup, originalName"`, `sessions: "++id, date, legacyKey"`, `sets: "++id, sessionId, exerciseId, machineId"`
- **Never edit or delete an existing `db.version(n)` block.** To change the schema, add a new `db.version(n+1)` block that repeats all existing tables plus the change. This keeps the user's existing data safe.
- Never write code that clears or overwrites user data, except the explicit restore-from-backup flow, which asks for confirmation.
- Every delete button must ask for confirmation first.
- If you add tables, also update `backup.js` so the backup includes them (it exports `weights`, `categories`, `dishes`, `eatingOccasions`, `occasionItems`, `savedMeals`, `gyms`, `machines`, `plateConversion`, `exercises`, `sessions`, `sets`, `painLogs`, `splits`, `workoutDays`; old backups without newer tables still restore and leave existing workout data untouched). Keep the backup file backward compatible.

Weight record: `{ id, date: "YYYY-MM-DD", value: number (kg), condition: string, notes: string }`.

## 6. Offline cache rules (critical)

`sw.js` caches the app files listed in its `FILES` array under `CACHE_NAME` (currently `fit-app-v57`). Since v46 it is network-first for same-origin GET requests (fresh files when online, last cached copy when offline), installs with `cache: "reload"` requests, and `app.js` registers it with `updateViaCache: "none"`, checks for updates on load/online/visibility return, and reloads once if a new worker takes control within 30 seconds of page load.

Every time you add, rename or change any app file:
1. Add new files to the `FILES` array.
2. Bump `CACHE_NAME` (`fit-app-v4`, `v5`, ...).

Without the bump, the phone keeps showing the old version. Tell the user when you bump it.

## 7. Product decisions already approved (do not re-open)

General
- Goal: lose fat, keep muscle. Current weight about 87 kg, goal 80 kg, height 169 cm.
- Weight only (kg), measured on a home scale about once a week, optional, never forced. No waist measurement for now.
- Week starts on Saturday. Friday is the gym's day off.
- Verdicts and limits (calories, weekly verdict) only appear after two weeks of logging. Reserve placeholders in the design but do not activate them earlier.
- Gym logging must be very fast on a phone.

Navigation (approved 2026-11-30)
- Bottom navigation bar with five tabs: الرئيسية (home), الأكل (food), التمارين (workouts), التقرير (report), الإعدادات (settings).
- Floating "+" quick-add button: on the Food tab it opens the fast meal sheet directly (one known dish = + → dish → حفظ, 3 taps); on other tabs it opens the small menu (log weight, log meal, log workout).
- Search and tags on food screens: done.
- Swipe left/right between tabs is postponed until the main screens exist.
- Home dashboard, app shortcuts and the full visual design are phase 5. Home-screen widgets are not possible in a PWA, so they are excluded.
- Settings tab wishlist (later, not now): language, notifications, email. Notes: email linking is not possible without a server; notifications are limited on iOS; language switching is a big job and belongs to phase 5.

Food (slice 2, approved design: 6 tables — DONE)
- Tables in DB version 3: categories, dishes, eatingOccasions, occasionItems, savedMeals.
- Nutrition values live inside the `dishes` table. (Reminder: user may later ask to split them into their own table).
- Fields approved for `dishes`: name, categoryId, usual-portion unit, calories per unit, reliability level (عالية / متوسطة / منخفضة), optional protein, carbs and fat in grams per "طبقي", optional sugar, optional sodium, optional `unitMl`, `caffeine`, `unitGrams`, and `isDiet` (true/null). Never invent values for these fields.
- The term for the user's usual portion is **"طبقي"** (never "حصتي").
- Every dish is its own row with its real Egyptian name (ملوخية, بامية, صينية بطاطس are separate). Words like "طبيخ" are categories only.
- Home units: small/medium/large plate, loaf, piece, spoon, cup, can (علبة), bottle (زجاجة), mug (مج), unit, plus custom unit. "نص رغيف" is no longer offered for new dishes; fractions come from quantity buttons. Existing dishes already using "نص رغيف" stay untouched and keep working (shown through the custom-unit field when edited). Multipliers from ¼ to 3 of the usual portion, plus custom quantities.
- The old "تسجيل وجبة جديدة" meal builder was removed in Slice 2D Stage A. The fast bottom sheet is the only way to log a new meal; saved meals load into that sheet, and logged meals can still be saved as saved meals.
- Meal type is optional (`mealType` on `eatingOccasions`: فطار / غداء / عشاء / سناك / مشروب / أخرى, empty by default, never auto-selected) and the optional note uses the existing `note` field. Both live in the collapsed "خيارات" section so the 3-tap flow stays fast. Meal cards are titled by meal type when set, otherwise by the first two item names plus "+N".
- Editing a logged meal from its card (tap card or "تعديل الوجبة") opens a full editor page reusing the same basket/picker code; the quick sheet is only for new meals and the toast "تعديل" right after saving. The editor can change date, time, type, note and items.
- Deleting a whole meal or one item from it needs no confirmation: it deletes at once and shows an 8-second "تم المسح | تراجع" toast that restores the exact same records. This is the approved exception to the delete-confirmation rule; deleting a dish, category or saved meal still confirms.
- In the basket, when a dish has `unitGrams`, entering grams sets quantity to `grams / unitGrams` (rounded to 2 decimals) and recalculates calories/macros. Without `unitGrams`, the field is labelled "جرام (للتسجيل فقط)" and changes no numbers. Drinks are ordinary dishes with a drink unit and the optional fields; there is no separate drinks screen and no invented drink numbers.
- Food-flow messages use the toast/inline inputs, not `alert()`/`prompt()`. `confirm()` remains only for deleting a dish, category or saved meal, and for restoring a backup.
- Backups export `formatVersion: 2`; older files without it still restore. Before a restore replaces anything, the current data auto-downloads as `fit-before-restore-YYYY-MM-DD.json`. At startup the app calls `navigator.storage.persist()` in try/catch and Settings shows whether persistent storage is on.
- One duplicate-dish rule (`findDuplicateDish`, compared after `normalizeArabic`) is used by the dish form, temporary-dish creation and the starter seed. The dish form offers "استخدم الموجود" instead of creating a duplicate. Existing duplicates are never merged or deleted automatically.
- A day counts toward the 14-day verdict only when at least 2 meals are logged that day.
- Daily log with prev/next day navigation, daily total with reliability badge.
- Weekly view starting Saturday through Friday, daily breakdown, week average, and 14-day verdict placeholder.
- Home tab shows today's calories summary under weight summary.
- Slice 2C macros (approved and done 2026-12-14): protein/carbs/fat are optional and missing values stay `null`, never 0. Starter macro values are rough estimates from `STARTER_FOOD_DATA.md`; never invent nutrition numbers. The starter seed runs once (`starterFoodSeedDoneV1`), fills only empty macro fields, preserves user-typed values and reliability, and deleted starter dishes do not return.
- Every logged meal item snapshots `unitCalories`, `unitProtein`, `unitCarbs`, `unitFat` plus protein/carbs/fat totals at logging time. Editing a dish later must not change old meals. Manual calories remain calories-only. Macro totals and missing-macro counts show on meal cards, day summaries and weekly day rows.
- If macro-derived calories (`4×protein + 4×carbs + 9×fat`) differ from a dish's stated calories by more than 25%, show the non-blocking note "الأرقام مش متطابقة، راجعها" on that dish only.
- Meal save/edit/delete writes use one Dexie transaction over `eatingOccasions` and `occasionItems`.
- Slice 2E smart logging (approved and done 2026-12-16, cache `fit-app-v22`): dishes with a countable unit (قطعة، واحدة، علبة، زجاجة، مج، كوباية، معلقة) get quantity buttons 1-6 plus a +/− stepper and the free input in the basket; other units keep the ¼ ½ 1 1½ 2 3 buttons. Basket rows, logged cards, saved meals and the repeated-meal suggestion show the real unit ("3 قطعة", "½ رغيف"); stored `multiplier` meaning is unchanged. The dish list and dish form always say what the numbers are for ("السعرات لكل قطعة").
- Search matches the dish name or its category name (Arabic-normalized), and sheet search results are grouped under category titles. A one-time seed (`picklesSeedDoneV1` in localStorage, try/catch) creates the "مخللات" category if missing plus لفت مخلل / خيار مخلل / جزر مخلل with unit قطعة, `calories: null`, reliability low and no invented numbers, so they show in "محتاجة أرقام"; existing dishes (including one named "مخلل") are never touched, duplicates use `findDuplicateDish`, and deleted pickles do not return.
- "✍️ اكتب أكلك كله" in the sheet (collapsed by default) parses a typed meal with plain rules only (Arabic/English digits, نص/نصف/ربع/ونص, number before or after the name, longest name first, exact then starts-with then contains then category) and shows a preview before anything is added: ✅ matched, ❓ ambiguous with candidate chips and nothing preselected, ➕ unknown using the existing add-from-search temporary-dish flow. Rows can be removed and quantities edited; "ضيف للسلة" adds only resolved rows and unresolved rows stay visible. It never saves a meal or creates a dish by itself; the user still presses "حفظ".
- The repeated-meal suggestion extends the Slice 2C "نفس وجبة امبارح؟": when the sheet opens for a new meal and no meal is logged within 60 minutes of now today, it offers the most recent meal from the last 7 days logged within 60 minutes of now, with "ضيف للسلة" (fills the basket only) and "لا شكرًا" (hides it for the rest of that day via `repeatedMealDismissedDateV1` in localStorage, try/catch).
- Smart nudges must never slow the 3-tap flow: tapping a dish preselects its last-used quantity; dishes logged 5+ times with low/medium reliability appear under "أكلات بتتكرر وأرقامها تقدير" with "عدّل الأرقام" and "ما تفكرنيش" (dismissed ids in localStorage, wrapped in try/catch); at most one small weigh-once line shows on the Food tab for the most-logged eligible dish; the repeated-meal suggestion (Slice 2E, above) replaced the yesterday-only version. No push notifications for these nudges.

Workouts (slice 3)
- Stage A done (2026-12-17, cache `fit-app-v23`): Dexie version 4 with the 6 workout tables, the one-time seed in `seed.js` (`workoutSeedDoneV1` flag in localStorage try/catch plus empty-table and no-`legacy-log` checks, all in one transaction; deleted seed items never return and user edits are never overwritten), backup covering all 12 tables with old backups still restoring, and a read-only workout counts line in Settings (expected after first open: 36 exercises, 1 session, 49 sets). Stage B done (2026-12-17, cache `fit-app-v24`): `workouts.js` with the exercise library inside the Workouts tab (grouped by muscle group, Arabic-normalized search over original/unified name and muscle, add/edit with all fields, visible يحتاج مراجعة/غير معروف badge, original name always shown) and Settings management for gyms, machines per gym and optional plate-conversion rows. One normalized duplicate-name rule (`findDuplicateWorkoutName`) covers exercises (original + unified), gyms, and machines within the same gym; duplicates are never merged or deleted automatically. Deleting a gym, machine or library exercise that is used by machines/sessions/sets is blocked with a clear Arabic message (chosen over confirm-and-keep); otherwise it confirms first. Stage C done (2026-12-17, cache `fit-app-v25`): sessions list (newest first, undated «سجل سابق» last), «جلسة جديدة» button and the floating (+) on the Workouts tab start a session (today + last used gym, P5) and open the exercise picker directly, so a known exercise is + → exercise → حفظ; the quick-add menu's workout option does the same, other tabs unchanged. The picker shows recent then frequent exercises, then all grouped by muscle (P1), live Arabic-normalized search, and «+ أضف «X»» with a small inline form. The set sheet preselects the exercise's last weight/reps/unit/basis/mode/machine, shows its last sets (P3), right/left reps only for فردي (P4), optional machine from the session gym (its unit becomes the default, never a forced conversion), and «نفس المجموعة السابقة» copies the last set in the session (P2). Tapping a set opens the full editor page (all fields incl. set number, play order, review status); the toast «تعديل» opens the quick sheet. Deleting a set, an exercise inside a session, or a whole session is instant with an 8-second undo toast restoring the exact records; undo after an edit restores the previous version. All writes are single transactions; logged sets keep their entered numbers (snapshot) and missing values show «—». Stage D done (2026-12-17, cache `fit-app-v26`): opening «سجل سابق» groups its sets by exercise with review badges and notes, a «يحتاج مراجعة»-only filter with a remaining-count line, and any old set can be edited in the full editor (value, unit, basis, mode, notes) and marked مؤكد; where a plate conversion exists for a set's machine, the kg value shows next to the plate number as display only and the stored number never changes. Restoring a backup also refreshes the workout screens. Slice 3 is complete; plate-to-kg values themselves are filled by the user later at the gym.
- Design approved as 6 tables: gyms, machines, plate conversion, exercises, sessions, sets. Support several gyms from the start.
- Right/left reps are separate columns in the same set row. A play-order column is optional and must never slow quick logging.
- The old workout log goes into one undated session called "سجل سابق". Squat (1)/(2) and Leg Extension (1)/(2) stay as separate exercises. The two "Low to High" exercises (chest fly vs forearm) stay separate.
- Machine and cable "plates" are not kilograms and differ between machines and gyms. The system must store plates and allow a per-machine, per-gym conversion that the user fills in later at the gym.
- Health constraints: knee ligament problem (avoid front-leg machines until treated), shoulder problems (light on shoulder press), and the floor pulldown/row machine for the upper back causes lower-back pain. Do not recommend or schedule exercises. The app only records.

Slice 4 (weekly report, read-only — never changes user data, no new table or DB version):
- Stage A done (2026-12-17, cache `fit-app-v27`): `report.js` replaces the report placeholder with Saturday–Friday week navigation («هذا الأسبوع» shortcut, dated range label) and three sections. Weight: weigh-ins in the week, latest weigh-in up to the week end with its difference from the previous weigh-in and from the 80 kg goal, «مفيش وزن الأسبوع ده» when none. Food: reuses `getDaySummary`/`getSaturdayOfWeek` from `food.js`; a logged day is at least 2 meals, averages (calories rounded to 5, protein/carbs/fat) are over logged days only with «ناقص» counts and the weakest reliability badge. Workouts: dated sessions inside the week only (the undated «سجل سابق» never counts), sets, exercises and muscle groups, one line per session with date, gym or «من غير جيم», exercise and set counts. Missing data shows «—» or a plain empty state, never 0.
- Stage B done (2026-12-17, cache `fit-app-v28`): readiness from `getFoodVerdict()` — before 14 logged days only «لسه بدري — متسجل X من 14 يوم» with a progress bar and no verdict or evaluation words. After 14, a neutral descriptive verdict over the last two weeks ending with the selected week, compared with the previous two weeks when data exists (user-approved proposal): weight change and per-week rate only with two weigh-ins at least 7 days apart in the period (else «محتاج وزنتين على الأقل»), food calorie/protein averages with «ناقص» notes, workout sessions per week. Wording is neutral (زاد/قل/ثابت تقريبًا), never advice. Per-exercise progress compares the week's best set with the most recent earlier session of the same exercise, machine, unit and basis only; otherwise «غير قابل للمقارنة» with a short reason; plates convert to kg for display only when that machine has a conversion. Thresholds are named constants at the top of `report.js`.
- Stage C done (2026-12-17, cache `fit-app-v29`, user-approved proposal): optional personal calorie limit and protein goal fields in Settings, hidden until 14 logged days, empty by default with no suggested values, stored in localStorage (`reportPersonalLimitsV1`, try/catch) and included in backups as the optional `personalLimits` field (older backups without it restore fine and leave current values). When a calorie limit is set, the food section lists each logged day as تحت الحد/فوق الحد with the over-limit day count; unset changes nothing. «📋 نسخ ملخص الأسبوع» copies a plain Arabic summary of the selected week matching the screen (toast «اتنسخ», read-only fallback box if the clipboard is refused). Alerts and treadmill compensation remain commented, inactive placeholders.
- Stage D done (2026-12-17, cache `fit-app-v30`): final check of the whole report against empty / weights-only / meals-only / sessions-only data and a restored old backup (no errors, no wrong zeros); `backup.js` still exports all 12 tables plus optional `personalLimits`/`reminderTimes`, keeps `formatVersion: 2`, restores older files and saves the automatic safety copy before restore, and restoring now also refreshes the report screen. Slice 4 is complete; the home dashboard, charts and visual polish remain phase 5.

Slice 3B (workout logging core):
- Stage A2 done (2026-12-17, cache `fit-app-v31`): per-gym memory in the set sheet — last sets and pre-fill come first from the current session's gym (via machine or session gymId) with the gym name shown beside each set; from another gym, kg may pre-fill as a reference but plates/unknown never pre-fill the number («الأرقام بتختلف بين الجيمات») and a foreign machine is cleared with a prompt to choose a current-gym machine; a kg-equivalent hint shows only when both machines have plate conversions; the undated «سجل سابق» is reference only and never pre-fills.

- Stage A3 done (2026-12-17, cache `fit-app-v32`): optional timestamps — `set.loggedAt` set at creation and never overwritten on edit, `session.startedAt`/`endedAt`; old records keep them absent, show «—» and are never computed with; «إنهاء الجلسة» sets `endedAt` with an 8-second undo to re-open; session date is the local date of `startedAt` (before-midnight sessions stay on their start day); set count and duration (only when both timestamps exist) show on the session card and page. Backup already carries the fields inside sessions/sets.

- Stage A4 done (2026-12-17, cache `fit-app-v33`): rest timer bar after saving a set, counting up mm:ss from timestamps (recomputed on `visibilitychange`, so locking the screen does not break it), per-exercise target (default 90s) in localStorage `restTargetsV1` and included in backup as optional `restTargets`/`restSettings` (old backups restore fine); vibrates and changes color at target, sound optional and off by default, skip/hide button and a Settings on/off switch with honest text that it only works while the app is open; Screen Wake Lock during an active session in try/catch, released on end/leave; actual rest between consecutive sets shows as «راحة تقريبي» only when both have `loggedAt`.

- Stage A5 done (2026-12-17, cache `fit-app-v34`): «ابدأ من آخر جلسة» creates a new session in the last used gym listing only the exercise names of the last dated session (`plannedExerciseIds` on the session, carried by backup; no sets or weights copied, «سجل سابق» untouched, names disappear once logged); optional `setType` warmup/working/failure (default and missing = working) with chips in the set sheet and a select in the full editor, stored now for future PR/progress exclusion of warm-ups; `playOrder` auto-fills 1,2,3… at creation and old sets are never renumbered; unit/basis/play-mode moved under a collapsed «تفاصيل» in the set sheet, still pre-filled from the last set, so the main view is weight + reps + save. Slice 3B complete.

Slice 3C (insights, descriptive only):
- Stage B5 done (2026-12-17, cache `fit-app-v38`): neutral plateau line in exercise history («نفس الأداء 3 جلسات» when the best comparable working set is identical in 3 consecutive dated sessions), return message after ≥7 days absence («رجعت بعد N أيام.», on by default, dismissible, at most one motivational message per session shared with PR), descriptive left/right line when left reps are lower in 3 comparable sets in a row, and «نفس العضلة» list in the exercise picker (list only, no ranking or suggestion text). All message types toggle in Settings «الرسائل». Slice 3C complete.
- Stage B4 done (2026-12-17, cache `fit-app-v37`): optional set `effort` 1–5 in set-sheet details and full editor (never required); Dexie version 5 adds only `painLogs` (versions 1–4 untouched), optional «في شد أو وجع؟» card after ending a session (muscle group from the app list, level 1–5, optional note, one-tap skip, disclaimer «ده سجل بيانات مش تشخيص…»), included in backup/restore with old backups still restoring and session delete/undo carrying pain logs; owner-typed `personalWarning` on exercises (empty by default, never prefilled) shown as a yellow note in the picker and set sheet; neutral line when the same muscle has a pain log in 3 consecutive logged sessions.
- Stage B3 done (2026-12-17, cache `fit-app-v36`): report workouts section shows weekly working-set count per muscle group (Saturday–Friday, «غير مصنّف» when no group, count only with no judgement), training/rest days in the week and «آخر تمرين من N أيام» from distinct dated session dates with at least one set; included in the copyable summary.
- Stage B2 done (2026-12-17, cache `fit-app-v35`): exercise history screen (last 10 dated sessions, same machine/unit/basis, best working/failure set per session; legacy excluded, otherwise «غير قابل للمقارنة»), PR toast once per session only with comparable dated history, outlier bottom sheet (>2.5x or <0.4x median of last 5 comparable sets, never blocks), and Settings «الرسائل» toggles stored in localStorage `workoutMessageSettingsV1` and included in backup as optional `messageSettings`. Also fixed `previousBySetId` scope in session-set rendering.

Slice 5 training days (functional only; visual UI/UX deferred by owner):
- Stage D2 done (2026-12-19, cache `fit-app-v43`): Dexie version 6 adds only `splits` and `workoutDays`; one-time seed (`workoutDaysSeedDoneV1` flag in localStorage try/catch plus empty-table checks, one transaction) creates editable Anterior 21 + Posterior 15 and Push 15 + Pull 14 + Legs 7 templates from legacyKeys E01-E36 (36 per system, each exercise once per system; seed order only). Template editor under Workouts can rename systems/days, create systems/days, add library exercises grouped by muscle, move items up/down, remove an item with 8-second undo, and delete a day with 8-second undo; duplicate system names and duplicate day names inside one system use `normalizeArabic`, and a library exercise may appear in several days. Backup includes both tables; old backups without them restore without clearing templates. Training days/templates are the owner's OWN lists and order. The app never proposes exercises, order, weights, or which day to train. "Last time" text is information only.

- Stage D3 done (2026-12-19, cache `fit-app-v44`): «ابدأ جلسة» opens a functional system/day chooser in the existing style (system buttons, day cards with muscle summary and descriptive «آخر مرة: من N أيام» or «—», gym selector defaulting to the last gym, big «ابدأ {اليوم}» button); the last system/day choice is stored locally (`workoutDayLastChoiceV1`, try/catch, optional in backup) and only preselected for convenience. Starting a day creates a session with `dayId`, `gymId`, `startedAt`, copied `plannedExerciseIds`, and empty skipped/extra arrays. «جلسة حرة» and «ابدأ من آخر جلسة (أسماء التمارين بس)» remain explicit; the floating (+) on Workouts keeps the old direct free-session fast path.

- Stage D4 done (2026-12-19, cache `fit-app-v45`): templated session page lists planned exercises in session order with muscle headings, per-exercise session set count, descriptive last set at the same gym only (other-gym plates are never shown as the same; missing is «—»), and first not-started exercise marked «الجاي» for display only. Tapping a card opens the existing set sheet; after saving it returns to the list by default, with a Settings switch to stay/reopen for the next set (`setSheetReturnToListV1`, try/catch, optional in backup). Session-only skip (undo), mark «مش متاح هنا» (saves gym `unavailableExerciseIds`, dims future sessions at that gym, «رجّعه» restores), extra exercise tagged «إضافي», and ▲▼ reorder never touch the template. Finish shows descriptive done/skipped/extra counts and asks whether to update the day with session order minus skipped (extra is not added); default/leave does nothing, update happens only on explicit button press. D5 dark design, D6 new home, and D7 swipe/shortcuts were explicitly deferred by the owner and not built.

Slice 3D (hardening):
- Stage C2 done (2026-12-17, cache `fit-app-v39`): performance audit with 5,000 generated sets outside the real DB (slowest: sessions-list preparation filtering all sets per session, ~17 ms compute plus rendering every row; loading all sets ≈0.93 MB JSON). Sessions list now pages the last 50 dated sessions via the date index with «عرض أكتر» (undated «سجل سابق» always last) and fetches sets only for shown sessions via the `sessionId` index; the exercise picker caches its data per open and computes recent/frequent from the last 50 dated sessions; set sheet/PR/history/outlier fetch only the exercise's sets and their sessions by key; pain-repeat and return message scan recent dated sessions by index; the weekly report queries a 28-day window by date indexes plus earlier sets only for the week's exercises. Backup restore was refactored to a table loop (`restoreBackupTables`): absent tables in old backups (formatVersion 1/2, with or without 3B/3C fields) are left untouched, verified by harness tests. Settings shows the app version (cache number, `APP_VERSION` in `backup.js`, kept equal to `sw.js` CACHE_NAME).

- Stage C3 done (2026-12-17, cache `fit-app-v40`): backup reminders and sharing — after ending a session a one-line card shows «آخر نسخة احتياطية من N يوم» (or that none was ever made) with a button jumping to the backup section in Settings; «شارك النسخة» shares the backup file via the Web Share API when `navigator.canShare({files})` allows it, otherwise downloads normally (a user-cancelled share does nothing); an in-app dot on the Settings tab shows when the last backup is over 7 days old or never made; persistent-storage status is shown in plain words (ممنوح/غير ممنوح) and the request is kept.

- Stage C4 done (2026-12-17, cache `fit-app-v41`): in-app gym-day reminder — Settings checkboxes Saturday–Friday plus an optional preferred-time text label (no alarms), stored in localStorage `gymDaysV1` and included in backup as optional `gymDays` (old backups restore fine); on a chosen day with no dated session logged yet, a small dismissible «النهاردة يوم الجيم» card shows on the Workouts tab (dismissal stored per date). Settings text says honestly there are no notifications while the app is closed (needs a server) and that the app does not schedule or suggest what to train.

- Stage C5 done (2026-12-17, cache `fit-app-v42`): data hygiene — «سجل سابق» stays «للمراجعة», visibly badged in the sessions list and labeled on its session page, and excluded from PR, plateau, muscle volume and all comparisons (report workout stats and exercise progress now also exclude it by `legacyKey` even if it ever had a date; verified by harness tests). Duplicate-name guard (`findDuplicateWorkoutName` + `normalizeArabic` for exercises/gyms/machines-in-gym) verified, not rebuilt. Unit safety verified: no screen sums weights across units; mixed-unit lists label each set with its own unit and comparisons require the same unit. `RULES.md` added (feature changes need a brief; the app records and describes only; owner-approved changes listed: rest timer, reminders, PR messages, pain log, gym-day card). Slice 3D complete.

The full approved design is a 14-table design kept in the user's Claude project documents. Do not redesign it on your own. If you need details that are not in this file, ask the user.

## 8. Phases

1. Slice 1 — weight + backup + install. **Done**, plus delete buttons and bottom navigation.
2. Slice 2, 2B, 2C, 2D & 2E — food. **Done.** Slice 2E added countable-unit quantity buttons (1-6 plus stepper), category search with grouped results, the one-time pickles seed with no invented numbers, the "اكتب أكلك كله" typed-meal preview (✅/❓/➕, nothing saved without "حفظ"), and the 7-day repeated-meal suggestion with a same-day dismiss. Slice 2C added dish macros, one-time starter seed, meal macro snapshots/totals, the >25% consistency note, transactional meal writes, last-used quantity, weigh-once nudges, and the yesterday-meal suggestion. Slice 2D removed the old meal builder, made the fast sheet the only new-meal logging path, made Food-tab (+) open it directly, added "+ أضف «X»" for search with no result, optional meal type/note, a full meal editor page, delete-with-undo for meals/items, drink units/fields, grams-driven quantity via `unitGrams`, toast/inline messages instead of food-flow pop-ups, backup `formatVersion: 2` with a pre-restore safety download and persistent-storage status, one normalized duplicate-dish rule, and the 2-meals-per-day verdict rule. Categories, dishes (starter Egyptian food list, edit, Arabic-normalized search, sorting, custom units, sugar, sodium, reliability levels عالية/متوسطة/منخفضة), fast logging bottom sheet (3-tap flow, smart picker with recents & frequent dishes, saved meals row, "أكلت حاجة تانية" temporary dishes with auto-promotion after 2 uses, manual calories/grams override, 8s toast with edit & undo), "محتاجة أرقام" screen with clipboard export, daily log with day navigation & top summary line, weekly totals view (starting Saturday), in-app food reminders (3 editable times + tab dot), floating "+" quick-add button, and full backup/restore.
3. Slice 3 — workouts. Stage A (database version 4, one-time seed of 36 exercises / 1 undated "سجل سابق" session / 49 sets, backup for all 12 tables, Settings counts line, cache `fit-app-v23`) done 2026-12-17; Stage B (management screens: exercise library, gyms, machines, plate conversion, cache `fit-app-v24`) done 2026-12-17; Stage C (quick session logging, cache `fit-app-v25`) done 2026-12-17; Stage D (old-log review with needs-review filter and display-only plate conversion, cache `fit-app-v26`) done 2026-12-17. Slice 3 complete.
4. Slice 4 — weekly report. Stage A (report screen: week navigation, weight/food/workouts sections, cache `fit-app-v27`) and Stage B (readiness, descriptive verdict with previous-two-weeks comparison, comparable-only exercise progress, cache `fit-app-v28`) and Stage C (optional personal limits hidden until 14 logged days, copyable week summary, cache `fit-app-v29`) and Stage D (final check, backup/documents, cache `fit-app-v30`) done 2026-12-17. Slice 4 complete.
5. Phase 5 — look and feel, home dashboard, shortcuts, settings extras.

## 9. How to work with the user

- Before changing anything, say in one or two simple Arabic sentences what you will do.
- Make the smallest change that finishes the current step.
- After changing, tell him exactly which files changed and what to check in the browser.
- Do not commit or push unless he asks you to. When he asks, use a short clear commit message.
- Another assistant (Claude, in a separate chat) also helps him on the same folder. Before starting, check what changed recently, never overwrite files you did not need to touch, and tell him which files you changed so he can tell the other assistant.
- If you are not sure about something, ask. A wrong guess costs him more time than a question.


## 10. Firebase cloud sync (owner-approved 2026-12-19, cache `fit-app-v57`)

- Project `fit-app-ahmed` (Spark free), Google Auth, authorized domain `ahmed-cs50-hub.github.io`, Firestore production in europe-west1. Rules are owner-only: `users/{uid}/records/{recordId}` and `users/{uid}/meta/{document=**}`. The web config in `sync.js` is public identifiers, not a secret. Never enable billing or public rules without owner approval.
- Local IndexedDB remains the offline working copy. Every record in the 14 data tables carries a stable `syncId` and `updatedAt`; deletes create `syncTombstones` rows so deletions propagate and undo can revive a record. Cloud documents are `users/{uid}/records/{table_syncId}` with relation fields translated from numeric local IDs to syncIds (including saved-meal/workout-day `items`, session planned/skipped/extra arrays, and gym unavailable arrays). Missing relations become null/filtered, never invented.
- Deterministic syncIds are used for known seeds and name-unique records (legacy exercises/session/sets, starter categories/dishes, gyms, saved meals, splits, seeded workout days, machines within a gym, plate conversions) so the same seed on two devices merges instead of duplicating. Pre-existing records migrate with `updatedAt: 1` so migration does not claim a false edit time.
- Merge is per record: newer `updatedAt`/`deletedAt` wins; ties prefer tombstone over record and cloud over local. First sign-in with meaningful data on both sides and no prior link for that uid must ask merge vs replace-local-with-cloud; replace downloads a safety backup first. Seed-only sides merge automatically.
- Settings sync via `users/{uid}/meta/settings`, per key with timestamps: food reminder times, personal limits, rest settings, message settings, gym days, set-sheet return preference, rest targets (exercise syncIds), last workout day choice (split/day syncIds), and last gym (gym syncId). Device-only state is excluded: last tab, last backup date, seed flags, and daily dismissal flags.
- Backups include record sync metadata plus `syncTombstones` and `exportedAt`; old backups without them still restore and never wipe absent tables. Restore creates tombstones for records removed by the restore so they do not resurrect from cloud, while a restored record older than its tombstone stays deleted at merge.
- Sync runs on sign-in, online, visibility return, manual button, realtime listener, and debounced after local writes. Signing in never blocks offline logging. No analytics and no personal-data logging.

## 11. UI/UX المعتمد (2026-12-19، cache `fit-app-v57`)

- الوضعان: فاتح نظيف نهارًا وليلي رياضي هادي ليلًا، بنظام design tokens واحد في `style.css` (`--bg/--surface/--text/--muted/--primary/...`) و`data-theme` على `<html>`. لا ألوان ثابتة جديدة في CSS أو inline styles؛ استخدم المتغيرات. الأساسي الفاتح `#0f7a5c` (أغمق قليلًا من `#15936f` المعتمد عشان تباين النص الأبيض فوقه 5.3:1 بدل 3.86:1)، والليلي Mint `#5eead4` بنص `#06231d`. لا لايم `#c6f432`.
- `theme.js`: إعداد محلي على الجهاز (`fitThemeV1`، مش متزامن) — تلقائي حسب الوقت (افتراضي فاتح 07:00–18:59 وليلي 19:00–06:59، قابل للتعديل في الإعدادات) أو فاتح/ليلي يدوي يغلب التلقائي. سكربت صغير في `<head>` يطبق الوضع قبل أول رسم، و`theme.js` يعيد الفحص كل دقيقة وعند الرجوع للتطبيق ويحدّث `theme-color`.
- التنقل 4 تبويبات: النهارده (`tab-home`)، الأكل، التمرين، المزيد (`tab-more`) + زر إضافة مركزي (`floating-add-btn`، نفس سلوكه: في الأكل يفتح شيت الوجبة، في التمرين يبدأ جلسة حرة، غير كده قائمة الإضافة). التقرير (`tab-report`) والإعدادات (`tab-settings`) صفحات كاملة جوه المزيد، و`showTab` يعلّم تبويب المزيد نشطًا عندهما. لا Swipe بين التبويبات.
- شاشة النهارده للفعل الجاي: سجّل أكل / ابدأ تمرين / سجّل وزن، ومعلومات وصفية ثانوية بس (سعرات اليوم، آخر وزن، الفرق عن الهدف، آخر تمرين، شريط أسبوع سبت–جمعة بعرض فقط). الناقص «—» أبدًا صفر، من غير ذنب أو توصيات. `refreshHome` في `nav.js`.
- شيت المجموعة وضع جيم: steppers كبيرة للوزن والعدّات (بلطة 1، كجم 2.5، غيره 0.5، عدّات 1) مع كتابة يدوية متاحة، زر «حفظ المجموعة» كبير ثابت تحت، والتفاصيل مطوية زي ما هي.
- أهداف لمس 48px+ للإجراءات الأساسية، تباين نص مهم 4.5:1+ في الوضعين، `color-scheme` لكل وضع عشان حقول التاريخ/الوقت، وsafe-area للشريط السفلي والشيتات. خط نظام عربي offline.
