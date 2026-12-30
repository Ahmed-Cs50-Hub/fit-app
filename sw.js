// sw.js — بيخلي التطبيق يشتغل من غير نت، وبيجيب أحدث نسخة لما النت موجود

const CACHE_NAME = "fit-app-v71";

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
  "./fasting.js",
  "./nav.js",
  "./theme.js",
  "./sync.js",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png"
];

// أول مرة: احفظ كل الملفات من الشبكة مباشرة، من غير كاش المتصفح القديم
self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) {
        return cache.addAll(FILES.map(function (file) {
          return new Request(file, { cache: "reload" });
        }));
      })
      .then(function () { return self.skipWaiting(); })
  );
});

// امسح النسخ القديمة وخلي النسخة الجديدة تتحكم في الصفحات المفتوحة
self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (names) {
        return Promise.all(
          names
            .filter(function (n) { return n !== CACHE_NAME; })
            .map(function (n) { return caches.delete(n); })
        );
      })
      .then(function () { return self.clients.claim(); })
  );
});

// لما النت موجود هات أحدث ملف وحدّث النسخة المحفوظة.
// لو النت قطع، استخدم آخر نسخة محفوظة عشان التطبيق يفضل شغال.
self.addEventListener("fetch", function (event) {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);
  // مكتبة Firebase المثبتة الإصدار تتخزن بعد أول تحميل أونلاين عشان
  // المزامنة ترجع بسرعة، لكن فشلها ما يوقفش التطبيق المحلي.
  var isFirebaseSdk = url.origin === "https://www.gstatic.com" &&
    url.pathname.indexOf("/firebasejs/10.14.1/") === 0;
  if (url.origin !== self.location.origin && !isFirebaseSdk) return;

  event.respondWith(
    fetch(event.request)
      .then(function (response) {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            return cache.put(event.request, copy);
          });
        }
        return response;
      })
      .catch(function () {
        return caches.match(event.request).then(function (cached) {
          if (cached) return cached;
          if (event.request.mode === "navigate") {
            return caches.match("./index.html");
          }
          return Response.error();
        });
      })
  );
});
