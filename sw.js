// sw.js — بيخلي التطبيق يشتغل من غير نت

const CACHE_NAME = "fit-app-v40";

const FILES = [
  "./",
  "./index.html",
  "./style.css",
  "./dexie.min.js",
  "./db.js",
  "./seed.js",
  "./backup.js",
  "./app.js",
    "./food.js",
  "./workouts.js",
  "./report.js",
  "./nav.js",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png"
];

// أول مرة: احفظ كل الملفات
self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(FILES);
    })
  );
  self.skipWaiting();
});

// امسح النسخ القديمة
self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (names) {
      return Promise.all(
        names
          .filter(function (n) { return n !== CACHE_NAME; })
          .map(function (n) { return caches.delete(n); })
      );
    })
  );
  self.clients.claim();
});

// لما التطبيق يطلب ملف: هات من الفون، ولو مش موجود هاته من النت
self.addEventListener("fetch", function (event) {
  event.respondWith(
    caches.match(event.request).then(function (cached) {
      return cached || fetch(event.request);
    })
  );
});