import { getRanderAppBasePath, getRanderAppRootUrl } from "./auth-messages";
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
 * GitHub Pages is hosted below a repository path. The production Supabase
 * Site URL is that app root, and Supabase has already been observed falling
 * back to this allowed URL when a callback sub-path is rejected. Return to
 * that known-allowed root and exchange the PKCE code in AuthReturnFallback.
 */
export function getRanderAuthCallbackUrl(): string {
  if (typeof window === "undefined") throw new Error("Auth redirect URL is only available in the browser.");
  return getRanderAppRootUrl(window.location.origin, window.location.pathname);
}

export function getRanderPostAuthUrl(): string {
  if (typeof window === "undefined") throw new Error("Post-auth URL is only available in the browser.");
  return \`\${window.location.origin}\${getRanderAppBasePath(window.location.pathname)}/dashboard/\`;
}
