// workouts.js — شاشات ومنطق التمارين (Slice 3)
// المرحلة B: مكتبة التمارين + الجيمات والأجهزة وتحويل البلطات في الإعدادات.

// ==========================================
// 0. ثوابت ودوال مساعدة
// ==========================================
const WORKOUT_EQUIPMENT_TYPES = ["دامبل", "بار", "كيبل", "جهاز", "جهاز بالطارات", "سميث"];
const WORKOUT_CONFIRM_STATUSES = ["مؤكد", "يحتاج مراجعة", "غير معروف"];
const WORKOUT_WEIGHT_UNITS = [
  ["kg", "كجم"],
  ["plates", "بلطات"],
  ["unknown", "غير محدد"]
];

function workoutUnitLabel(unit) {
  const found = WORKOUT_WEIGHT_UNITS.find(function (pair) { return pair[0] === unit; });
  return found ? found[1] : "غير محدد";
}

// قاعدة واحدة للاسم المكرر: مقارنة بعد normalizeArabic.
// nameFields: أسماء الحقول اللي بنقارن بيها (للتمرين: الأصلي والموحّد).
function findDuplicateWorkoutName(name, ignoreId, rows, nameFields) {
  const normalized = normalizeArabic(name);
  if (!normalized) return null;
  return (rows || []).find(function (row) {
    if (row.id === ignoreId) return false;
    return (nameFields || ["name"]).some(function (field) {
      return normalizeArabic(row[field]) === normalized;
    });
  }) || null;
}

// الاسم اللي يظهر: الموحّد لو موجود، وإلا الأصلي. الأصلي بيظهر دايمًا في السطر اللي تحته.
function exerciseDisplayName(exercise) {
  if (!exercise) return "";
  return (exercise.unifiedName || "").trim() || exercise.originalName || "";
}

function exerciseMatchesSearch(exercise, query) {
  const q = normalizeArabic(query);
  if (!q) return true;
  const haystacks = [exercise.originalName, exercise.unifiedName, exercise.muscleGroup];
  return haystacks.some(function (text) {
    return normalizeArabic(text).includes(q);
  });
}

// تجميع التمارين حسب العضلة، مع الحفاظ على ترتيب أول ظهور لكل عضلة.
function groupExercisesByMuscle(exercises) {
  const groups = [];
  const byName = {};
  (exercises || []).forEach(function (exercise) {
    const groupName = (exercise.muscleGroup || "").trim() || "من غير مجموعة";
    if (!byName[groupName]) {
      byName[groupName] = { name: groupName, exercises: [] };
      groups.push(byName[groupName]);
    }
    byName[groupName].exercises.push(exercise);
  });
  return groups;
}

function workoutReviewBadge(status) {
  if (status !== "يحتاج مراجعة" && status !== "غير معروف") return null;
  const badge = document.createElement("span");
  badge.className = "badge wo-badge-review";
  badge.textContent = status;
  return badge;
}

function workoutEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined && text !== null) el.textContent = text;
  return el;
}

function fillSelectOptions(select, values, selectedValue) {
  select.innerHTML = "";
  values.forEach(function (value) {
    const pair = Array.isArray(value) ? value : [value, value];
    const option = document.createElement("option");
    option.value = pair[0];
    option.textContent = pair[1];
    select.appendChild(option);
  });
  if (selectedValue !== undefined && selectedValue !== null) {
    select.value = selectedValue;
  }
}

async function refreshWorkoutCountsLine() {
  if (typeof showWorkoutCounts === "function") await showWorkoutCounts();
}

// ==========================================
// 1. مكتبة التمارين (داخل تاب التمارين)
// ==========================================
const woExerciseSearch = document.getElementById("wo-exercise-search");
const woExerciseList = document.getElementById("wo-exercise-list");
const woAddExerciseBtn = document.getElementById("wo-add-exercise-btn");
const woExerciseFormSection = document.getElementById("wo-exercise-form-section");
const woExerciseFormTitle = document.getElementById("wo-exercise-form-title");
const woExerciseOriginalName = document.getElementById("wo-exercise-original-name");
const woExerciseUnifiedName = document.getElementById("wo-exercise-unified-name");
const woExerciseMuscleGroup = document.getElementById("wo-exercise-muscle-group");
const woExerciseMuscleList = document.getElementById("wo-muscle-group-list");
const woExerciseEquipment = document.getElementById("wo-exercise-equipment");
const woExerciseConfirmStatus = document.getElementById("wo-exercise-confirm-status");
const woExerciseNotes = document.getElementById("wo-exercise-notes");
const woExercisePersonalWarning = document.getElementById("wo-exercise-personal-warning");
const woExerciseSaveBtn = document.getElementById("wo-exercise-save-btn");
const woExerciseCancelBtn = document.getElementById("wo-exercise-cancel-btn");
const woExerciseDeleteBtn = document.getElementById("wo-exercise-delete-btn");

let woEditingExerciseId = null;

async function renderExerciseLibrary() {
  if (!woExerciseList) return;
  const exercises = await db.exercises.toArray();
  const query = woExerciseSearch ? woExerciseSearch.value : "";
  const visible = exercises.filter(function (exercise) {
    return exerciseMatchesSearch(exercise, query);
  });

  // اقتراحات العضلات الموجودة في خانة الإدخال
  if (woExerciseMuscleList) {
    woExerciseMuscleList.innerHTML = "";
    const seen = {};
    exercises.forEach(function (exercise) {
      const group = (exercise.muscleGroup || "").trim();
      if (group && !seen[group]) {
        seen[group] = true;
        const option = document.createElement("option");
        option.value = group;
        woExerciseMuscleList.appendChild(option);
      }
    });
  }

  woExerciseList.innerHTML = "";
  if (visible.length === 0) {
    woExerciseList.appendChild(workoutEl("p", "empty-msg",
      query ? "مفيش تمرين بالاسم ده" : "لسه مفيش تمارين"));
    return;
  }

  groupExercisesByMuscle(visible).forEach(function (group) {
    woExerciseList.appendChild(workoutEl("h3", "wo-group-title", group.name));
    const list = workoutEl("ul", "wo-list");
    group.exercises.forEach(function (exercise) {
      const item = workoutEl("li", "wo-row");
      const info = workoutEl("div", "dish-info");
      const titleLine = workoutEl("strong", null, exerciseDisplayName(exercise));
      const badge = workoutReviewBadge(exercise.confirmStatus);
      if (badge) titleLine.appendChild(badge);
      info.appendChild(titleLine);
      const subParts = ["الاسم الأصلي: " + (exercise.originalName || "—")];
      if (exercise.equipmentType) subParts.push(exercise.equipmentType);
      info.appendChild(workoutEl("div", "dish-sub", subParts.join(" · ")));
      if (exercise.notes) {
        info.appendChild(workoutEl("div", "dish-sub", exercise.notes));
      }
      item.appendChild(info);

      const actions = workoutEl("div", "dish-actions");
      const historyBtn = workoutEl("button", "edit-btn", "تاريخ التمرين");
      historyBtn.type = "button";
      historyBtn.addEventListener("click", function () {
        openExerciseHistory(exercise);
      });
      actions.appendChild(historyBtn);
      const editBtn = workoutEl("button", "edit-btn", "تعديل");
      editBtn.type = "button";
      editBtn.addEventListener("click", function () {
        openExerciseForm(exercise);
      });
      actions.appendChild(editBtn);
      item.appendChild(actions);
      list.appendChild(item);
    });
    woExerciseList.appendChild(list);
  });
}

function openExerciseForm(exercise) {
  woEditingExerciseId = exercise ? exercise.id : null;
  woExerciseFormTitle.textContent = exercise ? "تعديل تمرين" : "تمرين جديد";
  woExerciseOriginalName.value = exercise ? (exercise.originalName || "") : "";
  woExerciseUnifiedName.value = exercise ? (exercise.unifiedName || "") : "";
  woExerciseMuscleGroup.value = exercise ? (exercise.muscleGroup || "") : "";
  fillSelectOptions(woExerciseEquipment, WORKOUT_EQUIPMENT_TYPES,
    exercise ? exercise.equipmentType : WORKOUT_EQUIPMENT_TYPES[0]);
  fillSelectOptions(woExerciseConfirmStatus, WORKOUT_CONFIRM_STATUSES,
    exercise ? exercise.confirmStatus : "مؤكد");
  woExerciseNotes.value = exercise ? (exercise.notes || "") : "";
  if (woExercisePersonalWarning) {
    woExercisePersonalWarning.value = exercise ? (exercise.personalWarning || "") : "";
  }
  woExerciseDeleteBtn.style.display = exercise ? "block" : "none";
  woExerciseFormSection.style.display = "block";
  woExerciseFormSection.scrollIntoView({ behavior: "smooth" });
  woExerciseOriginalName.focus();
}

function closeExerciseForm() {
  woEditingExerciseId = null;
  woExerciseFormSection.style.display = "none";
}

async function saveExerciseForm() {
  const originalName = woExerciseOriginalName.value.trim();
  const unifiedName = woExerciseUnifiedName.value.trim();
  if (!originalName) {
    showFastToast("اكتب الاسم الأصلي للتمرين الأول", false, null);
    woExerciseOriginalName.focus();
    return;
  }

  const exercises = await db.exercises.toArray();
  const duplicate = findDuplicateWorkoutName(originalName, woEditingExerciseId, exercises,
    ["originalName", "unifiedName"]) ||
    (unifiedName ? findDuplicateWorkoutName(unifiedName, woEditingExerciseId, exercises,
      ["originalName", "unifiedName"]) : null);
  if (duplicate) {
    showFastToast("في تمرين بنفس الاسم: " + exerciseDisplayName(duplicate), false, null);
    return;
  }

  const data = {
    originalName: originalName,
    unifiedName: unifiedName,
    muscleGroup: woExerciseMuscleGroup.value.trim(),
    equipmentType: woExerciseEquipment.value,
    confirmStatus: woExerciseConfirmStatus.value,
    notes: woExerciseNotes.value.trim(),
    personalWarning: woExercisePersonalWarning ? woExercisePersonalWarning.value.trim() : ""
  };

  await db.transaction("rw", db.exercises, async function () {
    if (woEditingExerciseId) {
      // legacyKey ما بيتغيّرش؛ بنعدّل الحقول دي بس.
      await db.exercises.update(woEditingExerciseId, data);
    } else {
      data.legacyKey = "";
      await db.exercises.add(data);
    }
  });

  closeExerciseForm();
  initRestTimerUI();
  await renderExerciseLibrary();
  await refreshWorkoutCountsLine();
  showFastToast("اتحفظ التمرين", false, null);
}

async function deleteExerciseFromLibrary() {
  if (!woEditingExerciseId) return;
  const exercise = await db.exercises.get(woEditingExerciseId);
  if (!exercise) return;

  const usedSets = await db.sets.where("exerciseId").equals(exercise.id).count();
  if (usedSets > 0) {
    showFastToast("التمرين ده مستخدم في " + usedSets +
      " مجموعة مسجلة، فمش هيتمسح عشان سجلك ما يضيعش", false, null);
    return;
  }
  if (!confirm("تمسح تمرين «" + exerciseDisplayName(exercise) + "» من المكتبة؟")) return;

  await db.transaction("rw", db.exercises, async function () {
    await db.exercises.delete(exercise.id);
  });
  closeExerciseForm();
  await renderExerciseLibrary();
  await refreshWorkoutCountsLine();
  showFastToast("اتمسح التمرين", false, null);
}

if (woExerciseSearch) {
  woExerciseSearch.addEventListener("input", renderExerciseLibrary);
}
if (woAddExerciseBtn) {
  woAddExerciseBtn.addEventListener("click", function () { openExerciseForm(null); });
}
if (woExerciseSaveBtn) woExerciseSaveBtn.addEventListener("click", saveExerciseForm);
if (woExerciseCancelBtn) woExerciseCancelBtn.addEventListener("click", closeExerciseForm);
if (woExerciseDeleteBtn) woExerciseDeleteBtn.addEventListener("click", deleteExerciseFromLibrary);

// ==========================================
// 2. الجيمات (في الإعدادات)
// ==========================================
const woGymList = document.getElementById("wo-gym-list");
const woGymFormTitle = document.getElementById("wo-gym-form-title");
const woGymName = document.getElementById("wo-gym-name");
const woGymNotes = document.getElementById("wo-gym-notes");
const woGymSaveBtn = document.getElementById("wo-gym-save-btn");
const woGymCancelBtn = document.getElementById("wo-gym-cancel-btn");
const woGymDeleteBtn = document.getElementById("wo-gym-delete-btn");

let woEditingGymId = null;

async function renderGyms() {
  if (!woGymList) return;
  const gyms = await db.gyms.toArray();
  const machines = await db.machines.toArray();

  woGymList.innerHTML = "";
  if (gyms.length === 0) {
    woGymList.appendChild(workoutEl("p", "empty-msg", "لسه مفيش جيمات، ضيف أول جيم تحت"));
  }
  gyms.forEach(function (gym) {
    const machineCount = machines.filter(function (m) { return m.gymId === gym.id; }).length;
    const item = workoutEl("li", "wo-row");
    const info = workoutEl("div", "dish-info");
    info.appendChild(workoutEl("strong", null, gym.name));
    info.appendChild(workoutEl("div", "dish-sub",
      machineCount + " جهاز" + (gym.notes ? " · " + gym.notes : "")));
    item.appendChild(info);
    const actions = workoutEl("div", "dish-actions");
    const editBtn = workoutEl("button", "edit-btn", "تعديل");
    editBtn.type = "button";
    editBtn.addEventListener("click", function () { openGymForm(gym); });
    actions.appendChild(editBtn);
    item.appendChild(actions);
    woGymList.appendChild(item);
  });

  await renderMachineGymOptions(gyms);
}

function openGymForm(gym) {
  woEditingGymId = gym ? gym.id : null;
  woGymFormTitle.textContent = gym ? "تعديل جيم" : "جيم جديد";
  woGymName.value = gym ? (gym.name || "") : "";
  woGymNotes.value = gym ? (gym.notes || "") : "";
  woGymDeleteBtn.style.display = gym ? "block" : "none";
  woGymName.focus();
}

async function saveGymForm() {
  const name = woGymName.value.trim();
  if (!name) {
    showFastToast("اكتب اسم الجيم الأول", false, null);
    woGymName.focus();
    return;
  }
  const gyms = await db.gyms.toArray();
  const duplicate = findDuplicateWorkoutName(name, woEditingGymId, gyms, ["name"]);
  if (duplicate) {
    showFastToast("في جيم بنفس الاسم: " + duplicate.name, false, null);
    return;
  }

  await db.transaction("rw", db.gyms, async function () {
    if (woEditingGymId) {
      await db.gyms.update(woEditingGymId, { name: name, notes: woGymNotes.value.trim() });
    } else {
      await db.gyms.add({ name: name, notes: woGymNotes.value.trim() });
    }
  });

  openGymForm(null);
  await renderGyms();
  await renderMachines();
  showFastToast("اتحفظ الجيم", false, null);
}

