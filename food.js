// food.js — أقسام الأكل، الأطباق، بناء الوجبات، وسجل اليوم والأسبوع

// ==========================================
// 1. التنقل الداخلي في تاب الأكل
// ==========================================
const subnavMealsBtn = document.getElementById("subnav-meals-btn");
const subnavWeeklyBtn = document.getElementById("subnav-weekly-btn");
const subnavDishesBtn = document.getElementById("subnav-dishes-btn");
const foodMealsView = document.getElementById("food-meals-view");
const foodWeeklyView = document.getElementById("food-weekly-view");
const foodDishesView = document.getElementById("food-dishes-view");

function switchFoodSubView(view) {
  subnavMealsBtn.classList.toggle("active", view === "meals");
  subnavWeeklyBtn.classList.toggle("active", view === "weekly");
  subnavDishesBtn.classList.toggle("active", view === "dishes");

  foodMealsView.style.display = (view === "meals") ? "block" : "none";
  foodWeeklyView.style.display = (view === "weekly") ? "block" : "none";
  foodDishesView.style.display = (view === "dishes") ? "block" : "none";

  if (view === "weekly") {
    showWeeklyView();
  }
}

subnavMealsBtn.addEventListener("click", function () {
  switchFoodSubView("meals");
});

subnavWeeklyBtn.addEventListener("click", function () {
  switchFoodSubView("weekly");
});

subnavDishesBtn.addEventListener("click", function () {
  switchFoodSubView("dishes");
});

// ==========================================
// 2. إدارة الأقسام
// ==========================================
const categoryForm = document.getElementById("category-form");
const categoryNameInput = document.getElementById("category-name");
const categoryListEl = document.getElementById("category-list");

async function updateCategoryDropdown(categories) {
  const currentVal = dishCategorySelect.value;
  dishCategorySelect.innerHTML = '<option value="">اختر القسم...</option>';
  for (const c of categories) {
    const opt = document.createElement("option");
    opt.value = c.id;
    opt.textContent = c.name;
    dishCategorySelect.appendChild(opt);
  }
  dishCategorySelect.value = currentVal;
}

async function showCategories() {
  const all = await db.categories.toArray();
  all.sort(function (a, b) {
    return a.name.localeCompare(b.name, "ar");
  });

  await updateCategoryDropdown(all);

  categoryListEl.innerHTML = "";
  for (const c of all) {
    const li = document.createElement("li");

    const span = document.createElement("span");
    span.textContent = c.name;

    const del = document.createElement("button");
    del.type = "button";
    del.className = "delete-btn";
    del.textContent = "مسح";
    del.addEventListener("click", async function () {
      const used = await db.dishes.where("categoryId").equals(c.id).count();
      if (used > 0) {
        alert("القسم ده فيه أطباق، امسح الأطباق أو انقلها الأول");
        return;
      }
      if (confirm("تمسح القسم ده؟\n" + c.name)) {
        await db.categories.delete(c.id);
        await showCategories();
        await showDishes();
      }
    });

    li.appendChild(span);
    li.appendChild(del);
    categoryListEl.appendChild(li);
  }
}

categoryForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  const name = categoryNameInput.value.trim();
  if (!name) return;

  const all = await db.categories.toArray();
  const exists = all.some(function (c) {
    return c.name.toLowerCase() === name.toLowerCase();
  });
  if (exists) {
    alert("القسم ده موجود بالفعل");
    return;
  }

  await db.categories.add({ name: name });
  categoryNameInput.value = "";
  await showCategories();
});

// ==========================================
// 3. إدارة الأطباق
// ==========================================
const dishForm = document.getElementById("dish-form");
const dishNameInput = document.getElementById("dish-name");
const dishCategorySelect = document.getElementById("dish-category");
const dishUnitSelect = document.getElementById("dish-unit");
const dishCustomUnitLabel = document.getElementById("dish-custom-unit-label");
const dishCustomUnitInput = document.getElementById("dish-custom-unit");
const dishCaloriesInput = document.getElementById("dish-calories");
const dishSugarInput = document.getElementById("dish-sugar");
const dishSodiumInput = document.getElementById("dish-sodium");
const dishReliabilitySelect = document.getElementById("dish-reliability");
const dishSubmitBtn = document.getElementById("dish-submit-btn");
const dishCancelBtn = document.getElementById("dish-cancel-btn");
const dishSearchInput = document.getElementById("dish-search");
const dishListEl = document.getElementById("dish-list");

let editingDishId = null;

const STANDARD_UNITS = [
  "طبق وسط",
  "طبق صغير",
  "طبق كبير",
  "رغيف",
  "نص رغيف",
  "قطعة",
  "معلقة",
  "كوباية",
  "واحدة"
];

dishUnitSelect.addEventListener("change", function () {
  if (dishUnitSelect.value === "__custom__") {
    dishCustomUnitLabel.style.display = "block";
    dishCustomUnitInput.focus();
  } else {
    dishCustomUnitLabel.style.display = "none";
    dishCustomUnitInput.value = "";
  }
});

function resetDishForm() {
  dishForm.reset();
  editingDishId = null;
  dishCustomUnitLabel.style.display = "none";
  dishCustomUnitInput.value = "";
  dishSubmitBtn.textContent = "إضافة طبق";
  dishCancelBtn.style.display = "none";
}

dishCancelBtn.addEventListener("click", function () {
  resetDishForm();
});

