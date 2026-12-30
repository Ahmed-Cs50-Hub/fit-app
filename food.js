// food.js — أقسام الأكل، الأطباق، بناء الوجبات، وسجل اليوم والأسبوع

// ==========================================
// 0. دوال مساعدة مشتركة (البحث العربي، الموثوقية، الأعداد)
// ==========================================
function normalizeArabic(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim();
}

function findDuplicateDish(name, ignoreId, dishes) {
  const normalized = normalizeArabic(name);
  if (!normalized) return null;
  return (dishes || []).find(function (dish) {
    return dish.id !== ignoreId && normalizeArabic(dish.name) === normalized;
  }) || null;
}

function mealCardTitle(occasion, items) {
  if (occasion && occasion.mealType) return occasion.mealType;
  const names = (items || []).map(function (item) { return item.label; }).filter(Boolean);
  if (names.length === 0) return "وجبة من غير أصناف";
  if (names.length <= 2) return names.join("، ");
  return names[0] + "، " + names[1] + " +" + (names.length - 2);
}

function hasCaloriesValue(val) {
  return val !== null && val !== undefined && val !== "" && !Number.isNaN(Number(val));
}

function normalizeReliability(val) {
  if (val === "high" || val === "confirmed" || val === "عالية") return "high";
  if (val === "medium" || val === "متوسطة") return "medium";
  return "low";
}

function reliabilityText(val) {
  const norm = normalizeReliability(val);
  if (norm === "high") return "عالية";
  if (norm === "medium") return "متوسطة";
  return "منخفضة";
}

function reliabilityBadgeClass(val) {
  const norm = normalizeReliability(val);
  if (norm === "high") return "badge-rel-high";
  if (norm === "medium") return "badge-rel-medium";
  return "badge-rel-low";
}

function weakestReliability(items) {
  if (!items || items.length === 0) return "low";
  let rank = 3; // 3=high, 2=medium, 1=low
  for (const it of items) {
    const norm = normalizeReliability(it.reliability);
    if (norm === "low") return "low";
    if (norm === "medium" && rank > 2) rank = 2;
  }
  return rank === 2 ? "medium" : "high";
}

function formatMissingCountText(count) {
  if (count === 1) return "ناقص رقم لصنف";
  if (count === 2) return "ناقص رقم لصنفين";
  return "ناقص رقم لـ " + count + " أصناف";
}

function formatItemCountText(count) {
  if (count === 1) return "أكلة واحدة";
  if (count === 2) return "أكلتين";
  if (count >= 3 && count <= 10) return count + " أكلات";
  return count + " أكلة";
}

// الماكروز: البروتين والكارب والدهون بالجرام. الرقم الناقص يفضل null، مش صفر.
function hasNumberValue(val) {
  return val !== null && val !== undefined && val !== "" && !Number.isNaN(Number(val));
}

function macroTotal(unitValue, multiplier) {
  return hasNumberValue(unitValue)
    ? Number((Number(unitValue) * multiplier).toFixed(1))
    : null;
}

function formatMissingMacrosText(count) {
  if (count === 1) return "ناقص ماكروز لصنف";
  if (count === 2) return "ناقص ماكروز لصنفين";
  return "ناقص ماكروز لـ " + count + " أصناف";
}

function summarizeMacros(items) {
  const summary = { protein: 0, carbs: 0, fat: 0, missingCount: 0 };
  for (const item of items) {
    let itemMissing = false;
    for (const field of ["protein", "carbs", "fat"]) {
      if (hasNumberValue(item[field])) {
        summary[field] += Number(item[field]);
      } else {
        itemMissing = true;
      }
    }
    if (itemMissing) summary.missingCount++;
  }
  return summary;
}

function formatMacroTotalsText(items) {
  const summary = summarizeMacros(items);
  let text = "بروتين ≈ " + Math.round(summary.protein) +
    " | كارب ≈ " + Math.round(summary.carbs) +
    " | دهون ≈ " + Math.round(summary.fat) + " جم";
  if (summary.missingCount > 0) {
    text += " | " + formatMissingMacrosText(summary.missingCount);
  }
  return text;
}

// تنبيه صغير بس، من غير ما يمنع الحفظ:
// لو سعرات الماكروز (4×بروتين + 4×كارب + 9×دهون) بعيدة عن السعرات المكتوبة بأكتر من 25%.
function dishMacroConsistencyNote(dish) {
  if (!hasCaloriesValue(dish.calories) ||
      !hasNumberValue(dish.protein) ||
      !hasNumberValue(dish.carbs) ||
      !hasNumberValue(dish.fat)) {
    return "";
  }
  const calories = Number(dish.calories);
  const macroCalories = 4 * Number(dish.protein) + 4 * Number(dish.carbs) + 9 * Number(dish.fat);
  const differs = calories === 0
    ? macroCalories > 0
    : Math.abs(macroCalories - calories) / calories > 0.25;
  return differs ? "الأرقام مش متطابقة، راجعها" : "";
}

// SLICE2E_PURE_START
// Slice 2E: وحدات بتتعد بالقطعة، وبحث بالأقسام، وفهم وجبة مكتوبة، واقتراح وجبة متكررة.
// الدوال دي حسابية بس: ما بتحفظش حاجة لوحدها.
const COUNTABLE_UNITS = ["قطعة", "واحدة", "علبة", "زجاجة", "مج", "كوباية", "معلقة"];
const COUNTABLE_QTY_STEPS = [1, 2, 3, 4, 5, 6];
const FRACTION_QTY_STEPS = [0.25, 0.5, 1, 1.5, 2, 3];

function isCountableUnit(unit) {
  return COUNTABLE_UNITS.indexOf(String(unit || "").trim()) !== -1;
}

function getQuantitySteps(unit) {
  return isCountableUnit(unit) ? COUNTABLE_QTY_STEPS.slice() : FRACTION_QTY_STEPS.slice();
}

function formatQuantityValue(quantity) {
  const qty = Number(quantity);
  if (!isFinite(qty) || qty <= 0) return "1";
  if (qty === 0.25) return "0.25";
  if (qty === 0.5) return "0.5";
  if (qty === 0.75) return "0.75";
  if (qty === 1.5) return "1.5";
  return String(Number(qty.toFixed(2)));
}

function formatQuantityWithUnit(quantity, unit) {
  const cleanUnit = String(unit || "").trim();
  if (!cleanUnit) return "× " + formatQuantityValue(quantity);
  return formatQuantityValue(quantity) + " " + cleanUnit;
}

function dishNumbersForText(unit) {
  return "السعرات لكل " + (String(unit || "").trim() || "طبق وسط");
}

function dishSearchMatches(dish, categoryName, query) {
  const normalizedQuery = normalizeArabic(query);
  if (!normalizedQuery) return true;
  return normalizeArabic(dish && dish.name).indexOf(normalizedQuery) !== -1 ||
    normalizeArabic(categoryName).indexOf(normalizedQuery) !== -1;
}

// نتائج البحث متجمعة تحت اسم القسم، عشان "مخلل" يجيب كل المخللات مرة واحدة.
function groupDishSearchMatches(dishes, categories, query) {
  const normalizedQuery = normalizeArabic(query);
  const categoryById = {};
  (categories || []).forEach(function (cat) { categoryById[cat.id] = cat; });

  const matches = (dishes || []).filter(function (dish) {
    const cat = categoryById[dish.categoryId];
    return dishSearchMatches(dish, cat ? cat.name : "", normalizedQuery);
  });

  function rank(dish) {
    const cat = categoryById[dish.categoryId];
    if (normalizeArabic(dish.name).indexOf(normalizedQuery) === 0) return 0;
    if (cat && normalizeArabic(cat.name).indexOf(normalizedQuery) === 0) return 1;
    if (normalizeArabic(dish.name).indexOf(normalizedQuery) !== -1) return 2;
    return 3;
  }
  matches.sort(function (a, b) {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    return (a.name || "").localeCompare(b.name || "", "ar");
  });

  const groups = [];
  const groupByKey = {};
  matches.forEach(function (dish) {
    const cat = categoryById[dish.categoryId];
    const key = cat ? ("cat-" + cat.id) : "no-category";
    if (!groupByKey[key]) {
      groupByKey[key] = { category: cat || null, title: cat ? cat.name : "بدون قسم", dishes: [] };
      groups.push(groupByKey[key]);
    }
    groupByKey[key].dishes.push(dish);
  });
  return groups;
}

function normalizeMealDigits(text) {
  return String(text || "")
    .replace(/[٠-٩]/g, function (ch) { return String(ch.charCodeAt(0) - 0x660); })
    .replace(/[۰-۹]/g, function (ch) { return String(ch.charCodeAt(0) - 0x6f0); })
    .replace(/٫/g, ".");
}

const MEAL_QTY_WORDS = { "نص": 0.5, "نصف": 0.5, "ربع": 0.25 };
const MEAL_UNIT_WORDS = ["قطع", "قطعة", "واحدة", "علبة", "زجاجة", "مج", "كوباية", "معلقة", "رغيف", "طبق"];

function mealTokenQuantity(token) {
  const clean = normalizeMealDigits(token).trim();
  if (Object.prototype.hasOwnProperty.call(MEAL_QTY_WORDS, clean)) return MEAL_QTY_WORDS[clean];
  if (clean === "½") return 0.5;
  if (clean === "¼") return 0.25;
  if (clean === "¾") return 0.75;
  const fraction = /^(\d+)\/(\d+)$/.exec(clean);
  if (fraction && Number(fraction[2]) > 0) return Number(fraction[1]) / Number(fraction[2]);
  if (/^\d+(\.\d+)?$/.test(clean)) return Number(clean);
  return null;
}

function tokenizeMealText(text) {
  const cleaned = normalizeMealDigits(text)
    // الرقم اللازق في الاسم يتفصل: "عيش1 طعميه3" و"3طعميه" و"عيش1.5".
    .replace(/([\u0600-\u06FFA-Za-z])(\d)/g, "$1 $2")
    .replace(/(\d)([\u0600-\u06FFA-Za-z])/g, "$1 $2")
    .replace(/[+،,;؛\n\r]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return [];
  const tokens = [];
  cleaned.split(" ").forEach(function (raw) {
    let token = raw.trim();
    if (!token || token === "و") return;
    // "و3" يعني فاصل وبعده رقم، لكن ما نشيلش الواو من أسماء زي "ورق عنب".
    if (token !== "ونص" && token.length > 1 && token.charAt(0) === "و" && mealTokenQuantity(token.slice(1)) !== null) {
      token = token.slice(1);
    }
    tokens.push(token);
  });
  return tokens;
}

// مطابقة اسم واحد: الاسم بالظبط، ثم اللي بيبدأ بيه، ثم اللي جواه، ثم اسم القسم.
function matchMealDishName(name, dishes, categories) {
  const query = normalizeArabic(name);
  if (!query) return { status: "unknown", dish: null, candidates: [] };
  const categoryById = {};
  (categories || []).forEach(function (cat) { categoryById[cat.id] = cat; });
  const all = dishes || [];

  const tiers = [
    all.filter(function (d) { return normalizeArabic(d.name) === query; }),
    all.filter(function (d) { return normalizeArabic(d.name).indexOf(query) === 0; }),
    all.filter(function (d) { return normalizeArabic(d.name).indexOf(query) !== -1; }),
    all.filter(function (d) {
      const cat = categoryById[d.categoryId];
      return cat && normalizeArabic(cat.name).indexOf(query) !== -1;
    })
  ];

  for (const candidates of tiers) {
    if (candidates.length === 1) return { status: "matched", dish: candidates[0], candidates: candidates };
    if (candidates.length > 1) {
      const sorted = candidates.slice().sort(function (a, b) {
        return (a.name || "").localeCompare(b.name || "", "ar");
      });
      return { status: "ambiguous", dish: null, candidates: sorted };
    }
  }
  // "وعيش" = واو عطف لازقة في الاسم، نجرب من غيرها بس لو الأصل مش معروف.
  if (query.length > 2 && query.charAt(0) === "و") {
    return matchMealDishName(query.slice(1), dishes, categories);
  }
  return { status: "unknown", dish: null, candidates: [] };
}

function stripLeadingMealUnitWord(words, dishes, categories) {
  if (words.length < 2) return words;
  const first = normalizeArabic(words[0]);
  const isUnit = MEAL_UNIT_WORDS.some(function (unit) { return normalizeArabic(unit) === first; });
  if (!isUnit) return words;
  const rest = words.slice(1);
  // نشيل كلمة الوحدة بس لو اللي بعدها اسم أكلة معروف فعلًا.
  return matchMealDishName(rest.join(" "), dishes, categories).status !== "unknown" ? rest : words;
}

// فهم وجبة مكتوبة كلها بقواعد بسيطة، من غير حفظ ومن غير تخمين عند الغموض.
function parseMealText(text, dishes, categories, lastQuantityByDishId) {
  const tokens = tokenizeMealText(text);
  const rows = [];
  if (tokens.length === 0) return rows;

  // الرقم قبل الاسم لو النص بدأ برقم، أو بدأ بوحدة زي "رغيف عيش + 3 طعمية".
  // غير كده الرقم بيبقى بعد الاسم زي "طعمية 3".
  const startsWithUnitWord = MEAL_UNIT_WORDS.some(function (unit) {
    return normalizeArabic(unit) === normalizeArabic(tokens[0]);
  });
  const startsWithNumber = mealTokenQuantity(tokens[0]) !== null ||
    (startsWithUnitWord && tokens.some(function (token) { return mealTokenQuantity(token) !== null; }));
  let index = 0;

  function isQtyAt(i) {
    return i < tokens.length && mealTokenQuantity(tokens[i]) !== null;
  }
  function isHalfExtraAt(i) {
    return i < tokens.length && normalizeArabic(tokens[i]) === normalizeArabic("ونص");
  }

  while (index < tokens.length) {
    let quantity = null;
    let quantityExplicit = false;

    if (startsWithNumber && isQtyAt(index)) {
      quantity = mealTokenQuantity(tokens[index]);
      quantityExplicit = true;
      index++;
      if (isHalfExtraAt(index)) { quantity += 0.5; index++; }
    }

    // حدود الاسم: لحد الرقم اللي بعده أو آخر النص.
    let boundary = index;
    while (boundary < tokens.length && !isQtyAt(boundary) && !isHalfExtraAt(boundary)) boundary++;
    let nameWords = tokens.slice(index, boundary);
    if (nameWords.length === 0) {
      // رقم لوحده من غير اسم: نتجاهله بدل ما نخترع أكلة.
      index = boundary + (boundary < tokens.length ? 1 : 0);
      continue;
    }

    // أطول مجموعة كلمات معروفة الأول، عشان "بيض مقلي" تتفهم كاسم واحد.
    let consumed = nameWords.length;
    let match = { status: "unknown", dish: null, candidates: [] };
    let chosenWords = nameWords;
    for (let length = nameWords.length; length >= 1; length--) {
      const trialWords = stripLeadingMealUnitWord(nameWords.slice(0, length), dishes, categories);
      const trial = matchMealDishName(trialWords.join(" "), dishes, categories);
      if (trial.status !== "unknown") {
        consumed = length;
        chosenWords = trialWords;
        match = trial;
        break;
      }
    }
    if (match.status === "unknown") {
      chosenWords = nameWords;
      consumed = nameWords.length;
    }
    index += consumed;

    if (!startsWithNumber) {
      if (isQtyAt(index)) {
        quantity = mealTokenQuantity(tokens[index]);
        quantityExplicit = true;
        index++;
        if (isHalfExtraAt(index)) { quantity += 0.5; index++; }
        // "لفت مخلل 3 قطع": كلمة الوحدة بعد الرقم مش أكلة جديدة.
        if (index < tokens.length &&
            MEAL_UNIT_WORDS.some(function (unit) { return normalizeArabic(unit) === normalizeArabic(tokens[index]); }) &&
            (index + 1 >= tokens.length || isQtyAt(index + 1))) {
          index++;
        }
      } else if (isHalfExtraAt(index)) {
        quantity = 1.5;
        quantityExplicit = true;
        index++;
      }
    } else if (isHalfExtraAt(index)) {
      quantity = (quantity === null ? 1 : quantity) + 0.5;
      quantityExplicit = true;
      index++;
    }

    if (quantity === null || !(quantity > 0)) {
      const lastQty = (match.status === "matched" && lastQuantityByDishId)
        ? Number(lastQuantityByDishId[match.dish.id])
        : null;
      quantity = (lastQty > 0) ? lastQty : 1;
    }

    rows.push({
      rawName: chosenWords.join(" "),
      quantity: Number(Number(quantity).toFixed(2)),
      quantityExplicit: quantityExplicit,
      status: match.status,
      dish: match.dish,
      candidates: match.candidates
    });
  }
  return rows;
}

function repeatedMealDateString(dateObj) {
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, "0");
  const day = String(dateObj.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

function repeatedMealMinutes(timeStr) {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(timeStr || ""));
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

// أحدث وجبة في آخر 7 أيام في حدود ساعة من دلوقتي، بشرط مفيش وجبة قريبة النهاردة.
function findRepeatedMealCandidate(occasions, currentDate) {
  const todayStr = repeatedMealDateString(currentDate);
  const nowMinutes = currentDate.getHours() * 60 + currentDate.getMinutes();
  const all = occasions || [];

  const loggedNearNowToday = all.some(function (occ) {
    if (occ.date !== todayStr) return false;
    const minutes = repeatedMealMinutes(occ.time);
    return minutes !== null && Math.abs(minutes - nowMinutes) <= 60;
  });
  if (loggedNearNowToday) return null;

  const oldest = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate() - 7);
  const oldestStr = repeatedMealDateString(oldest);
  const candidates = all
    .filter(function (occ) {
      return occ.date && occ.date >= oldestStr && occ.date < todayStr;
    })
    .map(function (occ) {
      const minutes = repeatedMealMinutes(occ.time);
      return { occasion: occ, diff: minutes === null ? null : Math.abs(minutes - nowMinutes) };
    })
    .filter(function (entry) { return entry.diff !== null && entry.diff <= 60; })
    .sort(function (a, b) {
      const ka = (a.occasion.date || "") + " " + (a.occasion.time || "");
      const kb = (b.occasion.date || "") + " " + (b.occasion.time || "");
      if (ka !== kb) return kb.localeCompare(ka);
      return (b.occasion.id || 0) - (a.occasion.id || 0);
    });

  return candidates.length > 0 ? candidates[0].occasion : null;
}

function repeatedMealDayLabel(occasionDate, currentDate) {
  const today = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate());
  const parts = String(occasionDate || "").split("-").map(Number);
  if (parts.length !== 3 || parts.some(function (n) { return !n; })) return "";
  const then = new Date(parts[0], parts[1] - 1, parts[2]);
  const days = Math.round((today - then) / 86400000);
  if (days === 1) return "امبارح";
  if (days === 2) return "من يومين";
  if (days > 2) return "من " + days + " أيام";
  return "";
}
// SLICE2E_PURE_END

