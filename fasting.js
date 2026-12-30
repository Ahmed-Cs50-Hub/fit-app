// fasting.js — متابعة الصيام جوه التطبيق (المرحلة 4، v70)
// الاثنين والخميس + الأيام القمرية 13 و14 و15 هجري (أم القرى، «متوقع»).
// التنبيه جوه التطبيق عند الفتح بس: مفيش Push ولا إشعار والتطبيق مقفول،
// وتذكيرات Google Calendar بتاعة المالك تفضل زي ما هي.
// اليوم اللي ما اتسجلش يفضل «مش معروف» — التطبيق ما بيخترعش بيانات.

const FASTING_SHIFT_STORAGE_KEY = "fastingLunarShiftV1";
const FASTING_WEEKDAY_NAMES = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء",
  "الخميس", "الجمعة", "السبت"];
// «بكرة صيام» تظهر من الساعة دي بالليل (بعد المغرب تقريبًا).
const FASTING_EVENING_HOUR = 17;

function loadFastingLunarShift() {
  try {
    const value = Number(JSON.parse(
      localStorage.getItem(FASTING_SHIFT_STORAGE_KEY) || "0"));
    return value === -1 || value === 1 ? value : 0;
  } catch (e) { return 0; }
}
function saveFastingLunarShift(value) {
  const shift = value === -1 || value === 1 ? value : 0;
  try {
    localStorage.setItem(FASTING_SHIFT_STORAGE_KEY, JSON.stringify(shift));
  } catch (e) {}
  return shift;
}

function fastingDateText(dateObj) {
  const month = String(dateObj.getMonth() + 1).padStart(2, "0");
  const day = String(dateObj.getDate()).padStart(2, "0");
  return dateObj.getFullYear() + "-" + month + "-" + day;
}
function fastingParseDate(dateStr) {
  const parts = String(dateStr || "").split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}
function fastingAddDays(dateObj, days) {
  return new Date(dateObj.getFullYear(), dateObj.getMonth(),
    dateObj.getDate() + days);
}

// يوم الشهر الهجري بأم القرى، أو null لو Intl مش داعم التقويم.
let fastingHijriFormatter = null;
function fastingHijriDay(dateObj) {
  try {
    if (!fastingHijriFormatter) {
      fastingHijriFormatter = new Intl.DateTimeFormat(
        "en-u-ca-islamic-umalqura", { day: "numeric" });
    }
    const parts = fastingHijriFormatter.formatToParts(dateObj);
    for (const part of parts) {
      if (part.type === "day") {
        const day = Number(part.value);
        return day >= 1 && day <= 30 ? day : null;
      }
    }
    return null;
  } catch (e) { return null; }
}

// معلومات يوم: صيام مقرر ولا لأ وليه.
// التزحيل اليدوي بيحرّك الأيام القمرية بس: +1 يعني 13-15 بعد يوم من حساب
// أم القرى، و-1 يعني قبل يوم (رؤية الهلال ممكن تحرّك الشهر يوم).
function fastingInfoForDate(dateOrStr, shift) {
  const dateObj = typeof dateOrStr === "string"
    ? fastingParseDate(dateOrStr) : dateOrStr;
  if (!dateObj || isNaN(dateObj)) {
    return { date: "", isFast: false, reasons: [], hijriDay: null };
  }
  const lunarShift = shift === undefined ? loadFastingLunarShift() : shift;
  const reasons = [];
  const weekday = dateObj.getDay();
  if (weekday === 1 || weekday === 4) {
    reasons.push(FASTING_WEEKDAY_NAMES[weekday]);
  }
  const hijriDay = fastingHijriDay(fastingAddDays(dateObj, -lunarShift));
  if (hijriDay !== null && hijriDay >= 13 && hijriDay <= 15) {
    reasons.push(hijriDay + " هجري متوقع");
  }
  return {
    date: fastingDateText(dateObj),
    isFast: reasons.length > 0,
    reasons: reasons,
    hijriDay: hijriDay
  };
}
function fastingReasonText(info) {
  return info && info.reasons.length ? info.reasons.join(" + ") : "";
}