async function showDishes() {
  const dishes = await db.dishes.toArray();
  const categories = await db.categories.toArray();
  const catMap = {};
  for (const c of categories) {
    catMap[c.id] = c.name;
  }

  const filterText = dishSearchInput.value.trim().toLowerCase();
  let filtered = dishes;
  if (filterText) {
    filtered = dishes.filter(function (d) {
      return d.name && d.name.toLowerCase().includes(filterText);
    });
  }

  filtered.sort(function (a, b) {
    return a.name.localeCompare(b.name, "ar");
  });

  dishListEl.innerHTML = "";

  if (dishes.length === 0) {
    const emptyLi = document.createElement("li");
    emptyLi.className = "empty-msg";
    emptyLi.textContent = "لسه ما ضفتش أي أطباق";
    dishListEl.appendChild(emptyLi);
  } else if (filtered.length === 0) {
    const emptyLi = document.createElement("li");
    emptyLi.className = "empty-msg";
    emptyLi.textContent = "مفيش أطباق تطابق بحثك";
    dishListEl.appendChild(emptyLi);
  } else {
    for (const d of filtered) {
      const li = document.createElement("li");

      const info = document.createElement("div");
      info.className = "dish-info";

      const title = document.createElement("strong");
      title.textContent = d.name;
      info.appendChild(title);

      const sub = document.createElement("div");
      sub.className = "dish-sub";

      const catName = catMap[d.categoryId] || "بدون قسم";
      const relText = (d.reliability === "confirmed") ? "مؤكد" : "تقديري";

      let calText = (d.calories !== null && d.calories !== undefined && d.calories !== "")
        ? d.calories + " سعر"
        : "بدون سعرات";

      let desc = "القسم: " + catName;
      desc += " | طبقي: " + (d.unit || "طبق وسط");
      desc += " (" + calText + " - " + relText + ")";

      if (d.sugar !== null && d.sugar !== undefined && d.sugar !== "") {
        desc += " | سكر: " + d.sugar + " جم";
      }
      if (d.sodium !== null && d.sodium !== undefined && d.sodium !== "") {
        desc += " | صوديوم: " + d.sodium + " ملجم";
      }

      sub.textContent = desc;
      info.appendChild(sub);

      const actions = document.createElement("div");
      actions.className = "dish-actions";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "edit-btn";
      editBtn.textContent = "تعديل";
      editBtn.addEventListener("click", function () {
        editingDishId = d.id;
        dishNameInput.value = d.name;
        dishCategorySelect.value = d.categoryId || "";

        if (STANDARD_UNITS.includes(d.unit)) {
          dishUnitSelect.value = d.unit;
          dishCustomUnitLabel.style.display = "none";
          dishCustomUnitInput.value = "";
        } else if (d.unit) {
          dishUnitSelect.value = "__custom__";
          dishCustomUnitLabel.style.display = "block";
          dishCustomUnitInput.value = d.unit;
        } else {
          dishUnitSelect.value = "طبق وسط";
          dishCustomUnitLabel.style.display = "none";
          dishCustomUnitInput.value = "";
        }

        dishCaloriesInput.value = (d.calories !== null && d.calories !== undefined) ? d.calories : "";
        dishSugarInput.value = (d.sugar !== null && d.sugar !== undefined) ? d.sugar : "";
        dishSodiumInput.value = (d.sodium !== null && d.sodium !== undefined) ? d.sodium : "";
        dishReliabilitySelect.value = d.reliability || "estimate";

        dishSubmitBtn.textContent = "حفظ التعديل";
        dishCancelBtn.style.display = "block";

        dishForm.scrollIntoView({ behavior: "smooth" });
        dishNameInput.focus();
      });

      const del = document.createElement("button");
      del.type = "button";
      del.className = "delete-btn";
      del.textContent = "مسح";
      del.addEventListener("click", async function () {
        if (confirm("تمسح الطبق ده؟\n" + d.name)) {
          await db.dishes.delete(d.id);
          if (editingDishId === d.id) {
            resetDishForm();
          }
          await showDishes();
          await updateMealDishPicker();
        }
      });

      actions.appendChild(editBtn);
      actions.appendChild(del);

      li.appendChild(info);
      li.appendChild(actions);
      dishListEl.appendChild(li);
    }
  }

  await updateMealDishPicker();
}

dishSearchInput.addEventListener("input", function () {
  showDishes();
});

dishForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  const name = dishNameInput.value.trim();
  const categoryId = Number(dishCategorySelect.value);

  let unit = dishUnitSelect.value;
  if (unit === "__custom__") {
    unit = dishCustomUnitInput.value.trim() || "طبق وسط";
  }

  const calories = dishCaloriesInput.value !== "" ? Number(dishCaloriesInput.value) : null;
  const sugar = dishSugarInput.value !== "" ? Number(dishSugarInput.value) : null;
  const sodium = dishSodiumInput.value !== "" ? Number(dishSodiumInput.value) : null;
  const reliability = dishReliabilitySelect.value;

  if (!name || !categoryId) {
    alert("من فضلك اكتب اسم الطبق واختار القسم");
    return;
  }

  const allDishes = await db.dishes.toArray();
  const duplicate = allDishes.some(function (d) {
    return d.name.trim().toLowerCase() === name.toLowerCase() && d.id !== editingDishId;
  });

  if (duplicate) {
    alert("في طبق متسجل بنفس الاسم ده بالفعل");
    return;
  }

  const dishData = {
    name: name,
    categoryId: categoryId,
    unit: unit,
    calories: calories,
    sugar: sugar,
    sodium: sodium,
    reliability: reliability
  };

  if (editingDishId !== null) {
    await db.dishes.update(editingDishId, dishData);
  } else {
    await db.dishes.add(dishData);
  }

  resetDishForm();
  await showDishes();
});

// ==========================================
// 4. بناء وتسجيل الوجبات (Meal Builder)
// ==========================================
const mealDateInput = document.getElementById("meal-date");
const mealTimeInput = document.getElementById("meal-time");
const mealNameInput = document.getElementById("meal-name");
const mealNotesInput = document.getElementById("meal-notes");
const mealBuilderHeading = document.getElementById("meal-builder-heading");

