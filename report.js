// report.js — التقرير الأسبوعي (Slice 4)
// الشريحة دي بتقرأ البيانات بس: ما بتغيّرش أي وزن أو وجبة أو جلسة أو مجموعة.

// ==========================================
// 0. ثوابت ودوال حساب صغيرة (قابلة للاختبار لوحدها)
// ==========================================

// عدد الأيام المسجلة المطلوب قبل ظهور التقييم (نفس قاعدة getFoodVerdict).
const REPORT_READY_LOGGED_DAYS = 14;
// اليوم المسجل في الأكل = يوم فيه وجبتين على الأقل.
const REPORT_MIN_MEALS_PER_LOGGED_DAY = 2;
// هدف الوزن بالكجم (نفس GOAL_WEIGHT في app.js).
const REPORT_GOAL_WEIGHT_KG = 80; // افتراضي بس؛ القيمة الفعلية من الإعدادات
function reportGoalWeightKg() {
  return typeof loadGoalWeight === "function" ? loadGoalWeight() : REPORT_GOAL_WEIGHT_KG;
}

function reportAddDays(dateObj, days) {
  return new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate() + days);
}

function reportDateText(dateObj) {
  if (typeof formatDateString === "function") return formatDateString(dateObj);
  const month = String(dateObj.getMonth() + 1).padStart(2, "0");
  const day = String(dateObj.getDate()).padStart(2, "0");
  return dateObj.getFullYear() + "-" + month + "-" + day;
}

function reportParseDate(dateStr) {
  const parts = String(dateStr || "").split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

// أسبوع التقرير: من السبت للجمعة. بيعيد استخدام getSaturdayOfWeek من food.js.
function reportWeekRange(anyDate) {
  const saturday = (typeof getSaturdayOfWeek === "function")
    ? getSaturdayOfWeek(anyDate)
    : reportAddDays(anyDate, -((anyDate.getDay() + 1) % 7));
  const friday = reportAddDays(saturday, 6);
  return {
    saturday: saturday,
    friday: friday,
    startStr: reportDateText(saturday),
    endStr: reportDateText(friday)
  };
}

function reportDatesBetween(startDate, endDate) {
  const dates = [];
  let current = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
  const end = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
  while (current <= end) {
    dates.push(reportDateText(current));
    current = reportAddDays(current, 1);
  }
  return dates;
}

function reportRound5(value) {
  return Math.round(value / 5) * 5;
}

function reportFormatNumber(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  const rounded = Math.round(Number(value) * 10) / 10;
  return String(rounded);
}

function reportSignedNumber(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  const rounded = Math.round(Number(value) * 10) / 10;
  return (rounded > 0 ? "+" : "") + String(rounded);
}

// ملخص أكل لفترة من ملخصات أيام جاهزة (من getDaySummary في food.js).
// المتوسطات على الأيام المسجلة بس (وجبتين أو أكثر)، والناقص بيتحسب وبيتقال.
function reportFoodStats(daySummaries) {
  const logged = (daySummaries || []).filter(function (day) {
    return day && day.summary && day.summary.occasionCount >= REPORT_MIN_MEALS_PER_LOGGED_DAY;
  });
  const stats = {
    loggedDays: logged.length,
    totalDays: (daySummaries || []).length,
    avgCalories: null,
    avgProtein: null,
    avgCarbs: null,
    avgFat: null,
    missingCaloriesCount: 0,
    missingMacrosCount: 0,
    weakestRel: null,
    loggedDates: logged.map(function (day) { return day.dateStr; })
  };
  if (logged.length === 0) return stats;

  let totalCal = 0, totalProtein = 0, totalCarbs = 0, totalFat = 0;
  let weakestRank = 3;
  logged.forEach(function (day) {
    const s = day.summary;
    totalCal += s.roundedCal || 0;
    totalProtein += s.protein || 0;
    totalCarbs += s.carbs || 0;
    totalFat += s.fat || 0;
    stats.missingCaloriesCount += s.missingCount || 0;
    stats.missingMacrosCount += s.missingMacrosCount || 0;
    const rel = (typeof normalizeReliability === "function")
      ? normalizeReliability(s.weakestRel) : s.weakestRel;
    const rank = rel === "high" ? 3 : (rel === "medium" ? 2 : 1);
    if (rank < weakestRank) weakestRank = rank;
  });
  stats.avgCalories = reportRound5(totalCal / logged.length);
  stats.avgProtein = Math.round(totalProtein / logged.length);
  stats.avgCarbs = Math.round(totalCarbs / logged.length);
  stats.avgFat = Math.round(totalFat / logged.length);
  stats.weakestRel = weakestRank === 3 ? "high" : (weakestRank === 2 ? "medium" : "low");
  return stats;
}

// قسم الوزن: وزنات الأسبوع + آخر وزن لحد نهاية الأسبوع وفرقه عن اللي قبله وعن الهدف.
function reportWeightStats(weights, startStr, endStr) {
  const sorted = (weights || [])
    .filter(function (w) { return w && w.date && w.value !== null && w.value !== undefined; })
    .slice()
    .sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : (a.id || 0) - (b.id || 0)); });
  const inWeek = sorted.filter(function (w) { return w.date >= startStr && w.date <= endStr; });
  const upToEnd = sorted.filter(function (w) { return w.date <= endStr; });
  const latest = upToEnd.length ? upToEnd[upToEnd.length - 1] : null;
  const previous = upToEnd.length > 1 ? upToEnd[upToEnd.length - 2] : null;
  return {
    inWeek: inWeek,
    latest: latest,
    previous: previous,
    diffFromPrevious: (latest && previous) ? Number(latest.value) - Number(previous.value) : null,
    diffFromGoal: latest ? Number(latest.value) - reportGoalWeightKg() : null
  };
}