async function deleteGym() {
  if (!woEditingGymId) return;
  const gym = await db.gyms.get(woEditingGymId);
  if (!gym) return;

  const machineCount = await db.machines.where("gymId").equals(gym.id).count();
  const sessionCount = await db.sessions
    .filter(function (s) { return s.gymId === gym.id; }).count();
  if (machineCount > 0 || sessionCount > 0) {
    showFastToast("الجيم ده عليه " + machineCount + " جهاز و" + sessionCount +
      " جلسة، فمش هيتمسح عشان سجلك ما يضيعش", false, null);
    return;
  }
  if (!confirm("تمسح جيم «" + gym.name + "»؟")) return;

  await db.transaction("rw", db.gyms, async function () {
    await db.gyms.delete(gym.id);
  });
  openGymForm(null);
  await renderGyms();
  await renderMachines();
  showFastToast("اتمسح الجيم", false, null);
}

if (woGymSaveBtn) woGymSaveBtn.addEventListener("click", saveGymForm);
if (woGymCancelBtn) woGymCancelBtn.addEventListener("click", function () { openGymForm(null); });
if (woGymDeleteBtn) woGymDeleteBtn.addEventListener("click", deleteGym);

// ==========================================
// 3. الأجهزة (في الإعدادات)
// ==========================================
const woMachineList = document.getElementById("wo-machine-list");
const woMachineFormTitle = document.getElementById("wo-machine-form-title");
const woMachineGym = document.getElementById("wo-machine-gym");
const woMachineName = document.getElementById("wo-machine-name");
const woMachineEquipment = document.getElementById("wo-machine-equipment");
const woMachineUnit = document.getElementById("wo-machine-unit");
const woMachineNotes = document.getElementById("wo-machine-notes");
const woMachineSaveBtn = document.getElementById("wo-machine-save-btn");
const woMachineCancelBtn = document.getElementById("wo-machine-cancel-btn");
const woMachineDeleteBtn = document.getElementById("wo-machine-delete-btn");

let woEditingMachineId = null;

async function renderMachineGymOptions(gyms) {
  if (!woMachineGym) return;
  const list = gyms || await db.gyms.toArray();
  const current = woMachineGym.value;
  fillSelectOptions(woMachineGym, list.map(function (gym) {
    return [String(gym.id), gym.name];
  }), current);
}

async function renderMachines() {
  if (!woMachineList) return;
  const gyms = await db.gyms.toArray();
  const machines = await db.machines.toArray();
  const gymsById = {};
  gyms.forEach(function (gym) { gymsById[gym.id] = gym; });

  woMachineList.innerHTML = "";
  if (machines.length === 0) {
    woMachineList.appendChild(workoutEl("p", "empty-msg", "لسه مفيش أجهزة"));
  }
  gyms.forEach(function (gym) {
    const gymMachines = machines.filter(function (m) { return m.gymId === gym.id; });
    if (gymMachines.length === 0) return;
    woMachineList.appendChild(workoutEl("h3", "wo-group-title", gym.name));
    const list = workoutEl("ul", "wo-list");
    gymMachines.forEach(function (machine) {
      const item = workoutEl("li", "wo-row");
      const info = workoutEl("div", "dish-info");
      info.appendChild(workoutEl("strong", null, machine.name));
      const subParts = [];
      if (machine.equipmentType) subParts.push(machine.equipmentType);
      subParts.push("الوحدة: " + workoutUnitLabel(machine.weightUnit));
      if (machine.notes) subParts.push(machine.notes);
      info.appendChild(workoutEl("div", "dish-sub", subParts.join(" · ")));
      item.appendChild(info);
      const actions = workoutEl("div", "dish-actions");
      const editBtn = workoutEl("button", "edit-btn", "تعديل");
      editBtn.type = "button";
      editBtn.addEventListener("click", function () { openMachineForm(machine); });
      actions.appendChild(editBtn);
      item.appendChild(actions);
      list.appendChild(item);
    });
    woMachineList.appendChild(list);
  });

  await renderPlateMachineOptions(machines, gymsById);
}

async function openMachineForm(machine) {
  woEditingMachineId = machine ? machine.id : null;
  woMachineFormTitle.textContent = machine ? "تعديل جهاز" : "جهاز جديد";
  await renderMachineGymOptions();
  if (machine) woMachineGym.value = String(machine.gymId);
  woMachineName.value = machine ? (machine.name || "") : "";
  fillSelectOptions(woMachineEquipment, WORKOUT_EQUIPMENT_TYPES,
    machine ? machine.equipmentType : WORKOUT_EQUIPMENT_TYPES[3]);
  fillSelectOptions(woMachineUnit, WORKOUT_WEIGHT_UNITS,
    machine ? machine.weightUnit : "unknown");
  woMachineNotes.value = machine ? (machine.notes || "") : "";
  woMachineDeleteBtn.style.display = machine ? "block" : "none";
  woMachineName.focus();
}

async function saveMachineForm() {
  const name = woMachineName.value.trim();
  const gymId = woMachineGym.value ? Number(woMachineGym.value) : null;
  if (!gymId) {
    showFastToast("ضيف جيم الأول عشان تربط الجهاز بيه", false, null);
    return;
  }
  if (!name) {
    showFastToast("اكتب اسم الجهاز الأول", false, null);
    woMachineName.focus();
    return;
  }

  const machines = await db.machines.toArray();
  const sameGym = machines.filter(function (m) { return m.gymId === gymId; });
  const duplicate = findDuplicateWorkoutName(name, woEditingMachineId, sameGym, ["name"]);
  if (duplicate) {
    showFastToast("في جهاز بنفس الاسم في الجيم ده: " + duplicate.name, false, null);
    return;
  }

  const data = {
    gymId: gymId,
    name: name,
    equipmentType: woMachineEquipment.value,
    weightUnit: woMachineUnit.value,
    notes: woMachineNotes.value.trim()
  };
  await db.transaction("rw", db.machines, async function () {
    if (woEditingMachineId) {
      await db.machines.update(woEditingMachineId, data);
    } else {
      await db.machines.add(data);
    }
  });

  await openMachineForm(null);
  await renderGyms();
  await renderMachines();
  showFastToast("اتحفظ الجهاز", false, null);
}

async function deleteMachine() {
  if (!woEditingMachineId) return;
  const machine = await db.machines.get(woEditingMachineId);
  if (!machine) return;

  const usedSets = await db.sets.where("machineId").equals(machine.id).count();
  if (usedSets > 0) {
    showFastToast("الجهاز ده مستخدم في " + usedSets +
      " مجموعة مسجلة، فمش هيتمسح عشان سجلك ما يضيعش", false, null);
    return;
  }
  if (!confirm("تمسح جهاز «" + machine.name + "»؟")) return;

  await db.transaction("rw", [db.machines, db.plateConversion], async function () {
    await db.plateConversion.where("machineId").equals(machine.id).delete();
    await db.machines.delete(machine.id);
  });
  await openMachineForm(null);
  await renderGyms();
  await renderMachines();
  showFastToast("اتمسح الجهاز", false, null);
}

if (woMachineSaveBtn) woMachineSaveBtn.addEventListener("click", saveMachineForm);
if (woMachineCancelBtn) {
  woMachineCancelBtn.addEventListener("click", function () { openMachineForm(null); });
}
if (woMachineDeleteBtn) woMachineDeleteBtn.addEventListener("click", deleteMachine);

// ==========================================
// 4. تحويل البلطات لكل جهاز (في الإعدادات، اختياري)
// ==========================================
const woPlateMachine = document.getElementById("wo-plate-machine");
const woPlateList = document.getElementById("wo-plate-list");
const woPlateNumber = document.getElementById("wo-plate-number");
const woPlateKg = document.getElementById("wo-plate-kg");
const woPlateAddBtn = document.getElementById("wo-plate-add-btn");

async function renderPlateMachineOptions(machines, gymsById) {
  if (!woPlateMachine) return;
  const list = machines || await db.machines.toArray();
  const gyms = gymsById || {};
  if (!gymsById) {
    (await db.gyms.toArray()).forEach(function (gym) { gyms[gym.id] = gym; });
  }
  const current = woPlateMachine.value;
  fillSelectOptions(woPlateMachine, list.map(function (machine) {
    const gym = gyms[machine.gymId];
    return [String(machine.id), machine.name + (gym ? " (" + gym.name + ")" : "")];
  }), current);
  await renderPlateRows();
}

async function renderPlateRows() {
  if (!woPlateList) return;
  const machineId = woPlateMachine && woPlateMachine.value
    ? Number(woPlateMachine.value) : null;
  woPlateList.innerHTML = "";
  if (!machineId) {
    woPlateList.appendChild(workoutEl("p", "empty-msg",
      "ضيف جهاز الأول، وبعدين اكتب تحويل بلطاته هنا لو عرفته"));
    return;
  }

  const rows = await db.plateConversion.where("machineId").equals(machineId).toArray();
  rows.sort(function (a, b) { return a.plateNumber - b.plateNumber; });
  if (rows.length === 0) {
    woPlateList.appendChild(workoutEl("p", "empty-msg",
      "مفيش تحويل مكتوب للجهاز ده لسه، وده عادي"));
    return;
  }

  const list = workoutEl("ul", "wo-list");
  rows.forEach(function (row) {
    const item = workoutEl("li", "wo-row");
    item.appendChild(workoutEl("span", null,
      "بلطة " + row.plateNumber + " = " + row.kg + " كجم"));
    const actions = workoutEl("div", "dish-actions");
    const deleteBtn = workoutEl("button", "delete-btn", "مسح");
    deleteBtn.type = "button";
    deleteBtn.addEventListener("click", async function () {
      await db.transaction("rw", db.plateConversion, async function () {
        await db.plateConversion.delete(row.id);
      });
      await renderPlateRows();
      showFastToast("اتمسح سطر التحويل", false, null);
    });
    actions.appendChild(deleteBtn);
    item.appendChild(actions);
    list.appendChild(item);
  });
  woPlateList.appendChild(list);
}

async function addPlateRow() {
  const machineId = woPlateMachine && woPlateMachine.value
    ? Number(woPlateMachine.value) : null;
  if (!machineId) {
    showFastToast("اختار جهاز الأول", false, null);
    return;
  }
  const plateNumber = woPlateNumber.value === "" ? null : Number(woPlateNumber.value);
  const kg = woPlateKg.value === "" ? null : Number(woPlateKg.value);
  if (plateNumber === null || Number.isNaN(plateNumber) ||
      kg === null || Number.isNaN(kg)) {
    showFastToast("اكتب رقم البلطة وقيمتها بالكجم", false, null);
    return;
  }

  try {
    await db.transaction("rw", db.plateConversion, async function () {
      await db.plateConversion.add({
        machineId: machineId,
        plateNumber: plateNumber,
        kg: kg
      });
    });
  } catch (e) {
    showFastToast("رقم البلطة ده مكتوب للجهاز ده قبل كده", false, null);
    return;
  }

  woPlateNumber.value = "";
  woPlateKg.value = "";
  await renderPlateRows();
  showFastToast("اتحفظ سطر التحويل", false, null);
}

if (woPlateMachine) woPlateMachine.addEventListener("change", renderPlateRows);
if (woPlateAddBtn) woPlateAddBtn.addEventListener("click", addPlateRow);

// ==========================================
// 5. بداية الشاشات (بعد ما بذرة السجل القديم تخلص)
// ==========================================
async function initWorkoutScreens() {
  if (typeof workoutSeedPromise !== "undefined") {
    try { await workoutSeedPromise; } catch (e) {}
  }
  fillSelectOptions(woExerciseEquipment, WORKOUT_EQUIPMENT_TYPES, WORKOUT_EQUIPMENT_TYPES[0]);
  fillSelectOptions(woExerciseConfirmStatus, WORKOUT_CONFIRM_STATUSES, "مؤكد");
  await renderExerciseLibrary();
  await renderGyms();
  await renderMachines();
  await openMachineForm(null);
  if (typeof renderSessions === "function") await renderSessions();
}

initWorkoutScreens();

// ==========================================
// 6. الجلسات وتسجيل المجموعات (المرحلة C)
// ==========================================
const WORKOUT_WEIGHT_BASES = [
  ["unspecified", "غير محدد"],
  ["perDumbbell", "لكل دامبل"],
  ["perSide", "لكل جنب (طارات بدون البار)"],
  ["bothSides", "الطارات على الجنبين"],
  ["noMachineArm", "بدون ذراع الجهاز"]
];
const WORKOUT_PLAY_MODES = [
  ["unspecified", "غير محدد"],
  ["paired", "زوجي"],
  ["single", "فردي"]
];

function workoutBasisLabel(basis) {
  const found = WORKOUT_WEIGHT_BASES.find(function (pair) { return pair[0] === basis; });
  return found ? found[1] : "غير محدد";
}

function workoutModeLabel(mode) {
  const found = WORKOUT_PLAY_MODES.find(function (pair) { return pair[0] === mode; });
  return found ? found[1] : "غير محدد";
}

function workoutNumberOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isNaN(number) ? null : number;
}

function workoutShowNumber(value) {
  return value === null || value === undefined ? "—" : String(value);
}

// سطر مجموعة واحد. الناقص يظهر «—» ومش صفر، والأرقام زي ما اتسجلت (snapshot).
function formatSetLine(set) {
  const parts = [];
  let weightPart = workoutShowNumber(set.weight);
  if (set.weight !== null && set.weight !== undefined &&
      set.weightUnit && set.weightUnit !== "unknown") {
    weightPart += " " + workoutUnitLabel(set.weightUnit);
  }
  if (set.weightBasis && set.weightBasis !== "unspecified") {
    weightPart += " (" + workoutBasisLabel(set.weightBasis) + ")";
  }
  parts.push(weightPart);

  if (set.repsRight !== null && set.repsRight !== undefined ||
      set.repsLeft !== null && set.repsLeft !== undefined) {
    parts.push("يمين " + workoutShowNumber(set.repsRight) +
      " / شمال " + workoutShowNumber(set.repsLeft));
  } else {
    parts.push(workoutShowNumber(set.repsBoth) + " عدّة");
  }

  if (set.setType && set.setType !== "working") {
    parts.push(workoutSetTypeLabel(set.setType));
  }
  if (set.playMode && set.playMode !== "unspecified") {
    parts.push(workoutModeLabel(set.playMode));
  }
  if (set.effort !== null && set.effort !== undefined) {
    parts.push("جهد " + set.effort + "/5");
  }
  return parts.join(" · ");
}

// الأحدث أولًا، والجلسة اللي من غير تاريخ («سجل سابق») في الآخر دايمًا.
function sortWorkoutSessions(sessions) {
  return (sessions || []).slice().sort(function (a, b) {
    if (!a.date && !b.date) return b.id - a.id;
    if (!a.date) return 1;
    if (!b.date) return -1;
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return b.id - a.id;
  });
}

