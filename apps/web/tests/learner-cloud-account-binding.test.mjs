import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const binding = await loadTypeScriptModule(new URL("../src/lib/learner-cloud-account-binding.ts", import.meta.url));
const { assertLocalWorkspaceAccountBinding, LOCAL_ACCOUNT_BINDING_KEY } = binding;

function createStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    values,
  };
}

test("first authenticated Google account claims the existing local workspace", () => {
  const storage = createStorage();
  assert.doesNotThrow(() => assertLocalWorkspaceAccountBinding(storage, "google-user-a"));
  assert.equal(storage.getItem(LOCAL_ACCOUNT_BINDING_KEY), "google-user-a");
});

test("the same account can sign in again and keep syncing on this browser", () => {
  const storage = createStorage({ [LOCAL_ACCOUNT_BINDING_KEY]: "google-user-a" });
  assert.doesNotThrow(() => assertLocalWorkspaceAccountBinding(storage, "google-user-a"));
});

test("a second account cannot upload another person's local workspace", () => {
  const storage = createStorage({ [LOCAL_ACCOUNT_BINDING_KEY]: "google-user-a" });
  assert.throws(
    () => assertLocalWorkspaceAccountBinding(storage, "google-user-b"),
    /مرتبطة بحساب Google آخر/,
  );
  assert.equal(storage.getItem(LOCAL_ACCOUNT_BINDING_KEY), "google-user-a");
});

test("invalid account ids are rejected before touching local storage", () => {
  const storage = createStorage();
  assert.throws(() => assertLocalWorkspaceAccountBinding(storage, " "), /غير صالح/);
  assert.equal(storage.getItem(LOCAL_ACCOUNT_BINDING_KEY), null);
});