// شريط التنقل بين الأيام وملخص اليوم
const prevDayBtn = document.getElementById("prev-day-btn");
const nextDayBtn = document.getElementById("next-day-btn");
const selectedDayInput = document.getElementById("selected-day-input");
const todayBtn = document.getElementById("today-btn");
const daySummaryCalories = document.getElementById("day-summary-calories");

// تاريخ اليوم وتاريخ العرض الحالي
function formatDateString(dateObj) {
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, "0");
  const day = String(dateObj.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

let currentViewingDate = formatDateString(new Date());
selectedDayInput.value = currentViewingDate;
mealDateInput.value = currentViewingDate;

// أزرار التاج السريع لاسم الوجبة
document.querySelectorAll("[data-meal-tag]").forEach(function (btn) {
  btn.addEventListener("click", function () {
    mealNameInput.value = btn.getAttribute("data-meal-tag");
  });
});

// اختيار الطبق والمضاعف
const mealDishSearchInput = document.getElementById("meal-dish-search");
const mealDishSelect = document.getElementById("meal-dish-select");
const dishPortionInfoEl = document.getElementById("dish-portion-info");
const multBtns = document.querySelectorAll(".mult-btn");
const itemGramsInput = document.getElementById("item-grams");
const itemCalcPreviewEl = document.getElementById("item-calc-preview");
const addItemToMealBtn = document.getElementById("add-item-to-meal-btn");

// الصنف التقديري السريع
const quickItemLabelInput = document.getElementById("quick-item-label");
const quickItemCaloriesInput = document.getElementById("quick-item-calories");
const addQuickEstimateBtn = document.getElementById("add-quick-estimate-btn");

// قائمة الأصناف الحالية والملخص
const stagedItemsListEl = document.getElementById("staged-items-list");
const mealTotalsBoxEl = document.getElementById("meal-totals-box");
const saveMealBtn = document.getElementById("save-meal-btn");
const saveAsSavedMealBtn = document.getElementById("save-as-saved-meal-btn");
const cancelEditMealBtn = document.getElementById("cancel-edit-meal-btn");

// الوجبات المحفوظة وسجل الوجبات
const savedMealsSelect = document.getElementById("saved-meals-select");
const loadSavedMealBtn = document.getElementById("load-saved-meal-btn");
const savedMealsListEl = document.getElementById("saved-meals-list");
const loggedMealsListEl = document.getElementById("logged-meals-list");
const frequentDishesBox = document.getElementById("frequent-dishes-box");
const frequentDishesPills = document.getElementById("frequent-dishes-pills");

// ملخص اليوم في شاشة الرئيسية
const todayCaloriesSummaryEl = document.getElementById("today-calories-summary");

// حالة بناء الوجبة
let currentMultiplier = 1;
let currentStagedItems = [];
let editingOccasionId = null;

// أزرار التنقل بين الأيام
prevDayBtn.addEventListener("click", function () {
  const parts = currentViewingDate.split("-");
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  d.setDate(d.getDate() - 1);
  currentViewingDate = formatDateString(d);
  selectedDayInput.value = currentViewingDate;
  mealDateInput.value = currentViewingDate;
  showLoggedMeals();
});

nextDayBtn.addEventListener("click", function () {
  const parts = currentViewingDate.split("-");
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  d.setDate(d.getDate() + 1);
  currentViewingDate = formatDateString(d);
  selectedDayInput.value = currentViewingDate;
  mealDateInput.value = currentViewingDate;
  showLoggedMeals();
});

todayBtn.addEventListener("click", function () {
  currentViewingDate = formatDateString(new Date());
  selectedDayInput.value = currentViewingDate;
  mealDateInput.value = currentViewingDate;
  showLoggedMeals();
});

selectedDayInput.addEventListener("change", function () {
  if (selectedDayInput.value) {
    currentViewingDate = selectedDayInput.value;
    mealDateInput.value = currentViewingDate;
    showLoggedMeals();
  }
});

// تغيير المضاعف عند الضغط على الأزرار
multBtns.forEach(function (btn) {
  btn.addEventListener("click", function () {
    multBtns.forEach(function (b) { b.classList.remove("active"); });
    btn.classList.add("active");
    currentMultiplier = Number(btn.getAttribute("data-mult"));
    updateItemCalcPreview();
  });
});

itemGramsInput.addEventListener("input", function () {
  updateItemCalcPreview();
});

// تحديث قائمة الأطباق والأكثر استخداماً
async function updateMealDishPicker() {
  const dishes = await db.dishes.toArray();
  const filter = mealDishSearchInput.value.trim().toLowerCase();

  let filtered = dishes;
  if (filter) {
    filtered = dishes.filter(function (d) {
      return d.name && d.name.toLowerCase().includes(filter);
    });
  }

  filtered.sort(function (a, b) {
    return a.name.localeCompare(b.name, "ar");
  });

  const currentVal = mealDishSelect.value;
  mealDishSelect.innerHTML = '<option value="">اختر الطبق...</option>';
  for (const d of filtered) {
    const opt = document.createElement("option");
    opt.value = d.id;
    const relStr = d.reliability === "confirmed" ? "مؤكد" : "تقديري";
    const calStr = (d.calories !== null && d.calories !== undefined) ? (d.calories + " سعر") : "بدون سعرات";
    opt.textContent = d.name + " (" + (d.unit || "طبق وسط") + " - " + calStr + " - " + relStr + ")";
    mealDishSelect.appendChild(opt);
  }
  mealDishSelect.value = currentVal;

  await updateFrequentDishes(dishes);
  updateItemCalcPreview();
}

mealDishSearchInput.addEventListener("input", function () {
  updateMealDishPicker();
});

async function updateFrequentDishes(allDishes) {
  const allItems = await db.occasionItems.toArray();
  if (allItems.length === 0 || allDishes.length === 0) {
    frequentDishesBox.style.display = "none";
    return;
  }

  const counts = {};
  for (const item of allItems) {
    if (item.dishId) {
      counts[item.dishId] = (counts[item.dishId] || 0) + 1;
    }
  }

  const dishMap = {};
  for (const d of allDishes) {
    dishMap[d.id] = d;
  }

  const sortedDishIds = Object.keys(counts).sort(function (a, b) {
    return counts[b] - counts[a];
  }).slice(0, 5);

  frequentDishesPills.innerHTML = "";
  let shownCount = 0;
  for (const id of sortedDishIds) {
    const dish = dishMap[id];
    if (dish) {
      shownCount++;
      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = "pill-btn";
      pill.textContent = dish.name;
      pill.addEventListener("click", function () {
        mealDishSelect.value = dish.id;
        updateItemCalcPreview();
      });
      frequentDishesPills.appendChild(pill);
    }
  }

  frequentDishesBox.style.display = (shownCount > 0) ? "block" : "none";
}

async function updateItemCalcPreview() {
  const dishId = Number(mealDishSelect.value);
  if (!dishId) {
    dishPortionInfoEl.textContent = "";
    itemCalcPreviewEl.textContent = "اختر طبقاً لحساب سعراته";
    return;
  }

  const dish = await db.dishes.get(dishId);
  if (!dish) {
    dishPortionInfoEl.textContent = "";
    itemCalcPreviewEl.textContent = "اختر طبقاً لحساب سعراته";
    return;
  }

  const unit = dish.unit || "طبق وسط";
  const relStr = dish.reliability === "confirmed" ? "مؤكد" : "تقديري";

  let portionText = 'وحدة "طبقي": ' + unit;
  if (dish.calories !== null && dish.calories !== undefined) {
    portionText += " (" + dish.calories + " سعر للطبق الواحد - " + relStr + ")";
  } else {
    portionText += " (بدون سعرات - " + relStr + ")";
  }
  dishPortionInfoEl.textContent = portionText;

  let preview = "";
  if (dish.calories !== null && dish.calories !== undefined) {
    const calcCal = Math.round(dish.calories * currentMultiplier);
    preview = "الحسبة: " + dish.calories + " × " + currentMultiplier + " = " + calcCal + " سعر (" + relStr + ")";
  } else {
    preview = "الحسبة: بدون سعرات (" + relStr + ")";
  }

  if (dish.sugar !== null && dish.sugar !== undefined) {
    const calcSugar = Number((dish.sugar * currentMultiplier).toFixed(1));
    preview += " | سكر: " + calcSugar + " جم";
  }
  if (dish.sodium !== null && dish.sodium !== undefined) {
    const calcSodium = Math.round(dish.sodium * currentMultiplier);
    preview += " | صوديوم: " + calcSodium + " ملجم";
  }

  if (itemGramsInput.value) {
    preview += " | وزن مدخل: " + itemGramsInput.value + " جم";
  }

  itemCalcPreviewEl.textContent = preview;
}

mealDishSelect.addEventListener("change", function () {
  currentMultiplier = 1;
  multBtns.forEach(function (b) {
    b.classList.toggle("active", b.getAttribute("data-mult") === "1");
  });
  updateItemCalcPreview();
});

addItemToMealBtn.addEventListener("click", async function () {
  const dishId = Number(mealDishSelect.value);
  if (!dishId) {
    alert("من فضلك اختر الطبق الأول");
    return;
  }

  const dish = await db.dishes.get(dishId);
  if (!dish) return;

  const cal = (dish.calories !== null && dish.calories !== undefined)
    ? Math.round(dish.calories * currentMultiplier)
    : null;
  const sug = (dish.sugar !== null && dish.sugar !== undefined)
    ? Number((dish.sugar * currentMultiplier).toFixed(1))
    : null;
  const sod = (dish.sodium !== null && dish.sodium !== undefined)
    ? Math.round(dish.sodium * currentMultiplier)
    : null;
  const grams = itemGramsInput.value ? Number(itemGramsInput.value) : null;

  currentStagedItems.push({
    dishId: dish.id,
    label: dish.name,
    unit: dish.unit || "طبق وسط",
    multiplier: currentMultiplier,
    grams: grams,
    calories: cal,
    sugar: sug,
    sodium: sod,
    reliability: dish.reliability || "estimate"
  });

  mealDishSelect.value = "";
  itemGramsInput.value = "";
  currentMultiplier = 1;
  multBtns.forEach(function (b) {
    b.classList.toggle("active", b.getAttribute("data-mult") === "1");
  });
  updateItemCalcPreview();

  renderStagedItems();
});

addQuickEstimateBtn.addEventListener("click", function () {
  const label = quickItemLabelInput.value.trim();
  const cals = quickItemCaloriesInput.value !== "" ? Number(quickItemCaloriesInput.value) : null;

  if (!label) {
    alert("من فضلك اكتب اسم الصنف");
    return;
  }

  currentStagedItems.push({
    dishId: null,
    label: label,
    unit: "تقديري سريع",
    multiplier: 1,
    grams: null,
    calories: cals,
    sugar: null,
    sodium: null,
    reliability: "estimate"
  });

  quickItemLabelInput.value = "";
  quickItemCaloriesInput.value = "";
  renderStagedItems();
});

function renderStagedItems() {
  stagedItemsListEl.innerHTML = "";

  if (currentStagedItems.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty-msg";
    empty.textContent = "لسه ما ضفتش أصناف في الوجبة دي";
    stagedItemsListEl.appendChild(empty);
    mealTotalsBoxEl.style.display = "none";
    return;
  }

  let totalCal = 0;
  let hasEstimate = false;
  let totalSugar = 0;
  let hasSugar = false;
  let totalSodium = 0;
  let hasSodium = false;

  currentStagedItems.forEach(function (item, index) {
    const li = document.createElement("li");

    const info = document.createElement("div");
    info.className = "dish-info";

    const title = document.createElement("strong");
    title.textContent = item.label;
    info.appendChild(title);

    const sub = document.createElement("div");
    sub.className = "dish-sub";

    let desc = "";
    if (item.multiplier && item.multiplier !== 1) {
      desc += "الكمية: ×" + item.multiplier;
    } else {
      desc += "الكمية: 1 (" + (item.unit || "طبقي") + ")";
    }

    if (item.grams) {
      desc += " [" + item.grams + " جم]";
    }

    const relStr = item.reliability === "confirmed" ? "مؤكد" : "تقديري";
    if (item.reliability === "estimate") {
      hasEstimate = true;
    }

    if (item.calories !== null && item.calories !== undefined) {
      desc += " | " + item.calories + " سعر (" + relStr + ")";
      totalCal += item.calories;
    } else {
      desc += " | بدون سعرات (" + relStr + ")";
    }

    if (item.sugar !== null && item.sugar !== undefined) {
      desc += " | سكر: " + item.sugar + " جم";
      totalSugar += item.sugar;
      hasSugar = true;
    }
    if (item.sodium !== null && item.sodium !== undefined) {
      desc += " | صوديوم: " + item.sodium + " ملجم";
      totalSodium += item.sodium;
      hasSodium = true;
    }

    sub.textContent = desc;
    info.appendChild(sub);

    const del = document.createElement("button");
    del.type = "button";
    del.className = "delete-btn";
    del.textContent = "حذف";
    del.addEventListener("click", function () {
      currentStagedItems.splice(index, 1);
      renderStagedItems();
    });

    li.appendChild(info);
    li.appendChild(del);
    stagedItemsListEl.appendChild(li);
  });

  const roundedCal = Math.round(totalCal / 5) * 5;
  const overallRel = hasEstimate ? "تقديري" : "مؤكد";

  let summaryHtml = "<strong>إجمالي الوجبة:</strong> حوالي " + roundedCal + " سعر (" + overallRel + ")";
  if (hasSugar) {
    summaryHtml += " | إجمالي السكر: " + totalSugar.toFixed(1) + " جم";
  }
  if (hasSodium) {
    summaryHtml += " | إجمالي الصوديوم: " + Math.round(totalSodium) + " ملجم";
  }

  mealTotalsBoxEl.innerHTML = summaryHtml;
  mealTotalsBoxEl.style.display = "block";
}

function resetMealBuilder() {
  editingOccasionId = null;
  currentStagedItems = [];
  mealNameInput.value = "";
  mealTimeInput.value = "";
  mealNotesInput.value = "";
  mealDateInput.value = currentViewingDate;
  mealBuilderHeading.textContent = "تسجيل وجبة جديدة";
  saveMealBtn.textContent = "حفظ الوجبة";
  cancelEditMealBtn.style.display = "none";
  renderStagedItems();
}

cancelEditMealBtn.addEventListener("click", function () {
  resetMealBuilder();
});

saveMealBtn.addEventListener("click", async function () {
  const date = mealDateInput.value;
  if (!date) {
    alert("من فضلك اختر التاريخ");
    return;
  }

  if (currentStagedItems.length === 0) {
    alert("من فضلك ضيف صنف واحد على الأقل للوجبة");
    return;
  }

  const name = mealNameInput.value.trim();
  const time = mealTimeInput.value || "";
  const note = mealNotesInput.value.trim();

  const occasionData = {
    date: date,
    name: name,
    time: time,
    note: note
  };

  if (editingOccasionId !== null) {
    await db.eatingOccasions.update(editingOccasionId, occasionData);
    await db.occasionItems.where("occasionId").equals(editingOccasionId).delete();
    for (const item of currentStagedItems) {
      await db.occasionItems.add({
        occasionId: editingOccasionId,
        dishId: item.dishId,
        label: item.label,
        unit: item.unit,
        multiplier: item.multiplier,
        grams: item.grams,
        calories: item.calories,
        sugar: item.sugar,
        sodium: item.sodium,
        reliability: item.reliability
      });
    }
    alert("تم حفظ تعديل الوجبة بنجاح");
  } else {
    const occId = await db.eatingOccasions.add(occasionData);
    for (const item of currentStagedItems) {
      await db.occasionItems.add({
        occasionId: occId,
        dishId: item.dishId,
        label: item.label,
        unit: item.unit,
        multiplier: item.multiplier,
        grams: item.grams,
        calories: item.calories,
        sugar: item.sugar,
        sodium: item.sodium,
        reliability: item.reliability
      });
    }
    alert("تم تسجيل الوجبة بنجاح");
  }

  currentViewingDate = date;
  selectedDayInput.value = currentViewingDate;
  resetMealBuilder();
  await showLoggedMeals();
  await updateMealDishPicker();
  await updateHomeCaloriesSummary();
});

// ==========================================
// 5. الوجبات الجاهزة المحفوظة (Saved Meals)
// ==========================================
saveAsSavedMealBtn.addEventListener("click", async function () {
  if (currentStagedItems.length === 0) {
    alert("من فضلك ضيف أصناف في الوجبة الأول عشان تحفظها");
    return;
  }

  const name = prompt("اكتب اسماً للوجبة الجاهزة (مثلاً: فطار الشوفان، سناك النادي):");
  if (!name || !name.trim()) return;

  const allSaved = await db.savedMeals.toArray();
  const exists = allSaved.some(function (m) {
    return m.name.toLowerCase() === name.trim().toLowerCase();
  });
  if (exists) {
    alert("في وجبة محفوظة بنفس الاسم ده بالفعل");
    return;
  }

  await db.savedMeals.add({
    name: name.trim(),
    items: currentStagedItems.map(function (it) {
      return {
        dishId: it.dishId,
        label: it.label,
        unit: it.unit,
        multiplier: it.multiplier,
        grams: it.grams,
        calories: it.calories,
        sugar: it.sugar,
        sodium: it.sodium,
        reliability: it.reliability
      };
    })
  });

  alert('تم حفظ الوجبة الجاهزة: "' + name.trim() + '"');
  await showSavedMeals();
});

async function showSavedMeals() {
  const saved = await db.savedMeals.toArray();

  savedMealsSelect.innerHTML = '<option value="">اختر وجبة جاهزة...</option>';
  for (const m of saved) {
    const opt = document.createElement("option");
    opt.value = m.id;
    opt.textContent = m.name + " (" + (m.items ? m.items.length : 0) + " أصناف)";
    savedMealsSelect.appendChild(opt);
  }

  savedMealsListEl.innerHTML = "";
  if (saved.length === 0) {
    const emptyLi = document.createElement("li");
    emptyLi.className = "empty-msg";
    emptyLi.textContent = "لسه ما حفظتش أي وجبات جاهزة";
    savedMealsListEl.appendChild(emptyLi);
    return;
  }

  for (const m of saved) {
    const li = document.createElement("li");

    const info = document.createElement("div");
    info.className = "dish-info";

    const title = document.createElement("strong");
    title.textContent = m.name;
    info.appendChild(title);

    const sub = document.createElement("div");
    sub.className = "dish-sub";
    const itemNames = (m.items || []).map(function (it) {
      return it.label + " (×" + it.multiplier + ")";
    }).join("، ");
    sub.textContent = itemNames || "بدون أصناف";
    info.appendChild(sub);

    const actions = document.createElement("div");
    actions.className = "dish-actions";

    const loadBtn = document.createElement("button");
    loadBtn.type = "button";
    loadBtn.className = "edit-btn";
    loadBtn.textContent = "تنزيل الأصناف";
    loadBtn.addEventListener("click", function () {
      loadSavedMealItems(m);
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "delete-btn";
    delBtn.textContent = "مسح";
    delBtn.addEventListener("click", async function () {
      if (confirm('تمسح الوجبة الجاهزة دي؟\n"' + m.name + '"')) {
        await db.savedMeals.delete(m.id);
        await showSavedMeals();
      }
    });

    actions.appendChild(loadBtn);
    actions.appendChild(delBtn);

    li.appendChild(info);
    li.appendChild(actions);
    savedMealsListEl.appendChild(li);
  }
}

function loadSavedMealItems(savedMeal) {
  if (!savedMeal || !savedMeal.items || savedMeal.items.length === 0) return;
  savedMeal.items.forEach(function (it) {
    currentStagedItems.push(Object.assign({}, it));
  });
  renderStagedItems();
  mealBuilderHeading.scrollIntoView({ behavior: "smooth" });
}

loadSavedMealBtn.addEventListener("click", async function () {
  const id = Number(savedMealsSelect.value);
  if (!id) {
    alert("من فضلك اختر وجبة جاهزة الأول");
    return;
  }
  const meal = await db.savedMeals.get(id);
  if (meal) {
    loadSavedMealItems(meal);
  }
});

// ==========================================
// 6. عرض سجل وجبات اليوم المحدد وحساب إجمالي اليوم
// ==========================================
async function showLoggedMeals() {
  const occasions = await db.eatingOccasions.where("date").equals(currentViewingDate).toArray();
  occasions.sort(function (a, b) {
    return (a.time || "").localeCompare(b.time || "");
  });

  loggedMealsListEl.innerHTML = "";

  let dayTotalCalories = 0;
  let dayHasEstimate = false;

  if (occasions.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-msg";
    empty.textContent = "مفيش وجبات مسجلة في اليوم ده (" + currentViewingDate + ")";
    loggedMealsListEl.appendChild(empty);

    daySummaryCalories.textContent = "لسه ما سجلتش وجبات";
    daySummaryCalories.className = "badge badge-estimate";
    return;
  }

  for (const occ of occasions) {
    const items = await db.occasionItems.where("occasionId").equals(occ.id).toArray();

    let mealCal = 0;
    let mealHasEstimate = false;
    items.forEach(function (it) {
      if (it.calories !== null && it.calories !== undefined) {
        mealCal += it.calories;
        dayTotalCalories += it.calories;
      }
      if (it.reliability === "estimate") {
        mealHasEstimate = true;
        dayHasEstimate = true;
      }
    });

    const roundedMealCal = Math.round(mealCal / 5) * 5;
    const mealRelStr = mealHasEstimate ? "تقديري" : "مؤكد";

    const card = document.createElement("div");
    card.className = "occasion-card";

    const header = document.createElement("div");
    header.className = "occasion-header";

    const titleDiv = document.createElement("div");
    const nameStr = occ.name || "وجبة";
    const timeStr = occ.time ? (" - " + occ.time) : "";
    titleDiv.innerHTML = "<strong>" + nameStr + "</strong> <small style='color:#64748b;'>(" + occ.date + timeStr + ")</small>";

    const badge = document.createElement("span");
    badge.className = "badge " + (mealHasEstimate ? "badge-estimate" : "badge-confirmed");
    badge.textContent = "حوالي " + roundedMealCal + " سعر (" + mealRelStr + ")";

    header.appendChild(titleDiv);
    header.appendChild(badge);
    card.appendChild(header);

    const ul = document.createElement("ul");
    ul.className = "occasion-items-list";

    items.forEach(function (it) {
      const li = document.createElement("li");

      const itemInfo = document.createElement("span");
      let itemText = it.label + " × " + it.multiplier;
      if (it.grams) itemText += " [" + it.grams + " جم]";
      if (it.calories !== null && it.calories !== undefined) {
        itemText += " — " + it.calories + " سعر";
      }
      itemInfo.textContent = itemText;

      const itemDelBtn = document.createElement("button");
      itemDelBtn.type = "button";
      itemDelBtn.className = "delete-btn";
      itemDelBtn.style.padding = "2px 8px";
      itemDelBtn.style.fontSize = "0.75rem";
      itemDelBtn.textContent = "×";
      itemDelBtn.title = "مسح هذا الصنف من الوجبة";
      itemDelBtn.addEventListener("click", async function () {
        if (confirm('تمسح الصنف ده ("' + it.label + '") من الوجبة؟')) {
          await db.occasionItems.delete(it.id);
          const remaining = await db.occasionItems.where("occasionId").equals(occ.id).count();
          if (remaining === 0) {
            await db.eatingOccasions.delete(occ.id);
          }
          await showLoggedMeals();
          await updateHomeCaloriesSummary();
        }
      });

      li.appendChild(itemInfo);
      li.appendChild(itemDelBtn);
      ul.appendChild(li);
    });

    card.appendChild(ul);

    if (occ.note) {
      const noteP = document.createElement("div");
      noteP.style.fontSize = "0.85rem";
      noteP.style.color = "#6b7280";
      noteP.style.marginTop = "4px";
      noteP.textContent = "ملاحظة: " + occ.note;
      card.appendChild(noteP);
    }

    const actions = document.createElement("div");
    actions.className = "dish-actions";
    actions.style.marginTop = "10px";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "edit-btn";
    editBtn.textContent = "تعديل الوجبة";
    editBtn.addEventListener("click", function () {
      editingOccasionId = occ.id;
      mealDateInput.value = occ.date;
      mealTimeInput.value = occ.time || "";
      mealNameInput.value = occ.name || "";
      mealNotesInput.value = occ.note || "";
      currentStagedItems = items.map(function (it) {
        return Object.assign({}, it);
      });
      renderStagedItems();
      mealBuilderHeading.textContent = "تعديل الوجبة: " + (occ.name || "وجبة");
      saveMealBtn.textContent = "حفظ تعديل الوجبة";
      cancelEditMealBtn.style.display = "block";
      mealBuilderHeading.scrollIntoView({ behavior: "smooth" });
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "delete-btn";
    delBtn.textContent = "مسح الوجبة";
    delBtn.addEventListener("click", async function () {
      if (confirm("تمسح الوجبة دي وكل أصنافها؟\n" + (occ.name || "وجبة") + " بتاريخ " + occ.date)) {
        await db.eatingOccasions.delete(occ.id);
        await db.occasionItems.where("occasionId").equals(occ.id).delete();
        if (editingOccasionId === occ.id) {
          resetMealBuilder();
        }
        await showLoggedMeals();
        await updateHomeCaloriesSummary();
      }
    });

    actions.appendChild(editBtn);
    actions.appendChild(delBtn);
    card.appendChild(actions);

    loggedMealsListEl.appendChild(card);
  }

  // تحديث كارت ملخص اليوم
  const roundedDayCal = Math.round(dayTotalCalories / 5) * 5;
  const dayRelStr = dayHasEstimate ? "تقديري" : "مؤكد";
  daySummaryCalories.textContent = "حوالي " + roundedDayCal + " سعر (" + dayRelStr + ")";
  daySummaryCalories.className = "badge " + (dayHasEstimate ? "badge-estimate" : "badge-confirmed");
}

// تحديث سطر سعرات اليوم في تاب الرئيسية
async function updateHomeCaloriesSummary() {
  if (!todayCaloriesSummaryEl) return;
  const todayStr = formatDateString(new Date());
  const occasions = await db.eatingOccasions.where("date").equals(todayStr).toArray();

  if (occasions.length === 0) {
    todayCaloriesSummaryEl.textContent = "لسه ما سجلتش وجبات";
    return;
  }

  let totalCal = 0;
  let hasEstimate = false;
  for (const occ of occasions) {
    const items = await db.occasionItems.where("occasionId").equals(occ.id).toArray();
    for (const it of items) {
      if (it.calories !== null && it.calories !== undefined) {
        totalCal += it.calories;
      }
      if (it.reliability === "estimate") {
        hasEstimate = true;
      }
    }
  }

  const rounded = Math.round(totalCal / 5) * 5;
  const relStr = hasEstimate ? "تقديري" : "مؤكد";
  todayCaloriesSummaryEl.textContent = "حوالي " + rounded + " سعر (" + relStr + ")";
}

// ==========================================
// 7. ملخص الأسبوع (يبدأ من يوم السبت)
// ==========================================
const prevWeekBtn = document.getElementById("prev-week-btn");
const nextWeekBtn = document.getElementById("next-week-btn");
const weekRangeLabel = document.getElementById("week-range-label");
const weeklyDaysListEl = document.getElementById("weekly-days-list");
const weeklyTotalCalEl = document.getElementById("weekly-total-cal");
const weeklyAvgCalEl = document.getElementById("weekly-avg-cal");
const weeklyVerdictTextEl = document.getElementById("weekly-verdict-text");

const ARABIC_DAYS_OF_WEEK = ["السبت", "الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];

// الحصول على تاريخ أول يوم في الأسبوع (السبت)
function getSaturdayOfWeek(dateObj) {
  const d = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
  const dayOfWeek = d.getDay(); // 0: Sun, 1: Mon, ..., 5: Fri, 6: Sat
  const diff = (dayOfWeek + 1) % 7; // Sat=0, Sun=1, Mon=2, ..., Fri=6
  d.setDate(d.getDate() - diff);
  return d;
}

let currentWeekSaturday = getSaturdayOfWeek(new Date());

prevWeekBtn.addEventListener("click", function () {
  currentWeekSaturday.setDate(currentWeekSaturday.getDate() - 7);
  showWeeklyView();
});

nextWeekBtn.addEventListener("click", function () {
  currentWeekSaturday.setDate(currentWeekSaturday.getDate() + 7);
  showWeeklyView();
});

// دالة فحص التقييم (Placeholder حتى اكتمال 14 يوم تسجيل)
async function getFoodVerdict() {
  const occasions = await db.eatingOccasions.toArray();
  const uniqueDays = new Set(occasions.map(function (o) { return o.date; }));

  if (uniqueDays.size < 14) {
    return {
      ready: false,
      daysLogged: uniqueDays.size,
      message: "لسه بدري (التقييم وحد السعرات بيظهروا بعد أسبوعين من تسجيل الأكل — متسجل حالياً: " + uniqueDays.size + " من 14 يوم)."
    };
  }

  return {
    ready: true,
    daysLogged: uniqueDays.size,
    message: "تم اكتمال أسبوعين من التسجيل! تقييم النمط الأسبوعي هيكون جاهز في الشريحة 4."
  };
}

async function showWeeklyView() {
  const friday = new Date(currentWeekSaturday.getFullYear(), currentWeekSaturday.getMonth(), currentWeekSaturday.getDate() + 6);
  const satStr = formatDateString(currentWeekSaturday);
  const friStr = formatDateString(friday);

  weekRangeLabel.textContent = satStr + " إلى " + friStr;

  weeklyDaysListEl.innerHTML = "";

  let weekTotalCalories = 0;
  let loggedDaysCount = 0;
  const todayStr = formatDateString(new Date());

  for (let i = 0; i < 7; i++) {
    const dayDate = new Date(currentWeekSaturday.getFullYear(), currentWeekSaturday.getMonth(), currentWeekSaturday.getDate() + i);
    const dayStr = formatDateString(dayDate);
    const dayName = ARABIC_DAYS_OF_WEEK[i];

    const occasions = await db.eatingOccasions.where("date").equals(dayStr).toArray();

    let dayCal = 0;
    let dayHasEstimate = false;
    let hasMeals = occasions.length > 0;

    for (const occ of occasions) {
      const items = await db.occasionItems.where("occasionId").equals(occ.id).toArray();
      for (const it of items) {
        if (it.calories !== null && it.calories !== undefined) {
          dayCal += it.calories;
        }
        if (it.reliability === "estimate") {
          dayHasEstimate = true;
        }
      }
    }

    const row = document.createElement("div");
    row.className = "weekly-day-row" + (dayStr === todayStr ? " is-today" : "");

    const nameCol = document.createElement("span");
    nameCol.textContent = dayName + " (" + dayStr + ")";

    const calCol = document.createElement("span");
    if (hasMeals) {
      const roundedDayCal = Math.round(dayCal / 5) * 5;
      const relStr = dayHasEstimate ? "تقديري" : "مؤكد";
      calCol.className = "badge " + (dayHasEstimate ? "badge-estimate" : "badge-confirmed");
      calCol.textContent = "حوالي " + roundedDayCal + " سعر (" + relStr + ")";
      weekTotalCalories += roundedDayCal;
      loggedDaysCount++;
    } else {
      calCol.style.color = "#9ca3af";
      calCol.style.fontSize = "0.85rem";
      calCol.textContent = "بدون تسجيل";
    }

    row.appendChild(nameCol);
    row.appendChild(calCol);
    weeklyDaysListEl.appendChild(row);
  }

  // تحديث إجمالي ومتوسط الأسبوع
  const roundedWeekTotal = Math.round(weekTotalCalories / 5) * 5;
  weeklyTotalCalEl.textContent = roundedWeekTotal + " سعر";

  const dailyAvg = (loggedDaysCount > 0)
    ? Math.round((weekTotalCalories / loggedDaysCount) / 5) * 5
    : 0;
  weeklyAvgCalEl.textContent = (loggedDaysCount > 0)
    ? (dailyAvg + " سعر / يوم (لـ " + loggedDaysCount + " أيام مسجلة)")
    : "—";

  // التقييم (Placeholder)
  const verdict = await getFoodVerdict();
  weeklyVerdictTextEl.textContent = verdict.message;
}

// ==========================================
// 8. زرار الإضافة السريعة العائم (+) والشيت المنبثق
// ==========================================
const floatingAddBtn = document.getElementById("floating-add-btn");
const quickAddModal = document.getElementById("quick-add-modal");
const quickAddBackdrop = document.getElementById("quick-add-backdrop");
const qaCloseBtn = document.getElementById("qa-close-btn");
const qaWeightBtn = document.getElementById("qa-weight-btn");
const qaMealBtn = document.getElementById("qa-meal-btn");

function openQuickAdd() {
  quickAddModal.style.display = "flex";
}

function closeQuickAdd() {
  quickAddModal.style.display = "none";
}

floatingAddBtn.addEventListener("click", openQuickAdd);
quickAddBackdrop.addEventListener("click", closeQuickAdd);
qaCloseBtn.addEventListener("click", closeQuickAdd);

qaWeightBtn.addEventListener("click", function () {
  closeQuickAdd();
  if (typeof showTab === "function") {
    showTab("home");
  }
  setTimeout(function () {
    const weightSec = document.getElementById("add-weight");
    if (weightSec) {
      weightSec.scrollIntoView({ behavior: "smooth" });
    }
    const valInput = document.getElementById("weight-value");
    if (valInput) {
      valInput.focus();
    }
  }, 100);
});

qaMealBtn.addEventListener("click", function () {
  closeQuickAdd();
  if (typeof showTab === "function") {
    showTab("food");
  }
  switchFoodSubView("meals");
  setTimeout(function () {
    mealBuilderHeading.scrollIntoView({ behavior: "smooth" });
    mealNameInput.focus();
  }, 100);
});

// ==========================================
// 9. تشغيل العرض عند فتح الصفحة
// ==========================================
showCategories();
showDishes();
showSavedMeals();
showLoggedMeals();
updateHomeCaloriesSummary();
