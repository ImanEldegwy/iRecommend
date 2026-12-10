"use client";

import { useEffect } from "react";

/** Registers the small offline-page service worker (production only, so dev reloads stay simple). */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
