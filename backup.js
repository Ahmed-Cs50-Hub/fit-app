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

function backupDateText() {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + month + "-" + day;
}

async function buildBackupData() {
  return {
    app: "MyFitnessSystem",
    formatVersion: 2,
    weights: await db.weights.toArray(),
    categories: await db.categories.toArray(),
    dishes: await db.dishes.toArray(),
    eatingOccasions: await db.eatingOccasions.toArray(),
    occasionItems: await db.occasionItems.toArray(),
    savedMeals: await db.savedMeals.toArray(),
    gyms: await db.gyms.toArray(),
    machines: await db.machines.toArray(),
    plateConversion: await db.plateConversion.toArray(),
    exercises: await db.exercises.toArray(),
    sessions: await db.sessions.toArray(),
    sets: await db.sets.toArray(),
    painLogs: db.painLogs ? await db.painLogs.toArray() : [],
    reminderTimes: (typeof loadReminderTimes === "function") ? loadReminderTimes() : undefined,
    personalLimits: (typeof loadReportLimits === "function") ? loadReportLimits() : undefined,
    restTargets: (typeof loadRestTargets === "function") ? loadRestTargets() : undefined,
    restSettings: (typeof loadRestSettings === "function") ? loadRestSettings() : undefined,
    messageSettings: (typeof loadWorkoutMessageSettings === "function") ? loadWorkoutMessageSettings() : undefined
  };
}

function downloadBackupData(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function showBackupMessage(message) {
  if (typeof showFastToast === "function") {
    showFastToast(message, false, null);
  }
}

async function initPersistentStorage() {
  const statusEl = document.getElementById("persistent-storage-status");
  let persisted = false;
  try {
    if (navigator.storage && navigator.storage.persist) {
      persisted = await navigator.storage.persist();
    } else if (navigator.storage && navigator.storage.persisted) {
      persisted = await navigator.storage.persisted();
    }
  } catch (e) {
    persisted = false;
  }
  if (statusEl) {
    statusEl.textContent = persisted
      ? "التخزين الدائم: مفعّل"
      : "التخزين الدائم: غير مفعّل (المتصفح قرر)";
  }
}

// حفظ نسخة احتياطية (ملف JSON بينزل على جهازك)
exportBtn.addEventListener("click", async function () {
  const data = await buildBackupData();
  const dateText = backupDateText();
  downloadBackupData(data, "fit-backup-" + dateText + ".json");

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
      showBackupMessage("الملف ده مش نسخة احتياطية صحيحة");
      importFile.value = "";
      return;
    }

    const safetyData = await buildBackupData();
    downloadBackupData(safetyData, "fit-before-restore-" + backupDateText() + ".json");

    const ok = confirm("الاسترجاع هيمسح البيانات الحالية ويحط اللي في النسخة. تكمل؟");
    if (!ok) {
      importFile.value = "";
      return;
    }

    // الاسترجاع بالكامل داخل Transaction واحدة لحماية البيانات
    await db.transaction(
      "rw",
      [db.weights, db.categories, db.dishes, db.eatingOccasions, db.occasionItems, db.savedMeals,
       db.gyms, db.machines, db.plateConversion, db.exercises, db.sessions, db.sets, db.painLogs],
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
        // جداول التمارين: الباك أب القديم ما فيهاش، فما نمسحش اللي موجود
        if (Array.isArray(data.gyms)) {
          await db.gyms.clear();
          await db.gyms.bulkAdd(data.gyms);
        }
        if (Array.isArray(data.machines)) {
          await db.machines.clear();
          await db.machines.bulkAdd(data.machines);
        }
        if (Array.isArray(data.plateConversion)) {
          await db.plateConversion.clear();
          await db.plateConversion.bulkAdd(data.plateConversion);
        }
        if (Array.isArray(data.exercises)) {
          await db.exercises.clear();
          await db.exercises.bulkAdd(data.exercises);
        }
        if (Array.isArray(data.sessions)) {
          await db.sessions.clear();
          await db.sessions.bulkAdd(data.sessions);
        }
        if (Array.isArray(data.sets)) {
          await db.sets.clear();
          await db.sets.bulkAdd(data.sets);
        }
        // سجل الوجع: الباك أب القديم ما فيهوش، فما نمسحش اللي موجود
        if (Array.isArray(data.painLogs) && db.painLogs) {
          await db.painLogs.clear();
          await db.painLogs.bulkAdd(data.painLogs);
        }
      }
    );

    // تحديث مواعيد التذكير إن وجدت في ملف النسخة (متوافق مع النسخ القديمة)
    if (Array.isArray(data.reminderTimes) && data.reminderTimes.length === 3 && typeof saveReminderTimes === "function") {
      saveReminderTimes(data.reminderTimes);
      if (typeof initRemindersUI === "function") initRemindersUI();
    }

    // الحدود الشخصية الاختيارية إن وجدت في النسخة (الباك أب القديم ما فيهاش فتفضل زي ما هي)
    if (data.personalLimits && typeof saveReportLimits === "function") {
      saveReportLimits(data.personalLimits);
      if (typeof refreshReportLimitsVisibility === "function") {
        await refreshReportLimitsVisibility();
      }
    }

    // أهداف مؤقت الراحة إن وجدت (الباك أب القديم ما فيهاش فتفضل زي ما هي)
    if (data.restTargets && typeof saveRestTargets === "function") saveRestTargets(data.restTargets);
    if (data.restSettings && typeof saveRestSettings === "function") saveRestSettings(data.restSettings);
    if (data.messageSettings && typeof saveWorkoutMessageSettings === "function") {
      saveWorkoutMessageSettings(data.messageSettings);
      if (typeof initWorkoutMessageSettings === "function") initWorkoutMessageSettings();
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

    if (typeof showWorkoutCounts === "function") await showWorkoutCounts();
    if (typeof renderExerciseLibrary === "function") await renderExerciseLibrary();
    if (typeof renderGyms === "function") await renderGyms();
    if (typeof renderMachines === "function") await renderMachines();
    if (typeof renderSessions === "function") await renderSessions();
    if (typeof renderReport === "function") await renderReport();

    showBackupMessage("تم الاسترجاع بنجاح");
  } catch (e) {
    showBackupMessage("حصل خطأ في قراءة ملف النسخة الاحتياطية");
  }
  importFile.value = "";
});

showLastBackup();
initPersistentStorage();
