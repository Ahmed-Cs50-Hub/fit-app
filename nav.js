// nav.js — التنقل: 4 تبويبات + زر إضافة مركزي، والتقرير/الإعدادات جوه المزيد
// زر الرجوع (أندرويد/المتصفح): كل شيت أو صفحة فرعية أو تبويب له خطوة في
// الـHistory، فالرجوع يقفل الطبقة اللي فوق بس ويرجع للتبويب اللي كنت فيه.
// الخروج من التطبيق بيحصل بس من «النهارده» ومفيش حاجة مفتوحة.

const tabButtons = document.querySelectorAll("#bottom-nav button[data-tab]");
const tabPages = document.querySelectorAll(".tab-page");

// الطبقات اللي الرجوع يقفلها: شيتات (modal) وصفحات فرعية جوه تبويب (sub).
// close بتتنادى وقت الرجوع بس، وبتشاور على دوال القفل الأصلية.
const NAV_LAYERS = {
  "quick-add":        { tab: null,       modal: true,  close: function () { if (typeof closeQuickAdd === "function") closeQuickAdd(); } },
  "fast-log":         { tab: "food",     modal: true,  close: function () { if (typeof closeFastLogSheet === "function") closeFastLogSheet(); } },
  "meal-editor":      { tab: "food",     modal: false, close: function () { if (typeof closeMealEditor === "function") closeMealEditor(); } },
  "food-subview":     { tab: "food",     modal: false, close: function () { if (typeof switchFoodSubView === "function") switchFoodSubView("meals"); } },
  "wo-picker":        { tab: "workouts", modal: true,  close: function () { if (typeof closeExercisePicker === "function") closeExercisePicker(); } },
  "wo-set":           { tab: "workouts", modal: true,  close: function () { if (typeof closeSetSheet === "function") closeSetSheet(); } },
  "wo-outlier":       { tab: "workouts", modal: true,  close: function () { if (typeof workoutCloseOutlier === "function") workoutCloseOutlier(false); } },
  "wo-session":       { tab: "workouts", modal: false, close: function () { if (typeof closeSessionPage === "function") closeSessionPage(); } },
  "wo-start":         { tab: "workouts", modal: false, close: function () { if (typeof closeWorkoutStartScreen === "function") closeWorkoutStartScreen(); } },
  "wo-day-editor":    { tab: "workouts", modal: false, close: function () { if (typeof closeWorkoutDayEditor === "function") closeWorkoutDayEditor(); } },
  "wo-history":       { tab: "workouts", modal: false, close: function () { if (typeof closeExerciseHistory === "function") closeExerciseHistory(); } },
  "wo-full-editor":   { tab: "workouts", modal: false, close: function () { if (typeof closeFullSetEditor === "function") closeFullSetEditor(); } },
  "wo-exercise-form": { tab: "workouts", modal: false, close: function () { if (typeof closeExerciseForm === "function") closeExerciseForm(); } }
};

let navCurrentTab = "home";
let navOpenLayers = [];        // الطبقات المفتوحة فعليًا دلوقتي (بالترتيب)
let navStack = [];             // مراية لخطوات الـHistory بتاعتنا
let navIndex = -1;             // إحنا واقفين فين في navStack
let navApplying = false;       // بنطبّق خطوة رجوع/تقديم: القفل/الفتح ما يلمسش الـHistory
let navHistoryOk = true;       // لو الـHistory API رفض (file:// مثلًا) نشتغل من غيره

function navStateKey(state) {
  return state.tab + "|" + state.layers.join(",");
}
function navCurrentState() {
  return { tab: navCurrentTab, layers: navOpenLayers.slice() };
}
function navPushState(state) {
  navStack = navStack.slice(0, navIndex + 1);
  navStack.push({ tab: state.tab, layers: state.layers.slice() });
  navIndex = navStack.length - 1;
  if (!navHistoryOk) return;
  try { history.pushState({ fitNav: 1, idx: navIndex }, ""); }
  catch (e) { navHistoryOk = false; }
}
function navReplaceState(state) {
  if (navIndex < 0) { navStack = [{ tab: state.tab, layers: state.layers.slice() }]; navIndex = 0; }
  else navStack[navIndex] = { tab: state.tab, layers: state.layers.slice() };
  if (!navHistoryOk) return;
  try { history.replaceState({ fitNav: 1, idx: navIndex }, ""); }
  catch (e) { navHistoryOk = false; }
}

