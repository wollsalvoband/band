// Wollongong Salvo Band app: keeps the app shell available offline and shows band alerts.
// Roster data always comes live from the API. The app keeps members' saved music in its own band-music-* cache (v8.0),
// which this worker never deletes. Pages are fetched fresh (no-cache) so app updates arrive straight away.
const C = "band-shell-v6";
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon-180.png", "./icon-192.png",
  "./font-atkinson-next-latin.woff2", "./font-atkinson-next-latin-ext.woff2", "./font-atkinson-latin-400.woff2", "./font-atkinson-latin-700.woff2"];
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" }))))); });
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C && !/^band-music-/.test(k)).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (/version\.json$/.test(u.pathname)) return;   // always straight from the network
  // the lettering never changes under the same name, so it comes from the phone straight away (no flash of other letters)
  if (/\.woff2$/.test(u.pathname)) {
    e.respondWith(caches.match(e.request).then(m => m || fetch(e.request).then(r => { if (r.ok) { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); } return r; })));
    return;
  }
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then(r => { if (r.ok) { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); } return r; })
    .catch(() => caches.match(e.request).then(m => m || caches.match("./index.html"))));
});
// Alerts sent by the band server: {title, body, tag, data?: {url}}.
// Bandmaster alerts carry a link in data.url: the band server's Noted page or the Hub. No other link is opened.
const BM_LINKS = ["https://band-api.band-api.workers.dev/v1/bm/",
  "https://claude.ai/artifact/DQs4JtkGwzenWsQPPEypD2#",
  "https://band-hub.band-api.workers.dev/#"];   // v10.8: the new Hub, once the Hub links switch (HUB_BASE) is flipped
const bmLink = u => typeof u === "string" && BM_LINKS.some(l => u.indexOf(l) === 0);
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : "" }; }
  const title = d.title || "Wollongong Salvos";
  e.waitUntil(self.registration.showNotification(title, { body: d.body || "", tag: d.tag || undefined, icon: "icon-192.png", badge: "icon-192.png", data: { url: d.data && bmLink(d.data.url) ? d.data.url : "./" } })
    .then(() => self.clients.matchAll({ type: "window" })).then(cs => cs.forEach(c => c.postMessage("refresh"))));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const u = e.notification.data && e.notification.data.url;
  if (bmLink(u)) { e.waitUntil(self.clients.openWindow(u)); return; }
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(cs => {
    for (const c of cs) { if ("focus" in c) { c.postMessage("refresh"); return c.focus(); } }
    return self.clients.openWindow("./");
  }));
});