// أحدث سجل لليوم (لو حصل تكرار من مزامنة، الأحدث يكسب).
function fastingLatestRecord(records) {
  let latest = null;
  (records || []).forEach(function (record) {
    if (!record || (record.status !== "fasted" && record.status !== "not")) {
      return;
    }
    if (!latest ||
        (Number(record.updatedAt) || 0) > (Number(latest.updatedAt) || 0) ||
        ((Number(record.updatedAt) || 0) ===
          (Number(latest.updatedAt) || 0) && record.id > latest.id)) {
      latest = record;
    }
  });
  return latest;
}
async function getFastingRecord(dateStr) {
  if (typeof db === "undefined" || !db.fastingDays) return null;
  const rows = await db.fastingDays.where("date").equals(dateStr).toArray();
  return fastingLatestRecord(rows);
}

// تسجيل/تصحيح يوم. status: "fasted" | "not" | null (إلغاء التسجيل).
// بيخلي سجل واحد بس لليوم، وبيمسح أي تكرار قديم لنفس اليوم.
async function setFastingStatus(dateStr, status) {
  if (typeof db === "undefined" || !db.fastingDays) return null;
  const rows = await db.fastingDays.where("date").equals(dateStr).toArray();
  const latest = fastingLatestRecord(rows);
  if (status !== "fasted" && status !== "not") {
    for (const row of rows) await db.fastingDays.delete(row.id);
    return null;
  }
  let savedId;
  if (latest) {
    await db.fastingDays.update(latest.id, { status: status });
    savedId = latest.id;
  } else {
    savedId = await db.fastingDays.add({ date: dateStr, status: status });
  }
  for (const row of rows) {
    if (row.id !== savedId) await db.fastingDays.delete(row.id);
  }
  return db.fastingDays.get(savedId);
}

// إحصائية أسبوع: الأيام المقررة اللي عدّت (لحد النهاردة) وحالة كل يوم.
function fastingWeekStats(startStr, endStr, records, todayStr, shift) {
  const byDate = {};
  (records || []).forEach(function (record) {
    if (!record || !record.date) return;
    if (!byDate[record.date]) byDate[record.date] = [];
    byDate[record.date].push(record);
  });
  const rows = [];
  let current = fastingParseDate(startStr);
  const end = fastingParseDate(endStr);
  while (current && end && current <= end) {
    const info = fastingInfoForDate(current, shift);
    if (info.isFast) {
      const record = fastingLatestRecord(byDate[info.date]);
      rows.push({
        date: info.date,
        reason: fastingReasonText(info),
        status: record ? record.status : null,
        elapsed: !todayStr || info.date <= todayStr
      });
    }
    current = fastingAddDays(current, 1);
  }
  const elapsed = rows.filter(function (row) { return row.elapsed; });
  return {
    rows: rows,
    scheduled: elapsed.length,
    fasted: elapsed.filter(function (r) { return r.status === "fasted"; }).length,
    notFasted: elapsed.filter(function (r) { return r.status === "not"; }).length,
    unknown: elapsed.filter(function (r) { return !r.status; }).length
  };
}

// أنواع وجبة إضافية تظهر في أيام الصيام بس (food.js بينده دي).
function fastingMealTypesForDate(dateStr) {
  if (!dateStr) return [];
  return fastingInfoForDate(dateStr).isFast ? ["سحور", "إفطار"] : [];
}

// ---- سطر الحالة في شاشة «النهارده» ----
function fastingHomeRow(text, dateStr, record) {
  const row = document.createElement("div");
  row.className = "fasting-home-row";
  const label = document.createElement("span");
  label.className = "fasting-home-text";
  label.textContent = text;
  row.appendChild(label);
  if (dateStr) {
    const actions = document.createElement("span");
    actions.className = "fasting-home-actions";
    [["fasted", "صمت ✓"], ["not", "ما صمتش"]].forEach(function (pair) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "fasting-home-btn" +
        (record && record.status === pair[0] ? " active" : "");
      btn.textContent = pair[1];
      btn.setAttribute("aria-pressed",
        record && record.status === pair[0] ? "true" : "false");
      btn.addEventListener("click", async function () {
        await setFastingStatus(dateStr, pair[0]);
        await renderFastingHome();
        if (typeof renderReport === "function") renderReport();
      });
      actions.appendChild(btn);
    });
    if (record) {
      const clear = document.createElement("button");
      clear.type = "button";
      clear.className = "fasting-home-clear";
      clear.textContent = "إلغاء التسجيل";
      clear.addEventListener("click", async function () {
        await setFastingStatus(dateStr, null);
        await renderFastingHome();
        if (typeof renderReport === "function") renderReport();
      });
      actions.appendChild(clear);
    }
    row.appendChild(actions);
  }
  return row;
}