// تطبيق تبويب على الشاشة بس، من غير ما يلمس الـHistory
function applyTab(name) {
  navCurrentTab = name;
  tabPages.forEach(function (p) {
    p.classList.toggle("active", p.id === "tab-" + name);
    if (p.id === "tab-" + name) {
      // إعادة تشغيل حركة الدخول كل مرة (الأنيميشن على العنصر نفسه
      // ما بيشتغلش تاني لوحده بعد أول مرة)
      p.classList.remove("anim-in");
      void p.offsetWidth;
      p.classList.add("anim-in");
    }
  });
  const navName = (name === "report" || name === "settings") ? "more" : name;
  tabButtons.forEach(function (b) {
    b.classList.toggle("active", b.dataset.tab === navName);
  });
  try { localStorage.setItem("lastTab", name); } catch (e) {}
  const foodDot = document.getElementById("food-reminder-dot");
  if (foodDot && name === "food") foodDot.style.display = "none";
  const backupDot = document.getElementById("settings-backup-dot");
  if (backupDot && (name === "more" || name === "settings" || name === "report")) {
    backupDot.style.display = "none";
  }
  window.scrollTo(0, 0);
  if (name === "home") refreshHome();
}

// قفل طبقة فعليًا (الشاشة + التتبع) من غير خطوة History
function navCloseLayerRaw(id) {
  const at = navOpenLayers.indexOf(id);
  if (at === -1) return;
  navOpenLayers.splice(at, 1);
  const layer = NAV_LAYERS[id];
  if (layer) {
    navApplying = true;
    try { layer.close(); } finally { navApplying = false; }
  }
}

function showTab(name) {
  if (navApplying) { applyTab(name); return; }
  // تبديل التبويب يقفل الشيتات المفتوحة، والصفحات الفرعية تفضل زي ما هي
  // جوه تبويبها (الرجوع يرجع لها زي ما سبتها)
  navOpenLayers.slice().forEach(function (id) {
    if (NAV_LAYERS[id] && NAV_LAYERS[id].modal) navCloseLayerRaw(id);
  });
  const layersHere = navOpenLayers.filter(function (id) {
    return NAV_LAYERS[id] && NAV_LAYERS[id].tab === name;
  });
  if (name === navCurrentTab && navIndex >= 0 &&
      navStateKey(navStack[navIndex]) === name + "|" + layersHere.join(",")) {
    applyTab(name);
    return;
  }
  applyTab(name);
  navPushState({ tab: name, layers: layersHere });
}

// دوال الفتح/القفل الأصلية بتنادي دول عشان الرجوع يبقى متزامن
function navLayerOpened(id) {
  if (!NAV_LAYERS[id]) return;
  // حركة دخول الشيت: إعادة تشغيلها على محتوى الشيت كل فتح
  const sheet = document.querySelector("[data-nav-layer=\"" + id + "\"] .bottom-sheet-content, " +
    "[data-nav-layer=\"" + id + "\"] .quick-add-sheet");
  if (sheet) {
    sheet.classList.remove("anim-in");
    void sheet.offsetWidth;
    sheet.classList.add("anim-in");
  }
  if (navApplying) {
    if (navOpenLayers.indexOf(id) === -1) navOpenLayers.push(id);
    return;
  }
  if (navOpenLayers.indexOf(id) !== -1) return; // مفتوحة أصلًا: مفيش خطوة جديدة
  navOpenLayers.push(id);
  const layersHere = navOpenLayers.filter(function (l) {
    return NAV_LAYERS[l] && (NAV_LAYERS[l].tab === navCurrentTab || NAV_LAYERS[l].tab === null);
  });
  navPushState({ tab: navCurrentTab, layers: layersHere });
}