// قسم التمارين: جلسات مؤرخة جوه الفترة بس؛ «سجل سابق» من غير تاريخ بره الحساب دايمًا.
function reportWorkoutStats(sessions, sets, exercises, gyms, startStr, endStr) {
  const exercisesById = {};
  (exercises || []).forEach(function (e) { exercisesById[e.id] = e; });
  const gymsById = {};
  (gyms || []).forEach(function (g) { gymsById[g.id] = g; });

  const inRange = (sessions || [])
    .filter(function (s) {
      return s && s.date && s.legacyKey !== "legacy-log" &&
        s.date >= startStr && s.date <= endStr;
    })
    .slice()
    .sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : (a.id || 0) - (b.id || 0)); });

  const sessionIds = {};
  inRange.forEach(function (s) { sessionIds[s.id] = true; });
  const rangeSets = (sets || []).filter(function (set) { return sessionIds[set.sessionId]; });

  const exerciseIds = {};
  const muscleGroups = {};
  rangeSets.forEach(function (set) {
    exerciseIds[set.exerciseId] = true;
    const exercise = exercisesById[set.exerciseId];
    const group = exercise && (exercise.muscleGroup || "").trim();
    if (group) muscleGroups[group] = true;
  });

  const perSession = inRange.map(function (session) {
    const ownSets = rangeSets.filter(function (set) { return set.sessionId === session.id; });
    const ownExercises = {};
    ownSets.forEach(function (set) { ownExercises[set.exerciseId] = true; });
    const gym = session.gymId ? gymsById[session.gymId] : null;
    return {
      session: session,
      date: session.date,
      gymName: gym ? gym.name : "من غير جيم",
      exerciseCount: Object.keys(ownExercises).length,
      setCount: ownSets.length
    };
  });

  return {
    sessionCount: inRange.length,
    setCount: rangeSets.length,
    exerciseIds: Object.keys(exerciseIds).map(Number),
    exerciseNames: Object.keys(exerciseIds).map(function (id) {
      const exercise = exercisesById[id];
      return exercise
        ? ((typeof exerciseDisplayName === "function") ? exerciseDisplayName(exercise) : exercise.originalName)
        : "تمرين";
    }),
    muscleGroups: Object.keys(muscleGroups),
    perSession: perSession,
    sets: rangeSets,
    sessions: inRange
  };
}

// حجم العضلات الأسبوعي (Slice 3C B3): عدد المجموعات الأساسية بس، من غير حكم.
function reportMuscleVolume(sessions, sets, exercises, startStr, endStr) {
  const exercisesById = {};
  (exercises || []).forEach(function (e) { exercisesById[e.id] = e; });
  const inRange = {};
  (sessions || []).forEach(function (s) {
    if (s && s.date && s.legacyKey !== "legacy-log" && s.date >= startStr && s.date <= endStr) {
      inRange[s.id] = true;
    }
  });
  const counts = {};
  const order = [];
  (sets || []).forEach(function (set) {
    if (!inRange[set.sessionId]) return;
    const type = set.setType || "working";
    if (type !== "working") return;
    const exercise = exercisesById[set.exerciseId];
    const group = exercise && (exercise.muscleGroup || "").trim()
      ? exercise.muscleGroup.trim() : "غير مصنّف";
    if (!counts[group]) { counts[group] = 0; order.push(group); }
    counts[group] += 1;
  });
  return order.map(function (group) { return { muscleGroup: group, count: counts[group] }; });
}

// أيام التدريب/الراحة وآخر تمرين: تواريخ مميزة لجلسات مؤرخة فيها مجموعة على الأقل.
function reportTrainingDays(sessions, sets, startStr, endStr, referenceStr) {
  const sessionsWithSets = {};
  (sets || []).forEach(function (set) { sessionsWithSets[set.sessionId] = true; });
  const datesInWeek = {};
  let lastDate = null;
  (sessions || []).forEach(function (s) {
    if (!s || !s.date || s.legacyKey === "legacy-log" || !sessionsWithSets[s.id]) return;
    if (s.date >= startStr && s.date <= endStr) datesInWeek[s.date] = true;
    if (s.date <= endStr && (!lastDate || s.date > lastDate)) lastDate = s.date;
  });
  const trainingDays = Object.keys(datesInWeek).length;
  let daysSinceLast = null;
  if (lastDate && referenceStr) {
    daysSinceLast = Math.round(
      (reportParseDate(referenceStr) - reportParseDate(lastDate)) / 86400000);
    if (daysSinceLast < 0) daysSinceLast = null;
  }
  return {
    trainingDays: trainingDays,
    restDays: 7 - trainingDays,
    lastDate: lastDate,
    daysSinceLast: daysSinceLast
  };
}

// ==========================================
// 1. شاشة التقرير (المرحلة A)
// ==========================================

let reportWeekSaturday = null;
let reportLastModel = null;

function reportEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined && text !== null) el.textContent = text;
  return el;
}

async function reportLoadFoodDays(startDate, endDate) {
  const dates = reportDatesBetween(startDate, endDate);
  const days = [];
  for (const dateStr of dates) {
    days.push({ dateStr: dateStr, summary: await getDaySummary(dateStr) });
  }
  return days;
}