// ==========================================
// 1. التنقل الداخلي في تاب الأكل
// ==========================================
const subnavMealsBtn = document.getElementById("subnav-meals-btn");
const subnavWeeklyBtn = document.getElementById("subnav-weekly-btn");
const subnavDishesBtn = document.getElementById("subnav-dishes-btn");
const subnavNeedsBtn = document.getElementById("subnav-needs-btn");
const needsNumbersBadge = document.getElementById("needs-numbers-badge");
const foodMealsView = document.getElementById("food-meals-view");
const foodWeeklyView = document.getElementById("food-weekly-view");
const foodDishesView = document.getElementById("food-dishes-view");
const foodNeedsView = document.getElementById("food-needs-numbers-view");

function switchFoodSubView(view) {
  subnavMealsBtn.classList.toggle("active", view === "meals");
  subnavWeeklyBtn.classList.toggle("active", view === "weekly");
  subnavDishesBtn.classList.toggle("active", view === "dishes");
  if (subnavNeedsBtn) subnavNeedsBtn.classList.toggle("active", view === "needs");

  const mealEditorView = document.getElementById("meal-editor-view");
  if (mealEditorView) mealEditorView.style.display = "none";
  foodMealsView.style.display = (view === "meals") ? "block" : "none";
  foodWeeklyView.style.display = (view === "weekly") ? "block" : "none";
  foodDishesView.style.display = (view === "dishes") ? "block" : "none";
  if (foodNeedsView) foodNeedsView.style.display = (view === "needs") ? "block" : "none";

  if (window.navLayerOpened && window.navLayerClosed) {
    if (view === "meals") navLayerClosed("food-subview");
    else navLayerOpened("food-subview");
  }
  if (view === "weekly") {
    showWeeklyView();
  } else if (view === "needs") {
    renderNeedsNumbersView();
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

if (subnavNeedsBtn) {
  subnavNeedsBtn.addEventListener("click", function () {
    switchFoodSubView("needs");
  });
}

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
        showFastToast("القسم ده فيه أطباق، امسحها أو انقلها الأول", false, null);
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
    showFastToast("القسم ده موجود بالفعل", false, null);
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
const dishCaloriesLabel = document.getElementById("dish-calories-label");
const dishNumbersForNote = document.getElementById("dish-numbers-for-note");
const dishProteinInput = document.getElementById("dish-protein");
const dishCarbsInput = document.getElementById("dish-carbs");
const dishFatInput = document.getElementById("dish-fat");
const dishSugarInput = document.getElementById("dish-sugar");
const dishSodiumInput = document.getElementById("dish-sodium");
const dishUnitMlInput = document.getElementById("dish-unit-ml");
const dishCaffeineInput = document.getElementById("dish-caffeine");
const dishUnitGramsInput = document.getElementById("dish-unit-grams");
const dishIsDietInput = document.getElementById("dish-is-diet");
const dishNutritionDetails = document.getElementById("dish-nutrition-details");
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
  "قطعة",
  "معلقة",
  "كوباية",
  "علبة",
  "زجاجة",
  "مج",
  "واحدة"
];

function currentDishFormUnit() {
  if (dishUnitSelect.value === "__custom__") {
    return dishCustomUnitInput.value.trim() || "طبق وسط";
  }
  return dishUnitSelect.value || "طبق وسط";
}

// الفورم يقول دايمًا الأرقام دي لكل إيه، زي "السعرات لكل قطعة".
function updateDishNumbersForLabel() {
  const unit = currentDishFormUnit();
  if (dishCaloriesLabel) {
    dishCaloriesLabel.firstChild.textContent = dishNumbersForText(unit) + " (تقريبية) ";
  }
  if (dishNumbersForNote) {
    dishNumbersForNote.textContent = "كل الأرقام اللي في الفورم ده لكل " + unit + " واحدة من طبقي.";
  }
}

dishUnitSelect.addEventListener("change", function () {
  if (dishUnitSelect.value === "__custom__") {
    dishCustomUnitLabel.style.display = "block";
    dishCustomUnitInput.focus();
  } else {
    dishCustomUnitLabel.style.display = "none";
    dishCustomUnitInput.value = "";
  }
  updateDishNumbersForLabel();
});

dishCustomUnitInput.addEventListener("input", updateDishNumbersForLabel);

function resetDishForm() {
  dishForm.reset();
  dishIsDietInput.checked = false;
  dishNutritionDetails.open = false;
  editingDishId = null;
  dishCustomUnitLabel.style.display = "none";
  dishCustomUnitInput.value = "";
  dishSubmitBtn.textContent = "إضافة طبق";
  dishCancelBtn.style.display = "none";
  updateDishNumbersForLabel();
}

dishCancelBtn.addEventListener("click", function () {
  resetDishForm();
});

// فتح فورم تعديل الطبق (تستخدم من قائمة الأطباق ومن شاشة "محتاجة أرقام")
function openDishForEdit(d, focusCalories) {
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

  dishCaloriesInput.value = hasCaloriesValue(d.calories) ? d.calories : "";
  dishProteinInput.value = (d.protein !== null && d.protein !== undefined) ? d.protein : "";
  dishCarbsInput.value = (d.carbs !== null && d.carbs !== undefined) ? d.carbs : "";
  dishFatInput.value = (d.fat !== null && d.fat !== undefined) ? d.fat : "";
  dishNutritionDetails.open = [d.protein, d.carbs, d.fat, d.sugar, d.sodium, d.unitMl, d.caffeine, d.unitGrams].some(function (value) {
    return value !== null && value !== undefined && value !== "";
  }) || d.isDiet === true;
  dishSugarInput.value = (d.sugar !== null && d.sugar !== undefined) ? d.sugar : "";
  dishSodiumInput.value = (d.sodium !== null && d.sodium !== undefined) ? d.sodium : "";
  dishUnitMlInput.value = (d.unitMl !== null && d.unitMl !== undefined) ? d.unitMl : "";
  dishCaffeineInput.value = (d.caffeine !== null && d.caffeine !== undefined) ? d.caffeine : "";
  dishUnitGramsInput.value = (d.unitGrams !== null && d.unitGrams !== undefined) ? d.unitGrams : "";
  dishIsDietInput.checked = d.isDiet === true;
  dishReliabilitySelect.value = normalizeReliability(d.reliability);

  dishSubmitBtn.textContent = "حفظ التعديل";
  dishCancelBtn.style.display = "block";
  updateDishNumbersForLabel();

  dishForm.scrollIntoView({ behavior: "smooth" });
  if (focusCalories) {
    dishCaloriesInput.focus();
  } else {
    dishNameInput.focus();
  }
}

async function showDishes() {
  const dishes = await db.dishes.toArray();
  const categories = await db.categories.toArray();
  const catMap = {};
  for (const c of categories) {
    catMap[c.id] = c.name;
  }

  const filterText = normalizeArabic(dishSearchInput.value);
  let filtered = dishes;
  if (filterText) {
    filtered = dishes.filter(function (d) {
      return d.name && dishSearchMatches(d, catMap[d.categoryId] || "", filterText);
    });
  }

  filtered.sort(function (a, b) {
    return (a.name || "").localeCompare(b.name || "", "ar");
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
      title.textContent = d.name + " ";
      if (d.isTemporary) {
        const tempBadge = document.createElement("span");
        tempBadge.className = "badge-temp";
        tempBadge.textContent = "مؤقت";
        title.appendChild(tempBadge);
      }
      info.appendChild(title);

      const sub = document.createElement("div");
      sub.className = "dish-sub";

      const catName = catMap[d.categoryId] || "بدون قسم";
      const relText = reliabilityText(d.reliability);
      const calText = hasCaloriesValue(d.calories) ? (d.calories + " سعر") : "ناقص رقم";

      let desc = "القسم: " + catName;
      desc += " | " + dishNumbersForText(d.unit) + ": " + calText;
      desc += " | موثوقية " + relText;

      if (d.protein !== null && d.protein !== undefined && d.protein !== "") {
        desc += " | بروتين: " + Math.round(d.protein) + " جم";
      }
      if (d.carbs !== null && d.carbs !== undefined && d.carbs !== "") {
        desc += " | كارب: " + Math.round(d.carbs) + " جم";
      }
      if (d.fat !== null && d.fat !== undefined && d.fat !== "") {
        desc += " | دهون: " + Math.round(d.fat) + " جم";
      }
      if (d.sugar !== null && d.sugar !== undefined && d.sugar !== "") {
        desc += " | سكر: " + d.sugar + " جم";
      }
      if (d.sodium !== null && d.sodium !== undefined && d.sodium !== "") {
        desc += " | صوديوم: " + d.sodium + " ملجم";
      }
      if (d.unitMl !== null && d.unitMl !== undefined && d.unitMl !== "") {
        desc += " | الحجم: " + d.unitMl + " مل";
      }
      if (d.caffeine !== null && d.caffeine !== undefined && d.caffeine !== "") {
        desc += " | كافيين: " + d.caffeine + " ملجم";
      }
      if (d.unitGrams !== null && d.unitGrams !== undefined && d.unitGrams !== "") {
        desc += " | وزن الوحدة: " + d.unitGrams + " جم";
      }
      if (d.isDiet === true) {
        desc += " | دايت / من غير سكر";
      }
      const consistencyNote = dishMacroConsistencyNote(d);
      if (consistencyNote) {
        desc += " | " + consistencyNote;
      }

      sub.textContent = desc;
      info.appendChild(sub);

      const actions = document.createElement("div");
      actions.className = "dish-actions";

      if (d.isTemporary) {
        const permBtn = document.createElement("button");
        permBtn.type = "button";
        permBtn.className = "pill-btn";
        permBtn.textContent = "اجعله دائم";
        permBtn.addEventListener("click", async function () {
          await db.dishes.update(d.id, { isTemporary: false });
          await showDishes();
          await renderNeedsNumbersView();
        });
        actions.appendChild(permBtn);
      }

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "edit-btn";
      editBtn.textContent = "تعديل";
      editBtn.addEventListener("click", function () {
        openDishForEdit(d, false);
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
        }
      });

      actions.appendChild(editBtn);
      actions.appendChild(del);

      li.appendChild(info);
      li.appendChild(actions);
      dishListEl.appendChild(li);
    }
  }

  await updateNeedsNumbersBadge();
}

dishSearchInput.addEventListener("input", function () {
  showDishes();
});

dishForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  const name = dishNameInput.value.trim();
  const categoryId = dishCategorySelect.value ? Number(dishCategorySelect.value) : null;

  let unit = dishUnitSelect.value;
  if (unit === "__custom__") {
    unit = dishCustomUnitInput.value.trim() || "طبق وسط";
  }

  const calories = dishCaloriesInput.value !== "" ? Number(dishCaloriesInput.value) : null;
  const protein = dishProteinInput.value !== "" ? Number(dishProteinInput.value) : null;
  const carbs = dishCarbsInput.value !== "" ? Number(dishCarbsInput.value) : null;
  const fat = dishFatInput.value !== "" ? Number(dishFatInput.value) : null;
  const sugar = dishSugarInput.value !== "" ? Number(dishSugarInput.value) : null;
  const sodium = dishSodiumInput.value !== "" ? Number(dishSodiumInput.value) : null;
  const unitMl = dishUnitMlInput.value !== "" ? Number(dishUnitMlInput.value) : null;
  const caffeine = dishCaffeineInput.value !== "" ? Number(dishCaffeineInput.value) : null;
  const unitGrams = dishUnitGramsInput.value !== "" ? Number(dishUnitGramsInput.value) : null;
  const isDiet = dishIsDietInput.checked ? true : null;
  const reliability = normalizeReliability(dishReliabilitySelect.value);

  if (!name) {
    showFastToast("اكتب اسم الطبق الأول", false, null);
    return;
  }

  const allDishes = await db.dishes.toArray();
  const duplicate = findDuplicateDish(name, editingDishId, allDishes);

  if (duplicate) {
    showFastToast("في طبق بنفس الاسم: " + duplicate.name, false, null, null, "استخدم الموجود", function () {
      switchFoodSubView("dishes");
      openDishForEdit(duplicate, false);
    });
    return;
  }

  const dishData = {
    name: name,
    categoryId: categoryId,
    unit: unit,
    calories: calories,
    protein: protein,
    carbs: carbs,
    fat: fat,
    sugar: sugar,
    sodium: sodium,
    unitMl: unitMl,
    caffeine: caffeine,
    unitGrams: unitGrams,
    isDiet: isDiet,
    reliability: reliability
  };

  if (editingDishId !== null) {
    await db.dishes.update(editingDishId, dishData);
  } else {
    dishData.isTemporary = false;
    await db.dishes.add(dishData);
  }

  resetDishForm();
  await showDishes();
  if (foodNeedsView && foodNeedsView.style.display === "block") {
    await renderNeedsNumbersView();
  }
});

// ==========================================
// 4. التنقل بين الأيام والأصناف المؤقتة
// ==========================================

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

// إنشاء أو إيجاد صنف مؤقت عند اختيار "أكلت حاجة تانية"
async function createOrGetTempDish(name, unit, approxCalories) {
  const trimmed = name.trim();
  const allDishes = await db.dishes.toArray();
  const existing = findDuplicateDish(trimmed, null, allDishes);
  if (existing) {
    return existing;
  }

  const newDish = {
    name: trimmed,
    categoryId: null,
    unit: unit || "طبق وسط",
    calories: hasCaloriesValue(approxCalories) ? Number(approxCalories) : null,
    protein: null,
    carbs: null,
    fat: null,
    sugar: null,
    sodium: null,
    unitMl: null,
    caffeine: null,
    unitGrams: null,
    isDiet: null,
    reliability: "low",
    isTemporary: true
  };
  const id = await db.dishes.add(newDish);
  newDish.id = id;
  return newDish;
}

// ترقية الصنف المؤقت إلى صنف دائم تلقائياً لو اتسجل مرتين أو أكتر
async function promoteEligibleTemporaryDishes(dishIds) {
  const uniqueIds = Array.from(new Set((dishIds || []).filter(function (id) {
    return id !== null && id !== undefined;
  })));
  const promotedNames = [];

  for (const id of uniqueIds) {
    const dish = await db.dishes.get(id);
    if (dish && dish.isTemporary) {
      const count = await db.occasionItems.where("dishId").equals(id).count();
      if (count >= 2) {
        await db.dishes.update(id, { isTemporary: false });
        promotedNames.push(dish.name);
      }
    }
  }

  return promotedNames;
}

// تحديث كل شاشات وشارات الأكل بعد أي تغيير
async function refreshAllFoodViews() {
  await showDishes();
  await showSavedMeals();
  await showLoggedMeals();
  await updateHomeCaloriesSummary();
  await updateNeedsNumbersBadge();
  await updateWeighOnceReminder();
  await updateFoodReminderDot();
  if (foodWeeklyView && foodWeeklyView.style.display === "block") {
    await showWeeklyView();
  }
  if (foodNeedsView && foodNeedsView.style.display === "block") {
    await renderNeedsNumbersView();
  }
}

