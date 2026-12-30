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

// سطر الاسم الأصلي: الاسم الإنجليزي معزول الاتجاه عشان ترتيب الكلام ما يتلخبطش.
function originalNameLine(exercise) {
  const line = workoutEl("div", "dish-sub");
  line.appendChild(document.createTextNode("الاسم الأصلي: "));
  const bdi = document.createElement("bdi");
  bdi.setAttribute("dir", "ltr");
  bdi.className = "ltr-name";
  bdi.textContent = exercise && exercise.originalName ? exercise.originalName : "—";
  line.appendChild(bdi);
  return line;
}
// ملحوظات داخلية إنجليزية من ملف الاستيراد: ما تتعرضش للمستخدم (البيانات زي ما هي).
function isInternalNote(text) {
  const t = String(text || "").trim();
  return !!t && /[A-Za-z]/.test(t) && !/[\u0600-\u06FF]/.test(t);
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
      const item = workoutEl("li", "wo-row wo-library-card");
      const info = workoutEl("div", "dish-info");
      const titleLine = workoutEl("strong", null, exerciseDisplayName(exercise));
      const badge = workoutReviewBadge(exercise.confirmStatus);
      if (badge) titleLine.appendChild(badge);
      info.appendChild(titleLine);
      info.appendChild(originalNameLine(exercise));
      if (exercise.equipmentType) {
        info.appendChild(workoutEl("div", "dish-sub", exercise.equipmentType));
      }
      if (exercise.notes && !isInternalNote(exercise.notes)) {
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
  if (window.navLayerOpened) navLayerOpened("wo-exercise-form");
  woExerciseFormSection.scrollIntoView({ behavior: "smooth" });
  woExerciseOriginalName.focus();
}

function closeExerciseForm() {
  woEditingExerciseId = null;
  woExerciseFormSection.style.display = "none";
  if (window.navLayerClosed) navLayerClosed("wo-exercise-form");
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
  const templateDays = db.workoutDays ? await db.workoutDays.toArray() : [];
  const usedInTemplate = templateDays.some(function (day) {
    return (day.items || []).some(function (item) { return item.exerciseId === exercise.id; });
  });
  const allSessions = await db.sessions.toArray();
  const usedInPlan = allSessions.some(function (session) {
    return (session.plannedExerciseIds || []).indexOf(exercise.id) !== -1;
  });
  const allGyms = await db.gyms.toArray();
  const markedUnavailable = allGyms.some(function (gym) {
    return (gym.unavailableExerciseIds || []).indexOf(exercise.id) !== -1;
  });
  if (usedInTemplate || usedInPlan || markedUnavailable) {
    showFastToast("التمرين ده موجود في يوم تمرين أو جلسة أو متعلم مش متاح في جيم، فمش هيتمسح عشان قوائمك ما تبوظش", false, null);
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
  if (typeof renderWorkoutDays === "function") await renderWorkoutDays();
  // زرار «تخطي» وإعدادات الراحة لازم يتربطوا من أول فتح، مش بعد حفظ تمرين.
  initRestTimerUI();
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
// يقرر التعبئة: نفس الجيم كامل، جيم تاني كجم بس، بلطات جيم تاني مرجع
// فقط، والسجل السابق يتعبى كقيم قابلة للتعديل بعلامة واضحة (قرار المالك
// 2026-12-30) من غير ما يتحفظ إلا بضغطة حفظ.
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
  if (value > 0) return value;
  const fallback = Number(loadRestSettings().defaultTarget);
  return fallback > 0 ? fallback : REST_DEFAULT_TARGET_SECONDS;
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
    return { enabled: !saved || saved.enabled !== false, sound: !!(saved && saved.sound),
      defaultTarget: saved && Number(saved.defaultTarget) > 0 ? Number(saved.defaultTarget) : null };
  } catch (e) { return { enabled: true, sound: false }; }
}
function saveRestSettings(settings) {
  try { localStorage.setItem("restSettingsV1", JSON.stringify(settings)); } catch (e) {}
}
let woRestStartedAt = null, woRestExerciseId = null, woRestSetId = null, woRestInterval = null, woRestNotified = false;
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
function startRestTimer(exerciseId, setId) {
  if (!loadRestSettings().enabled) return;
  woRestStartedAt = Date.now(); woRestExerciseId = exerciseId;
  woRestSetId = setId || null; woRestNotified = false;
  const bar = document.getElementById("wo-rest-bar");
  const input = document.getElementById("wo-rest-target-input");
  if (input) input.value = restTargetFor(loadRestTargets(), exerciseId);
  if (bar) bar.style.display = "flex";
  document.body.classList.add("wo-rest-active");
  if (woRestInterval) clearInterval(woRestInterval);
  woRestInterval = setInterval(updateRestBar, 500);
  updateRestBar();
  requestWorkoutWakeLock();
}
function hideRestTimer() {
  woRestStartedAt = null;
  woRestExerciseId = null;
  woRestSetId = null;
  if (woRestInterval) clearInterval(woRestInterval);
  woRestInterval = null;
  const bar = document.getElementById("wo-rest-bar");
  if (bar) bar.style.display = "none";
  document.body.classList.remove("wo-rest-active");
}
// الراحة مربوطة بالمجموعة اللي بدأتها: لو المجموعة دي اتلغت (تراجع عن
// الحفظ أو مسح)، الراحة تتلغي معاها. مسح مجموعة أقدم ما يوقفش راحة
// مجموعة أحدث، والتراجع عن تعديل ما يوقفهاش لأن المجموعة لسه موجودة.
function hideRestTimerForSet(setId) {
  if (woRestStartedAt && setId && woRestSetId === setId) hideRestTimer();
}
let woRestUiBound = false;
function initRestTimerUI() {
  if (woRestUiBound) return;
  woRestUiBound = true;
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
  const defaultTargetInput = document.getElementById("wo-rest-default-target");
  if (defaultTargetInput) {
    const currentTarget = loadRestSettings().defaultTarget;
    defaultTargetInput.value = currentTarget || REST_DEFAULT_TARGET_SECONDS;
    defaultTargetInput.addEventListener("change", function () {
      const value = Number(defaultTargetInput.value);
      if (value > 0) {
        const cur = loadRestSettings(); cur.defaultTarget = value; saveRestSettings(cur);
        updateRestBar();
      }
    });
  }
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


// ===== مرحلة 2: قائمة جلسة واحدة + قوائم ⋯ =====
let woExpandedExerciseId = null;
let woExpandedSessionId = null;
let woHistoryReturnTo = "home";

function woCloseAllMenus(except) {
  document.querySelectorAll(".wo-menu").forEach(function (menu) {
    if (menu !== except) menu.style.display = "none";
  });
  document.querySelectorAll(".wo-menu-btn").forEach(function (btn) {
    btn.setAttribute("aria-expanded", "false");
  });
}
if (!document.body.dataset.woMenuBound) {
  document.body.dataset.woMenuBound = "1";
  document.addEventListener("click", function (event) {
    if (!event.target.closest(".wo-menu-wrap")) woCloseAllMenus(null);
  });
}

// قائمة ⋯: الأفعال الثانوية والخطرة بره الوش، والتراجع زي ما هو في الدوال نفسها.
function woMakeMenu(label, items) {
  const wrap = workoutEl("div", "wo-menu-wrap");
  const btn = workoutEl("button", "wo-menu-btn", "⋯");
  btn.type = "button";
  btn.setAttribute("aria-label", label);
  btn.setAttribute("aria-haspopup", "true");
  btn.setAttribute("aria-expanded", "false");
  const menu = workoutEl("div", "wo-menu");
  menu.style.display = "none";
  items.forEach(function (item) {
    const itemBtn = workoutEl("button",
      "wo-menu-item" + (item.danger ? " wo-menu-danger" : ""), item.text);
    itemBtn.type = "button";
    if (item.disabled) itemBtn.disabled = true;
    itemBtn.addEventListener("click", function (event) {
      event.stopPropagation();
      menu.style.display = "none";
      btn.setAttribute("aria-expanded", "false");
      item.action();
    });
    menu.appendChild(itemBtn);
  });
  btn.addEventListener("click", function (event) {
    event.stopPropagation();
    const willOpen = menu.style.display === "none";
    woCloseAllMenus(null);
    menu.style.display = willOpen ? "block" : "none";
    btn.setAttribute("aria-expanded", willOpen ? "true" : "false");
  });
  wrap.appendChild(btn);
  wrap.appendChild(menu);
  return wrap;
}

// المكتبة وأيام التمرين ما يظهروش تحت الجلسة أو شاشاتها الفرعية.
function woSetHomeSectionsVisible(visible) {
  ["wo-exercises-section", "wo-days-section"].forEach(function (id) {
    const section = document.getElementById(id);
    if (section) section.style.display = visible ? "block" : "none";
  });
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
    if (session.name && session.name.trim() && session.date && session.name.indexOf(session.date) === -1) subParts.push(session.date);
    if (session.gymId && gymsById[session.gymId]) subParts.push(gymsById[session.gymId].name);
    subParts.push(sessionSets.length === 0 ? "جلسة فاضية — لسه ما اتسجلش فيها مجموعات"
      : exerciseCount + " تمرين · " + sessionSets.length + " مجموعة");
    const duration = workoutDurationText(session.startedAt, session.endedAt);
    if (duration) subParts.push("المدة " + duration);
    info.appendChild(workoutEl("div", "dish-sub", subParts.join(" · ")));
    item.appendChild(info);
    item.appendChild(workoutEl("span", "more-chevron"));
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
  if (woExpandedSessionId !== sessionId) {
    woExpandedSessionId = sessionId;
    woExpandedExerciseId = null;
  }
  woSessionsSection.style.display = "none";
  const startSection = document.getElementById("wo-start-section");
  if (startSection) startSection.style.display = "none";
  const historySection = document.getElementById("wo-history-section");
  if (historySection) historySection.style.display = "none";
  woSetHomeSectionsVisible(false);
  woSessionPage.style.display = "block";
  if (typeof showTab === "function") showTab("workouts");
  if (window.navLayerOpened) navLayerOpened("wo-session");
  await renderSessionMetaLine();
  await renderSessionSets();
}

function closeSessionPage() {
  if (typeof hideBackupReminderCard === "function") hideBackupReminderCard();
  hideRestTimer();
  releaseWorkoutWakeLock();
  woCurrentSessionId = null;
  woSessionPage.style.display = "none";
  if (window.navLayerClosed) navLayerClosed("wo-session");
  const startSection = document.getElementById("wo-start-section");
  if (startSection) startSection.style.display = "none";
  woSetHomeSectionsVisible(true);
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
  await renderSessionSets();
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
    await renderSessionSets();
    await renderSessions();
    showFastToast("رجعت الجلسة مفتوحة", false, null);
  });
}

