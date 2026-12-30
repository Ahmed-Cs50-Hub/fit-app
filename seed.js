// seed.js — إدخال سجل التمارين القديم مرة واحدة فقط (Slice 3 — المرحلة A)
// البيانات منقولة حرفيًا من البريف. ما نغيّرش اسم ولا رقم من عندنا.

// كل تمرين: [legacyKey, originalName, unifiedName, muscleGroup, equipmentType, confirmStatus, notes]
const WORKOUT_SEED_EXERCISES = [
  ["E01", "No Cheat Curls", "Dumbbell Curl (back supported on Lat Pulldown machine)", "Biceps", "دامبل", "مؤكد", ""],
  ["E02", "Incline Dumbbell Curl", "Incline Dumbbell Curl (seated on bench)", "Biceps", "دامبل", "مؤكد", "no data recorded"],
  ["E03", "Cable", "Cable Curl", "Biceps", "كيبل", "مؤكد", ""],
  ["E04", "Long Head Dumbbell", "Long Head Dumbbell Curl (single-arm, on bench)", "Biceps", "دامبل", "مؤكد", ""],
  ["E05", "Dumbbell Press", "Incline Dumbbell Press (paired)", "Incline Chest", "دامبل", "مؤكد", ""],
  ["E06", "Incline chest machine", "Incline Chest Press Machine (cable stack)", "Incline Chest", "جهاز", "مؤكد", ""],
  ["E07", "Low to High Cable Fly", "Low-to-High Cable Fly (chest, single-arm)", "Incline Chest", "كيبل", "يحتاج مراجعة", "reps missing"],
  ["E08", "Machine Press", "Plate-Loaded Machine Press", "Incline Chest", "جهاز بالطارات", "مؤكد", "different machine from E06"],
  ["E09", "Butterfly", "Butterfly / Pec Deck", "Flat Chest", "جهاز", "مؤكد", "NOT the same as E23"],
  ["E10", "Lateral Raises Cable", "Cable Lateral Raise", "Lateral Shoulder", "كيبل", "مؤكد", ""],
  ["E11", "Machine", "Lateral Raise Machine", "Lateral Shoulder", "جهاز", "مؤكد", ""],
  ["E12", "DM Lateral", "Dumbbell Lateral Raise (single-arm)", "Lateral Shoulder", "دامبل", "مؤكد", ""],
  ["E13", "Shoulder Flexion DM", "Seated Dumbbell Front Raise (paired)", "Anterior Shoulder", "دامبل", "مؤكد", ""],
  ["E14", "Front Raises Cable", "Cable Front Raise", "Anterior Shoulder", "كيبل", "مؤكد", ""],
  ["E15", "Shoulder press", "Dumbbell Shoulder Press (paired)", "Anterior Shoulder", "دامبل", "يحتاج مراجعة", ""],
  ["E16", "Squat (1)", "Barbell Squat (full range)", "Quadriceps", "بار", "مؤكد", ""],
  ["E17", "Extension (1)", "Leg Extension (single leg)", "Quadriceps", "جهاز", "مؤكد", ""],
  ["E18", "Squat (2)", "Barbell Squat (partial range)", "Quadriceps", "بار", "يحتاج مراجعة", ""],
  ["E19", "Extension (2)", "Leg Extension (both legs)", "Quadriceps", "جهاز", "مؤكد", ""],
  ["E20", "Cable Protraction", "Cable Serratus Protraction", "Serratus Anterior", "كيبل", "مؤكد", ""],
  ["E21", "Cable Crunches", "Cable Crunch", "Rectus Abdominis (البطن)", "كيبل", "مؤكد", ""],
  ["E22", "Rear Delt Fly", "Cable Rear Delt Fly (single-arm)", "Back Shoulder", "كيبل", "مؤكد", ""],
  ["E23", "Butterfly", "Reverse Butterfly (Rear Delt Machine)", "Back Shoulder", "جهاز", "يحتاج مراجعة", "played paired and single; currently paired at about 10 plates (verbal)"],
  ["E24", "Seated Cable Row", "Seated Cable Row", "Upper Back", "كيبل", "مؤكد", "personal notes: with 11 he got 8 reps; he later played 12 with decent reps. Sometimes played on the red plate-loaded upper-back machine (40-50 per side)"],
  ["E25", "Back Extension", "Back Extension (floor pulldown machine)", "Erectors", "كيبل", "مؤكد", "the red plate-loaded machine (40 per side) is also used for erectors"],
  ["E26", "LatPull = abduction", "Lat Pulldown", "Lats", "جهاز", "مؤكد", "best weight was 12 plates; now plays 11 (verbal, not a record)"],
  ["E27", "Pull Over", "Single-Arm Cable Pullover", "Lats", "كيبل", "مؤكد", ""],
  ["E28", "Elyac", "", "Lats", "كيبل", "مؤكد", "seated on bench pulling from cable; not played now"],
  ["E29", "RDL Dumbbell", "Dumbbell RDL", "Hamstrings (هامسترنج)", "دامبل", "مؤكد", ""],
  ["E30", "Leg Curl Machine", "Leg Curl Machine", "Hamstrings (هامسترنج)", "جهاز", "مؤكد", ""],
  ["E31", "Pushdown", "Cable Triceps Pushdown", "Triceps", "كيبل", "مؤكد", ""],
  ["E32", "Overhead", "Cable Overhead Triceps Extension", "Triceps", "كيبل", "مؤكد", ""],
  ["E33", "Smith", "Standing Smith Calf Raise", "Calf", "سميث", "مؤكد", ""],
  ["E34", "Cable Low to High", "Cable Low to High (forearm, paired)", "Brachioradialis", "كيبل", "يحتاج مراجعة", "movement not described; NOT the same as E07"],
  ["E35", "Rest Flexors", "", "Rest Flexors", "كيبل", "يحتاج مراجعة", "real name unknown; not from the file, told verbally"],
  ["E36", "Trabies", "", "Traps", "كيبل", "يحتاج مراجعة", "real name unknown; file only says \"(13) stick\""]
];

