import test from "node:test";
import assert from "node:assert/strict";
import { getSafeRedirectPath } from "../src/lib/auth-redirect.ts";

test("preserves a valid internal destination and its query string", () => {
  assert.equal(getSafeRedirectPath("/workspace/new?ref=ABC"), "/workspace/new?ref=ABC");
});

test("uses the default destination when no redirect is supplied", () => {
  assert.equal(getSafeRedirectPath(null), "/workspace");
});

test("rejects absolute and protocol-relative external destinations", () => {
  assert.equal(getSafeRedirectPath("https://attacker.example"), "/workspace");
  assert.equal(getSafeRedirectPath("//attacker.example/path"), "/workspace");
});

test("rejects backslash and control-character redirect tricks", () => {
  assert.equal(getSafeRedirectPath("/\\attacker.example"), "/workspace");
  assert.equal(getSafeRedirectPath("/safe\u0000path"), "/workspace");
});