async function buildReportModel(weekSaturday) {
  const range = reportWeekRange(weekSaturday);
  // أداء (Slice 3D C2): استعلامات بحدود وفهارس، مش تحميل كل الجلسات والمجموعات.
  // نافذة التقييم: آخر أسبوعين والأسبوعين اللي قبلهم لحد نهاية الأسبوع المختار.
  const windowStartStr = reportDateText(reportAddDays(range.friday, -27));
  const periodWeights = await db.weights.where("date")
    .between(windowStartStr, range.endStr, true, true).toArray();
  const latestWeights = await db.weights.where("date")
    .belowOrEqual(range.endStr).reverse().limit(2).toArray();
  const weightsById = {};
  periodWeights.concat(latestWeights).forEach(function (w) { weightsById[w.id] = w; });
  const weights = Object.keys(weightsById).map(function (id) { return weightsById[id]; });
  const foodDays = await reportLoadFoodDays(range.saturday, range.friday);
  const sessions = await db.sessions.where("date")
    .between(windowStartStr, range.endStr, true, true).toArray();
  const sessionIds = sessions.map(function (s) { return s.id; });
  const sets = sessionIds.length
    ? await db.sets.where("sessionId").anyOf(sessionIds).toArray() : [];
  const exercises = await db.exercises.toArray();
  const gyms = await db.gyms.toArray();
  const workouts = reportWorkoutStats(sessions, sets, exercises, gyms,
    range.startStr, range.endStr);
  // تقدم التمارين: مجموعات سابقة للتمارين بتاعة الأسبوع ده بس، بفهرس exerciseId.
  let progressSets = sets;
  let progressSessions = sessions;
  if (workouts.exerciseIds.length) {
    const earlierSets = await db.sets.where("exerciseId")
      .anyOf(workouts.exerciseIds).toArray();
    const seenSet = {};
    progressSets = sets.concat(earlierSets.filter(function (set) {
      if (seenSet[set.id]) return false;
      seenSet[set.id] = true;
      return !sessionIds.includes(set.sessionId);
    }));
    const extraIds = [];
    earlierSets.forEach(function (set) {
      if (!sessionIds.includes(set.sessionId) && !extraIds.includes(set.sessionId)) {
        extraIds.push(set.sessionId);
      }
    });
    if (extraIds.length) {
      const extraSessions = await db.sessions.bulkGet(extraIds);
      progressSessions = sessions.concat(extraSessions.filter(Boolean));
    }
  }
  const fastingRecords = (db.fastingDays)
    ? await db.fastingDays.where("date")
        .between(range.startStr, range.endStr, true, true).toArray() : [];
  const fasting = (typeof fastingWeekStats === "function")
    ? fastingWeekStats(range.startStr, range.endStr, fastingRecords,
        reportDateText(new Date())) : null;
  const referenceStr = reportDateText(new Date()) < range.endStr
    ? reportDateText(new Date()) : range.endStr;
  const trainingDays = reportTrainingDays(sessions, sets, range.startStr,
    range.endStr, referenceStr);
  if (!trainingDays.lastDate) {
    // آخر تمرين قبل النافذة: أحدث جلسة مؤرخة فيها مجموعات، بدفعات من فهرس التاريخ.
    let offset = 0;
    while (!trainingDays.lastDate) {
      const batch = await db.sessions.where("date").below(windowStartStr)
        .reverse().offset(offset).limit(50).toArray();
      if (!batch.length) break;
      for (const session of batch) {
        if (session.legacyKey === "legacy-log") continue;
        const count = await db.sets.where("sessionId").equals(session.id).count();
        if (count > 0) { trainingDays.lastDate = session.date; break; }
      }
      offset += batch.length;
      if (batch.length < 50) break;
    }
    if (trainingDays.lastDate) {
      const gap = Math.round((reportParseDate(referenceStr) -
        reportParseDate(trainingDays.lastDate)) / 86400000);
      trainingDays.daysSinceLast = gap < 0 ? null : gap;
    }
  }
  return {
    range: range,
    weight: reportWeightStats(weights, range.startStr, range.endStr),
    foodDays: foodDays,
    food: reportFoodStats(foodDays),
    workouts: workouts,
    muscleVolume: reportMuscleVolume(sessions, sets, exercises, range.startStr, range.endStr),
    trainingDays: trainingDays,
    fasting: fasting,
    allWeights: weights,
    allSessions: sessions,
    allSets: sets,
    progressSets: progressSets,
    progressSessions: progressSessions,
    allExercises: exercises,
    allGyms: gyms
  };
}

// بلاطات أرقام بدل سطور طويلة مفصولة بـ |
function reportTiles(container, tiles) {
  const wrap = reportEl("div", "stat-tiles report-tiles");
  tiles.forEach(function (t) {
    const tile = reportEl("div", "stat-tile");
    tile.appendChild(reportEl("span", "", t[0]));
    const strong = reportEl("strong", "", String(t[1]));
    if (t[2]) {
      const small = reportEl("small", "", " " + t[2]);
      strong.appendChild(small);
    }
    tile.appendChild(strong);
    wrap.appendChild(tile);
  });
  container.appendChild(wrap);
  return wrap;
}
function reportDateSpan(dateStr) {
  const bdi = document.createElement("bdi");
  bdi.setAttribute("dir", "ltr");
  bdi.className = "ltr-date";
  bdi.textContent = dateStr;
  return bdi;
}

function renderReportWeightSection(container, model) {
  const w = model.weight;
  container.innerHTML = "";
  if (w.inWeek.length === 0) {
    container.appendChild(reportEl("p", "report-empty", "مفيش وزن الأسبوع ده"));
  } else {
    const list = reportEl("ul", "report-list");
    w.inWeek.forEach(function (entry) {
      list.appendChild(reportEl("li", "", entry.date + " — " + reportFormatNumber(entry.value) + " كجم"));
    });
    container.appendChild(list);
  }
  if (!w.latest) {
    container.appendChild(reportEl("p", "report-empty", "لسه مفيش أي وزن مسجل — آخر وزن: —"));
    return;
  }
  const tiles = [["آخر وزن", reportFormatNumber(w.latest.value), "كجم"]];
  if (w.diffFromPrevious !== null) {
    tiles.push(["الفرق عن اللي قبله", reportSignedNumber(w.diffFromPrevious), "كجم"]);
  }
  tiles.push(["الفرق عن هدف " + reportGoalWeightKg(), reportSignedNumber(w.diffFromGoal), "كجم"]);
  reportTiles(container, tiles);
  const dateLine = reportEl("p", "report-line", "تاريخ آخر وزن: ");
  dateLine.appendChild(reportDateSpan(w.latest.date));
  container.appendChild(dateLine);
}

