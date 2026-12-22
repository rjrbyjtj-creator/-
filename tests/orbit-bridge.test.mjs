import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../desktop/orbit-bridge.js", import.meta.url), "utf8");

function loadBridge(nativeInvoke) {
  const window = {};
  if (nativeInvoke) window.__TAURI__ = { core: { invoke: nativeInvoke } };
  vm.runInNewContext(source, { window, Promise, Set, TypeError });
  return window.REPLIK_ORBIT;
}

test("exposes a frozen adapter and maps status to the native command", async () => {
  const calls = [];
  const api = loadBridge((...args) => {
    calls.push(args);
    return Promise.resolve({ session_active: false, enabled: false, screen_preview: false, pointer_control: false });
  });
  assert.equal(Object.isFrozen(api), true);
  const status = await api.getStatus();
  assert.equal(status.enabled, false);
  await api.getScreenBounds();
  assert.deepEqual(calls[0], ["orbit_get_status", undefined]);
  assert.deepEqual(calls[1], ["orbit_get_screen_bounds", undefined]);
});

test("starts an explicit session without implicitly enabling a capability", async () => {
  const calls = [];
  const api = loadBridge((...args) => {
    calls.push(args);
    return Promise.resolve({ session_active: true, enabled: false });
  });
  const status = await api.startSession();
  assert.equal(status.session_active, true);
  assert.equal(status.enabled, false);
  assert.deepEqual(calls, [["orbit_start_session", undefined]]);
});

test("accepts only known capabilities and boolean values", async () => {
  const api = loadBridge(() => Promise.resolve({}));
  await assert.rejects(api.setPermission("unknown", true), /معتبر نیست/);
  await assert.rejects(api.setPermission("pointer_control", "yes"), /باید روشن یا خاموش باشد/);
});

test("forwards valid permission changes and emergency stop", async () => {
  const calls = [];
  const api = loadBridge((...args) => {
    calls.push(args);
    return Promise.resolve({});
  });
  await api.setPermission("screen_preview", true);
  await api.setPermission("app_control", true);
  await api.setPermission("browser_control", true);
  await api.setPermission("microphone_control", true);
  await api.openApp("chrome");
  await api.googleSearch("hello world");
  await api.startBrowser();
  await api.browserTabs();
  await api.browserNavigate("tab-123", "https://web.telegram.org/");
  await api.browserInspect("tab-123");
  await api.browserFillTextbox("tab-123", 2, "سلام");
  await api.browserClickControl("tab-123", 1, "ارسال", "گیرنده: سارا | متن پیام: سلام");
  await api.openUrl("https://example.com");
  await api.setPointerResumeDelay(2200);
  await api.noteHumanInput();
  await api.resumePointerIfIdle();
  await api.stopAll();
  assert.equal(JSON.stringify(calls), JSON.stringify([
    ["orbit_set_permission", { capability: "screen_preview", enabled: true }],
    ["orbit_set_permission", { capability: "app_control", enabled: true }],
    ["orbit_set_permission", { capability: "browser_control", enabled: true }],
    ["orbit_set_permission", { capability: "microphone_control", enabled: true }],
    ["orbit_open_app", { appId: "chrome" }],
    ["orbit_google_search", { query: "hello world" }],
    ["orbit_browser_start", undefined],
    ["orbit_browser_tabs", undefined],
    ["orbit_browser_navigate", { targetId: "tab-123", url: "https://web.telegram.org/" }],
    ["orbit_browser_inspect", { targetId: "tab-123" }],
    ["orbit_browser_fill_textbox", { targetId: "tab-123", index: 2, text: "سلام" }],
    ["orbit_browser_click_control", { targetId: "tab-123", index: 1, label: "ارسال", confirmation: "گیرنده: سارا | متن پیام: سلام" }],
    ["orbit_open_url", { url: "https://example.com" }],
    ["orbit_set_pointer_resume_delay", { delayMs: 2200 }],
    ["orbit_note_human_input", undefined],
    ["orbit_resume_pointer_if_idle", undefined],
    ["orbit_stop_all", undefined]
  ]));
});

test("fails closed in a normal browser without the Tauri runtime", async () => {
  const api = loadBridge(null);
  await assert.rejects(api.getStatus(), /فقط در نسخه دسکتاپ/);
  await assert.rejects(api.startSession(), /فقط در نسخه دسکتاپ/);
  await assert.rejects(api.setPermission("microphone_control", true), /فقط در نسخه دسکتاپ/);
  await assert.rejects(api.setPointerResumeDelay(2200), /فقط در نسخه دسکتاپ/);
  await assert.rejects(api.noteHumanInput(), /فقط در نسخه دسکتاپ/);
  await assert.rejects(api.resumePointerIfIdle(), /فقط در نسخه دسکتاپ/);
  await assert.rejects(api.stopAll(), /فقط در نسخه دسکتاپ/);
});

test("injects the ORBIT bridge synchronously before inline application scripts", async () => {
  const { injectDesktopScripts } = await import("../scripts/desktop-script-injection.mjs");
  const html = "<html><head></head><body><script>window.bridgeReady = !!window.REPLIK_ORBIT;</script></body></html>";
  const prepared = injectDesktopScripts(html);
  assert.ok(prepared.indexOf('<script src="/orbit-bridge.js"></script>') < prepared.indexOf("<script>window.bridgeReady"));
  assert.ok(!prepared.includes('<script defer src="/orbit-bridge.js"></script>'));
});

test("validates the pointer resume delay before invoking native code", async () => {
  const api = loadBridge(() => Promise.resolve({}));
  await assert.rejects(api.setPointerResumeDelay(250), /بین ۵۰۰ تا ۵۰۰۰/);
  await assert.rejects(api.setPointerResumeDelay(6000), /بین ۵۰۰ تا ۵۰۰۰/);
  await assert.rejects(api.setPointerResumeDelay(1500.5), /بین ۵۰۰ تا ۵۰۰۰/);
});


test("exposes bounded pointer actions through the native bridge", async () => {
  const calls = [];
  const api = loadBridge((command, args) => {
    calls.push([command, args]);
    return Promise.resolve({});
  });
  await api.movePointer(120, 240);
  await api.movePointerRelative(500, 250);
  await api.clickPrimary();
  assert.equal(JSON.stringify(calls), JSON.stringify([
    ["orbit_pointer_move", { x: 120, y: 240 }],
    ["orbit_pointer_move_relative", { x: 500, y: 250 }],
    ["orbit_pointer_click", undefined]
  ]));
  await assert.rejects(api.movePointer("120", 240), /مختصات/);
  await assert.rejects(api.movePointerRelative(-1, 1000), /مختصات نسبی/);
  await assert.rejects(api.movePointerRelative(1001, 1000), /مختصات نسبی/);
  await assert.rejects(api.browserNavigate("bad id", "https://example.com"), /شناسه تب/);
  await assert.rejects(api.browserNavigate("tab-1", "javascript:alert(1)"), /نشانی وب/);
  await assert.rejects(api.browserFillTextbox("tab-1", 60, "x"), /شماره کادر/);
  await assert.rejects(api.browserClickControl("tab-1", 60, "ارسال", "گیرنده: سارا | متن پیام: سلام"), /شماره دکمه/);
  await assert.rejects(api.browserClickControl("tab-1", 1, "ارسال", "کوتاه"), /خلاصه تأیید/);
});
