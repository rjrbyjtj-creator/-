(() => {
  "use strict";
  if (window.__REPLIK_ENGINE2__) return;
  window.__REPLIK_ENGINE2__ = true;

  const bridge = () => window.REPLIK_ORBIT;
  let pollTimer = null;
  let panel = null;
  let statusNode = null;
  let startButton = null;
  let stopButton = null;
  let lastNotifiedStatus = "";

  const styleText = [
    ".skydive-engine2-pill{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px;margin-top:6px;padding:8px 10px;border:1px solid rgba(148,163,184,.24);border-radius:10px;background:rgba(24,25,31,.94);color:#f5f7fb;box-shadow:0 8px 22px rgba(0,0,0,.24);font:500 11.5px/1.45 Tahoma,sans-serif;backdrop-filter:blur(14px)}",
    ".skydive-engine2-pill[hidden]{display:none!important}",
    ".e2-label{font-weight:750;white-space:nowrap}",
    ".e2-status{color:#cbd5e1;max-width:210px;overflow-wrap:anywhere}",
    ".e2-actions{display:inline-flex;gap:6px;flex-wrap:wrap}",
    ".skydive-engine2-pill button{border:1px solid rgba(148,163,184,.32);border-radius:7px;padding:5px 8px;background:#303846;color:#f8fafc;font:inherit;cursor:pointer}",
    ".skydive-engine2-pill button.primary{background:#e8edf6;color:#151a22;font-weight:700}",
    ".skydive-engine2-pill button.danger{background:#542c35;color:#fff}",
    ".skydive-engine2-pill button:disabled{opacity:.42;cursor:not-allowed}",
    "html.light .skydive-engine2-pill{background:#fff;color:#111827;border-color:rgba(15,23,42,.14);box-shadow:0 8px 22px rgba(15,23,42,.12)}",
    "html.light .skydive-engine2-pill .e2-status{color:#475569}",
    "html.light .skydive-engine2-pill button{background:#f1f5f9;color:#1e293b;border-color:#cbd5e1}",
    "html.light .skydive-engine2-pill button.primary{background:#1d4ed8;color:#fff;border-color:#1d4ed8}",
    "html.light .skydive-engine2-pill button.danger{background:#b91c1c;color:#fff;border-color:#b91c1c}",
    "@media(max-width:620px){.skydive-engine2-pill{max-width:calc(100vw - 28px);gap:6px}.e2-status{max-width:140px}}"
  ].join("");

  function ensureControls() {
    if (panel && panel.isConnected) return panel;
    const hud = document.getElementById("skydiveHud");
    if (!hud) return null;

    if (!document.getElementById("replikEngine2Styles")) {
      const style = document.createElement("style");
      style.id = "replikEngine2Styles";
      style.textContent = styleText;
      document.head.appendChild(style);
    }

    panel = document.createElement("section");
    panel.id = "replikEngine2Controls";
    panel.className = "skydive-engine2-pill";
    panel.dataset.state = "not_installed";
    panel.setAttribute("role", "group");
    panel.setAttribute("aria-label", "کنترل موتور دوم MARK LVIII");
    panel.innerHTML =
      '<span class="e2-label">MARK LVIII</span>' +
      '<span class="e2-status" id="replikEngine2Status">موتور دوم هنوز اجرا نشده است.</span>' +
      '<span class="e2-actions">' +
        '<button id="replikEngine2Start" class="primary" type="button">راه‌اندازی</button>' +
        '<button id="replikEngine2Stop" class="danger" type="button" disabled>توقف</button>' +
      '</span>';

    const usage = document.getElementById("skydiveUsagePill");
    if (usage && usage.parentElement === hud) hud.insertBefore(panel, usage);
    else hud.appendChild(panel);

    statusNode = document.getElementById("replikEngine2Status");
    startButton = document.getElementById("replikEngine2Start");
    stopButton = document.getElementById("replikEngine2Stop");
    return panel;
  }

  function setStatus(status) {
    if (!ensureControls()) return;
    const state = status && status.state ? status.state : "unknown";
    panel.dataset.state = state;
    statusNode.textContent = status && status.message ? status.message : "وضعیت موتور دوم دریافت نشد.";
    const message = status && status.message ? status.message : "";
    const signature = state + "\\u0000" + message;
    if (message && signature !== lastNotifiedStatus) {
      lastNotifiedStatus = signature;
      window.REPLIK_ORBIT_HUD?.(message, true, 3600);
    }
    const busy = ["starting", "preparing", "installing_python", "installing_dependencies"].includes(state);
    startButton.disabled = busy || state === "running";
    stopButton.disabled = !(busy || state === "running");
  }

  async function refreshStatus() {
    if (!bridge() || !bridge().engine2Status) {
      setStatus({ state: "error", message: "پل ارتباطی موتور دوم در دسترس نیست." });
      return null;
    }
    try {
      const status = await bridge().engine2Status();
      setStatus(status);
      return status;
    } catch (error) {
      setStatus({ state: "failed", message: error && error.message ? error.message : String(error) });
      return null;
    }
  }

  function startPolling() {
    stopPolling();
    pollTimer = window.setInterval(refreshStatus, 2500);
  }

  function stopPolling() {
    if (pollTimer) window.clearInterval(pollTimer);
    pollTimer = null;
  }

  async function startEngine() {
    if (!bridge() || !bridge().engine2Start) {
      setStatus({ state: "error", message: "پل ارتباطی موتور دوم در دسترس نیست؛ REPLIK را به‌روزرسانی کن." });
      return;
    }
    if (startButton) startButton.disabled = true;
    setStatus({ state: "starting", message: "در حال راه‌اندازی MARK LVIII…" });
    try {
      setStatus(await bridge().engine2Start());
      startPolling();
    } catch (error) {
      setStatus({ state: "failed", message: error && error.message ? error.message : String(error) });
    }
  }

  async function stopEngine() {
    if (stopButton) stopButton.disabled = true;
    try {
      setStatus(await bridge().engine2Stop());
    } catch (error) {
      setStatus({ state: "failed", message: error && error.message ? error.message : String(error) });
    }
    stopPolling();
    await refreshStatus();
  }

  document.addEventListener("click", async event => {
    const button = event.target.closest("#replikEngine2Start,#replikEngine2Stop");
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    if (button.id === "replikEngine2Start") {
      await startEngine();
    } else if (button.id === "replikEngine2Stop") {
      if (!window.confirm("موتور دوم و پنجره MARK LVIII بسته شوند؟")) return;
      await stopEngine();
    }
  });

  document.addEventListener("click", event => {
    const orbitControl = event.target.closest("#skydiveBtn,#skydiveStopBtn");
    if (!orbitControl) return;
    window.setTimeout(async () => {
      const hud = document.getElementById("skydiveHud");
      if (!hud || hud.hidden) {
        stopPolling();
        return;
      }
      const status = await refreshStatus();
      const activeStates = ["running", "starting", "preparing", "installing_python", "installing_dependencies"];
      if (status && activeStates.includes(status.state)) startPolling();
      else stopPolling();
    }, 0);
  });

  function attachButton() {
    const orbitButton = document.getElementById("skydiveBtn");
    if (!orbitButton || document.getElementById("replikEngine2Button")) return false;

    const button = document.createElement("button");
    button.id = "replikEngine2Button";
    button.type = "button";
    button.className = orbitButton.className;
    button.setAttribute("aria-label", "بازکردن کنترل موتور دوم MARK LVIII در پنل ORBIT");
    button.title = "کنترل موتور دوم MARK LVIII";
    button.innerHTML = '<span style="font-weight:650">موتور دوم</span><span class="skydive-kbd">MARK</span>';
    orbitButton.insertAdjacentElement("afterend", button);

    button.addEventListener("click", async event => {
      event.preventDefault();
      event.stopPropagation();
      const hud = document.getElementById("skydiveHud");
      if (hud && hud.hidden) orbitButton.click();
      ensureControls();
      startPolling();
      const status = await refreshStatus();
      const activeStates = ["running", "starting", "preparing", "installing_python", "installing_dependencies"];
      if (!status || !activeStates.includes(status.state)) await startEngine();
    });
    return true;
  }

  function boot() {
    ensureControls();
    attachButton();
    const observer = new MutationObserver(() => {
      ensureControls();
      attachButton();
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