function renderReportFoodSection(container, model) {
  const f = model.food;
  container.innerHTML = "";
  container.appendChild(reportEl("p", "report-line",
    "أيام مسجلة: " + f.loggedDays + " من 7 (اليوم المسجل = وجبتين أو أكثر)"));
  if (f.loggedDays === 0) {
    container.appendChild(reportEl("p", "report-empty", "مفيش أيام أكل مسجلة الأسبوع ده — المتوسطات: —"));
    return;
  }
  reportTiles(container, [
    ["متوسط السعرات", "≈ " + f.avgCalories, "سعر/يوم"],
    ["متوسط البروتين", "≈ " + f.avgProtein, "جم/يوم"],
    ["كارب / دهون", "≈ " + f.avgCarbs + " / " + f.avgFat, "جم"]
  ]);
  const notes = [];
  if (f.missingCaloriesCount > 0) notes.push(formatMissingCountText(f.missingCaloriesCount));
  if (f.missingMacrosCount > 0) notes.push(formatMissingMacrosText(f.missingMacrosCount));
  const noteP = reportEl("p", "summary-notes");
  if (notes.length) noteP.appendChild(reportEl("span", "badge-missing", notes.join(" · ")));
  noteP.appendChild(reportEl("span", "badge " + reliabilityBadgeClass(f.weakestRel),
    "موثوقية " + reliabilityText(f.weakestRel)));
  container.appendChild(noteP);

  const limits = loadReportLimits();
  const limitDays = reportLimitDays(model.foodDays, limits.calorieLimit);
  if (limitDays) {
    const list = reportEl("ul", "report-list");
    limitDays.rows.forEach(function (row) {
      list.appendChild(reportEl("li", "",
        row.dateStr + ": ≈ " + row.calories + " سعر — " + (row.over ? "فوق الحد" : "تحت الحد")));
    });
    container.appendChild(list);
    container.appendChild(reportEl("p", "report-line",
      "أيام فوق حد " + limitDays.limit + " سعر: " + limitDays.overCount +
      " من " + limitDays.rows.length + " يوم مسجل"));
  }
  if (limits.proteinGoal) {
    container.appendChild(reportEl("p", "report-line",
      "هدف البروتين اللي حطيته: " + limits.proteinGoal + " جم / يوم"));
  }
}

function renderReportWorkoutsSection(container, model) {
  const wo = model.workouts;
  container.innerHTML = "";
  const days = model.trainingDays;
  if (days) {
    reportTiles(container, [
      ["أيام تدريب", days.trainingDays, ""],
      ["أيام راحة", days.restDays, ""],
      ["آخر تمرين", days.daysSinceLast === null ? "—" : "من " + days.daysSinceLast + " أيام", ""]
    ]);
  }
  if (model.muscleVolume && model.muscleVolume.length) {
    container.appendChild(reportEl("p", "report-line",
      "مجموعات أساسية لكل عضلة: " + model.muscleVolume.map(function (row) {
        return row.muscleGroup + " " + row.count;
      }).join("، ")));
  }
  if (wo.sessionCount === 0) {
    container.appendChild(reportEl("p", "report-empty", "مفيش جلسات تمارين مؤرخة الأسبوع ده — الجلسات: —"));
    return;
  }
  reportTiles(container, [
    ["الجلسات", wo.sessionCount, ""],
    ["المجموعات", wo.setCount, ""],
    ["تمارين مختلفة", wo.exerciseNames.length, ""]
  ]);
  if (wo.muscleGroups.length) {
    container.appendChild(reportEl("p", "report-line", "العضلات: " + wo.muscleGroups.join("، ")));
  }
  if (wo.exerciseNames.length) {
    container.appendChild(reportEl("p", "report-line", "التمارين: " + wo.exerciseNames.join("، ")));
  }
  const list = reportEl("ul", "report-list");
  wo.perSession.forEach(function (row) {
    list.appendChild(reportEl("li", "",
      row.date + " — " + row.gymName + " — " + row.exerciseCount + " تمرين، " + row.setCount + " مجموعة"));
  });
  container.appendChild(list);
}

function renderReportFastingSection(container, model) {
  if (!container) return;
  container.innerHTML = "";
  const f = model.fasting;
  if (!f || f.scheduled === 0) {
    container.appendChild(reportEl("p", "report-empty",
      "لسه مفيش أيام صيام مقررة عدّت في الأسبوع ده"));
    return;
  }
  container.appendChild(reportEl("p", "report-line",
    "صمت " + f.fasted + " من " + f.scheduled + " يوم صيام مقرر" +
    (f.unknown > 0 ? " (و" + f.unknown + " مش معروف)" : "")));
  const list = reportEl("ul", "report-list");
  f.rows.filter(function (row) { return row.elapsed; }).forEach(function (row) {
    const status = row.status === "fasted" ? "صمت"
      : row.status === "not" ? "ما صمتش" : "مش معروف";
    list.appendChild(reportEl("li", "",
      row.date + " — صيام (" + row.reason + "): " + status));
  });
  container.appendChild(list);
}

