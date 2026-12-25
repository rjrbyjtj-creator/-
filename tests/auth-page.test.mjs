import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const frontend = path.resolve("frontend-source");
const authPath = path.join(frontend, "auth.html");
const authScriptPath = path.join(frontend, "js", "auth-page.js");
const configPath = path.join(frontend, "js", "config.js");
const hasFrontendCheckout = existsSync(authPath) && existsSync(authScriptPath) && existsSync(configPath);

test("REPLIK authentication keeps the current site login and registration flows", {
  skip: !hasFrontendCheckout
}, () => {
  const html = readFileSync(authPath, "utf8");
  const authScript = readFileSync(authScriptPath, "utf8");
  const config = readFileSync(configPath, "utf8");

  for (const id of [
    "panel-login", "panel-register", "login-user", "login-pass",
    "reg-name", "reg-email", "reg-pass", "remember-me",
    "codexThemeBtn", "codexThemeLabel", "toRegister", "toLogin"
  ]) {
    assert.match(html, new RegExp('id="' + id + '"'), "missing auth element: " + id);
  }

  assert.match(html, /<form[^>]*id="loginForm"/);
  assert.match(html, /<form[^>]*id="registerForm"/);
  assert.match(html, /codex_workspace_prefs_v1/);
  assert.match(html, /classList\.toggle\('light'/);
  assert.match(html, /classList\.toggle\('dark'/);
  assert.match(authScript, /Auth\.save\(data\.token, remember\(\)\)/);
  assert.match(authScript, /location\.href\s*=\s*'\/Madar-F\/ai\/codex_workspace_settings%20\(2\)\.html'/);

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
    assert.ok(authScript.includes(route) || config.includes(route), "missing existing authentication endpoint: " + route);
  }

  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  assert.deepEqual([...new Set(duplicates)], [], "auth page must not contain duplicate IDs");
  assert.equal((html.match(/<style\b/gi) || []).length, 1, "auth page should contain one clean stylesheet");
});