// قائمة واحدة للجلسة (مرحلة 2): المخطط والمسجل في مكان واحد،
// التمرين الحالي مفتوح والباقي سطور مقفولة، والأفعال الثانوية في ⋯.
async function renderSessionSets() {
  if (!woCurrentSessionId || !woSessionSets) return;
  await loadPlateConversionCache();
  const session = await db.sessions.get(woCurrentSessionId);
  if (!session) return;
  let sets = await db.sets.where("sessionId").equals(woCurrentSessionId).toArray();
  const allSessionSets = sets.slice().sort(function (a, b) { return a.id - b.id; });
  if (session.legacyKey === "legacy-log" &&
      typeof filterReviewSets === "function") {
    sets = filterReviewSets(sets, woLegacyReviewOnly);
  }
  const exercises = await db.exercises.toArray();
  const exercisesById = {};
  exercises.forEach(function (exercise) { exercisesById[exercise.id] = exercise; });
  const previousBySetId = {};
  allSessionSets.forEach(function (set, index) {
    previousBySetId[set.id] = index > 0 ? allSessionSets[index - 1] : null;
  });

  const planned = sessionPlannedIds(session);
  const skippedIds = sessionSkippedIds(session);
  const extraIds = sessionExtraIds(session);
  const gym = session.gymId ? await db.gyms.get(session.gymId) : null;
  const unavailableIds = gym && Array.isArray(gym.unavailableExerciseIds)
    ? gym.unavailableExerciseIds : [];
  const machines = await db.machines.toArray();
  const machinesById = {};
  machines.forEach(function (machine) { machinesById[machine.id] = machine; });
  const gyms = await db.gyms.toArray();
  const gymsById = {};
  gyms.forEach(function (row) { gymsById[row.id] = row; });
  const priorSets = planned.length
    ? await db.sets.where("exerciseId").anyOf(planned).toArray() : [];
  const sessionsById = await workoutSessionsByIdForSets(priorSets);
  sessionsById[session.id] = session;

  // ترتيب العرض: المخطط بترتيبه، وبعده أي تمرين مسجل مش في الخطة.
  const byExercise = {};
  sets.slice().sort(function (a, b) { return a.id - b.id; }).forEach(function (set) {
    if (!byExercise[set.exerciseId]) byExercise[set.exerciseId] = [];
    byExercise[set.exerciseId].push(set);
  });
  const order = planned.slice();
  Object.keys(byExercise).forEach(function (exerciseId) {
    const id = Number(exerciseId);
    if (order.indexOf(id) === -1) order.push(id);
  });

  const nextId = workoutDayNextExerciseId(session, allSessionSets, unavailableIds);
  if (woExpandedExerciseId === null || order.indexOf(woExpandedExerciseId) === -1) {
    woExpandedExerciseId = nextId !== null ? nextId : (order.length ? order[0] : null);
  }

  woSessionSets.innerHTML = "";
  const plannedBox = document.getElementById("wo-planned-exercises");
  if (plannedBox) plannedBox.innerHTML = "";
  if (typeof renderLegacyReviewFilter === "function") {
    renderLegacyReviewFilter();
  }

  if (!order.length) {
    woSessionSets.appendChild(workoutEl("p", "empty-msg",
      woLegacyReviewOnly
        ? "مفيش مجموعات محتاجة مراجعة"
        : "لسه مفيش تمارين في الجلسة دي، ضيف أول تمرين تحت"));
    await renderFinishSummary(session, allSessionSets, unavailableIds);
    await renderSessionMetaLine();
    return;
  }

  if (planned.length) {
    woSessionSets.appendChild(workoutEl("h3", "wo-group-title",
      session.dayId ? "تمارين اليوم" :
        "تمارين آخر جلسة (أسماء بس، سجّل كل مجموعة بنفسك)"));
  }

  let lastMuscle = null;
  order.forEach(function (exerciseId, index) {
    const exercise = exercisesById[exerciseId];
    const exerciseSets = (byExercise[exerciseId] || []).slice()
      .sort(function (a, b) { return (a.setNumber || 0) - (b.setNumber || 0); });
    const count = exerciseSets.length;
    const isPlanned = planned.indexOf(exerciseId) !== -1;
    const plannedIndex = planned.indexOf(exerciseId);
    const isSkipped = skippedIds.indexOf(exerciseId) !== -1;
    const isUnavailable = unavailableIds.indexOf(exerciseId) !== -1;
    const isExpanded = exerciseId === woExpandedExerciseId;

    if (planned.length) {
      const muscle = exercise
        ? ((exercise.muscleGroup || "").trim() || "من غير مجموعة") : null;
      if (muscle && muscle !== lastMuscle) {
        woSessionSets.appendChild(workoutEl("h3", "wo-group-title", muscle));
        lastMuscle = muscle;
      }
    }

    const card = workoutEl("div",
      "wo-exercise-card" + (isExpanded ? " wo-expanded" : ""));
    if ((isSkipped || isUnavailable) && count === 0) card.classList.add("wo-dimmed");

    const head = workoutEl("div", "wo-exercise-head");
    const info = workoutEl("div", "dish-info wo-exercise-info");
    info.setAttribute("role", "button");
    info.setAttribute("tabindex", "0");
    info.setAttribute("aria-expanded", isExpanded ? "true" : "false");
    const titleLine = workoutEl("strong", null,
      exercise ? exerciseDisplayName(exercise) : "تمرين محذوف");
    if (exercise) {
      const badge = workoutReviewBadge(exercise.confirmStatus);
      if (badge) titleLine.appendChild(badge);
    }
    if (exerciseId === nextId) {
      titleLine.appendChild(workoutEl("span", "badge wo-badge-next", "الجاي"));
    }
    if (extraIds.indexOf(exerciseId) !== -1) {
      titleLine.appendChild(workoutEl("span", "badge wo-badge-review", "إضافي"));
    }
    if (isSkipped && count === 0) {
      titleLine.appendChild(workoutEl("span", "badge wo-badge-review", "متخطي"));
    }
    if (isUnavailable && count === 0) {
      titleLine.appendChild(workoutEl("span", "badge wo-badge-review", "مش متاح هنا"));
    }
    info.appendChild(titleLine);
    const subParts = [count === 0 ? "لسه ما اتسجلش" : count + " مجموعة"];
    if (isPlanned) {
      subParts.push(workoutLastTimeAtGymText(exerciseId, priorSets, sessionsById,
        machinesById, gymsById, session));
    }
    info.appendChild(workoutEl("div", "dish-sub", subParts.join(" · ")));
    const toggleExpanded = function () {
      woExpandedExerciseId = isExpanded ? null : exerciseId;
      renderSessionSets();
    };
    info.addEventListener("click", toggleExpanded);
    info.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggleExpanded();
      }
    });
    head.appendChild(info);
    head.appendChild(workoutEl("span", "wo-expand-chevron",
      isExpanded ? "▾" : "▸"));

    const menuItems = [];
    if (exercise) {
      menuItems.push({ text: "تاريخ التمرين", action: function () {
        openExerciseHistory(exercise);
      } });
    }
    if (session.dayId && isPlanned && count === 0) {
      menuItems.push({
        text: isSkipped ? "رجّع التخطي" : "تخطي التمرين",
        action: function () {
          woExpandedExerciseId = null;
          if (isSkipped) unskipSessionExercise(exerciseId);
          else skipSessionExercise(exerciseId);
        }
      });
      menuItems.push({
        text: isUnavailable ? "رجّعه متاح هنا" : "مش متاح هنا",
        action: function () {
          woExpandedExerciseId = null;
          if (isUnavailable) returnUnavailableExercise(exerciseId);
          else markExerciseUnavailableHere(exerciseId);
        }
      });
    }
    if (session.dayId && isPlanned) {
      menuItems.push({
        text: "حرّك لفوق",
        disabled: plannedIndex === 0,
        action: function () { moveSessionPlannedExercise(plannedIndex, -1); }
      });
      menuItems.push({
        text: "حرّك لتحت",
        disabled: plannedIndex === planned.length - 1,
        action: function () { moveSessionPlannedExercise(plannedIndex, 1); }
      });
    }
    if (count > 0) {
      menuItems.push({
        text: "مسح التمرين من الجلسة",
        danger: true,
        action: function () {
          woExpandedExerciseId = null;
          deleteExerciseFromSession(exercise, exerciseSets);
        }
      });
    }
    if (menuItems.length) {
      head.appendChild(woMakeMenu("قائمة التمرين", menuItems));
    }
    card.appendChild(head);

    if (isExpanded) {
      const body = workoutEl("div", "wo-exercise-body");
      if (count > 0) {
        const list = workoutEl("ul", "wo-list wo-set-list");
        exerciseSets.forEach(function (set) {
          const item = workoutEl("li", "wo-row wo-set-row");
          const setInfo = workoutEl("div", "dish-info");
          const line = workoutEl("span", null,
            "مجموعة " + (set.setNumber || "—") + ": " + formatSetLine(set) +
            workoutConversionSuffix(set));
          setInfo.appendChild(line);
          const badge = workoutReviewBadge(set.reviewStatus);
          if (badge) setInfo.appendChild(badge);
          const restText = actualRestText(previousBySetId[set.id], set);
          setInfo.appendChild(workoutEl("div", "dish-sub",
            "اتسجلت: " + workoutTimeText(set.loggedAt) +
            (restText ? " · " + restText : "")));
          if (set.notes && !isInternalNote(set.notes)) {
            setInfo.appendChild(workoutEl("div", "dish-sub", set.notes));
          }
          item.appendChild(setInfo);
          item.appendChild(workoutEl("span", "more-chevron"));
          item.style.cursor = "pointer";
          item.setAttribute("role", "button");
          item.setAttribute("tabindex", "0");
          item.setAttribute("aria-label", "تعديل المجموعة");
          const openEditor = function () { openFullSetEditor(set, exercise); };
          item.addEventListener("click", openEditor);
          item.addEventListener("keydown", function (event) {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              openEditor();
            }
          });
          list.appendChild(item);
        });
        body.appendChild(list);
      }

      const actions = workoutEl("div", "wo-set-actions");
      if (count > 0) {
        const sameBtn = workoutEl("button", "secondary-btn wo-same-btn",
          "نفس اللي فاتت ✓");
        sameBtn.type = "button";
        sameBtn.addEventListener("click", function () {
          woExpandedExerciseId = exerciseId;
          copyLastSetInSession(exerciseSets[exerciseSets.length - 1]);
        });
        actions.appendChild(sameBtn);
      }
      const addBtn = workoutEl("button", "wo-add-set-btn",
        count > 0 ? "+ مجموعة مختلفة" : "+ سجّل مجموعة");
      addBtn.type = "button";
      addBtn.addEventListener("click", function () {
        if (exercise) openSetSheet(exercise, null);
      });
      actions.appendChild(addBtn);
      body.appendChild(actions);
      card.appendChild(body);
    }

    woSessionSets.appendChild(card);
  });

  await renderFinishSummary(session, allSessionSets, unavailableIds);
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