function workoutSessionTitle(session) {
  if (session.name && session.name.trim()) return session.name.trim();
  if (!session.date) return "سجل سابق";
  return "جلسة " + session.date;
}

// آخر مجموعة اتسجلت لتمرين (الأحدث بتاريخ الجلسة، وبعدين برقم المجموعة).
function lastSetForExercise(sets, sessionsById) {
  let best = null;
  let bestKey = "";
  (sets || []).forEach(function (set) {
    const session = sessionsById ? sessionsById[set.sessionId] : null;
    const key = ((session && session.date) || "0000-00-00") + "|" +
      String(set.sessionId).padStart(10, "0") + "|" +
      String(set.id || 0).padStart(10, "0");
    if (!best || key > bestKey) {
      best = set;
      bestKey = key;
    }
  });
  return best;
}

// ذاكرة لكل جيم (Slice 3B A2): أرقام البلطات ما تتعبّاش من جيم تاني.
function workoutSetGymId(set, sessionsById, machinesById) {
  const machine = set && set.machineId && machinesById ? machinesById[set.machineId] : null;
  if (machine && machine.gymId) return machine.gymId;
  const session = set && sessionsById ? sessionsById[set.sessionId] : null;
  return session && session.gymId ? session.gymId : null;
}
function workoutSetSortKey(set, sessionsById) {
  const session = sessionsById ? sessionsById[set.sessionId] : null;
  return ((session && session.date) || "0000-00-00") + "|" +
    String(set.sessionId).padStart(10, "0") + "|" + String(set.id || 0).padStart(10, "0");
}
function sortSetsRecentFirst(sets, sessionsById) {
  return (sets || []).slice().sort(function (a, b) {
    const ka = workoutSetSortKey(a, sessionsById), kb = workoutSetSortKey(b, sessionsById);
    return ka < kb ? 1 : (ka > kb ? -1 : 0);
  });
}
// يقرر التعبئة: نفس الجيم كامل، جيم تاني كجم بس، بلطات/سجل سابق مرجع فقط.
function chooseSetPrefill(sets, sessionsById, machinesById, currentSession) {
  const sorted = sortSetsRecentFirst(sets, sessionsById);
  const currentGymId = currentSession && currentSession.gymId ? currentSession.gymId : null;
  const isLegacy = function (set) {
    const session = sessionsById ? sessionsById[set.sessionId] : null;
    return !session || session.legacyKey === "legacy-log" || !session.date;
  };
  const same = currentGymId ? sorted.filter(function (set) {
    return !isLegacy(set) && workoutSetGymId(set, sessionsById, machinesById) === currentGymId;
  }) : [];
  if (same.length) return { mode: "same", source: same[0], shown: same.slice(0, 3), clearMachine: false };
  const other = sorted.filter(function (set) { return !isLegacy(set); });
  if (other.length) {
    const ref = other[0];
    const foreignMachine = !!(currentGymId && ref.machineId && machinesById &&
      machinesById[ref.machineId] && machinesById[ref.machineId].gymId !== currentGymId);
    return { mode: ref.weightUnit === "kg" ? "other-kg" : "other-plates",
      source: ref, shown: other.slice(0, 3), clearMachine: foreignMachine };
  }
  const legacy = sorted.filter(isLegacy);
  if (legacy.length) return { mode: "legacy", source: legacy[0], shown: legacy.slice(0, 3), clearMachine: true };
  return { mode: "none", source: null, shown: [], clearMachine: false };
}
function workoutGymNameForSet(set, sessionsById, machinesById, gymsById) {
  const session = sessionsById ? sessionsById[set.sessionId] : null;
  if (!session || session.legacyKey === "legacy-log" || !session.date) return "سجل سابق";
  const gymId = workoutSetGymId(set, sessionsById, machinesById);
  return gymId && gymsById && gymsById[gymId] ? gymsById[gymId].name : "من غير جيم";
}

// بدء من آخر جلسة + نوع المجموعة + ترتيب اللعب (Slice 3B A5).
const WORKOUT_SET_TYPES = [["warmup", "إحماء"], ["working", "أساسية"], ["failure", "للفشل"]];
function workoutSetTypeLabel(setType) {
  const found = WORKOUT_SET_TYPES.find(function (pair) { return pair[0] === setType; });
  return found ? found[1] : "أساسية";
}
function lastDatedSession(sessions) {
  const dated = (sessions || []).filter(function (session) {
    return session.date && session.legacyKey !== "legacy-log";
  });
  return dated.length ? sortWorkoutSessions(dated)[0] : null;
}
function plannedExerciseIdsFromSets(sets) {
  const ids = [];
  (sets || []).slice().sort(function (a, b) { return a.id - b.id; }).forEach(function (set) {
    if (ids.indexOf(set.exerciseId) === -1) ids.push(set.exerciseId);
  });
  return ids;
}
function nextPlayOrder(sets) {
  let max = 0;
  (sets || []).forEach(function (set) {
    if (set.playOrder && set.playOrder > max) max = set.playOrder;
  });
  return max + 1;
}

function nextWorkoutSetNumber(sets) {
  let max = 0;
  (sets || []).forEach(function (set) {
    if (set.setNumber && set.setNumber > max) max = set.setNumber;
  });
  return max + 1;
}

// إحصائيات استخدام التمارين للمنتقي: آخر مرة وعدد المرات.
function exerciseUsageStats(sets, sessionsById) {
  const stats = {};
  (sets || []).forEach(function (set) {
    if (!stats[set.exerciseId]) {
      stats[set.exerciseId] = { count: 0, lastKey: "" };
    }
    stats[set.exerciseId].count += 1;
    const session = sessionsById ? sessionsById[set.sessionId] : null;
    const key = ((session && session.date) || "0000-00-00") + "|" +
      String(set.sessionId).padStart(10, "0") + "|" +
      String(set.id || 0).padStart(10, "0");
    if (key > stats[set.exerciseId].lastKey) stats[set.exerciseId].lastKey = key;
  });
  return stats;
}

const woSessionsSection = document.getElementById("wo-sessions-section");
const woSessionList = document.getElementById("wo-session-list");
const woNewSessionBtn = document.getElementById("wo-new-session-btn");
const woSessionPage = document.getElementById("wo-session-page");
const woSessionBackBtn = document.getElementById("wo-session-back-btn");
const woSessionTitle = document.getElementById("wo-session-title");
const woSessionDate = document.getElementById("wo-session-date");
const woSessionGym = document.getElementById("wo-session-gym");
const woSessionName = document.getElementById("wo-session-name");
const woSessionNotes = document.getElementById("wo-session-notes");
const woSessionSets = document.getElementById("wo-session-sets");
const woAddExerciseToSessionBtn = document.getElementById("wo-add-exercise-to-session-btn");
const woDeleteSessionBtn = document.getElementById("wo-delete-session-btn");
const woEndSessionBtn = document.getElementById("wo-end-session-btn");
const woSessionMeta = document.getElementById("wo-session-meta");

let woCurrentSessionId = null;

// أداء (Slice 3D C2): قائمة الجلسات بحد 50 جلسة مؤرخة و«عرض أكتر»،
// والمجموعات بتتجيب بفهرس sessionId للجلسات المعروضة بس، مش كل المجموعات.
const WORKOUT_SESSIONS_PAGE_SIZE = 50;
let woSessionsShown = WORKOUT_SESSIONS_PAGE_SIZE;
function workoutSessionPage(datedSorted, undated, limit) {
  const dated = datedSorted || [];
  const shownDated = dated.slice(0, limit);
  return {
    shown: shownDated.concat(undated || []),
    hasMore: dated.length > shownDated.length,
    totalDated: dated.length
  };
}
function workoutGroupSetsBySession(sets) {
  const bySession = {};
  (sets || []).forEach(function (set) {
    if (!bySession[set.sessionId]) bySession[set.sessionId] = [];
    bySession[set.sessionId].push(set);
  });
  return bySession;
}
// جلسات مجموعات معينة بس، بمفاتيحها، بدل تحميل كل الجلسات.
async function workoutSessionsByIdForSets(sets) {
  const ids = [];
  (sets || []).forEach(function (set) {
    if (ids.indexOf(set.sessionId) === -1) ids.push(set.sessionId);
  });
  const rows = ids.length ? await db.sessions.bulkGet(ids) : [];
  const byId = {};
  rows.forEach(function (session) { if (session) byId[session.id] = session; });
  return byId;
}

// أوقات التسجيل (Slice 3B A3): اختيارية، والقديم الغائب يظهر «—» ولا يُحسب به.
function workoutLocalDateString(timestamp) {
  const d = new Date(timestamp);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") +
    "-" + String(d.getDate()).padStart(2, "0");
}
function workoutDurationText(startedAt, endedAt) {
  if (!startedAt || !endedAt || endedAt < startedAt) return null;
  const minutes = Math.round((endedAt - startedAt) / 60000);
  if (minutes < 60) return minutes + " دقيقة";
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return h + " ساعة" + (m ? " و" + m + " دقيقة" : "");
}
function workoutTimeText(timestamp) {
  if (!timestamp) return "—";
  const d = new Date(timestamp);
  return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
}

// مؤقت الراحة (Slice 3B A4): الحساب من الوقت الحقيقي مش عدّات، فالقفل ما يبوّظوش.
const REST_DEFAULT_TARGET_SECONDS = 90;
function restElapsedSeconds(startedAt, now) {
  if (!startedAt) return 0;
  return Math.max(0, Math.floor(((now || Date.now()) - startedAt) / 1000));
}
function formatRestClock(totalSeconds) {
  const m = Math.floor(totalSeconds / 60), sec = totalSeconds % 60;
  return String(m).padStart(2, "0") + ":" + String(sec).padStart(2, "0");
}
function restTargetFor(targets, exerciseId) {
  const value = targets ? Number(targets[exerciseId]) : NaN;
  return value > 0 ? value : REST_DEFAULT_TARGET_SECONDS;
}
function actualRestText(previousSet, set) {
  if (!previousSet || !set || !previousSet.loggedAt || !set.loggedAt ||
      set.loggedAt <= previousSet.loggedAt) return null;
  return "راحة تقريبي " + formatRestClock(restElapsedSeconds(previousSet.loggedAt, set.loggedAt));
}
function loadRestTargets() {
  try { return JSON.parse(localStorage.getItem("restTargetsV1") || "{}") || {}; }
  catch (e) { return {}; }
}
function saveRestTargets(targets) {
  try { localStorage.setItem("restTargetsV1", JSON.stringify(targets || {})); } catch (e) {}
}
function loadRestSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem("restSettingsV1") || "null");
    return { enabled: !saved || saved.enabled !== false, sound: !!(saved && saved.sound) };
  } catch (e) { return { enabled: true, sound: false }; }
}
function saveRestSettings(settings) {
  try { localStorage.setItem("restSettingsV1", JSON.stringify(settings)); } catch (e) {}
}
let woRestStartedAt = null, woRestExerciseId = null, woRestInterval = null, woRestNotified = false;
let woWakeLock = null;
async function requestWorkoutWakeLock() {
  try {
    if (navigator.wakeLock && navigator.wakeLock.request && !woWakeLock) {
      woWakeLock = await navigator.wakeLock.request("screen");
    }
  } catch (e) { woWakeLock = null; }
}
async function releaseWorkoutWakeLock() {
  try { if (woWakeLock) await woWakeLock.release(); } catch (e) {}
  woWakeLock = null;
}
function updateRestBar() {
  const bar = document.getElementById("wo-rest-bar");
  if (!bar || !woRestStartedAt) return;
  const elapsed = restElapsedSeconds(woRestStartedAt, Date.now());
  const target = restTargetFor(loadRestTargets(), woRestExerciseId);
  document.getElementById("wo-rest-clock").textContent = formatRestClock(elapsed);
  document.getElementById("wo-rest-target-label").textContent = "الهدف " + formatRestClock(target);
  const done = elapsed >= target;
  bar.classList.toggle("wo-rest-done", done);
  if (done && !woRestNotified) {
    woRestNotified = true;
    try { if (navigator.vibrate) navigator.vibrate(200); } catch (e) {}
    if (loadRestSettings().sound) {
      try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator(); osc.frequency.value = 880;
        osc.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.2);
      } catch (e) {}
    }
  }
}
function startRestTimer(exerciseId) {
  if (!loadRestSettings().enabled) return;
  woRestStartedAt = Date.now(); woRestExerciseId = exerciseId; woRestNotified = false;
  const bar = document.getElementById("wo-rest-bar");
  const input = document.getElementById("wo-rest-target-input");
  if (input) input.value = restTargetFor(loadRestTargets(), exerciseId);
  if (bar) bar.style.display = "flex";
  if (woRestInterval) clearInterval(woRestInterval);
  woRestInterval = setInterval(updateRestBar, 500);
  updateRestBar();
  requestWorkoutWakeLock();
}
function hideRestTimer() {
  woRestStartedAt = null;
  if (woRestInterval) clearInterval(woRestInterval);
  woRestInterval = null;
  const bar = document.getElementById("wo-rest-bar");
  if (bar) bar.style.display = "none";
}
function initRestTimerUI() {
  const skip = document.getElementById("wo-rest-skip-btn");
  if (skip) skip.addEventListener("click", hideRestTimer);
  const input = document.getElementById("wo-rest-target-input");
  if (input) input.addEventListener("change", function () {
    const value = Number(input.value);
    if (woRestExerciseId && value > 0) {
      const targets = loadRestTargets(); targets[woRestExerciseId] = value;
      saveRestTargets(targets); woRestNotified = false; updateRestBar();
    }
  });
  const enabled = document.getElementById("wo-rest-enabled");
  const sound = document.getElementById("wo-rest-sound");
  const settings = loadRestSettings();
  if (enabled) { enabled.checked = settings.enabled;
    enabled.addEventListener("change", function () {
      const cur = loadRestSettings(); cur.enabled = enabled.checked; saveRestSettings(cur);
      if (!enabled.checked) hideRestTimer();
    }); }
  if (sound) { sound.checked = settings.sound;
    sound.addEventListener("change", function () {
      const cur = loadRestSettings(); cur.sound = sound.checked; saveRestSettings(cur);
    }); }
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) { updateRestBar(); if (woCurrentSessionId) requestWorkoutWakeLock(); }
  });
}

function workoutTodayString() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return now.getFullYear() + "-" + month + "-" + day;
}

function loadLastWorkoutGymId() {
  try {
    const value = localStorage.getItem("lastWorkoutGymIdV1");
    return value ? Number(value) : null;
  } catch (e) {
    return null;
  }
}

function saveLastWorkoutGymId(gymId) {
  try {
    if (gymId) localStorage.setItem("lastWorkoutGymIdV1", String(gymId));
  } catch (e) {}
}