// كل مجموعة: [legacyKey, setNumber, weight, weightUnit, weightBasis,
//             repsBoth, repsRight, repsLeft, playMode, source, reviewStatus, notes]
// null معناها القيمة مش معروفة، مش صفر.
const WORKOUT_SEED_SETS = [
  ["E01", 1, 20, "kg", "perDumbbell", null, 7, 8, "unspecified", "file", "مؤكد", ""],
  ["E01", 2, 17.5, "kg", "perDumbbell", 9, null, null, "unspecified", "file", "يحتاج مراجعة", "unclear: one hand or both"],
  ["E03", 1, 4.5, "unknown", "unspecified", null, 5, 5, "unspecified", "file", "مؤكد", ""],
  ["E04", 1, 17.5, "kg", "perDumbbell", null, 6, 6, "single", "file", "مؤكد", ""],
  ["E05", 1, 35, "kg", "perDumbbell", 7, null, null, "paired", "file", "مؤكد", ""],
  ["E05", 2, 32.5, "kg", "perDumbbell", 10, null, null, "paired", "file", "مؤكد", ""],
  ["E06", 1, 42.5, "unknown", "unspecified", 8, null, null, "unspecified", "file", "مؤكد", ""],
  ["E07", 1, 4, "unknown", "unspecified", null, null, null, "single", "file", "يحتاج مراجعة", "reps missing"],
  ["E07", 2, 3.5, "unknown", "unspecified", null, null, null, "single", "file", "يحتاج مراجعة", "reps missing"],
  ["E08", 1, 80, "unknown", "noMachineArm", 8, null, null, "unspecified", "file", "مؤكد", "per side, machine arm not counted"],
  ["E08", 2, 70, "unknown", "noMachineArm", 10, null, null, "unspecified", "file", "مؤكد", "per side, machine arm not counted"],
  ["E09", 1, 14, "unknown", "unspecified", 10, null, null, "unspecified", "file", "مؤكد", ""],
  ["E09", 2, 14, "unknown", "unspecified", 8, null, null, "unspecified", "file", "مؤكد", ""],
  ["E10", 1, 5, "unknown", "unspecified", null, 7, 6, "unspecified", "file", "مؤكد", ""],
  ["E10", 2, 4.5, "unknown", "unspecified", null, 10, 10, "unspecified", "file", "مؤكد", ""],
  ["E11", 1, 17.5, "unknown", "unspecified", null, 8, 8, "unspecified", "file", "مؤكد", ""],
  ["E12", 1, 17.5, "kg", "perDumbbell", 12, null, null, "single", "file", "مؤكد", ""],
  ["E13", 1, 27.5, "kg", "perDumbbell", 8, null, null, "paired", "file", "مؤكد", ""],
  ["E13", 2, 25, "kg", "perDumbbell", 10, null, null, "paired", "file", "مؤكد", ""],
  ["E14", 1, 4, "unknown", "unspecified", null, 8, 7, "unspecified", "file", "مؤكد", ""],
  ["E15", 1, 30, "kg", "perDumbbell", 8, null, null, "paired", "file", "يحتاج مراجعة", "played once only; not his usual weight"],
  ["E16", 1, 27.5, "kg", "unspecified", 10, null, null, "paired", "file", "مؤكد", "plates only, the 20 kg bar is not counted; full range"],
  ["E17", 1, 7, "unknown", "unspecified", null, 8, 8, "single", "file", "مؤكد", "one leg at a time"],
  ["E18", 1, 45, "kg", "unspecified", 15, null, null, "paired", "file", "يحتاج مراجعة", "plates only, bar not counted; partial range; user is not sure if 40 or 45"],
  ["E19", 1, 14, "unknown", "unspecified", 12, null, null, "paired", "file", "مؤكد", "both legs together"],
  ["E20", 1, 4, "unknown", "unspecified", null, 8, 8, "unspecified", "file", "مؤكد", ""],
  ["E21", 1, 4, "kg", "unspecified", 8, null, null, "unspecified", "file", "مؤكد", ""],
  ["E21", 2, 10, "plates", "unspecified", 12, null, null, "unspecified", "verbal", "يحتاج مراجعة", "newer verbal update; different cable than the \"4\""],
  ["E22", 1, 7.5, "unknown", "unspecified", null, 14, 11, "single", "file", "مؤكد", ""],
  ["E22", 2, 7, "unknown", "unspecified", null, 6, 6, "single", "file", "مؤكد", "lower reps because of less rest"],
  ["E23", 1, 11, "plates", "unspecified", 10, null, null, "unspecified", "file", "يحتاج مراجعة", "paired or single not recorded"],
  ["E24", 1, 12, "unknown", "unspecified", 8, null, null, "unspecified", "file", "مؤكد", ""],
  ["E24", 2, 11, "unknown", "unspecified", 8, null, null, "unspecified", "file", "مؤكد", ""],
  ["E25", 1, 8, "plates", "unspecified", 8, null, null, "unspecified", "file", "مؤكد", "floor pulldown machine"],
  ["E26", 1, 12, "plates", "unspecified", 7, null, null, "unspecified", "file", "مؤكد", "best weight"],
  ["E27", 1, 7.5, "unknown", "unspecified", null, 8, 8, "single", "file", "مؤكد", ""],
  ["E28", 1, 11, "unknown", "unspecified", null, 6, 6, "unspecified", "file", "مؤكد", ""],
  ["E28", 2, 10, "unknown", "unspecified", null, 8, 7, "unspecified", "file", "مؤكد", ""],
  ["E29", 1, 30, "kg", "perDumbbell", 10, null, null, "paired", "file", "مؤكد", ""],
  ["E30", 1, 5, "plates", "unspecified", 7, null, null, "paired", "file", "مؤكد", "both legs together"],
  ["E31", 1, 13, "unknown", "unspecified", 10, null, null, "unspecified", "file", "مؤكد", ""],
  ["E31", 2, 13, "unknown", "unspecified", 8, null, null, "unspecified", "file", "مؤكد", ""],
  ["E32", 1, 12, "unknown", "unspecified", 8, null, null, "unspecified", "file", "مؤكد", "only one set recorded"],
  ["E33", 1, 35, "unknown", "perSide", 12, null, null, "unspecified", "file", "مؤكد", "standing; bar not counted; one weight recorded for both sets"],
  ["E33", 2, 35, "unknown", "perSide", 10, null, null, "unspecified", "file", "مؤكد", "standing; bar not counted; one weight recorded for both sets"],
  ["E34", 1, 10, "unknown", "unspecified", 8, null, null, "paired", "file", "يحتاج مراجعة", ""],
  ["E34", 2, 9, "unknown", "unspecified", 10, null, null, "paired", "file", "يحتاج مراجعة", ""],
  ["E35", 1, 4, "plates", "unspecified", 10, null, null, "single", "verbal", "يحتاج مراجعة", "reps approximate"],
  ["E36", 1, 13, "plates", "perSide", 10, null, null, "paired", "verbal", "يحتاج مراجعة", "file only says \"13 stick\"; rest is verbal; reps approximate"]
];

