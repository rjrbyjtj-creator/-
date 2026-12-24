import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

test("chat messages expose working copy, feedback, regenerate, and read-aloud actions", async () => {
  const runtime = await read("desktop/workspace/replik_runtime.js");
  assert.match(runtime, /data-msg-act="copy"/);
  assert.match(runtime, /data-msg-act="like"/);
  assert.match(runtime, /data-msg-act="dislike"/);
  assert.match(runtime, /data-msg-act="regen"/);
  assert.match(runtime, /data-msg-act="speak"/);
  assert.match(runtime, /function bindMsgActions/);
  assert.match(runtime, /speechSynthesis\?\.speak/);
  assert.match(runtime, /renderReplikMessage\(role, text, meta = \{\}\)/);
});

test("AI activity indicator follows real request and background-job progress", async () => {
  const runtime = await read("desktop/workspace/replik_runtime.js");
  assert.match(runtime, /function createAIActivity\(prompt\)/);
  assert.match(runtime, /بررسی وضعیت محیط/);
  assert.match(runtime, /ارسال درخواست به مدل/);
  assert.match(runtime, /job\.message \|\| job\.progress\?\.message/);
  assert.match(runtime, /activity\?\.finish\('پاسخ آماده شد'\)/);
  assert.match(runtime, /activity\?\.fail\('پردازش ناموفق بود'\)/);
});

test("chat polish respects reduced-motion preferences and responsive layouts", async () => {
  const html = await read("desktop/workspace/replik_workspace.html");
  const runtime = await read("desktop/workspace/replik_runtime.js");
  assert.ok(html.includes("@media (max-width: 720px)"));
  assert.ok(runtime.includes("@media(prefers-reduced-motion:reduce)"));
  assert.ok(runtime.includes("className = 'ai-activity-step'"));
  assert.ok(runtime.includes("function createAIActivity(prompt)"));
});

test("composer retains one animated voice-or-send control", async () => {
  const runtime = await read("desktop/workspace/replik_runtime.js");
  assert.match(runtime, /function syncComposerPrimaryAction\(\)/);
  assert.match(runtime, /sendIconWave\.classList\.toggle\('is-current', !hasText\)/);
  assert.match(runtime, /sendIconArrow\.classList\.toggle\('is-current', hasText\)/);
  assert.match(runtime, /composerInput\.addEventListener\('input'/);
});
