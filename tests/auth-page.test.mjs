import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const authPath = path.resolve("frontend-source", "auth.html");
const hasFrontendCheckout = existsSync(authPath);

test("REPLIK auth page uses the supplied Codex visual design without replacing real auth flows", {
  skip: !hasFrontendCheckout
}, () => {
  const html = readFileSync(authPath, "utf8");

  for (const id of [
    "panel-login", "panel-register", "login-user", "login-pass",
    "reg-name", "reg-email", "reg-pass", "remember-me",
    "replikThemeBtn", "replikThemeLabel", "toRegister", "toLogin"
  ]) {
    assert.match(html, new RegExp('id="' + id + '"'), "missing auth element: " + id);
  }

  assert.match(html, /<form[^>]*id="loginForm"/);
  assert.match(html, /<form[^>]*id="registerForm"/);
  assert.match(html, /replik_workspace_prefs_v2/);
  assert.match(html, /classList\.toggle\('light'/);
  assert.match(html, /classList\.toggle\('dark'/);

  for (const route of [
    "/auth/login",
    "/auth/register/send-code",
    "/auth/register/verify",
    "/auth/login/send-code",
    "/auth/login/verify-code",
    "/auth/forgot-password/send-code",
    "/auth/forgot-password/verify-code",
    "/auth/forgot-password/reset"
  ]) {
    assert.ok(html.includes(route), "missing existing authentication endpoint: " + route);
  }

  assert.match(html, /location\.href\s*=\s*'\/Madar-F\/ai\/'/);
  assert.doesNotMatch(html, /workspaceNavLink|workspaceNavLink\.click\(\)/);
  assert.doesNotMatch(html, /codex-workspace|codex-home/i);

  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  assert.deepEqual([...new Set(duplicates)], [], "auth page must not contain duplicate IDs");
  assert.equal((html.match(/<style\b/gi) || []).length, 1, "auth page should contain one clean stylesheet");
});
