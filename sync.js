// sync.js — مزامنة Firebase الاختيارية (موافقة المالك 2026-12-19)
// البيانات المحلية في IndexedDB هي نسخة الشغل السريعة وتشتغل من غير نت.
// Firestore نسخة مزامنة على حساب Google بتاع المالك بس، بقواعد owner-only.
// لو مكتبة Firebase ما اتحملتش، التطبيق المحلي يكمل عادي من غير مزامنة.

(function () {
  "use strict";

  var FIREBASE_CONFIG = {
    apiKey: "AIzaSyC1P9FoQjuiqrPy_EnBGlC0RRpyEKhf7Oo",
    authDomain: "fit-app-ahmed.firebaseapp.com",
    projectId: "fit-app-ahmed",
    storageBucket: "fit-app-ahmed.firebasestorage.app",
    messagingSenderId: "788668327723",
    appId: "1:788668327723:web:b9202eaeed4cc5c31f076e"
  };
  var SDK_BASE = "https://www.gstatic.com/firebasejs/10.14.1/";
  var SDK_FILES = ["firebase-app-compat.js", "firebase-auth-compat.js",
    "firebase-firestore-compat.js"];

  var TABLES = ["weights", "categories", "dishes", "eatingOccasions",
    "occasionItems", "savedMeals", "gyms", "machines", "plateConversion",
    "exercises", "sessions", "sets", "painLogs", "splits", "workoutDays",
    "fastingDays"];
  // ترتيب التطبيق عند التنزيل: الأب قبل الابن عشان العلاقات تترجم لأرقام محلية.
  var APPLY_ORDER = ["categories", "gyms", "exercises", "splits", "dishes",
    "machines", "workoutDays", "eatingOccasions", "savedMeals", "sessions",
    "plateConversion", "occasionItems", "sets", "painLogs", "weights",
    "fastingDays"];

  // علاقات كل جدول: حقل محلي برقم -> جدول الهدف. في السحابة القيمة syncId نص.
  var RELATIONS = {
    dishes: { categoryId: "categories" },
    occasionItems: { occasionId: "eatingOccasions", dishId: "dishes" },
    machines: { gymId: "gyms" },
    plateConversion: { machineId: "machines" },
    sessions: { gymId: "gyms", dayId: "workoutDays" },
    sets: { sessionId: "sessions", exerciseId: "exercises", machineId: "machines" },
    painLogs: { sessionId: "sessions" },
    workoutDays: { splitId: "splits" }
  };
  var ARRAY_RELATIONS = {
    gyms: { unavailableExerciseIds: "exercises" },
    sessions: {
      plannedExerciseIds: "exercises",
      skippedExerciseIds: "exercises",
      extraExerciseIds: "exercises"
    }
  };
  // علاقات جوه مصفوفة items: savedMeals.items[].dishId و workoutDays.items[].exerciseId
  var ITEM_RELATIONS = {
    savedMeals: { field: "dishId", syncField: "dishSyncId", table: "dishes" },
    workoutDays: { field: "exerciseId", syncField: "exerciseSyncId", table: "exercises" }
  };

  // إعدادات بتتزامن. المستبعد عمدًا (حالة جهاز/تنبيهات يومية):
  // lastTab, lastBackup, seed flags, repeatedMealDismissed, weighOnceDismissed,
  // gymDayDismissedDate, وحالة ربط المزامنة نفسها.
  var SETTING_KEYS = ["foodReminderTimes", "reportPersonalLimitsV1",
    "restSettingsV1", "workoutMessageSettingsV1", "gymDaysV1",
    "setSheetReturnToListV1", "goalWeightKgV1", "fastingLunarShiftV1"];
  var LINKED_UID_KEY = "fitSyncLinkedUidV1";
  var LAST_SYNC_KEY = "fitSyncLastSyncAtV1";
  var SETTINGS_META_KEY = "fitSyncSettingsMetaV1";

  var suppressHooks = 0;
  var syncing = false;
  var syncQueued = false;
  var debounceTimer = null;
  var currentUser = null;
  var unsubscribeRecords = null;
  var unsubscribeSettings = null;
  var lastCloudSignature = "";
  var lastSettingsSignature = "";
  var lastRawSettingsHash = "";
  var pendingFirstSync = null; // {cloudDocs, cloudSettings} لما نحتاج اختيار المالك
  var sdkPromise = null;
  var firestoreReady = false;

  function nowMs() { return Date.now(); }
  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }

  // JSON بترتيب مفاتيح ثابت، عشان اختلاف ترتيب Firestore ما يبانش تغييرًا.
  function stableStringify(value) {
    if (Array.isArray(value)) {
      return "[" + value.map(stableStringify).join(",") + "]";
    }
    if (isObj(value)) {
      return "{" + Object.keys(value).sort().map(function (key) {
        return JSON.stringify(key) + ":" + stableStringify(value[key]);
      }).join(",") + "}";
    }
    return JSON.stringify(value === undefined ? null : value);
  }
  function hashText(text) {
    var h = 0x811c9dc5;
    var s = String(text || "");
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(36);
  }
  function normalizeName(name) {
    if (typeof normalizeArabic === "function") return normalizeArabic(name || "");
    return String(name || "").trim().toLowerCase();
  }
  function randomSyncId(table) {
    var rand = "";
    try {
      var bytes = new Uint8Array(12);
      crypto.getRandomValues(bytes);
      bytes.forEach(function (b) { rand += b.toString(36); });
    } catch (e) {
      rand = Math.random().toString(36).slice(2) + nowMs().toString(36);
    }
    return table + "-" + rand;
  }

  // syncId ثابت للبذور والسجلات ذات الاسم الفريد أصلًا في التطبيق،
  // عشان نفس البذرة على جهازين ما تتكررش. الأسماء دي ممنوع تكرارها في الواجهة
  // (أطباق/أقسام/جيمات/وجبات محفوظة/أنظمة)، فدمجها آمن.
  function deterministicSyncId(table, record, context) {
    if (!record) return null;
    context = context || {};
    if (table === "exercises" && record.legacyKey) {
      return "seed-exercise-" + record.legacyKey;
    }
    if (table === "fastingDays" && record.date) {
      // سجل واحد لكل يوم: نفس اليوم على جهازين يندمج والأحدث يكسب.
      return "fasting-" + record.date;
    }
    if (table === "sessions" && record.legacyKey === "legacy-log") {
      return "seed-session-legacy-log";
    }
    if (table === "sets" && context.legacySessionId &&
        record.sessionId === context.legacySessionId &&
        context.exerciseLegacyById && context.exerciseLegacyById[record.exerciseId]) {
      return "seed-set-" + context.exerciseLegacyById[record.exerciseId] +
        "-" + record.setNumber;
    }
    if (table === "splits" && record.name) {
      return "seed-split-" + hashText(normalizeName(record.name));
    }
    if (table === "workoutDays" && record.name &&
        ["Anterior", "Posterior", "Push", "Pull", "Legs"].indexOf(record.name) !== -1) {
      return "seed-day-" + hashText(normalizeName(record.name));
    }
    if ((table === "categories" || table === "dishes" || table === "gyms" ||
         table === "savedMeals") && record.name) {
      return "seed-" + table + "-" + hashText(normalizeName(record.name));
    }
    if (table === "machines" && record.name && context.gymSyncById &&
        context.gymSyncById[record.gymId]) {
      return "seed-machines-" + hashText(context.gymSyncById[record.gymId] +
        "|" + normalizeName(record.name));
    }
    if (table === "plateConversion" && context.machineSyncById &&
        context.machineSyncById[record.machineId]) {
      return "seed-plate-" + hashText(context.machineSyncById[record.machineId] +
        "|" + record.plateNumber);
    }
    return null;
  }
  function isSeedSyncId(syncId) {
    return typeof syncId === "string" && syncId.indexOf("seed-") === 0;
  }

  function sanitizeForFirestore(value) {
    if (value === undefined) return null;
    if (Array.isArray(value)) return value.map(sanitizeForFirestore);
    if (isObj(value)) {
      var out = {};
      Object.keys(value).forEach(function (key) {
        out[key] = sanitizeForFirestore(value[key]);
      });
      return out;
    }
    return value;
  }

  // ---- ترجمة العلاقات ----
  // maps: {table: {localId: syncId}} للرفع، أو {table: {syncId: localId}} للتنزيل.
  function recordToCloudData(table, record, idToSync) {
    var data = {};
    var relations = RELATIONS[table] || {};
    var arrays = ARRAY_RELATIONS[table] || {};
    var itemRel = ITEM_RELATIONS[table];
    Object.keys(record).forEach(function (key) {
      if (key === "id" || key === "syncId" || key === "updatedAt" ||
          key === "deletedAt") return;
      if (relations[key]) {
        var localId = record[key];
        data[key] = (localId === null || localId === undefined)
          ? null
          : ((idToSync[relations[key]] || {})[localId] || null);
        return;
      }
      if (arrays[key]) {
        var map = idToSync[arrays[key]] || {};
        data[key] = (Array.isArray(record[key]) ? record[key] : [])
          .map(function (id) { return map[id] || null; })
          .filter(Boolean);
        return;
      }
      if (key === "items" && itemRel && Array.isArray(record.items)) {
        var itemMap = idToSync[itemRel.table] || {};
        data.items = record.items.map(function (item) {
          var copy = {};
          Object.keys(item || {}).forEach(function (k) {
            if (k === itemRel.field) return;
            copy[k] = clone(item[k]);
          });
          var refId = item ? item[itemRel.field] : null;
          copy[itemRel.syncField] = (refId === null || refId === undefined)
            ? null : (itemMap[refId] || null);
          return copy;
        });
        return;
      }
      data[key] = clone(record[key]);
    });
    return sanitizeForFirestore(data);
  }

  function cloudDataToRecord(table, data, syncToId) {
    var record = {};
    var relations = RELATIONS[table] || {};
    var arrays = ARRAY_RELATIONS[table] || {};
    var itemRel = ITEM_RELATIONS[table];
    Object.keys(data || {}).forEach(function (key) {
      if (relations[key]) {
        var syncId = data[key];
        record[key] = syncId
          ? ((syncToId[relations[key]] || {})[syncId] || null) : null;
        return;
      }
      if (arrays[key]) {
        var map = syncToId[arrays[key]] || {};
        record[key] = (Array.isArray(data[key]) ? data[key] : [])
          .map(function (sid) { return map[sid] || null; })
          .filter(function (id) { return id !== null; });
        return;
      }
      if (key === "items" && itemRel && Array.isArray(data.items)) {
        var itemMap = syncToId[itemRel.table] || {};
        record.items = data.items.map(function (item) {
          var copy = {};
          Object.keys(item || {}).forEach(function (k) {
            if (k === itemRel.syncField) return;
            copy[k] = clone(item[k]);
          });
          var refSync = item ? item[itemRel.syncField] : null;
          copy[itemRel.field] = refSync ? (itemMap[refSync] || null) : null;
          return copy;
        });
        return;
      }
      record[key] = clone(data[key]);
    });
    return record;
  }

  function recordKey(table, syncId) { return table + "_" + syncId; }
  function effectiveTime(entry) {
    if (!entry) return 0;
    return Math.max(Number(entry.updatedAt) || 0, Number(entry.deletedAt) || 0);
  }
  // مين يكسب؟ الأحدث. التعادل: الحذف يكسب السجل، والسحابة تكسب المحلي.
  function pickWinner(local, cloud) {
    if (!local) return "cloud";
    if (!cloud) return "local";
    var lt = effectiveTime(local), ct = effectiveTime(cloud);
    if (ct > lt) return "cloud";
    if (lt > ct) return "local";
    var localDeleted = !!local.deletedAt, cloudDeleted = !!cloud.deletedAt;
    if (cloudDeleted && !localDeleted) return "cloud";
    if (localDeleted && !cloudDeleted) return "local";
    return "cloud";
  }
  function isMeaningfulEntry(entry) {
    if (!entry) return false;
    if (!isSeedSyncId(entry.syncId)) return true;
    return effectiveTime(entry) > 1;
  }

  // ---- حالة محلية ----
  function storageGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function storageSet(key, value) {
    try {
      if (value === null || value === undefined) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch (e) {}
  }

  async function buildContext(all) {
    var context = { exerciseLegacyById: {}, gymSyncById: {}, machineSyncById: {} };
    (all.exercises || []).forEach(function (ex) {
      if (ex.legacyKey) context.exerciseLegacyById[ex.id] = ex.legacyKey;
    });
    (all.sessions || []).forEach(function (s) {
      if (s.legacyKey === "legacy-log") context.legacySessionId = s.id;
    });
    (all.gyms || []).forEach(function (g) {
      if (g.syncId) context.gymSyncById[g.id] = g.syncId;
    });
    (all.machines || []).forEach(function (m) {
      if (m.syncId) context.machineSyncById[m.id] = m.syncId;
    });
    return context;
  }

  // يضمن syncId وupdatedAt لكل سجل. السجلات القديمة updatedAt=1
  // عشان ما ندّعيش وقت تعديل ما نعرفوش، والسحابة الأحدث تكسب عند الدمج.
  async function ensureSyncIds() {
    var all = {};
    for (var i = 0; i < TABLES.length; i++) {
      all[TABLES[i]] = db[TABLES[i]] ? await db[TABLES[i]].toArray() : [];
    }
    // جيمات وأجهزة الأول عشان syncId بتاعهم يدخل في مفاتيح اللي بعدهم.
    var order = ["gyms", "machines"].concat(TABLES.filter(function (t) {
      return t !== "gyms" && t !== "machines";
    }));
    for (var o = 0; o < order.length; o++) {
      var table = order[o];
      var context = await buildContext(all);
      var seen = {};
      for (var r = 0; r < all[table].length; r++) {
        var record = all[table][r];
        var patch = {};
        if (!record.syncId) {
          patch.syncId = deterministicSyncId(table, record, context) ||
            randomSyncId(table);
        }
        var syncId = patch.syncId || record.syncId;
        if (seen[syncId]) {
          // تصادم داخل نفس الجدول: اللي بعده ياخد هوية جديدة بدل دمج غلط.
          patch.syncId = randomSyncId(table);
          syncId = patch.syncId;
        }
        seen[syncId] = true;
        if (!record.updatedAt) patch.updatedAt = 1;
        if (Object.keys(patch).length) {
          suppressHooks++;
          try { await db[table].update(record.id, patch); }
          finally { suppressHooks--; }
          Object.assign(record, patch);
        }
      }
    }
    return all;
  }

  async function localSnapshot() {
    var all = await ensureSyncIds();
    var tombstones = db.syncTombstones
      ? await db.syncTombstones.toArray() : [];
    var entries = {};   // key -> {table,syncId,updatedAt,deletedAt,record}
    var idToSync = {};  // table -> localId -> syncId
    var syncToId = {};  // table -> syncId -> localId
    TABLES.forEach(function (table) {
      idToSync[table] = {}; syncToId[table] = {};
      (all[table] || []).forEach(function (record) {
        idToSync[table][record.id] = record.syncId;
        syncToId[table][record.syncId] = record.id;
        entries[recordKey(table, record.syncId)] = {
          table: table, syncId: record.syncId,
          updatedAt: Number(record.updatedAt) || 1,
          deletedAt: null, record: record
        };
      });
    });
    tombstones.forEach(function (t) {
      var key = recordKey(t.tableName, t.syncId);
      var existing = entries[key];
      // سجل حي أحدث من علامة الحذف = اترجع بالتراجع، العلامة تتلغي.
      if (existing && existing.updatedAt > (Number(t.deletedAt) || 0)) return;
      entries[key] = {
        table: t.tableName, syncId: t.syncId, updatedAt: 0,
        deletedAt: Number(t.deletedAt) || 1, record: null, localId: t.localId
      };
      if (t.localId !== null && t.localId !== undefined &&
          idToSync[t.tableName] && !idToSync[t.tableName][t.localId]) {
        idToSync[t.tableName][t.localId] = t.syncId;
      }
    });
    return { all: all, entries: entries, idToSync: idToSync,
      syncToId: syncToId, tombstones: tombstones };
  }

  async function upsertTombstone(table, syncId, localId, deletedAt) {
    if (!db.syncTombstones || !syncId) return;
    var existing = await db.syncTombstones
      .where("[tableName+syncId]").equals([table, syncId]).first();
    var row = { tableName: table, syncId: syncId,
      localId: (localId === undefined ? null : localId),
      deletedAt: deletedAt || nowMs() };
    if (existing) {
      if ((Number(existing.deletedAt) || 0) >= row.deletedAt) return;
      await db.syncTombstones.update(existing.id, row);
    } else {
      await db.syncTombstones.add(row);
    }
  }
  async function removeTombstone(table, syncId) {
    if (!db.syncTombstones || !syncId) return;
    await db.syncTombstones.where("[tableName+syncId]")
      .equals([table, syncId]).delete();
  }

  // ---- Hooks: أي كتابة محلية تحدّث updatedAt وتجدول مزامنة ----
  function installHooks() {
    TABLES.forEach(function (table) {
      if (!db[table] || !db[table].hook) return;
      db[table].hook("creating", function (primKey, obj) {
        if (suppressHooks > 0) return;
        if (!obj.syncId) {
          obj.syncId = deterministicSyncId(table, obj, {});
          // sets/machines/plateConversion محتاجة سياق علاقات للهوية الثابتة،
          // فتتأجل لـensureSyncIds بدل هوية عشوائية تمنع دمج البذرة.
          if (!obj.syncId && ["sets", "machines", "plateConversion"]
              .indexOf(table) === -1) {
            obj.syncId = randomSyncId(table);
          }
        }
        if (!obj.updatedAt) {
          // البذرة الجديدة على جهاز جديد ما تكسبش حذفًا أقدم منها في السحابة.
          obj.updatedAt = isSeedSyncId(obj.syncId) ? 1 : nowMs();
        }
        var syncId = obj.syncId;
        this.onsuccess = function () {
          removeTombstone(table, syncId).catch(function () {});
          scheduleSync(1200);
        };
      });
      db[table].hook("updating", function (modifications, primKey, obj) {
        if (suppressHooks > 0) return;
        if (modifications && modifications.updatedAt === undefined &&
            !(modifications && modifications.syncId && !obj.updatedAt)) {
          modifications.updatedAt = nowMs();
        }
        scheduleSync(1200);
      });
      db[table].hook("deleting", function (primKey, obj, trans) {
        if (suppressHooks > 0 || !obj || !obj.syncId) return;
        var syncId = obj.syncId;
        var localId = primKey;
        var deletedAt = nowMs();
        var done = function () {
          upsertTombstone(table, syncId, localId, deletedAt)
            .then(function () { scheduleSync(800); })
            .catch(function () {});
        };
        if (trans && typeof trans.on === "function") trans.on("complete", done);
        else done();
      });
    });
  }

  // ---- إعدادات localStorage ----
  function readSettingsMeta() {
    try { return JSON.parse(storageGet(SETTINGS_META_KEY) || "{}") || {}; }
    catch (e) { return {}; }
  }
  function writeSettingsMeta(meta) {
    storageSet(SETTINGS_META_KEY, JSON.stringify(meta || {}));
  }
  function rawSettingValue(key) {
    var raw = storageGet(key);
    if (raw === null) return null;
    try { return JSON.parse(raw); } catch (e) { return raw; }
  }
  // قيم الإعدادات بصيغة سحابية: العلاقات فيها syncId بدل أرقام محلية.
  function settingsToCloud(snapshot) {
    var values = {};
    SETTING_KEYS.forEach(function (key) { values[key] = rawSettingValue(key); });
    var restTargets = {};
    try {
      var parsed = JSON.parse(storageGet("restTargetsV1") || "{}") || {};
      Object.keys(parsed).forEach(function (exerciseId) {
        var syncId = (snapshot.idToSync.exercises || {})[exerciseId];
        if (syncId) restTargets[syncId] = parsed[exerciseId];
      });
    } catch (e) {}
    values.restTargetsV1 = restTargets;
    var choice = null;
    try { choice = JSON.parse(storageGet("workoutDayLastChoiceV1") || "null"); }
    catch (e) {}
    values.workoutDayLastChoiceV1 = choice ? {
      splitSyncId: choice.splitId
        ? ((snapshot.idToSync.splits || {})[choice.splitId] || null) : null,
      daySyncId: choice.dayId
        ? ((snapshot.idToSync.workoutDays || {})[choice.dayId] || null) : null
    } : null;
    var gymId = storageGet("lastWorkoutGymIdV1");
    values.lastWorkoutGymIdV1 = gymId
      ? ((snapshot.idToSync.gyms || {})[gymId] || null) : null;
    return sanitizeForFirestore(values);
  }
  function applyCloudSettings(values, snapshot) {
    if (!isObj(values)) return;
    SETTING_KEYS.forEach(function (key) {
      if (values[key] === undefined) return;
      if (values[key] === null) storageSet(key, null);
      else if (key === "setSheetReturnToListV1") {
        storageSet(key, values[key] ? "1" : "0");
      } else storageSet(key, JSON.stringify(values[key]));
    });
    if (isObj(values.restTargetsV1)) {
      var targets = {};
      Object.keys(values.restTargetsV1).forEach(function (syncId) {
        var localId = (snapshot.syncToId.exercises || {})[syncId];
        if (localId) targets[localId] = values.restTargetsV1[syncId];
      });
      storageSet("restTargetsV1", JSON.stringify(targets));
    }
    if (values.workoutDayLastChoiceV1 !== undefined) {
      var c = values.workoutDayLastChoiceV1;
      storageSet("workoutDayLastChoiceV1", c ? JSON.stringify({
        splitId: c.splitSyncId
          ? ((snapshot.syncToId.splits || {})[c.splitSyncId] || null) : null,
        dayId: c.daySyncId
          ? ((snapshot.syncToId.workoutDays || {})[c.daySyncId] || null) : null
      }) : null);
    }
    if (values.lastWorkoutGymIdV1 !== undefined) {
      var gymLocal = values.lastWorkoutGymIdV1
        ? (snapshot.syncToId.gyms || {})[values.lastWorkoutGymIdV1] : null;
      storageSet("lastWorkoutGymIdV1", gymLocal ? String(gymLocal) : null);
    }
  }
  // يكتشف تغيير الإعدادات المحلية ويختمها بوقت، عشان الدمج لكل مفتاح لوحده.
  function stampChangedSettings(snapshot) {
    var meta = readSettingsMeta();
    var values = settingsToCloud(snapshot);
    var changed = false;
    Object.keys(values).forEach(function (key) {
      var hash = hashText(stableStringify(values[key]));
      if (!meta[key]) {
        meta[key] = { hash: hash, updatedAt: 1 };
        changed = true;
      } else if (meta[key].hash !== hash) {
        meta[key] = { hash: hash, updatedAt: nowMs() };
        changed = true;
      }
    });
    if (changed) writeSettingsMeta(meta);
    return { values: values, meta: meta };
  }

  // ---- تحميل Firebase SDK (مثبت الإصدار، ولو فشل التطبيق المحلي يكمل) ----
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.onload = resolve;
      script.onerror = function () { reject(new Error("sdk-load-failed")); };
      document.head.appendChild(script);
    });
  }
  function loadFirebase() {
    if (window.firebase && window.firebase.auth && window.firebase.firestore) {
      return Promise.resolve(window.firebase);
    }
    if (sdkPromise) return sdkPromise;
    sdkPromise = SDK_FILES.reduce(function (chain, file) {
      return chain.then(function () { return loadScript(SDK_BASE + file); });
    }, Promise.resolve()).then(function () {
      if (!window.firebase) throw new Error("sdk-missing");
      if (!window.firebase.apps.length) {
        window.firebase.initializeApp(FIREBASE_CONFIG);
      }
      return window.firebase;
    }).catch(function (err) {
      sdkPromise = null;
      throw err;
    });
    return sdkPromise;
  }
  async function firestoreDb() {
    var firebase = await loadFirebase();
    var fs = firebase.firestore();
    if (!firestoreReady) {
      firestoreReady = true;
      try {
        await fs.enablePersistence({ synchronizeTabs: true });
      } catch (e) {
        // تعدد تبويبات/متصفح لا يدعم: المزامنة تكمل من غير كاش Firestore.
      }
    }
    return fs;
  }
  function recordsRef(fs, uid) {
    return fs.collection("users").doc(uid).collection("records");
  }
  function settingsRef(fs, uid) {
    return fs.collection("users").doc(uid).collection("meta").doc("settings");
  }

  // ---- واجهة الإعدادات ----
  function el(id) { return document.getElementById(id); }
  function setStatus(text) {
    var node = el("sync-status");
    if (node) node.textContent = text;
  }
  function formatSyncTime(ms) {
    if (!ms) return "لسه ما حصلتش";
    try {
      return new Date(Number(ms)).toLocaleString("ar-EG-u-nu-latn", { hour12: false });
    } catch (e) { return new Date(Number(ms)).toLocaleString(); }
  }
  function renderSyncUI() {
    var email = el("sync-email");
    var signInBtn = el("sync-signin-btn");
    var signOutBtn = el("sync-signout-btn");
    var syncBtn = el("sync-now-btn");
    var last = el("sync-last");
    if (email) {
      email.textContent = currentUser
        ? ("مسجل دخول: " + (currentUser.email || "حساب Google"))
        : "مش مسجل دخول";
    }
    if (signInBtn) signInBtn.style.display = currentUser ? "none" : "";
    if (signOutBtn) signOutBtn.style.display = currentUser ? "" : "none";
    if (syncBtn) syncBtn.disabled = !currentUser || syncing;
    if (last) last.textContent = "آخر مزامنة: " +
      formatSyncTime(storageGet(LAST_SYNC_KEY));
    var choice = el("sync-first-choice");
    if (choice) choice.style.display = pendingFirstSync ? "" : "none";
  }
  function refreshScreens() {
    var calls = ["showWeights", "showCategories", "refreshAllFoodViews",
      "showWorkoutCounts", "renderExerciseLibrary", "renderGyms",
      "renderMachines", "renderSessions", "renderWorkoutDays",
      "renderGymDayCard", "renderReport", "initRemindersUI",
      "initWorkoutMessageSettings", "initSetSheetReturnSetting",
      "initGymDaySettingsUI", "refreshReportLimitsVisibility",
      "renderFastingHome", "initFastingSettings"];
    calls.forEach(function (name) {
      try {
        if (typeof window[name] === "function") {
          var result = window[name]();
          if (result && result.catch) result.catch(function () {});
        }
      } catch (e) {}
    });
  }

  async function signIn() {
    setStatus("جاري تسجيل الدخول…");
    try {
      var firebase = await loadFirebase();
      var auth = firebase.auth();
      var provider = new firebase.auth.GoogleAuthProvider();
      try {
        await auth.signInWithPopup(provider);
      } catch (err) {
        var code = err && err.code;
        if (code === "auth/popup-blocked" ||
            code === "auth/operation-not-supported-in-this-environment" ||
            code === "auth/cancelled-popup-request") {
          await auth.signInWithRedirect(provider);
          return;
        }
        throw err;
      }
    } catch (err) {
      setStatus("خطأ في تسجيل الدخول، جرّب تاني وانت أونلاين");
      renderSyncUI();
    }
  }
  async function signOut() {
    try {
      var firebase = await loadFirebase();
      await firebase.auth().signOut();
    } catch (e) {}
    currentUser = null;
    pendingFirstSync = null;
    stopListeners();
    setStatus("غير مسجل");
    renderSyncUI();
  }

  function stopListeners() {
    if (unsubscribeRecords) { try { unsubscribeRecords(); } catch (e) {} }
    if (unsubscribeSettings) { try { unsubscribeSettings(); } catch (e) {} }
    unsubscribeRecords = null;
    unsubscribeSettings = null;
    lastCloudSignature = "";
    lastSettingsSignature = "";
  }
  function startListeners() {
    if (!currentUser) return;
    firestoreDb().then(function (fs) {
      if (!currentUser) return;
      stopListeners();
      unsubscribeRecords = recordsRef(fs, currentUser.uid)
        .onSnapshot(function (snap) {
          var parts = [];
          snap.forEach(function (doc) {
            var d = doc.data() || {};
            parts.push(doc.id + ":" + (d.updatedAt || 0) + ":" +
              (d.deletedAt || 0));
          });
          var signature = hashText(parts.sort().join("|"));
          if (signature === lastCloudSignature) return;
          lastCloudSignature = signature;
          scheduleSync(600);
        }, function () {
          setStatus(navigator.onLine ? "خطأ في المزامنة" : "في انتظار النت");
        });
      unsubscribeSettings = settingsRef(fs, currentUser.uid)
        .onSnapshot(function (doc) {
          var signature = hashText(stableStringify(
            doc.exists ? (doc.data() || {}) : null));
          if (signature === lastSettingsSignature) return;
          lastSettingsSignature = signature;
          scheduleSync(600);
        }, function () {});
    }).catch(function () {});
  }

  function scheduleSync(delay) {
    if (!currentUser) return;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(function () {
      debounceTimer = null;
      syncNow(false).catch(function () {});
    }, delay || 1000);
  }

  async function fetchCloud(fs, uid) {
    var snap = await recordsRef(fs, uid).get();
    var entries = {};
    snap.forEach(function (doc) {
      var d = doc.data() || {};
      if (!d.table || !d.syncId || TABLES.indexOf(d.table) === -1) return;
      entries[recordKey(d.table, d.syncId)] = {
        table: d.table, syncId: d.syncId,
        updatedAt: Number(d.updatedAt) || 0,
        deletedAt: d.deletedAt ? Number(d.deletedAt) : null,
        data: d.data || {}
      };
    });
    var settingsDoc = await settingsRef(fs, uid).get();
    var settings = settingsDoc.exists ? (settingsDoc.data() || {}) : null;
    return { entries: entries, settings: settings };
  }

  // يطبق سجلات السحابة الكاسبة على المحلي، بترتيب الأب قبل الابن.
  async function applyCloudWinners(cloudEntries, local, onlyKeys) {
    var snapshot = local;
    for (var o = 0; o < APPLY_ORDER.length; o++) {
      var table = APPLY_ORDER[o];
      var keys = Object.keys(cloudEntries).filter(function (key) {
        return cloudEntries[key].table === table &&
          (!onlyKeys || onlyKeys[key]);
      });
      for (var i = 0; i < keys.length; i++) {
        var cloud = cloudEntries[keys[i]];
        var localEntry = snapshot.entries[keys[i]];
        if (cloud.deletedAt) {
          if (localEntry && localEntry.record) {
            suppressHooks++;
            try { await db[table].delete(localEntry.record.id); }
            finally { suppressHooks--; }
            delete snapshot.syncToId[table][cloud.syncId];
            delete snapshot.idToSync[table][localEntry.record.id];
          }
          await upsertTombstone(table, cloud.syncId,
            localEntry && localEntry.record ? localEntry.record.id
              : (localEntry ? localEntry.localId : null),
            cloud.deletedAt);
          snapshot.entries[keys[i]] = {
            table: table, syncId: cloud.syncId, updatedAt: 0,
            deletedAt: cloud.deletedAt, record: null
          };
          continue;
        }
        var record = cloudDataToRecord(table, cloud.data || {},
          snapshot.syncToId);
        record.syncId = cloud.syncId;
        record.updatedAt = cloud.updatedAt || 1;
        suppressHooks++;
        try {
          if (localEntry && localEntry.record) {
            record.id = localEntry.record.id;
            await db[table].put(record);
          } else {
            record.id = await db[table].add(record);
          }
        } finally { suppressHooks--; }
        await removeTombstone(table, cloud.syncId);
        snapshot.syncToId[table][cloud.syncId] = record.id;
        snapshot.idToSync[table][record.id] = cloud.syncId;
        snapshot.entries[keys[i]] = {
          table: table, syncId: cloud.syncId,
          updatedAt: record.updatedAt, deletedAt: null, record: record
        };
      }
    }
    return snapshot;
  }

  async function uploadEntries(fs, uid, local, keys) {
    var batch = fs.batch();
    var count = 0;
    async function commitIfFull(force) {
      if (count && (force || count >= 400)) {
        await batch.commit();
        batch = fs.batch();
        count = 0;
      }
    }
    for (var i = 0; i < keys.length; i++) {
      var entry = local.entries[keys[i]];
      if (!entry) continue;
      var ref = recordsRef(fs, uid).doc(encodeURIComponent(keys[i]));
      if (entry.deletedAt) {
        batch.set(ref, {
          table: entry.table, syncId: entry.syncId, data: {},
          updatedAt: 0, deletedAt: entry.deletedAt
        });
      } else {
        batch.set(ref, {
          table: entry.table, syncId: entry.syncId,
          data: recordToCloudData(entry.table, entry.record, local.idToSync),
          updatedAt: entry.updatedAt || 1, deletedAt: null
        });
      }
      count++;
      await commitIfFull(false);
    }
    await commitIfFull(true);
  }

  async function syncSettings(fs, uid, local, cloudSettings) {
    var stamped = stampChangedSettings(local);
    var localValues = stamped.values;
    var meta = stamped.meta;
    var cloudValues = cloudSettings && isObj(cloudSettings.values)
      ? cloudSettings.values : {};
    var cloudMeta = cloudSettings && isObj(cloudSettings.meta)
      ? cloudSettings.meta : {};
    var mergedValues = {};
    var mergedMeta = {};
    var keys = {};
    Object.keys(localValues).forEach(function (k) { keys[k] = true; });
    Object.keys(cloudValues).forEach(function (k) { keys[k] = true; });
    var applyLocally = {};
    Object.keys(keys).forEach(function (key) {
      var localTime = meta[key] ? Number(meta[key].updatedAt) || 0 : 0;
      var cloudTime = cloudMeta[key] ? Number(cloudMeta[key].updatedAt) || 0 : 0;
      if (cloudTime > localTime && cloudValues[key] !== undefined) {
        mergedValues[key] = cloudValues[key];
        mergedMeta[key] = cloudMeta[key];
        applyLocally[key] = cloudValues[key];
      } else {
        mergedValues[key] = localValues[key] === undefined
          ? null : localValues[key];
        mergedMeta[key] = meta[key] || { updatedAt: 1 };
      }
    });
    if (Object.keys(applyLocally).length) {
      applyCloudSettings(applyLocally, local);
      // بعد التطبيق، حدّث بصمات المحلي عشان ما تتختمش كتعديل جديد.
      var refreshed = settingsToCloud(local);
      Object.keys(applyLocally).forEach(function (key) {
        mergedMeta[key] = {
          hash: hashText(stableStringify(refreshed[key])),
          updatedAt: mergedMeta[key].updatedAt
        };
      });
    }
    writeSettingsMeta(mergedMeta);
    var cloudSignature = hashText(stableStringify({
      values: cloudValues, meta: cloudMeta
    }));
    var mergedSignature = hashText(stableStringify({
      values: mergedValues, meta: mergedMeta
    }));
    if (cloudSignature !== mergedSignature) {
      await settingsRef(fs, uid).set(sanitizeForFirestore({
        values: mergedValues, meta: mergedMeta, updatedAt: nowMs()
      }));
    }
  }

  function meaningfulCount(entries) {
    return Object.keys(entries).filter(function (key) {
      return isMeaningfulEntry(entries[key]);
    }).length;
  }

  async function performMerge(fs, uid, local, cloud) {
    var cloudWinnerKeys = {};
    var localWinnerKeys = [];
    var keys = {};
    Object.keys(local.entries).forEach(function (k) { keys[k] = true; });
    Object.keys(cloud.entries).forEach(function (k) { keys[k] = true; });
    Object.keys(keys).forEach(function (key) {
      var winner = pickWinner(local.entries[key], cloud.entries[key]);
      if (winner === "cloud") cloudWinnerKeys[key] = true;
      else localWinnerKeys.push(key);
    });
    var updatedLocal = await applyCloudWinners(cloud.entries, local,
      cloudWinnerKeys);
    // بعد تطبيق السحابة، ارفع الكاسب المحلي بخرائط علاقات محدثة.
    var fresh = await localSnapshot();
    var uploadKeys = localWinnerKeys.filter(function (key) {
      return !!fresh.entries[key];
    });
    await uploadEntries(fs, uid, fresh, uploadKeys);
    await syncSettings(fs, uid, fresh, cloud.settings);
    return { snapshot: updatedLocal,
      changed: Object.keys(cloudWinnerKeys).length > 0 };
  }

  async function replaceLocalWithCloud() {
    if (!currentUser || !pendingFirstSync) return;
    // نسخة أمان قبل الاستبدال، زي استرجاع الباك أب بالظبط.
    try {
      if (typeof buildBackupData === "function" &&
          typeof downloadBackupData === "function") {
        var safety = await buildBackupData();
        downloadBackupData(safety,
          "fit-before-cloud-replace-" + backupDateText() + ".json");
      }
    } catch (e) {}
    var fs = await firestoreDb();
    var cloud = pendingFirstSync;
    pendingFirstSync = null;
    suppressHooks++;
    try {
      for (var i = 0; i < TABLES.length; i++) {
        if (db[TABLES[i]]) await db[TABLES[i]].clear();
      }
      if (db.syncTombstones) await db.syncTombstones.clear();
    } finally { suppressHooks--; }
    var empty = await localSnapshot();
    await applyCloudWinners(cloud.entries, empty, null);
    var fresh = await localSnapshot();
    if (cloud.settings && isObj(cloud.settings.values)) {
      applyCloudSettings(cloud.settings.values, fresh);
      var meta = {};
      var values = settingsToCloud(fresh);
      Object.keys(values).forEach(function (key) {
        meta[key] = {
          hash: hashText(stableStringify(values[key])),
          updatedAt: cloud.settings.meta && cloud.settings.meta[key]
            ? Number(cloud.settings.meta[key].updatedAt) || 1 : 1
        };
      });
      writeSettingsMeta(meta);
    }
    storageSet(LINKED_UID_KEY, currentUser.uid);
    storageSet(LAST_SYNC_KEY, String(nowMs()));
    setStatus("متزامن");
    refreshScreens();
    renderSyncUI();
    scheduleSync(500);
  }

  async function syncNow(manual) {
    if (!currentUser) {
      setStatus("غير مسجل");
      renderSyncUI();
      return;
    }
    if (syncing) { syncQueued = true; return; }
    if (!navigator.onLine) {
      setStatus("في انتظار النت");
      renderSyncUI();
      return;
    }
    syncing = true;
    setStatus("جاري المزامنة…");
    renderSyncUI();
    try {
      var fs = await firestoreDb();
      var local = await localSnapshot();
      var cloud = await fetchCloud(fs, currentUser.uid);
      var linked = storageGet(LINKED_UID_KEY) === currentUser.uid;
      var localMeaningful = meaningfulCount(local.entries);
      var cloudMeaningful = meaningfulCount(cloud.entries);
      if (!linked && localMeaningful > 0 && cloudMeaningful > 0 &&
          !pendingFirstSync) {
        // أول ربط وفي بيانات حقيقية على الناحيتين: المالك يختار، مفيش مسح صامت.
        pendingFirstSync = cloud;
        setStatus("اختار: دمج البيانات ولا استبدال المحلي بنسخة السحابة؟");
        renderSyncUI();
        return;
      }
      if (pendingFirstSync && manual !== "merge") {
        setStatus("اختار: دمج البيانات ولا استبدال المحلي بنسخة السحابة؟");
        renderSyncUI();
        return;
      }
      pendingFirstSync = null;
      var mergeResult = await performMerge(fs, currentUser.uid, local, cloud);
      storageSet(LINKED_UID_KEY, currentUser.uid);
      storageSet(LAST_SYNC_KEY, String(nowMs()));
      setStatus("متزامن");
      // تحديث الشاشات بس لو نزل تغيير فعلي، عشان معاينة الأكل ما تتمسحش.
      if (mergeResult && mergeResult.changed) refreshScreens();
    } catch (err) {
      setStatus(navigator.onLine
        ? "خطأ في المزامنة، بياناتك المحلية سليمة وهنحاول تاني"
        : "في انتظار النت");
    } finally {
      syncing = false;
      renderSyncUI();
      if (syncQueued) {
        syncQueued = false;
        scheduleSync(500);
      }
    }
  }

  // ---- تكامل استرجاع الباك أب ----
  var restoreBefore = null;
  async function beforeRestore(data) {
    var local = await localSnapshot();
    restoreBefore = { entries: local.entries };
    suppressHooks++;
    return restoreBefore;
  }
  async function afterRestore(data) {
    try {
      var restoredTables = (typeof backupTablesToRestore === "function")
        ? backupTablesToRestore(data) : TABLES;
      // علامات حذف جاية في الباك أب تندمج بالأحدث.
      if (Array.isArray(data.syncTombstones)) {
        for (var i = 0; i < data.syncTombstones.length; i++) {
          var t = data.syncTombstones[i];
          if (t && TABLES.indexOf(t.tableName) !== -1 && t.syncId) {
            await upsertTombstone(t.tableName, t.syncId, t.localId,
              Number(t.deletedAt) || 1);
          }
        }
      }
      await ensureSyncIds();
      var local = await localSnapshot();
      // سجلات كانت محلية واختفت من الجداول المسترجعة = حذف مقصود بالاسترجاع،
      // يتعملها tombstone دلوقتي عشان ما ترجعش من السحابة.
      if (restoreBefore) {
        var beforeKeys = Object.keys(restoreBefore.entries);
        for (var b = 0; b < beforeKeys.length; b++) {
          var before = restoreBefore.entries[beforeKeys[b]];
          if (restoredTables.indexOf(before.table) === -1) continue;
          if (!local.entries[beforeKeys[b]] && before.record) {
            await upsertTombstone(before.table, before.syncId,
              before.record.id, nowMs());
          }
        }
      }
      // سجل مسترجع أحدث من علامة حذفه يلغيها؛ الأقدم يفضل محذوفًا عند المزامنة.
      var tombstones = db.syncTombstones
        ? await db.syncTombstones.toArray() : [];
      for (var j = 0; j < tombstones.length; j++) {
        var entry = local.entries[recordKey(tombstones[j].tableName,
          tombstones[j].syncId)];
        if (entry && entry.record &&
            entry.updatedAt > (Number(tombstones[j].deletedAt) || 0)) {
          await removeTombstone(tombstones[j].tableName, tombstones[j].syncId);
        }
      }
    } finally {
      suppressHooks = Math.max(0, suppressHooks - 1);
      restoreBefore = null;
    }
    scheduleSync(800);
  }

  function initSync() {
    installHooks();
    ensureSyncIds().catch(function () {});
    var signInBtn = el("sync-signin-btn");
    var signOutBtn = el("sync-signout-btn");
    var syncBtn = el("sync-now-btn");
    var mergeBtn = el("sync-merge-btn");
    var replaceBtn = el("sync-replace-btn");
    if (signInBtn) signInBtn.addEventListener("click", signIn);
    if (signOutBtn) signOutBtn.addEventListener("click", signOut);
    if (syncBtn) syncBtn.addEventListener("click", function () {
      syncNow(true).catch(function () {});
    });
    if (mergeBtn) mergeBtn.addEventListener("click", function () {
      syncNow("merge").catch(function () {});
    });
    if (replaceBtn) replaceBtn.addEventListener("click", function () {
      replaceLocalWithCloud().catch(function () {
        setStatus("خطأ أثناء الاستبدال، بياناتك المحلية لسه موجودة");
        renderSyncUI();
      });
    });
    window.addEventListener("online", function () { scheduleSync(300); });
    window.addEventListener("offline", function () {
      if (currentUser) setStatus("في انتظار النت");
    });
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) scheduleSync(300);
    });
    setInterval(function () {
      // اكتشاف تغيير إعدادات localStorage اللي ملهاش hook، من غير
      // مزامنة دورية تقلب الحالة كل شوية.
      if (!currentUser || !navigator.onLine) return;
      var raw = SETTING_KEYS.concat(["restTargetsV1",
        "workoutDayLastChoiceV1", "lastWorkoutGymIdV1"]).map(function (key) {
        return key + "=" + (storageGet(key) || "");
      }).join("|");
      var hash = hashText(raw);
      if (!lastRawSettingsHash) { lastRawSettingsHash = hash; return; }
      if (hash !== lastRawSettingsHash) {
        lastRawSettingsHash = hash;
        scheduleSync(1500);
      }
    }, 5000);
    renderSyncUI();
    setStatus(navigator.onLine ? "غير مسجل" : "في انتظار النت");
    // تحميل SDK في الخلفية؛ فشله ما يوقفش أي حاجة محلية.
    loadFirebase().then(async function (firebase) {
      try { await firebase.auth().getRedirectResult(); } catch (e) {}
      firebase.auth().onAuthStateChanged(function (user) {
        currentUser = user || null;
        if (currentUser) {
          setStatus(navigator.onLine ? "جاري المزامنة…" : "في انتظار النت");
          startListeners();
          scheduleSync(300);
        } else {
          stopListeners();
          pendingFirstSync = null;
          setStatus("غير مسجل");
        }
        renderSyncUI();
      });
    }).catch(function () {
      setStatus("المزامنة مش متاحة دلوقتي، التطبيق المحلي شغال عادي");
      renderSyncUI();
    });
  }

  window.fitSyncBeforeRestore = beforeRestore;
  window.fitSyncAfterRestore = afterRestore;
  window.fitSyncSchedule = scheduleSync;
  window.FitSyncTest = {
    TABLES: TABLES,
    RELATIONS: RELATIONS,
    ARRAY_RELATIONS: ARRAY_RELATIONS,
    ITEM_RELATIONS: ITEM_RELATIONS,
    deterministicSyncId: deterministicSyncId,
    recordToCloudData: recordToCloudData,
    cloudDataToRecord: cloudDataToRecord,
    pickWinner: pickWinner,
    isMeaningfulEntry: isMeaningfulEntry,
    sanitizeForFirestore: sanitizeForFirestore,
    settingsToCloud: settingsToCloud,
    applyCloudSettings: applyCloudSettings
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initSync);
  } else {
    initSync();
  }
})();
