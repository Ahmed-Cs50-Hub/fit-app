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