async function renderReport() {
  const label = document.getElementById("report-week-label");
  if (!label) return;
  if (!reportWeekSaturday) reportWeekSaturday = reportWeekRange(new Date()).saturday;
  const model = await buildReportModel(reportWeekSaturday);
  reportLastModel = model;
  label.innerHTML = "";
  label.appendChild(document.createTextNode("السبت "));
  label.appendChild(reportDateSpan(model.range.startStr));
  label.appendChild(document.createTextNode(" إلى الجمعة "));
  label.appendChild(reportDateSpan(model.range.endStr));
  renderReportWeightSection(document.getElementById("report-weight-body"), model);
  renderReportFoodSection(document.getElementById("report-food-body"), model);
  renderReportWorkoutsSection(document.getElementById("report-workouts-body"), model);
  renderReportFastingSection(document.getElementById("report-fasting-body"), model);
  await renderReportVerdictSection(document.getElementById("report-verdict-body"), model);
  await renderReportProgressSection(document.getElementById("report-progress-body"), model);
}

function initReportScreen() {
  const prevBtn = document.getElementById("report-prev-week-btn");
  const nextBtn = document.getElementById("report-next-week-btn");
  const thisBtn = document.getElementById("report-this-week-btn");
  if (!prevBtn) return;
  if (!reportWeekSaturday) reportWeekSaturday = reportWeekRange(new Date()).saturday;
  prevBtn.addEventListener("click", function () {
    reportWeekSaturday = reportAddDays(reportWeekSaturday, -7);
    renderReport();
  });
  nextBtn.addEventListener("click", function () {
    reportWeekSaturday = reportAddDays(reportWeekSaturday, 7);
    renderReport();
  });
  thisBtn.addEventListener("click", function () {
    reportWeekSaturday = reportWeekRange(new Date()).saturday;
    renderReport();
  });
  renderReport();
}

if (typeof document !== "undefined") {
  initReportScreen();
}

// ==========================================
// 2. الجاهزية والتقييم الوصفي (المرحلة B)
// ==========================================

// فترة التقييم: آخر أسبوعين لحد نهاية الأسبوع المختار.
const REPORT_VERDICT_PERIOD_DAYS = 14;
// أقل فرق بالأيام بين وزنتين عشان نحسب تغير الوزن.
const REPORT_MIN_WEIGHIN_GAP_DAYS = 7;
// تغير وزن أقل من كده في الفترة يتوصف إنه ثابت تقريبًا.
const REPORT_STABLE_WEIGHT_CHANGE_KG = 0.2;

function reportReadiness(daysLogged) {
  const days = Math.max(0, Number(daysLogged) || 0);
  return {
    ready: days >= REPORT_READY_LOGGED_DAYS,
    daysLogged: days,
    needed: REPORT_READY_LOGGED_DAYS,
    percent: Math.min(100, Math.round((days / REPORT_READY_LOGGED_DAYS) * 100))
  };
}

function reportDirectionWord(change, stableThreshold) {
  if (change === null || change === undefined) return "—";
  if (Math.abs(change) < (stableThreshold || 0)) return "ثابت تقريبًا";
  return change > 0 ? "زاد" : "قل";
}

// تغير الوزن في آخر أسبوعين: أول وآخر وزنة في الفترة، بشرط الفرق بينهما 7 أيام أو أكثر.
function reportWeightVerdict(weights, endStr) {
  const end = reportParseDate(endStr);
  const startStr = reportDateText(reportAddDays(end, -(REPORT_VERDICT_PERIOD_DAYS - 1)));
  const inPeriod = (weights || [])
    .filter(function (w) {
      return w && w.date >= startStr && w.date <= endStr &&
        w.value !== null && w.value !== undefined;
    })
    .slice()
    .sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : (a.id || 0) - (b.id || 0)); });
  if (inPeriod.length < 2) return { ok: false, reason: "محتاج وزنتين على الأقل" };
  const first = inPeriod[0];
  const last = inPeriod[inPeriod.length - 1];
  const gapDays = Math.round((reportParseDate(last.date) - reportParseDate(first.date)) / 86400000);
  if (gapDays < REPORT_MIN_WEIGHIN_GAP_DAYS) {
    return { ok: false, reason: "محتاج وزنتين على الأقل بينهما 7 أيام" };
  }
  const change = Number(last.value) - Number(first.value);
  return {
    ok: true,
    first: first,
    last: last,
    gapDays: gapDays,
    change: change,
    perWeek: change / (gapDays / 7),
    word: reportDirectionWord(change, REPORT_STABLE_WEIGHT_CHANGE_KG)
  };
}

function reportRepsTotal(set) {
  if (!set) return null;
  const parts = [set.repsBoth, set.repsRight, set.repsLeft]
    .filter(function (v) { return v !== null && v !== undefined; });
  if (parts.length === 0) return null;
  return parts.reduce(function (sum, v) { return sum + Number(v); }, 0);
}

// أفضل مجموعة = أعلى وزن، وعند التساوي أعلى عدّات. الوزن الناقص مش بيتحسب.
function reportBestSet(sets) {
  let best = null;
  (sets || []).forEach(function (set) {
    if (!set || set.weight === null || set.weight === undefined) return;
    if (!best || Number(set.weight) > Number(best.weight) ||
        (Number(set.weight) === Number(best.weight) &&
         (reportRepsTotal(set) || 0) > (reportRepsTotal(best) || 0))) {
      best = set;
    }
  });
  return best;
}

function reportSetKgDisplay(set, conversionsByKey) {
  if (!set || set.weightUnit !== "plates" || !set.machineId ||
      set.weight === null || set.weight === undefined || !conversionsByKey) return null;
  const kg = conversionsByKey[set.machineId + "|" + set.weight];
  return kg === undefined ? null : kg;
}

