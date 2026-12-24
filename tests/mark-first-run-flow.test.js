import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import vm from "node:vm";

const ui = await readFile(new URL("../desktop/mark-embedded.js", import.meta.url), "utf8");

function section(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start, `section not found: ${startMarker}`);
  return source.slice(start, end);
}

test("embedded MARK UI parses as valid JavaScript", () => {
  assert.doesNotThrow(() => new vm.Script(ui, { filename: "mark-embedded.js" }));
});

test("opening MARK does not install dependencies or start its local service implicitly", () => {
  const activate = section(ui, "async function activateMark", 'document.addEventListener("click"');
  assert.match(activate, /openPage\(next\)/);
  assert.match(activate, /if\(startVoiceNow\)await startVoice\(\)/);
  assert.doesNotMatch(activate, /ensureService\(\)/);

  const voiceStart = section(ui, "async function startVoice()", "async function stopVoice()");
  assert.match(voiceStart, /if\(!serviceReady\)[\s\S]*?await openPage\("settings"\)/);
  assert.match(voiceStart, /وابستگی‌ها را نصب و مجوزهای لازم را تأیید کنید/);
  assert.doesNotMatch(voiceStart, /if\(!serviceReady\)await ensureService\(\)/);
});

test("runtime dependencies are prepared only by the explicit setup action", () => {
  const setupView = section(ui, "function setupRequiredView()", "async function renderPage()");
  assert.match(setupView, /data-action="start-service"/);
  assert.match(setupView, /بررسی و نصب وابستگی‌ها/);
  assert.match(setupView, /مکالمه صوتی و کنترل دسکتاپ روشن نخواهند شد/);

  const clickHandler = section(ui, "async function handleRootClick", "function handleRootInput");
  assert.match(clickHandler, /case "start-service"/);
  assert.match(clickHandler, /await ensureService\(\)/);
});

test("permission switches are drafts until the user confirms them", () => {
  const renderer = section(ui, "async function renderPermissions()", "async function renderMemory()");
  assert.match(renderer, /data-permission-toggle/);
  assert.match(renderer, /data-action="save-permissions"/);
  assert.match(renderer, /ذخیره و تأیید مجوزها/);

  const clickHandler = section(ui, "async function handleRootClick", "function handleRootInput");
  const toggleBlock = section(clickHandler, "const permissionToggle", "const settingToggle");
  assert.doesNotMatch(toggleBlock, /savePermissions\(\)/);
  assert.match(clickHandler, /case "save-permissions":await savePermissions\(\)/);

  const save = section(ui, "async function savePermissions()", "async function saveMemory(form)");
  assert.match(save, /api\("\/permissions",\{method:"PATCH"/);
  assert.match(save, /مجوزها ذخیره و تأیید شدند/);
});

test("MARK embedded layout has explicit RTL and scoped component styling", () => {
  assert.match(ui, /#replikMarkWorkspace\{[^}]*direction:rtl!important/s);
  assert.match(ui, /#replikMarkWorkspace \.mark-head,#replikMarkWorkspace \.mark-tabs,#replikMarkWorkspace \.mark-card\{[^}]*background/s);
  assert.match(ui, /#replikMarkWorkspace \.mark-grid\{[^}]*display:grid!important/s);
});