// جلسة حرة: النهاردة + آخر جيم مستخدم، وتفتح منتقي التمارين على طول.
async function startFreeWorkoutSession() {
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
      legacyKey: "",
      dayId: null,
      plannedExerciseIds: [],
      skippedExerciseIds: [],
      extraExerciseIds: []
    });
  });
  await refreshWorkoutCountsLine();
  await openSessionPage(sessionId);
  requestWorkoutWakeLock();
  await maybeShowReturnMessage(sessionId);
  await openExercisePicker("session");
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
      dayId: null,
      plannedExerciseIds: plannedExerciseIdsFromSets(lastSets),
      skippedExerciseIds: [],
      extraExerciseIds: []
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
  // إعادة ترقيم مجموعات نفس التمرين في نفس الجلسة بعد المسح (1،2،3…)
  // عشان ما تفضلش فجوة في الأرقام. «سجل سابق» سجل مراجعة: ما نرقمش فيه.
  const session = copy.sessionId ? await db.sessions.get(copy.sessionId) : null;
  const isLegacy = session && session.legacyKey === "legacy-log";
  const siblings = isLegacy ? [] : (await db.sets.where("sessionId").equals(copy.sessionId)
    .filter(function (s) { return s.exerciseId === copy.exerciseId; }).toArray())
    .sort(function (a, b) {
      return ((a.setNumber || 0) - (b.setNumber || 0)) ||
        ((a.playOrder || 0) - (b.playOrder || 0)) || (a.id - b.id);
    });
  const originalNumbers = siblings.map(function (s) {
    return { id: s.id, setNumber: s.setNumber };
  });
  await db.transaction("rw", db.sets, async function () {
    await db.sets.delete(copy.id);
    let next = 1;
    for (const sibling of siblings) {
      if (sibling.id === copy.id) continue;
      if (sibling.setNumber !== next) {
        await db.sets.update(sibling.id, { setNumber: next });
      }
      next++;
    }
  });
  // مسح المجموعة اللي بدأت الراحة يلغي الراحة معاها.
  hideRestTimerForSet(copy.id);
  await renderSessionSets();
  await refreshWorkoutCountsLine();
  showFastToast("تم مسح المجموعة", true, null, async function () {
    await db.transaction("rw", db.sets, async function () {
      await db.sets.add(copy);
      // التراجع يرجع الترقيم الأصلي بالحرف.
      for (const original of originalNumbers) {
        if (original.id !== copy.id) {
          await db.sets.update(original.id, { setNumber: original.setNumber });
        }
      }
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
  // مسح التمرين كله من الجلسة يلغي الراحة لو كانت بدأت من مجموعة فيه.
  for (const set of copies) hideRestTimerForSet(set.id);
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
  startRestTimer(savedSet.exerciseId, savedSet.id);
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
          // التراجع عن حفظ مجموعة جديدة يلغي راحتها معاها.
          hideRestTimerForSet(savedSet.id);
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
  woNewSessionBtn.addEventListener("click", function () {
    openWorkoutStartScreen();
  });
}
const woStartFromLastBtn = document.getElementById("wo-start-from-last-btn");
if (woStartFromLastBtn) woStartFromLastBtn.addEventListener("click", startFromLastSession);
if (woSessionBackBtn) woSessionBackBtn.addEventListener("click", function () {
  if (window.navRequestClose) navRequestClose("wo-session", closeSessionPage); else closeSessionPage();
});
const woSessionMenuBtn = document.getElementById("wo-session-menu-btn");
const woSessionMenu = document.getElementById("wo-session-menu");
if (woSessionMenuBtn && woSessionMenu) {
  woSessionMenuBtn.addEventListener("click", function (event) {
    event.stopPropagation();
    const willOpen = woSessionMenu.style.display === "none";
    woCloseAllMenus(null);
    woSessionMenu.style.display = willOpen ? "block" : "none";
    woSessionMenuBtn.setAttribute("aria-expanded", willOpen ? "true" : "false");
  });
}
if (woDeleteSessionBtn) woDeleteSessionBtn.addEventListener("click", function () {
  woCloseAllMenus(null);
  deleteCurrentSession();
});
if (woEndSessionBtn) woEndSessionBtn.addEventListener("click", function () {
  woCloseAllMenus(null);
  endCurrentSession();
});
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
      startFreeWorkoutSession();
    }
  }, true);
}
const woQaWorkoutBtn = document.getElementById("qa-workout-btn");
if (woQaWorkoutBtn) {
  woQaWorkoutBtn.addEventListener("click", function () {
    if (typeof closeQuickAdd === "function") closeQuickAdd();
    if (typeof showTab === "function") showTab("workouts");
    startFreeWorkoutSession();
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
let woPickerMode = "session"; // session | template | extra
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

async function openExercisePicker(mode) {
  woPickerMode = mode === "template" || mode === "extra" ? mode : "session";
  woPickerSearch.value = "";
  woPickerAddBox.style.display = "none";
  fillSelectOptions(woPickerNewEquipment, WORKOUT_EQUIPMENT_TYPES, WORKOUT_EQUIPMENT_TYPES[3]);
  woPickerModal.style.display = "flex";
  if (window.navLayerOpened) navLayerOpened("wo-picker");
  woPickerCache = await loadExercisePickerData();
  await renderExercisePicker();
  woPickerSearch.focus();
}

function closeExercisePicker() {
  woPickerModal.style.display = "none";
  if (window.navLayerClosed) navLayerClosed("wo-picker");
}

function pickerExerciseRow(exercise) {
  const item = workoutEl("li", "wo-row");
  const info = workoutEl("div", "dish-info");
  const titleLine = workoutEl("strong", null, exerciseDisplayName(exercise));
  const badge = workoutReviewBadge(exercise.confirmStatus);
  if (badge) titleLine.appendChild(badge);
  info.appendChild(titleLine);
  info.appendChild(originalNameLine(exercise));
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
    if (woPickerMode === "template") {
      addExerciseToWorkoutDay(exercise);
    } else if (woPickerMode === "extra" && typeof addExtraExerciseToSession === "function") {
      addExtraExerciseToSession(exercise);
    } else {
      openSetSheet(exercise, null);
    }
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

  if (query && woPickerMode !== "template") {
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
  const created = Object.assign({}, data, { id: exerciseId });
  if (woPickerMode === "extra" && typeof addExtraExerciseToSession === "function") {
    addExtraExerciseToSession(created);
  } else {
    openSetSheet(created, null);
  }
}

if (woAddExerciseToSessionBtn) {
  woAddExerciseToSessionBtn.addEventListener("click", async function () {
    const session = woCurrentSessionId ? await db.sessions.get(woCurrentSessionId) : null;
    openExercisePicker(session && session.dayId ? "extra" : "session");
  });
}
if (woPickerClose) woPickerClose.addEventListener("click", function () {
  if (window.navRequestClose) navRequestClose("wo-picker", closeExercisePicker); else closeExercisePicker();
});
if (woPickerBackdrop) woPickerBackdrop.addEventListener("click", function () {
  if (window.navRequestClose) navRequestClose("wo-picker", closeExercisePicker); else closeExercisePicker();
});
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

// Steppers كبيرة لوضع الجيم: الخطوة حسب الوحدة، والكتابة اليدوية متاحة.
document.querySelectorAll(".gym-step-btn").forEach(function (btn) {
  btn.addEventListener("click", function () {
    const input = document.getElementById(btn.dataset.stepTarget);
    if (!input) return;
    const dir = Number(btn.dataset.stepDir) || 1;
    let step = 1;
    if (input.id === "wo-set-weight") {
      const unit = woSetUnit ? String(woSetUnit.value || "") : "";
      if (unit.indexOf("بلط") !== -1 || unit === "plates") step = 1;
      else if (unit.indexOf("كجم") !== -1 || unit === "kg") step = 2.5;
      else step = 0.5;
    }
    const current = parseFloat(input.value);
    const next = (isFinite(current) ? current : 0) + dir * step;
    input.value = String(Math.round(next * 100) / 100);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    if (navigator.vibrate) { try { navigator.vibrate(10); } catch (e) {} }
  });
});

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
  const prefillNumbers = choice.mode === "editing" || choice.mode === "same" ||
    choice.mode === "other-kg" || choice.mode === "legacy";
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
      headline = "من سجل سابق: " + formatSetLine(reference) +
        " — الخانات متعبية منه، عدّلها لو محتاج ودوس حفظ";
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
  updateSetTypeBtn();
  const setDetails = document.getElementById("wo-set-details");
  if (setDetails) setDetails.open = false;
  woExpandedExerciseId = exercise.id;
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
  woSetSaveBtn.textContent = editingSet ? "حفظ التعديل" : "حفظ المجموعة";
  woSetModal.style.display = "flex";
  if (window.navLayerOpened) navLayerOpened("wo-set");
  woSetWeight.focus();
}

function closeSetSheet() {
  woSetModal.style.display = "none";
  woSetSheetExercise = null;
  woSetSheetEditingSet = null;
  if (window.navLayerClosed) navLayerClosed("wo-set");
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
  const sheetExercise = woSetSheetExercise;
  const values = readSetFormValues("wo-set-");
  if (values.weight === null && values.repsBoth === null &&
      values.repsRight === null && values.repsLeft === null) {
    showFastToast("اكتب الوزن أو العدات الأول، المجموعة الفاضية ما بتتحفظش", false, null);
    return;
  }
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
  const currentSession = await db.sessions.get(woCurrentSessionId);
  const stayInSheet = !!(currentSession && currentSession.dayId &&
    typeof loadSetSheetReturnToList === "function" && !loadSetSheetReturnToList());
  closeSetSheet();
  await renderSessionSets();
  await refreshWorkoutCountsLine();
  showSetSavedToast(Object.assign({}, data, { id: newId }), null, prText);
  startRestTimer(data.exerciseId, newId);
  if (stayInSheet) await openSetSheet(sheetExercise, null);
}

if (woSetMode) {
  woSetMode.addEventListener("change", function () {
    toggleRepsRows(woSetMode.value, woSetRepsBothRow, woSetRepsSidesRow);
  });
}
if (woSetClose) woSetClose.addEventListener("click", function () {
  if (window.navRequestClose) navRequestClose("wo-set", closeSetSheet); else closeSetSheet();
});
if (woSetBackdrop) woSetBackdrop.addEventListener("click", function () {
  if (window.navRequestClose) navRequestClose("wo-set", closeSetSheet); else closeSetSheet();
});
if (woSetSaveBtn) woSetSaveBtn.addEventListener("click", saveSetSheet);
// نوع المجموعة تبديل صغير واحد: أساسية ← إحماء ← للفشل، بدل 3 اختيارات ظاهرة.
const WO_SET_TYPE_ORDER = ["working", "warmup", "failure"];
function updateSetTypeBtn() {
  const btn = document.getElementById("wo-set-type-btn");
  if (!btn) return;
  const labels = { working: "أساسية", warmup: "إحماء", failure: "للفشل" };
  btn.textContent = (labels[woSetSheetType] || "أساسية") + " ▾";
  btn.classList.toggle("wo-chip-active", woSetSheetType !== "working");
}
const woSetTypeBtn = document.getElementById("wo-set-type-btn");
if (woSetTypeBtn) {
  woSetTypeBtn.addEventListener("click", function () {
    const at = WO_SET_TYPE_ORDER.indexOf(woSetSheetType);
    woSetSheetType = WO_SET_TYPE_ORDER[(at + 1) % WO_SET_TYPE_ORDER.length];
    updateSetTypeBtn();
  });
}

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
  woSetHomeSectionsVisible(false);
  woSetEditorPage.style.display = "block";
  if (window.navLayerOpened) navLayerOpened("wo-full-editor");
  window.scrollTo(0, 0);
}

function closeFullSetEditor() {
  woFullEditingSet = null;
  woSetEditorPage.style.display = "none";
  if (window.navLayerClosed) navLayerClosed("wo-full-editor");
  woSetHomeSectionsVisible(false);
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
if (woSetEditorBackBtn) woSetEditorBackBtn.addEventListener("click", function () {
  if (window.navRequestClose) navRequestClose("wo-full-editor", closeFullSetEditor); else closeFullSetEditor();
});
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
  woHistoryReturnTo = woSessionPage && woSessionPage.style.display !== "none"
    ? "session" : "home";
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
  woSessionsSection.style.display = "none";
  woSessionPage.style.display = "none";
  woSetHomeSectionsVisible(false);
  section.style.display = "block";
  if (window.navLayerOpened) navLayerOpened("wo-history");
  window.scrollTo(0, 0);
}
function closeExerciseHistory() {
  const section = document.getElementById("wo-history-section");
  if (section) section.style.display = "none";
  if (window.navLayerClosed) navLayerClosed("wo-history");
  if (woHistoryReturnTo === "session" && woCurrentSessionId) {
    woSetHomeSectionsVisible(false);
    woSessionPage.style.display = "block";
    renderSessionSets();
  } else {
    woSetHomeSectionsVisible(true);
    woSessionsSection.style.display = "block";
    renderSessions();
  }
}
const woHistoryBackBtn = document.getElementById("wo-history-back-btn");
if (woHistoryBackBtn) woHistoryBackBtn.addEventListener("click", function () {
  if (window.navRequestClose) navRequestClose("wo-history", closeExerciseHistory);
  else closeExerciseHistory();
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
  if (window.navLayerOpened) navLayerOpened("wo-outlier");
  });
}
function workoutCloseOutlier(answer) {
  const modal = document.getElementById("wo-outlier-modal");
  if (modal) modal.style.display = "none";
  if (window.navLayerClosed) navLayerClosed("wo-outlier");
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
    // الدالة بتتنادى تاني بعد المزامنة/الاسترجاع؛ اربط مرة واحدة بس.
    if (input.dataset.bound) return;
    input.dataset.bound = "1";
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
    // الدالة بتتنادى تاني بعد المزامنة/الاسترجاع؛ اربط مرة واحدة بس.
    if (check.dataset.bound) return;
    check.dataset.bound = "1";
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
    if (!timeInput.dataset.bound) {
      timeInput.dataset.bound = "1";
      timeInput.addEventListener("change", function () {
        const current = loadGymDaySettings();
        current.time = timeInput.value;
        saveGymDaySettings(current);
        renderGymDayCard();
      });
    }
  }
  const dismissBtn = document.getElementById("wo-gym-day-dismiss-btn");
  if (dismissBtn && !dismissBtn.dataset.bound) {
    dismissBtn.dataset.bound = "1";
    dismissBtn.addEventListener("click", function () {
      try { localStorage.setItem("gymDayDismissedDateV1", workoutTodayString()); } catch (e) {}
      renderGymDayCard();
    });
  }
  renderGymDayCard();
}
initGymDaySettingsUI();

