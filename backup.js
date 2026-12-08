// backup.js — حفظ واسترجاع نسخة احتياطية لكافة بيانات التطبيق

const exportBtn = document.getElementById("export-btn");
const importFile = document.getElementById("import-file");
const lastBackupEl = document.getElementById("last-backup");

// عرض تاريخ آخر نسخة
function showLastBackup() {
  try {
    const saved = localStorage.getItem("lastBackup");
    if (saved) lastBackupEl.textContent = saved;
  } catch (e) {}
}

// حفظ نسخة احتياطية (ملف JSON بينزل على جهازك)
exportBtn.addEventListener("click", async function () {
  const weights = await db.weights.toArray();
  const categories = await db.categories.toArray();
  const dishes = await db.dishes.toArray();
  const eatingOccasions = await db.eatingOccasions.toArray();
  const occasionItems = await db.occasionItems.toArray();
  const savedMeals = await db.savedMeals.toArray();

  const data = {
    app: "MyFitnessSystem",
    weights: weights,
    categories: categories,
    dishes: dishes,
    eatingOccasions: eatingOccasions,
    occasionItems: occasionItems,
    savedMeals: savedMeals,
    reminderTimes: (typeof loadReminderTimes === "function") ? loadReminderTimes() : undefined
  };

  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const dateText = d.getFullYear() + "-" + month + "-" + day;

  const link = document.createElement("a");
  link.href = url;
  link.download = "fit-backup-" + dateText + ".json";
  link.click();
  URL.revokeObjectURL(url);

  try {
    localStorage.setItem("lastBackup", dateText);
  } catch (e) {}
  lastBackupEl.textContent = dateText;
});

// استرجاع من نسخة احتياطية
importFile.addEventListener("change", async function () {
  const file = importFile.files[0];
  if (!file) return;

  try {
    const text = await file.text();
    const data = JSON.parse(text);

    if (data.app !== "MyFitnessSystem" || !Array.isArray(data.weights)) {
      alert("الملف ده مش نسخة احتياطية صحيحة");
      importFile.value = "";
      return;
    }

    const ok = confirm("الاسترجاع هيمسح البيانات الحالية ويحط اللي في النسخة. تكمل؟");
    if (!ok) {
      importFile.value = "";
      return;
    }

    // الاسترجاع بالكامل داخل Transaction واحدة لحماية البيانات
    await db.transaction(
      "rw",
      [db.weights, db.categories, db.dishes, db.eatingOccasions, db.occasionItems, db.savedMeals],
      async function () {
        // استرجاع الأوزان
        await db.weights.clear();
        await db.weights.bulkAdd(data.weights);

        // الجداول التي قد تنقص في نسخ الباك آب القديمة لا نمسحها إن لم تكن في الملف
        if (Array.isArray(data.categories)) {
          await db.categories.clear();
          await db.categories.bulkAdd(data.categories);
        }
        if (Array.isArray(data.dishes)) {
          await db.dishes.clear();
          await db.dishes.bulkAdd(data.dishes);
        }
        if (Array.isArray(data.eatingOccasions)) {
          await db.eatingOccasions.clear();
          await db.eatingOccasions.bulkAdd(data.eatingOccasions);
        }
        if (Array.isArray(data.occasionItems)) {
          await db.occasionItems.clear();
          await db.occasionItems.bulkAdd(data.occasionItems);
        }
        if (Array.isArray(data.savedMeals)) {
          await db.savedMeals.clear();
          await db.savedMeals.bulkAdd(data.savedMeals);
        }
      }
    );

    // تحديث مواعيد التذكير إن وجدت في ملف النسخة (متوافق مع النسخ القديمة)
    if (Array.isArray(data.reminderTimes) && data.reminderTimes.length === 3 && typeof saveReminderTimes === "function") {
      saveReminderTimes(data.reminderTimes);
      if (typeof initRemindersUI === "function") initRemindersUI();
    }

    // تحديث كل شاشات العرض بعد الاسترجاع
    if (typeof showWeights === "function") await showWeights();
    if (typeof showCategories === "function") await showCategories();
    if (typeof refreshAllFoodViews === "function") {
      await refreshAllFoodViews();
    } else {
      if (typeof showDishes === "function") await showDishes();
      if (typeof showSavedMeals === "function") await showSavedMeals();
      if (typeof showLoggedMeals === "function") await showLoggedMeals();
      if (typeof updateHomeCaloriesSummary === "function") await updateHomeCaloriesSummary();
    }

    alert("تم الاسترجاع بنجاح");
  } catch (e) {
    alert("حصل خطأ في قراءة ملف النسخة الاحتياطية");
  }
  importFile.value = "";
});

showLastBackup();
