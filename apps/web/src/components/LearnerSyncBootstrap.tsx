"use client";

import { useEffect } from "react";
import type { User } from "@supabase/supabase-js";
import { syncLearnerAccount, type LearnerCloudSyncResult } from "../lib/learner-cloud-sync";
import { getSupabaseBrowserClient } from "../lib/supabase-client";

function publishSyncStatus(result: LearnerCloudSyncResult): void {
  window.dispatchEvent(new CustomEvent<LearnerCloudSyncResult>(
    "rander:cloud-sync-status",
    { detail: result },
  ));
}

export default function LearnerSyncBootstrap() {
  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    let activeUser: User | null = null;
    let timer: number | null = null;
    let disposed = false;
    let syncing = false;
    let rerunRequested = false;

    const schedule = (user: User | null = activeUser, delay = 900) => {
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
      if (!user || disposed) return;
      timer = window.setTimeout(() => {
        timer = null;
        void run(user);
      }, delay);
    };

    const run = async (user: User) => {
      if (disposed || !navigator.onLine || activeUser?.id !== user.id) return;
      if (syncing) { rerunRequested = true; return; }
      syncing = true;
      try {
        const result = await syncLearnerAccount(user);
        if (!disposed && activeUser?.id === user.id) publishSyncStatus(result);
      } finally {
        syncing = false;
        if (rerunRequested && !disposed && activeUser) {
          rerunRequested = false;
          schedule(activeUser, 200);
        }
      }
    };

    const onLocalWorkspaceChanged = () => schedule();
    const onLocalPagesChanged = () => schedule();
    const onLocalPdfChanged = () => schedule();
    const onLearningAttemptsChanged = () => schedule();
    const onOnline = () => schedule(activeUser, 250);
    const onVisible = () => {
      if (document.visibilityState === "visible") schedule(activeUser, 250);
    };

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      activeUser = session?.user ?? null;
      window.dispatchEvent(new CustomEvent("rander:auth-state", {
        detail: { user: activeUser },
      }));
      if (activeUser) schedule(activeUser, 100);
      else {
        if (timer !== null) window.clearTimeout(timer);
        timer = null;
        window.dispatchEvent(new CustomEvent("rander:cloud-sync-status", {
          detail: null,
        }));
      }
    });

    // Avoid running network work inside Supabase's auth event callback.
    void supabase.auth.getSession().then(({ data, error }) => {
      if (disposed || error) return;
      activeUser = data.session?.user ?? null;
      window.dispatchEvent(new CustomEvent("rander:auth-state", {
        detail: { user: activeUser },
      }));
      if (activeUser) schedule(activeUser, 200);
    }).catch(() => undefined);

    window.addEventListener("rander:workspace-changed", onLocalWorkspaceChanged);
    window.addEventListener("rander:notebook-pages-changed", onLocalPagesChanged);
    window.addEventListener("rander:pdf-storage-changed", onLocalPdfChanged);
    window.addEventListener("rander:learning-attempts-changed", onLearningAttemptsChanged);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      disposed = true;
      if (timer !== null) window.clearTimeout(timer);
      authListener.subscription.unsubscribe();
      window.removeEventListener("rander:workspace-changed", onLocalWorkspaceChanged);
      window.removeEventListener("rander:notebook-pages-changed", onLocalPagesChanged);
      window.removeEventListener("rander:pdf-storage-changed", onLocalPdfChanged);
      window.removeEventListener("rander:learning-attempts-changed", onLearningAttemptsChanged);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return null;
}