// تقدم تمرين واحد: مقارنة أفضل مجموعة الأسبوع ده بأحدث جلسة سابقة
// لنفس التمرين ونفس الجهاز والوحدة والأساس بس. غير كده: غير قابل للمقارنة + السبب.
function reportExerciseProgress(exerciseId, weekSets, allSets, sessionsById, weekStartStr) {
  const currentBest = reportBestSet((weekSets || []).filter(function (s) {
    return s.exerciseId === exerciseId;
  }));
  if (!currentBest) {
    return { comparable: false, reason: "الوزن مش مسجل الأسبوع ده", currentBest: null };
  }
  const earlier = (allSets || []).filter(function (set) {
    if (set.exerciseId !== exerciseId) return false;
    const session = sessionsById ? sessionsById[set.sessionId] : null;
    return session && session.date && session.legacyKey !== "legacy-log" &&
      session.date < weekStartStr;
  });
  if (earlier.length === 0) {
    return { comparable: false, reason: "مفيش جلسة سابقة", currentBest: currentBest };
  }
  const sameKey = function (set) {
    return (set.machineId || null) === (currentBest.machineId || null) &&
      (set.weightUnit || "unknown") === (currentBest.weightUnit || "unknown") &&
      (set.weightBasis || "unspecified") === (currentBest.weightBasis || "unspecified");
  };
  const comparableSets = earlier.filter(sameKey);
  if (comparableSets.length === 0) {
    // السبب من أحدث مجموعة سابقة للتمرين
    const sorted = earlier.slice().sort(function (a, b) {
      const da = sessionsById[a.sessionId].date, db2 = sessionsById[b.sessionId].date;
      return da < db2 ? -1 : (da > db2 ? 1 : (a.id || 0) - (b.id || 0));
    });
    const latest = sorted[sorted.length - 1];
    let reason = "الأساس مختلف";
    if ((latest.machineId || null) !== (currentBest.machineId || null)) reason = "الجهاز مختلف";
    else if ((latest.weightUnit || "unknown") !== (currentBest.weightUnit || "unknown")) reason = "الوحدة مختلفة";
    return { comparable: false, reason: reason, currentBest: currentBest };
  }
  // أحدث جلسة سابقة قابلة للمقارنة، وأفضل مجموعة فيها
  let latestDate = "";
  comparableSets.forEach(function (set) {
    const date = sessionsById[set.sessionId].date;
    if (date > latestDate) latestDate = date;
  });
  const previousBest = reportBestSet(comparableSets.filter(function (set) {
    return sessionsById[set.sessionId].date === latestDate;
  }));
  if (!previousBest) {
    return { comparable: false, reason: "الوزن مش مسجل في الجلسة السابقة", currentBest: currentBest };
  }
  const weightChange = Number(currentBest.weight) - Number(previousBest.weight);
  const currentReps = reportRepsTotal(currentBest);
  const previousReps = reportRepsTotal(previousBest);
  return {
    comparable: true,
    currentBest: currentBest,
    previousBest: previousBest,
    previousDate: latestDate,
    weightChange: weightChange,
    repsChange: (currentReps !== null && previousReps !== null)
      ? currentReps - previousReps : null,
    word: reportDirectionWord(weightChange, 0)
  };
}

async function renderReportVerdictSection(container, model) {
  container.innerHTML = "";
  const verdict = await getFoodVerdict();
  const readiness = reportReadiness(verdict.daysLogged);
  if (!readiness.ready) {
    container.appendChild(reportEl("p", "report-line",
      "لسه بدري — متسجل " + readiness.daysLogged + " من " + readiness.needed + " يوم"));
    const bar = reportEl("div", "report-progress");
    const fill = reportEl("div", "report-progress-fill");
    fill.style.width = readiness.percent + "%";
    bar.appendChild(fill);
    container.appendChild(bar);
    return;
  }

  const end = model.range.friday;
  const lastStart = reportAddDays(end, -(REPORT_VERDICT_PERIOD_DAYS - 1));
  const prevEnd = reportAddDays(lastStart, -1);
  const prevStart = reportAddDays(prevEnd, -(REPORT_VERDICT_PERIOD_DAYS - 1));
  const lastFood = reportFoodStats(await reportLoadFoodDays(lastStart, end));
  const prevFood = reportFoodStats(await reportLoadFoodDays(prevStart, prevEnd));

  const weightVerdict = reportWeightVerdict(model.allWeights, model.range.endStr);
  if (weightVerdict.ok) {
    container.appendChild(reportEl("p", "report-line",
      "الوزن: " + weightVerdict.word + " " + reportFormatNumber(Math.abs(weightVerdict.change)) +
      " كجم في آخر أسبوعين (" + reportSignedNumber(weightVerdict.perWeek) + " كجم في الأسبوع)"));
  } else {
    container.appendChild(reportEl("p", "report-line", "الوزن: " + weightVerdict.reason));
  }

  if (lastFood.loggedDays > 0) {
    let foodLine = "الأكل في آخر أسبوعين: متوسط السعرات ≈ " + lastFood.avgCalories +
      " سعر / يوم، ومتوسط البروتين ≈ " + lastFood.avgProtein + " جم / يوم";
    if (lastFood.missingCaloriesCount > 0) {
      foodLine += " | " + formatMissingCountText(lastFood.missingCaloriesCount);
    }
    if (lastFood.missingMacrosCount > 0) {
      foodLine += " | " + formatMissingMacrosText(lastFood.missingMacrosCount);
    }
    container.appendChild(reportEl("p", "report-line", foodLine));
    if (prevFood.loggedDays > 0) {
      const calChange = lastFood.avgCalories - prevFood.avgCalories;
      const proteinChange = lastFood.avgProtein - prevFood.avgProtein;
      container.appendChild(reportEl("p", "report-line",
        "مقارنة بالأسبوعين اللي قبلهم: السعرات " + reportDirectionWord(calChange, 0) +
        " " + reportSignedNumber(calChange) + " سعر / يوم، والبروتين " +
        reportDirectionWord(proteinChange, 0) + " " + reportSignedNumber(proteinChange) + " جم / يوم"));
    } else {
      container.appendChild(reportEl("p", "report-line",
        "مفيش أيام أكل مسجلة في الأسبوعين اللي قبلهم للمقارنة"));
    }
  } else {
    container.appendChild(reportEl("p", "report-line",
      "الأكل: مفيش أيام مسجلة في آخر أسبوعين — المتوسطات: —"));
  }

  const lastWorkouts = reportWorkoutStats(model.allSessions, model.allSets,
    model.allExercises, model.allGyms, reportDateText(lastStart), model.range.endStr);
  container.appendChild(reportEl("p", "report-line",
    "التمارين في آخر أسبوعين: " + lastWorkouts.sessionCount + " جلسة (" +
    reportFormatNumber(lastWorkouts.sessionCount / 2) + " جلسة في الأسبوع)"));
}