function navLayerClosed(id) {
  const at = navOpenLayers.indexOf(id);
  if (at === -1) return;
  navOpenLayers.splice(at, 1);
  if (navApplying || navIndex < 0) return;
  // القفل من جوه التطبيق (حفظ/إلغاء/×): نحدّث الخطوة الحالية بدل ما
  // نرجع خطوة، عشان أي فتح بعدها على طول ما يتلخبطش. الخطوات المكررة
  // اللي ممكن تفضل بتتخطى لوحدها وقت الرجوع.
  const layersHere = navOpenLayers.filter(function (l) {
    return NAV_LAYERS[l] && (NAV_LAYERS[l].tab === navCurrentTab || NAV_LAYERS[l].tab === null);
  });
  navReplaceState({ tab: navCurrentTab, layers: layersHere });
}

// زرار رجوع/إلغاء جوه التطبيق: لو الطبقة دي هي اللي فوق، الرجوع الحقيقي
// يقفلها ويفضل التاريخ نضيف؛ غير كده نقفلها على طول.
function navRequestClose(id, closeFn) {
  const top = navIndex >= 0 ? navStack[navIndex].layers : [];
  if (navHistoryOk && navIndex > 0 && top[top.length - 1] === id &&
      navOpenLayers.indexOf(id) !== -1) {
    history.back();
  } else if (typeof closeFn === "function") {
    closeFn();
  }
}
window.navLayerOpened = navLayerOpened;
window.navLayerClosed = navLayerClosed;
window.navRequestClose = navRequestClose;

// الرجوع/التقديم الحقيقي: نقفل الطبقات اللي مش في الخطوة الهدف، ونبدّل
// التبويب. طبقة في الهدف ومش مفتوحة (تقديم بعد قفل) ما بتتفتحش من نفسها
// لأن سياقها (تمرين/جلسة) مش محفوظ؛ بنثبّت الخطوة على الواقع ونكمل.
window.addEventListener("popstate", function (event) {
  const state = event.state;
  if (!state || state.fitNav !== 1 || typeof state.idx !== "number") return;
  const targetIdx = state.idx;
  if (targetIdx < 0 || targetIdx >= navStack.length) return;
  const direction = targetIdx > navIndex ? 1 : -1;
  const beforeKey = navCurrentTab + "|" +
    navOpenLayers.filter(function (l) {
      return NAV_LAYERS[l] && (NAV_LAYERS[l].tab === navCurrentTab || NAV_LAYERS[l].tab === null);
    }).join(",");
  navIndex = targetIdx;
  const target = navStack[navIndex];

  navApplying = true;
  try {
    // اقفل اللي مفتوح ومش مطلوب في الهدف (الأعلى الأول)
    navOpenLayers.slice().reverse().forEach(function (id) {
      const layer = NAV_LAYERS[id];
      const wanted = target.layers.indexOf(id) !== -1 && layer &&
        (layer.tab === target.tab || layer.tab === null);
      if (!wanted && layer && (layer.modal || layer.tab === target.tab)) {
        navOpenLayers.splice(navOpenLayers.indexOf(id), 1);
        layer.close();
      }
    });
    if (target.tab !== navCurrentTab) applyTab(target.tab);
  } finally {
    navApplying = false;
  }

  // ثبّت الخطوة على الواقع بعد التطبيق
  const layersHere = navOpenLayers.filter(function (l) {
    return NAV_LAYERS[l] && (NAV_LAYERS[l].tab === navCurrentTab || NAV_LAYERS[l].tab === null);
  });
  const afterKey = navCurrentTab + "|" + layersHere.join(",");
  navReplaceState({ tab: navCurrentTab, layers: layersHere });

  // خطوة مكررة (نفس الشاشة): كمّل في نفس الاتجاه بدل ضغطة رجوع فاضية
  if (afterKey === beforeKey && navHistoryOk) {
    if (direction < 0 && navIndex > 0) history.back();
    else if (direction > 0 && navIndex < navStack.length - 1) history.forward();
  }
});

tabButtons.forEach(function (b) {
  b.addEventListener("click", function () { showTab(b.dataset.tab); });
});