function workoutSeedDone() {
  try {
    return localStorage.getItem("workoutSeedDoneV1") === "1";
  } catch (e) {
    return false;
  }
}

function markWorkoutSeedDone() {
  try {
    localStorage.setItem("workoutSeedDoneV1", "1");
  } catch (e) {}
}

// عرض عدّادات التمارين في الإعدادات (قراءة فقط)
async function showWorkoutCounts() {
  const el = document.getElementById("workout-counts");
  if (!el) return;
  try {
    const exercises = await db.exercises.count();
    const sessions = await db.sessions.count();
    const sets = await db.sets.count();
    el.textContent = "بيانات التمارين: " + exercises + " تمرين، " +
      sessions + " جلسة، " + sets + " مجموعة";
  } catch (e) {}
}

// إدخال السجل القديم مرة واحدة بس. لو الجداول فيها بيانات، ما نلمسهاش.
async function seedWorkoutsOnce() {
  if (workoutSeedDone()) return;

  await db.transaction("rw", [db.exercises, db.sessions, db.sets], async function () {
    const exerciseCount = await db.exercises.count();
    const sessionCount = await db.sessions.count();
    const setCount = await db.sets.count();
    const legacySession = await db.sessions
      .where("legacyKey").equals("legacy-log").first();

    if (exerciseCount > 0 || sessionCount > 0 || setCount > 0 || legacySession) {
      return;
    }

    const exerciseIds = {};
    for (const row of WORKOUT_SEED_EXERCISES) {
      const id = await db.exercises.add({
        legacyKey: row[0],
        originalName: row[1],
        unifiedName: row[2],
        muscleGroup: row[3],
        equipmentType: row[4],
        confirmStatus: row[5],
        notes: row[6]
      });
      exerciseIds[row[0]] = id;
    }

    const sessionId = await db.sessions.add({
      date: null,
      gymId: null,
      name: "سجل سابق",
      notes: "",
      legacyKey: "legacy-log"
    });

    const sets = WORKOUT_SEED_SETS.map(function (row) {
      return {
        sessionId: sessionId,
        exerciseId: exerciseIds[row[0]],
        machineId: null,
        setNumber: row[1],
        weight: row[2],
        weightUnit: row[3],
        weightBasis: row[4],
        repsBoth: row[5],
        repsRight: row[6],
        repsLeft: row[7],
        playMode: row[8],
        playOrder: null,
        notes: row[11],
        source: row[9],
        reviewStatus: row[10]
      };
    });
    await db.sets.bulkAdd(sets);
  });

  // العلامة بتتحط بعد نجاح العملية كلها، فاللي يتمسح بعد كده ما يرجعش.
  markWorkoutSeedDone();
}