async function renderReportProgressSection(container, model) {
  container.innerHTML = "";
  const wo = model.workouts;
  if (wo.exerciseIds.length === 0) {
    container.appendChild(reportEl("p", "report-empty", "مفيش تمارين مؤرخة الأسبوع ده للمقارنة"));
    return;
  }
  const sessionsById = {};
  (model.progressSessions || model.allSessions).forEach(function (s) { sessionsById[s.id] = s; });
  const exercisesById = {};
  model.allExercises.forEach(function (e) { exercisesById[e.id] = e; });
  const conversionRows = await db.plateConversion.toArray();
  const conversionsByKey = {};
  conversionRows.forEach(function (row) {
    conversionsByKey[row.machineId + "|" + row.plateNumber] = row.kg;
  });

  const list = reportEl("ul", "report-list");
  wo.exerciseIds.forEach(function (exerciseId) {
    const exercise = exercisesById[exerciseId];
    const name = exercise ? exerciseDisplayName(exercise) : "تمرين";
    const progress = reportExerciseProgress(exerciseId, wo.sets,
      model.progressSets || model.allSets,
      sessionsById, model.range.startStr);
    let text;
    if (!progress.comparable) {
      text = name + ": غير قابل للمقارنة (" + progress.reason + ")";
    } else {
      const unit = workoutUnitLabel(progress.currentBest.weightUnit);
      text = name + ": أفضل مجموعة الأسبوع ده " + formatSetLine(progress.currentBest) +
        "، وفي " + progress.previousDate + " كانت " + formatSetLine(progress.previousBest) +
        " | الوزن " + progress.word + " " + reportSignedNumber(progress.weightChange) + " " + unit;
      if (progress.repsChange !== null) {
        text += " | العدّات " + reportSignedNumber(progress.repsChange);
      }
      const currentKg = reportSetKgDisplay(progress.currentBest, conversionsByKey);
      const previousKg = reportSetKgDisplay(progress.previousBest, conversionsByKey);
      if (currentKg !== null && previousKg !== null) {
        text += " | بالكجم للعرض: " + previousKg + " ← " + currentKg + " كجم";
      }
    }
    list.appendChild(reportEl("li", "", text));
  });
  container.appendChild(list);
}

// ==========================================
// 3. حدود شخصية اختيارية ونسخ الملخص (المرحلة C)
// ==========================================

const REPORT_LIMITS_STORAGE_KEY = "reportPersonalLimitsV1";

function reportParseLimit(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return (Number.isNaN(number) || number <= 0) ? null : number;
}

function reportNormalizeLimits(raw) {
  const obj = (raw && typeof raw === "object") ? raw : {};
  return {
    calorieLimit: reportParseLimit(obj.calorieLimit),
    proteinGoal: reportParseLimit(obj.proteinGoal)
  };
}

function loadReportLimits() {
  try {
    const raw = localStorage.getItem(REPORT_LIMITS_STORAGE_KEY);
    if (raw) return reportNormalizeLimits(JSON.parse(raw));
  } catch (e) {}
  return { calorieLimit: null, proteinGoal: null };
}

function saveReportLimits(limits) {
  const normalized = reportNormalizeLimits(limits);
  try {
    localStorage.setItem(REPORT_LIMITS_STORAGE_KEY, JSON.stringify(normalized));
  } catch (e) {}
  return normalized;
}

// أيام فوق/تحت حد السعرات من الأيام المسجلة بس.
function reportLimitDays(foodDays, calorieLimit) {
  const limit = reportParseLimit(calorieLimit);
  if (limit === null) return null;
  const rows = (foodDays || [])
    .filter(function (day) {
      return day.summary.occasionCount >= REPORT_MIN_MEALS_PER_LOGGED_DAY;
    })
    .map(function (day) {
      return {
        dateStr: day.dateStr,
        calories: day.summary.roundedCal,
        over: day.summary.roundedCal > limit
      };
    });
  return {
    limit: limit,
    rows: rows,
    overCount: rows.filter(function (row) { return row.over; }).length
  };
}

// الخانات مخفية لحد 14 يوم تسجيل، وفاضية افتراضيًا من غير أي رقم مقترح.
async function refreshReportLimitsVisibility() {
  const section = document.getElementById("report-limits-section");
  if (!section) return;
  const verdict = await getFoodVerdict();
  const ready = reportReadiness(verdict.daysLogged).ready;
  section.style.display = ready ? "" : "none";
  if (ready) {
    const limits = loadReportLimits();
    const calInput = document.getElementById("report-calorie-limit");
    const proteinInput = document.getElementById("report-protein-goal");
    if (calInput) calInput.value = limits.calorieLimit === null ? "" : limits.calorieLimit;
    if (proteinInput) proteinInput.value = limits.proteinGoal === null ? "" : limits.proteinGoal;
  }
}

