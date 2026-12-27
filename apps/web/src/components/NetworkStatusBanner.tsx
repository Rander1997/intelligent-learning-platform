"use client";

import { useEffect, useState } from "react";
import { Icon } from "./icon";

/**
 * Reports the browser's network hint without pretending it verifies that
 * Rander's servers are reachable or that local work has synchronized.
 */
export default function NetworkStatusBanner() {
  const [isOnline, setIsOnline] = useState<boolean | null>(null);

  useEffect(() => {
    const update = () => setIsOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (isOnline !== false) return null;

  return (
    <div className="rander-network-banner" role="status" aria-live="polite" dir="rtl">
      <Icon name="info" size={18} />
      <p>
        <strong>اتصال الجهاز بالشبكة منقطع.</strong>
        <span> قد تتوقف الميزات التي تحتاج إلى الإنترنت. هذا التنبيه يوضح حالة اتصال الجهاز فقط، ولا يؤكد الوصول إلى خدمات راندَر.</span>
      </p>
    </div>
  );
}
