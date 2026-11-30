// nav.js — التنقل بين التابات

const tabButtons = document.querySelectorAll("#bottom-nav button");
const tabPages = document.querySelectorAll(".tab-page");

function showTab(name) {
  tabPages.forEach(function (p) {
    p.classList.toggle("active", p.id === "tab-" + name);
  });
  tabButtons.forEach(function (b) {
    b.classList.toggle("active", b.dataset.tab === name);
  });
  try {
    localStorage.setItem("lastTab", name);
  } catch (e) {}
  window.scrollTo(0, 0);
}

tabButtons.forEach(function (b) {
  b.addEventListener("click", function () {
    showTab(b.dataset.tab);
  });
});

// افتح آخر تاب كنت فيه، وإلا الرئيسية
let startTab = "home";
try {
  const saved = localStorage.getItem("lastTab");
  if (saved && document.getElementById("tab-" + saved)) startTab = saved;
} catch (e) {}
showTab(startTab);