// ==========================================
// 14. أيام التمرين والقوالب (Slice 5 D2)
// القوالب قوائم المالك وترتيبه؛ التطبيق ما بيقترحش تمرين أو ترتيب أو يوم.
// ==========================================
const woDaysList = document.getElementById("wo-days-list");
const woNewSplitName = document.getElementById("wo-new-split-name");
const woCreateSplitBtn = document.getElementById("wo-create-split-btn");
const woDayEditor = document.getElementById("wo-day-editor");
const woDayEditorTitle = document.getElementById("wo-day-editor-title");
const woDayNameInput = document.getElementById("wo-day-name");
const woDayRenameBtn = document.getElementById("wo-day-rename-btn");
const woDayItemsBox = document.getElementById("wo-day-items");
const woDayAddExerciseBtn = document.getElementById("wo-day-add-exercise-btn");
const woDayDeleteBtn = document.getElementById("wo-day-delete-btn");
const woDayEditorCloseBtn = document.getElementById("wo-day-editor-close-btn");

let woEditingDayId = null;

function workoutDayItems(day) {
  return day && Array.isArray(day.items) ? day.items : [];
}

function sortWorkoutDays(days) {
  return (days || []).slice().sort(function (a, b) {
    const orderA = a.sortOrder || 0;
    const orderB = b.sortOrder || 0;
    if (orderA !== orderB) return orderA - orderB;
    return (a.id || 0) - (b.id || 0);
  });
}

