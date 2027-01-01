import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const authMessages = await loadTypeScriptModule(
  new URL("../src/lib/auth-messages.ts", import.meta.url),
);
const {
  getRanderAppBasePath,
  isRanderAuthCallbackPath,
  getRanderAuthCallbackParams,
  getRanderAuthErrorMessage,
} = authMessages;

test("GitHub Pages base path is preserved for callback and post-auth navigation", () => {
  assert.equal(getRanderAppBasePath("/intelligent-learning-platform/dashboard/"), "/intelligent-learning-platform");
  assert.equal(getRanderAppBasePath("/intelligent-learning-platform"), "/intelligent-learning-platform");
});

test("local development and root deployments do not receive the GitHub Pages base path", () => {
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
