"use client";

import { useEffect } from "react";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Registers the offline cache and asks the browser not to evict the learner's notebooks. */
export default function OfflineSupport() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.register(`${BASE}/sw.js`).catch(() => undefined);
    void navigator.storage?.persist?.().catch(() => undefined);
  }, []);
  return null;
}