async function renderWorkoutDays() {
  if (!woDaysList || !db.splits || !db.workoutDays) return;
  const splits = sortWorkoutDays(await db.splits.toArray());
  const days = sortWorkoutDays(await db.workoutDays.toArray());
  const exercises = await db.exercises.toArray();
  const exercisesById = {};
  exercises.forEach(function (exercise) { exercisesById[exercise.id] = exercise; });

  woDaysList.innerHTML = "";
  if (!splits.length) {
    woDaysList.appendChild(workoutEl("p", "empty-msg", "لسه مفيش أنظمة تمرين"));
  }

  splits.forEach(function (split) {
    woDaysList.appendChild(workoutEl("h3", "wo-group-title", split.name));

    const renameRow = workoutEl("div", null);
    renameRow.style.display = "flex";
    renameRow.style.gap = "8px";
    renameRow.style.alignItems = "end";
    const renameLabel = workoutEl("label", null, "اسم النظام");
    renameLabel.style.flex = "1";
    const renameInput = document.createElement("input");
    renameInput.type = "text";
    renameInput.value = split.name || "";
    renameLabel.appendChild(renameInput);
    const renameBtn = workoutEl("button", "edit-btn", "حفظ الاسم");
    renameBtn.type = "button";
    renameBtn.addEventListener("click", function () {
      renameWorkoutSplit(split.id, renameInput.value);
    });
    renameRow.appendChild(renameLabel);
    renameRow.appendChild(renameBtn);
    woDaysList.appendChild(renameRow);

    const splitDays = days.filter(function (day) { return day.splitId === split.id; });
    if (!splitDays.length) {
      woDaysList.appendChild(workoutEl("p", "empty-msg", "لسه مفيش أيام في النظام ده"));
    }
    const list = workoutEl("ul", "wo-list");
    splitDays.forEach(function (day) {
      const item = workoutEl("li", "wo-row");
      const info = workoutEl("div", "dish-info");
      info.appendChild(workoutEl("strong", null, day.name));
      info.appendChild(workoutEl("div", "dish-sub",
        workoutDayItems(day).length + " تمرين"));
      item.appendChild(info);
      const editBtn = workoutEl("button", "edit-btn", "تعديل اليوم");
      editBtn.type = "button";
      editBtn.addEventListener("click", function () { openWorkoutDayEditor(day.id); });
      item.appendChild(editBtn);
      list.appendChild(item);
    });
    woDaysList.appendChild(list);

    const createRow = workoutEl("div", null);
    createRow.style.display = "flex";
    createRow.style.gap = "8px";
    createRow.style.alignItems = "end";
    createRow.style.marginTop = "8px";
    const createLabel = workoutEl("label", null, "يوم جديد في " + split.name);
    createLabel.style.flex = "1";
    const createInput = document.createElement("input");
    createInput.type = "text";
    createInput.placeholder = "اسم اليوم";
    createLabel.appendChild(createInput);
    const createBtn = workoutEl("button", "secondary-btn", "+ إنشاء يوم");
    createBtn.type = "button";
    createBtn.style.width = "auto";
    createBtn.addEventListener("click", function () {
      createWorkoutDay(split.id, createInput.value);
    });
    createRow.appendChild(createLabel);
    createRow.appendChild(createBtn);
    woDaysList.appendChild(createRow);
  });

  await renderWorkoutDayEditor(exercisesById);
}

async function openWorkoutDayEditor(dayId) {
  woEditingDayId = dayId;
  if (window.navLayerOpened) navLayerOpened("wo-day-editor");
  await renderWorkoutDays();
  if (woDayEditor) woDayEditor.scrollIntoView({ behavior: "smooth" });
}

function closeWorkoutDayEditor() {
  woEditingDayId = null;
  if (woDayEditor) woDayEditor.style.display = "none";
  if (window.navLayerClosed) navLayerClosed("wo-day-editor");
}

async function renderWorkoutDayEditor(exercisesById) {
  if (!woDayEditor || !woDayItemsBox) return;
  if (!woEditingDayId) {
    woDayEditor.style.display = "none";
    return;
  }
  const day = await db.workoutDays.get(woEditingDayId);
  if (!day) {
    closeWorkoutDayEditor();
    return;
  }
  const split = await db.splits.get(day.splitId);
  woDayEditor.style.display = "block";
  woDayEditorTitle.textContent = "تعديل يوم: " + day.name +
    (split ? " (" + split.name + ")" : "");
  if (document.activeElement !== woDayNameInput) {
    woDayNameInput.value = day.name || "";
  }

  woDayItemsBox.innerHTML = "";
  const items = workoutDayItems(day);
  if (!items.length) {
    woDayItemsBox.appendChild(workoutEl("p", "empty-msg",
      "اليوم ده لسه فاضي، ضيف تمارين من مكتبتك"));
    return;
  }

  let lastMuscle = null;
  items.forEach(function (item, index) {
    const exercise = exercisesById[item.exerciseId];
    const muscle = exercise ? ((exercise.muscleGroup || "").trim() || "من غير مجموعة") : null;
    if (muscle && muscle !== lastMuscle) {
      woDayItemsBox.appendChild(workoutEl("h3", "wo-group-title", muscle));
      lastMuscle = muscle;
    }
    const row = workoutEl("div", "wo-row");
    row.style.flexWrap = "wrap";
    const info = workoutEl("div", "dish-info");
    info.style.flex = "1 1 220px";
    info.style.minWidth = "0";
    info.appendChild(workoutEl("strong", null,
      exercise ? exerciseDisplayName(exercise) : "تمرين مش موجود في المكتبة"));
    if (exercise) info.appendChild(originalNameLine(exercise));
    else info.appendChild(workoutEl("div", "dish-sub",
      "تقدر تشيله من اليوم، ومفيش بيانات اتمسحت"));
    row.appendChild(info);

    const actions = workoutEl("div", "dish-actions");
    actions.style.flexWrap = "wrap";
    const upBtn = workoutEl("button", "edit-btn", "▲");
    upBtn.type = "button";
    upBtn.setAttribute("aria-label", "حرّك لفوق");
    upBtn.disabled = index === 0;
    upBtn.addEventListener("click", function () { moveWorkoutDayItem(index, -1); });
    const downBtn = workoutEl("button", "edit-btn", "▼");
    downBtn.type = "button";
    downBtn.setAttribute("aria-label", "حرّك لتحت");
    downBtn.disabled = index === items.length - 1;
    downBtn.addEventListener("click", function () { moveWorkoutDayItem(index, 1); });
    const removeBtn = workoutEl("button", "delete-btn", "شيل");
    removeBtn.type = "button";
    removeBtn.addEventListener("click", function () { removeWorkoutDayItem(index); });
    actions.appendChild(upBtn);
    actions.appendChild(downBtn);
    actions.appendChild(removeBtn);
    row.appendChild(actions);
    woDayItemsBox.appendChild(row);
  });
}

async function createWorkoutSplit() {
  const name = woNewSplitName ? woNewSplitName.value.trim() : "";
  if (!name) {
    showFastToast("اكتب اسم النظام الأول", false, null);
    if (woNewSplitName) woNewSplitName.focus();
    return;
  }
  const splits = await db.splits.toArray();
  const duplicate = findDuplicateWorkoutName(name, null, splits, ["name"]);
  if (duplicate) {
    showFastToast("في نظام بنفس الاسم: " + duplicate.name, false, null);
    return;
  }
  const nextOrder = splits.reduce(function (max, split) {
    return Math.max(max, split.sortOrder || 0);
  }, 0) + 1;
  await db.transaction("rw", db.splits, async function () {
    await db.splits.add({ name: name, sortOrder: nextOrder });
  });
  if (woNewSplitName) woNewSplitName.value = "";
  await renderWorkoutDays();
  showFastToast("اتعمل النظام", false, null);
}

async function renameWorkoutSplit(splitId, rawName) {
  const name = String(rawName || "").trim();
  if (!name) {
    showFastToast("اكتب اسم النظام الأول", false, null);
    return;
  }
  const splits = await db.splits.toArray();
  const duplicate = findDuplicateWorkoutName(name, splitId, splits, ["name"]);
  if (duplicate) {
    showFastToast("في نظام بنفس الاسم: " + duplicate.name, false, null);
    return;
  }
  await db.transaction("rw", db.splits, async function () {
    await db.splits.update(splitId, { name: name });
  });
  await renderWorkoutDays();
  showFastToast("اتحفظ اسم النظام", false, null);
}

