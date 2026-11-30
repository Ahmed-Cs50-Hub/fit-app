// db.js — بيعرّف قاعدة بيانات التطبيق

const db = new Dexie("MyFitnessSystem");

db.version(1).stores({
  weights: "++id, date"
});