// ==========================================
// بذرة أيام التمرين (Slice 5 D2) — مرة واحدة بس.
// دي قوائم المالك وترتيب البداية بس، والتطبيق ما بيقترحش ترتيب أو يوم.
// ==========================================
function workoutDayKeyRange(first, last) {
  const keys = [];
  for (let n = first; n <= last; n++) {
    keys.push("E" + String(n).padStart(2, "0"));
  }
  return keys;
}

const WORKOUT_DAY_SEED_SYSTEMS = [
  {
    name: "Anterior / Posterior",
    days: [
      { name: "Anterior", keys: workoutDayKeyRange(1, 21) },
      { name: "Posterior", keys: workoutDayKeyRange(22, 36) }
    ]
  },
  {
    name: "Push / Pull / Legs",
    days: [
      { name: "Push", keys: workoutDayKeyRange(5, 15).concat(["E20", "E21", "E31", "E32"]) },
      { name: "Pull", keys: workoutDayKeyRange(1, 4).concat(
        ["E22", "E23", "E24", "E25"], workoutDayKeyRange(26, 28),
        ["E34", "E35", "E36"]) },
      { name: "Legs", keys: workoutDayKeyRange(16, 19).concat(["E29", "E30", "E33"]) }
    ]
  }
];

function workoutDaysSeedDone() {
  try {
    return localStorage.getItem("workoutDaysSeedDoneV1") === "1";
  } catch (e) {
    return false;
  }
}

function markWorkoutDaysSeedDone() {
  try {
    localStorage.setItem("workoutDaysSeedDoneV1", "1");
  } catch (e) {}
}

// يحوّل مفاتيح E01..E36 لصفوف أيام جاهزة، ويسيب أي تمرين مش موجود في المكتبة.
function workoutDaySeedRows(exercisesByLegacyKey) {
  return WORKOUT_DAY_SEED_SYSTEMS.map(function (system, systemIndex) {
    return {
      name: system.name,
      sortOrder: systemIndex + 1,
      days: system.days.map(function (day, dayIndex) {
        return {
          name: day.name,
          sortOrder: dayIndex + 1,
          items: day.keys
            .filter(function (key) { return !!exercisesByLegacyKey[key]; })
            .map(function (key) { return { exerciseId: exercisesByLegacyKey[key].id }; })
        };
      })
    };
  });
}

