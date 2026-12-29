import test from "node:test";
import assert from "node:assert/strict";
import { pickPublicKey, pickSecretKey, looksSecret } from "../lib/supabase/keys.ts";

const jwt = (role) => `h.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.s`;

test("publishable key is preferred over the legacy anon key", () => {
  assert.equal(pickPublicKey("sb_publishable_new", jwt("anon")), "sb_publishable_new");
  assert.equal(pickPublicKey(undefined, jwt("anon")), jwt("anon"));
  assert.equal(pickPublicKey("  ", undefined), null);
  assert.equal(pickPublicKey(undefined, undefined), null);
});

test("a secret key can never be used as the public key", () => {
  assert.equal(pickPublicKey("sb_secret_abc", undefined), null);
  assert.equal(pickPublicKey(undefined, jwt("service_role")), null);
  assert.equal(pickPublicKey("sb_secret_abc", jwt("anon")), null);
  assert.ok(looksSecret("sb_secret_x") && looksSecret(jwt("service_role")));
  assert.ok(!looksSecret("sb_publishable_x") && !looksSecret(jwt("anon")) && !looksSecret("garbage"));
});

test("secret key is preferred over legacy service_role", () => {
  assert.equal(pickSecretKey("sb_secret_new", "legacy"), "sb_secret_new");
  assert.equal(pickSecretKey(undefined, "legacy"), "legacy");
  assert.equal(pickSecretKey("", ""), null);
});