// الوجبات المحفوظة وسجل الوجبات
const savedMealsListEl = document.getElementById("saved-meals-list");
const loggedMealsListEl = document.getElementById("logged-meals-list");

// ملخص اليوم في شاشة الرئيسية
const todayCaloriesSummaryEl = document.getElementById("today-calories-summary");

// أزرار التنقل بين الأيام
prevDayBtn.addEventListener("click", function () {
  const parts = currentViewingDate.split("-");
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  d.setDate(d.getDate() - 1);
  currentViewingDate = formatDateString(d);
  selectedDayInput.value = currentViewingDate;
  showLoggedMeals();
});

nextDayBtn.addEventListener("click", function () {
  const parts = currentViewingDate.split("-");
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  d.setDate(d.getDate() + 1);
  currentViewingDate = formatDateString(d);
  selectedDayInput.value = currentViewingDate;
  showLoggedMeals();
});

todayBtn.addEventListener("click", function () {
  currentViewingDate = formatDateString(new Date());
  selectedDayInput.value = currentViewingDate;
  showLoggedMeals();
});

selectedDayInput.addEventListener("change", function () {
  if (selectedDayInput.value) {
    currentViewingDate = selectedDayInput.value;
    showLoggedMeals();
  }
});

// ==========================================
// 5. الوجبات الجاهزة المحفوظة (Saved Meals)
// ==========================================
async function showSavedMeals() {
  const saved = await db.savedMeals.toArray();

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
      return it.label + " (" + formatQuantityWithUnit(it.multiplier, it.unit) + ")";
    }).join("، ");
    sub.textContent = itemNames || "بدون أصناف";
    info.appendChild(sub);

    const actions = document.createElement("div");
    actions.className = "dish-actions";

    const loadBtn = document.createElement("button");
    loadBtn.type = "button";
    loadBtn.className = "edit-btn";
    loadBtn.textContent = "افتحها في الشيت";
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

async function loadSavedMealItems(savedMeal) {
  if (!savedMeal || !savedMeal.items || savedMeal.items.length === 0) return;
  await openFastLogSheet();
  await addSavedMealToFastBasket(savedMeal);
}

// ==========================================
// 6. حساب ملخص اليوم وعرض سجل وجبات اليوم المحدد
// ==========================================

async function getDaySummary(dateStr) {
  const occasions = await db.eatingOccasions.where("date").equals(dateStr).toArray();
  let itemCount = 0;
  let totalCal = 0;
  let missingCount = 0;
  const allItems = [];

  for (const occ of occasions) {
    const items = await db.occasionItems.where("occasionId").equals(occ.id).toArray();
    for (const it of items) {
      itemCount++;
      allItems.push(it);
      if (hasCaloriesValue(it.calories)) {
        totalCal += Number(it.calories);
      } else {
        missingCount++;
      }
    }
  }

  const macroSummary = summarizeMacros(allItems);
  return {
    occasionCount: occasions.length,
    itemCount: itemCount,
    roundedCal: Math.round(totalCal / 5) * 5,
    missingCount: missingCount,
    protein: macroSummary.protein,
    carbs: macroSummary.carbs,
    fat: macroSummary.fat,
    missingMacrosCount: macroSummary.missingCount,
    weakestRel: weakestReliability(allItems)
  };
}

function buildDaySummaryHtml(summary, isToday) {
  if (summary.itemCount === 0) {
    return '<p class="summary-empty">' +
      (isToday ? "لسه ما سجلتش أكل النهاردة" : "مفيش أكل مسجل في اليوم ده") + "</p>";
  }
  function tile(label, value, unit) {
    return '<div class="stat-tile"><span>' + label + "</span><strong>" +
      value + (unit ? ' <small>' + unit + "</small>" : "") + "</strong></div>";
  }
  let html = '<div class="stat-tiles">' +
    tile("سعرات", "≈ " + summary.roundedCal, "سعر") +
    tile("بروتين", summary.protein === null || summary.protein === undefined ? "ناقص" : "≈ " + Math.round(summary.protein), summary.protein === null || summary.protein === undefined ? "" : "جم") +
    tile("وجبات", summary.occasionCount, "") +
    "</div>";
  const notes = [];
  if (summary.missingCount > 0) notes.push(formatMissingCountText(summary.missingCount));
  if (summary.missingMacrosCount > 0) notes.push(formatMissingMacrosText(summary.missingMacrosCount));
  html += '<p class="summary-notes">' +
    (notes.length ? '<span class="badge-missing">' + notes.join(" · ") + "</span> " : "") +
    '<span class="badge ' + reliabilityBadgeClass(summary.weakestRel) + '">موثوقية ' +
    reliabilityText(summary.weakestRel) + "</span></p>";
  return html;
}

async function showLoggedMeals() {
  const occasions = await db.eatingOccasions.where("date").equals(currentViewingDate).toArray();
  occasions.sort(function (a, b) {
    return (a.time || "").localeCompare(b.time || "");
  });

  loggedMealsListEl.innerHTML = "";

  const isToday = (currentViewingDate === formatDateString(new Date()));
  const daySummary = await getDaySummary(currentViewingDate);

  if (occasions.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-msg";
    empty.textContent = "مفيش وجبات مسجلة في اليوم ده (" + currentViewingDate + ")";
    loggedMealsListEl.appendChild(empty);

    daySummaryCalories.innerHTML = buildDaySummaryHtml(daySummary, isToday);
    daySummaryCalories.className = "";
    return;
  }

  for (const occ of occasions) {
    const items = await db.occasionItems.where("occasionId").equals(occ.id).toArray();

    let mealCal = 0;
    let mealMissing = 0;
    items.forEach(function (it) {
      if (hasCaloriesValue(it.calories)) {
        mealCal += Number(it.calories);
      } else {
        mealMissing++;
      }
    });

    const roundedMealCal = Math.round(mealCal / 5) * 5;
    const mealRel = weakestReliability(items);

    const card = document.createElement("div");
    card.className = "occasion-card";

    const header = document.createElement("div");
    header.className = "occasion-header";

    const titleDiv = document.createElement("div");
    const nameStr = mealCardTitle(occ, items);
    const timeStr = occ.time ? (" - " + occ.time) : "";
    const titleStrong = document.createElement("strong");
    titleStrong.textContent = nameStr;
    const titleSmall = document.createElement("small");
    titleSmall.style.color = "var(--muted)";
    titleSmall.textContent = " (" + occ.date + timeStr + ")";
    titleDiv.appendChild(titleStrong);
    titleDiv.appendChild(titleSmall);
    card.style.cursor = "pointer";
    card.addEventListener("click", function () {
      openMealEditor(occ.id);
    });

    const badgeWrap = document.createElement("div");
    badgeWrap.style.display = "flex";
    badgeWrap.style.flexWrap = "wrap";
    badgeWrap.style.gap = "4px";
    badgeWrap.style.alignItems = "center";

    const calBadge = document.createElement("span");
    calBadge.className = "badge " + reliabilityBadgeClass(mealRel);
    let badgeText = "≈ " + roundedMealCal + " سعر (" + reliabilityText(mealRel) + ")";
    if (mealMissing > 0 && mealCal === 0) {
      badgeText = formatMissingCountText(mealMissing) + " (" + reliabilityText(mealRel) + ")";
    } else if (mealMissing > 0) {
      badgeText = "≈ " + roundedMealCal + " سعر | " + formatMissingCountText(mealMissing) + " (" + reliabilityText(mealRel) + ")";
    }
    calBadge.textContent = badgeText;
    badgeWrap.appendChild(calBadge);

    header.appendChild(titleDiv);
    header.appendChild(badgeWrap);
    card.appendChild(header);

    const macroLine = document.createElement("div");
    macroLine.style.fontSize = "0.85rem";
    macroLine.style.color = "var(--text)";
    macroLine.style.marginTop = "4px";
    macroLine.textContent = formatMacroTotalsText(items);
    card.appendChild(macroLine);

    const ul = document.createElement("ul");
    ul.className = "occasion-items-list";

    items.forEach(function (it) {
      const li = document.createElement("li");

      const itemInfo = document.createElement("span");
      let itemText = it.label + " — " + formatQuantityWithUnit(it.multiplier, it.unit);
      if (it.grams) itemText += " [" + it.grams + " جم]";
      itemInfo.textContent = itemText + " — ";

      if (hasCaloriesValue(it.calories)) {
        const calSpan = document.createElement("span");
        calSpan.textContent = it.calories + " سعر ";
        itemInfo.appendChild(calSpan);
      } else {
        const missSpan = document.createElement("span");
        missSpan.className = "badge-missing";
        missSpan.textContent = "ناقص رقم";
        itemInfo.appendChild(missSpan);
        itemInfo.appendChild(document.createTextNode(" "));
      }

      const relTag = document.createElement("span");
      relTag.className = "badge " + reliabilityBadgeClass(it.reliability);
      relTag.textContent = reliabilityText(it.reliability);
      itemInfo.appendChild(relTag);

      const itemDelBtn = document.createElement("button");
      itemDelBtn.type = "button";
      itemDelBtn.className = "delete-btn";
      itemDelBtn.style.padding = "2px 8px";
      itemDelBtn.style.fontSize = "0.75rem";
      itemDelBtn.textContent = "×";
      itemDelBtn.title = "مسح هذا الصنف من الوجبة";
      itemDelBtn.setAttribute("aria-label", "مسح " + it.label + " من الوجبة");
      itemDelBtn.addEventListener("click", async function (e) {
        e.stopPropagation();
        await deleteMealItemWithUndo(occ, it, items.length);
      });

      li.appendChild(itemInfo);
      li.appendChild(itemDelBtn);
      ul.appendChild(li);
    });

    card.appendChild(ul);

    if (occ.note) {
      const noteP = document.createElement("div");
      noteP.style.fontSize = "0.85rem";
      noteP.style.color = "var(--muted)";
      noteP.style.marginTop = "4px";
      noteP.textContent = "ملاحظة: " + occ.note;
      card.appendChild(noteP);
    }

    const actions = document.createElement("div");
    actions.className = "dish-actions";
    actions.style.flexWrap = "wrap";
    actions.style.marginTop = "10px";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "edit-btn";
    editBtn.textContent = "تعديل الوجبة";
    editBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      openMealEditor(occ.id);
    });

    // حفظ مباشر بالاسم المقترح مع تراجع، من غير خطوة تأكيد اسم.
    async function saveAsRepeatedMeal() {
      const baseName = mealCardTitle(occ, items).trim() || "وجبة متكررة";
      const allSaved = await db.savedMeals.toArray();
      const taken = {};
      allSaved.forEach(function (m) { taken[m.name.trim().toLowerCase()] = true; });
      let name = baseName;
      let suffix = 2;
      while (taken[name.toLowerCase()]) { name = baseName + " (" + suffix + ")"; suffix++; }
      const savedId = await db.savedMeals.add({
        name: name,
        items: items.map(function (it) {
          return {
            dishId: it.dishId, label: it.label, unit: it.unit,
            multiplier: it.multiplier, grams: it.grams, calories: it.calories,
            unitCalories: it.unitCalories, protein: it.protein, carbs: it.carbs,
            fat: it.fat, unitProtein: it.unitProtein, unitCarbs: it.unitCarbs,
            unitFat: it.unitFat, unitGrams: it.unitGrams, sugar: it.sugar,
            sodium: it.sodium, reliability: normalizeReliability(it.reliability)
          };
        })
      });
      showFastToast('تم حفظ "' + name + '" كوجبة متكررة', true, null, async function () {
        await db.savedMeals.delete(savedId);
        await showSavedMeals();
        if (typeof renderFastSavedMeals === "function") await renderFastSavedMeals();
        showFastToast("اتلغى حفظ الوجبة المتكررة", false, null);
      });
      await showSavedMeals();
      if (typeof renderFastSavedMeals === "function") await renderFastSavedMeals();
    }

    actions.appendChild(editBtn);
    if (typeof woMakeMenu === "function") {
      actions.appendChild(woMakeMenu("قائمة الوجبة", [
        { text: "احفظها كوجبة متكررة", action: function () { saveAsRepeatedMeal(); } },
        { text: "مسح الوجبة", danger: true, action: function () { deleteMealWithUndo(occ, items); } }
      ]));
    }
    card.appendChild(actions);

    loggedMealsListEl.appendChild(card);
  }

  // تحديث كارت ملخص اليوم المحدد
  daySummaryCalories.innerHTML = buildDaySummaryHtml(daySummary, isToday);
  daySummaryCalories.className = "";
}

// تحديث سطر سعرات اليوم في تاب الرئيسية
async function updateHomeCaloriesSummary() {
  if (!todayCaloriesSummaryEl) return;
  const todayStr = formatDateString(new Date());
  const summary = await getDaySummary(todayStr);
  todayCaloriesSummaryEl.innerHTML = buildDaySummaryHtml(summary, true);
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
  const mealsPerDay = {};
  occasions.forEach(function (occasion) {
    mealsPerDay[occasion.date] = (mealsPerDay[occasion.date] || 0) + 1;
  });
  const daysLogged = Object.keys(mealsPerDay).filter(function (date) {
    return mealsPerDay[date] >= 2;
  }).length;

  if (daysLogged < 14) {
    return {
      ready: false,
      daysLogged: daysLogged,
      message: "لسه بدري (التقييم وحد السعرات بيظهروا بعد أسبوعين من تسجيل الأكل — متسجل حالياً: " + daysLogged + " من 14 يوم)."
    };
  }

  return {
    ready: true,
    daysLogged: daysLogged,
    message: "تم اكتمال أسبوعين من التسجيل! تقييم النمط الأسبوعي هيكون جاهز في الشريحة 4."
  };
}