async function renderSessions() {
  if (!woSessionList) return;
  // آخر جلسات مؤرخة بفهرس التاريخ وبحد الصفحة، واللي من غير تاريخ («سجل سابق») في الآخر دايمًا.
  const dated = sortWorkoutSessions(
    await db.sessions.orderBy("date").reverse().limit(woSessionsShown + 1).toArray());
  const undated = sortWorkoutSessions(
    await db.sessions.filter(function (s) { return !s.date; }).toArray());
  const page = workoutSessionPage(dated, undated, woSessionsShown);
  const sessions = page.shown;
  const shownIds = sessions.map(function (s) { return s.id; });
  const sets = shownIds.length
    ? await db.sets.where("sessionId").anyOf(shownIds).toArray() : [];
  const setsBySession = workoutGroupSetsBySession(sets);
  const gyms = await db.gyms.toArray();
  const gymsById = {};
  gyms.forEach(function (gym) { gymsById[gym.id] = gym; });

  woSessionList.innerHTML = "";
  if (sessions.length === 0) {
    woSessionList.appendChild(workoutEl("p", "empty-msg", "لسه مفيش جلسات"));
    return;
  }

  const list = workoutEl("ul", "wo-list");
  sessions.forEach(function (session) {
    const sessionSets = setsBySession[session.id] || [];
    const exerciseCount = new Set(sessionSets.map(function (s) { return s.exerciseId; })).size;
    const item = workoutEl("li", "wo-row");
    const info = workoutEl("div", "dish-info");
    const titleLine = workoutEl("strong", null, workoutSessionTitle(session));
    if (session.legacyKey === "legacy-log") {
      const legacyBadge = workoutEl("span", "badge wo-badge-review", "للمراجعة");
      titleLine.appendChild(legacyBadge);
    }
    info.appendChild(titleLine);
    const subParts = [];
    if (session.date) subParts.push(session.date);
    if (session.gymId && gymsById[session.gymId]) subParts.push(gymsById[session.gymId].name);
    subParts.push(exerciseCount + " تمرين · " + sessionSets.length + " مجموعة");
    const duration = workoutDurationText(session.startedAt, session.endedAt);
    if (duration) subParts.push("المدة " + duration);
    info.appendChild(workoutEl("div", "dish-sub", subParts.join(" · ")));
    item.appendChild(info);
    item.style.cursor = "pointer";
    item.addEventListener("click", function () { openSessionPage(session.id); });
    list.appendChild(item);
  });
  woSessionList.appendChild(list);
  if (typeof renderGymDayCard === "function") renderGymDayCard();
  if (page.hasMore) {
    const moreBtn = workoutEl("button", "secondary-btn", "عرض أكتر");
    moreBtn.type = "button";
    moreBtn.style.width = "100%";
    moreBtn.style.marginTop = "10px";
    moreBtn.addEventListener("click", function () {
      woSessionsShown += WORKOUT_SESSIONS_PAGE_SIZE;
      renderSessions();
    });
    woSessionList.appendChild(moreBtn);
  }
}

async function renderSessionGymOptions(selectedGymId) {
  const gyms = await db.gyms.toArray();
  const options = [["", "من غير جيم"]].concat(gyms.map(function (gym) {
    return [String(gym.id), gym.name];
  }));
  fillSelectOptions(woSessionGym, options,
    selectedGymId ? String(selectedGymId) : "");
}

async function openSessionPage(sessionId) {
  const session = await db.sessions.get(sessionId);
  if (!session) return;
  woCurrentSessionId = sessionId;
  woLegacyReviewOnly = false;
  woSessionTitle.textContent = workoutSessionTitle(session);
  woSessionDate.value = session.date || "";
  await renderSessionGymOptions(session.gymId);
  woSessionName.value = session.name || "";
  woSessionNotes.value = session.notes || "";
  woSessionsSection.style.display = "none";
  woSessionPage.style.display = "block";
  if (typeof showTab === "function") showTab("workouts");
  await renderSessionMetaLine();
  await renderSessionSets();
}

function closeSessionPage() {
  if (typeof hideBackupReminderCard === "function") hideBackupReminderCard();
  hideRestTimer();
  releaseWorkoutWakeLock();
  woCurrentSessionId = null;
  woSessionPage.style.display = "none";
  woSessionsSection.style.display = "block";
  renderSessions();
}

async function saveSessionMeta() {
  if (!woCurrentSessionId) return;
  const gymId = woSessionGym.value ? Number(woSessionGym.value) : null;
  const existing = await db.sessions.get(woCurrentSessionId);
  const data = {
    date: existing && existing.startedAt
      ? workoutLocalDateString(existing.startedAt)
      : (woSessionDate.value || null),
    gymId: gymId,
    name: woSessionName.value.trim(),
    notes: woSessionNotes.value.trim()
  };
  await db.transaction("rw", db.sessions, async function () {
    await db.sessions.update(woCurrentSessionId, data);
  });
  saveLastWorkoutGymId(gymId);
  const session = await db.sessions.get(woCurrentSessionId);
  woSessionTitle.textContent = workoutSessionTitle(session);
  await renderSessionSets();
}

async function renderSessionMetaLine() {
  if (!woCurrentSessionId) return;
  const session = await db.sessions.get(woCurrentSessionId);
  if (!session) return;
  const sets = await db.sets.where("sessionId").equals(woCurrentSessionId).toArray();
  const duration = workoutDurationText(session.startedAt, session.endedAt);
  if (woSessionMeta) {
    woSessionMeta.textContent = sets.length + " مجموعة" +
      (session.startedAt ? " · بدأت " + workoutTimeText(session.startedAt) : "") +
      (duration ? " · المدة " + duration : "") +
      (session.endedAt ? " · انتهت " + workoutTimeText(session.endedAt) : "");
  }
  if (woEndSessionBtn) {
    woEndSessionBtn.style.display =
      session.legacyKey === "legacy-log" || session.endedAt ? "none" : "block";
  }
  const legacyLabel = document.getElementById("wo-legacy-label");
  if (legacyLabel) {
    legacyLabel.style.display = session.legacyKey === "legacy-log" ? "block" : "none";
  }
}

async function endCurrentSession() {
  if (!woCurrentSessionId) return;
  const session = await db.sessions.get(woCurrentSessionId);
  if (!session || session.endedAt) return;
  const previousEndedAt = session.endedAt || null;
  await db.transaction("rw", db.sessions, async function () {
    await db.sessions.update(woCurrentSessionId, { endedAt: Date.now() });
  });
  hideRestTimer();
  releaseWorkoutWakeLock();
  await renderSessionMetaLine();
  await renderSessions();
  if (typeof showPainCard === "function") await showPainCard();
  if (typeof showBackupReminderCard === "function") showBackupReminderCard();
  showFastToast("انتهت الجلسة", true, null, async function () {
    hidePainCard();
    if (typeof hideBackupReminderCard === "function") hideBackupReminderCard();
    await db.transaction("rw", db.sessions, async function () {
      await db.sessions.update(woCurrentSessionId, { endedAt: previousEndedAt });
    });
    await renderSessionMetaLine();
    await renderSessions();
    showFastToast("رجعت الجلسة مفتوحة", false, null);
  });
}

async function renderSessionSets() {
  if (!woCurrentSessionId || !woSessionSets) return;
  await loadPlateConversionCache();
  const session = await db.sessions.get(woCurrentSessionId);
  let sets = await db.sets.where("sessionId").equals(woCurrentSessionId).toArray();
  if (session && session.legacyKey === "legacy-log" &&
      typeof filterReviewSets === "function") {
    sets = filterReviewSets(sets, woLegacyReviewOnly);
  }
  const exercises = await db.exercises.toArray();
  const exercisesById = {};
  exercises.forEach(function (exercise) { exercisesById[exercise.id] = exercise; });
  const allSessionSets = (await db.sets.where("sessionId").equals(woCurrentSessionId).toArray())
    .sort(function (a, b) { return a.id - b.id; });
  const previousBySetId = {};
  allSessionSets.forEach(function (set, index) {
    previousBySetId[set.id] = index > 0 ? allSessionSets[index - 1] : null;
  });

  woSessionSets.innerHTML = "";
  if (typeof renderLegacyReviewFilter === "function") {
    renderLegacyReviewFilter();
  }
  await renderPlannedExercises(session, sets);
  if (sets.length === 0) {
    woSessionSets.appendChild(workoutEl("p", "empty-msg",
      woLegacyReviewOnly
        ? "مفيش مجموعات محتاجة مراجعة"
        : "لسه مفيش مجموعات في الجلسة دي، ضيف أول تمرين تحت"));
    return;
  }

  // تجميع المجموعات حسب التمرين بترتيب أول ظهور
  const order = [];
  const byExercise = {};
  sets.slice().sort(function (a, b) { return a.id - b.id; }).forEach(function (set) {
    if (!byExercise[set.exerciseId]) {
      byExercise[set.exerciseId] = [];
      order.push(set.exerciseId);
    }
    byExercise[set.exerciseId].push(set);
  });

  order.forEach(function (exerciseId) {
    const exercise = exercisesById[exerciseId];
    const exerciseSets = byExercise[exerciseId].slice()
      .sort(function (a, b) { return (a.setNumber || 0) - (b.setNumber || 0); });

    const header = workoutEl("div", "wo-row");
    const titleLine = workoutEl("strong", null,
      exercise ? exerciseDisplayName(exercise) : "تمرين محذوف");
    if (exercise) {
      const badge = workoutReviewBadge(exercise.confirmStatus);
      if (badge) titleLine.appendChild(badge);
    }
    header.appendChild(titleLine);
    const headerActions = workoutEl("div", "dish-actions");
    const sameBtn = workoutEl("button", "edit-btn", "نفس المجموعة السابقة");
    sameBtn.type = "button";
    sameBtn.addEventListener("click", function () {
      copyLastSetInSession(exerciseSets[exerciseSets.length - 1]);
    });
    const addBtn = workoutEl("button", "edit-btn", "+ مجموعة");
    addBtn.type = "button";
    addBtn.addEventListener("click", function () {
      openSetSheet(exercise, null);
    });
    const deleteExerciseBtn = workoutEl("button", "delete-btn", "مسح التمرين");
    deleteExerciseBtn.type = "button";
    deleteExerciseBtn.addEventListener("click", function () {
      deleteExerciseFromSession(exercise, exerciseSets);
    });
    if (exercise) {
      const historyBtn = workoutEl("button", "edit-btn", "تاريخ التمرين");
      historyBtn.type = "button";
      historyBtn.addEventListener("click", function () { openExerciseHistory(exercise); });
      headerActions.appendChild(historyBtn);
    }
    headerActions.appendChild(sameBtn);
    headerActions.appendChild(addBtn);
    headerActions.appendChild(deleteExerciseBtn);
    header.appendChild(headerActions);
    woSessionSets.appendChild(header);

    const list = workoutEl("ul", "wo-list");
    exerciseSets.forEach(function (set) {
      const item = workoutEl("li", "wo-row");
      const info = workoutEl("div", "dish-info");
      const line = workoutEl("span", null,
        "مجموعة " + (set.setNumber || "—") + ": " + formatSetLine(set) +
        workoutConversionSuffix(set));
      info.appendChild(line);
      const badge = workoutReviewBadge(set.reviewStatus);
      if (badge) info.appendChild(badge);
      const restText = actualRestText(previousBySetId[set.id], set);
      info.appendChild(workoutEl("div", "dish-sub",
        "اتسجلت: " + workoutTimeText(set.loggedAt) + (restText ? " · " + restText : "")));
      if (set.notes) info.appendChild(workoutEl("div", "dish-sub", set.notes));
      item.appendChild(info);
      item.style.cursor = "pointer";
      item.addEventListener("click", function () {
        openFullSetEditor(set, exercise);
      });
      const actions = workoutEl("div", "dish-actions");
      const deleteBtn = workoutEl("button", "delete-btn", "مسح");
      deleteBtn.type = "button";
      deleteBtn.addEventListener("click", function (event) {
        event.stopPropagation();
        deleteSetWithUndo(set);
      });
      actions.appendChild(deleteBtn);
      item.appendChild(actions);
      list.appendChild(item);
    });
    woSessionSets.appendChild(list);
  });
  await renderSessionMetaLine();
}

// عرض تحويل البلطات بالكجم جنب الرقم (عرض فقط، المرحلة D بتكمّلها).
let woPlateConversionCache = null;
function workoutConversionSuffix(set) {
  if (!set || set.weightUnit !== "plates" || !set.machineId ||
      set.weight === null || set.weight === undefined || !woPlateConversionCache) {
    return "";
  }
  const kg = woPlateConversionCache[set.machineId + "|" + set.weight];
  return kg === undefined ? "" : " (≈ " + kg + " كجم)";
}

async function loadPlateConversionCache() {
  const rows = await db.plateConversion.toArray();
  woPlateConversionCache = {};
  rows.forEach(function (row) {
    woPlateConversionCache[row.machineId + "|" + row.plateNumber] = row.kg;
  });
}

// جلسة جديدة: النهاردة + آخر جيم مستخدم، وتفتح منتقي التمارين على طول.
async function startNewWorkoutSession() {
  const gymId = loadLastWorkoutGymId();
  let sessionId = null;
  await db.transaction("rw", db.sessions, async function () {
    const startedAt = Date.now();
    sessionId = await db.sessions.add({
      date: workoutLocalDateString(startedAt),
      startedAt: startedAt,
      endedAt: null,
      gymId: gymId,
      name: "",
      notes: "",
      legacyKey: ""
    });
  });
  await refreshWorkoutCountsLine();
  await openSessionPage(sessionId);
  requestWorkoutWakeLock();
  await maybeShowReturnMessage(sessionId);
  await openExercisePicker();
}

async function renderPlannedExercises(session, sessionSets) {
  const box = document.getElementById("wo-planned-exercises");
  if (!box) return;
  box.innerHTML = "";
  const planned = session && Array.isArray(session.plannedExerciseIds)
    ? session.plannedExerciseIds : [];
  const done = new Set((sessionSets || []).map(function (set) { return set.exerciseId; }));
  const remaining = planned.filter(function (id) { return !done.has(id); });
  if (!remaining.length) return;
  box.appendChild(workoutEl("p", "dish-sub", "تمارين آخر جلسة (أسماء بس، سجّل كل مجموعة بنفسك):"));
  for (const exerciseId of remaining) {
    const exercise = await db.exercises.get(exerciseId);
    if (!exercise) continue;
    const btn = workoutEl("button", "secondary-btn", exerciseDisplayName(exercise));
    btn.type = "button";
    btn.style.margin = "4px";
    btn.addEventListener("click", function () { openSetSheet(exercise, null); });
    box.appendChild(btn);
  }
}