async function createWorkoutDay(splitId, rawName) {
  const name = String(rawName || "").trim();
  if (!name) {
    showFastToast("اكتب اسم اليوم الأول", false, null);
    return;
  }
  const days = await db.workoutDays.where("splitId").equals(splitId).toArray();
  const duplicate = findDuplicateWorkoutName(name, null, days, ["name"]);
  if (duplicate) {
    showFastToast("في يوم بنفس الاسم في النظام ده: " + duplicate.name, false, null);
    return;
  }
  const nextOrder = days.reduce(function (max, day) {
    return Math.max(max, day.sortOrder || 0);
  }, 0) + 1;
  let dayId = null;
  await db.transaction("rw", db.workoutDays, async function () {
    dayId = await db.workoutDays.add({
      name: name,
      splitId: splitId,
      sortOrder: nextOrder,
      items: []
    });
  });
  woEditingDayId = dayId;
  await renderWorkoutDays();
  showFastToast("اتعمل اليوم", false, null);
}

async function renameWorkoutDay() {
  if (!woEditingDayId) return;
  const name = woDayNameInput.value.trim();
  if (!name) {
    showFastToast("اكتب اسم اليوم الأول", false, null);
    woDayNameInput.focus();
    return;
  }
  const day = await db.workoutDays.get(woEditingDayId);
  if (!day) return;
  const days = await db.workoutDays.where("splitId").equals(day.splitId).toArray();
  const duplicate = findDuplicateWorkoutName(name, day.id, days, ["name"]);
  if (duplicate) {
    showFastToast("في يوم بنفس الاسم في النظام ده: " + duplicate.name, false, null);
    return;
  }
  await db.transaction("rw", db.workoutDays, async function () {
    await db.workoutDays.update(day.id, { name: name });
  });
  await renderWorkoutDays();
  showFastToast("اتحفظ اسم اليوم", false, null);
}

async function addExerciseToWorkoutDay(exercise) {
  if (!woEditingDayId || !exercise) return;
  const day = await db.workoutDays.get(woEditingDayId);
  if (!day) return;
  const items = workoutDayItems(day).slice();
  if (items.some(function (item) { return item.exerciseId === exercise.id; })) {
    showFastToast("التمرين ده موجود في اليوم ده أصلًا", false, null);
    return;
  }
  items.push({ exerciseId: exercise.id });
  await db.transaction("rw", db.workoutDays, async function () {
    await db.workoutDays.update(day.id, { items: items });
  });
  await renderWorkoutDays();
  showFastToast("اتضاف التمرين لليوم", false, null);
}

async function moveWorkoutDayItem(index, direction) {
  if (!woEditingDayId) return;
  const day = await db.workoutDays.get(woEditingDayId);
  if (!day) return;
  const items = workoutDayItems(day).slice();
  const target = index + direction;
  if (target < 0 || target >= items.length) return;
  const moved = items[index];
  items[index] = items[target];
  items[target] = moved;
  await db.transaction("rw", db.workoutDays, async function () {
    await db.workoutDays.update(day.id, { items: items });
  });
  await renderWorkoutDays();
}

async function removeWorkoutDayItem(index) {
  if (!woEditingDayId) return;
  const day = await db.workoutDays.get(woEditingDayId);
  if (!day) return;
  const items = workoutDayItems(day).slice();
  if (index < 0 || index >= items.length) return;
  const removed = items.splice(index, 1)[0];
  await db.transaction("rw", db.workoutDays, async function () {
    await db.workoutDays.update(day.id, { items: items });
  });
  await renderWorkoutDays();
  showFastToast("اتشال التمرين من اليوم", true, null, async function () {
    const current = await db.workoutDays.get(day.id);
    if (!current) return;
    const restored = workoutDayItems(current).slice();
    if (!restored.some(function (item) { return item.exerciseId === removed.exerciseId; })) {
      restored.splice(Math.min(index, restored.length), 0, removed);
      await db.transaction("rw", db.workoutDays, async function () {
        await db.workoutDays.update(day.id, { items: restored });
      });
    }
    await renderWorkoutDays();
    showFastToast("رجع التمرين لليوم", false, null);
  });
}

async function deleteWorkoutDay() {
  if (!woEditingDayId) return;
  const day = await db.workoutDays.get(woEditingDayId);
  if (!day) return;
  const copy = Object.assign({}, day, { items: workoutDayItems(day).slice() });
  await db.transaction("rw", db.workoutDays, async function () {
    await db.workoutDays.delete(day.id);
  });
  closeWorkoutDayEditor();
  await renderWorkoutDays();
  showFastToast("اتمسح اليوم", true, null, async function () {
    const existing = await db.workoutDays.get(copy.id);
    if (!existing) {
      await db.transaction("rw", db.workoutDays, async function () {
        await db.workoutDays.add(copy);
      });
    }
    woEditingDayId = copy.id;
    await renderWorkoutDays();
    showFastToast("رجع اليوم", false, null);
  });
}

if (woCreateSplitBtn) woCreateSplitBtn.addEventListener("click", createWorkoutSplit);
if (woDayRenameBtn) woDayRenameBtn.addEventListener("click", renameWorkoutDay);
if (woDayAddExerciseBtn) {
  woDayAddExerciseBtn.addEventListener("click", function () {
    openExercisePicker("template");
  });
}
if (woDayDeleteBtn) woDayDeleteBtn.addEventListener("click", deleteWorkoutDay);
if (woDayEditorCloseBtn) {
  woDayEditorCloseBtn.addEventListener("click", function () {
    if (window.navRequestClose) navRequestClose("wo-day-editor", closeWorkoutDayEditor); else closeWorkoutDayEditor();
  });
}

// ==========================================
// 15. بدء جلسة من يوم تمرين (Slice 5 D3)
// اختيار المالك بس؛ آخر اختيار محفوظ للراحة ومش اقتراح.
// ==========================================
const woStartSection = document.getElementById("wo-start-section");
const woStartBackBtn = document.getElementById("wo-start-back-btn");
const woStartGym = document.getElementById("wo-start-gym");
const woStartSystems = document.getElementById("wo-start-systems");
const woStartDays = document.getElementById("wo-start-days");
const woStartDayBtn = document.getElementById("wo-start-day-btn");
const woStartFreeBtn = document.getElementById("wo-start-free-btn");
const woStartLastBtn = document.getElementById("wo-start-last-btn");
const woFreeSessionBtn = document.getElementById("wo-free-session-btn");

let woSelectedSplitId = null;
let woSelectedDayId = null;

function loadWorkoutDayChoice() {
  try {
    const parsed = JSON.parse(localStorage.getItem("workoutDayLastChoiceV1") || "null");
    if (!parsed || typeof parsed !== "object") return null;
    return {
      splitId: parsed.splitId ? Number(parsed.splitId) : null,
      dayId: parsed.dayId ? Number(parsed.dayId) : null
    };
  } catch (e) {
    return null;
  }
}

function saveWorkoutDayChoice(choice) {
  const normalized = {
    splitId: choice && choice.splitId ? Number(choice.splitId) : null,
    dayId: choice && choice.dayId ? Number(choice.dayId) : null
  };
  try {
    localStorage.setItem("workoutDayLastChoiceV1", JSON.stringify(normalized));
  } catch (e) {}
  return normalized;
}

function workoutDayMuscleSummary(day, exercisesById) {
  const groups = [];
  workoutDayItems(day).forEach(function (item) {
    const exercise = exercisesById[item.exerciseId];
    if (!exercise) return;
    const group = (exercise.muscleGroup || "").trim() || "من غير مجموعة";
    if (groups.indexOf(group) === -1) groups.push(group);
  });
  return groups.length ? groups.join(" · ") : "—";
}

function workoutDayLastSession(dayId, sessions) {
  const matches = (sessions || []).filter(function (session) {
    return session.dayId === dayId && session.date &&
      session.legacyKey !== "legacy-log";
  });
  return matches.length ? sortWorkoutSessions(matches)[0] : null;
}

function workoutDayLastTimeText(dayId, sessions, todayStr) {
  const last = workoutDayLastSession(dayId, sessions);
  if (!last) return "آخر مرة: —";
  const today = todayStr || workoutTodayString();
  const diff = Math.round(
    (new Date(today + "T00:00:00") - new Date(last.date + "T00:00:00")) / 86400000);
  if (diff === 0) return "آخر مرة: النهاردة";
  if (diff === 1) return "آخر مرة: من يوم";
  if (diff > 1) return "آخر مرة: من " + diff + " أيام";
  return "آخر مرة: " + last.date;
}

async function openWorkoutStartScreen() {
  if (!woStartSection) return;
  if (typeof workoutSeedPromise !== "undefined") {
    try { await workoutSeedPromise; } catch (e) {}
  }
  const choice = loadWorkoutDayChoice();
  if (choice) {
    woSelectedSplitId = choice.splitId;
    woSelectedDayId = choice.dayId;
  }
  woSessionsSection.style.display = "none";
  woSessionPage.style.display = "none";
  woSetHomeSectionsVisible(false);
  woStartSection.style.display = "block";
  if (typeof showTab === "function") showTab("workouts");
  if (window.navLayerOpened) navLayerOpened("wo-start");
  await renderWorkoutStartScreen();
  woStartSection.scrollIntoView({ behavior: "smooth" });
}

