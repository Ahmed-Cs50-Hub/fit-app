// app.js — تسجيل الوزن وعرضه

// هدف الوزن من الإعدادات (الافتراضي 80 زي ما كان ثابت في الكود).
const GOAL_WEIGHT_DEFAULT = 80;
const GOAL_WEIGHT_STORAGE_KEY = "goalWeightKgV1";
function loadGoalWeight() {
  try {
    const value = Number(JSON.parse(localStorage.getItem(GOAL_WEIGHT_STORAGE_KEY) || "null"));
    return value >= 20 && value <= 300 ? value : GOAL_WEIGHT_DEFAULT;
  } catch (e) { return GOAL_WEIGHT_DEFAULT; }
}
function saveGoalWeight(value) {
  const number = Number(value);
  if (!(number >= 20 && number <= 300)) return null;
  try { localStorage.setItem(GOAL_WEIGHT_STORAGE_KEY, JSON.stringify(number)); } catch (e) {}
  return number;
}
function refreshGoalWeightSetting() {
  const input = document.getElementById("goal-weight-input");
  if (input) input.value = loadGoalWeight();
  const label = document.getElementById("goal-weight-label");
  if (label) label.textContent = loadGoalWeight();
}
function initGoalWeightSetting() {
  refreshGoalWeightSetting();
  const btn = document.getElementById("goal-weight-save-btn");
  if (!btn || btn.dataset.bound) return;
  btn.dataset.bound = "1";
  btn.addEventListener("click", async function () {
    const input = document.getElementById("goal-weight-input");
    const saved = saveGoalWeight(input ? input.value : "");
    if (saved === null) {
      if (typeof showFastToast === "function") showFastToast("اكتب هدف وزن بين 20 و300 كجم", false, null);
      return;
    }
    refreshGoalWeightSetting();
    await showWeights();
    if (typeof renderReport === "function") await renderReport();
    if (typeof showFastToast === "function") showFastToast("تم حفظ هدف الوزن: " + saved + " كجم", false, null);
  });
}

const form = document.getElementById("weight-form");
const dateInput = document.getElementById("weight-date");
const valueInput = document.getElementById("weight-value");
const conditionInput = document.getElementById("weight-condition");
const notesInput = document.getElementById("weight-notes");
const listEl = document.getElementById("weight-list");
const lastWeightEl = document.getElementById("last-weight");
const diffEl = document.getElementById("diff-to-goal");

// تاريخ النهارده بتوقيت جهازك
function todayString() {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + month + "-" + day;
}

// عرض السجل والملخص
async function showWeights() {
  refreshGoalWeightSetting();
  const all = await db.weights.orderBy("date").reverse().toArray();

  listEl.innerHTML = "";
    for (const w of all) {
    const li = document.createElement("li");
    let text = w.date + " — " + w.value + " كجم";
    if (w.condition) text += " (" + w.condition + ")";
    if (w.notes) text += " — " + w.notes;

    const span = document.createElement("span");
    span.textContent = text;

    const del = document.createElement("button");
    del.type = "button";
    del.className = "delete-btn";
    del.textContent = "مسح";
    del.addEventListener("click", async function () {
      if (confirm("تمسح الوزن ده؟\n" + text)) {
        await db.weights.delete(w.id);
        await showWeights();
      }
    });

    li.appendChild(span);
    li.appendChild(del);
    listEl.appendChild(li);
  }

  if (all.length > 0) {
    const last = all[0].value;
    const diff = (last - loadGoalWeight()).toFixed(1);
    lastWeightEl.textContent = last + " كجم";
    diffEl.textContent = diff + " كجم";
  } else {
    lastWeightEl.textContent = "—";
    diffEl.textContent = "—";
  }
}

// عند الضغط على حفظ
form.addEventListener("submit", async function (event) {
  event.preventDefault();

  await db.weights.add({
    date: dateInput.value,
    value: parseFloat(valueInput.value),
    condition: conditionInput.value,
    notes: notesInput.value
  });

  valueInput.value = "";
  conditionInput.value = "";
  notesInput.value = "";

  await showWeights();
});

// أول ما الصفحة تفتح
dateInput.value = todayString();
initGoalWeightSetting();
showWeights();
// تسجيل الحارس عشان التطبيق يشتغل من غير نت
if ("serviceWorker" in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  const pageLoadedAt = Date.now();
  let reloadingForUpdate = false;

  navigator.serviceWorker.addEventListener("controllerchange", function () {
    if (!hadController || reloadingForUpdate) return;
    if (Date.now() - pageLoadedAt > 30000) return;
    reloadingForUpdate = true;
    window.location.reload();
  });

  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" })
    .then(function (registration) {
      function checkForUpdate() {
        registration.update().catch(function () {});
      }
      checkForUpdate();
      window.addEventListener("online", checkForUpdate);
      document.addEventListener("visibilitychange", function () {
        if (!document.hidden) checkForUpdate();
      });
    })
    .catch(function () {});
}