// backup.js — حفظ واسترجاع نسخة احتياطية لكافة بيانات التطبيق

// نسخة التطبيق المعروضة في الإعدادات (نفس رقم كاش sw.js).
const APP_VERSION = "fit-app-v72";

// كل جداول البيانات اللي النسخة الاحتياطية بتشملها.
const BACKUP_TABLES = ["weights", "categories", "dishes", "eatingOccasions",
  "occasionItems", "savedMeals", "gyms", "machines", "plateConversion",
  "exercises", "sessions", "sets", "painLogs", "splits", "workoutDays",
  "fastingDays"];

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
const shareBtn = document.getElementById("share-backup-btn");
const importFile = document.getElementById("import-file");
const lastBackupEl = document.getElementById("last-backup");

// عرض تاريخ آخر نسخة
function showLastBackup() {
  try {
    const saved = localStorage.getItem("lastBackup");
    if (saved) lastBackupEl.textContent = saved;
  } catch (e) {}
}

// تذكير النسخ الاحتياطي (Slice 3D C3): عمر آخر نسخة بالأيام من التاريخ المخزن.
function backupAgeDays(lastBackupStr, todayStr) {
  if (!lastBackupStr) return null;
  const last = new Date(lastBackupStr + "T00:00:00");
  const today = new Date((todayStr || backupDateText()) + "T00:00:00");
  if (isNaN(last) || isNaN(today)) return null;
  const days = Math.round((today - last) / 86400000);
  return days < 0 ? 0 : days;
}
function backupReminderText(lastBackupStr, todayStr) {
  const days = backupAgeDays(lastBackupStr, todayStr);
  if (days === null) return "لسه ما عملتش نسخة احتياطية خالص";
  if (days === 0) return "آخر نسخة احتياطية النهاردة";
  if (days === 1) return "آخر نسخة احتياطية من يوم";
  return "آخر نسخة احتياطية من " + days + " يوم";
}
function backupNeedsReminder(lastBackupStr, todayStr) {
  const days = backupAgeDays(lastBackupStr, todayStr);
  return days === null || days > 7;
}
function loadLastBackupDate() {
  try { return localStorage.getItem("lastBackup"); } catch (e) { return null; }
}
function updateBackupReminderDot() {
  const dot = document.getElementById("settings-backup-dot");
  if (dot) dot.style.display = backupNeedsReminder(loadLastBackupDate()) ? "" : "none";
}
function markBackupDone(dateText) {
  try { localStorage.setItem("lastBackup", dateText); } catch (e) {}
  if (lastBackupEl) lastBackupEl.textContent = dateText;
  updateBackupReminderDot();
  refreshBackupReminderCard();
}
// بطاقة سطر واحد بعد إنهاء الجلسة، فيها رابط لزرار النسخ في الإعدادات.
function refreshBackupReminderCard() {
  const card = document.getElementById("wo-backup-reminder-card");
  const text = document.getElementById("wo-backup-reminder-text");
  if (!card || !text) return;
  text.textContent = backupReminderText(loadLastBackupDate());
}
function showBackupReminderCard() {
  refreshBackupReminderCard();
  const card = document.getElementById("wo-backup-reminder-card");
  if (card) card.style.display = "block";
}
function hideBackupReminderCard() {
  const card = document.getElementById("wo-backup-reminder-card");
  if (card) card.style.display = "none";
}
function goToBackupButton() {
  if (typeof showTab === "function") showTab("settings");
  const section = document.getElementById("backup");
  if (section) {
    if (section.tagName === "DETAILS") section.open = true;
    section.scrollIntoView({ behavior: "smooth" });
  }
}
// مشاركة النسخة: Web Share بملف لو مدعومة، وإلا تنزيل عادي.
function backupShareMode(nav, file) {
  try {
    if (nav && nav.share && nav.canShare && file && nav.canShare({ files: [file] })) {
      return "share";
    }
  } catch (e) {}
  return "download";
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
    messageSettings: (typeof loadWorkoutMessageSettings === "function") ? loadWorkoutMessageSettings() : undefined,
    gymDays: (typeof loadGymDaySettings === "function") ? loadGymDaySettings() : undefined,
    workoutDayChoice: (typeof loadWorkoutDayChoice === "function") ? loadWorkoutDayChoice() : undefined,
    setSheetReturnToList: (typeof loadSetSheetReturnToList === "function") ? loadSetSheetReturnToList() : undefined,
    goalWeight: (typeof loadGoalWeight === "function") ? loadGoalWeight() : undefined,
    fastingLunarShift: (typeof loadFastingLunarShift === "function") ? loadFastingLunarShift() : undefined
  };
  for (const table of BACKUP_TABLES) {
    data[table] = db[table] ? await db[table].toArray() : [];
  }
  // علامات الحذف ووقت التصدير جزء من حالة المزامنة؛ الباك أب القديم من غيرهم يسترجع عادي.
  data.syncTombstones = db.syncTombstones
    ? await db.syncTombstones.toArray() : [];
  data.exportedAt = Date.now();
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
      ? "التخزين الدائم: ممنوح (المتصفح هيحافظ على بياناتك)"
      : "التخزين الدائم: غير ممنوح (المتصفح ممكن يمسح البيانات لو المساحة ضاقت)";
  }
}

