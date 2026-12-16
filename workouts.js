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
    notes: woExerciseNotes.value.trim()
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
}

initWorkoutScreens();
