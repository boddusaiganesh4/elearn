/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";

declare const self: ServiceWorkerGlobalScope;

// App shell only. Pack files live in IndexedDB; tutor and event calls are cross-origin and never touched.
// A new worker waits until the learner taps "Reload" in the app (message SKIP_WAITING).
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL("index.html")));
self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "SKIP_WAITING") void self.skipWaiting();
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