let fastingRenderSeq = 0;
async function renderFastingHome(nowOverride) {
  const box = document.getElementById("fasting-home-line");
  if (!box) return;
  // نداءات متزامنة (فتح + تحديث شاشة + رجوع للتطبيق) ما تكررش السطر:
  // آخر نداء بس هو اللي يكتب.
  const seq = ++fastingRenderSeq;
  const now = nowOverride || new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayInfo = fastingInfoForDate(today);
  const yesterdayInfo = fastingInfoForDate(fastingAddDays(today, -1));
  const tomorrowInfo = fastingInfoForDate(fastingAddDays(today, 1));
  const evening = now.getHours() >= FASTING_EVENING_HOUR;

  const fragment = document.createDocumentFragment();
  let shown = false;

  // امبارح كان صيام ولسه ما اتسجلش: سؤال واحد بضغطة.
  if (yesterdayInfo.isFast) {
    const yesterdayRecord = await getFastingRecord(yesterdayInfo.date);
    if (!yesterdayRecord) {
      fragment.appendChild(fastingHomeRow(
        "امبارح كان صيام (" + fastingReasonText(yesterdayInfo) + ") — صمت؟",
        yesterdayInfo.date, null));
      shown = true;
    }
  }

  if (todayInfo.isFast) {
    const todayRecord = await getFastingRecord(todayInfo.date);
    let text = "النهاردة صيام (" + fastingReasonText(todayInfo) + ")";
    if (evening && tomorrowInfo.isFast) text += "، وبكرة كمان صيام";
    fragment.appendChild(fastingHomeRow(text, todayInfo.date, todayRecord));
    shown = true;
  } else if (evening && tomorrowInfo.isFast) {
    fragment.appendChild(fastingHomeRow(
      "بكرة صيام (" + fastingReasonText(tomorrowInfo) + ") — حضّر سحورك",
      null, null));
    shown = true;
  }

  if (seq !== fastingRenderSeq) return;
  box.innerHTML = "";
  box.appendChild(fragment);
  box.style.display = shown ? "" : "none";
}

// ---- قسم الإعدادات: التزحيل القمري ----
function refreshFastingShiftUI() {
  const shift = loadFastingLunarShift();
  document.querySelectorAll(".fasting-shift-btn").forEach(function (btn) {
    const active = Number(btn.dataset.shift) === shift;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });
  const note = document.getElementById("fasting-next-note");
  if (note) {
    // أقرب يوم صيام جاي (لحد 10 أيام) كمعلومة وصفية بس.
    const today = new Date();
    let text = "";
    for (let i = 0; i <= 10; i++) {
      const info = fastingInfoForDate(fastingAddDays(
        new Date(today.getFullYear(), today.getMonth(), today.getDate()), i));
      if (info.isFast) {
        const when = i === 0 ? "النهاردة" : i === 1 ? "بكرة" : "يوم " + info.date;
        text = "أقرب صيام: " + when + " (" + fastingReasonText(info) + ").";
        break;
      }
    }
    note.textContent = text;
  }
}
function initFastingSettings() {
  refreshFastingShiftUI();
  document.querySelectorAll(".fasting-shift-btn").forEach(function (btn) {
    if (btn.dataset.bound) return;
    btn.dataset.bound = "1";
    btn.addEventListener("click", async function () {
      saveFastingLunarShift(Number(btn.dataset.shift));
      refreshFastingShiftUI();
      await renderFastingHome();
      if (typeof renderReport === "function") renderReport();
      if (typeof renderMealTypeChips === "function") renderMealTypeChips();
      if (typeof showFastToast === "function") {
        showFastToast("اتحفظ تزحيل الأيام القمرية", false, null);
      }
    });
  });
}

initFastingSettings();
renderFastingHome().catch(function () {});
document.addEventListener("visibilitychange", function () {
  if (!document.hidden) renderFastingHome().catch(function () {});
});

// للفحص والاختبار بس
window.__fastingTest = {
  info: fastingInfoForDate,
  hijriDay: fastingHijriDay,
  weekStats: fastingWeekStats,
  setStatus: setFastingStatus,
  getRecord: getFastingRecord,
  renderHome: renderFastingHome,
  loadShift: loadFastingLunarShift,
  saveShift: saveFastingLunarShift
};