async function showWeeklyView() {
  const friday = new Date(currentWeekSaturday.getFullYear(), currentWeekSaturday.getMonth(), currentWeekSaturday.getDate() + 6);
  const satStr = formatDateString(currentWeekSaturday);
  const friStr = formatDateString(friday);

  weekRangeLabel.innerHTML = "<bdi dir=\"ltr\" class=\"ltr-date\">" + satStr + "</bdi> إلى <bdi dir=\"ltr\" class=\"ltr-date\">" + friStr + "</bdi>";

  weeklyDaysListEl.innerHTML = "";

  let weekTotalCalories = 0;
  let weekMissingCount = 0;
  let loggedDaysCount = 0;
  const todayStr = formatDateString(new Date());

  for (let i = 0; i < 7; i++) {
    const dayDate = new Date(currentWeekSaturday.getFullYear(), currentWeekSaturday.getMonth(), currentWeekSaturday.getDate() + i);
    const dayStr = formatDateString(dayDate);
    const dayName = ARABIC_DAYS_OF_WEEK[i];

    const summary = await getDaySummary(dayStr);

    const row = document.createElement("div");
    row.className = "weekly-day-row" + (dayStr === todayStr ? " is-today" : "");

    const nameCol = document.createElement("span");
    nameCol.innerHTML = dayName + " (<bdi dir=\"ltr\" class=\"ltr-date\">" + dayStr + "</bdi>)";

    const calCol = document.createElement("span");
    if (summary.itemCount > 0) {
      calCol.className = "badge " + reliabilityBadgeClass(summary.weakestRel);
      let text = "حوالي " + summary.roundedCal + " سعر (" + reliabilityText(summary.weakestRel) + ")";
      if (summary.missingCount > 0) {
        text += " | " + formatMissingCountText(summary.missingCount);
        weekMissingCount += summary.missingCount;
      }
      text += " | بروتين ≈ " + Math.round(summary.protein || 0) +
        " | كارب ≈ " + Math.round(summary.carbs || 0) +
        " | دهون ≈ " + Math.round(summary.fat || 0) + " جم";
      if (summary.missingMacrosCount > 0) {
        text += " | " + formatMissingMacrosText(summary.missingMacrosCount);
      }
      calCol.textContent = text;
      weekTotalCalories += summary.roundedCal;
      loggedDaysCount++;
    } else {
      calCol.style.color = "var(--muted)";
      calCol.style.fontSize = "0.85rem";
      calCol.textContent = "بدون تسجيل";
    }

    row.appendChild(nameCol);
    row.appendChild(calCol);
    weeklyDaysListEl.appendChild(row);
  }

  // تحديث إجمالي ومتوسط الأسبوع
  const roundedWeekTotal = Math.round(weekTotalCalories / 5) * 5;
  weeklyTotalCalEl.textContent = roundedWeekTotal + " سعر" + (weekMissingCount > 0 ? " (" + formatMissingCountText(weekMissingCount) + ")" : "");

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
// 8. زرار الإضافة السريعة العائم (+) وشيت تسجيل الأكل السريع
// ==========================================
const floatingAddBtn = document.getElementById("floating-add-btn");
const quickAddModal = document.getElementById("quick-add-modal");
const quickAddBackdrop = document.getElementById("quick-add-backdrop");
const qaCloseBtn = document.getElementById("qa-close-btn");
const qaWeightBtn = document.getElementById("qa-weight-btn");
const qaMealBtn = document.getElementById("qa-meal-btn");

// فتح وقفل قائمة الإضافة السريعة العائمة
function openQuickAdd() {
  quickAddModal.style.display = "flex";
  if (window.navLayerOpened) navLayerOpened("quick-add");
}

function closeQuickAdd() {
  quickAddModal.style.display = "none";
  if (window.navLayerClosed) navLayerClosed("quick-add");
}

floatingAddBtn.addEventListener("click", function () {
  const foodTab = document.getElementById("tab-food");
  if (foodTab && foodTab.classList.contains("active")) {
    openFastLogSheet();
  } else {
    openQuickAdd();
  }
});
quickAddBackdrop.addEventListener("click", function () {
  if (window.navRequestClose) navRequestClose("quick-add", closeQuickAdd); else closeQuickAdd();
});
qaCloseBtn.addEventListener("click", function () {
  if (window.navRequestClose) navRequestClose("quick-add", closeQuickAdd); else closeQuickAdd();
});

qaWeightBtn.addEventListener("click", function () {
  closeQuickAdd();
  if (typeof showTab === "function") {
    showTab("home");
  }
  setTimeout(function () {
    const weightDetails = document.getElementById("home-weight-details");
    if (weightDetails) weightDetails.open = true;
    const weightSec = document.getElementById("add-weight");
    if (weightSec) weightSec.scrollIntoView({ behavior: "smooth" });
    const valInput = document.getElementById("weight-value");
    if (valInput) valInput.focus();
  }, 100);
});

qaMealBtn.addEventListener("click", function () {
  closeQuickAdd();
  openFastLogSheet();
});

// شيت تسجيل الأكل السريع (Fast Logging Bottom Sheet)
const fastLogModal = document.getElementById("fast-log-modal");
const fastLogBackdrop = document.getElementById("fast-log-backdrop");
const fastLogClose = document.getElementById("fast-log-close");
const fastLogTitle = document.getElementById("fast-log-title");
const fastLogDate = document.getElementById("fast-log-date");
const fastLogTime = document.getElementById("fast-log-time");
const fastDishSearch = document.getElementById("fast-dish-search");
const fastDishPickerChips = document.getElementById("fast-dish-picker-chips");
const fastBasketList = document.getElementById("fast-basket-list");
const basketEmptyMsg = document.getElementById("basket-empty-msg");
const fastBasketTotal = document.getElementById("fast-basket-total");
const fastSaveBtn = document.getElementById("fast-save-btn");
const fastEditActions = document.getElementById("fast-edit-actions");
const fastDeleteOccasionBtn = document.getElementById("fast-delete-occasion-btn");
const fastCancelEditBtn = document.getElementById("fast-cancel-edit-btn");

// صنف سريع غير مسجل
const fastCustomLabel = document.getElementById("fast-custom-label");
const fastCustomCalories = document.getElementById("fast-custom-calories");
const fastCustomAddBtn = document.getElementById("fast-custom-add-btn");

const fastToast = document.getElementById("fast-toast");
const toastText = document.getElementById("toast-text");
const toastEditBtn = document.getElementById("toast-edit-btn");
const toastUndoBtn = document.getElementById("toast-undo-btn");
const toastActionBtn = document.getElementById("toast-action-btn");
const fastMealTypeChips = document.getElementById("fast-meal-type-chips");
const fastMealNoteInput = document.getElementById("fast-meal-note");
const fastMealOptions = document.getElementById("fast-meal-options");
const fastMealNoteDetails = document.getElementById("fast-meal-note-details");
const mealEditorView = document.getElementById("meal-editor-view");
const mealEditorDate = document.getElementById("meal-editor-date");
const mealEditorTime = document.getElementById("meal-editor-time");
const mealEditorTypeChips = document.getElementById("meal-editor-type-chips");
const mealEditorNoteInput = document.getElementById("meal-editor-note");
const mealEditorSharedSlot = document.getElementById("meal-editor-shared-slot");
const fastSharedSlot = document.getElementById("fast-shared-slot");
const fastSharedContent = document.getElementById("fast-shared-content");

let fastBasketItems = [];
let fastEditingOccasionId = null;
let lastSavedOccasionId = null;
let toastTimeoutId = null;
let toastUndoAction = null;
let toastActionCallback = null;
let selectedMealType = "";
let isMealEditorOpen = false;
const MEAL_TYPES = ["فطار", "غداء", "عشاء", "سناك", "مشروب", "أخرى"];
// «سحور/إفطار» بيظهروا في أيام الصيام بس (fasting.js)، والتسجيل العادي زي ما هو.
const FASTING_MEAL_TYPES = ["سحور", "إفطار"];
function mealTypesForDate(dateStr) {
  const extra = (typeof fastingMealTypesForDate === "function")
    ? fastingMealTypesForDate(dateStr) : [];
  const types = MEAL_TYPES.concat(extra);
  // نوع محفوظ أصلًا يفضل ظاهر حتى لو اليوم اتغير، عشان ما يضيعش.
  if (selectedMealType && !types.includes(selectedMealType)) {
    types.push(selectedMealType);
  }
  return types;
}

const FAST_QTY_STEPS = [0.25, 0.5, 1, 1.5, 2, 3];
const FAST_QTY_LABELS = {
  0.25: "0.25",
  0.5: "0.5",
  1: "1",
  1.5: "1.5",
  2: "2",
  3: "3"
};

function getCurrentTimeString() {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, "0");
  const m = String(now.getMinutes()).padStart(2, "0");
  return h + ":" + m;
}

function renderMealTypeChips() {
  [[fastMealTypeChips, fastLogDate], [mealEditorTypeChips, mealEditorDate]]
  .forEach(function (pair) {
    const container = pair[0];
    if (!container) return;
    container.innerHTML = "";
    mealTypesForDate(pair[1] ? pair[1].value : "").forEach(function (type) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "saved-meal-chip";
      chip.textContent = type;
      if (selectedMealType === type) {
        chip.style.background = "var(--primary)";
        chip.style.color = "var(--on-primary)";
      }
      chip.addEventListener("click", function () {
        selectedMealType = selectedMealType === type ? "" : type;
        renderMealTypeChips();
      });
      container.appendChild(chip);
    });
  });
}

function refreshFastMealMetaSummary() {
  const el = document.getElementById("fast-meal-meta-summary");
  if (el && fastLogDate && fastLogTime) {
    el.textContent = "(" + fastLogDate.value + " " + fastLogTime.value + ")";
  }
}
if (fastLogDate) fastLogDate.addEventListener("change", refreshFastMealMetaSummary);
if (fastLogDate) fastLogDate.addEventListener("change", renderMealTypeChips);
if (mealEditorDate) mealEditorDate.addEventListener("change", renderMealTypeChips);
if (fastLogTime) fastLogTime.addEventListener("change", refreshFastMealMetaSummary);

function setMealOptions(mealType, note) {
  selectedMealType = (MEAL_TYPES.includes(mealType) ||
    FASTING_MEAL_TYPES.includes(mealType)) ? mealType : "";
  if (fastMealNoteInput) fastMealNoteInput.value = note || "";
  if (mealEditorNoteInput) mealEditorNoteInput.value = note || "";
  if (fastMealOptions) fastMealOptions.open = false;
  if (fastMealNoteDetails) fastMealNoteDetails.open = !!note;
  renderMealTypeChips();
}

// فتح شيت تسجيل الأكل السريع
async function openFastLogSheet(editOccasionId = null) {
  if (editOccasionId) {
    fastEditingOccasionId = editOccasionId;
    const occ = await db.eatingOccasions.get(editOccasionId);
    if (!occ) return;
    fastLogTitle.textContent = "تعديل الوجبة (سريع)";
    fastLogDate.value = occ.date;
    fastLogTime.value = occ.time || getCurrentTimeString();
    const items = await db.occasionItems.where("occasionId").equals(editOccasionId).toArray();
    const dishesById = await getDishesById();
    fastBasketItems = items.map(function (it) {
      return resolveBasketItem(it, dishesById);
    });
    setMealOptions(occ.mealType || "", occ.note || "");
    fastSaveBtn.textContent = "حفظ التعديل";
    fastEditActions.style.display = "flex";
  } else {
    fastEditingOccasionId = null;
    fastLogTitle.textContent = "تسجيل وجبة سريعة";
    fastLogDate.value = formatDateString(new Date());
    fastLogTime.value = getCurrentTimeString();
    fastBasketItems = [];
    setMealOptions("", "");
    fastSaveBtn.textContent = "حفظ";
    fastEditActions.style.display = "none";
  }

  fastDishSearch.value = "";
  resetTextMealPreview();
  await computeFastPickerStats();
  await renderYesterdayMealSuggestion();
  await renderFastSavedMeals();
  await renderFastDishChips();
  renderFastBasket();
  refreshFastMealMetaSummary();
  const metaDetails = document.getElementById("fast-meal-meta");
  if (metaDetails) metaDetails.open = false;
  fastLogModal.style.display = "flex";
  if (window.navLayerOpened) navLayerOpened("fast-log");
}

function closeFastLogSheet() {
  fastLogModal.style.display = "none";
  if (window.navLayerClosed) navLayerClosed("fast-log");
}

async function openMealEditor(occasionId) {
  await openFastLogSheet(occasionId);
  if (!fastEditingOccasionId) return;
  closeFastLogSheet();
  mealEditorDate.value = fastLogDate.value;
  mealEditorTime.value = fastLogTime.value;
  mealEditorNoteInput.value = fastMealNoteInput.value;
  renderMealTypeChips();
  mealEditorSharedSlot.appendChild(fastSharedContent);
  foodMealsView.style.display = "none";
  foodWeeklyView.style.display = "none";
  foodDishesView.style.display = "none";
  if (foodNeedsView) foodNeedsView.style.display = "none";
  mealEditorView.style.display = "block";
  isMealEditorOpen = true;
  if (window.navLayerOpened) navLayerOpened("meal-editor");
  window.scrollTo(0, 0);
}

function closeMealEditor() {
  if (fastSharedContent && fastSharedSlot) fastSharedSlot.appendChild(fastSharedContent);
  mealEditorView.style.display = "none";
  isMealEditorOpen = false;
  if (window.navLayerClosed) navLayerClosed("meal-editor");
  switchFoodSubView("meals");
}

document.getElementById("meal-editor-back-btn").addEventListener("click", function () {
  if (window.navRequestClose) navRequestClose("meal-editor", closeMealEditor); else closeMealEditor();
});
document.getElementById("meal-editor-cancel-btn").addEventListener("click", function () {
  if (window.navRequestClose) navRequestClose("meal-editor", closeMealEditor); else closeMealEditor();
});
document.getElementById("meal-editor-save-btn").addEventListener("click", function () {
  saveFastMeal("editor");
});
document.getElementById("meal-editor-delete-btn").addEventListener("click", async function () {
  if (!fastEditingOccasionId) return;
  const occasion = await db.eatingOccasions.get(fastEditingOccasionId);
  const items = await db.occasionItems.where("occasionId").equals(fastEditingOccasionId).toArray();
  closeMealEditor();
  if (occasion) await deleteMealWithUndo(occasion, items);
});

fastLogClose.addEventListener("click", function () {
  if (window.navRequestClose) navRequestClose("fast-log", closeFastLogSheet); else closeFastLogSheet();
});
fastLogBackdrop.addEventListener("click", function () {
  if (window.navRequestClose) navRequestClose("fast-log", closeFastLogSheet); else closeFastLogSheet();
});
fastCancelEditBtn.addEventListener("click", function () {
  if (window.navRequestClose) navRequestClose("fast-log", closeFastLogSheet); else closeFastLogSheet();
});

// إضافة صنف "أكلت حاجة تانية" كصنف مؤقت من الشيت السريع
const fastOtherFoodDetails = document.getElementById("fast-other-food-details");
let fastTempSize = "طبق وسط";
document.querySelectorAll("#fast-temp-size-group .size-btn").forEach(function (btn) {
  btn.addEventListener("click", function () {
    document.querySelectorAll("#fast-temp-size-group .size-btn").forEach(function (b) {
      b.classList.remove("active");
    });
    btn.classList.add("active");
    fastTempSize = btn.getAttribute("data-fast-size") || "طبق وسط";
  });
});

if (fastCustomAddBtn) {
  fastCustomAddBtn.addEventListener("click", async function () {
    const name = fastCustomLabel.value.trim();
    if (!name) {
      showFastToast("اكتب اسم الصنف الأول", false, null);
      return;
    }
    const cals = fastCustomCalories.value !== "" ? Number(fastCustomCalories.value) : null;
    const tempDish = await createOrGetTempDish(name, fastTempSize, cals);

    // لو الصنف ده جاي من معاينة "اكتب أكلك كله"، نعلّمه إنه اتحل هناك
    // بدل ما يتحط في السلة مرتين. المستخدم لسه هيضغط "ضيف للسلة" بنفسه.
    const previewRows = parsedTextMealRows.filter(function (row) {
      return row.status === "unknown" && normalizeArabic(row.rawName) === normalizeArabic(tempDish.name);
    });
    if (previewRows.length > 0) {
      previewRows.forEach(function (row) {
        row.dish = tempDish;
        row.status = "matched";
        row.candidates = [];
      });
      fastCustomLabel.value = "";
      fastCustomCalories.value = "";
      if (fastOtherFoodDetails) fastOtherFoodDetails.open = false;
      renderTextMealPreview();
      await renderFastDishChips();
      await showDishes();
      await updateNeedsNumbersBadge();
      showFastToast("تمام، ارجع للمعاينة واضغط ضيف للسلة", false, null);
      return;
    }

    fastBasketItems.push({
      dishId: tempDish.id,
      label: tempDish.name,
      unit: tempDish.unit,
      multiplier: 1,
      calories: tempDish.calories,
      unitCalories: hasCaloriesValue(tempDish.calories) ? Number(tempDish.calories) : null,
      unitProtein: hasNumberValue(tempDish.protein) ? Number(tempDish.protein) : null,
      unitCarbs: hasNumberValue(tempDish.carbs) ? Number(tempDish.carbs) : null,
      unitFat: hasNumberValue(tempDish.fat) ? Number(tempDish.fat) : null,
      unitGrams: hasNumberValue(tempDish.unitGrams) ? Number(tempDish.unitGrams) : null,
      manualCalories: hasCaloriesValue(cals) ? Number(cals) : undefined,
      grams: null,
      sugar: null,
      sodium: null,
      reliability: "low"
    });

    fastCustomLabel.value = "";
    fastCustomCalories.value = "";
    if (fastOtherFoodDetails) fastOtherFoodDetails.open = false;

    await renderFastDishChips();
    renderFastBasket();
    await showDishes();
    await updateNeedsNumbersBadge();
  });
}

async function getDishesById() {
  const all = await db.dishes.toArray();
  const map = {};
  all.forEach(function (d) {
    map[d.id] = d;
  });
  return map;
}