function closeWorkoutStartScreen() {
  if (woStartSection) woStartSection.style.display = "none";
  if (window.navLayerClosed) navLayerClosed("wo-start");
  woSetHomeSectionsVisible(true);
  woSessionsSection.style.display = "block";
  renderSessions();
}

async function renderWorkoutStartScreen() {
  if (!woStartSystems || !woStartDays || !db.splits || !db.workoutDays) return;
  const splits = sortWorkoutDays(await db.splits.toArray());
  const days = sortWorkoutDays(await db.workoutDays.toArray());
  const exercises = await db.exercises.toArray();
  const exercisesById = {};
  exercises.forEach(function (exercise) { exercisesById[exercise.id] = exercise; });
  const sessions = await db.sessions.toArray();
  const gyms = await db.gyms.toArray();

  if (woStartGym) {
    const currentGym = woStartGym.value || (loadLastWorkoutGymId() || "");
    const options = [["", "من غير جيم"]].concat(gyms.map(function (gym) {
      return [String(gym.id), gym.name];
    }));
    fillSelectOptions(woStartGym, options, String(currentGym));
    if (!gyms.some(function (gym) { return String(gym.id) === woStartGym.value; })) {
      woStartGym.value = "";
    }
  }

  if (!splits.some(function (split) { return split.id === woSelectedSplitId; })) {
    woSelectedSplitId = splits.length ? splits[0].id : null;
  }
  const splitDays = days.filter(function (day) {
    return day.splitId === woSelectedSplitId;
  });
  if (!splitDays.some(function (day) { return day.id === woSelectedDayId; })) {
    woSelectedDayId = splitDays.length ? splitDays[0].id : null;
  }

  woStartSystems.innerHTML = "";
  if (!splits.length) {
    woStartSystems.appendChild(workoutEl("p", "empty-msg",
      "لسه مفيش أنظمة، اعمل نظام من «أيام التمرين» تحت"));
  }
  splits.forEach(function (split) {
    const btn = workoutEl("button",
      "secondary-btn" + (split.id === woSelectedSplitId ? " wo-chip-active" : ""),
      split.name);
    btn.type = "button";
    btn.style.width = "auto";
    btn.style.flex = "1";
    btn.addEventListener("click", async function () {
      woSelectedSplitId = split.id;
      const firstDay = days.find(function (day) { return day.splitId === split.id; });
      woSelectedDayId = firstDay ? firstDay.id : null;
      await renderWorkoutStartScreen();
    });
    woStartSystems.appendChild(btn);
  });

  woStartDays.innerHTML = "";
  if (!splitDays.length) {
    woStartDays.appendChild(workoutEl("p", "empty-msg",
      "لسه مفيش أيام في النظام ده"));
  }
  splitDays.forEach(function (day) {
    const card = workoutEl("button",
      "secondary-btn wo-day-card" + (day.id === woSelectedDayId ? " wo-chip-active" : ""));
    card.type = "button";
    card.style.width = "100%";
    card.style.marginTop = "8px";
    card.style.textAlign = "start";
    const title = workoutEl("strong", null, day.name);
    const summary = workoutEl("div", "dish-sub",
      workoutDayItems(day).length + " تمرين · " +
      workoutDayMuscleSummary(day, exercisesById));
    summary.style.color = "inherit";
    summary.style.opacity = "0.85";
    const last = workoutEl("div", "dish-sub",
      workoutDayLastTimeText(day.id, sessions));
    last.style.color = "inherit";
    last.style.opacity = "0.85";
    card.appendChild(title);
    card.appendChild(summary);
    card.appendChild(last);
    card.addEventListener("click", async function () {
      woSelectedDayId = day.id;
      await startWorkoutDaySession();
    });
    woStartDays.appendChild(card);
  });

  // مفيش زرار بدء منفصل: ضغطة على كارت اليوم تبدأ الجلسة على طول.
}

async function startWorkoutDaySession() {
  if (!woSelectedDayId) return;
  const day = await db.workoutDays.get(woSelectedDayId);
  if (!day) {
    showFastToast("اليوم ده مش موجود، اختار يوم تاني", false, null);
    await renderWorkoutStartScreen();
    return;
  }
  const gymId = woStartGym && woStartGym.value ? Number(woStartGym.value) : null;
  const startedAt = Date.now();
  let sessionId = null;
  await db.transaction("rw", db.sessions, async function () {
    sessionId = await db.sessions.add({
      date: workoutLocalDateString(startedAt),
      startedAt: startedAt,
      endedAt: null,
      gymId: gymId,
      name: day.name,
      notes: "",
      legacyKey: "",
      dayId: day.id,
      plannedExerciseIds: workoutDayItems(day).map(function (item) {
        return item.exerciseId;
      }),
      skippedExerciseIds: [],
      extraExerciseIds: []
    });
  });
  saveWorkoutDayChoice({ splitId: day.splitId, dayId: day.id });
  saveLastWorkoutGymId(gymId);
  await refreshWorkoutCountsLine();
  await openSessionPage(sessionId);
  requestWorkoutWakeLock();
  await maybeShowReturnMessage(sessionId);
}

if (woStartBackBtn) woStartBackBtn.addEventListener("click", function () {
  if (window.navRequestClose) navRequestClose("wo-start", closeWorkoutStartScreen); else closeWorkoutStartScreen();
});
if (woStartDayBtn) woStartDayBtn.addEventListener("click", startWorkoutDaySession);
if (woStartFreeBtn) woStartFreeBtn.addEventListener("click", startFreeWorkoutSession);
if (woStartLastBtn) woStartLastBtn.addEventListener("click", startFromLastSession);
if (woFreeSessionBtn) woFreeSessionBtn.addEventListener("click", startFreeWorkoutSession);

// ==========================================
// 16. قائمة تمارين اليوم داخل الجلسة (Slice 5 D4)
// تغييرات الجلسة ما بتلمسش القالب إلا بموافقة صريحة في سؤال الإنهاء.
// ==========================================
function sessionPlannedIds(session) {
  return session && Array.isArray(session.plannedExerciseIds)
    ? session.plannedExerciseIds : [];
}
function sessionSkippedIds(session) {
  return session && Array.isArray(session.skippedExerciseIds)
    ? session.skippedExerciseIds : [];
}
function sessionExtraIds(session) {
  return session && Array.isArray(session.extraExerciseIds)
    ? session.extraExerciseIds : [];
}

function workoutDayNextExerciseId(session, sessionSets, unavailableIds) {
  const done = new Set((sessionSets || []).map(function (set) { return set.exerciseId; }));
  const skipped = sessionSkippedIds(session);
  const unavailable = unavailableIds || [];
  const next = sessionPlannedIds(session).find(function (exerciseId) {
    return !done.has(exerciseId) && skipped.indexOf(exerciseId) === -1 &&
      unavailable.indexOf(exerciseId) === -1;
  });
  return next === undefined ? null : next;
}

function workoutSessionDaySummary(session, sessionSets, unavailableIds) {
  const planned = sessionPlannedIds(session);
  const doneIds = new Set((sessionSets || []).map(function (set) { return set.exerciseId; }));
  const skipped = sessionSkippedIds(session);
  const unavailable = unavailableIds || [];
  return {
    done: planned.filter(function (id) { return doneIds.has(id); }).length,
    skipped: planned.filter(function (id) {
      return !doneIds.has(id) &&
        (skipped.indexOf(id) !== -1 || unavailable.indexOf(id) !== -1);
    }).length,
    extra: sessionExtraIds(session).length
  };
}

// اللي هيتكتب في القالب لو المالك وافق: ترتيب الجلسة من غير الإضافي والمتخطي.
function proposedWorkoutDayItems(session, sessionSets, unavailableIds) {
  const doneIds = new Set((sessionSets || []).map(function (set) { return set.exerciseId; }));
  const skipped = sessionSkippedIds(session);
  const extra = sessionExtraIds(session);
  const unavailable = unavailableIds || [];
  return sessionPlannedIds(session).filter(function (exerciseId) {
    if (extra.indexOf(exerciseId) !== -1) return false;
    if (!doneIds.has(exerciseId) &&
        (skipped.indexOf(exerciseId) !== -1 || unavailable.indexOf(exerciseId) !== -1)) {
      return false;
    }
    return true;
  }).map(function (exerciseId) { return { exerciseId: exerciseId }; });
}

function workoutLastTimeAtGymText(exerciseId, sets, sessionsById, machinesById, gymsById, currentSession) {
  if (!currentSession || !currentSession.gymId) return "آخر مرة في نفس الجيم: —";
  const prior = (sets || []).filter(function (set) {
    if (set.exerciseId !== exerciseId || set.sessionId === currentSession.id) return false;
    const session = sessionsById ? sessionsById[set.sessionId] : null;
    if (!session || !session.date || session.legacyKey === "legacy-log") return false;
    if (currentSession.date && session.date > currentSession.date) return false;
    if (currentSession.date && session.date === currentSession.date) {
      return !!(session.startedAt && currentSession.startedAt &&
        session.startedAt < currentSession.startedAt);
    }
    return true;
  });
  const choice = chooseSetPrefill(prior, sessionsById, machinesById, currentSession);
  if (choice.mode !== "same" || !choice.source) return "آخر مرة في نفس الجيم: —";
  return "آخر مرة في نفس الجيم: " + formatSetLine(choice.source) + " (" +
    workoutGymNameForSet(choice.source, sessionsById, machinesById, gymsById) + ")";
}

