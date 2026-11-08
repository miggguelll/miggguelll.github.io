const CACHE_NAME = "church-gateway-v16";
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./favicon.png",
  "./apple-touch-icon.png",
  "./pwa-192.png",
  "./pwa-512.png",
  "./logo-emblem.png",
  "./logo-bottom.png",
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {}),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((k) => (k !== CACHE_NAME ? caches.delete(k) : Promise.resolve())),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith("public-url.txt")) {
    event.respondWith(fetch(event.request, { cache: "no-store" }));
    return;
  }
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(event.request)),
  );
});

// 아이폰(iOS 16.4+ PWA) 및 안드로이드(Chrome/WebAPK) 백그라운드 Web Push 수신 핸들러
self.addEventListener("push", (event) => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch {
      try {
        data = { title: "은혜와진리교회 알림", body: event.data.text() };
      } catch {
        data = { title: "은혜와진리교회 알림", body: "새 알림이 도착했습니다." };
      }
    }
  } else {
    data = { title: "은혜와진리교회 알림", body: "새 알림이 도착했습니다." };
  }

  const title = data.title || "📖 오늘 나를 위한 맞춤 말씀";
  const vibratePattern = Array.isArray(data.vibrate) ? data.vibrate : [250, 100, 250, 100, 300];
  const isChatMessage =
    Boolean(data.conversationId) || (typeof data.tag === "string" && data.tag.startsWith("chat-msg-"));
  const targetUrl = data.url || "/prayers";

  const fullOptions = {
    body: data.body || "",
    icon: "./pwa-192.png",
    badge: "./pwa-192.png",
    tag: data.tag || "daily-verse",
    renotify: true,
    requireInteraction: isChatMessage ? true : Boolean(data.requireInteraction),
    silent: false,
    vibrate: vibratePattern,
    data: {
      url: targetUrl,
      conversationId: data.conversationId || null,
    },
  };

  // 아이폰(iOS Safari/WebKit) 호환용 최소 옵션 폴백
  const safeOptions = {
    body: data.body || "",
    icon: "./pwa-192.png",
    tag: data.tag || "daily-verse",
    data: {
      url: targetUrl,
      conversationId: data.conversationId || null,
    },
  };

  event.waitUntil(
    self.registration
      .showNotification(title, fullOptions)
      .catch(() => self.registration.showNotification(title, safeOptions))
      .catch(() => {}),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/prayers";
  const baseScope = (self.registration && self.registration.scope) ? self.registration.scope : "https://gntchurch.github.io/grace/";
  const openUrl = baseScope.replace(/\/+$/, "") + "/?route=" + encodeURIComponent(targetUrl);

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          try {
            client.postMessage({ type: "CC_PUSH_CLICK_NAVIGATE", url: targetUrl });
          } catch {}
          if ("focus" in client) {
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(openUrl);
        }
      })
      .catch(() => {}),
  );
});