// تحويل صنف محفوظ (من وجبة اتسجلت أو وجبة محفوظة) لصنف جاهز في السلة
// الأرقام المحفوظة في الوجبات هي إجمالي (بعد ضرب الكمية)، والسلة بتشتغل بالرقم للوحدة الواحدة
function resolveBasketItem(saved, dishesById) {
  const mult = (Number(saved.multiplier) > 0) ? Number(saved.multiplier) : 1;
  const savedCal = (saved.calories !== null && saved.calories !== undefined && saved.calories !== "")
    ? Number(saved.calories)
    : null;
  const dish = (saved.dishId !== null && saved.dishId !== undefined) ? dishesById[saved.dishId] : null;
  const hasUnitSnapshot = ["unitCalories", "unitProtein", "unitCarbs", "unitFat"].some(function (field) {
    return saved[field] !== undefined;
  });

  // لو الصنف عنده أرقام محفوظة للوحدة، نستخدمها هي مش أرقام الطبق الحالية.
  if (hasUnitSnapshot) {
    const unitCal = hasCaloriesValue(saved.unitCalories) ? Number(saved.unitCalories) : null;
    const expected = (unitCal !== null) ? Math.round(unitCal * mult) : null;
    return {
      dishId: (saved.dishId !== undefined) ? saved.dishId : null,
      label: saved.label || (dish ? dish.name : ""),
      unit: saved.unit || (dish ? dish.unit : null) || "طبق وسط",
      multiplier: mult,
      calories: unitCal,
      unitCalories: unitCal,
      unitProtein: hasNumberValue(saved.unitProtein) ? Number(saved.unitProtein) : null,
      unitCarbs: hasNumberValue(saved.unitCarbs) ? Number(saved.unitCarbs) : null,
      unitFat: hasNumberValue(saved.unitFat) ? Number(saved.unitFat) : null,
      unitGrams: hasNumberValue(saved.unitGrams) ? Number(saved.unitGrams) : (dish && hasNumberValue(dish.unitGrams) ? Number(dish.unitGrams) : null),
      manualCalories: (savedCal !== null && savedCal !== expected) ? savedCal : undefined,
      grams: saved.grams || null,
      sugar: hasNumberValue(saved.sugar) ? Number((Number(saved.sugar) / mult).toFixed(2)) : null,
      sodium: hasNumberValue(saved.sodium) ? Math.round(Number(saved.sodium) / mult) : null,
      reliability: saved.reliability || (dish ? dish.reliability : "estimate")
    };
  }

  if (dish) {
    const dishCal = (dish.calories !== null && dish.calories !== undefined) ? dish.calories : null;
    const expected = (dishCal !== null) ? Math.round(dishCal * mult) : null;
    // لو الرقم المحفوظ مختلف عن حسبة الطبق الحالية، يبقى رقم كتبته بإيدك أو رقم قديم: نحافظ عليه
    const keepSaved = (savedCal !== null && savedCal !== expected);
    return {
      dishId: dish.id,
      label: saved.label || dish.name,
      unit: dish.unit || saved.unit || "طبق وسط",
      multiplier: mult,
      calories: dishCal,
      unitCalories: dishCal,
      unitProtein: hasNumberValue(dish.protein) ? Number(dish.protein) : null,
      unitCarbs: hasNumberValue(dish.carbs) ? Number(dish.carbs) : null,
      unitFat: hasNumberValue(dish.fat) ? Number(dish.fat) : null,
      unitGrams: hasNumberValue(dish.unitGrams) ? Number(dish.unitGrams) : null,
      manualCalories: keepSaved ? savedCal : undefined,
      grams: saved.grams || null,
      sugar: dish.sugar,
      sodium: dish.sodium,
      reliability: dish.reliability || saved.reliability || "estimate"
    };
  }

  // صنف مخصص (مش مسجل في الأطباق) أو طبق اتمسح
  return {
    dishId: (saved.dishId !== undefined) ? saved.dishId : null,
    label: saved.label,
    unit: saved.unit || "صنف مخصص",
    multiplier: mult,
    calories: null,
    unitCalories: null,
    unitProtein: hasNumberValue(saved.protein) ? Number((Number(saved.protein) / mult).toFixed(2)) : null,
    unitCarbs: hasNumberValue(saved.carbs) ? Number((Number(saved.carbs) / mult).toFixed(2)) : null,
    unitFat: hasNumberValue(saved.fat) ? Number((Number(saved.fat) / mult).toFixed(2)) : null,
    unitGrams: hasNumberValue(saved.unitGrams) ? Number(saved.unitGrams) : null,
    manualCalories: (savedCal !== null) ? savedCal : undefined,
    grams: saved.grams || null,
    sugar: (saved.sugar !== null && saved.sugar !== undefined) ? Number((saved.sugar / mult).toFixed(2)) : null,
    sodium: (saved.sodium !== null && saved.sodium !== undefined) ? Math.round(saved.sodium / mult) : null,
    reliability: saved.reliability || "estimate"
  };
}

// إحصائيات القائمة الذكية: آخر 10 أصناف أكلتها، وأكتر الأصناف تكرارًا
let fastPickerStats = { recentIds: [], frequentIds: [], lastQuantityByDishId: {} };

async function computeFastPickerStats() {
  const occasions = await db.eatingOccasions.toArray();
  const items = await db.occasionItems.toArray();

  occasions.sort(function (a, b) {
    const ka = (a.date || "") + " " + (a.time || "");
    const kb = (b.date || "") + " " + (b.time || "");
    if (ka !== kb) return kb.localeCompare(ka);
    return b.id - a.id;
  });

  const dishIdsByOccasion = {};
  const itemsByOccasion = {};
  const counts = {};
  items.forEach(function (it) {
    if (it.dishId === null || it.dishId === undefined) return;
    if (!dishIdsByOccasion[it.occasionId]) dishIdsByOccasion[it.occasionId] = [];
    if (!itemsByOccasion[it.occasionId]) itemsByOccasion[it.occasionId] = [];
    dishIdsByOccasion[it.occasionId].push(it.dishId);
    itemsByOccasion[it.occasionId].push(it);
    counts[it.dishId] = (counts[it.dishId] || 0) + 1;
  });

  // آخر كمية اتسجلت لكل طبق، عشان تتختار لوحدها لما يضغط عليه.
  const lastQuantityByDishId = {};
  for (const occ of occasions) {
    const occItems = (itemsByOccasion[occ.id] || []).slice().sort(function (a, b) {
      return (b.id || 0) - (a.id || 0);
    });
    for (const it of occItems) {
      if (lastQuantityByDishId[it.dishId] === undefined) {
        const qty = Number(it.multiplier);
        lastQuantityByDishId[it.dishId] = (qty > 0) ? qty : 1;
      }
    }
  }

  const recentIds = [];
  for (const occ of occasions) {
    const ids = dishIdsByOccasion[occ.id] || [];
    for (const dishId of ids) {
      if (recentIds.indexOf(dishId) === -1) recentIds.push(dishId);
      if (recentIds.length >= 10) break;
    }
    if (recentIds.length >= 10) break;
  }

  const frequentIds = Object.keys(counts)
    .map(Number)
    .filter(function (id) {
      return counts[id] >= 2 && recentIds.indexOf(id) === -1;
    })
    .sort(function (a, b) {
      return counts[b] - counts[a];
    })
    .slice(0, 8);

  fastPickerStats = { recentIds: recentIds, frequentIds: frequentIds, lastQuantityByDishId: lastQuantityByDishId };
}

function makeFastDishChip(dish, extraClass) {
  const chip = document.createElement("button");
  chip.type = "button";
  chip.className = "fast-dish-chip" + (extraClass ? " " + extraClass : "");

  const hasCal = (dish.calories !== null && dish.calories !== undefined);
  const strong = document.createElement("strong");
  strong.textContent = dish.name;
  const small = document.createElement("small");
  small.style.color = "var(--muted)";
  small.textContent = "(" + (dish.unit || "طبق") + " - " + (hasCal ? (dish.calories + " سعر") : "ناقص رقم") + ")";

  chip.appendChild(strong);
  chip.appendChild(document.createTextNode(" "));
  chip.appendChild(small);

  chip.addEventListener("click", function () {
    addDishToFastBasket(dish);
  });
  return chip;
}

function addFastChipSection(title, dishList, extraClass) {
  if (!dishList || dishList.length === 0) return;
  const heading = document.createElement("div");
  heading.className = "chip-section-title";
  heading.textContent = title;
  fastDishPickerChips.appendChild(heading);
  dishList.forEach(function (d) {
    fastDishPickerChips.appendChild(makeFastDishChip(d, extraClass));
  });
}

function compareDishNames(a, b) {
  return (a.name || "").localeCompare(b.name || "", "ar");
}

// عرض الأكلات: لو فيه بحث يظهر الناتج بس، ولو مفيش: آخر ما أكلت، الأكثر تكرارًا، ثم كل قسم
async function renderFastDishChips() {
  const dishes = await db.dishes.toArray();
  const categories = await db.categories.toArray();
  const query = normalizeArabic(fastDishSearch.value);

  fastDishPickerChips.innerHTML = "";

  if (dishes.length === 0) {
    fastDishPickerChips.innerHTML = '<span style="font-size:0.85rem;color:var(--muted);padding:4px;">لسه مفيش أطباق، ضيفها من "الأطباق والأقسام"</span>';
    return;
  }

  if (query) {
    const groups = groupDishSearchMatches(dishes, categories, query);
    const matches = groups.reduce(function (all, group) { return all.concat(group.dishes); }, []);
    if (matches.length === 0) {
      const typedName = fastDishSearch.value.trim();
      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "fast-dish-chip";
      addBtn.style.width = "100%";
      addBtn.style.textAlign = "right";
      addBtn.textContent = "+ أضف «" + typedName + "»";
      addBtn.addEventListener("click", function () {
        if (fastOtherFoodDetails) fastOtherFoodDetails.open = true;
        fastCustomLabel.value = typedName;
        fastCustomCalories.focus();
      });
      fastDishPickerChips.appendChild(addBtn);
      return;
    }
    groups.forEach(function (group) {
      addFastChipSection(group.title, group.dishes, "");
    });
    return;
  }

  const byId = {};
  dishes.forEach(function (d) {
    byId[d.id] = d;
  });

  const recentDishes = fastPickerStats.recentIds.map(function (id) { return byId[id]; }).filter(Boolean);
  const frequentDishes = fastPickerStats.frequentIds.map(function (id) { return byId[id]; }).filter(Boolean);
  addFastChipSection("آخر ما أكلت", recentDishes, "chip-recent");
  addFastChipSection("الأكثر تكرارًا", frequentDishes, "chip-frequent");

  categories.sort(function (a, b) {
    return a.id - b.id;
  });
  const placed = {};
  categories.forEach(function (cat) {
    const list = dishes.filter(function (d) {
      return d.categoryId === cat.id;
    }).sort(compareDishNames);
    list.forEach(function (d) {
      placed[d.id] = true;
    });
    addFastChipSection(cat.name, list, "");
  });

  const others = dishes.filter(function (d) {
    return !placed[d.id];
  }).sort(compareDishNames);
  addFastChipSection("أخرى", others, "");
}

// اقتراح وجبة متكررة: توسيع "نفس وجبة امبارح؟" من Slice 2C لآخر 7 أيام.
// بيظهر بس لو مفيش وجبة النهاردة في حدود ساعة من دلوقتي، وبيملا السلة بس.
let yesterdayMealCandidate = null;
const REPEATED_MEAL_DISMISSED_KEY = "repeatedMealDismissedDateV1";

function repeatedMealDismissedToday() {
  try {
    return localStorage.getItem(REPEATED_MEAL_DISMISSED_KEY) === formatDateString(new Date());
  } catch (e) {
    return false;
  }
}

async function renderYesterdayMealSuggestion() {
  const box = document.getElementById("yesterday-meal-box");
  const desc = document.getElementById("yesterday-meal-desc");
  if (!box || !desc) return;

  yesterdayMealCandidate = null;
  box.style.display = "none";
  if (fastEditingOccasionId || repeatedMealDismissedToday()) return;

  const now = new Date();
  const occasions = await db.eatingOccasions.toArray();
  const occasion = findRepeatedMealCandidate(occasions, now);
  if (!occasion) return;

  const items = await db.occasionItems.where("occasionId").equals(occasion.id).toArray();
  if (items.length === 0) return;

  yesterdayMealCandidate = { occasion: occasion, items: items };
  const dayLabel = repeatedMealDayLabel(occasion.date, now);
  const title = occasion.mealType
    ? (occasion.mealType + (dayLabel ? " " + dayLabel : ""))
    : ("وجبة" + (dayLabel ? " " + dayLabel : ""));
  desc.textContent = title + ": " + items.map(function (it) {
    return it.label + " " + formatQuantityWithUnit(it.multiplier, it.unit);
  }).join(" + ") + " — ضيفه؟";
  box.style.display = "block";
}

const yesterdayMealBtn = document.getElementById("yesterday-meal-btn");
if (yesterdayMealBtn) {
  yesterdayMealBtn.addEventListener("click", async function () {
    if (!yesterdayMealCandidate) return;
    const dishesById = await getDishesById();

    yesterdayMealCandidate.items.forEach(function (saved) {
      const item = resolveBasketItem(saved, dishesById);
      const existing = (item.dishId !== null && item.dishId !== undefined && item.manualCalories === undefined)
        ? fastBasketItems.find(function (it) {
            return it.dishId === item.dishId && it.manualCalories === undefined;
          })
        : null;

      if (existing) {
        existing.multiplier = Number((existing.multiplier + item.multiplier).toFixed(2));
      } else {
        fastBasketItems.push(item);
      }
    });

    const box = document.getElementById("yesterday-meal-box");
    if (box) box.style.display = "none";
    renderFastBasket();
  });
}

const yesterdayMealDismissBtn = document.getElementById("yesterday-meal-dismiss-btn");
if (yesterdayMealDismissBtn) {
  yesterdayMealDismissBtn.addEventListener("click", function () {
    try {
      localStorage.setItem(REPEATED_MEAL_DISMISSED_KEY, formatDateString(new Date()));
    } catch (e) {}
    yesterdayMealCandidate = null;
    const box = document.getElementById("yesterday-meal-box");
    if (box) box.style.display = "none";
  });
}

// صف "وجباتي المحفوظة" فوق في الشيت: ضغطة واحدة تملا السلة
async function renderFastSavedMeals() {
  const box = document.getElementById("fast-saved-meals-box");
  const row = document.getElementById("fast-saved-meals-row");
  if (!box || !row) return;

  const meals = await db.savedMeals.toArray();
  row.innerHTML = "";
  if (meals.length === 0) {
    box.style.display = "none";
    return;
  }

  meals.sort(function (a, b) {
    return (a.name || "").localeCompare(b.name || "", "ar");
  });
  meals.forEach(function (meal) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "saved-meal-chip";
    btn.textContent = meal.name;
    btn.addEventListener("click", function () {
      addSavedMealToFastBasket(meal);
    });
    row.appendChild(btn);
  });
  box.style.display = "block";
}

async function addSavedMealToFastBasket(meal) {
  if (!meal || !Array.isArray(meal.items) || meal.items.length === 0) return;
  const dishesById = await getDishesById();

  meal.items.forEach(function (saved) {
    const item = resolveBasketItem(saved, dishesById);
    const existing = (item.dishId !== null && item.dishId !== undefined && item.manualCalories === undefined)
      ? fastBasketItems.find(function (it) {
          return it.dishId === item.dishId && it.manualCalories === undefined;
        })
      : null;

    if (existing) {
      existing.multiplier = Number((existing.multiplier + item.multiplier).toFixed(2));
    } else {
      fastBasketItems.push(item);
    }
  });

  renderFastBasket();
}

fastDishSearch.addEventListener("input", function () {
  renderFastDishChips();
});

// إضافة طبق للسلة
function addDishToFastBasket(dish, quantityOverride) {
  const lastQuantity = (Number(quantityOverride) > 0)
    ? Number(quantityOverride)
    : (Number(fastPickerStats.lastQuantityByDishId[dish.id]) || 1);
  const existing = fastBasketItems.find(function (it) {
    return it.dishId === dish.id && it.manualCalories === undefined;
  });

  if (existing) {
    existing.multiplier = Number((existing.multiplier + lastQuantity).toFixed(2));
  } else {
    fastBasketItems.push({
      dishId: dish.id,
      label: dish.name,
      unit: dish.unit || "طبق وسط",
      multiplier: lastQuantity,
      calories: hasCaloriesValue(dish.calories) ? Number(dish.calories) : null,
      unitCalories: hasCaloriesValue(dish.calories) ? Number(dish.calories) : null,
      unitProtein: hasNumberValue(dish.protein) ? Number(dish.protein) : null,
      unitCarbs: hasNumberValue(dish.carbs) ? Number(dish.carbs) : null,
      unitFat: hasNumberValue(dish.fat) ? Number(dish.fat) : null,
      unitGrams: hasNumberValue(dish.unitGrams) ? Number(dish.unitGrams) : null,
      manualCalories: undefined,
      grams: null,
      sugar: dish.sugar,
      sodium: dish.sodium,
      reliability: normalizeReliability(dish.reliability)
    });
  }

  renderFastBasket();
}

// ==========================================
// كتابة الوجبة كلها مرة واحدة، مع معاينة قبل أي إضافة
// ==========================================
const fastTextMealDetails = document.getElementById("fast-text-meal-details");
const fastTextMealInput = document.getElementById("fast-text-meal-input");
const fastTextMealParseBtn = document.getElementById("fast-text-meal-parse-btn");
const fastTextMealPreview = document.getElementById("fast-text-meal-preview");
const fastTextMealAddBtn = document.getElementById("fast-text-meal-add-btn");
let parsedTextMealRows = [];

function resetTextMealPreview() {
  parsedTextMealRows = [];
  if (fastTextMealInput) fastTextMealInput.value = "";
  if (fastTextMealDetails) fastTextMealDetails.open = false;
  renderTextMealPreview();
}