async function updateCurrentSessionFields(fields) {
  if (!woCurrentSessionId) return null;
  await db.transaction("rw", db.sessions, async function () {
    await db.sessions.update(woCurrentSessionId, fields);
  });
  await renderSessionSets();
  return db.sessions.get(woCurrentSessionId);
}

async function moveSessionPlannedExercise(index, direction) {
  const session = woCurrentSessionId ? await db.sessions.get(woCurrentSessionId) : null;
  if (!session) return;
  const planned = sessionPlannedIds(session).slice();
  const target = index + direction;
  if (target < 0 || target >= planned.length) return;
  const moved = planned[index];
  planned[index] = planned[target];
  planned[target] = moved;
  await updateCurrentSessionFields({ plannedExerciseIds: planned });
}

async function skipSessionExercise(exerciseId) {
  const session = woCurrentSessionId ? await db.sessions.get(woCurrentSessionId) : null;
  if (!session) return;
  const skipped = sessionSkippedIds(session).slice();
  if (skipped.indexOf(exerciseId) === -1) skipped.push(exerciseId);
  await updateCurrentSessionFields({ skippedExerciseIds: skipped });
  showFastToast("اتخطى التمرين في الجلسة دي بس", true, null, async function () {
    await unskipSessionExercise(exerciseId, true);
  });
}

async function unskipSessionExercise(exerciseId, fromUndo) {
  const session = woCurrentSessionId ? await db.sessions.get(woCurrentSessionId) : null;
  if (!session) return;
  const skipped = sessionSkippedIds(session).filter(function (id) {
    return id !== exerciseId;
  });
  await updateCurrentSessionFields({ skippedExerciseIds: skipped });
  if (fromUndo) showFastToast("رجع التمرين في قائمة الجلسة", false, null);
}

async function markExerciseUnavailableHere(exerciseId) {
  const session = woCurrentSessionId ? await db.sessions.get(woCurrentSessionId) : null;
  if (!session) return;
  if (!session.gymId) {
    showFastToast("اختار الجيم الأول من فوق عشان نحفظ إنه مش متاح هنا", false, null);
    return;
  }
  const gym = await db.gyms.get(session.gymId);
  if (!gym) return;
  const unavailable = Array.isArray(gym.unavailableExerciseIds)
    ? gym.unavailableExerciseIds.slice() : [];
  const wasUnavailable = unavailable.indexOf(exerciseId) !== -1;
  if (!wasUnavailable) unavailable.push(exerciseId);
  const skipped = sessionSkippedIds(session).slice();
  if (skipped.indexOf(exerciseId) === -1) skipped.push(exerciseId);

  await db.transaction("rw", [db.gyms, db.sessions], async function () {
    await db.gyms.update(gym.id, { unavailableExerciseIds: unavailable });
    await db.sessions.update(session.id, { skippedExerciseIds: skipped });
  });
  await renderSessionSets();
  showFastToast("اتعلم مش متاح في الجيم ده", true, null, async function () {
    const currentGym = await db.gyms.get(gym.id);
    const currentSession = await db.sessions.get(session.id);
    if (!currentGym || !currentSession) return;
    const restoredUnavailable = wasUnavailable
      ? (currentGym.unavailableExerciseIds || [])
      : (currentGym.unavailableExerciseIds || []).filter(function (id) {
          return id !== exerciseId;
        });
    const restoredSkipped = sessionSkippedIds(currentSession).filter(function (id) {
      return id !== exerciseId;
    });
    await db.transaction("rw", [db.gyms, db.sessions], async function () {
      await db.gyms.update(gym.id, { unavailableExerciseIds: restoredUnavailable });
      await db.sessions.update(session.id, { skippedExerciseIds: restoredSkipped });
    });
    await renderSessionSets();
    showFastToast("رجع التمرين متاح في الجيم ده", false, null);
  });
}

async function returnUnavailableExercise(exerciseId) {
  const session = woCurrentSessionId ? await db.sessions.get(woCurrentSessionId) : null;
  if (!session || !session.gymId) return;
  const gym = await db.gyms.get(session.gymId);
  if (!gym) return;
  const unavailable = (gym.unavailableExerciseIds || []).filter(function (id) {
    return id !== exerciseId;
  });
  const skipped = sessionSkippedIds(session).filter(function (id) {
    return id !== exerciseId;
  });
  await db.transaction("rw", [db.gyms, db.sessions], async function () {
    await db.gyms.update(gym.id, { unavailableExerciseIds: unavailable });
    await db.sessions.update(session.id, { skippedExerciseIds: skipped });
  });
  await renderSessionSets();
  showFastToast("رجع التمرين متاح في الجيم ده", false, null);
}

async function addExtraExerciseToSession(exercise) {
  const session = woCurrentSessionId ? await db.sessions.get(woCurrentSessionId) : null;
  if (!session || !exercise) return;
  const planned = sessionPlannedIds(session).slice();
  if (planned.indexOf(exercise.id) !== -1) {
    showFastToast("التمرين ده موجود في قائمة الجلسة أصلًا", false, null);
    openSetSheet(exercise, null);
    return;
  }
  planned.push(exercise.id);
  const extra = sessionExtraIds(session).slice();
  if (extra.indexOf(exercise.id) === -1) extra.push(exercise.id);
  const skipped = sessionSkippedIds(session).filter(function (id) {
    return id !== exercise.id;
  });
  woExpandedExerciseId = exercise.id;
  await updateCurrentSessionFields({
    plannedExerciseIds: planned,
    extraExerciseIds: extra,
    skippedExerciseIds: skipped
  });
  openSetSheet(exercise, null);
}

let woFinishQuestionDismissedSessionId = null;

async function renderFinishSummary(session, sessionSets, unavailableIds) {
  const box = document.getElementById("wo-finish-summary");
  if (!box) return;
  if (!session || !session.dayId || !session.endedAt) {
    box.style.display = "none";
    box.innerHTML = "";
    return;
  }
  const summary = workoutSessionDaySummary(session, sessionSets, unavailableIds);
  box.innerHTML = "";
  box.style.display = "block";
  box.appendChild(workoutEl("strong", null, "ملخص الجلسة"));
  box.appendChild(workoutEl("div", "dish-sub",
    "اتعمل: " + summary.done + " · اتخطى: " + summary.skipped +
    " · إضافي: " + summary.extra));

  if (woFinishQuestionDismissedSessionId === session.id) return;
  const day = db.workoutDays ? await db.workoutDays.get(session.dayId) : null;
  if (!day) return;
  const proposed = proposedWorkoutDayItems(session, sessionSets, unavailableIds);
  const currentIds = workoutDayItems(day).map(function (item) { return item.exerciseId; });
  const proposedIds = proposed.map(function (item) { return item.exerciseId; });
  if (JSON.stringify(currentIds) === JSON.stringify(proposedIds)) return;

  box.appendChild(workoutEl("p", "dish-sub",
    "تحدّث اليوم بالتغييرات؟ التحديث هيحفظ ترتيب الجلسة ويشيل المتخطي من اليوم، ومش هيضيف الإضافي. لو سيبته، اليوم يفضل زي ما هو."));
  const updateBtn = workoutEl("button", null, "حدّث اليوم");
  updateBtn.type = "button";
  updateBtn.style.marginTop = "8px";
  updateBtn.addEventListener("click", async function () {
    await db.transaction("rw", db.workoutDays, async function () {
      await db.workoutDays.update(day.id, { items: proposed });
    });
    woFinishQuestionDismissedSessionId = session.id;
    await renderWorkoutDays();
    await renderSessionSets();
    showFastToast("اتحدث اليوم بموافقتك", false, null);
  });
  const leaveBtn = workoutEl("button", "secondary-btn", "سيب اليوم زي ما هو");
  leaveBtn.type = "button";
  leaveBtn.style.width = "100%";
  leaveBtn.style.marginTop = "8px";
  leaveBtn.addEventListener("click", function () {
    woFinishQuestionDismissedSessionId = session.id;
    renderSessionSets();
  });
  box.appendChild(updateBtn);
  box.appendChild(leaveBtn);
}

function loadSetSheetReturnToList() {
  try {
    return localStorage.getItem("setSheetReturnToListV1") !== "0";
  } catch (e) {
    return true;
  }
}

function saveSetSheetReturnToList(value) {
  const normalized = value !== false;
  try {
    localStorage.setItem("setSheetReturnToListV1", normalized ? "1" : "0");
  } catch (e) {}
  return normalized;
}

function initSetSheetReturnSetting() {
  const input = document.getElementById("wo-set-return-to-list");
  if (!input) return;
  input.checked = loadSetSheetReturnToList();
  if (!input.dataset.bound) {
    input.dataset.bound = "1";
    input.addEventListener("change", function () {
      saveSetSheetReturnToList(input.checked);
    });
  }
}
initSetSheetReturnSetting();
