// backup.js — حفظ واسترجاع نسخة احتياطية لكافة بيانات التطبيق

// نسخة التطبيق المعروضة في الإعدادات (نفس رقم كاش sw.js).
const APP_VERSION = "fit-app-v39";

// كل جداول البيانات اللي النسخة الاحتياطية بتشملها.
const BACKUP_TABLES = ["weights", "categories", "dishes", "eatingOccasions",
  "occasionItems", "savedMeals", "gyms", "machines", "plateConversion",
  "exercises", "sessions", "sets", "painLogs"];

// الجداول اللي هتتسترجع من ملف: الأوزان دايمًا، وأي جدول موجود كمصفوفة في الملف.
// الجدول الغائب في باك أب قديم ما بيتمسحش من البيانات الحالية.
function backupTablesToRestore(data) {
  return BACKUP_TABLES.filter(function (table) {
    return table === "weights" || Array.isArray(data && data[table]);
  });
}

async function restoreBackupTables(database, data) {
  const tables = backupTablesToRestore(data);
  await database.transaction("rw",
    tables.map(function (table) { return database[table]; }),
    async function () {
      for (const table of tables) {
        await database[table].clear();
        await database[table].bulkAdd(data[table]);
      }
    });
  return tables;
}

function showAppVersion() {
  const el = document.getElementById("app-version");
  if (el) el.textContent = "نسخة التطبيق: " + APP_VERSION;
}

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
  const data = {
    app: "MyFitnessSystem",
    formatVersion: 2,
    reminderTimes: (typeof loadReminderTimes === "function") ? loadReminderTimes() : undefined,
    personalLimits: (typeof loadReportLimits === "function") ? loadReportLimits() : undefined,
    restTargets: (typeof loadRestTargets === "function") ? loadRestTargets() : undefined,
    restSettings: (typeof loadRestSettings === "function") ? loadRestSettings() : undefined,
    messageSettings: (typeof loadWorkoutMessageSettings === "function") ? loadWorkoutMessageSettings() : undefined
  };
  for (const table of BACKUP_TABLES) {
    data[table] = db[table] ? await db[table].toArray() : [];
  }
  return data;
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

    // الاسترجاع بالكامل داخل Transaction واحدة لحماية البيانات.
    // الجداول الغائبة في باك أب قديم ما بتتمسحش.
    await restoreBackupTables(db, data);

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
showAppVersion();
initPersistentStorage();
