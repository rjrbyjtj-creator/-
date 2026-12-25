import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const workspacePath = new URL("../desktop/workspace/replik_workspace.html", import.meta.url);
const preparePath = new URL("../scripts/prepare-frontend.mjs", import.meta.url);
const bridgePath = new URL("../desktop/orbit-bridge.js", import.meta.url);
const markPath = new URL("../desktop/mark-embedded.js", import.meta.url);
const injectorPath = new URL("../scripts/desktop-script-injection.mjs", import.meta.url);

test("desktop workspace mirrors the new website page and its original layout", async () => {
  const html = await readFile(workspacePath, "utf8");
  for (const marker of [
    '<!DOCTYPE html>',
    'id="mainArea"',
    'class="center-stage"',
    'class="nav-list"',
    'id="composerInput"',
    'id="modelDropdown"',
    'id="settingsModal"',
    'id="skydiveHud"',
    'id="skydiveBtn"',
    'id="skydiveStopBtn"',
    'const MADAR_BACKEND =',
    'https://madar-jmy5.onrender.com/api'
  ]) {
    assert.ok(html.includes(marker), "new desktop workspace is missing " + marker);
  }
  assert.match(html, /Newsreader/);
  assert.match(html, /Vazirmatn/);
  assert.match(html, /#d97757/i);
  assert.match(html, /\/ai\/chat/);
  assert.match(html, /\/ai\/conversations/);
});

test("the new workspace uses the existing authenticated REPLIK backend", async () => {
  const html = await readFile(workspacePath, "utf8");
  assert.match(html, /localStorage\.getItem\('replik_token'\)/);
  assert.match(html, /sessionStorage\.getItem\('replik_token'\)/);
  assert.match(html, /headers\['Authorization'\]\s*=\s*'Bearer '\s*\+\s*token/);
  assert.match(html, /apiFetch\('\/users\/me'\)/);
  assert.match(html, /apiFetch\('\/ai\/conversations'/);
  assert.match(html, /apiFetch\('\/ai\/chat'/);
  assert.match(html, /clearAuthToken/);
});

test("desktop packaging uses the supplied page as the sole main workspace and redirects login to it", async () => {
  const prepare = await readFile(preparePath, "utf8");
  assert.match(prepare, /const desktopChatSource = path\.join\(dist, "ai", "codex_workspace_settings \(2\)\.html"\)/);
  assert.match(prepare, /const desktopChatPage = path\.join\(dist, "ai", "index\.html"\)/);
  assert.match(prepare, /writeFile\(desktopChatPage, windowsWorkspaceContent/);
  assert.match(prepare, /location\.href = "\/ai\/index\.html"/);
  assert.match(prepare, /nativeMarkMountPoints/);
  assert.match(prepare, /const MADAR_BACKEND/);
  assert.doesNotMatch(prepare, /runtimeScriptPath|brotliDecompressSync|submittedDesign/);
});

test("native MARK and ORBIT remain wired to the new page without the old workspace runtime", async () => {
  const html = await readFile(workspacePath, "utf8");
  const mark = await readFile(markPath, "utf8");
  const bridge = await readFile(bridgePath, "utf8");
  const injector = await readFile(injectorPath, "utf8");
  const prepare = await readFile(preparePath, "utf8");
  assert.match(mark, /querySelector\("\.center-stage"\)/);
  assert.match(mark, /getElementById\("mainArea"\)/);
  assert.match(mark, /querySelector\("\.nav-list"\)/);
  assert.match(bridge, /markStart/);
  assert.match(bridge, /markStatus/);
  assert.match(bridge, /markStop/);
  assert.match(injector, /orbit-bridge\.js/);
  assert.match(injector, /desktop-updater\.js/);
  assert.match(injector, /mark-embedded\.js/);
  assert.match(prepare, /desktopWorkspaceMirror/);
  assert.ok(html.includes('id="skydiveHud"'));
});

test("the new workspace inline JavaScript is syntactically valid", async () => {
  const html = await readFile(workspacePath, "utf8");
  const scriptStart = html.lastIndexOf("<script");
  const scriptEnd = html.lastIndexOf("</script>");
  assert.ok(scriptStart >= 0 && scriptEnd > scriptStart, "workspace inline script should exist");
  const bodyStart = html.indexOf(">", scriptStart) + 1;
  const source = html.slice(bodyStart, scriptEnd);
  new vm.Script(source, { filename: "replik-new-workspace.js" });
});
