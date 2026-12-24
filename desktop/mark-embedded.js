(() => {
  "use strict";
  if (window.__REPLIK_MARK_EMBEDDED__) return;
  window.__REPLIK_MARK_EMBEDDED__ = true;

  const $ = (id) => document.getElementById(id);
  let host = null, center = null, navButton = null;
  let state = "not_installed";
  let running = false;
  let visible = false;
  let starting = false;
  let pollTimer = null;
  let resizeObserver = null;

  const messages = {
    not_installed: "MARK هنوز راه‌اندازی نشده است.",
    starting: "در حال آماده‌سازی MARK داخل REPLIK…",
    preparing: "در حال آماده‌سازی فایل‌های MARK…",
    installing_python: "در حال بررسی یا نصب Python موردنیاز…",
    installing_dependencies: "در حال نصب وابستگی‌های اصلی MARK. اجرای اول ممکن است زمان‌بر باشد…",
    running: "MARK داخل REPLIK فعال است.",
    stopped: "MARK متوقف شده است.",
    failed: "راه‌اندازی MARK ناموفق بود. گزارش محلی برای بررسی ذخیره شده است."
  };

  function statusText(text) {
    const status = $("skydiveStatusText");
    if (status) status.textContent = text;
    const statusLine = host?.querySelector("[data-mark-status]");
    if (statusLine) statusLine.textContent = text;
  }

  function setStatus(next, detail) {
    state = String(next || "failed");
    const text = detail || messages[state] || "وضعیت MARK تغییر کرد.";
    statusText(text);
    const start = host?.querySelector("[data-mark-start]");
    if (start) start.hidden = state === "starting" || state === "preparing" ||
      state === "installing_python" || state === "installing_dependencies" || state === "running";
    if (host) host.dataset.state = state;
    const launch = $("skydiveBtn");
    if (launch) launch.classList.toggle("active", state === "running" || state === "starting");
    if (state === "running") {
      running = true;
      showHud(true);
    } else if (state === "stopped" || state === "failed" || state === "not_installed") {
      running = false;
      if (state === "stopped") showHud(false);
    }
  }

  function showHud(show) {
    const hud = $("skydiveHud");
    if (hud) hud.hidden = !show;
  }

  function makeHost() {
    if (host && host.isConnected) return host;
    center = document.querySelector(".center-stage");
    const mainArea = $("mainArea");
    const navList = document.querySelector(".nav-list");
    if (!center || !mainArea || !navList) return null;

    if (!navButton) {
      navButton = document.createElement("button");
      navButton.type = "button";
      navButton.className = "nav-item";
      navButton.setAttribute("data-nav", "mark");
      navButton.setAttribute("aria-label", "MARK access and settings");
      navButton.innerHTML = '<span class="nav-item-left"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9 4.9 19.1"/></svg><span>MARK · دسترسی و تنظیمات</span></span>';
      navList.appendChild(navButton);
    }

    host = document.createElement("section");
    host.id = "markEmbeddedHost";
    host.setAttribute("aria-label", "MARK LVIII embedded workspace");
    host.style.cssText = [
      "position:absolute","inset:0","z-index:2","display:none","overflow:hidden",
      "border-radius:16px","background:linear-gradient(145deg,#0b1116,#101820)",
      "border:1px solid rgba(90,150,170,.18)","box-sizing:border-box"
    ].join(";");
    host.innerHTML = `
      <div data-mark-placeholder style="height:100%;display:flex;align-items:center;justify-content:center;padding:28px;box-sizing:border-box;text-align:center;color:var(--text-primary,#e5e7eb);">
        <div style="max-width:520px">
          <div style="font-size:20px;font-weight:700;letter-spacing:.04em;margin-bottom:10px">MARK LVIII</div>
          <div data-mark-status style="font-size:13px;line-height:1.8;color:var(--text-secondary,#a1a1aa)">MARK هنوز راه‌اندازی نشده است.</div>
          <button data-mark-start type="button" class="connector-btn" style="margin-top:18px;min-width:180px">راه‌اندازی MARK در REPLIK</button>
          <div style="font-size:11px;line-height:1.7;color:var(--text-secondary,#a1a1aa);margin-top:14px">کلید Gemini را در فرم اصلی خود MARK وارد کن. تنظیمات و حافظه در پوشه محلی همین دستگاه ذخیره می‌شوند.</div>
        </div>
      </div>`;
    center.style.position = "relative";
    center.appendChild(host);
    const start = host.querySelector("[data-mark-start]");
    start.addEventListener("click", () => { void startMark(); });

    if (typeof ResizeObserver === "function") {
      resizeObserver = new ResizeObserver(() => updateBounds());
      resizeObserver.observe(host);
    }
    window.addEventListener("resize", updateBounds, { passive: true });
    return host;
  }

  function activateMark() {
    if (!makeHost()) return;
    visible = true;
    document.querySelectorAll(".nav-item").forEach((button) => {
      button.classList.toggle("active", button.getAttribute("data-nav") === "mark");
    });
    $("emptyHero") && ($("emptyHero").hidden = true);
    $("chatThread") && ($("chatThread").hidden = true);
    $("subviewPanel") && ($("subviewPanel").hidden = true);
    $("composerDock") && ($("composerDock").hidden = true);
    $("mainArea")?.classList.remove("is-empty-chat");
    host.style.display = "block";
    updateBounds();
    if (!running && !starting) void startMark();
  }

  function hideMark() {
    if (!host) return;
    visible = false;
    host.style.display = "none";
    updateBounds();
  }

  function updateBounds() {
    if (!host || !window.REPLIK_ORBIT?.markSetBounds) return;
    const rect = host.getBoundingClientRect();
    const dpr = Math.max(1, Number(window.devicePixelRatio) || 1);
    const shown = visible && rect.width > 1 && rect.height > 1;
    const args = [
      Math.round(rect.left * dpr), Math.round(rect.top * dpr),
      Math.max(1, Math.round(rect.width * dpr)),
      Math.max(1, Math.round(rect.height * dpr)), shown
    ];
    window.REPLIK_ORBIT.markSetBounds(...args).catch(() => {});
  }

  async function refreshStatus() {
    const api = window.REPLIK_ORBIT;
    if (!api?.markStatus) return;
    try {
      const status = await api.markStatus();
      if (status) {
        setStatus(status.state, status.message);
        if (status.state === "running") running = true;
      }
    } catch (error) {
      setStatus("failed", error?.message || "وضعیت MARK خوانده نشد.");
    }
  }

  function startPolling() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(() => {
      void refreshStatus();
      updateBounds();
    }, 850);
  }

  async function startMark() {
    if (starting || running) {
      activateMark();
      showHud(true);
      return;
    }
    const api = window.REPLIK_ORBIT;
    if (!api?.markStart) {
      setStatus("failed", "پل بومی MARK در نسخه دسکتاپ بارگذاری نشده است.");
      return;
    }
    starting = true;
    activateMarkShell();
    showHud(true);
    setStatus("starting", messages.starting);
    try {
      const result = await api.markStart();
      setStatus(result?.state || "starting", result?.message || messages.starting);
      startPolling();
      void refreshStatus();
    } catch (error) {
      setStatus("failed", error?.message || String(error));
      showHud(false);
    } finally {
      starting = false;
    }
  }

  function activateMarkShell() {
    if (!makeHost()) return;
    visible = true;
    host.style.display = "block";
    updateBounds();
  }

  async function stopMark() {
    try {
      await window.REPLIK_ORBIT?.markStop?.();
      running = false;
      starting = false;
      if (pollTimer) clearInterval(pollTimer);
      pollTimer = null;
      setStatus("stopped", messages.stopped);
      showHud(false);
      $("skydiveBtn")?.classList.remove("active");
    } catch (error) {
      statusText("توقف MARK ناموفق بود: " + (error?.message || error));
    }
  }

  // The old REPLIK shortcut called toggleORBIT() directly and bypassed the
  // button click handler. Route the same shortcut to the embedded MARK runtime.
  document.addEventListener("keydown", (event) => {
    if (event.ctrlKey && event.code === "Space") {
      event.preventDefault();
      event.stopImmediatePropagation();
      activateMark();
      showHud(true);
      void startMark();
    }
  }, true);

  document.addEventListener("click", (event) => {
    const nav = event.target?.closest?.('[data-nav="mark"]');
    if (nav) {
      event.preventDefault();
      event.stopImmediatePropagation();
      activateMark();
      return;
    }
    const orbitLaunch = event.target?.closest?.("#skydiveBtn");
    if (orbitLaunch) {
      event.preventDefault();
      event.stopImmediatePropagation();
      activateMark();
      showHud(true);
      void startMark();
      return;
    }
    const orbitStop = event.target?.closest?.("#skydiveStopBtn");
    if (orbitStop) {
      event.preventDefault();
      event.stopImmediatePropagation();
      void stopMark();
      return;
    }
    const otherNav = event.target?.closest?.(".nav-item[data-nav]");
    if (otherNav && otherNav.getAttribute("data-nav") !== "mark") {
      hideMark();
    }
  }, true);

  document.addEventListener("DOMContentLoaded", () => { makeHost(); });
  if (document.readyState !== "loading") makeHost();
  window.addEventListener("beforeunload", () => {
    if (pollTimer) clearInterval(pollTimer);
    resizeObserver?.disconnect();
  });
})();
