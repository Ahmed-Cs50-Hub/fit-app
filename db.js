// db.js — بيعرّف قاعدة بيانات التطبيق

const db = new Dexie("MyFitnessSystem");

// النسخة 1: الأوزان (زي ما كانت)
db.version(1).stores({
  weights: "++id, date"
});

// النسخة 2: أضفنا الأقسام والأطباق
db.version(2).stores({
  weights: "++id, date",
  categories: "++id, name",
  dishes: "++id, name, categoryId"
});

// النسخة 3: جداول شريحة الأكل (الوجبات، الأصناف، الوجبات المحفوظة)
db.version(3).stores({
  weights: "++id, date",
  categories: "++id, name",
  dishes: "++id, name, categoryId",
  eatingOccasions: "++id, date",
  occasionItems: "++id, occasionId, dishId",
  savedMeals: "++id, name"
});

// النسخة 4: جداول شريحة التمارين (Slice 3 — المرحلة A)
db.version(4).stores({
  weights: "++id, date",
  categories: "++id, name",
  dishes: "++id, name, categoryId",
  eatingOccasions: "++id, date",
  occasionItems: "++id, occasionId, dishId",
  savedMeals: "++id, name",
  gyms: "++id, name",
  machines: "++id, gymId, name",
  plateConversion: "++id, machineId, &[machineId+plateNumber]",
  exercises: "++id, legacyKey, muscleGroup, originalName",
  sessions: "++id, date, legacyKey",
  sets: "++id, sessionId, exerciseId, machineId"
});

// النسخة 5: سجل الشد/الوجع (Slice 3C B4) — إضافة بس، النسخ 1-4 زي ما هي.
db.version(5).stores({
  weights: "++id, date",
  categories: "++id, name",
  dishes: "++id, name, categoryId",
  eatingOccasions: "++id, date",
  occasionItems: "++id, occasionId, dishId",
  savedMeals: "++id, name",
  gyms: "++id, name",
  machines: "++id, gymId, name",
  plateConversion: "++id, machineId, &[machineId+plateNumber]",
  exercises: "++id, legacyKey, muscleGroup, originalName",
  sessions: "++id, date, legacyKey",
  sets: "++id, sessionId, exerciseId, machineId",
  painLogs: "++id, sessionId, muscleGroup, date"
});

// النسخة 6: أنظمة وأيام التمرين (Slice 5 D2) — إضافة بس، النسخ 1-5 زي ما هي.
db.version(6).stores({
  weights: "++id, date",
  categories: "++id, name",
  dishes: "++id, name, categoryId",
  eatingOccasions: "++id, date",
  occasionItems: "++id, occasionId, dishId",
  savedMeals: "++id, name",
  gyms: "++id, name",
  machines: "++id, gymId, name",
  plateConversion: "++id, machineId, &[machineId+plateNumber]",
  exercises: "++id, legacyKey, muscleGroup, originalName",
  sessions: "++id, date, legacyKey",
  sets: "++id, sessionId, exerciseId, machineId",
  painLogs: "++id, sessionId, muscleGroup, date",
  splits: "++id, name",
  workoutDays: "++id, splitId, sortOrder"
});

// النسخة 7: مزامنة Firebase الاختيارية (2026-12-19) — إضافة بس، النسخ 1-6 زي ما هي.
// syncId/updatedAt حقول على كل سجل، وجدول tombstones بيحفظ علامات الحذف للمزامنة.
db.version(7).stores({
  weights: "++id, date, syncId",
  categories: "++id, name, syncId",
  dishes: "++id, name, categoryId, syncId",
  eatingOccasions: "++id, date, syncId",
  occasionItems: "++id, occasionId, dishId, syncId",
  savedMeals: "++id, name, syncId",
  gyms: "++id, name, syncId",
  machines: "++id, gymId, name, syncId",
  plateConversion: "++id, machineId, &[machineId+plateNumber], syncId",
  exercises: "++id, legacyKey, muscleGroup, originalName, syncId",
  sessions: "++id, date, legacyKey, syncId",
  sets: "++id, sessionId, exerciseId, machineId, syncId",
  painLogs: "++id, sessionId, muscleGroup, date, syncId",
  splits: "++id, name, syncId",
  workoutDays: "++id, splitId, sortOrder, syncId",
  syncTombstones: "++id, [tableName+syncId], tableName, syncId, deletedAt"
});

// النسخة 8: متابعة الصيام (المرحلة 4) — إضافة بس، النسخ 1-7 زي ما هي.
// سجل واحد لكل يوم صيام مقرر اتسجلت حالته: {date, status: fasted|not}.
db.version(8).stores({
  weights: "++id, date, syncId",
  categories: "++id, name, syncId",
  dishes: "++id, name, categoryId, syncId",
  eatingOccasions: "++id, date, syncId",
  occasionItems: "++id, occasionId, dishId, syncId",
  savedMeals: "++id, name, syncId",
  gyms: "++id, name, syncId",
  machines: "++id, gymId, name, syncId",
  plateConversion: "++id, machineId, &[machineId+plateNumber], syncId",
  exercises: "++id, legacyKey, muscleGroup, originalName, syncId",
  sessions: "++id, date, legacyKey, syncId",
  sets: "++id, sessionId, exerciseId, machineId, syncId",
  painLogs: "++id, sessionId, muscleGroup, date, syncId",
  splits: "++id, name, syncId",
  workoutDays: "++id, splitId, sortOrder, syncId",
  syncTombstones: "++id, [tableName+syncId], tableName, syncId, deletedAt",
  fastingDays: "++id, date, syncId"
});
