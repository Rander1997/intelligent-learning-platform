"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  getRanderAuthCallbackParams,
  getRanderAuthErrorMessage,
  isRanderAuthCallbackPath,
} from "../lib/auth-messages";
import {
  getRanderPostAuthUrl,
  getSupabaseBrowserClient,
} from "../lib/supabase-client";

/**
 * Supabase can fall back to the configured Site URL when an OAuth redirect
 * target is not accepted. Handle a returned PKCE code on any app route so
 * that this fallback does not strand the user on the home page.
 */
export default function AuthReturnFallback() {
  const [failureMessage, setFailureMessage] = useState("");
  const completionRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    const pathname = window.location.pathname;
    if (isRanderAuthCallbackPath(pathname)) return;

    const callbackParams = getRanderAuthCallbackParams(
      window.location.search,
      window.location.hash,
    );
    if (!callbackParams.code && !callbackParams.error) return;

    let active = true;
    const clearOAuthResponseFromAddressBar = () => {
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete("code");
      cleanUrl.searchParams.delete("error");
      cleanUrl.searchParams.delete("error_description");
      cleanUrl.hash = "";
      window.history.replaceState(
        window.history.state,
        "",
        cleanUrl.pathname + cleanUrl.search,
      );
    };

    if (!completionRef.current) {
      completionRef.current = (async () => {
        if (callbackParams.error) throw new Error(callbackParams.error);
        if (!callbackParams.code) {
          throw new Error("لم يصل رمز تسجيل الدخول من مزوّد الحساب.");
        }

        const supabase = getSupabaseBrowserClient();
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(
          callbackParams.code,
        );
        if (exchangeError) throw exchangeError;

        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (!data.session) {
          throw new Error("لم تصل جلسة حساب صالحة من مزوّد تسجيل الدخول.");
        }
      })();
    }

    void completionRef.current.then(() => {
      if (!active) return;
      clearOAuthResponseFromAddressBar();
      window.location.replace(getRanderPostAuthUrl());
    }).catch((error: unknown) => {
      if (!active) return;
      clearOAuthResponseFromAddressBar();
      setFailureMessage(getRanderAuthErrorMessage(error));
    });

    return () => {
      active = false;
    };
  }, []);

  if (!failureMessage) return null;

  return (
    <main
      dir="rtl"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 10000,
        display: "grid",
        placeItems: "center",
        padding: 24,
        background: "#f7f8fa",
      }}
    >
      <section
        role="alert"
        style={{
          width: "min(100%, 440px)",
          padding: 28,
          border: "1px solid #e5e7eb",
          borderRadius: 18,
          background: "#ffffff",
          color: "#172033",
          textAlign: "center",
          boxShadow: "0 18px 55px rgba(20, 30, 50, 0.08)",
        }}
      >
        <h1 style={{ margin: "0 0 12px", fontSize: 22 }}>لم يكتمل تسجيل الدخول</h1>
        <p style={{ margin: "0 0 20px", lineHeight: 1.8 }}>{failureMessage}</p>
        <Link href="/dashboard/">العودة إلى راندر</Link>
      </section>
    </main>
  );
}
