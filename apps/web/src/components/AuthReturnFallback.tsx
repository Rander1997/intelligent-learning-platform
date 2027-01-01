"use client";

import { useEffect, useRef, useState } from "react";
import {
  getRanderAuthCallbackParams,
  getRanderAuthErrorMessage,
  getRanderCanonicalAppUrl,
  isRanderAuthCallbackPath,
  isRanderLegacyAppOrigin,
} from "../lib/auth-messages";
import {
  getRanderPostAuthUrl,
  getSupabaseBrowserClient,
} from "../lib/supabase-client";

const AUTH_RETURN_TIMEOUT_MS = 20_000;

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timeoutId = window.setTimeout(
      () => reject(new Error("auth_callback_timeout")),
      timeoutMs,
    );
    promise.then(
      (value) => {
        window.clearTimeout(timeoutId);
        resolve(value);
      },
      (error: unknown) => {
        window.clearTimeout(timeoutId);
        reject(error);
      },
    );
  });
}

/**
 * The old GitHub Pages hostname is not attached to the current repository.
 * Move ordinary app visits to the canonical host before the user starts OAuth,
 * so PKCE verifier and session storage remain on the same origin throughout
 * the complete Google sign-in flow.
 */
export default function AuthReturnFallback() {
  const [status, setStatus] = useState<"idle" | "processing" | "failed">("idle");
  const [message, setMessage] = useState("جارٍ إكمال تسجيل الدخول والتحقق من حسابك...");
  const [failureMessage, setFailureMessage] = useState("");
  const completionRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    const callbackParams = getRanderAuthCallbackParams(
      window.location.search,
      window.location.hash,
    );

    // Do not move an already-returned OAuth code across origins: the PKCE
    // verifier is stored by the origin that initiated that authorization.
    // Normal app visits are redirected before a new sign-in can begin.
    if (
      isRanderLegacyAppOrigin(window.location.origin) &&
      !callbackParams.code &&
      !callbackParams.error
    ) {
      const canonicalUrl = getRanderCanonicalAppUrl(
        window.location.origin,
        window.location.pathname,
        window.location.search,
        window.location.hash,
      );
      window.location.replace(canonicalUrl);
      return;
    }

    const pathname = window.location.pathname;
    if (isRanderAuthCallbackPath(pathname)) return;
    if (!callbackParams.code && !callbackParams.error) return;

    let active = true;
    setStatus("processing");
    setMessage("جارٍ إكمال تسجيل الدخول والتحقق من حسابك...");

    // Preserve the code in memory for the exchange, but remove it from browser
    // history immediately so it cannot be copied, revisited, or leaked.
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

    if (!completionRef.current) {
      const exchange = (async () => {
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
      completionRef.current = withTimeout(exchange, AUTH_RETURN_TIMEOUT_MS);
    }

    void completionRef.current.then(() => {
      if (!active) return;
      setMessage("تم التحقق من حسابك بنجاح. جارٍ فتح مساحة الدراسة...");
      window.location.replace(getRanderPostAuthUrl());
    }).catch((error: unknown) => {
      if (!active) return;
      setFailureMessage(getRanderAuthErrorMessage(error));
      setStatus("failed");
    });

    return () => {
      active = false;
    };
  }, []);

  if (status === "idle") return null;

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
        role={status === "failed" ? "alert" : "status"}
        aria-live="polite"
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
        <div
          aria-hidden="true"
          style={{
            width: 42,
            height: 42,
            display: "grid",
            placeItems: "center",
            margin: "0 auto 16px",
            borderRadius: 14,
            background: status === "failed" ? "#fff0ee" : "#edf2ff",
            color: status === "failed" ? "#b42318" : "#315bd2",
            fontSize: 22,
            fontWeight: 700,
          }}
        >
          {status === "failed" ? "!" : "R"}
        </div>
        <h1 style={{ margin: "0 0 12px", fontSize: 22 }}>
          {status === "failed" ? "لم يكتمل تسجيل الدخول" : "جارٍ إكمال تسجيل الدخول"}
        </h1>
        <p style={{ margin: "0 0 20px", lineHeight: 1.8 }}>
          {status === "failed" ? failureMessage : message}
        </p>
        {status === "failed" && (
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              minHeight: 42,
              padding: "0 18px",
              border: 0,
              borderRadius: 10,
              background: "#315bd2",
              color: "#fff",
              fontWeight: 600,
            }}
          >
            إعادة المحاولة
          </button>
        )}
      </section>
    </main>
  );
}
