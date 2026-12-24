// Service worker: só os avisos no celular. Não guarda páginas nem dados no aparelho.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data.json(); } catch { d = {}; }
  e.waitUntil(self.registration.showNotification(String(d.titulo || "Acampamento").slice(0, 80), {
    body: String(d.texto || "Há uma novidade na sua pré-ficha.").slice(0, 200), icon: "/icone-192.png", tag: "situacao", data: { url: d.url || "/" },
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const u = new URL(e.notification.data.url, self.location.origin);
  const alvo = u.origin === self.location.origin ? u.href : self.location.origin; // só páginas do próprio site
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((janelas) => {
    for (const j of janelas) if (j.url === alvo && "focus" in j) return j.focus();
    return self.clients.openWindow(alvo);
  }));
});