// حفظ نسخة احتياطية (ملف JSON بينزل على جهازك)
exportBtn.addEventListener("click", async function () {
  const data = await buildBackupData();
  const dateText = backupDateText();
  downloadBackupData(data, "fit-backup-" + dateText + ".json");
  markBackupDone(dateText);
});

// مشاركة النسخة الاحتياطية بملف، وبديلها التنزيل العادي.
if (shareBtn) shareBtn.addEventListener("click", async function () {
  const data = await buildBackupData();
  const dateText = backupDateText();
  const filename = "fit-backup-" + dateText + ".json";
  let file = null;
  try {
    file = new File([JSON.stringify(data, null, 2)], filename,
      { type: "application/json" });
  } catch (e) { file = null; }
  if (backupShareMode(navigator, file) === "share") {
    try {
      await navigator.share({ files: [file], title: "نسخة احتياطية" });
      markBackupDone(dateText);
      return;
    } catch (e) {
      if (e && e.name === "AbortError") return; // المستخدم لغى المشاركة بنفسه
    }
  }
  downloadBackupData(data, filename);
  markBackupDone(dateText);
});

const backupReminderGoBtn = document.getElementById("wo-backup-reminder-go-btn");
if (backupReminderGoBtn) backupReminderGoBtn.addEventListener("click", goToBackupButton);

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
    if (typeof window.fitSyncBeforeRestore === "function") {
      await window.fitSyncBeforeRestore(data);
    }
    try {
      await restoreBackupTables(db, data);
    } finally {
      if (typeof window.fitSyncAfterRestore === "function") {
        await window.fitSyncAfterRestore(data);
      }
    }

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
    if (typeof data.setSheetReturnToList === "boolean" &&
        typeof saveSetSheetReturnToList === "function") {
      saveSetSheetReturnToList(data.setSheetReturnToList);
      if (typeof initSetSheetReturnSetting === "function") initSetSheetReturnSetting();
    }
    if (data.goalWeight && typeof saveGoalWeight === "function") {
      saveGoalWeight(data.goalWeight);
      if (typeof refreshGoalWeightSetting === "function") refreshGoalWeightSetting();
    }
    if ((data.fastingLunarShift === -1 || data.fastingLunarShift === 0 ||
         data.fastingLunarShift === 1) &&
        typeof saveFastingLunarShift === "function") {
      saveFastingLunarShift(data.fastingLunarShift);
      if (typeof initFastingSettings === "function") initFastingSettings();
    }
    if (data.workoutDayChoice && typeof saveWorkoutDayChoice === "function") {
      saveWorkoutDayChoice(data.workoutDayChoice);
    }
    if (data.gymDays && typeof saveGymDaySettings === "function") {
      saveGymDaySettings(data.gymDays);
      if (typeof initGymDaySettingsUI === "function") initGymDaySettingsUI();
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
    if (typeof renderWorkoutDays === "function") await renderWorkoutDays();
    if (typeof renderGymDayCard === "function") await renderGymDayCard();
    if (typeof renderReport === "function") await renderReport();
    if (typeof renderFastingHome === "function") await renderFastingHome();

    showBackupMessage("تم الاسترجاع بنجاح");
  } catch (e) {
    showBackupMessage("حصل خطأ في قراءة ملف النسخة الاحتياطية");
  }
  importFile.value = "";
});

showLastBackup();
showAppVersion();
updateBackupReminderDot();
initPersistentStorage();
