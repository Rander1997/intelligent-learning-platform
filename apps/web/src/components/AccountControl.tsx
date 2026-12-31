"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { Icon } from "./icon";
import { syncLearnerAccount, type LearnerCloudSyncResult } from "../lib/learner-cloud-sync";
import {
  getRanderAuthCallbackUrl,
  getSupabaseBrowserClient,
} from "../lib/supabase-client";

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
  const [pdfBackupEnabled, setPdfBackupEnabled] = useState(false);
  const [preferencesLoading, setPreferencesLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [syncResult, setSyncResult] = useState<LearnerCloudSyncResult | null>(null);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    let mounted = true;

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
      applyUser(session?.user ?? null);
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
      listener.subscription.unsubscribe();
      window.removeEventListener("rander:cloud-sync-status", onSyncStatus);
    };
  }, []);

  async function signInWithGoogle() {
    setBusy(true);
    setMessage("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: getRanderAuthCallbackUrl(),
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) throw error;
    } catch (error) {
      setMessage(error instanceof Error
        ? error.message
        : "تعذر بدء تسجيل الدخول عبر Google.");
      setBusy(false);
    }
  }

  async function signOut() {
    if (!window.confirm("هل تريد تسجيل الخروج؟ ستبقى نسختك المحلية على هذا الجهاز كما هي.")) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await getSupabaseBrowserClient().auth.signOut();
      if (error) throw error;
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
        setMessage(result.message);
      } else {
        setMessage("أوقفنا رفع ملفات PDF الجديدة. لم نحذف النسخ السحابية السابقة؛ يمكنك إدارتها لاحقاً من إعدادات الملفات.");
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
          <Icon name="globe" size={18}/>
          <span>{busy ? "جارٍ الاتصال..." : "المتابعة باستخدام Google"}</span>
        </button>
        <small className="rander-account-caption">سجّل الدخول لحفظ تقدمك ومزامنته بين أجهزتك.</small>
        {message && <p className="rander-account-message" role="status">{message}</p>}
      </section>
    );
  }

  const name = friendlyName(user);
  const syncLabel = syncResult?.status === "synced" ? "متزامن مع السحابة"
    : syncResult?.status === "partial" ? "مزامنة جزئية"
    : syncResult?.status === "conflict" ? "تحتاج بعض النسخ إلى مراجعة"
    : syncResult?.status === "failed" ? "تعذرت المزامنة"
    : "الحساب متصل";

  return (
    <section className="rander-account" aria-label="حساب Rander">
      <div className="rander-account-identity">
        <span className="rander-account-avatar">{name.slice(0, 1).toLocaleUpperCase()}</span>
        <span className="rander-account-person">
          <strong>{name}</strong>
          <small>{user.email ?? "حساب Google"}</small>
        </span>
        <button className="rander-account-signout" type="button" onClick={signOut} disabled={busy} aria-label="تسجيل الخروج">
          <Icon name="more" size={18}/>
        </button>
      </div>
      <p className={`rander-account-sync ${syncResult?.status === "failed" ? "is-error" : ""}`}>
        <span className="rander-account-dot" aria-hidden="true"/>
        {syncLabel}
      </p>
      <button className="rander-account-sync-button" type="button" onClick={runSync} disabled={busy || !navigator.onLine}>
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
          <small>اختياري · ملفاتك تبقى خاصة بحسابك · حتى 100 MB لكل ملف</small>
        </span>
      </label>
      {message && <p className="rander-account-message" role="status">{message}</p>}
      {syncResult && <p className="rander-account-sync-detail">
        الصفحات: {syncResult.pagesSynced} · ملفات رُفعت: {syncResult.filesUploaded} · ملفات استُعيدت: {syncResult.filesDownloaded}
      </p>}
    </section>
  );
}
