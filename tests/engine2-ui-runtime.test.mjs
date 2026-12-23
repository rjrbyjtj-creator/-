import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../desktop/orbit-engine2.js", import.meta.url), "utf8");

class FakeElement {
  constructor(document, tagName = "div", id = "") {
    this.document = document;
    this.tagName = tagName.toUpperCase();
    this._id = "";
    this.className = "";
    this.dataset = {};
    this.style = {};
    this.attributes = {};
    this.children = [];
    this.parentElement = null;
    this.listeners = {};
    this.hidden = false;
    this.disabled = false;
    this.textContent = "";
    this._innerHTML = "";
    if (id) this.id = id;
  }
  set id(value) {
    this._id = value;
    if (value) this.document.elements.set(value, this);
  }
  get id() { return this._id; }
  set innerHTML(value) {
    this._innerHTML = String(value);
    const ids = [...this._innerHTML.matchAll(/\bid=["']([^"']+)["']/g)].map((m) => m[1]);
    for (const id of ids) {
      if (!this.document.getElementById(id)) {
        const child = new FakeElement(this.document, "span", id);
        child.parentElement = this;
        this.children.push(child);
      }
    }
  }
  get innerHTML() { return this._innerHTML; }
  get isConnected() {
    let node = this;
    while (node) {
      if (node === this.document.documentElement) return true;
      node = node.parentElement;
    }
    return false;
  }
  appendChild(child) {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }
  insertBefore(child, reference) {
    child.parentElement = this;
    const index = this.children.indexOf(reference);
    if (index < 0) this.children.push(child);
    else this.children.splice(index, 0, child);
    return child;
  }
  insertAdjacentElement(position, child) {
    if (!this.parentElement) throw new Error("Cannot insert beside a detached element");
    child.parentElement = this.parentElement;
    const index = this.parentElement.children.indexOf(this);
    this.parentElement.children.splice(position === "afterend" ? index + 1 : index, 0, child);
    return child;
  }
  addEventListener(type, callback) {
    (this.listeners[type] ||= []).push(callback);
  }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  closest(selector) {
    if (selector.includes("[data-engine-action]") && this.dataset.engineAction && this.dataset.engine) return this;
    const ids = selector.split(",").map((part) => part.trim().replace(/^#/, ""));
    return ids.includes(this.id) ? this : null;
  }
  async click() {
    if (this.id === "skydiveBtn") {
      const hud = this.document.getElementById("skydiveHud");
      if (hud) hud.hidden = false;
    }
    if (this.id === "skydiveStopBtn") {
      const hud = this.document.getElementById("skydiveHud");
      if (hud) hud.hidden = true;
    }
    const event = {
      target: this,
      defaultPrevented: false,
      propagationStopped: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.propagationStopped = true; },
    };
    for (const callback of this.listeners.click || []) await callback(event);
    if (!event.propagationStopped) {
      for (const callback of this.document.listeners.click || []) await callback(event);
    }
    return event;
  }
}

function createHarness(initialStatus = { state: "not_installed", message: "موتور دوم هنوز اجرا نشده است." }) {
  const document = {
    elements: new Map(),
    listeners: {},
    readyState: "complete",
    getElementById(id) { return this.elements.get(id) || null; },
    addEventListener(type, callback) { (this.listeners[type] ||= []).push(callback); },
    createElement(tagName) { return new FakeElement(this, tagName); },
  };
  document.documentElement = new FakeElement(document, "html");
  document.head = new FakeElement(document, "head");
  document.body = new FakeElement(document, "body");
  document.documentElement.appendChild(document.head);
  document.documentElement.appendChild(document.body);

  const hud = new FakeElement(document, "div", "skydiveHud");
  hud.hidden = true;
  const usage = new FakeElement(document, "div", "skydiveUsagePill");
  const orbitStop = new FakeElement(document, "button", "skydiveStopBtn");
  hud.appendChild(orbitStop);
  hud.appendChild(usage);
  document.body.appendChild(hud);

  const topbar = new FakeElement(document, "header", "topbar");
  const orbitButton = new FakeElement(document, "button", "skydiveBtn");
  topbar.appendChild(orbitButton);
  document.body.appendChild(topbar);

  const intervals = new Map();
  const timeouts = new Map();
  let nextTimerId = 1;
  let status = { ...initialStatus };
  let startCalls = 0;
  let stopCalls = 0;
  let statusCalls = 0;
  let confirms = 0;
  const hudNotices = [];

  const window = {
    __REPLIK_MARK_ENGINES__: false,
    REPLIK_ORBIT: {
      async engine1Status() {
        statusCalls += 1;
        return { ...status };
      },
      async engine1Start() {
        startCalls += 1;
        status = { state: "running", message: "پنجره مستقل موتور اول MARK LVIII باز شد." };
        return { ...status };
      },
      async engine1Stop() {
        stopCalls += 1;
        status = { state: "stopped", message: "موتور اول متوقف شد." };
        return { ...status };
      },
      async engine2Status() {
        statusCalls += 1;
        return { ...status };
      },
      async engine2Start() {
        startCalls += 1;
        status = { state: "running", message: "پنجره مستقل MARK LVIII باز شد." };
        return { ...status };
      },
      async engine2Stop() {
        stopCalls += 1;
        status = { state: "stopped", message: "موتور دوم متوقف شد." };
        return { ...status };
      },
    },
    REPLIK_ORBIT_HUD(message, visible, duration) {
      hudNotices.push({ message, visible, duration });
    },
    confirm() { confirms += 1; return true; },
    setInterval(callback) {
      const id = nextTimerId++;
      intervals.set(id, callback);
      return id;
    },
    clearInterval(id) { intervals.delete(id); },
    setTimeout(callback) {
      const id = nextTimerId++;
      timeouts.set(id, callback);
      return id;
    },
    clearTimeout(id) { timeouts.delete(id); },
    addEventListener() {},
  };
  class FakeMutationObserver {
    constructor(callback) { this.callback = callback; this.disconnected = false; }
    observe() {}
    disconnect() { this.disconnected = true; }
  }
  vm.runInNewContext(source, { window, document, MutationObserver: FakeMutationObserver });

  return {
    document, window, hud, usage, orbitButton, topbar, intervals, timeouts, hudNotices,
    get startCalls() { return startCalls; },
    get stopCalls() { return stopCalls; },
    get statusCalls() { return statusCalls; },
    get confirms() { return confirms; },
    setStatus(next) { status = { ...next }; },
  };
}

test("MARK LVIII controls are mounted inside the existing hidden ORBIT HUD", () => {
  const h = createHarness();
  const controls = h.document.getElementById("replikMarkEnginesControls");
  assert.ok(controls, "engine controls should be created during page boot");
  assert.equal(controls.parentElement, h.hud);
  assert.ok(h.hud.children.indexOf(controls) < h.hud.children.indexOf(h.usage));
  assert.equal(h.document.getElementById("replikEngine2Button")?.parentElement, h.topbar);
  assert.equal(h.hud.hidden, true, "boot must not open ORBIT without user action");
  assert.match(h.document.getElementById("replikMarkEnginesStyles").textContent, /html\.light \.replik-engines-controls/);
});

test("HUD start button starts MARK once, updates controls, and status polling reflects the native state", async () => {
  const h = createHarness();
  h.hud.hidden = false;
  const start = h.document.getElementById("replikEngine2Start");
  const stop = h.document.getElementById("replikEngine2Stop");

  await start.click();
  assert.equal(h.startCalls, 1);
  assert.equal(start.disabled, true);
  assert.equal(stop.disabled, false);
  assert.equal(h.document.getElementById("replikMarkEnginesControls").dataset.state, "running");
  assert.equal(h.intervals.size, 1, "polling should begin only after successful native launch");
  assert.ok(h.hudNotices.some((notice) => notice.message.includes("MARK LVIII")));

  const poll = [...h.intervals.values()][0];
  await poll();
  assert.equal(h.document.getElementById("replikEngine2Status").textContent, "پنجره مستقل MARK LVIII باز شد.");
});

test("stop button confirms, stops the native process, refreshes state, and clears polling", async () => {
  const h = createHarness({ state: "running", message: "در حال اجرا" });
  h.hud.hidden = false;
  const stop = h.document.getElementById("replikEngine2Stop");
  await stop.click();
  assert.equal(h.confirms, 1);
  assert.equal(h.stopCalls, 1);
  assert.equal(h.document.getElementById("replikMarkEnginesControls").dataset.state, "stopped");
  assert.equal(h.document.getElementById("replikEngine2Start").disabled, false);
  assert.equal(stop.disabled, true);
  assert.equal(h.intervals.size, 0);
});

test("toolbar shortcut opens the shared ORBIT HUD and does not launch a duplicate already-running engine", async () => {
  const h = createHarness({ state: "running", message: "MARK is running" });
  const button = h.document.getElementById("replikEngine2Button");
  await button.click();
  assert.equal(h.hud.hidden, false);
  assert.equal(h.startCalls, 0, "an already-running process must not be spawned a second time");
  assert.equal(h.document.getElementById("replikMarkEnginesControls").parentElement, h.hud);
  assert.ok(h.statusCalls >= 1);
});

test("failed launch re-enables retry and never enables the stop control", async () => {
  const h = createHarness();
  h.hud.hidden = false;
  h.window.REPLIK_ORBIT.engine2Start = async () => {
    throw new Error("simulated spawn failure");
  };
  await h.document.getElementById("replikEngine2Start").click();
  assert.equal(h.document.getElementById("replikMarkEnginesControls").dataset.state, "failed");
  assert.equal(h.document.getElementById("replikEngine2Start").disabled, false);
  assert.equal(h.document.getElementById("replikEngine2Stop").disabled, true);
  assert.match(h.document.getElementById("replikEngine2Status").textContent, /simulated spawn failure/);
});

test("shared HUD visibility stops status polling when ORBIT is closed", async () => {
  const h = createHarness({ state: "running", message: "MARK is running" });
  h.hud.hidden = false;
  await h.document.getElementById("replikEngine2Button").click();
  assert.equal(h.intervals.size, 1);
  h.hud.hidden = true;
  await h.document.getElementById("skydiveStopBtn").click();
  // The actual page toggles the HUD before the delegated listener checks it.
  for (const callback of h.timeouts.values()) await callback();
  assert.equal(h.intervals.size, 0);
});