// «ابدأ من آخر جلسة»: أسماء تمارين آخر جلسة مؤرخة بس، من غير مجموعات أو أوزان.
async function startFromLastSession() {
  const recent = await db.sessions.orderBy("date").reverse().limit(50).toArray();
  const last = lastDatedSession(recent);
  if (!last) {
    showFastToast("لسه مفيش جلسة مؤرخة تبدأ منها", false, null);
    return;
  }
  const lastSets = await db.sets.where("sessionId").equals(last.id).toArray();
  const gymId = loadLastWorkoutGymId();
  const startedAt = Date.now();
  let sessionId = null;
  await db.transaction("rw", db.sessions, async function () {
    sessionId = await db.sessions.add({
      date: workoutLocalDateString(startedAt),
      startedAt: startedAt,
      endedAt: null,
      gymId: gymId,
      name: "",
      notes: "",
      legacyKey: "",
      plannedExerciseIds: plannedExerciseIdsFromSets(lastSets)
    });
  });
  await refreshWorkoutCountsLine();
  await openSessionPage(sessionId);
  requestWorkoutWakeLock();
  await maybeShowReturnMessage(sessionId);
}

async function deleteCurrentSession() {
  if (!woCurrentSessionId) return;
  const session = await db.sessions.get(woCurrentSessionId);
  if (!session) return;
  const sets = await db.sets.where("sessionId").equals(session.id).toArray();
  const sessionCopy = Object.assign({}, session);
  const setCopies = sets.map(function (set) { return Object.assign({}, set); });
  const painCopies = db.painLogs
    ? (await db.painLogs.where("sessionId").equals(session.id).toArray())
        .map(function (row) { return Object.assign({}, row); })
    : [];

  await db.transaction("rw", [db.sessions, db.sets, db.painLogs], async function () {
    await db.sets.where("sessionId").equals(sessionCopy.id).delete();
    if (db.painLogs) await db.painLogs.where("sessionId").equals(sessionCopy.id).delete();
    await db.sessions.delete(sessionCopy.id);
  });
  closeSessionPage();
  await refreshWorkoutCountsLine();
  showFastToast("تم مسح الجلسة", true, null, async function () {
    await db.transaction("rw", [db.sessions, db.sets, db.painLogs], async function () {
      await db.sessions.add(sessionCopy);
      for (const set of setCopies) await db.sets.add(set);
      if (db.painLogs) for (const row of painCopies) await db.painLogs.add(row);
    });
    await renderSessions();
    await refreshWorkoutCountsLine();
    showFastToast("رجعت الجلسة", false, null);
  });
}

async function deleteSetWithUndo(set) {
  const copy = Object.assign({}, set);
  await db.transaction("rw", db.sets, async function () {
    await db.sets.delete(copy.id);
  });
  await renderSessionSets();
  await refreshWorkoutCountsLine();
  showFastToast("تم مسح المجموعة", true, null, async function () {
    await db.transaction("rw", db.sets, async function () {
      await db.sets.add(copy);
    });
    await renderSessionSets();
    await refreshWorkoutCountsLine();
    showFastToast("رجعت المجموعة", false, null);
  });
}

async function deleteExerciseFromSession(exercise, exerciseSets) {
  const copies = exerciseSets.map(function (set) { return Object.assign({}, set); });
  await db.transaction("rw", db.sets, async function () {
    for (const set of copies) await db.sets.delete(set.id);
  });
  await renderSessionSets();
  await refreshWorkoutCountsLine();
  showFastToast("تم مسح التمرين من الجلسة", true, null, async function () {
    await db.transaction("rw", db.sets, async function () {
      for (const set of copies) await db.sets.add(set);
    });
    await renderSessionSets();
    await refreshWorkoutCountsLine();
    showFastToast("رجع التمرين", false, null);
  });
}

// زر «نفس المجموعة السابقة»: نسخ آخر مجموعة للتمرين في الجلسة.
async function copyLastSetInSession(lastSet) {
  if (!lastSet || !woCurrentSessionId) return;
  const sessionSets = await db.sets.where("sessionId").equals(woCurrentSessionId)
    .filter(function (s) { return s.exerciseId === lastSet.exerciseId; }).toArray();
  const copy = Object.assign({}, lastSet);
  delete copy.id;
  copy.setNumber = nextWorkoutSetNumber(sessionSets);
  copy.loggedAt = Date.now();
  const allSessionSets = await db.sets.where("sessionId").equals(woCurrentSessionId).toArray();
  copy.playOrder = nextPlayOrder(allSessionSets);
  copy.source = "app";
  copy.reviewStatus = "مؤكد";

  const prText = await workoutPrTextForCandidate(copy);
  let newId = null;
  await db.transaction("rw", db.sets, async function () {
    newId = await db.sets.add(copy);
  });
  await renderSessionSets();
  await refreshWorkoutCountsLine();
  const savedSet = Object.assign({}, copy, { id: newId });
  showSetSavedToast(savedSet, null, prText);
  startRestTimer(savedSet.exerciseId);
}

function showSetSavedToast(savedSet, previousSet, prText) {
  showFastToast(prText || (previousSet ? "تم تعديل المجموعة" : "تم حفظ المجموعة"),
    true, null,
    async function () {
      await db.transaction("rw", db.sets, async function () {
        if (previousSet) {
          // التراجع بعد التعديل يرجّع النسخة اللي قبل التعديل، ما يمسحش.
          await db.sets.put(Object.assign({}, previousSet));
        } else {
          await db.sets.delete(savedSet.id);
        }
      });
      await renderSessionSets();
      await refreshWorkoutCountsLine();
      showFastToast(previousSet ? "رجعت المجموعة زي ما كانت" : "تم التراجع وحذف المجموعة",
        false, null);
    },
    "تعديل",
    async function () {
      const exercise = await db.exercises.get(savedSet.exerciseId);
      const current = await db.sets.get(savedSet.id);
      if (exercise && current) openSetSheet(exercise, current);
    });
}

if (woNewSessionBtn) {
  woNewSessionBtn.addEventListener("click", startNewWorkoutSession);
}
const woStartFromLastBtn = document.getElementById("wo-start-from-last-btn");
if (woStartFromLastBtn) woStartFromLastBtn.addEventListener("click", startFromLastSession);
if (woSessionBackBtn) woSessionBackBtn.addEventListener("click", closeSessionPage);
if (woDeleteSessionBtn) woDeleteSessionBtn.addEventListener("click", deleteCurrentSession);
if (woEndSessionBtn) woEndSessionBtn.addEventListener("click", endCurrentSession);
[woSessionDate, woSessionGym, woSessionName, woSessionNotes].forEach(function (input) {
  if (input) input.addEventListener("change", saveSessionMeta);
});

// زر (+) في تاب التمارين يبدأ جلسة جديدة؛ باقي التابات زي ما هي.
const woFloatingBtn = document.getElementById("floating-add-btn");
if (woFloatingBtn) {
  woFloatingBtn.addEventListener("click", function (event) {
    const workoutsTab = document.getElementById("tab-workouts");
    if (workoutsTab && workoutsTab.classList.contains("active")) {
      event.stopImmediatePropagation();
      startNewWorkoutSession();
    }
  }, true);
}
const woQaWorkoutBtn = document.getElementById("qa-workout-btn");
if (woQaWorkoutBtn) {
  woQaWorkoutBtn.addEventListener("click", function () {
    if (typeof closeQuickAdd === "function") closeQuickAdd();
    if (typeof showTab === "function") showTab("workouts");
    startNewWorkoutSession();
  });
}

// ==========================================
// 7. منتقي التمارين السريع
// ==========================================
const woPickerModal = document.getElementById("wo-picker-modal");
const woPickerBackdrop = document.getElementById("wo-picker-backdrop");
const woPickerClose = document.getElementById("wo-picker-close");
const woPickerSearch = document.getElementById("wo-picker-search");
const woPickerList = document.getElementById("wo-picker-list");
const woPickerAddBox = document.getElementById("wo-picker-add-box");
const woPickerNewName = document.getElementById("wo-picker-new-name");
const woPickerNewMuscle = document.getElementById("wo-picker-new-muscle");
const woPickerNewEquipment = document.getElementById("wo-picker-new-equipment");
const woPickerNewSaveBtn = document.getElementById("wo-picker-new-save-btn");

let woPickerCache = null;
async function loadExercisePickerData() {
  const exercises = await db.exercises.toArray();
  // إحصائيات آخر/أكثر تكرارًا من آخر 50 جلسة مؤرخة بس، بفهرس sessionId.
  const recentSessions = await db.sessions.orderBy("date").reverse()
    .limit(WORKOUT_SESSIONS_PAGE_SIZE).toArray();
  const recentIds = recentSessions.map(function (s) { return s.id; });
  const sets = recentIds.length
    ? await db.sets.where("sessionId").anyOf(recentIds).toArray() : [];
  const sessionsById = {};
  recentSessions.forEach(function (session) { sessionsById[session.id] = session; });
  return { exercises: exercises, stats: exerciseUsageStats(sets, sessionsById) };
}

async function openExercisePicker() {
  woPickerSearch.value = "";
  woPickerAddBox.style.display = "none";
  fillSelectOptions(woPickerNewEquipment, WORKOUT_EQUIPMENT_TYPES, WORKOUT_EQUIPMENT_TYPES[3]);
  woPickerModal.style.display = "flex";
  woPickerCache = await loadExercisePickerData();
  await renderExercisePicker();
  woPickerSearch.focus();
}

function closeExercisePicker() {
  woPickerModal.style.display = "none";
}

function pickerExerciseRow(exercise) {
  const item = workoutEl("li", "wo-row");
  const info = workoutEl("div", "dish-info");
  const titleLine = workoutEl("strong", null, exerciseDisplayName(exercise));
  const badge = workoutReviewBadge(exercise.confirmStatus);
  if (badge) titleLine.appendChild(badge);
  info.appendChild(titleLine);
  info.appendChild(workoutEl("div", "dish-sub",
    "الاسم الأصلي: " + (exercise.originalName || "—")));
  if ((exercise.personalWarning || "").trim()) {
    info.appendChild(workoutEl("div", "wo-personal-warning", exercise.personalWarning.trim()));
  }
  item.appendChild(info);
  if (loadWorkoutMessageSettings().alternatives && (exercise.muscleGroup || "").trim()) {
    const altBtn = workoutEl("button", "edit-btn", "نفس العضلة");
    altBtn.type = "button";
    altBtn.addEventListener("click", function (event) {
      event.stopPropagation();
      renderPickerAlternatives(exercise);
    });
    const actions = workoutEl("div", "dish-actions");
    actions.appendChild(altBtn);
    item.appendChild(actions);
  }
  item.style.cursor = "pointer";
  item.addEventListener("click", function () {
    closeExercisePicker();
    openSetSheet(exercise, null);
  });
  return item;
}

async function renderExercisePicker() {
  if (!woPickerCache) woPickerCache = await loadExercisePickerData();
  const exercises = woPickerCache.exercises;
  const stats = woPickerCache.stats;
  const query = woPickerSearch.value.trim();
  const visible = exercises.filter(function (exercise) {
    return exerciseMatchesSearch(exercise, query);
  });

  woPickerList.innerHTML = "";
  const altBox = document.getElementById("wo-picker-alternatives");
  if (altBox && query) altBox.innerHTML = "";

  if (!query) {
    const used = exercises.filter(function (e) { return stats[e.id]; });
    const recent = used.slice().sort(function (a, b) {
      return stats[b.id].lastKey < stats[a.id].lastKey ? -1 : 1;
    }).slice(0, 5);
    const frequent = used.slice().sort(function (a, b) {
      return stats[b.id].count - stats[a.id].count;
    }).slice(0, 5);

    if (recent.length > 0) {
      woPickerList.appendChild(workoutEl("h3", "wo-group-title", "آخر ما لعبت"));
      const recentList = workoutEl("ul", "wo-list");
      recent.forEach(function (e) { recentList.appendChild(pickerExerciseRow(e)); });
      woPickerList.appendChild(recentList);
    }
    if (frequent.length > 0) {
      woPickerList.appendChild(workoutEl("h3", "wo-group-title", "الأكثر تكرارًا"));
      const frequentList = workoutEl("ul", "wo-list");
      frequent.forEach(function (e) { frequentList.appendChild(pickerExerciseRow(e)); });
      woPickerList.appendChild(frequentList);
    }
  }

  // كل التمارين مجمعة حسب العضلة (P1)
  groupExercisesByMuscle(visible).forEach(function (group) {
    woPickerList.appendChild(workoutEl("h3", "wo-group-title", group.name));
    const list = workoutEl("ul", "wo-list");
    group.exercises.forEach(function (e) { list.appendChild(pickerExerciseRow(e)); });
    woPickerList.appendChild(list);
  });

  if (query) {
    const exact = findDuplicateWorkoutName(query, null, exercises,
      ["originalName", "unifiedName"]);
    if (!exact) {
      const addBtn = workoutEl("button", "secondary-btn", "+ أضف «" + query + "»");
      addBtn.type = "button";
      addBtn.style.width = "100%";
      addBtn.style.marginTop = "10px";
      addBtn.addEventListener("click", function () {
        woPickerNewName.value = query;
        woPickerNewMuscle.value = "";
        woPickerAddBox.style.display = "block";
        woPickerNewMuscle.focus();
      });
      woPickerList.appendChild(addBtn);
    }
  }
}

async function savePickerNewExercise() {
  const name = woPickerNewName.value.trim();
  if (!name) {
    showFastToast("اكتب اسم التمرين الأول", false, null);
    return;
  }
  const exercises = await db.exercises.toArray();
  const duplicate = findDuplicateWorkoutName(name, null, exercises,
    ["originalName", "unifiedName"]);
  if (duplicate) {
    showFastToast("في تمرين بنفس الاسم: " + exerciseDisplayName(duplicate), false, null);
    return;
  }

  let exerciseId = null;
  const data = {
    legacyKey: "",
    originalName: name,
    unifiedName: "",
    muscleGroup: woPickerNewMuscle.value.trim(),
    equipmentType: woPickerNewEquipment.value,
    confirmStatus: "مؤكد",
    notes: "",
    personalWarning: ""
  };
  await db.transaction("rw", db.exercises, async function () {
    exerciseId = await db.exercises.add(data);
  });
  woPickerCache = null;
  await renderExerciseLibrary();
  await refreshWorkoutCountsLine();
  closeExercisePicker();
  openSetSheet(Object.assign({}, data, { id: exerciseId }), null);
}

if (woAddExerciseToSessionBtn) {
  woAddExerciseToSessionBtn.addEventListener("click", openExercisePicker);
}
if (woPickerClose) woPickerClose.addEventListener("click", closeExercisePicker);
if (woPickerBackdrop) woPickerBackdrop.addEventListener("click", closeExercisePicker);
if (woPickerSearch) woPickerSearch.addEventListener("input", renderExercisePicker);
if (woPickerNewSaveBtn) woPickerNewSaveBtn.addEventListener("click", savePickerNewExercise);