function renderTextMealPreview() {
  if (!fastTextMealPreview || !fastTextMealAddBtn) return;
  fastTextMealPreview.innerHTML = "";
  fastTextMealAddBtn.style.display = parsedTextMealRows.length > 0 ? "block" : "none";

  parsedTextMealRows.forEach(function (row, rowIndex) {
    const box = document.createElement("div");
    box.className = "text-meal-row";

    const head = document.createElement("div");
    head.className = "text-meal-row-head";

    const label = document.createElement("span");
    const icon = row.status === "matched" ? "✓" : (row.status === "ambiguous" ? "؟" : "+");
    const displayName = row.dish ? row.dish.name : row.rawName;
    const unitText = row.dish ? (" (" + formatQuantityWithUnit(row.quantity, row.dish.unit) + ")") : "";
    label.textContent = icon + " " + displayName + unitText;
    head.appendChild(label);

    const controls = document.createElement("span");
    controls.className = "text-meal-row-controls";

    const qtyInput = document.createElement("input");
    qtyInput.type = "number";
    qtyInput.step = "0.25";
    qtyInput.min = "0.25";
    qtyInput.className = "custom-qty-input";
    qtyInput.value = row.quantity;
    qtyInput.title = "الكمية";
    qtyInput.setAttribute("aria-label", "كمية " + (row.label || "الصنف"));
    qtyInput.addEventListener("change", function () {
      const val = parseFloat(qtyInput.value);
      if (val > 0) {
        row.quantity = Number(val.toFixed(2));
        row.quantityExplicit = true;
        renderTextMealPreview();
      }
    });
    controls.appendChild(qtyInput);

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "delete-btn";
    removeBtn.style.padding = "2px 8px";
    removeBtn.style.fontSize = "0.75rem";
    removeBtn.textContent = "×";
    removeBtn.title = "شيل السطر ده";
    removeBtn.setAttribute("aria-label", "شيل السطر ده");
    removeBtn.addEventListener("click", function () {
      parsedTextMealRows.splice(rowIndex, 1);
      renderTextMealPreview();
    });
    controls.appendChild(removeBtn);
    head.appendChild(controls);
    box.appendChild(head);

    if (row.status === "ambiguous") {
      const hint = document.createElement("div");
      hint.className = "text-meal-hint";
      hint.textContent = "قصدك أنهي واحدة؟";
      box.appendChild(hint);

      const chips = document.createElement("div");
      chips.className = "text-meal-candidates";
      row.candidates.forEach(function (candidate) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "fast-dish-chip";
        chip.textContent = candidate.name + " (" + (candidate.unit || "طبق وسط") + ")";
        chip.addEventListener("click", function () {
          row.dish = candidate;
          row.status = "matched";
          row.candidates = [];
          if (!row.quantityExplicit) {
            const lastQty = Number(fastPickerStats.lastQuantityByDishId[candidate.id]);
            if (lastQty > 0) row.quantity = lastQty;
          }
          renderTextMealPreview();
        });
        chips.appendChild(chip);
      });
      box.appendChild(chips);
    }

    if (row.status === "unknown") {
      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "fast-dish-chip";
      addBtn.textContent = "+ أضف «" + row.rawName + "»";
      addBtn.addEventListener("click", function () {
        if (fastOtherFoodDetails) fastOtherFoodDetails.open = true;
        fastCustomLabel.value = row.rawName;
        fastCustomCalories.focus();
      });
      box.appendChild(addBtn);
    }

    fastTextMealPreview.appendChild(box);
  });
}

if (fastTextMealParseBtn) {
  fastTextMealParseBtn.addEventListener("click", async function () {
    const text = fastTextMealInput ? fastTextMealInput.value.trim() : "";
    if (!text) {
      showFastToast("اكتب أكلك الأول", false, null);
      return;
    }
    const dishes = await db.dishes.toArray();
    const categories = await db.categories.toArray();
    parsedTextMealRows = parseMealText(text, dishes, categories, fastPickerStats.lastQuantityByDishId);
    if (parsedTextMealRows.length === 0) {
      showFastToast("ما فهمتش حاجة من اللي كتبته", false, null);
    }
    renderTextMealPreview();
  });
}

if (fastTextMealAddBtn) {
  fastTextMealAddBtn.addEventListener("click", function () {
    const unresolved = parsedTextMealRows.filter(function (row) {
      return !(row.status === "matched" && row.dish);
    });
    if (unresolved.length > 0) {
      showFastToast("في صنف لسه ما اخترتوش: «" + unresolved[0].rawName +
        "» — اختاره أو شيله الأول عشان الوجبة ما تتحفظش ناقصة", false, null);
      return;
    }
    const resolved = parsedTextMealRows.filter(function (row) {
      return row.status === "matched" && row.dish;
    });
    if (resolved.length === 0) {
      showFastToast("اختر الأصناف اللي عليها علامة استفهام الأول", false, null);
      return;
    }
    resolved.forEach(function (row) {
      addDishToFastBasket(row.dish, row.quantity);
    });
    // اللي اتحل يتشال من المعاينة، واللي لسه محتاج اختيار يفضل باين.
    parsedTextMealRows = parsedTextMealRows.filter(function (row) {
      return !(row.status === "matched" && row.dish);
    });
    if (parsedTextMealRows.length === 0 && fastTextMealInput) {
      fastTextMealInput.value = "";
    }
    renderTextMealPreview();
    renderFastBasket();
  });
}

// عرض سلة الأصناف الحالية مع أزرار الكميات والجرامات والسعرات اليدوية
function renderFastBasket() {
  fastBasketList.innerHTML = "";

  if (fastBasketItems.length === 0) {
    basketEmptyMsg.style.display = "block";
    fastBasketTotal.style.display = "none";
    return;
  }

  basketEmptyMsg.style.display = "none";
  fastBasketTotal.style.display = "block";

  let totalCal = 0;
  let missingCount = 0;

  fastBasketItems.forEach(function (item, index) {
    const row = document.createElement("div");
    row.className = "basket-row";

    // رأس الصنف
    const header = document.createElement("div");
    header.className = "basket-row-header";

    const titleDiv = document.createElement("div");

    let itemCal = null;
    if (hasCaloriesValue(item.manualCalories)) {
      itemCal = Number(item.manualCalories);
      totalCal += itemCal;
    } else if (hasCaloriesValue(item.calories)) {
      itemCal = Math.round(Number(item.calories) * item.multiplier);
      totalCal += itemCal;
    } else {
      missingCount++;
    }

    let calSpan = "";
    if (itemCal !== null) {
      calSpan = " <span style='color:var(--primary);font-size:0.85rem;font-weight:bold;'>(" + itemCal + " سعر)</span>";
    } else {
      calSpan = " <span class='badge-missing'>ناقص رقم</span>";
    }

    const relBadge = ' <span class="badge ' + reliabilityBadgeClass(item.reliability) + '">' + reliabilityText(item.reliability) + "</span>";
    const titleStrong = document.createElement("strong");
    titleStrong.textContent = item.label;
    const titleQty = document.createElement("small");
    titleQty.style.color = "var(--muted)";
    titleQty.textContent = " [" + formatQuantityWithUnit(item.multiplier, item.unit || "طبقي") + "]";
    titleDiv.appendChild(titleStrong);
    titleDiv.appendChild(titleQty);
    titleDiv.insertAdjacentHTML("beforeend", calSpan + relBadge);

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "delete-btn";
    delBtn.style.padding = "2px 8px";
    delBtn.style.fontSize = "0.75rem";
    delBtn.textContent = "×";
    delBtn.title = "حذف من الوجبة";
    delBtn.setAttribute("aria-label", "حذف " + item.label + " من الوجبة");
    delBtn.addEventListener("click", function () {
      fastBasketItems.splice(index, 1);
      renderFastBasket();
    });

    header.appendChild(titleDiv);
    header.appendChild(delBtn);
    row.appendChild(header);

    // مجموعة أزرار الكميات
    const qtyGroup = document.createElement("div");
    qtyGroup.className = "basket-qty-group";

    // الأكلات اللي بتتعد: 1 لحد 6 بالقطعة. غيرها: كسور طبقي زي ما هي.
    getQuantitySteps(item.unit).forEach(function (step) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "qty-btn" + (item.multiplier === step ? " active" : "");
      btn.textContent = FAST_QTY_LABELS[step] || String(step);
      btn.addEventListener("click", function () {
        item.multiplier = step;
        renderFastBasket();
      });
      qtyGroup.appendChild(btn);
    });

    if (isCountableUnit(item.unit)) {
      const minusBtn = document.createElement("button");
      minusBtn.type = "button";
      minusBtn.className = "qty-btn qty-stepper-btn";
      minusBtn.textContent = "−";
      minusBtn.title = "قلل واحدة";
      minusBtn.setAttribute("aria-label", "قلل كمية " + item.label);
      minusBtn.addEventListener("click", function () {
        item.multiplier = item.multiplier > 1
          ? Number((item.multiplier - 1).toFixed(2))
          : Math.max(0.25, Number((item.multiplier - 0.25).toFixed(2)));
        renderFastBasket();
      });
      qtyGroup.appendChild(minusBtn);

      const plusBtn = document.createElement("button");
      plusBtn.type = "button";
      plusBtn.className = "qty-btn qty-stepper-btn";
      plusBtn.textContent = "+";
      plusBtn.title = "زوّد واحدة";
      plusBtn.setAttribute("aria-label", "زوّد كمية " + item.label);
      plusBtn.addEventListener("click", function () {
        item.multiplier = Number((item.multiplier + 1).toFixed(2));
        renderFastBasket();
      });
      qtyGroup.appendChild(plusBtn);
    }

    // خانة مخصصة لكتابة أي كمية تانية
    const customInput = document.createElement("input");
    customInput.type = "number";
    customInput.step = "0.1";
    customInput.min = "0.1";
    customInput.max = "20";
    customInput.className = "custom-qty-input";
    customInput.value = item.multiplier;
    customInput.title = "أو اكتب كمية مخصصة";
    customInput.setAttribute("aria-label", "كمية مخصصة لـ" + item.label);
    customInput.addEventListener("change", function () {
      const val = parseFloat(customInput.value);
      if (val > 0) {
        item.multiplier = val;
        renderFastBasket();
      }
    });
    qtyGroup.appendChild(customInput);
    row.appendChild(qtyGroup);

    // الجرامات والسعرات اليدوية اختيارية ومطوية في «تفاصيل الصنف»
    const extraDetails = document.createElement("details");
    extraDetails.className = "basket-details";
    if (item.grams || item.manualCalories !== undefined) extraDetails.open = true;
    const extraSummary = document.createElement("summary");
    extraSummary.textContent = "تفاصيل الصنف";
    extraDetails.appendChild(extraSummary);
    const extraInputs = document.createElement("div");
    extraInputs.className = "basket-extra-inputs";

    const gramsLabel = document.createElement("label");
    gramsLabel.className = "basket-input-label";
    gramsLabel.textContent = hasNumberValue(item.unitGrams) && Number(item.unitGrams) > 0
      ? "جرام (بيحسب الكمية): "
      : "جرام (للتسجيل فقط): ";
    const gramsInput = document.createElement("input");
    gramsInput.type = "number";
    gramsInput.placeholder = "جم";
    gramsInput.setAttribute("aria-label", "جرامات " + item.label);
    gramsInput.className = "basket-sub-input";
    gramsInput.value = item.grams || "";
    gramsInput.addEventListener("change", function () {
      item.grams = gramsInput.value ? Number(gramsInput.value) : null;
      if (item.grams !== null && item.grams > 0 && hasNumberValue(item.unitGrams) && Number(item.unitGrams) > 0) {
        item.multiplier = Number((item.grams / Number(item.unitGrams)).toFixed(2));
        renderFastBasket();
      }
    });
    gramsLabel.appendChild(gramsInput);
    extraInputs.appendChild(gramsLabel);

    const calsLabel = document.createElement("label");
    calsLabel.className = "basket-input-label";
    calsLabel.textContent = "سعرات بإيدك: ";
    const calsInput = document.createElement("input");
    calsInput.type = "number";
    calsInput.placeholder = hasCaloriesValue(item.calories) ? Math.round(Number(item.calories) * item.multiplier) : "فاضي";
    calsInput.className = "basket-sub-input";
    calsInput.value = (item.manualCalories !== undefined) ? item.manualCalories : "";
    calsInput.title = "اكتب السعرات بنفسك لو أنت حاسبها";
    calsInput.setAttribute("aria-label", "سعرات " + item.label + " بإيدك");
    calsInput.addEventListener("change", function () {
      if (calsInput.value !== "") {
        item.manualCalories = Number(calsInput.value);
      } else {
        delete item.manualCalories;
      }
      renderFastBasket();
    });
    calsLabel.appendChild(calsInput);
    extraInputs.appendChild(calsLabel);

    extraDetails.appendChild(extraInputs);
    row.appendChild(extraDetails);
    fastBasketList.appendChild(row);
  });

  // حساب الإجمالي
  const roundedCal = Math.round(totalCal / 5) * 5;
  const overallRel = weakestReliability(fastBasketItems);

  let totalText = "<strong>الإجمالي:</strong> حوالي " + roundedCal + " سعر ";
  totalText += '<span class="badge ' + reliabilityBadgeClass(overallRel) + '">موثوقية ' + reliabilityText(overallRel) + "</span>";
  if (missingCount > 0) {
    totalText += ' | <span class="badge-missing">' + formatMissingCountText(missingCount) + "</span>";
  }

  fastBasketTotal.innerHTML = totalText;
}

// حفظ الوجبة من الشيت أو صفحة التعديل الكاملة
async function saveFastMeal(source) {
  if (fastBasketItems.length === 0) {
    showFastToast("اختر صنفاً واحداً على الأقل الأول", false, null);
    return;
  }

  const isEditor = source === "editor";
  const date = (isEditor ? mealEditorDate.value : fastLogDate.value) || formatDateString(new Date());
  const time = (isEditor ? mealEditorTime.value : fastLogTime.value) || "";
  const note = (isEditor ? mealEditorNoteInput.value : fastMealNoteInput.value).trim();
  const mealType = selectedMealType || "";
  const usedDishIds = fastBasketItems.map(function (it) { return it.dishId; });

  const wasFastEditing = !!fastEditingOccasionId;
  let savedOccasionId = fastEditingOccasionId;

  // نسخة من الوجبة قبل التعديل، عشان "تراجع" بعد التعديل يرجّعها زي ما كانت
  let previousOccasion = null;
  let previousItems = [];
  if (wasFastEditing) {
    const oldOccasion = await db.eatingOccasions.get(savedOccasionId);
    if (oldOccasion) previousOccasion = Object.assign({}, oldOccasion);
    const oldItems = await db.occasionItems.where("occasionId").equals(savedOccasionId).toArray();
    previousItems = oldItems.map(function (item) { return Object.assign({}, item); });
  }

  await db.transaction("rw", db.eatingOccasions, db.occasionItems, async function () {
    if (wasFastEditing) {
      await db.eatingOccasions.update(savedOccasionId, { date: date, time: time, mealType: mealType, note: note });
      await db.occasionItems.where("occasionId").equals(savedOccasionId).delete();
    } else {
      savedOccasionId = await db.eatingOccasions.add({
        date: date,
        time: time,
        name: "",
        mealType: mealType,
        note: note
      });
    }

    for (const it of fastBasketItems) {
      let finalCal = null;
      if (hasCaloriesValue(it.manualCalories)) {
        finalCal = Number(it.manualCalories);
      } else if (hasCaloriesValue(it.calories)) {
        finalCal = Math.round(Number(it.calories) * it.multiplier);
      }

      await db.occasionItems.add({
        occasionId: savedOccasionId,
        dishId: it.dishId,
        label: it.label,
        unit: it.unit,
        multiplier: it.multiplier,
        grams: it.grams || null,
        calories: finalCal,
        unitCalories: (it.unitCalories !== undefined)
          ? it.unitCalories
          : (hasCaloriesValue(it.calories) ? Number(it.calories) : null),
        protein: macroTotal(it.unitProtein, it.multiplier),
        carbs: macroTotal(it.unitCarbs, it.multiplier),
        fat: macroTotal(it.unitFat, it.multiplier),
        unitProtein: hasNumberValue(it.unitProtein) ? Number(it.unitProtein) : null,
        unitCarbs: hasNumberValue(it.unitCarbs) ? Number(it.unitCarbs) : null,
        unitFat: hasNumberValue(it.unitFat) ? Number(it.unitFat) : null,
        unitGrams: hasNumberValue(it.unitGrams) ? Number(it.unitGrams) : null,
        sugar: hasNumberValue(it.sugar) ? Number((Number(it.sugar) * it.multiplier).toFixed(1)) : null,
        sodium: hasNumberValue(it.sodium) ? Math.round(Number(it.sodium) * it.multiplier) : null,
        reliability: normalizeReliability(it.reliability)
      });
    }
  });

  const promoted = await promoteEligibleTemporaryDishes(usedDishIds);
  if (isEditor) {
    closeMealEditor();
  } else {
    closeFastLogSheet();
  }
  currentViewingDate = date;
  selectedDayInput.value = date;
  await refreshAllFoodViews();
  const extraMsg = promoted.length > 0
    ? ((wasFastEditing ? " — تم تثبيت: " : " — أصبح دائم: ") + promoted.join("، "))
    : "";
  if (wasFastEditing && previousOccasion) {
    // تراجع بعد التعديل = رجّع الوجبة القديمة بأصنافها (مش تمسح الوجبة)
    showFastToast("تم تعديل الوجبة" + extraMsg, true, savedOccasionId, async function () {
      await db.transaction("rw", db.eatingOccasions, db.occasionItems, async function () {
        await db.occasionItems.where("occasionId").equals(previousOccasion.id).delete();
        await db.eatingOccasions.put(previousOccasion);
        for (const item of previousItems) await db.occasionItems.add(item);
      });
      await refreshAllFoodViews();
      showFastToast("رجعت الوجبة زي ما كانت", false, null);
    });
  } else {
    showFastToast((wasFastEditing ? "تم تعديل الوجبة" : "تم الحفظ") + extraMsg, true, savedOccasionId);
  }
}

