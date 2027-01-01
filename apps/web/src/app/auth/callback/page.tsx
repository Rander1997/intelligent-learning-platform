"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { getRanderPostAuthUrl, getSupabaseBrowserClient } from "../../../lib/supabase-client";
import { getRanderAuthErrorMessage, getRanderAuthCallbackParams } from "../../../lib/auth-messages";

export default function AuthCallbackPage() {
  const [message, setMessage] = useState("جارٍ إكمال تسجيل الدخول والتحقق من حسابك...");
  const [failed, setFailed] = useState(false);
  const completionRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    let active = true;
    if (!completionRef.current) {
      completionRef.current = (async () => {
        const callbackParams = getRanderAuthCallbackParams(
          window.location.search,
          window.location.hash,
        );
        // Capture callback data once, then remove one-time OAuth values from
        // the visible URL before exchanging the authorization code.
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete("code");
        cleanUrl.searchParams.delete("error");
        cleanUrl.searchParams.delete("error_description");
        cleanUrl.searchParams.delete("error_code");
        cleanUrl.hash = "";
        window.history.replaceState(
          window.history.state,
          "",
          cleanUrl.pathname + cleanUrl.search,
        );

        if (callbackParams.error) throw new Error(callbackParams.error);
        if (!callbackParams.code) {
          throw new Error("لم يصل رمز تسجيل الدخول من مزوّد الحساب.");
        }
        const supabase = getSupabaseBrowserClient();
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(callbackParams.code);
        if (exchangeError) throw exchangeError;
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!data.session) throw new Error("لم تصل جلسة حساب صالحة من مزود تسجيل الدخول.");
      })();
    }

    void completionRef.current.then(() => {
      if (!active) return;
      setMessage("تم تسجيل الدخول بنجاح. جارٍ فتح مساحة الدراسة...");
      window.location.replace(getRanderPostAuthUrl());
    }).catch((error: unknown) => {
      if (!active) return;
      setFailed(true);
      setMessage(getRanderAuthErrorMessage(error));
    });
    return () => { active = false; };
  }, []);

  return (
    <main className="rander-auth-callback" dir="rtl">
      <section className="rander-auth-callback-card">
        <div className={`rander-auth-callback-mark ${failed ? "is-error" : ""}`}>{failed ? "!" : "R"}</div>
        <h1>{failed ? "لم يكتمل تسجيل الدخول" : "مرحباً بك في راندر"}</h1>
        <p role="status">{message}</p>
        {failed && <Link href="/dashboard/" className="rander-auth-callback-link">العودة إلى راندر</Link>}
      </section>
    </main>
  );
}
