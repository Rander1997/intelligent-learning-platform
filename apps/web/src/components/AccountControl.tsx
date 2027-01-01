"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { Icon } from "./icon";
import { syncLearnerAccount, type LearnerCloudSyncResult } from "../lib/learner-cloud-sync";
import {
  getRanderAuthCallbackUrl,
  getSupabaseBrowserClient,
} from "../lib/supabase-client";
import { getRanderAuthErrorMessage, getRanderCanonicalAppUrl } from "../lib/auth-messages";

function friendlyName(user: User): string {
  const metadata = user.user_metadata ?? {};
  const value = metadata.full_name ?? metadata.name;
  return typeof value === "string" && value.trim()
    ? value.trim().slice(0, 70)
    : (user.email?.split("@")[0] ?? "حساب الطالب");
}

export default function AccountControl() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [pdfBackupEnabled, setPdfBackupEnabled] = useState(false);
  const [preferencesLoading, setPreferencesLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [syncResult, setSyncResult] = useState<LearnerCloudSyncResult | null>(null);
  const googleResumeStartedRef = useRef(false);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    let mounted = true;
    let deferredAuthTimer: number | null = null;

    const loadPreferences = async (userId: string) => {
      const { data, error } = await supabase.from("learner_profiles")
        .select("preferences")
        .eq("user_id", userId)
        .maybeSingle();
      if (!mounted) return;
      if (error) {
        setMessage("تعذر تحميل إعدادات الحساب. ستظل بياناتك المحلية محفوظة.");
        return;
      }
      const preferences = data?.preferences;
      setPdfBackupEnabled(Boolean(
        preferences && typeof preferences === "object" &&
        !Array.isArray(preferences) &&
        (preferences as Record<string, unknown>).pdfBackupEnabled === true
      ));
    };

    const applyUser = (nextUser: User | null) => {
      if (!mounted) return;
      setUser(nextUser);
      if (nextUser) void loadPreferences(nextUser.id);
      else {
        setPdfBackupEnabled(false);
        setSyncResult(null);
      }
      setLoading(false);
    };

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      // Keep follow-up Supabase requests outside the auth event callback.
      if (deferredAuthTimer !== null) window.clearTimeout(deferredAuthTimer);
      deferredAuthTimer = window.setTimeout(() => applyUser(nextUser), 0);
    });

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      if (error) setMessage("تعذر استعادة جلسة الحساب. يمكنك تسجيل الدخول مجدداً.");
      applyUser(data.session?.user ?? null);
    }).catch(() => {
      if (mounted) {
        setLoading(false);
        setMessage("تعذر التحقق من جلسة الحساب.");
      }
    });

    const onSyncStatus = (event: Event) => {
      const result = (event as CustomEvent<LearnerCloudSyncResult | null>).detail;
      if (mounted) setSyncResult(result ?? null);
    };
    window.addEventListener("rander:cloud-sync-status", onSyncStatus);

    return () => {
      mounted = false;
      if (deferredAuthTimer !== null) window.clearTimeout(deferredAuthTimer);
      listener.subscription.unsubscribe();
      window.removeEventListener("rander:cloud-sync-status", onSyncStatus);
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    // PKCE verifier storage belongs to the current origin. Never start OAuth
    // on the retired Pages hostname and then return to the canonical hostname.
    const canonicalUrl = getRanderCanonicalAppUrl(
      window.location.origin,
      window.location.pathname,
      window.location.search,
      window.location.hash,
    );
    const currentUrl = window.location.origin + window.location.pathname +
      window.location.search + window.location.hash;
    if (canonicalUrl !== currentUrl) {
      const continueUrl = new URL(canonicalUrl);
      continueUrl.searchParams.set("rander_google_login", "1");
      window.location.replace(continueUrl.toString());
      return;
    }

    setBusy(true);
    setMessage("");
    try {
      const { error } = await getSupabaseBrowserClient().auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: getRanderAuthCallbackUrl(),
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) throw error;
    } catch (error) {
      setMessage(getRanderAuthErrorMessage(error));
      setBusy(false);
    }
  }, []);

  // When a sign-in was requested on the retired hostname, resume it only after
  // the browser has loaded the canonical origin and can store the PKCE verifier
  // there. The query flag survives the origin change; no cross-origin storage
  // or OAuth code is carried between the two hosts.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (
      url.searchParams.get("rander_google_login") !== "1" ||
      googleResumeStartedRef.current
    ) return;

    googleResumeStartedRef.current = true;
    url.searchParams.delete("rander_google_login");
    window.history.replaceState(
      window.history.state,
      "",
      url.pathname + url.search + url.hash,
    );
    window.setTimeout(() => { void signInWithGoogle(); }, 0);
  }, [signInWithGoogle]);

  async function signOut() {
    if (!window.confirm("هل تريد تسجيل الخروج؟ ستبقى نسختك المحلية على هذا الجهاز كما هي.")) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await getSupabaseBrowserClient().auth.signOut();
      if (error) throw error;
      setOpen(false);
      setMessage("تم تسجيل الخروج. لم نحذف أي ملف محلي أو نسخة سحابية.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر تسجيل الخروج.");
    } finally {
      setBusy(false);
    }
  }

  async function runSync() {
    if (!user || busy) return;
    setBusy(true);
    setMessage("جارٍ مزامنة مساحة الطالب...");
    try {
      const result = await syncLearnerAccount(user, { syncPdfs: pdfBackupEnabled });
      setSyncResult(result);
      window.dispatchEvent(new CustomEvent("rander:cloud-sync-status", { detail: result }));
      setMessage(result.message);
    } finally {
      setBusy(false);
    }
  }

  async function changePdfBackup(enabled: boolean) {
    if (!user || preferencesLoading) return;
    if (enabled && !window.confirm(
      "عند التفعيل، سيُرفع ملف PDF الشخصي ونسخته القابلة للتحرير، بما فيها التعليقات والصفحات المحفوظة، إلى مساحة خاصة بحسابك في السحابة. هل توافق؟"
    )) return;
    setPreferencesLoading(true);
    setMessage("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { data, error: readError } = await supabase.from("learner_profiles")
        .select("preferences")
        .eq("user_id", user.id)
        .single();
      if (readError) throw readError;
      const previous = data?.preferences && typeof data.preferences === "object" &&
        !Array.isArray(data.preferences)
        ? data.preferences as Record<string, unknown>
        : {};
      const { error } = await supabase.from("learner_profiles")
        .update({ preferences: { ...previous, pdfBackupEnabled: enabled } })
        .eq("user_id", user.id);
      if (error) throw error;
      setPdfBackupEnabled(enabled);
      if (enabled) {
        const result = await syncLearnerAccount(user, { syncPdfs: true });
        setSyncResult(result);
        window.dispatchEvent(new CustomEvent("rander:cloud-sync-status", { detail: result }));
        setMessage(result.message);
      } else {
        setMessage("أوقفنا رفع ملفات PDF الجديدة. لم نحذف النسخ السحابية السابقة.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر حفظ إعداد النسخ الاحتياطي.");
    } finally {
      setPreferencesLoading(false);
    }
  }

  if (loading) {
    return <div className="rander-account rander-account-loading" aria-live="polite">جارٍ التحقق من الحساب...</div>;
  }

  if (!user) {
    return (
      <section className="rander-account" aria-label="حساب Rander">
        <button className="rander-account-signin" type="button" onClick={signInWithGoogle} disabled={busy}>
          <Icon name="globe" size={17}/>
          <span>{busy ? "جارٍ الاتصال..." : "المتابعة باستخدام Google"}</span>
        </button>
        <small className="rander-account-caption">احفظ تقدمك وواصل الدراسة على أجهزتك.</small>
        {message && <p className="rander-account-message" role="status">{message}</p>}
      </section>
    );
  }

  const name = friendlyName(user);
  const syncLabel = syncResult?.status === "synced" ? "متزامن مع السحابة"
    : syncResult?.status === "partial" ? "مزامنة جزئية"
    : syncResult?.status === "conflict" ? "توجد نسخ تحتاج مراجعة"
    : syncResult?.status === "failed" ? "تعذرت المزامنة"
    : "الحساب متصل";

  return (
    <section className="rander-account" aria-label="حساب Rander">
      <button className="rander-account-identity" type="button" aria-expanded={open}
        onClick={() => setOpen((value) => !value)}>
        <span className="rander-account-avatar">{name.slice(0, 1).toLocaleUpperCase()}</span>
        <span className="rander-account-person">
          <strong>{name}</strong>
          <small>{user.email ?? "حساب Google"}</small>
        </span>
        <Icon name="chevron-down" size={16}/>
      </button>
      {open && (
        <div className="rander-account-panel">
          <p className={`rander-account-sync ${syncResult?.status === "failed" ? "is-error" : ""}`}>
            <span className="rander-account-dot" aria-hidden="true"/>
            {syncLabel}
          </p>
          <button className="rander-account-sync-button" type="button"
            onClick={() => void runSync()} disabled={busy || (typeof navigator !== "undefined" && !navigator.onLine)}>
            <Icon name="rotate-ccw" size={15}/>
            {busy ? "جارٍ العمل..." : "مزامنة الآن"}
          </button>
          <label className="rander-account-backup">
            <input
              type="checkbox"
              checked={pdfBackupEnabled}
              disabled={preferencesLoading || busy}
              onChange={(event) => void changePdfBackup(event.target.checked)}
            />
            <span>
              <strong>نسخ ملفات PDF الشخصية سحابياً</strong>
              <small>اختياري · ملفات خاصة بحسابك · حتى 100 MB لكل ملف</small>
            </span>
          </label>
          {message && <p className="rander-account-message" role="status">{message}</p>}
          {syncResult && <p className="rander-account-sync-detail">
            الصفحات: {syncResult.pagesSynced} · المحاولات: {syncResult.learningAttemptsSynced} · ملفات رُفعت: {syncResult.filesUploaded} · ملفات استُعيدت: {syncResult.filesDownloaded}
          </p>}
          <button className="rander-account-signout" type="button" onClick={signOut} disabled={busy}>تسجيل الخروج</button>
        </div>
      )}
    </section>
  );
}
