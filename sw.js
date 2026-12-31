// 古いキャッシュが原因の表示崩れを避けるため、Service Workerは廃止。
// 以前の版が端末に残っている場合に自分自身を解除してキャッシュを消す。
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) await caches.delete(k);
      await self.registration.unregister();
      const clients = await self.clients.matchAll({ type: "window" });
      clients.forEach((c) => c.navigate(c.url));
    })(),
  );
});
