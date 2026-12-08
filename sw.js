// Service worker: сайт открывается без интернета
const VER = "santa-v2";
const SHELL = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "apple-touch-icon.png",
  "gavhar.jpg", "komila.jpg", "muslim.jpg", "fayz.jpg", "diyora.jpg"];
const HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com", "www.gstatic.com"];

self.addEventListener("install", e => {
  e.waitUntil(
    caches.open(VER)
      .then(c => Promise.allSettled(SHELL.map(u => c.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== VER).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const okToCache = res => res && (res.ok || res.type === "opaque");

// Страница: сначала сеть (чтобы обновления приходили), если сеть тормозит или нет — кэш
async function netFirst(r) {
  const c = await caches.open(VER);
  const cached = (await c.match(r, { ignoreSearch: true })) || (await c.match("index.html"));
  try {
    const net = fetch(r);
    const res = cached
      ? await Promise.race([net, new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), 3500))])
      : await net;
    if (okToCache(res)) c.put(r, res.clone());
    return res;
  } catch (err) {
    return cached || Response.error();
  }
}

// Остальное (шрифты, Firebase-скрипты, фото): отдаём из кэша и обновляем в фоне
async function swr(e) {
  const r = e.request;
  const c = await caches.open(VER);
  const hit = await c.match(r);
  const net = fetch(r)
    .then(res => { if (okToCache(res)) c.put(r, res.clone()); return res; })
    .catch(() => null);
  if (hit) { e.waitUntil(net); return hit; }
  return (await net) || Response.error();
}

self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  if (u.origin !== location.origin && !HOSTS.includes(u.hostname)) return; // Firestore и Auth не трогаем
  e.respondWith(r.mode === "navigate" ? netFirst(r) : swr(e));
});
