// nav.js — التنقل: 4 تبويبات + زر إضافة مركزي، والتقرير/الإعدادات جوه المزيد

const tabButtons = document.querySelectorAll("#bottom-nav button[data-tab]");
const tabPages = document.querySelectorAll(".tab-page");

function showTab(name) {
  tabPages.forEach(function (p) {
    p.classList.toggle("active", p.id === "tab-" + name);
  });
  const navName = (name === "report" || name === "settings") ? "more" : name;
  tabButtons.forEach(function (b) {
    b.classList.toggle("active", b.dataset.tab === navName);
  });
  try { localStorage.setItem("lastTab", name); } catch (e) {}
  window.scrollTo(0, 0);
  if (name === "home") refreshHome();
}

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
        if (target) target.scrollIntoView({ behavior: "smooth" });
      }
    }, 60);
  });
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
  const sec = document.getElementById("add-weight");
  if (sec) sec.scrollIntoView({ behavior: "smooth" });
  const input = document.getElementById("weight-value");
  if (input) setTimeout(function () { input.focus(); }, 250);
});

// شاشة النهارده: وصف بس، من غير أرقام مخترعة أو ذنب
async function refreshHome() {
  const dateEl = document.getElementById("home-date");
  const titleEl = document.getElementById("home-next-title");
  const subEl = document.getElementById("home-next-sub");
  const lastWorkoutEl = document.getElementById("home-last-workout");
  const weekEl = document.getElementById("home-week");
  const now = new Date();
  if (dateEl) {
    dateEl.textContent = now.toLocaleDateString("ar-EG",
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
    }
  } catch (e) { /* الشاشة تفضل شغالة حتى لو البيانات لسه بتتحمل */ }
}
window.refreshHome = refreshHome;

// افتح آخر تاب كنت فيه، وإلا النهارده
let startTab = "home";
try {
  const saved = localStorage.getItem("lastTab");
  if (saved && document.getElementById("tab-" + saved)) startTab = saved;
} catch (e) {}
showTab(startTab);
