import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const frontendRoot = path.resolve("frontend-source");
const authPath = path.join(frontendRoot, "auth.html");
const authScriptPath = path.join(frontendRoot, "js", "auth-page.js");
const hasFrontendCheckout = existsSync(authPath) && existsSync(authScriptPath);

test("REPLIK auth page preserves the supplied Codex design and real authentication flows", {
  skip: !hasFrontendCheckout
}, () => {
  const html = readFileSync(authPath, "utf8");
  const script = readFileSync(authScriptPath, "utf8");

  for (const id of [
    "panel-login", "panel-register", "login-user", "login-pass",
    "reg-name", "reg-email", "reg-pass", "remember-me",
    "codexThemeBtn", "codexThemeLabel", "toRegister", "toLogin"
  ]) {
    assert.match(html, new RegExp('id="' + id + '"'), "missing auth element: " + id);
  }

  assert.match(html, /<form[^>]*id="loginForm"/);
  assert.match(html, /<form[^>]*id="registerForm"/);
  assert.match(html, /id="replik-auth-refresh"/);
  assert.match(html, /<script src="js\/auth-page\.js"><\/script>/);
  assert.match(script, /PREFS_KEY = 'codex_workspace_prefs_v1'/);
  assert.match(script, /classList\.toggle\('light'/);
  assert.match(script, /classList\.toggle\('dark'/);
  assert.match(script, /loginForm\.addEventListener\('submit'/);
  assert.match(script, /registerForm\.addEventListener\('submit'/);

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
    assert.ok(script.includes(route), "missing existing authentication endpoint: " + route);
  }

  assert.match(script, /location\.href\s*=\s*['"]ai\/codex_workspace_settings%20\(2\)\.html['"]/);
  assert.doesNotMatch(script, /workspaceNavLink\.click\(\)/);

  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  assert.deepEqual([...new Set(duplicates)], [], "auth page must not contain duplicate IDs");
});