// قائمة المزيد
document.querySelectorAll(".more-item").forEach(function (item) {
  item.addEventListener("click", function () {
    showTab(item.dataset.openTab);
    setTimeout(function () {
      if (item.dataset.subnav) {
        const sub = document.getElementById(item.dataset.subnav);
        if (sub) sub.click();
      }
      if (item.dataset.scrollTo) {
        const target = document.getElementById(item.dataset.scrollTo);
        if (target) {
          if (target.tagName === "DETAILS") target.open = true;
          const group = target.closest ? target.closest("details") : null;
          if (group) group.open = true;
          target.scrollIntoView({ behavior: "smooth" });
        }
      }
    }, 60);
  });
});

// رجوع من الصفحات الفرعية لقائمة المزيد: رجوع حقيقي لو جينا منها
document.querySelectorAll(".sub-back-btn").forEach(function (btn) {
  btn.addEventListener("click", function () {
    if (navHistoryOk && navIndex > 0 &&
        (navCurrentTab === "report" || navCurrentTab === "settings")) {
      history.back();
    } else {
      showTab("more");
    }
  });
});

// Escape يقفل الطبقة اللي فوق، زي زرار الرجوع
document.addEventListener("keydown", function (event) {
  if (event.key !== "Escape") return;
  const top = navOpenLayers[navOpenLayers.length - 1];
  if (top) navRequestClose(top, function () { NAV_LAYERS[top].close(); });
});

// أزرار شاشة النهارده
const homeMealBtn = document.getElementById("home-meal-btn");
if (homeMealBtn) homeMealBtn.addEventListener("click", function () {
  if (typeof openFastLogSheet === "function") openFastLogSheet();
});
const homeWorkoutBtn = document.getElementById("home-workout-btn");
if (homeWorkoutBtn) homeWorkoutBtn.addEventListener("click", function () {
  showTab("workouts");
  const start = document.getElementById("wo-new-session-btn");
  if (start) start.click();
});
const homeWeightBtn = document.getElementById("home-weight-btn");
if (homeWeightBtn) homeWeightBtn.addEventListener("click", function () {
  const details = document.getElementById("home-weight-details");
  if (details) details.open = true;
  const sec = document.getElementById("add-weight");
  if (sec) sec.scrollIntoView({ behavior: "smooth" });
  const input = document.getElementById("weight-value");
  if (input) setTimeout(function () { input.focus(); }, 250);
});