function initReportLimits() {
  const saveBtn = document.getElementById("report-limits-save-btn");
  if (saveBtn) {
    saveBtn.addEventListener("click", function () {
      saveReportLimits({
        calorieLimit: document.getElementById("report-calorie-limit").value,
        proteinGoal: document.getElementById("report-protein-goal").value
      });
      if (typeof showFastToast === "function") showFastToast("تم حفظ الحدود", false, null);
      renderReport();
    });
  }
  refreshReportLimitsVisibility();
}

// ملخص الأسبوع كنص عربي بسيط، بنفس أرقام الشاشة.
function buildReportSummaryText(model, limits) {
  const lines = [];
  lines.push("ملخص الأسبوع: السبت " + model.range.startStr + " إلى الجمعة " + model.range.endStr);
  const w = model.weight;
  if (w.inWeek.length === 0) {
    lines.push("الوزن: مفيش وزن الأسبوع ده");
  } else {
    lines.push("الوزن: " + w.inWeek.map(function (entry) {
      return entry.date + " = " + reportFormatNumber(entry.value) + " كجم";
    }).join("، "));
  }
  if (w.latest) {
    let line = "آخر وزن: " + reportFormatNumber(w.latest.value) + " كجم (" + w.latest.date + ")";
    if (w.diffFromPrevious !== null) {
      line += " | الفرق عن اللي قبله: " + reportSignedNumber(w.diffFromPrevious) + " كجم";
    }
    line += " | الفرق عن هدف " + REPORT_GOAL_WEIGHT_KG + " كجم: " +
      reportSignedNumber(w.diffFromGoal) + " كجم";
    lines.push(line);
  }
  const f = model.food;
  lines.push("الأكل: أيام مسجلة " + f.loggedDays + " من 7");
  if (f.loggedDays > 0) {
    let calLine = "متوسط السعرات: ≈ " + f.avgCalories + " سعر / يوم";
    if (f.missingCaloriesCount > 0) calLine += " | " + formatMissingCountText(f.missingCaloriesCount);
    calLine += " | موثوقية " + reliabilityText(f.weakestRel);
    lines.push(calLine);
    let macroLine = "متوسط البروتين: ≈ " + f.avgProtein + " جم | الكارب: ≈ " +
      f.avgCarbs + " جم | الدهون: ≈ " + f.avgFat + " جم في اليوم";
    if (f.missingMacrosCount > 0) macroLine += " | " + formatMissingMacrosText(f.missingMacrosCount);
    lines.push(macroLine);
    const limitDays = reportLimitDays(model.foodDays, limits && limits.calorieLimit);
    if (limitDays) {
      lines.push("حد السعرات " + limitDays.limit + ": أيام فوق الحد " +
        limitDays.overCount + " من " + limitDays.rows.length + " يوم مسجل");
    }
    if (limits && limits.proteinGoal) {
      lines.push("هدف البروتين: " + limits.proteinGoal + " جم / يوم");
    }
  }
  if (model.fasting && model.fasting.scheduled > 0) {
    lines.push("الصيام: صمت " + model.fasting.fasted + " من " +
      model.fasting.scheduled + " يوم مقرر" +
      (model.fasting.unknown > 0
        ? " (" + model.fasting.unknown + " مش معروف)" : ""));
  }
  const wo = model.workouts;
  if (model.trainingDays) {
    lines.push("أيام تدريب: " + model.trainingDays.trainingDays +
      " | أيام راحة: " + model.trainingDays.restDays +
      (model.trainingDays.daysSinceLast === null ? " | آخر تمرين: —"
        : " | آخر تمرين من " + model.trainingDays.daysSinceLast + " أيام"));
  }
  if (model.muscleVolume && model.muscleVolume.length) {
    lines.push("مجموعات أساسية لكل عضلة: " + model.muscleVolume.map(function (row) {
      return row.muscleGroup + " " + row.count;
    }).join("، "));
  }
  if (wo.sessionCount === 0) {
    lines.push("التمارين: مفيش جلسات مؤرخة الأسبوع ده");
  } else {
    lines.push("التمارين: " + wo.sessionCount + " جلسة، " + wo.setCount + " مجموعة");
    if (wo.muscleGroups.length) lines.push("العضلات: " + wo.muscleGroups.join("، "));
    wo.perSession.forEach(function (row) {
      lines.push("- " + row.date + " — " + row.gymName + " — " +
        row.exerciseCount + " تمرين، " + row.setCount + " مجموعة");
    });
  }
  return lines.join("\n");
}

function initReportCopySummary() {
  const btn = document.getElementById("report-copy-summary-btn");
  if (!btn) return;
  btn.addEventListener("click", async function () {
    if (!reportLastModel) await renderReport();
    const text = buildReportSummaryText(reportLastModel, loadReportLimits());
    const fallback = document.getElementById("report-summary-fallback");
    try {
      await navigator.clipboard.writeText(text);
      if (fallback) fallback.style.display = "none";
      if (typeof showFastToast === "function") showFastToast("اتنسخ", false, null);
    } catch (e) {
      if (fallback) {
        fallback.value = text;
        fallback.style.display = "block";
        fallback.focus();
        fallback.select();
      }
      if (typeof showFastToast === "function") {
        showFastToast("انسخ الملخص من الخانة اللي ظهرت", false, null);
      }
    }
  });
}

// ملحوظة مستقبلية (غير مفعلة): تنبيهات و"treadmill compensation" placeholders بس،
// ما يشتغلوش إلا بقرار صريح من المستخدم بعد أسبوعين تسجيل.

if (typeof document !== "undefined") {
  initReportLimits();
  initReportCopySummary();
}
