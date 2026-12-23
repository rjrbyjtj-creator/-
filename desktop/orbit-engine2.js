(() => {
  "use strict";
  if (window.__REPLIK_MARK_ENGINES__) return;
  window.__REPLIK_MARK_ENGINES__ = true;

  const bridge = () => window.REPLIK_ORBIT;
  const engines = [
    { id: "engine1", label: "موتور اول", buttonId: "replikEngine1Button", startId: "replikEngine1Start", stopId: "replikEngine1Stop", statusId: "replikEngine1Status", api: "engine1" },
    { id: "engine2", label: "موتور دوم", buttonId: "replikEngine2Button", startId: "replikEngine2Start", stopId: "replikEngine2Stop", statusId: "replikEngine2Status", api: "engine2" }
  ];
  const ACTIVE = new Set(["starting", "preparing", "installing_python", "installing_dependencies", "running"]);
  const signatures = new Map();
  let pollTimer = null;
  let controls = null;

  const styles = [
    ".replik-engines-controls{display:grid;grid-template-columns:1fr;gap:7px;margin-top:7px;padding:8px;border:1px solid rgba(148,163,184,.24);border-radius:12px;background:rgba(24,25,31,.94);color:#f5f7fb;box-shadow:0 8px 22px rgba(0,0,0,.24);font:500 11.5px/1.45 Tahoma,sans-serif;backdrop-filter:blur(14px)}",
    ".replik-engines-controls[hidden]{display:none!important}",
    ".replik-engine-row{display:grid;grid-template-columns:minmax(66px,auto) minmax(100px,1fr) auto;align-items:center;gap:8px;padding:5px 3px}",
    ".replik-engine-label{font-weight:750;white-space:nowrap}",
    ".replik-engine-status{color:#cbd5e1;overflow-wrap:anywhere;min-width:0}",
    ".replik-engine-actions{display:inline-flex;gap:6px;flex-wrap:wrap}",
    ".replik-engines-controls button{border:1px solid rgba(148,163,184,.32);border-radius:7px;padding:5px 8px;background:#303846;color:#f8fafc;font:inherit;cursor:pointer}",
    ".replik-engines-controls button.primary{background:#e8edf6;color:#151a22;font-weight:700}",
    ".replik-engines-controls button.danger{background:#542c35;color:#fff}",
    ".replik-engines-controls button:disabled{opacity:.42;cursor:not-allowed}",
    "html.light .replik-engines-controls{background:#fff;color:#111827;border-color:rgba(15,23,42,.14);box-shadow:0 8px 22px rgba(15,23,42,.12)}",
    "html.light .replik-engine-status{color:#475569}",
    "html.light .replik-engines-controls button{background:#f1f5f9;color:#1e293b;border-color:#cbd5e1}",
    "html.light .replik-engines-controls button.primary{background:#1d4ed8;color:#fff;border-color:#1d4ed8}",
    "html.light .replik-engines-controls button.danger{background:#b91c1c;color:#fff;border-color:#b91c1c}",
    "@media(max-width:620px){.replik-engine-row{grid-template-columns:1fr;gap:5px}.replik-engine-status{max-width:100%}.replik-engine-actions{justify-content:flex-start}}"
  ].join("");

  function ensureControls() {
    if (controls && controls.isConnected) return controls;
    const hud = document.getElementById("skydiveHud");
    if (!hud) return null;

    if (!document.getElementById("replikMarkEnginesStyles")) {
      const style = document.createElement("style");
      style.id = "replikMarkEnginesStyles";
      style.textContent = styles;
      document.head.appendChild(style);
    }

    controls = document.createElement("section");
    controls.id = "replikMarkEnginesControls";
    controls.className = "replik-engines-controls";
    controls.setAttribute("role", "group");
    controls.setAttribute("aria-label", "کنترل مستقل دو موتور MARK LVIII");

    for (const engine of engines) {
      const row = document.createElement("div");
      row.className = "replik-engine-row";
      row.dataset.engine = engine.id;

      const label = document.createElement("span");
      label.className = "replik-engine-label";
      label.textContent = engine.label;

      const status = document.createElement("span");
      status.className = "replik-engine-status";
      status.id = engine.statusId;
      status.textContent = "این موتور هنوز اجرا نشده است.";

      const actions = document.createElement("span");
      actions.className = "replik-engine-actions";

      const start = document.createElement("button");
      start.id = engine.startId;
      start.className = "primary";
      start.type = "button";
      start.dataset.engineAction = "start";
      start.dataset.engine = engine.id;
      start.textContent = "راه‌اندازی";

      const stop = document.createElement("button");
      stop.id = engine.stopId;
      stop.className = "danger";
      stop.type = "button";
      stop.dataset.engineAction = "stop";
      stop.dataset.engine = engine.id;
      stop.textContent = "توقف";
      stop.disabled = true;

      actions.appendChild(start);
      actions.appendChild(stop);
      row.appendChild(label);
      row.appendChild(status);
      row.appendChild(actions);
      controls.appendChild(row);
    }

    const usage = document.getElementById("skydiveUsagePill");
    if (usage && usage.parentElement === hud) hud.insertBefore(controls, usage);
    else hud.appendChild(controls);
    return controls;
  }

  function setStatus(engine, status) {
    if (!ensureControls()) return;
    const state = status && status.state ? status.state : "unknown";
    const message = status && status.message ? status.message : "وضعیت موتور دریافت نشد.";
    const statusNode = document.getElementById(engine.statusId);
    const startButton = document.getElementById(engine.startId);
    const stopButton = document.getElementById(engine.stopId);
    if (!statusNode || !startButton || !stopButton) return;

    statusNode.textContent = message;
    statusNode.title = message;
    statusNode.dataset.state = state;
    controls.dataset[engine.id + "State"] = state;
    if (engine.id === "engine2") controls.dataset.state = state;

    const signature = state + "\u0000" + message;
    if (message && signatures.get(engine.id) !== signature) {
      signatures.set(engine.id, signature);
      window.REPLIK_ORBIT_HUD?.(engine.label + ": " + message, true, 3600);
    }

    const busy = ACTIVE.has(state);
    startButton.disabled = busy;
    stopButton.disabled = !busy;
  }

  async function refreshEngine(engine) {
    const method = bridge()?.[engine.api + "Status"];
    if (typeof method !== "function") {
      const status = { state: "failed", message: "پل ارتباطی " + engine.label + " در دسترس نیست." };
      setStatus(engine, status);
      return null;
    }
    try {
      const status = await method.call(bridge());
      setStatus(engine, status);
      return status;
    } catch (error) {
      const status = { state: "failed", message: error && error.message ? error.message : String(error) };
      setStatus(engine, status);
      return null;
    }
  }

  async function refreshAll() {
    return Promise.all(engines.map(refreshEngine));
  }

  function startPolling() {
    stopPolling();
    pollTimer = window.setInterval(refreshAll, 2500);
  }

  function stopPolling() {
    if (pollTimer) window.clearInterval(pollTimer);
    pollTimer = null;
  }

  async function startEngine(engine) {
    const method = bridge()?.[engine.api + "Start"];
    if (typeof method !== "function") {
      setStatus(engine, { state: "failed", message: "راه‌انداز " + engine.label + " در دسترس نیست." });
      return;
    }
    const startButton = document.getElementById(engine.startId);
    if (startButton) startButton.disabled = true;
    setStatus(engine, { state: "starting", message: "در حال راه‌اندازی " + engine.label + " MARK LVIII…" });
    try {
      setStatus(engine, await method.call(bridge()));
      startPolling();
    } catch (error) {
      setStatus(engine, { state: "failed", message: error && error.message ? error.message : String(error) });
    }
  }

  async function stopEngine(engine) {
    const method = bridge()?.[engine.api + "Stop"];
    if (typeof method !== "function") {
      setStatus(engine, { state: "failed", message: "توقف " + engine.label + " در دسترس نیست." });
      return;
    }
    const stopButton = document.getElementById(engine.stopId);
    if (stopButton) stopButton.disabled = true;
    try {
      setStatus(engine, await method.call(bridge()));
    } catch (error) {
      setStatus(engine, { state: "failed", message: error && error.message ? error.message : String(error) });
    }
    const statuses = await refreshAll();
    if (!statuses.some(status => status && ACTIVE.has(status.state))) stopPolling();
  }

  function attachButton(engine, afterButton) {
    if (document.getElementById(engine.buttonId)) return;
    const orbitButton = document.getElementById("skydiveBtn");
    if (!orbitButton) return;

    const button = document.createElement("button");
    button.id = engine.buttonId;
    button.type = "button";
    button.className = orbitButton.className;
    button.setAttribute("aria-label", "راه‌اندازی " + engine.label + " MARK LVIII");
    button.title = "کنترل مستقل " + engine.label + " MARK LVIII";
    button.innerHTML = '<span style="font-weight:650">' + engine.label + '</span><span class="skydive-kbd">MARK</span>';
    (afterButton || orbitButton).insertAdjacentElement("afterend", button);

    button.addEventListener("click", async event => {
      event.preventDefault();
      event.stopPropagation();
      const hud = document.getElementById("skydiveHud");
      if (hud && hud.hidden) orbitButton.click();
      ensureControls();
      startPolling();
      const status = await refreshEngine(engine);
      if (!status || !ACTIVE.has(status.state)) await startEngine(engine);
    });
  }

  document.addEventListener("click", async event => {
    const eventTarget = event.target;
    const target = eventTarget && typeof eventTarget.closest === "function"
      ? eventTarget.closest("[data-engine-action][data-engine]")
      : null;
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    const engine = engines.find(item => item.id === target.dataset.engine);
    if (!engine) return;
    if (target.dataset.engineAction === "start") {
      await startEngine(engine);
    } else if (target.dataset.engineAction === "stop") {
      if (!window.confirm("پنجره " + engine.label + " MARK LVIII بسته شود؟")) return;
      await stopEngine(engine);
    }
  });

  document.addEventListener("click", event => {
    const eventTarget = event.target;
    const orbitControl = eventTarget && typeof eventTarget.closest === "function"
      ? eventTarget.closest("#skydiveBtn,#skydiveStopBtn")
      : null;
    if (!orbitControl) return;
    window.setTimeout(async () => {
      const hud = document.getElementById("skydiveHud");
      if (!hud || hud.hidden) {
        stopPolling();
        return;
      }
      const statuses = await refreshAll();
      if (statuses.some(status => status && ACTIVE.has(status.state))) startPolling();
      else stopPolling();
    }, 0);
  });

  function boot() {
    ensureControls();
    attachButton(engines[0]);
    attachButton(engines[1], document.getElementById(engines[0].buttonId) || document.getElementById("skydiveBtn"));
    const observer = new MutationObserver(() => {
      ensureControls();
      attachButton(engines[0]);
      attachButton(engines[1], document.getElementById(engines[0].buttonId) || document.getElementById("skydiveBtn"));
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    window.setTimeout(() => observer.disconnect(), 120000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
  window.addEventListener("beforeunload", stopPolling);
})();