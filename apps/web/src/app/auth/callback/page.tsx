"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getRanderPostAuthUrl, getSupabaseBrowserClient } from "../../../lib/supabase-client";

export default function AuthCallbackPage() {
  const [message, setMessage] = useState("جارٍ إكمال تسجيل الدخول والتحقق من حسابك...");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const finish = async () => {
      const params = new URLSearchParams(window.location.search);
      const providerError = params.get("error_description") || params.get("error");
      if (providerError) throw new Error(providerError);
      const code = params.get("code");
      const supabase = getSupabaseBrowserClient();
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) throw error;
      }
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      if (!data.session) throw new Error("لم تصل جلسة حساب صالحة من مزود تسجيل الدخول.");
      if (active) {
        setMessage("تم تسجيل الدخول بنجاح. جارٍ فتح مساحة الدراسة...");
        window.location.replace(getRanderPostAuthUrl());
      }
    };
    void finish().catch((error: unknown) => {
      if (!active) return;
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "تعذر إكمال تسجيل الدخول.");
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
