import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const authMessages = await loadTypeScriptModule(
  new URL("../src/lib/auth-messages.ts", import.meta.url),
);
const {
  getRanderAppBasePath,
  getRanderAppOrigin,
  getRanderAppRootUrl,
  getRanderAuthCallbackRouteUrl,
  getRanderCanonicalAppUrl,
  isRanderAuthCallbackPath,
  isRanderLegacyAppOrigin,
  getRanderAuthCallbackParams,
  getRanderAuthErrorMessage,
} = authMessages;

test("legacy GitHub Pages hostname is permanently normalized to the repository owner hostname", () => {
  assert.equal(getRanderAppOrigin("https://ran97der.github.io"), "https://ran97der-dev.github.io");
  assert.equal(
    getRanderAppRootUrl(
      "https://ran97der.github.io",
      "/intelligent-learning-platform/",
    ),
    "https://ran97der-dev.github.io/intelligent-learning-platform/",
  );
  assert.equal(isRanderLegacyAppOrigin("https://ran97der.github.io"), true);
});

test("canonical GitHub Pages hostname remains unchanged", () => {
  assert.equal(
    getRanderAppRootUrl(
      "https://ran97der-dev.github.io",
      "/intelligent-learning-platform/",
    ),
    "https://ran97der-dev.github.io/intelligent-learning-platform/",
  );
  assert.equal(isRanderLegacyAppOrigin("https://ran97der-dev.github.io"), false);
});

test("OAuth callback URL targets the explicit callback route on the canonical Pages origin", () => {
  assert.equal(
    getRanderAuthCallbackRouteUrl(
      "https://ran97der.github.io",
      "/intelligent-learning-platform/",
    ),
    "https://ran97der-dev.github.io/intelligent-learning-platform/auth/callback/",
  );
  assert.equal(
    getRanderAuthCallbackRouteUrl("http://localhost:3000", "/"),
    "http://localhost:3000/auth/callback/",
  );
});

test("legacy hostname normalization preserves deep links, query strings and fragments", () => {
  assert.equal(
    getRanderCanonicalAppUrl(
      "https://ran97der.github.io",
      "/intelligent-learning-platform/dashboard/",
      "?source=home",
      "#section",
    ),
    "https://ran97der-dev.github.io/intelligent-learning-platform/dashboard/?source=home#section",
  );
});

test("local and unrelated custom origins are preserved", () => {
  assert.equal(getRanderAppOrigin("http://localhost:3000"), "http://localhost:3000");
  assert.equal(
    getRanderCanonicalAppUrl("https://study.example.com", "/dashboard/", "?tab=1"),
    "https://study.example.com/dashboard/?tab=1",
  );
  assert.equal(getRanderAppRootUrl("http://localhost:3000", "/"), "http://localhost:3000/");
});

test("GitHub Pages base path is preserved for post-auth navigation", () => {
  assert.equal(getRanderAppBasePath("/intelligent-learning-platform/dashboard/"), "/intelligent-learning-platform");
  assert.equal(getRanderAppBasePath("/intelligent-learning-platform"), "/intelligent-learning-platform");
});

test("local and root deployments do not receive the GitHub Pages base path", () => {
  assert.equal(getRanderAppBasePath("/dashboard/"), "");
  assert.equal(getRanderAppBasePath("/"), "");
});

test("callback route detection supports local and GitHub Pages paths with trailing slashes", () => {
  assert.equal(isRanderAuthCallbackPath("/auth/callback/"), true);
  assert.equal(isRanderAuthCallbackPath("/intelligent-learning-platform/auth/callback/"), true);
  assert.equal(isRanderAuthCallbackPath("/intelligent-learning-platform/"), false);
  assert.equal(isRanderAuthCallbackPath("/dashboard/"), false);
});

test("callback parser reads PKCE code from the query string", () => {
  assert.deepEqual(
    getRanderAuthCallbackParams("?code=pkce-code", ""),
    { code: "pkce-code", error: null },
  );
});

test("callback parser reads provider errors returned in the URL fragment", () => {
  assert.deepEqual(
    getRanderAuthCallbackParams("", "#error=access_denied&error_description=User%20cancelled"),
    { code: null, error: "User cancelled" },
  );
});

test("missing PKCE verifier errors receive a clear recovery instruction", () => {
  assert.match(
    getRanderAuthErrorMessage(new Error("PKCE code verifier not found")),
    /هذا المتصفح نفسه/,
  );
});

test("callback timeout errors receive a useful message", () => {
  assert.match(
    getRanderAuthErrorMessage(new Error("auth_callback_timeout")),
    /وقتاً أطول/,
  );
});

test("disabled Google provider errors give a clear Arabic setup explanation", () => {
  const message = getRanderAuthErrorMessage({
    code: "validation_failed",
    message: "Unsupported provider: provider is not enabled",
  });
  assert.match(message, /Google/);
  assert.match(message, /Supabase/);
});

test("redirect allowlist errors are actionable", () => {
  assert.match(
    getRanderAuthErrorMessage(new Error("Redirect URL is not allowed")),
    /قائمة العناوين المسموح بها/,
  );
});

test("cancelling Google sign-in is not presented as a system failure", () => {
  assert.match(getRanderAuthErrorMessage("access_denied"), /تم إلغاء تسجيل الدخول/);
});

test("unknown provider errors retain a useful message", () => {
  assert.equal(getRanderAuthErrorMessage(new Error("Unexpected auth error")), "Unexpected auth error");
});
