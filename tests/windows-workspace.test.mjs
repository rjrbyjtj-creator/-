import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const workspacePath = new URL("../desktop/workspace/codex_workspace_settings.html", import.meta.url);
const preparePath = new URL("../scripts/prepare-frontend.mjs", import.meta.url);

test("Windows workspace main script is syntactically valid", async () => {
  const html = await readFile(workspacePath, "utf8");
  const marker = "<script>" + String.fromCharCode(10) + "    (function () {";
  const start = html.indexOf(marker);
  const end = html.indexOf("</script>", start);
  assert.ok(start >= 0 && end > start, "main workspace script should exist");
  const source = html.slice(start + marker.length, end);
  assert.doesNotThrow(() => new vm.Script(source, { filename: "windows-workspace.js" }));
});

test("Windows desktop build installs the supplied design and local Skydive image", async () => {
  const html = await readFile(workspacePath, "utf8");
  const prepare = await readFile(preparePath, "utf8");
  assert.match(html, /data-theme-lock/);
  assert.match(html, /\.\/skydive-logo\.webp/);
  assert.match(prepare, /path\.join\(dist, "ai", "index\.html"\)/);
  assert.match(prepare, /path\.join\(dist, "ai", "skydive-logo\.webp"\)/);
});

test("Windows workspace sends text to the authenticated REPLIK chat API", async () => {
  const html = await readFile(workspacePath, "utf8");
  const start = html.indexOf("async function sendMessage()");
  const end = html.indexOf("el('sendBtn').addEventListener", start);
  assert.ok(start >= 0 && end > start, "live send handler should exist");
  const handler = html.slice(start, end);
  assert.match(handler, /base \+ '\/ai\/chat'/);
  assert.match(handler, /Auth\.headers\(\)/);
  assert.doesNotMatch(handler, /buildSampleReply/);
});
