/* Our Little World — service worker.
 * Deliberately does ONE job: show push notifications and open the right page.
 * It has NO fetch handler and NO cache, so nothing private (letters, media,
 * API responses, auth tokens) is ever stored by it. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  // Remove any caches an older version might have created.
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { /* ignore malformed payloads */ }
  const title = typeof data.title === "string" ? data.title : "Our Little World";
  event.waitUntil(self.registration.showNotification(title, {
    body: typeof data.body === "string" ? data.body : "",
    tag: typeof data.tag === "string" ? data.tag : undefined,
    icon: "/icon.svg",
    data: { url: typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) { if ("focus" in c) { c.navigate(url); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});

// Logout asks the worker to wipe anything it might hold.
self.addEventListener("message", (event) => {
  if (event.data === "clear-private-caches") event.waitUntil(caches.keys().then((k) => Promise.all(k.map((x) => caches.delete(x)))));
});