fastSaveBtn.addEventListener("click", function () {
  saveFastMeal("sheet");
});
// مسح الوجبة من داخل شيت التعديل
fastDeleteOccasionBtn.addEventListener("click", async function () {
  if (!fastEditingOccasionId) return;
  const occasion = await db.eatingOccasions.get(fastEditingOccasionId);
  const items = await db.occasionItems.where("occasionId").equals(fastEditingOccasionId).toArray();
  closeFastLogSheet();
  if (occasion) await deleteMealWithUndo(occasion, items);
});

// وظائف التوست (Toast)
function showFastToast(msg, canUndo, occasionId, undoAction, actionLabel, actionCallback) {
  if (toastTimeoutId) clearTimeout(toastTimeoutId);
  toastText.textContent = msg;
  toastUndoBtn.style.display = canUndo ? "inline-block" : "none";
  toastEditBtn.style.display = occasionId ? "inline-block" : "none";
  toastUndoAction = undoAction || null;
  toastActionCallback = actionCallback || null;
  if (toastActionBtn) {
    toastActionBtn.textContent = actionLabel || "";
    toastActionBtn.style.display = actionLabel && actionCallback ? "inline-block" : "none";
  }
  lastSavedOccasionId = occasionId;

  fastToast.style.display = "flex";
  toastTimeoutId = setTimeout(function () {
    fastToast.style.display = "none";
  }, 8000);
}

toastEditBtn.addEventListener("click", function () {
  fastToast.style.display = "none";
  if (lastSavedOccasionId) {
    openFastLogSheet(lastSavedOccasionId);
  }
});

if (toastActionBtn) {
  toastActionBtn.addEventListener("click", async function () {
    fastToast.style.display = "none";
    if (toastActionCallback) await toastActionCallback();
  });
}

async function deleteMealWithUndo(occasion, items) {
  const occasionCopy = Object.assign({}, occasion);
  const itemCopies = (items || []).map(function (item) { return Object.assign({}, item); });
  await db.transaction("rw", db.eatingOccasions, db.occasionItems, async function () {
    await db.occasionItems.where("occasionId").equals(occasionCopy.id).delete();
    await db.eatingOccasions.delete(occasionCopy.id);
  });
  await refreshAllFoodViews();
  showFastToast("تم المسح", true, null, async function () {
    await db.transaction("rw", db.eatingOccasions, db.occasionItems, async function () {
      await db.eatingOccasions.add(occasionCopy);
      for (const item of itemCopies) await db.occasionItems.add(item);
    });
    await refreshAllFoodViews();
    showFastToast("رجعت الوجبة", false, null);
  });
}

async function deleteMealItemWithUndo(occasion, item, itemCount) {
  const occasionCopy = Object.assign({}, occasion);
  const itemCopy = Object.assign({}, item);
  const deletesOccasion = itemCount <= 1;
  await db.transaction("rw", db.eatingOccasions, db.occasionItems, async function () {
    await db.occasionItems.delete(itemCopy.id);
    if (deletesOccasion) await db.eatingOccasions.delete(occasionCopy.id);
  });
  await refreshAllFoodViews();
  showFastToast("تم المسح", true, null, async function () {
    await db.transaction("rw", db.eatingOccasions, db.occasionItems, async function () {
      if (deletesOccasion) await db.eatingOccasions.add(occasionCopy);
      await db.occasionItems.add(itemCopy);
    });
    await refreshAllFoodViews();
    showFastToast("رجع الصنف", false, null);
  });
}

toastUndoBtn.addEventListener("click", async function () {
  fastToast.style.display = "none";
  if (toastUndoAction) {
    const action = toastUndoAction;
    toastUndoAction = null;
    await action();
  } else if (lastSavedOccasionId) {
    await db.transaction("rw", db.eatingOccasions, db.occasionItems, async function () {
      await db.occasionItems.where("occasionId").equals(lastSavedOccasionId).delete();
      await db.eatingOccasions.delete(lastSavedOccasionId);
    });
    await refreshAllFoodViews();
    showFastToast("تم التراجع وحذف الوجبة", false, null);
  }
});

// ==========================================
// 8ب. شاشة "محتاجة أرقام" (المرحلة C)
// ==========================================
const needsNumbersListEl = document.getElementById("needs-numbers-list");
const copyNeedsNumbersBtn = document.getElementById("copy-needs-numbers-btn");
const weighOnceBoxEl = document.getElementById("weigh-once-box");
const weighOnceListEl = document.getElementById("weigh-once-list");
const weighOnceReminderEl = document.getElementById("weigh-once-reminder");
const WEIGH_ONCE_DISMISSED_KEY = "weighOnceDismissedDishIdsV1";

function loadDismissedWeighOnceIds() {
  try {
    const parsed = JSON.parse(localStorage.getItem(WEIGH_ONCE_DISMISSED_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.map(Number).filter(function (id) { return id > 0; }) : [];
  } catch (e) {
    return [];
  }
}

function saveDismissedWeighOnceIds(ids) {
  try {
    localStorage.setItem(WEIGH_ONCE_DISMISSED_KEY, JSON.stringify(ids));
  } catch (e) {}
}

async function getWeighOnceCandidates() {
  const dishes = await db.dishes.toArray();
  const items = await db.occasionItems.toArray();
  const counts = {};
  items.forEach(function (it) {
    if (it.dishId === null || it.dishId === undefined) return;
    counts[it.dishId] = (counts[it.dishId] || 0) + 1;
  });

  const dismissed = new Set(loadDismissedWeighOnceIds());
  return dishes
    .filter(function (dish) {
      const reliability = normalizeReliability(dish.reliability);
      return (counts[dish.id] || 0) >= 5 &&
        (reliability === "low" || reliability === "medium") &&
        !dismissed.has(dish.id);
    })
    .map(function (dish) {
      return { dish: dish, count: counts[dish.id] };
    })
    .sort(function (a, b) {
      if (b.count !== a.count) return b.count - a.count;
      return (a.dish.name || "").localeCompare(b.dish.name || "", "ar");
    });
}

// سطر واحد بس في تاب الأكل، لأكتر أكلة متكررة وأرقامها تقدير.
async function updateWeighOnceReminder() {
  if (!weighOnceReminderEl) return;
  const candidates = await getWeighOnceCandidates();
  if (candidates.length === 0) {
    weighOnceReminderEl.style.display = "none";
    weighOnceReminderEl.textContent = "";
    return;
  }
  const top = candidates[0];
  weighOnceReminderEl.textContent = top.dish.name + " اتسجل " + top.count + " مرات بأرقام تقديرية، وزّنه مرة وخلاص";
  weighOnceReminderEl.style.display = "block";
}

async function renderWeighOnceList() {
  if (!weighOnceBoxEl || !weighOnceListEl) return;
  const candidates = await getWeighOnceCandidates();
  weighOnceListEl.innerHTML = "";
  weighOnceBoxEl.style.display = candidates.length > 0 ? "block" : "none";

  for (const entry of candidates) {
    const dish = entry.dish;
    const li = document.createElement("li");

    const info = document.createElement("div");
    info.className = "dish-info";
    const title = document.createElement("strong");
    title.textContent = dish.name;
    info.appendChild(title);
    const sub = document.createElement("div");
    sub.className = "dish-sub";
    sub.textContent = "اتسجل " + entry.count + " مرات | موثوقية " + reliabilityText(dish.reliability) + " | وزّنه مرة وخلاص";
    info.appendChild(sub);

    const actions = document.createElement("div");
    actions.className = "dish-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "edit-btn";
    editBtn.textContent = "عدّل الأرقام";
    editBtn.addEventListener("click", function () {
      switchFoodSubView("dishes");
      openDishForEdit(dish, true);
    });
    actions.appendChild(editBtn);

    const dismissBtn = document.createElement("button");
    dismissBtn.type = "button";
    dismissBtn.className = "secondary-btn";
    dismissBtn.textContent = "ما تفكرنيش";
    dismissBtn.addEventListener("click", async function () {
      const ids = loadDismissedWeighOnceIds();
      if (ids.indexOf(dish.id) === -1) ids.push(dish.id);
      saveDismissedWeighOnceIds(ids);
      await renderNeedsNumbersView();
      await updateWeighOnceReminder();
    });
    actions.appendChild(dismissBtn);

    li.appendChild(info);
    li.appendChild(actions);
    weighOnceListEl.appendChild(li);
  }
}

async function getNeedsNumbersDishes() {
  const all = await db.dishes.toArray();
  return all.filter(function (d) {
    return !hasCaloriesValue(d.calories) || d.isTemporary === true;
  }).sort(function (a, b) {
    return (a.name || "").localeCompare(b.name || "", "ar");
  });
}

async function updateNeedsNumbersBadge() {
  const list = await getNeedsNumbersDishes();
  if (needsNumbersBadge) {
    if (list.length > 0) {
      needsNumbersBadge.textContent = String(list.length);
      needsNumbersBadge.style.display = "inline-block";
    } else {
      needsNumbersBadge.style.display = "none";
    }
  }
  // سطر «المزيد» الفرعي: جملة كاملة بالعدد الحي، مش حتة جملة
  const moreSub = document.getElementById("more-dishes-sub");
  if (moreSub) {
    const n = list.length;
    moreSub.textContent = n === 0 ? "كل الأطباق ليها أرقام"
      : n === 1 ? "طبق واحد محتاج أرقام"
      : n === 2 ? "طبقين محتاجين أرقام"
      : n + " طبق محتاج أرقام";
  }
}

async function renderNeedsNumbersView() {
  if (!needsNumbersListEl) return;
  await renderWeighOnceList();
  const list = await getNeedsNumbersDishes();
  needsNumbersListEl.innerHTML = "";

  if (list.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty-msg";
    empty.textContent = "ممتاز! كل أطباقك ليها سعرات ومفيش أصناف مؤقتة.";
    needsNumbersListEl.appendChild(empty);
    return;
  }

  for (const d of list) {
    const li = document.createElement("li");

    const info = document.createElement("div");
    info.className = "dish-info";

    const title = document.createElement("strong");
    title.textContent = d.name + " ";
    if (d.isTemporary) {
      const tBadge = document.createElement("span");
      tBadge.className = "badge-temp";
      tBadge.textContent = "مؤقت";
      title.appendChild(tBadge);
    }
    if (!hasCaloriesValue(d.calories)) {
      const mBadge = document.createElement("span");
      mBadge.className = "badge-missing";
      mBadge.style.marginRight = "4px";
      mBadge.textContent = "ناقص رقم";
      title.appendChild(mBadge);
    }
    info.appendChild(title);

    const sub = document.createElement("div");
    sub.className = "dish-sub";
    sub.textContent = "الوحدة: " + (d.unit || "طبق وسط") + (hasCaloriesValue(d.calories) ? (" | " + d.calories + " سعر") : "");
    info.appendChild(sub);

    const actions = document.createElement("div");
    actions.className = "dish-actions";

    const enterBtn = document.createElement("button");
    enterBtn.type = "button";
    enterBtn.className = "edit-btn";
    enterBtn.textContent = "إدخال أرقام";
    enterBtn.addEventListener("click", function () {
      switchFoodSubView("dishes");
      openDishForEdit(d, true);
    });
    actions.appendChild(enterBtn);

    if (d.isTemporary) {
      const permBtn = document.createElement("button");
      permBtn.type = "button";
      permBtn.className = "pill-btn";
      permBtn.textContent = "اجعله صنف دائم";
      permBtn.addEventListener("click", async function () {
        await db.dishes.update(d.id, { isTemporary: false });
        await refreshAllFoodViews();
        showFastToast('تم تحويل "' + d.name + '" لصنف دائم', false, null);
      });
      actions.appendChild(permBtn);
    }

    li.appendChild(info);
    li.appendChild(actions);
    needsNumbersListEl.appendChild(li);
  }
}

if (copyNeedsNumbersBtn) {
  copyNeedsNumbersBtn.addEventListener("click", async function () {
    const list = await getNeedsNumbersDishes();
    if (list.length === 0) {
      showFastToast("مفيش أكلات محتاجة أرقام حالياً", false, null);
      return;
    }

    const lines = list.map(function (d) {
      return d.name + " — " + (d.unit || "طبق وسط");
    }).join("\n");

    let copied = false;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(lines);
        copied = true;
      } catch (e) {}
    }

    if (!copied) {
      const ta = document.createElement("textarea");
      ta.value = lines;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        copied = document.execCommand("copy");
      } catch (e) {}
      document.body.removeChild(ta);
    }

    const fallback = document.getElementById("copy-needs-fallback");
    if (copied) {
      if (fallback) fallback.style.display = "none";
      showFastToast("تم نسخ القائمة (" + list.length + " صنف)", false, null);
    } else if (fallback) {
      fallback.value = lines;
      fallback.style.display = "block";
      fallback.focus();
      fallback.select();
      showFastToast("انسخ القائمة من الخانة اللي ظهرت", false, null);
    }
  });
}

// ==========================================
// 8ج. تذكير تسجيل الأكل داخل التطبيق (المرحلة D)
// ==========================================
const DEFAULT_REMINDER_TIMES = ["10:00", "15:00", "21:00"];
const reminderTime1Input = document.getElementById("reminder-time-1");
const reminderTime2Input = document.getElementById("reminder-time-2");
const reminderTime3Input = document.getElementById("reminder-time-3");
const saveRemindersBtn = document.getElementById("save-reminders-btn");
const resetRemindersBtn = document.getElementById("reset-reminders-btn");
const foodReminderDot = document.getElementById("food-reminder-dot");

function loadReminderTimes() {
  try {
    const raw = localStorage.getItem("foodReminderTimes");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length === 3) {
        return parsed.map(function (t, idx) {
          return (typeof t === "string" && /^\d{2}:\d{2}$/.test(t)) ? t : DEFAULT_REMINDER_TIMES[idx];
        });
      }
    }
  } catch (e) {}
  return DEFAULT_REMINDER_TIMES.slice();
}

function saveReminderTimes(times) {
  try {
    localStorage.setItem("foodReminderTimes", JSON.stringify(times));
  } catch (e) {}
}

function initRemindersUI() {
  const times = loadReminderTimes();
  if (reminderTime1Input) reminderTime1Input.value = times[0];
  if (reminderTime2Input) reminderTime2Input.value = times[1];
  if (reminderTime3Input) reminderTime3Input.value = times[2];
}

if (saveRemindersBtn) {
  saveRemindersBtn.addEventListener("click", async function () {
    const t1 = (reminderTime1Input && reminderTime1Input.value) || DEFAULT_REMINDER_TIMES[0];
    const t2 = (reminderTime2Input && reminderTime2Input.value) || DEFAULT_REMINDER_TIMES[1];
    const t3 = (reminderTime3Input && reminderTime3Input.value) || DEFAULT_REMINDER_TIMES[2];
    saveReminderTimes([t1, t2, t3]);
    await updateFoodReminderDot();
    showFastToast("تم حفظ مواعيد التذكير", false, null);
  });
}

if (resetRemindersBtn) {
  resetRemindersBtn.addEventListener("click", async function () {
    saveReminderTimes(DEFAULT_REMINDER_TIMES.slice());
    initRemindersUI();
    await updateFoodReminderDot();
    showFastToast("تم استرجاع المواعيد الافتراضية", false, null);
  });
}

async function updateFoodReminderDot() {
  if (!foodReminderDot) return;
  const times = loadReminderTimes().slice().sort();
  const nowHHMM = getCurrentTimeString();

  // نجد آخر ميعاد تذكير عدى النهاردة
  let passedIndex = -1;
  for (let i = 0; i < times.length; i++) {
    if (times[i] <= nowHHMM) {
      passedIndex = i;
    }
  }

  if (passedIndex === -1) {
    foodReminderDot.style.display = "none";
    return;
  }

  const windowStart = (passedIndex === 0) ? "00:00" : times[passedIndex - 1];
  const todayStr = formatDateString(new Date());
  const todayOccasions = await db.eatingOccasions.where("date").equals(todayStr).toArray();

  const loggedSinceWindow = todayOccasions.some(function (occ) {
    return !occ.time || occ.time >= windowStart;
  });

  foodReminderDot.style.display = loggedSinceWindow ? "none" : "inline-block";
}