// ==========================================
// 8. شيت تسجيل/تعديل مجموعة (السريع) + صفحة التعديل الكاملة
// ==========================================
const woSetModal = document.getElementById("wo-set-modal");
const woSetBackdrop = document.getElementById("wo-set-backdrop");
const woSetClose = document.getElementById("wo-set-close");
const woSetTitle = document.getElementById("wo-set-title");
const woSetLast = document.getElementById("wo-set-last");
const woSetWeight = document.getElementById("wo-set-weight");
const woSetUnit = document.getElementById("wo-set-unit");
const woSetBasis = document.getElementById("wo-set-basis");
const woSetMode = document.getElementById("wo-set-mode");
const woSetRepsBothRow = document.getElementById("wo-set-reps-both-row");
const woSetRepsSidesRow = document.getElementById("wo-set-reps-sides-row");
const woSetRepsBoth = document.getElementById("wo-set-reps-both");
const woSetRepsRight = document.getElementById("wo-set-reps-right");
const woSetRepsLeft = document.getElementById("wo-set-reps-left");
const woSetMachine = document.getElementById("wo-set-machine");
const woSetNotes = document.getElementById("wo-set-notes");
const woSetSaveBtn = document.getElementById("wo-set-save-btn");

let woSetSheetExercise = null;
let woSetSheetType = "working";
let woSetSheetEditingSet = null;

function toggleRepsRows(mode, bothRow, sidesRow) {
  const single = mode === "single";
  bothRow.style.display = single ? "none" : "block";
  sidesRow.style.display = single ? "flex" : "none";
}

async function renderSetMachineOptions(select, selectedMachineId) {
  const session = woCurrentSessionId ? await db.sessions.get(woCurrentSessionId) : null;
  let machines = await db.machines.toArray();
  if (session && session.gymId) {
    machines = machines.filter(function (m) { return m.gymId === session.gymId; });
  }
  const options = [["", "من غير جهاز"]].concat(machines.map(function (machine) {
    return [String(machine.id), machine.name];
  }));
  const valid = machines.some(function (m) { return String(m.id) === String(selectedMachineId); });
  fillSelectOptions(select, options, valid ? String(selectedMachineId) : "");
  if (!valid) select.value = "";
  return machines;
}

// شيت سريع: مجموعة جديدة (بآخر وزن/عدّات مختارة) أو تعديل سريع بعد الحفظ.
async function openSetSheet(exercise, editingSet) {
  woSetSheetExercise = exercise;
  woSetSheetEditingSet = editingSet || null;
  woSetTitle.textContent = (editingSet ? "تعديل مجموعة: " : "مجموعة جديدة: ") +
    exerciseDisplayName(exercise);

  const sets = await db.sets.where("exerciseId").equals(exercise.id).toArray();
  const sessionsById = await workoutSessionsByIdForSets(sets);
  if (woCurrentSessionId && !sessionsById[woCurrentSessionId]) {
    const current = await db.sessions.get(woCurrentSessionId);
    if (current) sessionsById[current.id] = current;
  }
  const gyms = await db.gyms.toArray();
  const gymsById = {};
  gyms.forEach(function (gym) { gymsById[gym.id] = gym; });
  const allMachines = await db.machines.toArray();
  const machinesById = {};
  allMachines.forEach(function (machine) { machinesById[machine.id] = machine; });
  const currentSession = woCurrentSessionId ? sessionsById[woCurrentSessionId] : null;
  const choice = editingSet
    ? { mode: "editing", source: editingSet, shown: [], clearMachine: false }
    : chooseSetPrefill(sets, sessionsById, machinesById, currentSession);
  const reference = choice.source;
  const prefillNumbers = choice.mode === "editing" || choice.mode === "same" || choice.mode === "other-kg";
  const source = reference;

  if (editingSet) {
    woSetLast.textContent = "";
  } else if (choice.mode === "none") {
    woSetLast.textContent = "لسه مفيش مجموعات مسجلة للتمرين ده";
  } else {
    const lines = choice.shown.map(function (set) {
      return formatSetLine(set) + " (" +
        workoutGymNameForSet(set, sessionsById, machinesById, gymsById) + ")";
    });
    let headline = "آخر مجموعات: " + lines.join(" | ");
    if (choice.mode === "other-kg" && reference) {
      headline = "آخر مرة (جيم " +
        workoutGymNameForSet(reference, sessionsById, machinesById, gymsById) + "): " +
        workoutShowNumber(reference.weight) + " كجم";
    } else if (choice.mode === "other-plates" && reference) {
      const unitWord = reference.weightUnit === "plates" ? "بلطة" : workoutUnitLabel(reference.weightUnit);
      headline = "آخر مرة في جيم " +
        workoutGymNameForSet(reference, sessionsById, machinesById, gymsById) + ": " +
        workoutShowNumber(reference.weight) + " " + unitWord +
        " — الأرقام بتختلف بين الجيمات، سجّل أول مجموعة خفيفة";
    } else if (choice.mode === "legacy" && reference) {
      headline = "مرجع من سجل سابق: " + formatSetLine(reference) +
        " — ده مرجع بس، سجّل أرقامك بنفسك";
    }
    if (choice.clearMachine && currentSession && currentSession.gymId) {
      headline += " اختار جهاز من الجيم الحالي.";
    }
    woSetLast.textContent = headline;
  }

  woSetWeight.value = prefillNumbers && source && source.weight !== null && source.weight !== undefined
    ? source.weight : "";
  fillSelectOptions(woSetUnit, WORKOUT_WEIGHT_UNITS,
    source ? source.weightUnit : "unknown");
  fillSelectOptions(woSetBasis, WORKOUT_WEIGHT_BASES,
    source ? source.weightBasis : "unspecified");
  fillSelectOptions(woSetMode, WORKOUT_PLAY_MODES,
    source ? source.playMode : "unspecified");
  woSetRepsBoth.value = prefillNumbers && source && source.repsBoth !== null && source.repsBoth !== undefined
    ? source.repsBoth : "";
  woSetRepsRight.value = prefillNumbers && source && source.repsRight !== null && source.repsRight !== undefined
    ? source.repsRight : "";
  woSetRepsLeft.value = prefillNumbers && source && source.repsLeft !== null && source.repsLeft !== undefined
    ? source.repsLeft : "";
  toggleRepsRows(woSetMode.value, woSetRepsBothRow, woSetRepsSidesRow);
  const machines = await renderSetMachineOptions(woSetMachine,
    source && !choice.clearMachine ? source.machineId : null);
  // لو اخترت جهاز، وحدته تبقى الافتراضية من غير ما نفرض تحويل.
  // وتلميح مكافئ الكجم يظهر بس لو الجهازين عندهم تحويل بلطات.
  woSetMachine.onchange = async function () {
    const machine = machines.find(function (m) {
      return String(m.id) === woSetMachine.value;
    });
    if (machine && machine.weightUnit) woSetUnit.value = machine.weightUnit;
    if (machine && reference && reference.weightUnit === "plates" && reference.machineId &&
        choice.mode === "other-plates") {
      const rows = await db.plateConversion.toArray();
      const prev = rows.find(function (r) {
        return r.machineId === reference.machineId && Number(r.plateNumber) === Number(reference.weight);
      });
      const currentHas = rows.some(function (r) { return r.machineId === machine.id; });
      if (prev && currentHas && woSetLast.textContent.indexOf("≈") === -1) {
        woSetLast.textContent += " (المرجع ≈ " + prev.kg + " كجم، تلميح بس)";
      }
    }
  };
  woSetSheetType = editingSet && editingSet.setType ? editingSet.setType : "working";
  document.querySelectorAll(".wo-set-type-chip").forEach(function (chip) {
    chip.classList.toggle("wo-chip-active", chip.dataset.type === woSetSheetType);
  });
  woSetNotes.value = editingSet ? (editingSet.notes || "") : "";
  const effortSelect = document.getElementById("wo-set-effort");
  if (effortSelect) {
    fillSelectOptions(effortSelect,
      [["", "من غير جهد"], ["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"], ["5", "5"]],
      editingSet && editingSet.effort ? String(editingSet.effort) : "");
  }
  const warningBox = document.getElementById("wo-set-personal-warning");
  if (warningBox) {
    const warning = (exercise.personalWarning || "").trim();
    warningBox.textContent = warning;
    warningBox.style.display = warning ? "block" : "none";
  }
  woSetSaveBtn.textContent = editingSet ? "حفظ التعديل" : "حفظ";
  woSetModal.style.display = "flex";
  woSetWeight.focus();
}

function closeSetSheet() {
  woSetModal.style.display = "none";
  woSetSheetExercise = null;
  woSetSheetEditingSet = null;
}

function readSetFormValues(prefix) {
  const mode = document.getElementById(prefix + "mode").value;
  const single = mode === "single";
  return {
    weight: workoutNumberOrNull(document.getElementById(prefix + "weight").value),
    weightUnit: document.getElementById(prefix + "unit").value,
    weightBasis: document.getElementById(prefix + "basis").value,
    playMode: mode,
    repsBoth: single ? null :
      workoutNumberOrNull(document.getElementById(prefix + "reps-both").value),
    repsRight: single ?
      workoutNumberOrNull(document.getElementById(prefix + "reps-right").value) : null,
    repsLeft: single ?
      workoutNumberOrNull(document.getElementById(prefix + "reps-left").value) : null,
    machineId: document.getElementById(prefix + "machine").value
      ? Number(document.getElementById(prefix + "machine").value) : null,
    notes: document.getElementById(prefix + "notes").value.trim(),
    effort: document.getElementById(prefix + "effort") &&
      document.getElementById(prefix + "effort").value
      ? Number(document.getElementById(prefix + "effort").value) : null,
    setType: prefix === "wo-set-" ? woSetSheetType :
      (document.getElementById(prefix + "set-type")
        ? document.getElementById(prefix + "set-type").value : "working")
  };
}

async function saveSetSheet() {
  if (!woSetSheetExercise || !woCurrentSessionId) return;
  const values = readSetFormValues("wo-set-");
  if (loadWorkoutMessageSettings().outlier) {
    const candidate = Object.assign({}, values, {
      id: woSetSheetEditingSet ? woSetSheetEditingSet.id : null,
      sessionId: woCurrentSessionId, exerciseId: woSetSheetExercise.id });
    const sets = await db.sets.where("exerciseId").equals(woSetSheetExercise.id).toArray();
    const sessionsById = await workoutSessionsByIdForSets(sets);
    if (!sessionsById[woCurrentSessionId]) {
      const current = await db.sessions.get(woCurrentSessionId);
      if (current) sessionsById[current.id] = current;
    }
    const check = workoutOutlierCheck(candidate, sets, sessionsById);
    if (check.outlier && !(await workoutConfirmOutlier(check.reason))) return;
  }

  if (woSetSheetEditingSet) {
    const previous = Object.assign({}, woSetSheetEditingSet);
    const updated = Object.assign({}, previous, values);
    await db.transaction("rw", db.sets, async function () {
      await db.sets.put(updated);
    });
    closeSetSheet();
    await renderSessionSets();
    showSetSavedToast(updated, previous);
    return;
  }

  const sessionSets = await db.sets.where("sessionId").equals(woCurrentSessionId)
    .filter(function (s) { return s.exerciseId === woSetSheetExercise.id; }).toArray();
  const allSets = await db.sets.where("sessionId").equals(woCurrentSessionId).toArray();
  const data = Object.assign({}, values, {
    sessionId: woCurrentSessionId,
    exerciseId: woSetSheetExercise.id,
    setNumber: nextWorkoutSetNumber(sessionSets),
    playOrder: nextPlayOrder(allSets),
    loggedAt: Date.now(),
    source: "app",
    reviewStatus: "مؤكد"
  });
  const prText = await workoutPrTextForCandidate(data);
  let newId = null;
  await db.transaction("rw", db.sets, async function () {
    newId = await db.sets.add(data);
  });
  closeSetSheet();
  await renderSessionSets();
  await refreshWorkoutCountsLine();
  showSetSavedToast(Object.assign({}, data, { id: newId }), null, prText);
  startRestTimer(data.exerciseId);
}

if (woSetMode) {
  woSetMode.addEventListener("change", function () {
    toggleRepsRows(woSetMode.value, woSetRepsBothRow, woSetRepsSidesRow);
  });
}
if (woSetClose) woSetClose.addEventListener("click", closeSetSheet);
if (woSetBackdrop) woSetBackdrop.addEventListener("click", closeSetSheet);
if (woSetSaveBtn) woSetSaveBtn.addEventListener("click", saveSetSheet);
document.querySelectorAll(".wo-set-type-chip").forEach(function (chip) {
  chip.addEventListener("click", function () {
    woSetSheetType = chip.dataset.type;
    document.querySelectorAll(".wo-set-type-chip").forEach(function (other) {
      other.classList.toggle("wo-chip-active", other === chip);
    });
  });
});

// صفحة تعديل مجموعة كاملة (من لمس المجموعة في الجلسة)
const woSetEditorPage = document.getElementById("wo-set-editor-page");
const woSetEditorBackBtn = document.getElementById("wo-set-editor-back-btn");
const woSetEditorTitle = document.getElementById("wo-set-editor-title");
const woFullMode = document.getElementById("wo-full-mode");
const woFullRepsBothRow = document.getElementById("wo-full-reps-both-row");
const woFullRepsSidesRow = document.getElementById("wo-full-reps-sides-row");
const woFullSaveBtn = document.getElementById("wo-full-save-btn");
const woFullDeleteBtn = document.getElementById("wo-full-delete-btn");

let woFullEditingSet = null;

async function openFullSetEditor(set, exercise) {
  woFullEditingSet = Object.assign({}, set);
  woSetEditorTitle.textContent = "تعديل مجموعة: " +
    (exercise ? exerciseDisplayName(exercise) : "");
  document.getElementById("wo-full-weight").value =
    set.weight === null || set.weight === undefined ? "" : set.weight;
  fillSelectOptions(document.getElementById("wo-full-unit"),
    WORKOUT_WEIGHT_UNITS, set.weightUnit);
  fillSelectOptions(document.getElementById("wo-full-basis"),
    WORKOUT_WEIGHT_BASES, set.weightBasis);
  fillSelectOptions(woFullMode, WORKOUT_PLAY_MODES, set.playMode);
  document.getElementById("wo-full-reps-both").value =
    set.repsBoth === null || set.repsBoth === undefined ? "" : set.repsBoth;
  document.getElementById("wo-full-reps-right").value =
    set.repsRight === null || set.repsRight === undefined ? "" : set.repsRight;
  document.getElementById("wo-full-reps-left").value =
    set.repsLeft === null || set.repsLeft === undefined ? "" : set.repsLeft;
  toggleRepsRows(woFullMode.value, woFullRepsBothRow, woFullRepsSidesRow);
  await renderSetMachineOptions(document.getElementById("wo-full-machine"), set.machineId);
  document.getElementById("wo-full-set-number").value = set.setNumber || "";
  document.getElementById("wo-full-play-order").value =
    set.playOrder === null || set.playOrder === undefined ? "" : set.playOrder;
  fillSelectOptions(document.getElementById("wo-full-set-type"),
    WORKOUT_SET_TYPES, set.setType || "working");
  fillSelectOptions(document.getElementById("wo-full-effort"),
    [["", "من غير جهد"], ["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"], ["5", "5"]],
    set.effort ? String(set.effort) : "");
  fillSelectOptions(document.getElementById("wo-full-review-status"),
    WORKOUT_CONFIRM_STATUSES, set.reviewStatus || "مؤكد");
  document.getElementById("wo-full-notes").value = set.notes || "";
  woSessionPage.style.display = "none";
  woSetEditorPage.style.display = "block";
  window.scrollTo(0, 0);
}