async function seedWorkoutDaysOnce() {
  if (!db.splits || !db.workoutDays || workoutDaysSeedDone()) {
    return { seeded: false, counts: [] };
  }

  let shouldMarkDone = true;
  let seeded = false;
  const counts = [];

  await db.transaction("rw", [db.exercises, db.splits, db.workoutDays], async function () {
    const splitCount = await db.splits.count();
    const dayCount = await db.workoutDays.count();
    if (splitCount > 0 || dayCount > 0) return;

    const exercises = await db.exercises.toArray();
    const byLegacyKey = {};
    exercises.forEach(function (exercise) {
      if (exercise.legacyKey) byLegacyKey[exercise.legacyKey] = exercise;
    });
    const systems = workoutDaySeedRows(byLegacyKey);
    const mappedCount = systems.reduce(function (total, system) {
      return total + system.days.reduce(function (dayTotal, day) {
        return dayTotal + day.items.length;
      }, 0);
    }, 0);

    // لو المكتبة لسه فاضية خالص، ما نحرقش البذرة؛ هنحاول تاني بعد ما التمارين تظهر.
    if (mappedCount === 0) {
      shouldMarkDone = false;
      return;
    }

    for (const system of systems) {
      const splitId = await db.splits.add({
        name: system.name,
        sortOrder: system.sortOrder
      });
      for (const day of system.days) {
        await db.workoutDays.add({
          name: day.name,
          splitId: splitId,
          sortOrder: day.sortOrder,
          items: day.items
        });
        counts.push(day.items.length);
      }
    }
    seeded = true;
  });

  if (shouldMarkDone) markWorkoutDaysSeedDone();
  return { seeded: seeded, counts: counts };
}

// إصلاح إملائي آمن (v66 + v71): إعادة تسمية الأخطاء الإملائية الواضحة في
// المجموعات العضلية وأسماء التمارين الأصلية في بيانات المستخدم الحالية،
// بالمطابق بالحرف بس، من غير لمس أي أرقام أو دمج تمارين. الأسماء غير
// المؤكدة (Elyac وTrabies وRest Flexors) ما اتلمستش. updatedAt بيترفع
// للسجلات المتغيرة بس عشان المزامنة ما ترجعش الاسم القديم.
const MUSCLE_GROUP_SPELLING_FIXES = {
  "Baysips": "Biceps",
  "Apper Back": "Upper Back",
  "Tray (Triceps)": "Triceps",
  "Leg Quadr": "Quadriceps",
  "Lateral shoulder": "Lateral Shoulder",
  "Anterior shoulder": "Anterior Shoulder",
  "Back shoulder": "Back Shoulder",
  "Serratus anterior": "Serratus Anterior",
  "Curls (هامسترنج)": "Hamstrings (هامسترنج)"
};
const EXERCISE_NAME_SPELLING_FIXES = {
  "Recline dummbbel curl": "Incline Dumbbell Curl",
  "Long hid dummbbel": "Long Head Dumbbell",
  "Dummbbell Press": "Dumbbell Press",
  "Low to High capole fly": "Low to High Cable Fly",
  "Betterfly": "Butterfly",
  "Lateral Raises capole": "Lateral Raises Cable",
  "Front Raises capole": "Front Raises Cable",
  "Extention (1)": "Extension (1)",
  "Extention (2)": "Extension (2)",
  "Capole protraction": "Cable Protraction",
  "Capole cranshes": "Cable Crunches",
  "RDL Dummbbel": "RDL Dumbbell",
  "Push dowen": "Pushdown",
  "Over hid": "Overhead",
  "Capole Low to High": "Cable Low to High"
};
async function fixExerciseSpellingOnce() {
  const now = Date.now();
  const tables = [db.exercises];
  if (db.painLogs) tables.push(db.painLogs);
  await db.transaction("rw", tables, async function () {
    for (const table of tables) {
      const rows = await table.toArray();
      for (const row of rows) {
        const changes = {};
        if (MUSCLE_GROUP_SPELLING_FIXES[row.muscleGroup]) {
          changes.muscleGroup = MUSCLE_GROUP_SPELLING_FIXES[row.muscleGroup];
        }
        if (table === db.exercises && EXERCISE_NAME_SPELLING_FIXES[row.originalName]) {
          changes.originalName = EXERCISE_NAME_SPELLING_FIXES[row.originalName];
        }
        if (Object.keys(changes).length) {
          changes.updatedAt = now;
          await table.update(row.id, changes);
        }
      }
    }
  });
}

const workoutSeedPromise = seedWorkoutsOnce()
  .then(function () { return fixExerciseSpellingOnce(); })
  .catch(function () {})
  .then(function () { return seedWorkoutDaysOnce(); })
  .then(function () { return showWorkoutCounts(); })
  .catch(function () { return showWorkoutCounts(); });
