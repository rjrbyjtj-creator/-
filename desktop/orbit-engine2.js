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
    "#replikEngine2Button{margin-inline-start:8px}",
    "#replikEngine2Panel{position:fixed;z-index:99991;top:68px;right:22px;width:min(370px,calc(100vw - 32px));padding:16px;border:1px solid rgba(145,170,205,.28);border-radius:18px;background:rgba(18,22,30,.97);color:#f5f7fb;box-shadow:0 18px 55px rgba(0,0,0,.42);font:13px/1.7 Tahoma,sans-serif;backdrop-filter:blur(18px)}",
    "#replikEngine2Panel[hidden]{display:none!important}",
    "#replikEngine2Panel .e2-head{display:flex;align-items:center;gap:10px;margin-bottom:10px}",
    "#replikEngine2Panel .e2-dot{width:9px;height:9px;border-radius:50%;background:#8a93a3}",
    "#replikEngine2Panel[data-state=running] .e2-dot{background:#45d49a}",
    "#replikEngine2Panel[data-state=starting] .e2-dot,#replikEngine2Panel[data-state=installing_dependencies] .e2-dot,#replikEngine2Panel[data-state=preparing] .e2-dot{background:#58a6ff}",
    "#replikEngine2Panel .e2-title{font-weight:700;font-size:14px}",
    "#replikEngine2Panel .e2-sub{font-size:12px;color:#aeb8c8}",
    "#replikEngine2Panel .e2-message{margin:12px 0;padding:11px 12px;border-radius:12px;background:rgba(255,255,255,.055);min-height:48px}",
    "#replikEngine2Panel .e2-actions{display:flex;flex-wrap:wrap;gap:8px}",
    "#replikEngine2Panel button{border:1px solid rgba(170,190,220,.22);border-radius:10px;padding:8px 11px;background:#252d3b;color:#f7f9fc;font:inherit;cursor:pointer}",
    "#replikEngine2Panel button.primary{background:#e8edf6;color:#151a22;font-weight:700}",
    "#replikEngine2Panel button.danger{background:#542c35}",
    "#replikEngine2Panel button:disabled{opacity:.45;cursor:not-allowed}",
    "#replikEngine2Panel .e2-foot{margin-top:10px;color:#9ca9bb;font-size:11px}"
  ].join("");

  function ensurePanel() {
    if (panel) return panel;
    const style = document.createElement("style");
    style.textContent = styleText;
    document.head.appendChild(style);

    panel = document.createElement("section");
    panel.id = "replikEngine2Panel";
    panel.hidden = true;
    panel.dataset.state = "not_installed";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "کنترل موتور دوم MARK LVIII");
    panel.innerHTML =
      '<div class="e2-head">' +
        '<span class="e2-dot"></span>' +
        '<div><div class="e2-title">MARK LVIII · موتور دوم</div><div class="e2-sub">موتور مستقل، جدا از ORBIT فعلی</div></div>' +
        '<button id="replikEngine2Close" type="button" style="margin-right:auto">بستن</button>' +
      '</div>' +
      '<div class="e2-message" id="replikEngine2Status">موتور دوم هنوز اجرا نشده است.</div>' +
      '<div class="e2-actions">' +
        '<button id="replikEngine2Start" class="primary" type="button">راه‌اندازی موتور دوم</button>' +
        '<button id="replikEngine2Stop" class="danger" type="button" disabled>توقف موتور دوم</button>' +
      '</div>' +
      '<div class="e2-foot">تنظیمات و کلید Gemini این موتور در پنجره مستقل MARK ذخیره می‌شوند و با تنظیمات موتور اول REPLIK مخلوط نمی‌شوند.</div>';
    document.body.appendChild(panel);
    statusNode = document.getElementById("replikEngine2Status");
    startButton = document.getElementById("replikEngine2Start");
    stopButton = document.getElementById("replikEngine2Stop");

    panel.addEventListener("click", async event => {
      const button = event.target.closest("button");
      if (!button) return;
      if (button.id === "replikEngine2Close") {
        panel.hidden = true;
        stopPolling();
      } else if (button.id === "replikEngine2Start") {
        await startEngine();
      } else if (button.id === "replikEngine2Stop") {
        if (!window.confirm("موتور دوم و پنجره MARK LVIII بسته شوند؟")) return;
        await stopEngine();
      }
    });
    return panel;
  }

  function setStatus(status) {
    ensurePanel();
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
      return;
    }
    try {
      const status = await bridge().engine2Status();
      setStatus(status);
      return status;
    } catch (error) {
      setStatus({ state: "error", message: error && error.message ? error.message : String(error) });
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
      setStatus({ state: "error", message: "این نسخه دسکتاپ هنوز پل موتور دوم را ندارد. REPLIK را به‌روزرسانی کن." });
      return;
    }
    startButton.disabled = true;
    setStatus({ state: "starting", message: "در حال راه‌اندازی MARK LVIII…" });
    try {
      setStatus(await bridge().engine2Start());
      startPolling();
    } catch (error) {
      setStatus({ state: "failed", message: error && error.message ? error.message : String(error) });
    }
  }

  async function stopEngine() {
    stopButton.disabled = true;
    try {
      setStatus(await bridge().engine2Stop());
    } catch (error) {
      setStatus({ state: "failed", message: error && error.message ? error.message : String(error) });
    }
    stopPolling();
    await refreshStatus();
  }

  function attachButton() {
    const orbitButton = document.getElementById("skydiveBtn");
    if (!orbitButton || document.getElementById("replikEngine2Button")) return false;

    const button = document.createElement("button");
    button.id = "replikEngine2Button";
    button.type = "button";
    button.className = orbitButton.className;
    button.setAttribute("aria-label", "راه‌اندازی موتور دوم MARK LVIII");
    button.title = "راه‌اندازی موتور دوم MARK LVIII";
    button.innerHTML = '<span style="font-weight:650">موتور دوم</span><span class="skydive-kbd">MARK</span>';
    orbitButton.insertAdjacentElement("afterend", button);

    button.addEventListener("click", async event => {
      event.preventDefault();
      event.stopPropagation();
      ensurePanel().hidden = false;
      startPolling();
      const status = await refreshStatus();
      const activeStates = ["running", "starting", "preparing", "installing_python", "installing_dependencies"];
      if (!status || !activeStates.includes(status.state)) {
        await startEngine();
      }
    });
    return true;
  }

  function boot() {
    if (attachButton()) return;
    const observer = new MutationObserver(() => {
      if (attachButton()) observer.disconnect();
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