function closeFullSetEditor() {
  woFullEditingSet = null;
  woSetEditorPage.style.display = "none";
  woSessionPage.style.display = "block";
  renderSessionSets();
}

async function saveFullSetEditor() {
  if (!woFullEditingSet) return;
  const previous = Object.assign({}, woFullEditingSet);
  const values = readSetFormValues("wo-full-");
  const updated = Object.assign({}, previous, values, {
    setNumber: workoutNumberOrNull(document.getElementById("wo-full-set-number").value),
    playOrder: workoutNumberOrNull(document.getElementById("wo-full-play-order").value),
    reviewStatus: document.getElementById("wo-full-review-status").value
  });
  await db.transaction("rw", db.sets, async function () {
    await db.sets.put(updated);
  });
  closeFullSetEditor();
  showSetSavedToast(updated, previous);
}

if (woFullMode) {
  woFullMode.addEventListener("change", function () {
    toggleRepsRows(woFullMode.value, woFullRepsBothRow, woFullRepsSidesRow);
  });
}
if (woSetEditorBackBtn) woSetEditorBackBtn.addEventListener("click", closeFullSetEditor);
if (woFullSaveBtn) woFullSaveBtn.addEventListener("click", saveFullSetEditor);
if (woFullDeleteBtn) {
  woFullDeleteBtn.addEventListener("click", async function () {
    if (!woFullEditingSet) return;
    const set = Object.assign({}, woFullEditingSet);
    closeFullSetEditor();
    await deleteSetWithUndo(set);
  });
}

// ==========================================
// 9. مراجعة السجل القديم (المرحلة D)
// ==========================================
let woLegacyReviewOnly = false;

function filterReviewSets(sets, onlyReview) {
  if (!onlyReview) return (sets || []).slice();
  return (sets || []).filter(function (set) {
    return set.reviewStatus === "يحتاج مراجعة" || set.reviewStatus === "غير معروف";
  });
}

const woLegacyFilterBox = document.getElementById("wo-legacy-filter-box");
const woLegacyFilterBtn = document.getElementById("wo-legacy-filter-btn");
const woLegacyFilterCount = document.getElementById("wo-legacy-filter-count");

// زرار فلتر «يحتاج مراجعة» بيظهر في جلسة «سجل سابق» بس.
async function renderLegacyReviewFilter() {
  if (!woLegacyFilterBox || !woCurrentSessionId) return;
  const session = await db.sessions.get(woCurrentSessionId);
  if (!session || session.legacyKey !== "legacy-log") {
    woLegacyFilterBox.style.display = "none";
    return;
  }
  const sets = await db.sets.where("sessionId").equals(woCurrentSessionId).toArray();
  const reviewCount = filterReviewSets(sets, true).length;
  woLegacyFilterBox.style.display = "block";
  woLegacyFilterBtn.textContent = woLegacyReviewOnly
    ? "عرض كل المجموعات"
    : "عرض «يحتاج مراجعة» بس";
  woLegacyFilterCount.textContent = reviewCount > 0
    ? "لسه في " + reviewCount + " مجموعة محتاجة مراجعة. دوس على أي مجموعة عشان تعدّلها وتخليها «مؤكد»."
    : "كل مجموعات السجل القديم بقت مؤكدة.";
}

if (woLegacyFilterBtn) {
  woLegacyFilterBtn.addEventListener("click", async function () {
    woLegacyReviewOnly = !woLegacyReviewOnly;
    await renderSessionSets();
  });
}

