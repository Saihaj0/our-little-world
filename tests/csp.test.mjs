import test from "node:test";
import assert from "node:assert/strict";
import { buildCsp, supabaseOrigin } from "../lib/csp.ts";

const dir = (csp, name) => csp.split("; ").find((d) => d.startsWith(name + " "));

test("without a backend the policy is the original strict one", () => {
  const csp = buildCsp(undefined, false);
  assert.equal(dir(csp, "connect-src"), "connect-src 'self'");
  assert.equal(dir(csp, "img-src"), "img-src 'self' data: blob:");
  assert.equal(dir(csp, "media-src"), "media-src 'self' blob:");
  assert.ok(!csp.includes("unsafe-eval"));
});

test("with a project, only that one origin is added (API, wss, media)", () => {
  const csp = buildCsp("https://abcd.supabase.co", false);
  assert.equal(dir(csp, "connect-src"), "connect-src 'self' https://abcd.supabase.co wss://abcd.supabase.co");
  assert.ok(dir(csp, "img-src").endsWith("https://abcd.supabase.co"));
  assert.ok(dir(csp, "media-src").endsWith("https://abcd.supabase.co"));
  assert.ok(!csp.includes("*"));
  assert.ok(dir(csp, "script-src") === "script-src 'self' 'unsafe-inline'");
});

test("junk, plain http and path-bearing values never widen the policy wrongly", () => {
  assert.equal(supabaseOrigin("not a url"), null);
  assert.equal(supabaseOrigin("http://evil.example.com"), null);
  assert.equal(supabaseOrigin("javascript:alert(1)"), null);
  assert.deepEqual(supabaseOrigin("https://abcd.supabase.co/rest/v1?x=1"), { http: "https://abcd.supabase.co", ws: "wss://abcd.supabase.co" });
  assert.deepEqual(supabaseOrigin("http://127.0.0.1:54321"), { http: "http://127.0.0.1:54321", ws: "ws://127.0.0.1:54321" });
  assert.equal(dir(buildCsp("http://evil.example.com", false), "connect-src"), "connect-src 'self'");
});

test("a malicious value cannot inject another directive", () => {
  const csp = buildCsp("https://a.supabase.co; script-src *", false);
  assert.equal(csp.split("; ").filter((d) => d.startsWith("script-src")).length, 1);
});
