import { getRanderAppRootUrl, getRanderAuthCallbackRouteUrl } from "./auth-messages";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://ijibdmlikfstsjtzavkr.supabase.co";
const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_cfI7jx6SlPX-3F5rf-oQZQ_aCcXbvkM";

let browserClient: SupabaseClient | null = null;

/**
 * Uses only the project's public publishable key. Privileged service-role
 * credentials must never be added to a browser bundle.
 */
export function getSupabaseBrowserClient(): SupabaseClient {
  if (typeof window === "undefined") {
    throw new Error("Supabase browser client can only be created in the browser.");
  }
  if (!browserClient) {
    browserClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        flowType: "pkce",
        storageKey: "rander.supabase.auth.v1",
      },
      global: {
        headers: { "x-application-name": "rander-learning-platform" },
      },
    });
  }
  return browserClient;
}

/**
 * Always send production OAuth callbacks to the canonical GitHub Pages
 * hostname. The old ran97der.github.io hostname is no longer attached to this
 * repository; deriving redirectTo from window.location.origin would send
 * users back to a host that returns GitHub's Pages 404 page.
 */
export function getRanderAuthCallbackUrl(): string {
  if (typeof window === "undefined") throw new Error("Auth redirect URL is only available in the browser.");
  return getRanderAuthCallbackRouteUrl(window.location.origin, window.location.pathname);
}

/**
 * Complete sign-in on the same canonical origin used for the PKCE callback.
 * This preserves Supabase's origin-scoped verifier/session storage.
 */
export function getRanderPostAuthUrl(): string {
  if (typeof window === "undefined") throw new Error("Post-auth URL is only available in the browser.");
  return getRanderAppRootUrl(window.location.origin, window.location.pathname) + "dashboard/";
}