// ==========================================
// 10. رؤى وصفية (Slice 3C B2): تاريخ تمرين + ريكورد + حارس رقم شاذ
// المقارنات فقط: نفس تمرين + جهاز + وحدة + أساس، working/failure، جلسات مؤرخة.
// ==========================================
const WORKOUT_MESSAGE_DEFAULTS = {
  pr: true, outlier: true, painRepeat: true, plateau: true,
  returnMessage: true, leftRight: true, alternatives: true
};
function loadWorkoutMessageSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem("workoutMessageSettingsV1") || "null");
    return Object.assign({}, WORKOUT_MESSAGE_DEFAULTS, saved || {});
  } catch (e) { return Object.assign({}, WORKOUT_MESSAGE_DEFAULTS); }
}
function saveWorkoutMessageSettings(settings) {
  const normalized = Object.assign({}, WORKOUT_MESSAGE_DEFAULTS, settings || {});
  try { localStorage.setItem("workoutMessageSettingsV1", JSON.stringify(normalized)); } catch (e) {}
  return normalized;
}
let woMotivationalShownSessionId = null;
function workoutClaimMotivationalMessage(sessionId) {
  if (!sessionId || woMotivationalShownSessionId === sessionId) return false;
  woMotivationalShownSessionId = sessionId;
  return true;
}
function workoutSetTypeOf(set) { return set && set.setType ? set.setType : "working"; }
function workoutIsComparableType(set) {
  const type = workoutSetTypeOf(set);
  return type === "working" || type === "failure";
}
function workoutComparableKey(set) {
  return [set.exerciseId, set.machineId || "", set.weightUnit || "unknown",
    set.weightBasis || "unspecified"].join("|");
}
function workoutSessionIsDated(session) {
  return !!(session && session.date && session.legacyKey !== "legacy-log");
}
function workoutRepsTotal(set) {
  if (!set) return null;
  const parts = [set.repsBoth, set.repsRight, set.repsLeft]
    .filter(function (v) { return v !== null && v !== undefined; });
  if (!parts.length) return null;
  return parts.reduce(function (sum, v) { return sum + Number(v); }, 0);
}
function workoutBestSet(sets) {
  let best = null;
  (sets || []).forEach(function (set) {
    if (!set || set.weight === null || set.weight === undefined) return;
    if (!best || Number(set.weight) > Number(best.weight) ||
        (Number(set.weight) === Number(best.weight) &&
         (workoutRepsTotal(set) || 0) > (workoutRepsTotal(best) || 0))) best = set;
  });
  return best;
}
// مجموعات قابلة للمقارنة مع مرشح، من جلسات مؤرخة فقط، مرتبة الأحدث أولًا.
function workoutComparableSets(candidate, sets, sessionsById, excludeSetId) {
  if (!candidate) return [];
  const key = workoutComparableKey(candidate);
  return sortSetsRecentFirst((sets || []).filter(function (set) {
    if (excludeSetId && set.id === excludeSetId) return false;
    if (!workoutIsComparableType(set)) return false;
    if (workoutComparableKey(set) !== key) return false;
    return workoutSessionIsDated(sessionsById ? sessionsById[set.sessionId] : null);
  }), sessionsById);
}
// تاريخ تمرين: آخر 10 جلسات مؤرخة على نفس جهاز/وحدة/أساس آخر مجموعة قابلة للمقارنة.
function workoutExerciseHistory(exerciseId, sets, sessionsById) {
  const dated = sortSetsRecentFirst((sets || []).filter(function (set) {
    return set.exerciseId === exerciseId && workoutIsComparableType(set) &&
      workoutSessionIsDated(sessionsById ? sessionsById[set.sessionId] : null);
  }), sessionsById);
  if (!dated.length) return { comparable: false, reason: "مفيش جلسات مؤرخة قابلة للمقارنة", rows: [], reference: null };
  const reference = dated[0];
  const comparable = workoutComparableSets(reference, sets, sessionsById, null);
  const bySession = {};
  const order = [];
  comparable.forEach(function (set) {
    if (!bySession[set.sessionId]) { bySession[set.sessionId] = []; order.push(set.sessionId); }
    bySession[set.sessionId].push(set);
  });
  const rows = order.slice(0, 10).map(function (sessionId) {
    const session = sessionsById[sessionId];
    return { session: session, date: session.date, best: workoutBestSet(bySession[sessionId]),
      sets: bySession[sessionId] };
  }).filter(function (row) { return row.best; });
  if (!rows.length) return { comparable: false, reason: "الوزن مش مسجل في الجلسات المؤرخة", rows: [], reference: reference };
  return { comparable: true, reason: "", rows: rows, reference: reference };
}
// ريكورد: يتفوق على كل القابلة للمقارنة السابقة. بلا تاريخ قابل للمقارنة لا يظهر.
function workoutIsPr(candidate, sets, sessionsById) {
  if (!candidate || candidate.weight === null || candidate.weight === undefined) return false;
  if (!workoutIsComparableType(candidate)) return false;
  const current = sessionsById ? sessionsById[candidate.sessionId] : null;
  if (!workoutSessionIsDated(current)) return false;
  const previous = workoutComparableSets(candidate, sets, sessionsById, candidate.id || null)
    .filter(function (set) { return set.weight !== null && set.weight !== undefined; });
  if (!previous.length) return false;
  const best = workoutBestSet(previous);
  if (Number(candidate.weight) !== Number(best.weight)) {
    return Number(candidate.weight) > Number(best.weight);
  }
  const candidateReps = workoutRepsTotal(candidate);
  const bestReps = workoutRepsTotal(best);
  return candidateReps !== null && bestReps !== null && candidateReps > bestReps;
}
function workoutMedian(values) {
  const sorted = values.slice().sort(function (a, b) { return a - b; });
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
// شذوذ: أبعد من 2.5× أو أقل من 0.4× وسيط آخر 5 مجموعات قابلة للمقارنة.
function workoutOutlierCheck(candidate, sets, sessionsById) {
  const recent = workoutComparableSets(candidate, sets, sessionsById, candidate.id || null).slice(0, 5);
  if (!recent.length) return { outlier: false, reason: "" };
  const weightMedian = workoutMedian(recent
    .filter(function (s) { return s.weight !== null && s.weight !== undefined; })
    .map(function (s) { return Number(s.weight); }));
  if (candidate.weight !== null && candidate.weight !== undefined && weightMedian > 0 &&
      (Number(candidate.weight) > weightMedian * 2.5 ||
       Number(candidate.weight) < weightMedian * 0.4)) {
    return { outlier: true, reason: "الوزن " + candidate.weight + " والمعتاد حوالين " + weightMedian };
  }
  const candidateReps = workoutRepsTotal(candidate);
  const repsMedian = workoutMedian(recent
    .map(function (s) { return workoutRepsTotal(s); })
    .filter(function (v) { return v !== null && v > 0; }));
  if (candidateReps !== null && repsMedian > 0 &&
      (candidateReps > repsMedian * 2.5 || candidateReps < repsMedian * 0.4)) {
    return { outlier: true, reason: "العدّات " + candidateReps + " والمعتاد حوالين " + repsMedian };
  }
  return { outlier: false, reason: "" };
}
async function workoutPrTextForCandidate(candidate) {
  if (!loadWorkoutMessageSettings().pr) return null;
  const sets = await db.sets.where("exerciseId").equals(candidate.exerciseId).toArray();
  const sessionsById = await workoutSessionsByIdForSets(sets);
  if (!sessionsById[candidate.sessionId]) {
    const current = await db.sessions.get(candidate.sessionId);
    if (current) sessionsById[current.id] = current;
  }
  if (!workoutIsPr(candidate, sets, sessionsById)) return null;
  if (!workoutClaimMotivationalMessage(candidate.sessionId)) return null;
  return "ريكورد جديد: " + formatSetLine(candidate);
}

let woHistoryExercise = null;
async function openExerciseHistory(exercise) {
  if (!exercise) return;
  woHistoryExercise = exercise;
  const section = document.getElementById("wo-history-section");
  const title = document.getElementById("wo-history-title");
  const context = document.getElementById("wo-history-context");
  const notes = document.getElementById("wo-history-notes");
  const listBox = document.getElementById("wo-history-list");
  if (!section) return;
  title.textContent = "تاريخ التمرين: " + exerciseDisplayName(exercise);
  const sets = await db.sets.where("exerciseId").equals(exercise.id).toArray();
  const sessionsById = await workoutSessionsByIdForSets(sets);
  const machines = await db.machines.toArray();
  const machinesById = {};
  machines.forEach(function (m) { machinesById[m.id] = m; });
  const history = workoutExerciseHistory(exercise.id, sets, sessionsById);
  notes.innerHTML = "";
  listBox.innerHTML = "";
  if (!history.comparable) {
    context.textContent = "غير قابل للمقارنة (" + history.reason + ")";
    listBox.appendChild(workoutEl("p", "empty-msg", "لسه مفيش تاريخ مؤرخ يتعرض هنا"));
  } else {
    const ref = history.reference;
    const machine = ref.machineId ? machinesById[ref.machineId] : null;
    context.textContent = "نفس الجهاز والوحدة والأساس: " +
      (machine ? machine.name : "من غير جهاز") + " · " + workoutUnitLabel(ref.weightUnit) +
      " · " + workoutBasisLabel(ref.weightBasis);
    if (typeof workoutHistoryInsightLines === "function") {
      workoutHistoryInsightLines(history, sets, sessionsById).forEach(function (line) {
        notes.appendChild(workoutEl("p", "wo-history-note", line));
      });
    }
    const list = workoutEl("ul", "wo-list");
    history.rows.forEach(function (row) {
      const item = workoutEl("li", "wo-row");
      const info = workoutEl("div", "dish-info");
      info.appendChild(workoutEl("strong", null, row.date));
      info.appendChild(workoutEl("div", "dish-sub",
        "أفضل مجموعة أساسية: " + formatSetLine(row.best)));
      item.appendChild(info);
      list.appendChild(item);
    });
    listBox.appendChild(list);
  }
  section.style.display = "block";
  section.scrollIntoView({ behavior: "smooth" });
}
const woHistoryBackBtn = document.getElementById("wo-history-back-btn");
if (woHistoryBackBtn) woHistoryBackBtn.addEventListener("click", function () {
  document.getElementById("wo-history-section").style.display = "none";
});

// حارس الشذوذ: شيت تأكيدي، عمره ما يمنع الحفظ.
let woOutlierResolve = null;
function workoutConfirmOutlier(reason) {
  return new Promise(function (resolve) {
    const modal = document.getElementById("wo-outlier-modal");
    const text = document.getElementById("wo-outlier-text");
    if (!modal) { resolve(true); return; }
    if (text) text.textContent = reason + ". ده تنبيه بس، تقدر تحفظ زي ما هو.";
    woOutlierResolve = resolve;
    modal.style.display = "flex";
  });
}
function workoutCloseOutlier(answer) {
  const modal = document.getElementById("wo-outlier-modal");
  if (modal) modal.style.display = "none";
  if (woOutlierResolve) { const resolve = woOutlierResolve; woOutlierResolve = null; resolve(answer); }
}
const woOutlierConfirmBtn = document.getElementById("wo-outlier-confirm-btn");
const woOutlierCancelBtn = document.getElementById("wo-outlier-cancel-btn");
if (woOutlierConfirmBtn) woOutlierConfirmBtn.addEventListener("click", function () { workoutCloseOutlier(true); });
if (woOutlierCancelBtn) woOutlierCancelBtn.addEventListener("click", function () { workoutCloseOutlier(false); });

function initWorkoutMessageSettings() {
  const map = [
    ["wo-msg-pr", "pr"], ["wo-msg-outlier", "outlier"],
    ["wo-msg-pain-repeat", "painRepeat"], ["wo-msg-plateau", "plateau"],
    ["wo-msg-return", "returnMessage"], ["wo-msg-left-right", "leftRight"],
    ["wo-msg-alternatives", "alternatives"]
  ];
  const settings = loadWorkoutMessageSettings();
  map.forEach(function (pair) {
    const input = document.getElementById(pair[0]);
    if (!input) return;
    input.checked = settings[pair[1]] !== false;
    input.addEventListener("change", function () {
      const current = loadWorkoutMessageSettings();
      current[pair[1]] = input.checked;
      saveWorkoutMessageSettings(current);
      if (pair[1] === "alternatives" && typeof renderExercisePicker === "function" &&
          document.getElementById("wo-picker-modal").style.display !== "none") {
        renderExercisePicker();
      }
    });
  });
}
initWorkoutMessageSettings();

// ==========================================
// 11. جهد وملحوظات شد/وجع (Slice 3C B4) — سجل بيانات بس، مش تشخيص.
// ==========================================
// نفس عضلة في سجل وجع في 3 جلسات مسجلة متتالية (جلسات مؤرخة فيها مجموعات).
function workoutPainRepeatMuscle(sessions, sets, painLogs) {
  const sessionsWithSets = {};
  (sets || []).forEach(function (set) { sessionsWithSets[set.sessionId] = true; });
  const logged = (sessions || []).filter(function (s) {
    return workoutSessionIsDated(s) && sessionsWithSets[s.id];
  }).slice().sort(function (a, b) {
    return a.date < b.date ? -1 : (a.date > b.date ? 1 : a.id - b.id);
  });
  if (logged.length < 3) return null;
  const last3 = logged.slice(-3);
  const musclesBySession = last3.map(function (session) {
    const muscles = {};
    (painLogs || []).forEach(function (row) {
      if (row.sessionId === session.id && row.muscleGroup) muscles[row.muscleGroup] = true;
    });
    return muscles;
  });
  const common = Object.keys(musclesBySession[0]).filter(function (muscle) {
    return musclesBySession[1][muscle] && musclesBySession[2][muscle];
  });
  return common.length ? common[0] : null;
}
async function renderPainRepeatLine() {
  const line = document.getElementById("wo-pain-repeat-line");
  if (!line) return;
  if (!loadWorkoutMessageSettings().painRepeat || !db.painLogs) {
    line.style.display = "none"; return;
  }
  const recentSessions = await db.sessions.orderBy("date").reverse().limit(50).toArray();
  const loggedSessions = [];
  const loggedSets = [];
  for (const session of recentSessions) {
    if (!workoutSessionIsDated(session)) continue;
    const own = await db.sets.where("sessionId").equals(session.id).toArray();
    if (own.length) {
      loggedSessions.push(session);
      own.forEach(function (set) { loggedSets.push(set); });
      if (loggedSessions.length >= 3) break;
    }
  }
  const painRows = loggedSessions.length
    ? await db.painLogs.where("sessionId")
        .anyOf(loggedSessions.map(function (s) { return s.id; })).toArray() : [];
  const muscle = workoutPainRepeatMuscle(loggedSessions, loggedSets, painRows);
  if (!muscle) { line.style.display = "none"; return; }
  line.textContent = "سجّلت شد في " + muscle +
    " 3 جلسات متتالية — اعرضها على أخصائي لو مستمر. " +
    "ده سجل بيانات مش تشخيص. لو الوجع مستمر استشر أخصائي.";
  line.style.display = "block";
}
async function showPainCard() {
  const card = document.getElementById("wo-pain-card");
  if (!card || !woCurrentSessionId || !db.painLogs) return;
  const exercises = await db.exercises.toArray();
  const groups = [];
  exercises.forEach(function (e) {
    const group = (e.muscleGroup || "").trim();
    if (group && groups.indexOf(group) === -1) groups.push(group);
  });
  fillSelectOptions(document.getElementById("wo-pain-muscle"),
    groups.length ? groups : ["غير مصنّف"], groups[0] || "غير مصنّف");
  document.getElementById("wo-pain-note").value = "";
  card.style.display = "block";
  await renderPainRepeatLine();
}
function hidePainCard() {
  const card = document.getElementById("wo-pain-card");
  if (card) card.style.display = "none";
}
async function savePainLog() {
  if (!woCurrentSessionId || !db.painLogs) return;
  const session = await db.sessions.get(woCurrentSessionId);
  const row = {
    sessionId: woCurrentSessionId,
    muscleGroup: document.getElementById("wo-pain-muscle").value,
    level: Number(document.getElementById("wo-pain-level").value) || 1,
    note: document.getElementById("wo-pain-note").value.trim(),
    date: session && session.date ? session.date : workoutTodayString(),
    createdAt: Date.now()
  };
  await db.transaction("rw", db.painLogs, async function () {
    await db.painLogs.add(row);
  });
  hidePainCard();
  await renderPainRepeatLine();
  showFastToast("اتسجل. ده سجل بيانات مش تشخيص. لو الوجع مستمر استشر أخصائي.", false, null);
}
const woPainSaveBtn = document.getElementById("wo-pain-save-btn");
const woPainSkipBtn = document.getElementById("wo-pain-skip-btn");
if (woPainSaveBtn) woPainSaveBtn.addEventListener("click", savePainLog);
if (woPainSkipBtn) woPainSkipBtn.addEventListener("click", hidePainCard);

// ==========================================
// 12. ثبات ورسائل لطيفة (Slice 3C B5) — وصف بس، من غير نصيحة.
// ==========================================
function workoutPlateauLine(history) {
  if (!history || !history.comparable || history.rows.length < 3) return null;
  const last3 = history.rows.slice(0, 3).map(function (row) { return row.best; });
  const first = last3[0];
  const identical = last3.every(function (set) {
    return Number(set.weight) === Number(first.weight) &&
      workoutRepsTotal(set) === workoutRepsTotal(first) &&
      (set.repsRight || null) === (first.repsRight || null) &&
      (set.repsLeft || null) === (first.repsLeft || null);
  });
  return identical ? "نفس الأداء 3 جلسات" : null;
}
function workoutLeftRightLine(reference, sets, sessionsById) {
  if (!reference) return null;
  const recent = workoutComparableSets(reference, sets, sessionsById, null)
    .filter(function (set) {
      return set.repsRight !== null && set.repsRight !== undefined &&
        set.repsLeft !== null && set.repsLeft !== undefined;
    }).slice(0, 3);
  if (recent.length < 3) return null;
  if (!recent.every(function (set) { return Number(set.repsLeft) < Number(set.repsRight); })) {
    return null;
  }
  const diff = Number(recent[0].repsRight) - Number(recent[0].repsLeft);
  return "الشمال أقل من اليمين بـ " + diff + " تكرار";
}
function workoutHistoryInsightLines(history, sets, sessionsById) {
  const settings = loadWorkoutMessageSettings();
  const lines = [];
  if (settings.plateau) {
    const plateau = workoutPlateauLine(history);
    if (plateau) lines.push(plateau);
  }
  if (settings.leftRight) {
    const leftRight = workoutLeftRightLine(history.reference, sets, sessionsById);
    if (leftRight) lines.push(leftRight);
  }
  return lines;
}
// غياب 7 أيام أو أكثر قبل جلسة النهاردة، من آخر جلسة مؤرخة فيها مجموعات.
function workoutReturnGapDays(sessions, sets, todayStr, currentSessionId) {
  const sessionsWithSets = {};
  (sets || []).forEach(function (set) { sessionsWithSets[set.sessionId] = true; });
  let lastDate = null;
  (sessions || []).forEach(function (s) {
    if (!workoutSessionIsDated(s) || s.id === currentSessionId) return;
    if (!sessionsWithSets[s.id] || s.date >= todayStr) return;
    if (!lastDate || s.date > lastDate) lastDate = s.date;
  });
  return workoutGapFromLastDate(lastDate, todayStr);
}
function workoutGapFromLastDate(lastDate, todayStr) {
  if (!lastDate) return null;
  const gap = Math.round((new Date(todayStr) - new Date(lastDate)) / 86400000);
  return gap >= 7 ? gap : null;
}
async function maybeShowReturnMessage(sessionId) {
  const banner = document.getElementById("wo-return-banner");
  if (!banner) return;
  banner.style.display = "none";
  if (!loadWorkoutMessageSettings().returnMessage) return;
  const todayStr = workoutTodayString();
  const earlier = await db.sessions.where("date").below(todayStr).reverse()
    .limit(50).toArray();
  let lastDate = null;
  for (const session of earlier) {
    if (!workoutSessionIsDated(session) || session.id === sessionId) continue;
    const count = await db.sets.where("sessionId").equals(session.id).count();
    if (count > 0) { lastDate = session.date; break; }
  }
  const gap = workoutGapFromLastDate(lastDate, todayStr);
  if (gap === null) return;
  if (!workoutClaimMotivationalMessage(sessionId)) return;
  document.getElementById("wo-return-text").textContent = "رجعت بعد " + gap + " أيام.";
  banner.style.display = "block";
}
const woReturnDismissBtn = document.getElementById("wo-return-dismiss-btn");
if (woReturnDismissBtn) woReturnDismissBtn.addEventListener("click", function () {
  document.getElementById("wo-return-banner").style.display = "none";
});
// بدائل نفس العضلة: قائمة بس، من غير ترتيب أو كلام اقتراح.
function workoutSameMuscleExercises(exercise, exercises) {
  const group = exercise && (exercise.muscleGroup || "").trim();
  if (!group) return [];
  return (exercises || []).filter(function (other) {
    return other.id !== exercise.id && (other.muscleGroup || "").trim() === group;
  });
}
async function renderPickerAlternatives(exercise) {
  const box = document.getElementById("wo-picker-alternatives");
  if (!box) return;
  box.innerHTML = "";
  if (!loadWorkoutMessageSettings().alternatives) return;
  const others = workoutSameMuscleExercises(exercise, await db.exercises.toArray());
  box.appendChild(workoutEl("h3", "wo-group-title",
    "نفس العضلة (" + (exercise.muscleGroup || "").trim() + ")"));
  if (!others.length) {
    box.appendChild(workoutEl("p", "empty-msg", "مفيش تمارين تانية في نفس العضلة"));
    return;
  }
  const list = workoutEl("ul", "wo-list");
  others.forEach(function (other) { list.appendChild(pickerExerciseRow(other)); });
  box.appendChild(list);
  box.scrollIntoView({ behavior: "smooth" });
}

// ==========================================
// 13. تذكير أيام الجيم (Slice 3D C4) — جوه التطبيق بس، من غير إشعارات أو جدولة.
// ==========================================
// أيام الأسبوع بأرقام JavaScript: الأحد 0 لحد السبت 6. العرض من السبت للجمعة.
function normalizeGymDaySettings(raw) {
  const obj = (raw && typeof raw === "object") ? raw : {};
  const days = Array.isArray(obj.days)
    ? obj.days.map(Number).filter(function (d) { return d >= 0 && d <= 6; }) : [];
  return {
    days: days.filter(function (d, i) { return days.indexOf(d) === i; }),
    time: typeof obj.time === "string" ? obj.time.trim() : ""
  };
}
function loadGymDaySettings() {
  try {
    return normalizeGymDaySettings(JSON.parse(localStorage.getItem("gymDaysV1") || "null"));
  } catch (e) { return { days: [], time: "" }; }
}
function saveGymDaySettings(settings) {
  const normalized = normalizeGymDaySettings(settings);
  try { localStorage.setItem("gymDaysV1", JSON.stringify(normalized)); } catch (e) {}
  return normalized;
}
function gymDayShouldShow(settings, weekday, hasSessionToday, dismissedDate, todayStr) {
  const normalized = normalizeGymDaySettings(settings);
  if (normalized.days.indexOf(weekday) === -1) return false;
  if (hasSessionToday) return false;
  if (dismissedDate && dismissedDate === todayStr) return false;
  return true;
}
async function renderGymDayCard() {
  const card = document.getElementById("wo-gym-day-card");
  if (!card) return;
  const settings = loadGymDaySettings();
  const todayStr = workoutTodayString();
  let dismissed = null;
  try { dismissed = localStorage.getItem("gymDayDismissedDateV1"); } catch (e) {}
  let hasSessionToday = false;
  if (settings.days.indexOf(new Date().getDay()) !== -1) {
    const count = await db.sessions.where("date").equals(todayStr)
      .filter(function (s) { return s.legacyKey !== "legacy-log"; }).count();
    hasSessionToday = count > 0;
  }
  const show = gymDayShouldShow(settings, new Date().getDay(),
    hasSessionToday, dismissed, todayStr);
  if (show) {
    document.getElementById("wo-gym-day-text").textContent =
      "النهاردة يوم الجيم" + (settings.time ? " · الوقت المفضل: " + settings.time : "");
  }
  card.style.display = show ? "block" : "none";
}
function initGymDaySettingsUI() {
  const checks = document.querySelectorAll(".wo-gym-day-check");
  const timeInput = document.getElementById("wo-gym-day-time");
  const settings = loadGymDaySettings();
  checks.forEach(function (check) {
    check.checked = settings.days.indexOf(Number(check.value)) !== -1;
    check.addEventListener("change", function () {
      const days = [];
      checks.forEach(function (other) {
        if (other.checked) days.push(Number(other.value));
      });
      saveGymDaySettings({ days: days, time: timeInput ? timeInput.value : "" });
      renderGymDayCard();
    });
  });
  if (timeInput) {
    timeInput.value = settings.time;
    timeInput.addEventListener("change", function () {
      const current = loadGymDaySettings();
      current.time = timeInput.value;
      saveGymDaySettings(current);
      renderGymDayCard();
    });
  }
  const dismissBtn = document.getElementById("wo-gym-day-dismiss-btn");
  if (dismissBtn) dismissBtn.addEventListener("click", function () {
    try { localStorage.setItem("gymDayDismissedDateV1", workoutTodayString()); } catch (e) {}
    renderGymDayCard();
  });
  renderGymDayCard();
}
initGymDaySettingsUI();