// ==========================================
// 9. بيانات الأكلات والأقسام الأولية (STARTER_FOOD_DATA)
// ==========================================
const STARTER_CATEGORIES = [
  "نشويات وخبز",
  "بقوليات وفطار",
  "أطباق طبيخ",
  "محشي",
  "ساندوتشات ووجبات سريعة",
  "سلطات وخضار",
  "سناكس وحلويات",
  "مشروبات",
  "فاكهة"
];

const STARTER_DISHES = [
  // نشويات وخبز
  { name: "عيش بلدي", category: "نشويات وخبز", unit: "رغيف", calories: 300, sugar: 1, protein: 10, carbs: 60, fat: 2, reliability: "medium" },
  { name: "عيش شامي", category: "نشويات وخبز", unit: "رغيف", calories: 190, sugar: 1, protein: 6, carbs: 38, fat: 1, reliability: "medium" },
  { name: "أرز أبيض", category: "نشويات وخبز", unit: "طبق وسط", calories: 300, sugar: 0, protein: 5, carbs: 56, fat: 6, reliability: "medium" },
  { name: "مكرونة بالصلصة", category: "نشويات وخبز", unit: "طبق وسط", calories: 380, sugar: 6, protein: 12, carbs: 66, fat: 8, reliability: "medium" },
  { name: "مكرونة بشاميل", category: "نشويات وخبز", unit: "طبق وسط", calories: 650, sugar: 6, protein: 20, carbs: 42, fat: 29, reliability: "low" },

  // بقوليات وفطار
  { name: "فول مدمس بزيت وليمون", category: "بقوليات وفطار", unit: "طبق وسط", calories: 320, sugar: 2, protein: 17, carbs: 36, fat: 12, reliability: "medium" },
  { name: "طعمية", category: "بقوليات وفطار", unit: "قطعة", calories: 70, sugar: 0.5, protein: 3, carbs: 6, fat: 4, reliability: "medium" },
  { name: "بيض مسلوق", category: "بقوليات وفطار", unit: "واحدة", calories: 75, sugar: 0.5, protein: 6, carbs: 0.5, fat: 5, reliability: "high" },
  { name: "بيض مقلي", category: "بقوليات وفطار", unit: "واحدة", calories: 100, sugar: 0.5, protein: 6, carbs: 0.5, fat: 8, reliability: "medium" },
  { name: "جبنة قريش", category: "بقوليات وفطار", unit: "طبق صغير", calories: 90, sugar: 3, protein: 11, carbs: 3, fat: 4, reliability: "medium" },
  { name: "جبنة بيضاء", category: "بقوليات وفطار", unit: "قطعة", calories: 100, sugar: 1, protein: 6, carbs: 2, fat: 8, reliability: "medium" },
  { name: "زبادي", category: "بقوليات وفطار", unit: "واحدة", calories: 90, sugar: 7, protein: 5, carbs: 7, fat: 5, reliability: "medium" },
  { name: "لبن كامل الدسم", category: "بقوليات وفطار", unit: "كوباية", calories: 150, sugar: 12, protein: 8, carbs: 12, fat: 8, reliability: "medium" },
  { name: "عسل أسود", category: "بقوليات وفطار", unit: "معلقة", calories: 55, sugar: 14, protein: 0, carbs: 14, fat: 0, reliability: "medium" },
  { name: "مربى", category: "بقوليات وفطار", unit: "معلقة", calories: 50, sugar: 12, protein: 0, carbs: 13, fat: 0, reliability: "medium" },
  { name: "طحينة", category: "بقوليات وفطار", unit: "معلقة", calories: 90, sugar: 0, protein: 3, carbs: 3, fat: 8, reliability: "medium" },
  { name: "حلاوة طحينية", category: "بقوليات وفطار", unit: "قطعة", calories: 160, sugar: 12, protein: 4, carbs: 15, fat: 10, reliability: "medium" },

  // أطباق طبيخ
  { name: "ملوخية", category: "أطباق طبيخ", unit: "طبق وسط", calories: 150, sugar: 1, protein: 8, carbs: 9, fat: 9, reliability: "low" },
  { name: "بامية باللحمة", category: "أطباق طبيخ", unit: "طبق وسط", calories: 280, sugar: 5, protein: 14, carbs: 16, fat: 18, reliability: "low" },
  { name: "صينية بطاطس", category: "أطباق طبيخ", unit: "طبق وسط", calories: 350, sugar: 2, protein: 5, carbs: 45, fat: 17, reliability: "low" },
  { name: "كفتة مشوية", category: "أطباق طبيخ", unit: "قطعة", calories: 150, sugar: 0.5, protein: 10, carbs: 2, fat: 11, reliability: "low" },
  { name: "لحمة مطبوخة", category: "أطباق طبيخ", unit: "طبق صغير", calories: 250, sugar: 0, protein: 25, carbs: 0, fat: 17, reliability: "low" },
  { name: "صدر دجاج مشوي", category: "أطباق طبيخ", unit: "طبق وسط", calories: 250, sugar: 0, protein: 46, carbs: 0, fat: 5, reliability: "medium" },
  { name: "فخذة دجاج بالجلد", category: "أطباق طبيخ", unit: "قطعة", calories: 230, sugar: 0, protein: 25, carbs: 0, fat: 14, reliability: "low" },
  { name: "سمك مشوي", category: "أطباق طبيخ", unit: "قطعة", calories: 200, sugar: 0, protein: 30, carbs: 0, fat: 8, reliability: "low" },
  { name: "كشري", category: "أطباق طبيخ", unit: "طبق وسط", calories: 800, sugar: 7, protein: 20, carbs: 110, fat: 12, reliability: "low" },

  // محشي
  { name: "محشي ورق عنب", category: "محشي", unit: "قطعة", calories: 50, sugar: 0.5, protein: 1, carbs: 8, fat: 2, reliability: "low" },
  { name: "محشي كرنب", category: "محشي", unit: "قطعة", calories: 60, sugar: 1, protein: 1.5, carbs: 9, fat: 2, reliability: "low" },
  { name: "محشي كوسة أو باذنجان أو فلفل", category: "محشي", unit: "قطعة", calories: 80, sugar: 2, protein: 2, carbs: 12, fat: 3, reliability: "low" },

  // ساندوتشات ووجبات سريعة
  { name: "ساندوتش فول", category: "ساندوتشات ووجبات سريعة", unit: "واحدة", calories: 420, sugar: 3, protein: 16, carbs: 62, fat: 11, reliability: "low" },
  { name: "ساندوتش طعمية", category: "ساندوتشات ووجبات سريعة", unit: "واحدة", calories: 480, sugar: 3, protein: 15, carbs: 60, fat: 20, reliability: "low" },
  { name: "ساندوتش بطاطس مقلية", category: "ساندوتشات ووجبات سريعة", unit: "واحدة", calories: 560, sugar: 3, protein: 10, carbs: 85, fat: 21, reliability: "low" },
  { name: "ساندوتش شاورما فراخ", category: "ساندوتشات ووجبات سريعة", unit: "واحدة", calories: 450, sugar: 3, protein: 25, carbs: 40, fat: 20, reliability: "low" },
  { name: "بطاطس مقلية", category: "ساندوتشات ووجبات سريعة", unit: "طبق وسط", calories: 450, sugar: 1, protein: 5, carbs: 55, fat: 23, reliability: "low" },

  // سلطات وخضار
  { name: "سلطة خضراء بزيت", category: "سلطات وخضار", unit: "طبق صغير", calories: 60, sugar: 3, protein: 1, carbs: 5, fat: 4, reliability: "medium" },
  { name: "سلطة زبادي", category: "سلطات وخضار", unit: "طبق صغير", calories: 70, sugar: 5, protein: 4, carbs: 6, fat: 3, reliability: "medium" },

  // سناكس وحلويات
  { name: "بسكويت بالتمر", category: "سناكس وحلويات", unit: "قطعة", calories: 60, sugar: 4, protein: 1, carbs: 10, fat: 2, reliability: "low" },
  { name: "كيك من البيت", category: "سناكس وحلويات", unit: "قطعة", calories: 230, sugar: 18, protein: 3, carbs: 30, fat: 11, reliability: "low" },
  { name: "قرص من البيت", category: "سناكس وحلويات", unit: "قطعة", calories: null, sugar: null, protein: null, carbs: null, fat: null, reliability: "low" },
  { name: "شيبسي بالجبنة", category: "سناكس وحلويات", unit: "واحدة", calories: 150, sugar: 1, protein: 2, carbs: 15, fat: 9, reliability: "low" },
  { name: "تمر", category: "سناكس وحلويات", unit: "قطعة", calories: 23, sugar: 5, protein: 0.2, carbs: 6, fat: 0, reliability: "medium" },

  // مشروبات
  { name: "شاي بسكر", category: "مشروبات", unit: "كوباية", calories: 35, sugar: 9, protein: 0, carbs: 9, fat: 0, reliability: "low" },
  { name: "شاي بدون سكر", category: "مشروبات", unit: "كوباية", calories: 2, sugar: 0, protein: 0, carbs: 0, fat: 0, reliability: "high" },
  { name: "شويبس أناناس", category: "مشروبات", unit: "واحدة", calories: null, sugar: null, protein: null, carbs: null, fat: null, reliability: "low" },
  { name: "ماكسي ليمون نعناع", category: "مشروبات", unit: "واحدة", calories: null, sugar: null, protein: null, carbs: null, fat: null, reliability: "low" },
  { name: "سبرايت", category: "مشروبات", unit: "كوباية", calories: null, sugar: null, protein: null, carbs: null, fat: null, reliability: "low" },

  // فاكهة
  { name: "موز", category: "فاكهة", unit: "واحدة", calories: 105, sugar: 14, protein: 1.3, carbs: 27, fat: 0.4, reliability: "medium" },
  { name: "تفاح", category: "فاكهة", unit: "واحدة", calories: 95, sugar: 19, protein: 0.5, carbs: 25, fat: 0.3, reliability: "medium" },
  { name: "برتقال", category: "فاكهة", unit: "واحدة", calories: 70, sugar: 12, protein: 1.3, carbs: 17, fat: 0.2, reliability: "medium" },
  { name: "مانجو", category: "فاكهة", unit: "واحدة", calories: null, sugar: null, protein: null, carbs: null, fat: null, reliability: "low" },
  { name: "بطيخ", category: "فاكهة", unit: "قطعة", calories: null, sugar: null, protein: null, carbs: null, fat: null, reliability: "low" },
  { name: "جوافة", category: "فاكهة", unit: "واحدة", calories: null, sugar: null, protein: null, carbs: null, fat: null, reliability: "low" },
  { name: "رمان", category: "فاكهة", unit: "واحدة", calories: null, sugar: null, protein: null, carbs: null, fat: null, reliability: "low" },
  { name: "فراولة", category: "فاكهة", unit: "طبق صغير", calories: null, sugar: null, protein: null, carbs: null, fat: null, reliability: "low" },
  { name: "عنب", category: "فاكهة", unit: "طبق صغير", calories: null, sugar: null, protein: null, carbs: null, fat: null, reliability: "low" },
  { name: "تين", category: "فاكهة", unit: "واحدة", calories: null, sugar: null, protein: null, carbs: null, fat: null, reliability: "low" },
  { name: "يوسفي", category: "فاكهة", unit: "واحدة", calories: null, sugar: null, protein: null, carbs: null, fat: null, reliability: "low" }
];

async function seedStarterFoodData() {
  const existingCategories = await db.categories.toArray();
  const existingDishes = await db.dishes.toArray();

  // لو دي أول مرة خالص، نضيف الأقسام والأطباق الجاهزة.
  // لو التطبيق كان شغال قبل كده، ما نرجعش أطباق المستخدم مسحها.
  const isFirstSeed = existingCategories.length === 0 && existingDishes.length === 0;
  const catMap = {};
  for (const c of existingCategories) {
    catMap[c.name.trim()] = c.id;
  }

  if (isFirstSeed) {
    for (const name of STARTER_CATEGORIES) {
      const id = await db.categories.add({ name: name });
      catMap[name] = id;
    }
  }

  const knownDishes = existingDishes.slice();

  const starterByName = {};
  for (const item of STARTER_DISHES) {
    starterByName[item.name.trim()] = item;
  }

  // مرة واحدة بس: نصلح قيمتين قديمتين، ونملأ الماكروز الفاضية فقط.
  // أي رقم المستخدم كتبه بنفسه ما يتلمسش، وموثوقية الطبق ما تتغيرش.
  for (const d of existingDishes) {
    const trimmed = d.name.trim();
    const starter = starterByName[trimmed];
    const patch = {};

    if (trimmed === "مكرونة بشاميل" && d.calories === 520) {
      patch.calories = 650;
    }
    if (trimmed === "كشري" && d.calories === 650) {
      patch.calories = 800;
    }

    if (starter) {
      for (const field of ["protein", "carbs", "fat"]) {
        const currentValue = d[field];
        const starterValue = starter[field];
        if ((currentValue === null || currentValue === undefined || currentValue === "") &&
            starterValue !== null && starterValue !== undefined) {
          patch[field] = starterValue;
        }
      }
    }

    if (Object.keys(patch).length > 0) {
      await db.dishes.update(d.id, patch);
    }
  }

  let addedCount = 0;
  let skippedCount = 0;

  if (isFirstSeed) {
    for (const item of STARTER_DISHES) {
      const trimmedName = item.name.trim();
      if (findDuplicateDish(trimmedName, null, knownDishes)) {
        skippedCount++;
        continue;
      }

      const catId = catMap[item.category] || null;
      await db.dishes.add({
        name: trimmedName,
        categoryId: catId,
        unit: item.unit,
        calories: item.calories,
        protein: item.protein,
        carbs: item.carbs,
        fat: item.fat,
        sugar: item.sugar,
        sodium: null,
        unitMl: null,
        caffeine: null,
        unitGrams: null,
        isDiet: null,
        reliability: item.reliability || "low"
      });
      knownDishes.push({ name: trimmedName });
      addedCount++;
    }
  }

  return { addedCount, skippedCount };
}

const STARTER_SEED_DONE_KEY = "starterFoodSeedDoneV1";

// الأطباق الجاهزة تتحط مرة واحدة بس، عشان اللي يتمسح ما يرجعش تاني.
async function seedStarterFoodDataOnce() {
  let alreadyDone = false;
  try {
    alreadyDone = localStorage.getItem(STARTER_SEED_DONE_KEY) === "1";
  } catch (e) {}

  if (alreadyDone) {
    return { addedCount: 0, skippedCount: 0 };
  }

  const result = await seedStarterFoodData();

  try {
    localStorage.setItem(STARTER_SEED_DONE_KEY, "1");
  } catch (e) {}

  return result;
}

// قسم المخللات (Slice 2E): يتحط مرة واحدة بس على جهاز المستخدم،
// من غير أي أرقام، ومن غير لمس أي طبق موجود (حتى لو اسمه "مخلل").
// علامة localStorage عشان اللي يتمسح بعد كده ما يرجعش لوحده.
const PICKLES_SEED_DONE_KEY = "picklesSeedDoneV1";
const PICKLE_DISH_NAMES = ["لفت مخلل", "خيار مخلل", "جزر مخلل"];

async function seedPicklesOnce() {
  let alreadyDone = false;
  try {
    alreadyDone = localStorage.getItem(PICKLES_SEED_DONE_KEY) === "1";
  } catch (e) {}
  if (alreadyDone) return;

  await db.transaction("rw", db.categories, db.dishes, async function () {
    const categories = await db.categories.toArray();
    let picklesCategory = categories.find(function (cat) {
      return normalizeArabic(cat.name) === normalizeArabic("مخللات");
    });
    if (!picklesCategory) {
      const categoryId = await db.categories.add({ name: "مخللات" });
      picklesCategory = { id: categoryId, name: "مخللات" };
    }

    const knownDishes = await db.dishes.toArray();
    for (const name of PICKLE_DISH_NAMES) {
      if (findDuplicateDish(name, null, knownDishes)) continue;
      const dish = {
        name: name,
        categoryId: picklesCategory.id,
        unit: "قطعة",
        calories: null,
        protein: null,
        carbs: null,
        fat: null,
        sugar: null,
        sodium: null,
        unitMl: null,
        caffeine: null,
        unitGrams: null,
        isDiet: null,
        reliability: "low",
        isTemporary: false
      };
      dish.id = await db.dishes.add(dish);
      knownDishes.push(dish);
    }
  });

  try {
    localStorage.setItem(PICKLES_SEED_DONE_KEY, "1");
  } catch (e) {}
}

// ==========================================
// 10. تشغيل العرض عند فتح الصفحة
// ==========================================
async function initApp() {
  initRemindersUI();
  await seedStarterFoodDataOnce();
  await seedPicklesOnce();
  await showCategories();
  await showDishes();
  await showSavedMeals();
  await showLoggedMeals();
  await updateHomeCaloriesSummary();
  await updateNeedsNumbersBadge();
  await updateWeighOnceReminder();
  await updateFoodReminderDot();
  setInterval(updateFoodReminderDot, 60000);
}

initApp();