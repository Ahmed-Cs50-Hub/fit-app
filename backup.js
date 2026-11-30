// backup.js — حفظ واسترجاع نسخة احتياطية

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
  const data = { app: "MyFitnessSystem", weights: weights };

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

    const ok = confirm("الاسترجاع هيمسح الأوزان الحالية ويحط اللي في النسخة. تكمل؟");
    if (!ok) {
      importFile.value = "";
      return;
    }

    await db.weights.clear();
    await db.weights.bulkAdd(data.weights);
    await showWeights();
    alert("تم الاسترجاع");
  } catch (e) {
    alert("حصل خطأ في قراءة الملف");
  }
  importFile.value = "";
});

showLastBackup();