"use client";

import { useEffect } from "react";

/** Asks the service worker to keep a copy of this page, so the numbers open without internet. */
export function SaveOffline() {
  useEffect(() => {
    navigator.serviceWorker?.ready.then((reg) => reg.active?.postMessage("save-contacts")).catch(() => {});
  }, []);
  return null;
}

/** Signed out: forget the saved copy, so the next person on this phone doesn't see the community's numbers. */
export function ForgetOffline() {
  useEffect(() => {
    navigator.serviceWorker?.ready.then((reg) => reg.active?.postMessage("forget-contacts")).catch(() => {});
  }, []);
  return null;
}