// شاشة النهارده: وصف بس، من غير أرقام مخترعة أو ذنب
async function refreshHome() {
  if (typeof renderFastingHome === "function") {
    renderFastingHome().catch(function () {});
  }
  const dateEl = document.getElementById("home-date");
  const titleEl = document.getElementById("home-next-title");
  const subEl = document.getElementById("home-next-sub");
  const lastWorkoutEl = document.getElementById("home-last-workout");
  const weekEl = document.getElementById("home-week");
  const now = new Date();
  const greetingEl = document.getElementById("home-greeting");
  if (greetingEl) {
    const hour = now.getHours();
    greetingEl.textContent = hour >= 5 && hour < 12 ? "صباح الخير يا أحمد"
      : hour >= 12 && hour < 18 ? "نهارك سعيد يا أحمد" : "مساء الخير يا أحمد";
  }
  if (dateEl) {
    dateEl.textContent = now.toLocaleDateString("ar-EG-u-nu-latn",
      { weekday: "long", day: "numeric", month: "long" });
  }
  try {
    const today = typeof todayString === "function" ? todayString() : null;
    let mealsToday = 0;
    if (today && typeof db !== "undefined" && db.eatingOccasions) {
      mealsToday = await db.eatingOccasions.where("date").equals(today).count();
    }
    let lastSession = null, weekDays = {};
    if (typeof db !== "undefined" && db.sessions) {
      const sessions = await db.sessions.toArray();
      const dated = sessions.filter(function (s) { return s.date && !s.legacyKey; })
        .sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      lastSession = dated[0] || null;
      const sets = db.sets ? await db.sets.toArray() : [];
      const withSets = {};
      sets.forEach(function (st) { withSets[st.sessionId] = true; });
      dated.forEach(function (s) { if (withSets[s.id]) weekDays[s.date] = true; });
    }
    const chipEl = document.getElementById("home-status-chip");
    if (chipEl) {
      chipEl.textContent = mealsToday === 0 ? "لسه مفيش أكل متسجل"
        : mealsToday === 1 ? "وجبة متسجلة النهاردة"
        : mealsToday + " وجبات متسجلة النهاردة";
    }
    if (titleEl && subEl) {
      if (mealsToday === 0) {
        titleEl.textContent = "سجّل أول وجبة النهاردة";
        subEl.textContent = "اكتب أكلك كله مرة واحدة أو اختار من المتكرر.";
      } else if (!lastSession || lastSession.date !== today) {
        titleEl.textContent = "الأكل متسجل، والتمرين لما يناسبك";
        subEl.textContent = "ابدأ يومك من أيام التمرين بضغطة واحدة.";
      } else {
        titleEl.textContent = "يومك متسجل";
        subEl.textContent = "تقدر تزود وجبة أو تراجع تقرير الأسبوع من المزيد.";
      }
    }
    if (lastWorkoutEl) {
      if (!lastSession) lastWorkoutEl.textContent = "—";
      else if (lastSession.date === today) lastWorkoutEl.textContent = "النهارده";
      else {
        const days = Math.round((new Date(today) - new Date(lastSession.date)) / 86400000);
        lastWorkoutEl.textContent = days === 1 ? "امبارح" : "من " + days + " أيام";
      }
    }
    if (weekEl) {
      const names = ["س", "ح", "ن", "ث", "ر", "خ", "ج"];
      const day = now.getDay(); // 0 الأحد
      const sinceSaturday = (day + 1) % 7;
      weekEl.innerHTML = "";
      for (let i = 0; i < 7; i++) {
        const d = new Date(now.getFullYear(), now.getMonth(),
          now.getDate() - sinceSaturday + i);
        const key = d.getFullYear() + "-" +
          String(d.getMonth() + 1).padStart(2, "0") + "-" +
          String(d.getDate()).padStart(2, "0");
        const cell = document.createElement("span");
        cell.className = "home-week-day" +
          (weekDays[key] ? " done" : "") + (key === today ? " today" : "");
        cell.textContent = names[i];
        weekEl.appendChild(cell);
      }
      const weekNoteEl = document.getElementById("home-week-note");
      if (weekNoteEl) {
        let doneCount = 0;
        for (let i = 0; i < 7; i++) {
          const d = new Date(now.getFullYear(), now.getMonth(),
            now.getDate() - sinceSaturday + i);
          const key = d.getFullYear() + "-" +
            String(d.getMonth() + 1).padStart(2, "0") + "-" +
            String(d.getDate()).padStart(2, "0");
          if (weekDays[key]) doneCount++;
        }
        weekNoteEl.textContent = doneCount === 0 ? "لسه مفيش تمرين الأسبوع ده"
          : doneCount === 1 ? "تمرين واحد متسجل الأسبوع ده"
          : doneCount + " أيام تمرين متسجلة الأسبوع ده";
      }
    }
  } catch (e) { /* الشاشة تفضل شغالة حتى لو البيانات لسه بتتحمل */ }
}
window.refreshHome = refreshHome;

// للفحص والاختبار بس
window.__fitNav = function () {
  return {
    tab: navCurrentTab,
    layers: navOpenLayers.slice(),
    index: navIndex,
    stack: navStack.map(function (s) { return { tab: s.tab, layers: s.layers.slice() }; })
  };
};

// افتح آخر تاب كنت فيه، وإلا النهارده. «النهارده» هي الجذر: الرجوع منها
// ومفيش حاجة مفتوحة هو بس اللي يخرج من التطبيق.
let startTab = "home";
try {
  const saved = localStorage.getItem("lastTab");
  if (saved && document.getElementById("tab-" + saved)) startTab = saved;
} catch (e) {}
navCurrentTab = "home";
navReplaceState({ tab: "home", layers: [] });
applyTab(startTab);
if (startTab !== "home") navPushState({ tab: startTab, layers: [] });
