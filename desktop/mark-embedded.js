(() => {
  "use strict";
  if (window.__REPLIK_MARK_NATIVE__) return;
  window.__REPLIK_MARK_NATIVE__ = true;

  const $ = (id, root = document) => root.getElementById ? root.getElementById(id) : root.querySelector("#" + id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[c]);
  const bool = value => Boolean(value);
  let root = null;
  let center = null;
  let main = null;
  let navList = null;
  let markNav = null;
  let accessNav = null;
  let nativeStatus = null;
  let apiUrl = "";
  let apiToken = "";
  let serviceReady = false;
  let configured = false;
  let voiceState = "stopped";
  let muted = false;
  let page = "overview";
  let savedWorkspaceState = null;
  let permissions = {};
  let permissionDraft = {};
  let settings = {};
  let providers = [];
  let plugins = [];
  let pluginSettings = [];
  let events = [];
  let memoryRows = [];
  let socket = null;
  let socketRetry = null;
  let statusTimer = null;
  let busy = false;
  let pendingConfirmation = null;

  const capabilityLabels = {
    microphone:"میکروفون",
    screen_capture:"مشاهده صفحه",
    camera:"دوربین",
    desktop_control:"کنترل دسکتاپ",
    browser_control:"کنترل مرورگر",
    file_access:"دسترسی فایل‌ها",
    web_access:"دسترسی وب",
    plugins:"افزونه‌ها",
    remote_dashboard:"داشبورد شبکه"
  };

  const style = document.createElement("style");
  style.id = "replik-mark-native-styles";
  style.textContent = `
    #replikMarkWorkspace{position:absolute;inset:0;z-index:5;display:block;overflow:auto;box-sizing:border-box;padding:18px;background:var(--bg-main);color:var(--text-primary);font-family:var(--font-sans,Tahoma,sans-serif);scrollbar-width:thin}
    #replikMarkWorkspace[hidden]{display:none!important}
    #replikMarkWorkspace *{box-sizing:border-box}
    .mark-shell{width:min(1160px,100%);min-height:100%;margin:0 auto;display:flex;flex-direction:column;gap:15px}
    .mark-head{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:15px 17px;border:1px solid var(--border-subtle);border-radius:16px;background:var(--bg-surface)}
    .mark-brand{display:flex;align-items:center;gap:12px;min-width:0}
    .mark-brand-icon{width:39px;height:39px;flex:0 0 auto;display:grid;place-items:center;border:1px solid color-mix(in srgb,var(--accent-blue) 45%,var(--border-subtle));border-radius:12px;color:var(--accent-blue);background:color-mix(in srgb,var(--accent-blue) 9%,var(--bg-surface))}
    .mark-brand-title{font-size:16px;font-weight:750;letter-spacing:.02em}
    .mark-brand-sub{font-size:11px;color:var(--text-muted);margin-top:3px}
    .mark-head-right{display:flex;align-items:center;gap:9px;flex-wrap:wrap;justify-content:flex-end}
    .mark-state{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--border-subtle);border-radius:999px;padding:6px 10px;color:var(--text-secondary);font-size:11px;background:var(--bg-shell)}
    .mark-state-dot{width:7px;height:7px;border-radius:50%;background:var(--text-muted)}
    .mark-state[data-state="running"] .mark-state-dot{background:var(--accent-green);box-shadow:0 0 0 4px color-mix(in srgb,var(--accent-green) 12%,transparent)}
    .mark-state[data-state="starting"] .mark-state-dot{background:var(--accent-blue)}
    .mark-audio-meter{--level:0;width:64px;height:5px;border-radius:999px;background:var(--bg-shell);border:1px solid var(--border-subtle);overflow:hidden}
    .mark-audio-meter::after{content:"";display:block;width:calc(var(--level)*100%);height:100%;border-radius:inherit;background:var(--accent-green);transition:width .08s linear}
    .mark-tabs{display:flex;gap:7px;flex-wrap:wrap;padding:5px;border:1px solid var(--border-subtle);border-radius:13px;background:var(--bg-surface)}
    .mark-tab{border:0;border-radius:9px;padding:9px 13px;background:transparent;color:var(--text-secondary);font:600 12px var(--font-sans,Tahoma,sans-serif);cursor:pointer}
    .mark-tab:hover{background:var(--bg-surface-hover);color:var(--text-primary)}
    .mark-tab.active{background:color-mix(in srgb,var(--accent-blue) 13%,var(--bg-surface));color:var(--accent-blue)}
    .mark-page{display:grid;gap:14px;align-content:start}
    .mark-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
    .mark-card{min-width:0;padding:17px;border:1px solid var(--border-subtle);border-radius:15px;background:var(--bg-surface)}
    .mark-card h3{margin:0 0 7px;font-size:13px;font-weight:750}
    .mark-card p{margin:0;color:var(--text-secondary);font-size:12px;line-height:1.8}
    .mark-card-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}
    .mark-card-head h3{margin:0}
    .mark-muted{color:var(--text-muted)!important}
    .mark-label{display:block;margin:0 0 7px;color:var(--text-secondary);font-size:11px;font-weight:650}
    .mark-input,.mark-select,.mark-textarea{width:100%;min-width:0;border:1px solid var(--border-strong);border-radius:10px;background:var(--bg-shell);color:var(--text-primary);padding:10px 12px;font:12px var(--font-sans,Tahoma,sans-serif);outline:none}
    .mark-input:focus,.mark-select:focus,.mark-textarea:focus{border-color:var(--accent-blue);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent-blue) 13%,transparent)}
    .mark-textarea{min-height:90px;resize:vertical;line-height:1.7}
    .mark-field{margin:0 0 14px}
    .mark-row{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}
    .mark-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .mark-btn{display:inline-flex;justify-content:center;align-items:center;gap:8px;min-height:36px;padding:8px 13px;border:1px solid var(--border-strong);border-radius:10px;background:var(--bg-surface);color:var(--text-primary);font:650 11px var(--font-sans,Tahoma,sans-serif);cursor:pointer;transition:background .15s,border-color .15s}
    .mark-btn:hover{background:var(--bg-surface-hover)}
    .mark-btn.primary{border-color:var(--accent-blue);background:var(--accent-blue);color:white}
    .mark-btn.primary:hover{filter:brightness(1.06)}
    .mark-btn.danger{border-color:color-mix(in srgb,#ef4444 45%,var(--border-subtle));color:#ef4444}
    .mark-btn:disabled{opacity:.55;cursor:wait}
    .mark-status-line{min-height:18px;color:var(--text-muted);font-size:11px;line-height:1.6}
    .mark-notice{padding:12px 14px;border:1px solid color-mix(in srgb,var(--accent-blue) 30%,var(--border-subtle));border-radius:12px;background:color-mix(in srgb,var(--accent-blue) 6%,var(--bg-surface));color:var(--text-secondary);font-size:11px;line-height:1.8}
    .mark-notice.error{border-color:color-mix(in srgb,#ef4444 40%,var(--border-subtle));background:color-mix(in srgb,#ef4444 6%,var(--bg-surface));color:#ef4444}
    .mark-toggle{width:40px;height:23px;border:1px solid var(--border-strong);border-radius:999px;background:var(--bg-shell);padding:2px;cursor:pointer;flex:0 0 auto;transition:background .15s,border-color .15s}
    .mark-toggle span{display:block;width:17px;height:17px;border-radius:50%;background:var(--text-muted);transition:transform .15s,background .15s}
    .mark-toggle[aria-checked="true"]{background:var(--accent-blue);border-color:var(--accent-blue)}
    .mark-toggle[aria-checked="true"] span{transform:translateX(16px);background:white}
    .mark-permission{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:13px 0;border-bottom:1px solid var(--border-subtle)}
    .mark-permission:last-child{border-bottom:0;padding-bottom:0}
    .mark-permission-title{font-size:12px;font-weight:700}
    .mark-permission-desc{font-size:11px;color:var(--text-muted);line-height:1.65;margin-top:3px;max-width:660px}
    .mark-chat{display:flex;flex-direction:column;gap:9px;max-height:330px;overflow:auto;padding:9px 0}
    .mark-message{max-width:88%;padding:10px 12px;border:1px solid var(--border-subtle);border-radius:12px;background:var(--bg-shell);font-size:12px;line-height:1.75;white-space:pre-wrap;overflow-wrap:anywhere}
    .mark-message.user{align-self:flex-end;border-color:color-mix(in srgb,var(--accent-blue) 25%,var(--border-subtle));background:color-mix(in srgb,var(--accent-blue) 7%,var(--bg-surface))}
    .mark-message.assistant{align-self:flex-start}
    .mark-composer{display:flex;align-items:flex-end;gap:8px}
    .mark-composer textarea{min-height:42px;max-height:120px;flex:1}
    .mark-list{display:grid;gap:8px}
    .mark-list-item{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:12px;border:1px solid var(--border-subtle);border-radius:11px;background:var(--bg-shell)}
    .mark-list-item strong{font-size:12px}
    .mark-list-item small{display:block;color:var(--text-muted);font-size:10px;margin-top:4px}
    .mark-list-item p{margin:7px 0 0;font-size:11px;line-height:1.7;color:var(--text-secondary);white-space:pre-wrap}
    .mark-plugin-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
    .mark-plugin{padding:12px;border:1px solid var(--border-subtle);border-radius:12px;background:var(--bg-shell)}
    .mark-plugin.invalid{opacity:.65}
    .mark-plugin-title{font-size:12px;font-weight:700}
    .mark-plugin-desc{margin-top:5px;color:var(--text-muted);font-size:10px;line-height:1.6}
    .mark-activity{max-height:450px;overflow:auto;display:flex;flex-direction:column;gap:6px}
    .mark-activity-row{padding:8px 10px;border-radius:9px;background:var(--bg-shell);font:11px/1.7 var(--font-mono,monospace);color:var(--text-secondary);overflow-wrap:anywhere}
    .mark-empty{padding:24px 12px;text-align:center;color:var(--text-muted);font-size:12px;line-height:1.8}
    .mark-kpi{font-size:22px;font-weight:800;letter-spacing:-.03em}
    .mark-kpi-label{font-size:10px;color:var(--text-muted);margin-top:5px}
    .mark-setup{max-width:650px;margin:5vh auto 0}
    .mark-setup .mark-card{padding:24px}
    .mark-eyebrow{color:var(--accent-blue);font-size:10px;font-weight:800;letter-spacing:.12em;margin-bottom:9px}
    .mark-divider{height:1px;background:var(--border-subtle);margin:15px 0}
    .mark-inline{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
    .mark-chip{padding:5px 8px;border:1px solid var(--border-subtle);border-radius:999px;color:var(--text-muted);font-size:10px}
    .mark-provider-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
    .mark-hidden{display:none!important}
    #replikMarkWorkspace .mark-table{width:100%;border-collapse:collapse;font-size:11px}
    #replikMarkWorkspace .mark-table th,#replikMarkWorkspace .mark-table td{text-align:start;padding:9px 7px;border-bottom:1px solid var(--border-subtle);vertical-align:top}
    #replikMarkWorkspace .mark-table th{color:var(--text-muted);font-weight:650}
    @media(max-width:760px){#replikMarkWorkspace{padding:10px}.mark-grid,.mark-plugin-grid,.mark-provider-fields{grid-template-columns:1fr}.mark-head{align-items:flex-start;flex-direction:column}.mark-head-right{justify-content:flex-start}.mark-tab{padding:8px 10px}}
    /* Explicitly scoped reinforcement: keep MARK components styled inside the desktop workspace. */
    #replikMarkWorkspace{width:100%!important;min-height:100%!important;direction:rtl!important;text-align:right!important;background:var(--bg-main,#0f1013)!important;color:var(--text-primary,#f4f4f5)!important;padding:clamp(14px,2vw,26px)!important;overflow-x:hidden!important}
    #replikMarkWorkspace .mark-shell{width:min(1160px,100%)!important;min-height:100%!important;margin-inline:auto!important;direction:rtl!important;align-items:stretch!important}
    #replikMarkWorkspace .mark-head,#replikMarkWorkspace .mark-tabs,#replikMarkWorkspace .mark-card{background:var(--bg-surface,#191a1f)!important;border:1px solid var(--border-subtle,rgba(255,255,255,.09))!important;border-radius:16px!important;box-shadow:0 10px 28px rgba(0,0,0,.14)!important}
    #replikMarkWorkspace .mark-head{padding:16px 18px!important;min-height:76px!important}
    #replikMarkWorkspace .mark-tabs{padding:6px!important;gap:6px!important}
    #replikMarkWorkspace .mark-tab{padding:9px 14px!important;border-radius:10px!important;color:var(--text-secondary,#a4a6b3)!important}
    #replikMarkWorkspace .mark-tab.active{background:rgba(59,130,246,.14)!important;color:#7fb0ff!important}
    #replikMarkWorkspace .mark-page{display:grid!important;width:100%!important;min-width:0!important;gap:14px!important}
    #replikMarkWorkspace .mark-grid{display:grid!important;width:100%!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:14px!important}
    #replikMarkWorkspace .mark-card{display:block!important;min-width:0!important;padding:18px!important;text-align:right!important;color:var(--text-primary,#f4f4f5)!important}
    #replikMarkWorkspace .mark-card p,#replikMarkWorkspace .mark-permission-desc{line-height:1.9!important}
    #replikMarkWorkspace .mark-card-head{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:12px!important}
    #replikMarkWorkspace .mark-btn{min-height:38px!important;padding:9px 14px!important;border-radius:10px!important;font-size:12px!important;white-space:normal!important}
    #replikMarkWorkspace .mark-btn.primary{background:var(--accent-blue,#3b82f6)!important;border-color:var(--accent-blue,#3b82f6)!important;color:#fff!important}
    #replikMarkWorkspace .mark-btn:disabled{opacity:.45!important;cursor:not-allowed!important}
    #replikMarkWorkspace .mark-input,#replikMarkWorkspace .mark-select,#replikMarkWorkspace .mark-textarea{min-height:39px!important;background:var(--bg-shell,#09090b)!important;color:var(--text-primary,#f4f4f5)!important}
    #replikMarkWorkspace .mark-permission{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:18px!important}
    #replikMarkWorkspace .mark-permission>div{flex:1!important;min-width:0!important}
    #replikMarkWorkspace .mark-setup{width:min(760px,100%)!important;max-width:760px!important;margin:clamp(12px,4vh,42px) auto!important}
    #replikMarkWorkspace .mark-setup .mark-card{padding:clamp(18px,3vw,28px)!important}
    #replikMarkWorkspace .mark-setup h2{font-size:clamp(20px,2.2vw,26px)!important;line-height:1.5!important}
    #replikMarkWorkspace .mark-setup .mark-setup-steps{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:10px!important;margin:18px 0!important}
    #replikMarkWorkspace .mark-setup-step{padding:12px!important;border:1px solid var(--border-subtle)!important;border-radius:12px!important;background:var(--bg-shell)!important}
    #replikMarkWorkspace .mark-setup-step strong{display:block!important;margin-bottom:5px!important;font-size:12px!important}
    #replikMarkWorkspace .mark-setup-step span{display:block!important;color:var(--text-muted)!important;font-size:10px!important;line-height:1.7!important}
    #replikMarkWorkspace .mark-notice{line-height:1.9!important}
    #replikMarkWorkspace .mark-status-line{display:block!important;margin-top:8px!important}
    @media(max-width:760px){#replikMarkWorkspace .mark-grid{grid-template-columns:1fr!important}#replikMarkWorkspace .mark-setup .mark-setup-steps{grid-template-columns:1fr!important}#replikMarkWorkspace .mark-head{align-items:stretch!important}#replikMarkWorkspace .mark-head-right{justify-content:flex-start!important}}
  `;
  document.head.appendChild(style);

  function statusHud(text, active) {
    const status = $("skydiveStatusText");
    if (status) status.textContent = text || "MARK";
    $("skydiveHud")?.removeAttribute("hidden");
    $("skydiveBtn")?.classList.toggle("active", !!active);
  }
  function showInstallProgress() {
    if (document.getElementById("markInstallProgress")) return;
    if (!document.getElementById("markInstallProgressStyle")) {
      const style = document.createElement("style");
      style.id = "markInstallProgressStyle";
      style.textContent = "@keyframes markInstallSpin{to{transform:rotate(360deg)}}#markInstallProgress{position:fixed;top:18px;right:18px;z-index:2147483000;width:min(360px,calc(100vw - 36px));box-sizing:border-box;display:flex;align-items:center;gap:14px;padding:16px 18px;border:1px solid rgba(120,165,225,.28);border-radius:16px;background:rgba(19,22,29,.97);color:#f4f6fb;box-shadow:0 18px 55px rgba(0,0,0,.42);direction:rtl;text-align:right;font:13px/1.8 Tahoma,sans-serif;backdrop-filter:blur(16px)}#markInstallProgress .mark-install-spinner{width:22px;height:22px;flex:0 0 22px;border:3px solid rgba(255,255,255,.18);border-top-color:#78aef8;border-radius:50%;animation:markInstallSpin .8s linear infinite}#markInstallProgress strong{display:block;font-size:13px;font-weight:700}#markInstallProgress p{margin:3px 0 0;color:#aeb8c8;font-size:11px}";
      document.head.appendChild(style);
    }
    const overlay = document.createElement("div");
    overlay.id = "markInstallProgress";
    overlay.setAttribute("role","status");
    overlay.setAttribute("aria-live","polite");
    overlay.innerHTML = '<span class="mark-install-spinner" aria-hidden="true"></span><div><strong>در حال نصب وابستگی‌ها</strong><p>لطفاً شکیبا باشید. این فرایند ممکن است چند دقیقه طول بکشد.</p></div>';
    document.body.appendChild(overlay);
  }
  function hideInstallProgress() {
    document.getElementById("markInstallProgress")?.remove();
  }
  function hideHud() {
    $("skydiveHud")?.setAttribute("hidden", "");
    $("skydiveBtn")?.classList.remove("active");
  }
  function pushActivity(text, kind = "") {
    events.unshift({ type:"log", text:String(text), time:Date.now(), kind });
    if (events.length > 160) events.length = 160;
    const box = $("markActivity");
    if (box) box.innerHTML = events.map(e => `<div class="mark-activity-row">${esc(new Date(e.time).toLocaleTimeString())} · ${esc(e.text)}</div>`).join("");
  }

  function ensureDom() {
    if (root && root.isConnected) return true;
    center = document.querySelector(".center-stage");
    main = $("mainArea");
    navList = document.querySelector(".nav-list");
    if (!center || !main || !navList) return false;

    if (!markNav) {
      markNav = document.createElement("button");
      markNav.type = "button";
      markNav.className = "nav-item";
      markNav.dataset.nav = "mark";
      markNav.innerHTML = '<span class="nav-item-left"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M2 12h20M5 5l14 14M19 5 5 19"/><circle cx="12" cy="12" r="3"/></svg><span>MARK Engine</span></span>';
      navList.appendChild(markNav);
    }
    if (!accessNav) {
      accessNav = document.createElement("button");
      accessNav.type = "button";
      accessNav.className = "nav-item";
      accessNav.dataset.nav = "mark-permissions";
      accessNav.innerHTML = '<span class="nav-item-left"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg><span>MARK Access</span></span>';
      navList.appendChild(accessNav);
    }

    root = document.createElement("section");
    root.id = "replikMarkWorkspace";
    root.hidden = true;
    root.innerHTML = `
      <div class="mark-shell">
        <header class="mark-head">
          <div class="mark-brand">
            <div class="mark-brand-icon" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 2v20M2 12h20M5 5l14 14M19 5 5 19"/><circle cx="12" cy="12" r="3"/></svg></div>
            <div><div class="mark-brand-title">MARK <span style="color:var(--accent-blue)">LVIII</span></div><div class="mark-brand-sub">Backend یکپارچه در محیط REPLIK · رابط بومی REPLIK</div></div>
          </div>
          <div class="mark-head-right">
            <span class="mark-state" id="markState" data-state="not_installed"><i class="mark-state-dot"></i><span id="markStateText">آماده راه‌اندازی</span></span>
            <span class="mark-audio-meter" id="markAudioMeter" role="meter" aria-label="سطح ورودی صدا"></span>
            <button class="mark-btn" id="markMuteButton" type="button" data-action="mute-toggle" disabled>میکروفون روشن</button>
            <button class="mark-btn primary" id="markVoiceButton" type="button">شروع دستیار صوتی</button>
          </div>
        </header>
        <nav class="mark-tabs" aria-label="بخش‌های MARK">
          <button class="mark-tab active" data-mark-page="overview">نمای کلی</button>
          <button class="mark-tab" data-mark-page="settings">تنظیمات</button>
          <button class="mark-tab" data-mark-page="memory">حافظه</button>
          <button class="mark-tab" data-mark-page="providers">مدل‌ها و اتصال‌ها</button>
          <button class="mark-tab" data-mark-page="plugins">افزونه‌ها</button>
          <button class="mark-tab" data-mark-page="tools">ابزارها</button>
          <button class="mark-tab" data-mark-page="activity">گزارش فعالیت</button>
        </nav>
        <main class="mark-page" id="markPage"></main>
      </div>`;
    center.style.position = "relative";
    center.appendChild(root);
    root.addEventListener("click", handleRootClick);
    root.addEventListener("change", handleRootChange);
    root.addEventListener("input", handleRootInput);
    root.addEventListener("submit", handleRootSubmit);
    return true;
  }

  async function ensureService() {
    if (serviceReady && apiUrl && apiToken) {
      connectEvents();
      startStatusPolling();
      return true;
    }
    const api = window.REPLIK_ORBIT;
    if (!api?.markStart) throw new Error("نسخه دسکتاپ REPLIK پل بومی MARK را بارگذاری نکرده است.");
    setState("starting", "در حال نصب وابستگی‌های MARK…");
    const status = await api.markStart();
    nativeStatus = status;
    apiUrl = status?.api_url || apiUrl;
    apiToken = status?.api_token || apiToken;
    if (!apiUrl || !apiToken) throw new Error(status?.message || "اطلاعات سرویس محلی MARK دریافت نشد.");
    for (let attempt = 0; attempt < 720; attempt++) {
      try {
        const response = await fetch(apiUrl + "/healthz", { cache:"no-store" });
        if (response.ok) {
          serviceReady = true;
          await refreshHealth();
          connectEvents();
          startStatusPolling();
          return true;
        }
      } catch (_) {}
      if (attempt % 12 === 0) {
        try {
          const status = await window.REPLIK_ORBIT.markStatus();
          nativeStatus = status;
          setState(status?.state || "starting", "در حال نصب وابستگی‌های MARK…");
          if (status?.state === "failed" || status?.state === "stopped") {
            throw new Error(status.message || "فرایند backend مارک متوقف شد.");
          }
        } catch (error) {
          if (error?.message && /متوقف شد|ناموفق|failed|stopped/i.test(error.message)) throw error;
        }
      }
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    throw new Error("سرویس محلی MARK در زمان مقرر آماده نشد. گزارش‌های محلی راه‌اندازی را بررسی کن.");
  }

  async function api(path, options = {}) {
    if (!apiUrl || !apiToken) throw new Error("سرویس MARK آماده نیست.");
    const headers = new Headers(options.headers || {});
    headers.set("X-REPLIK-MARK-TOKEN", apiToken);
    if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    let response;
    try {
      response = await fetch(apiUrl + "/api" + path, { ...options, headers, cache:"no-store" });
    } catch (error) {
      throw new Error("ارتباط با سرویس محلی MARK برقرار نشد: " + (error?.message || error));
    }
    let payload = {};
    try { payload = await response.json(); } catch (_) {}
    if (!response.ok) throw new Error(payload.detail || ("خطای سرویس MARK: " + response.status));
    return payload;
  }

  function setState(state, message) {
    const chip = $("markState");
    if (chip) chip.dataset.state = state || "unknown";
    const text = $("markStateText");
    if (text) text.textContent = message || state || "وضعیت نامشخص";
    const muteButton = $("markMuteButton");
    if (muteButton) {
      muteButton.disabled = voiceState !== "running";
      muteButton.textContent = muted ? "فعال‌کردن میکروفون" : "بی‌صدا کردن میکروفون";
      muteButton.classList.toggle("danger", muted);
    }
    const button = $("markVoiceButton");
    if (button) {
      const running = voiceState === "running";
      button.textContent = running ? "توقف دستیار صوتی" : "شروع دستیار صوتی";
      button.classList.toggle("danger", running);
    }
  }

  async function refreshHealth() {
    try {
      const health = await api("/health");
      configured = Boolean(health.configured);
      voiceState = health.voice_state || "stopped";
      muted = Boolean(health.muted);
      permissions = health.permissions || permissions;
      setState(voiceState === "running" ? "running" : (configured ? "ready" : "setup"),
        voiceState === "running" ? "دستیار صوتی فعال است" : (configured ? "آماده" : "نیازمند کلید Gemini"));
      return health;
    } catch (error) {
      setState("error", "سرویس در دسترس نیست");
      throw error;
    }
  }

  function startStatusPolling() {
    if (statusTimer) clearInterval(statusTimer);
    statusTimer = setInterval(async () => {
      try {
        const status = await window.REPLIK_ORBIT.markStatus();
        nativeStatus = status;
        if (status?.state === "stopped" || status?.state === "failed") {
          serviceReady = false;
          apiUrl = "";
          apiToken = "";
          closeEvents();
          setState(status.state, status.message);
        } else if (serviceReady) {
          await refreshHealth();
        }
      } catch (_) {}
    }, 2500);
  }

  function connectEvents() {
    if (socket || !apiUrl || !apiToken) return;
    const wsUrl = apiUrl.replace(/^http:/, "ws:").replace(/^https:/, "wss:") +
      "/api/events?token=" + encodeURIComponent(apiToken);
    try {
      socket = new WebSocket(wsUrl);
      socket.onmessage = event => {
        let data;
        try { data = JSON.parse(event.data); } catch (_) { return; }
        handleEvent(data);
      };
      socket.onclose = () => {
        socket = null;
        if (!root?.isConnected || !apiToken) return;
        if (socketRetry) clearTimeout(socketRetry);
        socketRetry = setTimeout(connectEvents, 1800);
      };
      socket.onerror = () => { try { socket?.close(); } catch (_) {} };
    } catch (_) { socket = null; }
  }

  function closeEvents() {
    if (socketRetry) clearTimeout(socketRetry);
    socketRetry = null;
    if (socket) {
      socket.onclose = null;
      try { socket.close(); } catch (_) {}
    }
    socket = null;
  }

  function handleEvent(event) {
    switch (event.type) {
      case "state":
        voiceState = String(event.state || "unknown").toLowerCase() === "listening" ||
          String(event.state || "").toLowerCase() === "speaking" ||
          String(event.state || "").toLowerCase() === "thinking" ? "running" :
          String(event.state || "").toLowerCase() === "stopped" ? "stopped" : voiceState;
        setState(voiceState, event.state || "");
        if (event.state) statusHud(event.state, voiceState === "running");
        break;
      case "log":
        pushActivity(event.text || "");
        break;
      case "transcript":
        appendMessage(event.role, event.text);
        break;
      case "error":
        pushActivity("خطا: " + (event.message || "نامشخص"));
        setState("error", "خطای موتور");
        break;
      case "content":
        renderContentOutput(event);
        break;
      case "code_job":
        renderCodeJob(event);
        break;
      case "review":
        renderReview(event);
        break;
      case "quiz":
        renderQuiz(event);
        break;
      case "camera":
        pushActivity(event.active ? "نمایش دوربین فعال شد." : "نمایش دوربین متوقف شد.");
        break;
      case "camera_frame":
        if(event.available && event.data_url)renderMedia({kind:"image",title:"پیش‌نمایش دوربین MARK",data_url:event.data_url});
        break;
      case "media":
        if(event.kind==="stop"){window.__REPLIK_MARK_MEDIA__?.pause?.();window.__REPLIK_MARK_MEDIA__=null;}
        else renderMedia(event);
        break;
      case "media_pause":
        if(window.__REPLIK_MARK_MEDIA__){if(event.paused)window.__REPLIK_MARK_MEDIA__.pause();else void window.__REPLIK_MARK_MEDIA__.play().catch(()=>{});}
        break;
      case "media_seek":
        if(window.__REPLIK_MARK_MEDIA__){
          const media=window.__REPLIK_MARK_MEDIA__;
          media.currentTime=Math.max(0,Number(media.currentTime||0)+(event.relative?Number(event.seconds||0):Number(event.seconds||0)-Number(media.currentTime||0)));
        }
        break;
      case "media_mute":
        if(window.__REPLIK_MARK_MEDIA__)window.__REPLIK_MARK_MEDIA__.muted=Boolean(event.muted);
        break;
      case "setup_required":
        configured = false;
        if (page === "overview") renderPage();
        break;
      case "setup_saved":
        configured = true;
        if (page === "overview") renderPage();
        break;
      case "settings_updated":
      case "permissions":
      case "plugins_updated":
      case "memory_updated":
        void refreshPageData();
        break;
      case "permission_required":
        pushActivity("دسترسی لازم است: " + (capabilityLabels[event.permission] || event.permission));
        openPage("permissions");
        break;
      case "confirmation":
        pendingConfirmation = event.id;
        renderConfirmation(event);
        break;
      case "confirmation_hide":
      case "confirmation_resolved":
        pendingConfirmation = null;
        $("markConfirmation")?.remove();
        break;
      case "audio_level":
        $("markAudioMeter")?.style.setProperty("--level", String(Math.max(0,Math.min(1,Number(event.level)||0))));
        break;
      case "phone":
        pushActivity(event.connected ? "دستگاه راه دور متصل شد." : "اتصال دستگاه راه دور قطع شد.");
        break;
      case "quiz_hide":
        $("markOutputPanel")?.remove();
        break;
      default:
        break;
    }
  }

  function appendMessage(role, text) {
    const chat = $("markChat");
    if (!chat) return;
    const div = document.createElement("div");
    div.className = "mark-message " + (role === "user" ? "user" : "assistant");
    div.textContent = String(text || "");
    chat.appendChild(div);
    chat.scrollTop = chat.scrollHeight;
  }

  function outputPanel(title, body) {
    if (page !== "overview") openPage("overview");
    const host = $("markPage");
    if (!host) return null;
    let panel = $("markOutputPanel");
    if (!panel) {
      panel = document.createElement("section");
      panel.id = "markOutputPanel";
      panel.className = "mark-card";
      host.prepend(panel);
    }
    panel.innerHTML = `<div class="mark-card-head"><h3>${esc(title)}</h3><button class="mark-btn" type="button" data-action="output-close">بستن</button></div><div id="markOutputBody"></div>`;
    const bodyHost = $("markOutputBody");
    if (bodyHost && body instanceof Node) bodyHost.appendChild(body);
    else if (bodyHost) {
      const pre=document.createElement("pre");
      pre.style.cssText="white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.8 var(--font-mono,monospace);color:var(--text-secondary);margin:0";
      pre.textContent=String(body ?? "");
      bodyHost.appendChild(pre);
    }
    return panel;
  }

  function renderContentOutput(event) {
    const box=document.createElement("div");
    box.style.cssText="white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;line-height:1.9;color:var(--text-secondary)";
    box.textContent=String(event.text||"");
    outputPanel(event.title||"محتوای MARK",box);
  }

  function renderCodeJob(event) {
    const job=event.job||{};
    const box=document.createElement("div");
    const summary=document.createElement("p");
    summary.textContent=String(job.title||job.summary||"گزارش اجرای کار");
    summary.style.cssText="font-size:12px;line-height:1.8;color:var(--text-secondary)";
    box.appendChild(summary);
    const pre=document.createElement("pre");
    pre.style.cssText="max-height:420px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;padding:12px;border:1px solid var(--border-subtle);border-radius:10px;background:var(--bg-shell);font:11px/1.7 var(--font-mono,monospace)";
    pre.textContent=String(job.output||job.code||JSON.stringify(job,null,2));
    box.appendChild(pre);
    outputPanel("گزارش اجرای کد",box);
  }

  function renderReview(event) {
    const box=document.createElement("div");
    const summary=document.createElement("p");
    summary.textContent=String(event.summary||"");
    summary.style.cssText="font-size:12px;line-height:1.8;color:var(--text-secondary)";
    box.appendChild(summary);
    for(const finding of (event.findings||[])){
      const row=document.createElement("div");
      row.className="mark-list-item";
      const title=document.createElement("strong");
      title.textContent=String(finding.title||finding.severity||"یافته");
      const details=document.createElement("p");
      details.textContent=String(finding.description||finding.detail||finding.message||"");
      row.append(title,details);box.appendChild(row);
    }
    if((event.unclear||[]).length){
      const pre=document.createElement("pre");
      pre.textContent=(event.unclear||[]).map(x=>String(x)).join("\n");
      pre.style.cssText="white-space:pre-wrap;font-size:11px;color:var(--text-muted)";
      box.appendChild(pre);
    }
    outputPanel(event.title||"بازبینی MARK",box);
  }

  function renderQuiz(event) {
    const box=document.createElement("form");
    box.id="markQuizForm";
    const questions=Array.isArray(event.questions)?event.questions:[];
    questions.forEach((question,index)=>{
      const item=document.createElement("div");
      item.className="mark-field";
      const label=document.createElement("label");
      label.className="mark-label";
      label.textContent=(index+1)+". "+String(question.question||question.prompt||question.text||question);
      const input=document.createElement("textarea");
      input.className="mark-textarea";
      input.dataset.quizAnswer=String(index);
      input.rows=2;
      item.append(label,input);box.appendChild(item);
    });
    const submit=document.createElement("button");
    submit.type="submit";submit.className="mark-btn primary";submit.textContent="ارسال پاسخ‌ها به MARK";
    box.appendChild(submit);
    box.addEventListener("submit",async eventSubmit=>{
      eventSubmit.preventDefault();
      const answers=Array.from(box.querySelectorAll("[data-quiz-answer]")).map((input,index)=>(index+1)+". "+input.value.trim()).join("\n");
      if(!answers.trim())return;
      try{
        await api("/chat",{method:"POST",body:JSON.stringify({text:"پاسخ‌های آزمون «"+String(event.topic||"MARK")+"»:\n"+answers})});
        appendMessage("user","پاسخ‌های آزمون ارسال شد.");
      }catch(error){showNotice(error.message,true);}
    });
    outputPanel(event.topic||"تمرین MARK",box);
  }

  function renderMedia(event) {
    const box=document.createElement("div");
    if(event.kind==="video"){
      const video=document.createElement("video");
      video.controls=true;video.playsInline=true;video.preload="metadata";
      video.muted=event.muted!==false;
      video.style.cssText="width:100%;max-height:460px;border-radius:12px;background:#000";
      const reportMediaState=()=>api("/media/state",{method:"POST",body:JSON.stringify({
        position:Number(video.currentTime||0),duration:Number(video.duration||0),
        paused:Boolean(video.paused),muted:Boolean(video.muted)
      })}).catch(()=>{});
      for(const eventName of ["play","pause","timeupdate","durationchange","volumechange","ended"]){
        video.addEventListener(eventName,reportMediaState);
      }
      let src=String(event.source||"");
      if(!/^(https?:|blob:|data:|asset:)/i.test(src) && window.__TAURI__?.core?.convertFileSrc){
        try{src=window.__TAURI__.core.convertFileSrc(src);}catch(_){}
      }
      video.src=src;
      box.appendChild(video);
      window.__REPLIK_MARK_MEDIA__=video;
    }else if(event.kind==="image"){
      const img=document.createElement("img");
      let src=String(event.data_url||event.path||"");
      if(!/^(https?:|data:|asset:)/i.test(src) && window.__TAURI__?.core?.convertFileSrc){
        try{src=window.__TAURI__.core.convertFileSrc(src);}catch(_){}
      }
      img.src=src;img.alt=String(event.title||"MARK media");
      img.style.cssText="display:block;max-width:100%;max-height:540px;margin:auto;border-radius:12px;object-fit:contain";
      box.appendChild(img);
    }else{
      box.textContent="رسانه متوقف شد.";
    }
    outputPanel(event.title||"رسانه MARK",box);
    if(event.kind==="video"){
      const video=window.__REPLIK_MARK_MEDIA__;
      if(video)void video.play().catch(()=>{});
    }
  }

  function renderConfirmation(event) {
    $("markConfirmation")?.remove();
    const banner = document.createElement("div");
    banner.id = "markConfirmation";
    banner.className = "mark-notice";
    banner.style.marginBottom = "12px";
    banner.innerHTML = `
      <strong>${esc(event.title || "تأیید لازم است")}</strong>
      <p style="margin:6px 0 10px">${esc(event.detail || "")}</p>
      <div class="mark-actions"><button class="mark-btn primary" data-confirm="yes">تأیید</button><button class="mark-btn danger" data-confirm="no">لغو</button></div>`;
    const pageRoot = $("markPage");
    if (pageRoot) pageRoot.prepend(banner);
    banner.addEventListener("click", async e => {
      const button = e.target.closest("[data-confirm]");
      if (!button) return;
      button.disabled = true;
      try {
        await api("/confirmation/resolve", { method:"POST", body:JSON.stringify({ accepted:button.dataset.confirm === "yes" }) });
      } catch (error) { showNotice(error.message, true); }
      banner.remove();
    });
  }

  function showNotice(message, error = false) {
    const target = $("markNotice");
    if (target) {
      target.textContent = message;
      target.classList.toggle("error", !!error);
    } else {
      pushActivity(message, error ? "error" : "");
    }
  }

  function openPage(next) {
    page = next;
    if (!ensureDom()) return;
    if (root.hidden && !savedWorkspaceState) {
      const areas = Array.from(center.querySelectorAll("#emptyHero,#chatThread,#subviewPanel"));
      const composer = $("composerDock");
      savedWorkspaceState = {
        areas: areas.map(element => ({ element, hidden: element.hidden })),
        composerHidden: composer ? composer.hidden : null,
        isEmptyChat: main.classList.contains("is-empty-chat")
      };
    }
    root.hidden = false;
    center.querySelectorAll("#emptyHero,#chatThread,#subviewPanel").forEach(el => { el.hidden = true; });
    $("composerDock") && ($("composerDock").hidden = true);
    main.classList.remove("is-empty-chat");
    markNav?.classList.toggle("active", next !== "permissions");
    accessNav?.classList.toggle("active", next === "permissions");
    root.querySelectorAll("[data-mark-page]").forEach(btn => btn.classList.toggle("active", btn.dataset.markPage === next));
    return renderPage();
  }

  function hidePage() {
    if (!root) return;
    root.hidden = true;
    if (savedWorkspaceState) {
      for (const saved of savedWorkspaceState.areas) {
        if (saved.element?.isConnected) saved.element.hidden = saved.hidden;
      }
      const composer = $("composerDock");
      if (composer && savedWorkspaceState.composerHidden !== null) {
        composer.hidden = savedWorkspaceState.composerHidden;
      }
      main?.classList.toggle("is-empty-chat", savedWorkspaceState.isEmptyChat);
      savedWorkspaceState = null;
    }
    closeEvents();
  }

  function setupRequiredView() {
    const accessOnly=page==="permissions";
    return `
      <section class="mark-setup">
        <div class="mark-card">
          <div class="mark-eyebrow">MARK LVIII · FIRST-RUN SETUP</div>
          <h2>${accessOnly?"ابتدا پیش‌نیازهای MARK را آماده کنید":"MARK هنوز برای فعال‌سازی آماده نیست"}</h2>
          <p>پیش از روشن‌کردن دستیار، محیط اجرایی را نصب و بررسی کنید. این مرحله فقط سرویس محلی را برای تنظیمات آماده می‌کند؛ مکالمه صوتی و کنترل دسکتاپ روشن نخواهند شد.</p>
          <div class="mark-setup-steps">
            <div class="mark-setup-step"><strong>۱. نصب وابستگی‌ها</strong><span>بررسی Python سازگار، ساخت محیط مجازی و نصب بسته‌های موردنیاز MARK.</span></div>
            <div class="mark-setup-step"><strong>۲. تأیید مجوزها</strong><span>انتخاب دسترسی‌های موردنیاز در مرکز مجوزها و تأیید آن‌ها.</span></div>
            <div class="mark-setup-step"><strong>۳. فعال‌سازی</strong><span>ثبت اتصال Gemini و سپس شروع دستیار صوتی.</span></div>
          </div>
          <div class="mark-actions">
            <button class="mark-btn primary" type="button" data-action="start-service">بررسی و نصب وابستگی‌ها</button>
            ${accessOnly?'<button class="mark-btn" type="button" data-action="goto-settings">رفتن به تنظیمات</button>':""}
          </div>
          <div class="mark-notice" id="markNotice" aria-live="polite">برای ادامه، نصب وابستگی‌ها را از همین صفحه شروع کنید. هیچ مجوزی بدون انتخاب و تأیید شما فعال نمی‌شود.</div>
          <div class="mark-status-line" id="markSetupStatus" aria-live="polite"></div>
        </div>
      </section>`;
  }

  async function renderPage() {
    if (!ensureDom()) return;
    const host = $("markPage");
    if (!host) return;
    if (!serviceReady) {
      host.innerHTML = setupRequiredView();
      return;
    }
    if (page === "overview") return renderOverview();
    if (page === "settings") return renderSettings();
    if (page === "permissions") return renderPermissions();
    if (page === "memory") return renderMemory();
    if (page === "providers") return renderProviders();
    if (page === "plugins") return renderPlugins();
    if (page === "tools") return renderTools();
    if (page === "activity") return renderActivity();
    host.innerHTML = '<div class="mark-empty">صفحه پیدا نشد.</div>';
  }

  function setupView() {
    return `
      <section class="mark-setup">
        <div class="mark-card">
          <div class="mark-eyebrow">FIRST-TIME SETUP · LOCAL ONLY</div>
          <h2 style="font-size:20px;margin:0 0 8px">اتصال Gemini را برای MARK فعال کن</h2>
          <p>کلید فقط روی همین دستگاه در تنظیمات محلی MARK ذخیره می‌شود. آن را در GitHub یا فایل نصب قرار نمی‌دهیم.</p>
          <div class="mark-divider"></div>
          <form id="markKeyForm">
            <div class="mark-field"><label class="mark-label" for="markGeminiKey">Gemini API Key</label><input class="mark-input" id="markGeminiKey" name="gemini_api_key" type="password" autocomplete="off" spellcheck="false" placeholder="کلید Gemini را اینجا وارد کن" required minlength="20" maxlength="300"></div>
            <div class="mark-grid">
              <div class="mark-field"><label class="mark-label" for="markAssistantName">نام دستیار</label><input class="mark-input" id="markAssistantName" name="assistant_name" value="MARK" maxlength="48"></div>
              <div class="mark-field"><label class="mark-label" for="markUserName">نام نمایشی</label><input class="mark-input" id="markUserName" name="user_name" maxlength="48" placeholder="اختیاری"></div>
            </div>
            <div class="mark-actions"><button class="mark-btn primary" type="submit">بررسی و ذخیره کلید</button><span class="mark-status-line" id="markKeyStatus"></span></div>
          </form>
          <div class="mark-status-line" id="markNotice" aria-live="polite"></div>
          <div class="mark-divider"></div>
          <div class="mark-notice">پس از تأیید کلید، تنظیمات، حافظه و افزونه‌ها از همین محیط REPLIK قابل مدیریت می‌شوند. پنجره مستقل MARK اجرا نمی‌شود.</div>
        </div>
      </section>`;
  }

  async function renderOverview() {
    const host = $("markPage");
    if (!configured) { host.innerHTML = setupView(); return; }
    let health = {};
    try { health = await api("/health"); } catch (_) {}
    host.innerHTML = `
      <div class="mark-grid">
        <section class="mark-card"><div class="mark-card-head"><h3>وضعیت موتور</h3><span class="mark-chip" id="markVoiceStatus">${esc(health.voice_state || voiceState)}</span></div><div class="mark-kpi" id="markVoiceBig">${health.voice_state === "running" ? "فعال" : "آماده"}</div><div class="mark-kpi-label">Gemini Live · backend محلی · revision ${esc(nativeStatus?.revision || "LVIII")}</div><div class="mark-actions" style="margin-top:15px"><button class="mark-btn primary" data-action="voice-toggle">${health.voice_state === "running" ? "توقف دستیار" : "شروع مکالمه صوتی"}</button><button class="mark-btn" data-action="permissions">مدیریت دسترسی‌ها</button></div></section>
        <section class="mark-card"><div class="mark-card-head"><h3>اتصال Gemini</h3><span class="mark-chip">${esc(health.configured ? "متصل به تنظیمات محلی" : "نیازمند کلید")}</span></div><p>کلید Gemini در فضای محلی همین دستگاه نگهداری می‌شود. برای تغییر یا بررسی کلید، فرم راه‌اندازی را دوباره باز کن.</p><div class="mark-actions" style="margin-top:15px"><button class="mark-btn" data-action="change-key">تغییر کلید</button><button class="mark-btn" data-action="settings">تنظیمات موتور</button></div></section>
        <section class="mark-card"><h3>دسترسی‌ها</h3><p>مجوزهای میکروفون، مشاهده صفحه، دوربین، فایل‌ها، مرورگر و افزونه‌ها جداگانه کنترل می‌شوند.</p><div class="mark-inline" style="margin-top:12px">${Object.entries(permissions).map(([key,value])=>`<span class="mark-chip">${esc(capabilityLabels[key] || key)} · ${value ? "روشن" : "خاموش"}</span>`).join("")}</div><div style="margin-top:13px"><button class="mark-btn" data-action="permissions">بازکردن مجوزها</button></div></section>
        <section class="mark-card"><h3>تنظیمات و حافظه</h3><p>نام دستیار، صدا، دستگاه‌های صوتی، رفتارهای صوتی، providerها، افزونه‌ها و حافظه بلندمدت داخل محیط REPLIK قابل مدیریت‌اند.</p><div class="mark-actions" style="margin-top:13px"><button class="mark-btn" data-action="settings">تنظیمات</button><button class="mark-btn" data-action="memory">حافظه</button><button class="mark-btn" data-action="plugins">افزونه‌ها</button></div></section>
      </div>
      <section class="mark-card"><div class="mark-card-head"><h3>گفت‌وگو با MARK</h3><span class="mark-chip">متن و صدا</span></div><div id="markChat" class="mark-chat"><div class="mark-empty">پس از فعال‌کردن مکالمه، پیام‌ها و پاسخ‌های صوتی اینجا نمایش داده می‌شوند.</div></div><form class="mark-composer" id="markChatForm"><textarea class="mark-textarea" id="markChatInput" placeholder="پیامت را بنویس…" rows="1"></textarea><button class="mark-btn primary" type="submit">ارسال</button></form></section>
      <div class="mark-status-line" id="markNotice"></div>`;
    if (events.some(e=>e.type==="transcript")) {
      const chat=$("markChat");
      chat.innerHTML="";
      for (const e of events.filter(e=>e.type==="transcript").slice(-60)) {
        const div=document.createElement("div");div.className="mark-message "+(e.role==="user"?"user":"assistant");div.textContent=e.text||"";chat.appendChild(div);
      }
    }
  }

  async function renderSettings() {
    const host=$("markPage");
    const s=await api("/settings");
    settings=s;
    const [devices,wake]=await Promise.all([
      api("/audio-devices").catch(()=>({inputs:[""],outputs:[""]})),
      api("/wake/state").catch(()=>({enabled:!!s.wake_word_enabled,ready:false,awake:true}))
    ]);
    const select=(id,label,value,options)=>`<div class="mark-field"><label class="mark-label" for="${id}">${label}</label><select class="mark-select" id="${id}">${options.map(o=>`<option value="${esc(o.value)}" ${String(value)===String(o.value)?"selected":""}>${esc(o.label)}</option>`).join("")}</select></div>`;
    const toggle=(id,label,desc,value)=>`<div class="mark-permission"><div><div class="mark-permission-title">${label}</div><div class="mark-permission-desc">${desc}</div></div><button class="mark-toggle" type="button" role="switch" aria-checked="${value ? "true":"false"}" data-setting-toggle="${id}"><span></span></button></div>`;
    host.innerHTML=`
      <section class="mark-card"><div class="mark-card-head"><h3>هویت دستیار</h3><span class="mark-chip">MARK Profile</span></div><div class="mark-grid"><div class="mark-field"><label class="mark-label" for="markSettingAssistant">نام دستیار</label><input class="mark-input" id="markSettingAssistant" value="${esc(s.assistant_name || "MARK")}"></div><div class="mark-field"><label class="mark-label" for="markSettingUser">نام نمایشی</label><input class="mark-input" id="markSettingUser" value="${esc(s.user_name || "")}"></div></div></section>
      <section class="mark-card"><div class="mark-card-head"><h3>صدا و دستگاه‌ها</h3><span class="mark-chip">Audio</span></div><div class="mark-grid">
        ${select("markVoice","صدای دستیار",s.voice_name,(s.available_voices||[]).map(v=>({value:v,label:v})))}
        ${select("markMic","میکروفون",s.input_device,[{value:"",label:"پیش‌فرض سیستم"},...(devices.inputs||[]).filter(x=>x).map(x=>({value:x,label:x}))])}
        ${select("markSpeaker","خروجی صدا",s.output_device,[{value:"",label:"پیش‌فرض سیستم"},...(devices.outputs||[]).filter(x=>x).map(x=>({value:x,label:x}))])}
        ${select("markResolution","کیفیت تصویر",s.media_resolution,[{value:"default",label:"پیش‌فرض"},{value:"low",label:"پایین"},{value:"medium",label:"متوسط"},{value:"high",label:"بالا"}])}
      </div></section>
      <section class="mark-card"><div class="mark-card-head"><h3>رفتار دستیار</h3><span class="mark-chip">Behavior</span></div>
        ${toggle("wake_word_enabled","کلمه بیدارباش","دستیار تا شنیدن عبارت بیدارباش در حالت خواب بماند.",s.wake_word_enabled)}
        ${toggle("push_to_talk_enabled","فشردن برای صحبت","ورودی میکروفون فقط هنگام نگه‌داشتن کلید تعیین‌شده فعال شود.",s.push_to_talk_enabled)}
        ${toggle("thinking_enabled","تفکر بیشتر","اجازه تفکر بیشتر به مدل زنده در موارد پشتیبانی‌شده.",s.thinking_enabled)}
        ${toggle("proactive_audio","تشخیص مکالمه فعال","مدل تشخیص دهد گفتار ورودی خطاب به دستیار است یا نه.",s.proactive_audio)}
        ${toggle("morning_brief_enabled","گزارش صبحگاهی","خلاصه آغاز روز و موارد زمان‌بندی‌شده فعال باشد.",s.morning_brief_enabled)}
        <div class="mark-divider"></div>
        <div class="mark-row"><div><div class="mark-permission-title">کلمه بیدارباش</div><div class="mark-permission-desc">${wake.ready ? "مدل تشخیص بیدارباش روی دستگاه آماده است." : "برای فعال‌سازی، مدل تشخیص گفتار باید یک‌بار نصب شود."}</div></div><div class="mark-actions">${wake.ready ? '<button class="mark-btn" data-action="manual-wake">بیدار / خواب</button>' : '<button class="mark-btn" data-action="install-wake">دریافت مدل بیدارباش</button>'}</div></div>
        <div class="mark-status-line" id="markWakeStatus"></div>
      </section>
      <section class="mark-card"><div class="mark-card-head"><h3>تنظیمات پیشرفته</h3><span class="mark-chip">Advanced</span></div><label class="mark-label" for="markTurnTuning">Turn tuning · JSON</label><textarea class="mark-textarea" id="markTurnTuning" spellcheck="false">${esc(JSON.stringify(s.turn_tuning || {},null,2))}</textarea><div class="mark-divider"></div><label class="mark-label" for="markUiLook">تنظیمات ظاهری ذخیره‌شده MARK · JSON</label><textarea class="mark-textarea" id="markUiLook" spellcheck="false">${esc(JSON.stringify(s.ui_look || {},null,2))}</textarea></section>
      <div class="mark-row"><span class="mark-status-line" id="markSettingsStatus"></span><button class="mark-btn primary" data-action="save-settings">ذخیره تمام تنظیمات</button></div>`;
  }

  async function renderPermissions() {
    const host=$("markPage");
    const data=await api("/permissions");
    permissions=Object.fromEntries((data.permissions||[]).map(p=>[p.id,Boolean(p.enabled)]));
    permissionDraft={...permissions};
    host.innerHTML=`
      <section class="mark-card">
        <div class="mark-card-head"><h3>مرکز مجوزهای MARK</h3><span class="mark-chip">Local permission center</span></div>
        <p>هر دسترسی مستقل و در حالت پیش‌فرض خاموش است. فقط مواردی را فعال کن که واقعاً لازم داری. تغییرها تا زمان فشردن دکمه تأیید ذخیره نمی‌شوند.</p>
        <div style="margin-top:12px">${(data.permissions||[]).map(p=>`<div class="mark-permission"><div><div class="mark-permission-title">${esc(p.title)}</div><div class="mark-permission-desc">${esc(p.description)}</div></div><button class="mark-toggle" type="button" role="switch" aria-label="${esc("مجوز "+p.title)}" aria-checked="${p.enabled?"true":"false"}" data-permission-toggle="${esc(p.id)}"><span></span></button></div>`).join("")}</div>
        <div class="mark-divider"></div>
        <div class="mark-notice">فعال‌کردن مجوز به‌معنای تأیید خودکار عملیات حساس نیست. ارسال پیام، کلیک‌های مهم و عملیات غیرقابل‌بازگشت همچنان تأیید جداگانه می‌خواهند. مجوز دوربین در این نسخه مسدود است.</div>
        <div class="mark-row" style="margin-top:16px">
          <span class="mark-status-line" id="markPermissionsStatus" aria-live="polite">تغییرات را بررسی و سپس تأیید کن.</span>
          <div class="mark-actions"><button class="mark-btn" type="button" data-action="discard-permissions">بازگردانی</button><button class="mark-btn primary" type="button" data-action="save-permissions">ذخیره و تأیید مجوزها</button></div>
        </div>
        <div class="mark-divider"></div>
        <div class="mark-row"><div><div class="mark-permission-title">داشبورد اتصال از دستگاه دیگر</div><div class="mark-permission-desc">پس از تأیید مجوز «داشبورد شبکه» می‌توانی کلید جفت‌سازی بسازی.</div></div><button class="mark-btn primary" type="button" data-action="start-dashboard" ${permissionDraft.remote_dashboard?"":"disabled"}>ساخت اتصال امن</button></div>
        <div id="markDashboardResult"></div>
        <div class="mark-status-line" id="markNotice" aria-live="polite"></div>
      </section>`;
  }

  async function renderMemory() {
    const host=$("markPage");
    const data=await api("/memory");
    memoryRows=data.entries||[];
    host.innerHTML=`
      <section class="mark-card"><div class="mark-card-head"><h3>حافظه بلندمدت</h3><span class="mark-chip">${(data.entries||[]).length} مورد</span></div>
      <form id="markMemoryForm" class="mark-grid"><div class="mark-field"><label class="mark-label">دسته</label><select class="mark-select" id="markMemoryCategory"><option value="notes">یادداشت</option><option value="identity">هویت</option><option value="preferences">ترجیحات</option><option value="projects">پروژه‌ها</option><option value="relationships">روابط</option><option value="wishes">خواسته‌ها</option></select></div><div class="mark-field"><label class="mark-label">عنوان</label><input class="mark-input" id="markMemoryKey" required maxlength="120"></div><div class="mark-field" style="grid-column:1/-1"><label class="mark-label">مقدار</label><textarea class="mark-textarea" id="markMemoryValue" required maxlength="380"></textarea></div><div class="mark-actions"><button class="mark-btn primary" type="submit">ذخیره در حافظه</button><span class="mark-status-line" id="markMemoryStatus"></span></div></form></section>
      <section class="mark-card"><div class="mark-card-head"><h3>موارد ذخیره‌شده</h3><input class="mark-input" id="markMemorySearch" style="max-width:260px" placeholder="جست‌وجو در حافظه…"></div><div id="markMemoryList" class="mark-list"></div></section>`;
    paintMemory(data.entries||[]);
  }

  function paintMemory(entries) {
    const list=$("markMemoryList");if(!list)return;
    list.innerHTML=(entries.length?entries.map(e=>`<article class="mark-list-item"><div><strong>${esc(e.key)}</strong><small>${esc(e.category)} · ${esc(e.updated||"")}</small><p>${esc(e.value)}</p></div><button class="mark-btn danger" data-action="forget-memory" data-category="${esc(e.category)}" data-key="${esc(e.key)}">حذف</button></article>`).join(""):'<div class="mark-empty">حافظه هنوز موردی ندارد.</div>');
  }

  async function renderProviders() {
    const host=$("markPage");
    const data=await api("/providers");
    providers=data.providers||[];
    const settings=data;
    host.innerHTML=`
      <section class="mark-card"><div class="mark-card-head"><h3>مسیرهای مدل و تأمین‌کننده</h3><span class="mark-chip">Provider registry</span></div>
      <div class="mark-grid"><div class="mark-field"><label class="mark-label" for="markProviderMode">روش اجرا</label><select class="mark-select" id="markProviderMode"><option value="gemini" ${settings.mode==="gemini"?"selected":""}>Gemini Live</option><option value="pipeline" ${settings.mode==="pipeline"?"selected":""}>Pipeline · STT / LLM / TTS</option></select></div><div class="mark-field"><label class="mark-label" for="markProviderSidecar">مدل جانبی</label><input class="mark-input" id="markProviderSidecar" value="${esc(settings.sidecar||"")}" placeholder="شناسه provider"></div><div class="mark-field"><label class="mark-label" for="markProviderCoding">مدل کدنویسی</label><input class="mark-input" id="markProviderCoding" value="${esc(settings.coding||"")}" placeholder="شناسه provider"></div><div class="mark-field"><label class="mark-label" for="markProviderPipeline">Pipeline slots · JSON</label><textarea class="mark-textarea" id="markProviderPipeline">${esc(JSON.stringify(settings.pipeline||{},null,2))}</textarea></div></div>
      <div class="mark-row"><label class="mark-inline"><input id="markSidecarFirst" type="checkbox" ${settings.sidecar_first?"checked":""}> استفاده از مدل جانبی پیش از Gemini</label><button class="mark-btn primary" data-action="save-provider-mode">ذخیره مسیر مدل</button></div>
      </section>
      <section class="mark-card"><div class="mark-card-head"><h3>اتصال‌های موجود</h3><span class="mark-chip">${providers.length} provider</span></div><div class="mark-plugin-grid">${providers.map(p=>`<article class="mark-plugin"><div class="mark-plugin-title">${esc(p.name)} <span class="mark-chip">${esc(p.id)}</span></div><div class="mark-plugin-desc">${esc(p.description||"")}</div><div class="mark-provider-fields" style="margin-top:10px">${(p.fields||[]).map(field=>providerField(p,field)).join("")}</div></article>`).join("")||'<div class="mark-empty">هیچ provider قابل‌بارگذاری پیدا نشد.</div>'}</div><div class="mark-actions" style="margin-top:12px"><button class="mark-btn primary" data-action="save-provider-creds">ذخیره اتصال‌ها</button><span class="mark-status-line" id="markProviderStatus"></span></div></section>`;
  }

  function providerField(provider, field) {
    const key=String(field.key||"");
    const kind=String(field.kind||field.type||"text").toLowerCase();
    if(!key)return "";
    const value=(provider.config||{})[key]||"";
    const configured=Boolean((provider.config||{})[key+"_configured"]);
    const inputType=(kind==="secret"||kind==="password"||kind==="token")?"password":(kind==="number"?"number":"text");
    if(kind==="toggle" || kind==="boolean" || kind==="bool"){
      return `<div class="mark-field"><label class="mark-permission"><span class="mark-permission-title">${esc(field.label||key)}</span><input type="checkbox" data-provider-id="${esc(provider.id)}" data-provider-key="${esc(key)}" ${value?"checked":""}></label></div>`;
    }
    const type=(kind==="choice"||kind==="select")?"select":"input";
    if(type==="select"){
      const choices=field.choices||field.options||[];
      return `<div class="mark-field"><label class="mark-label">${esc(field.label||key)}</label><select class="mark-select" data-provider-id="${esc(provider.id)}" data-provider-key="${esc(key)}">${choices.map(choice=>{const v=typeof choice==="string"?choice:choice.value;const label=typeof choice==="string"?choice:choice.label;return `<option value="${esc(v)}" ${String(value)===String(v)?"selected":""}>${esc(label)}</option>`}).join("")}</select></div>`;
    }
    return `<div class="mark-field"><label class="mark-label">${esc(field.label||key)}</label><input class="mark-input" type="${inputType}" data-provider-id="${esc(provider.id)}" data-provider-key="${esc(key)}" value="${esc(value)}" placeholder="${configured?"مقدار تنظیم شده است":esc(field.placeholder||"")}" autocomplete="off"></div>`;
  }

  async function renderPlugins() {
    const host=$("markPage");
    const data=await api("/plugins");
    plugins=data.plugins||[];
    pluginSettings=data.settings||[];
    const forms=pluginSettings.map(section=>`<details class="mark-card"><summary style="cursor:pointer;font-size:12px;font-weight:700">${esc(section.title||section.plugin)}</summary><div class="mark-provider-fields" style="margin-top:14px">${(section.fields||[]).map(field=>pluginField(section,field)).join("")}</div><div class="mark-actions"><button class="mark-btn" data-action="save-plugin-settings" data-namespace="${esc(section.namespace)}">ذخیره تنظیمات</button>${section.action?.available?'<button class="mark-btn" data-action="test-plugin" data-namespace="'+esc(section.namespace)+'">آزمایش اتصال</button>':""}</div></details>`).join("");
    host.innerHTML=`
      <section class="mark-card"><div class="mark-card-head"><h3>مدیریت افزونه‌ها</h3><span class="mark-chip">${plugins.filter(p=>p.valid).length} فعال از ${plugins.length}</span></div><p>برای اجرای افزونه‌ها، مجوز «افزونه‌ها» را در تب دسترسی‌ها روشن کن. فعال‌سازی یک افزونه، مجوزهای جداگانه ابزارهای آن را دور نمی‌زند.</p><div class="mark-plugin-grid" style="margin-top:13px">${plugins.map(p=>`<article class="mark-plugin ${p.valid?"":"invalid"}"><div class="mark-row"><div class="mark-plugin-title">${esc(p.name)}</div><button class="mark-toggle" role="switch" aria-checked="${p.enabled?"true":"false"}" data-plugin-toggle="${esc(p.name)}" ${p.valid?"":"disabled"}><span></span></button></div><div class="mark-plugin-desc">${esc(p.description||p.error||"")}</div><small class="mark-muted">${p.valid?"بارگذاری شد":esc(p.error||"نامعتبر")} · ${p.builtin?"قابلیت داخلی":esc(p.file||"")}</small></article>`).join("")||'<div class="mark-empty">افزونه‌ای نصب نشده است.</div>'}</div></section>
      <section class="mark-page"><div class="mark-card-head"><h3>تنظیمات افزونه‌ها</h3><span class="mark-chip">${pluginSettings.length} بخش</span></div>${forms||'<div class="mark-card"><div class="mark-empty">افزونه‌ای تنظیمات قابل‌ویرایش تعریف نکرده است.</div></div>'}</section>
      <div class="mark-status-line" id="markPluginStatus"></div>`;
  }

  function pluginField(section, field) {
    const key=String(field.key||"");if(!key)return "";
    const value=(section.values||{})[key] ?? "";
    const type=String(field.type||field.kind||"text").toLowerCase();
    if(type==="toggle"||type==="boolean"||type==="bool")return `<label class="mark-permission"><span class="mark-permission-title">${esc(field.label||key)}</span><input type="checkbox" data-plugin-ns="${esc(section.namespace)}" data-plugin-key="${esc(key)}" ${value?"checked":""}></label>`;
    if(type==="choice"||type==="select")return `<div class="mark-field"><label class="mark-label">${esc(field.label||key)}</label><select class="mark-select" data-plugin-ns="${esc(section.namespace)}" data-plugin-key="${esc(key)}">${(field.choices||[]).map(choice=>{const v=typeof choice==="string"?choice:choice.value;return `<option value="${esc(v)}" ${String(value)===String(v)?"selected":""}>${esc(typeof choice==="string"?choice:choice.label)}</option>`}).join("")}</select></div>`;
    const secret=["secret","password","token"].includes(type);
    const configured=Boolean((section.values||{})[key+"_configured"]);
    return `<div class="mark-field"><label class="mark-label">${esc(field.label||key)}</label><input class="mark-input" type="${secret?"password":"text"}" data-plugin-ns="${esc(section.namespace)}" data-plugin-key="${esc(key)}" value="${esc(secret?"":value)}" placeholder="${secret && configured ? "مقدار تنظیم شده است" : esc(field.placeholder||"")}" autocomplete="off"></div>`;
  }

  async function renderTools() {
    const host=$("markPage");
    const data=await api("/tools");
    const tools=data.tools||[];
    const labels={
      microphone:"میکروفون",screen_capture:"مشاهده صفحه",camera:"دوربین",
      desktop_control:"کنترل دسکتاپ",browser_control:"کنترل مرورگر",
      file_access:"فایل‌ها",web_access:"وب",plugins:"افزونه‌ها"
    };
    host.innerHTML=`
      <section class="mark-card"><div class="mark-card-head"><h3>ابزارها و قابلیت‌های موتور</h3><span class="mark-chip">${tools.length} ابزار</span></div>
      <p>این فهرست از registry واقعی سورس MARK ساخته می‌شود. هر ابزار حساس به مجوز خودش متصل است؛ فعال‌بودن یک ابزار به‌تنهایی مجوز استفاده از آن را صادر نمی‌کند.</p>
      <div class="mark-plugin-grid" style="margin-top:14px">${tools.map(tool=>{
        const enabled=tool.permission_enabled!==false;
        const permission=tool.required_permission;
        return `<article class="mark-plugin ${enabled?"":"invalid"}"><div class="mark-row"><div class="mark-plugin-title">${esc(tool.name||"tool")}</div><span class="mark-chip">${permission?esc(labels[permission]||permission):"بدون مجوز ویژه"}</span></div><div class="mark-plugin-desc">${esc(tool.description||"")}</div><small class="mark-muted">${permission?(enabled?"مجوز فعال است":"ابتدا مجوز را روشن کن"):"قابل استفاده"}</small></article>`;
      }).join("")||'<div class="mark-empty">برای بارگذاری ابزارها، بسته MARK را اجرا کن.</div>'}</div>
      <div class="mark-actions" style="margin-top:14px"><button class="mark-btn" data-action="permissions">مدیریت مجوزها</button><button class="mark-btn" data-action="reload-tools">بازخوانی ابزارها</button></div></section>`;
  }

  async function renderActivity() {
    const host=$("markPage");
    host.innerHTML=`<section class="mark-card"><div class="mark-card-head"><h3>گزارش فعالیت</h3><button class="mark-btn" data-action="clear-activity">پاک‌کردن فهرست</button></div><div class="mark-activity" id="markActivity"></div></section>`;
    const box=$("markActivity");
    box.innerHTML=events.map(e=>`<div class="mark-activity-row">${esc(new Date(e.time).toLocaleTimeString())} · ${esc(e.text||e.type)}</div>`).join("")||'<div class="mark-empty">هنوز رویدادی ثبت نشده است.</div>';
  }

  async function refreshPageData() {
    try {
      if(page==="overview")await refreshHealth();
      else if(page==="permissions")await renderPermissions();
      else if(page==="settings")await renderSettings();
      else if(page==="memory")await renderMemory();
      else if(page==="providers")await renderProviders();
      else if(page==="plugins")await renderPlugins();
      else if(page==="tools")await renderTools();
    } catch(error) { showNotice(error.message,true); }
  }

  async function startVoice() {
    if(busy)return;
    busy=true;
    try {
      if(!serviceReady) {
        await openPage("settings");
        showNotice("برای روشن‌کردن MARK، ابتدا در تنظیمات وابستگی‌ها را نصب و مجوزهای لازم را تأیید کنید.");
        return;
      }
      const health=await api("/health");
      configured=Boolean(health.configured);
      permissions=health.permissions||permissions;
      if(!configured) {
        await openPage("overview");
        showNotice("ابتدا کلید Gemini را در راه‌اندازی MARK ثبت کنید.");
        return;
      }
      if(!permissions.microphone) {
        await openPage("permissions");
        showNotice("برای شروع دستیار صوتی، مجوز میکروفون را فعال و تأیید کنید.");
        return;
      }
      await api("/voice/start",{method:"POST",body:"{}"});
      voiceState="running";
      muted=false;
      statusHud("MARK CONNECTING",true);
      setState("starting","در حال اتصال به Gemini Live…");
      pushActivity("درخواست شروع مکالمه صوتی ثبت شد.");
    } catch(error) {
      showNotice(error.message,true);
    } finally { busy=false; }
  }

  async function stopVoice() {
    if(busy)return;
    busy=true;
    let stopError = null;
    try {
      if(serviceReady)await api("/voice/stop",{method:"POST",body:"{}"});
    } catch(error) {
      stopError = error;
    }
    // The retained ORBIT HUD is the one visible control surface for both
    // MARK's conversation and any active desktop/pointer/browser session.
    try {
      await window.REPLIK_ORBIT?.stopAll?.();
    } catch(error) {
      stopError = stopError || error;
    }
    voiceState="stopped";
    muted=false;
    setState("stopped","همه کنترل‌های فعال متوقف شدند");
    statusHud("MARK STOPPED",false);
    hideHud();
    if(stopError)showNotice(stopError.message || String(stopError),true);
    busy=false;
  }

  async function toggleVoice() {
    if(voiceState==="running")await stopVoice();
    else await startVoice();
    if(page==="overview")await renderOverview();
  }

  async function saveKey(form) {
    const keyInput=$("markGeminiKey");
    const status=$("markKeyStatus");
    const key=keyInput?.value?.trim()||"";
    if(!key){status.textContent="کلید را وارد کن.";return;}
    const button=form.querySelector('button[type="submit"]');
    button.disabled=true;status.textContent="در حال بررسی کلید با Gemini…";
    try {
      const payload={gemini_api_key:key,assistant_name:$("markAssistantName")?.value||"MARK",user_name:$("markUserName")?.value||""};
      await api("/setup",{method:"POST",body:JSON.stringify(payload)});
      keyInput.value="";
      configured=true;
      status.textContent="کلید تأیید و به‌صورت محلی ذخیره شد.";
      pushActivity("کلید Gemini با موفقیت ثبت شد.");
      await refreshHealth();
      await renderOverview();
    } catch(error) {
      keyInput.value="";
      status.textContent=error.message;
      status.classList.add("error");
    } finally { button.disabled=false; }
  }

  async function saveSettings() {
    const status=$("markSettingsStatus");
    try {
      const turn=JSON.parse($("markTurnTuning").value||"{}");
      const look=JSON.parse($("markUiLook").value||"{}");
      const payload={
        assistant_name:$("markSettingAssistant").value,
        user_name:$("markSettingUser").value,
        voice_name:$("markVoice").value,
        input_device:$("markMic").value,
        output_device:$("markSpeaker").value,
        media_resolution:$("markResolution").value,
        turn_tuning:turn,
        ui_look:look,
      };
      root.querySelectorAll("[data-setting-toggle]").forEach(button=>payload[button.dataset.settingToggle]=button.getAttribute("aria-checked")==="true");
      const result=await api("/settings",{method:"PATCH",body:JSON.stringify(payload)});
      status.textContent=result.wake_result==="need_download"
        ? "تنظیمات ذخیره شد؛ برای کلمه بیدارباش ابتدا مدل را دریافت کن."
        : "تمام تنظیمات ذخیره شد.";
      settings=await api("/settings");
      pushActivity("تنظیمات MARK به‌روزرسانی شد.");
    } catch(error) { status.textContent=error.message;status.classList.add("error"); }
  }

  async function savePermissions() {
    const values={};
    root.querySelectorAll("[data-permission-toggle]").forEach(button=>values[button.dataset.permissionToggle]=button.getAttribute("aria-checked")==="true");
    const status=$("markPermissionsStatus");
    const saveButton=root.querySelector('[data-action="save-permissions"]');
    if(saveButton)saveButton.disabled=true;
    try {
      const data=await api("/permissions",{method:"PATCH",body:JSON.stringify({permissions:values})});
      permissions=Object.fromEntries(Object.entries(data.permissions||values).map(([key,value])=>[key,Boolean(typeof value==="object"?value.enabled:value)]));
      permissionDraft={...permissions};
      if(status)status.textContent="مجوزها ذخیره و تأیید شدند.";
      const dashboardButton=root.querySelector('[data-action="start-dashboard"]');
      if(dashboardButton)dashboardButton.disabled=!permissions.remote_dashboard;
      pushActivity("مجوزهای MARK پس از تأیید کاربر ذخیره شدند.");
      return true;
    } catch(error) {
      if(status){status.textContent=error.message;status.classList.add("error");}
      return false;
    } finally {
      if(saveButton?.isConnected)saveButton.disabled=false;
    }
  }

  async function saveMemory(form) {
    const status=$("markMemoryStatus");
    try {
      await api("/memory",{method:"POST",body:JSON.stringify({
        category:$("markMemoryCategory").value,
        key:$("markMemoryKey").value,
        value:$("markMemoryValue").value
      })});
      $("markMemoryKey").value="";$("markMemoryValue").value="";
      status.textContent="حافظه ذخیره شد.";
      await renderMemory();
    } catch(error) { status.textContent=error.message; }
  }

  async function sendChat(form) {
    const input=$("markChatInput");
    const value=input.value.trim();
    if(!value)return;
    try {
      await api("/chat",{method:"POST",body:JSON.stringify({text:value})});
      appendMessage("user",value);
      input.value="";
    } catch(error) { showNotice(error.message,true); }
  }

  function collectFields(selector,groupKey) {
    const group={};
    root.querySelectorAll(selector).forEach(input=>{
      const key=input.dataset[groupKey];
      const provider=input.dataset.providerId||input.dataset.pluginNs;
      if(!group[provider])group[provider]={};
      if(input.type==="checkbox")group[provider][key]=input.checked;
      else if((input.type==="password") && input.value==="")return;
      else group[provider][key]=input.value;
    });
    return group;
  }

  async function saveProviders() {
    try {
      const creds=collectFields("[data-provider-id][data-provider-key]","providerKey");
      const existing={};
      root.querySelectorAll("[data-provider-id][data-provider-key]").forEach(input=>{
        const id=input.dataset.providerId,key=input.dataset.providerKey;
        if(!existing[id])existing[id]={};
        if(input.type==="password" && !input.value)return;
        existing[id][key]=input.type==="checkbox"?input.checked:input.value;
      });
      const pipeline=JSON.parse($("markProviderPipeline").value||"{}");
      await api("/providers",{method:"PATCH",body:JSON.stringify({
        mode:$("markProviderMode").value,
        sidecar:$("markProviderSidecar").value,
        coding:$("markProviderCoding").value,
        sidecar_first:$("markSidecarFirst").checked,
        pipeline,
        creds:existing
      })});
      $("markProviderStatus").textContent="تنظیمات provider ذخیره شد.";
      await renderProviders();
    } catch(error) { $("markProviderStatus").textContent=error.message; }
  }

  async function savePluginSettings(namespace) {
    const values={};
    root.querySelectorAll("[data-plugin-ns]").forEach(input=>{
      if(input.dataset.pluginNs!==namespace)return;
      const key=input.dataset.pluginKey;
      if(input.type==="password" && input.value==="")return;
      values[key]=input.type==="checkbox"?input.checked:input.value;
    });
    try { await api("/plugins/"+encodeURIComponent(namespace)+"/settings",{method:"PATCH",body:JSON.stringify(values)});$("markPluginStatus").textContent="تنظیمات افزونه ذخیره شد."; }
    catch(error){$("markPluginStatus").textContent=error.message;}
  }

  async function handleRootClick(event) {
    const permissionToggle = event.target.closest("[data-permission-toggle]");
    if(permissionToggle){
      const enabled = permissionToggle.getAttribute("aria-checked") !== "true";
      permissionToggle.setAttribute("aria-checked", enabled ? "true" : "false");
      permissionDraft[permissionToggle.dataset.permissionToggle]=enabled;
      const status=$("markPermissionsStatus");
      if(status){status.textContent="تغییرات ذخیره‌نشده است؛ برای اعمال، «ذخیره و تأیید مجوزها» را بزن.";status.classList.remove("error");}
      return;
    }
    const settingToggle = event.target.closest("[data-setting-toggle]");
    if(settingToggle){
      const enabled = settingToggle.getAttribute("aria-checked") !== "true";
      settingToggle.setAttribute("aria-checked", enabled ? "true" : "false");
      return;
    }
    const pluginToggle = event.target.closest("[data-plugin-toggle]");
    if(pluginToggle){
      const enabled = pluginToggle.getAttribute("aria-checked") !== "true";
      pluginToggle.setAttribute("aria-checked", enabled ? "true" : "false");
      try {
        await api("/plugins/"+encodeURIComponent(pluginToggle.dataset.pluginToggle)+"/enabled", {method:"PATCH",body:JSON.stringify({enabled})});
        pushActivity("وضعیت افزونه "+pluginToggle.dataset.pluginToggle+" تغییر کرد.");
      } catch(error) {
        pluginToggle.setAttribute("aria-checked", enabled ? "false" : "true");
        showNotice(error.message,true);
      }
      return;
    }
    const voice=event.target.closest("#markVoiceButton,[data-action='voice-toggle']");
    if(voice){event.preventDefault();await toggleVoice();return;}
    const nav=event.target.closest("[data-mark-page]");
    if(nav){openPage(nav.dataset.markPage);return;}
    const action=event.target.closest("[data-action]");
    if(!action)return;
    switch(action.dataset.action){
      case "start-service": {
        const button=action;
        const status=$("markSetupStatus")||$("markNotice");
        if(button)button.disabled=true;
        if(status){status.textContent="";status.hidden=true;status.classList.remove("error");}
        showInstallProgress();
        try {
          await ensureService();
          await refreshHealth();
          await renderPage();
        } catch(error) {
          if(status){status.hidden=false;status.textContent="نصب وابستگی‌های MARK کامل نشد. لطفاً دوباره تلاش کنید.";status.title=error?.message || String(error);status.classList.add("error");}
          else showNotice("نصب وابستگی‌های MARK کامل نشد. لطفاً دوباره تلاش کنید.",true);
        } finally {
          hideInstallProgress();
          if(status?.isConnected)status.hidden=false;
          if(button?.isConnected)button.disabled=false;
        }
        break;
      }
      case "goto-settings":openPage("settings");break;
      case "goto-permissions":openPage("permissions");break;
      case "save-permissions":await savePermissions();break;
      case "discard-permissions":await renderPermissions();break;
      case "permissions":openPage("permissions");break;
      case "settings":openPage("settings");break;
      case "memory":openPage("memory");break;
      case "plugins":openPage("plugins");break;
      case "tools":openPage("tools");break;
      case "change-key":configured=false;openPage("overview");break;
      case "save-settings":await saveSettings();break;
      case "mute-toggle":
        try {
          const requested = !muted;
          const result = await api("/voice/mute",{method:"POST",body:JSON.stringify({muted:requested})});
          muted = Boolean(result.muted);
          setState(voiceState, muted ? "میکروفون بی‌صداست" : "مکالمه فعال است");
        } catch(error) { showNotice(error.message,true); }
        break;
      case "start-dashboard": {
        const result=$("markDashboardResult");
        if(result)result.innerHTML='<div class="mark-status-line">در حال آماده‌سازی داشبورد…</div>';
        try{
          const data=await api("/dashboard/pair",{method:"POST",body:"{}"});
          if(result)result.innerHTML=`<div class="mark-notice" style="margin-top:12px"><div><strong>آدرس اتصال</strong><div style="margin-top:5px;direction:ltr;overflow-wrap:anywhere">${esc(data.url)}</div></div><div style="margin-top:12px"><strong>کلید جفت‌سازی</strong><div style="margin-top:5px;font-family:var(--font-mono,monospace);letter-spacing:.12em">${esc(data.pairing_key)}</div></div><div class="mark-actions" style="margin-top:12px"><button class="mark-btn" data-action="copy-dashboard-key" data-copy="${esc(data.pairing_key)}">کپی کلید</button><button class="mark-btn" data-action="copy-dashboard-url" data-copy="${esc(data.auto_login_url)}">کپی لینک اتصال</button></div>${data.warning?`<div style="margin-top:10px">${esc(data.warning)}</div>`:""}</div>`;
        }catch(error){if(result)result.innerHTML=`<div class="mark-notice error">${esc(error.message)}</div>`;}
        break;
      }
      case "copy-dashboard-key":
      case "copy-dashboard-url":
        try{await navigator.clipboard.writeText(action.dataset.copy||"");showNotice("در کلیپ‌بورد کپی شد.");}
        catch(_){showNotice("کپی خودکار در دسترس نیست. متن را انتخاب و کپی کن.");}
        break;
      case "install-wake": {
        const status=$("markWakeStatus");
        if(status)status.textContent="در حال دریافت مدل بیدارباش…";
        try{
          const result=await api("/wake/install",{method:"POST",body:"{}"});
          if(status)status.textContent=result.message || (result.ok ? "مدل نصب شد." : "نصب مدل کامل نشد.");
          await renderSettings();
        }catch(error){if(status)status.textContent=error.message;}
        break;
      }
      case "manual-wake": {
        try{
          const result=await api("/wake/manual",{method:"POST",body:"{}"});
          const status=$("markWakeStatus");
          if(status)status.textContent=result.awake ? "دستیار بیدار است." : "دستیار در حالت خواب است.";
        }catch(error){showNotice(error.message,true);}
        break;
      }
      case "save-provider-mode":await saveProviders();break;
      case "save-provider-creds":await saveProviders();break;
      case "forget-memory":
        if(confirm("این مورد از حافظه MARK حذف شود؟")){
          try{await api("/memory/"+encodeURIComponent(action.dataset.category)+"/"+encodeURIComponent(action.dataset.key),{method:"DELETE"});await renderMemory();}catch(error){showNotice(error.message,true);}
        }break;
      case "save-plugin-settings":await savePluginSettings(action.dataset.namespace);break;
      case "test-plugin": {
        try{
          const values={};
          root.querySelectorAll("[data-plugin-ns]").forEach(input=>{if(input.dataset.pluginNs===action.dataset.namespace && !(input.type==="password"&&!input.value))values[input.dataset.pluginKey]=input.type==="checkbox"?input.checked:input.value;});
          const result=await api("/plugins/"+encodeURIComponent(action.dataset.namespace)+"/test",{method:"POST",body:JSON.stringify(values)});
          $("markPluginStatus").textContent=result.message;
        }catch(error){$("markPluginStatus").textContent=error.message;}
        break;
      }
      case "reload-tools":await renderTools();break;
      case "clear-activity":events=[];await renderActivity();break;
      case "output-close":$("markOutputPanel")?.remove();break;
    }
  }

  function handleRootInput(event) {
    if(event.target?.id === "markMemorySearch"){
      const query=event.target.value.trim().toLocaleLowerCase();
      const filtered=!query?memoryRows:memoryRows.filter(row=>
        [row.key,row.value,row.category].some(value=>String(value||"").toLocaleLowerCase().includes(query))
      );
      paintMemory(filtered);
    }
  }

  async function handleRootChange(event) {
    // Switch buttons are handled by the delegated click listener.
  }

  async function handleRootSubmit(event) {
    const keyForm=event.target.closest("#markKeyForm");
    if(keyForm){event.preventDefault();await saveKey(keyForm);return;}
    const memoryForm=event.target.closest("#markMemoryForm");
    if(memoryForm){event.preventDefault();await saveMemory(memoryForm);return;}
    const chatForm=event.target.closest("#markChatForm");
    if(chatForm){event.preventDefault();await sendChat(chatForm);return;}
  }

  async function activateMark(next="overview", startVoiceNow=false) {
    if(!ensureDom())return;
    openPage(next);
    // Opening MARK or its access center must never silently install packages
    // or start the local engine. Runtime preparation is an explicit settings action.
    if(startVoiceNow)await startVoice();
  }

  document.addEventListener("click",event=>{
    const mark=event.target.closest('[data-nav="mark"]');
    if(mark){event.preventDefault();event.stopImmediatePropagation();void activateMark("overview");return;}
    const access=event.target.closest('[data-nav="mark-permissions"]');
    if(access){event.preventDefault();event.stopImmediatePropagation();void activateMark("permissions");return;}
    const launch=event.target.closest("#skydiveBtn");
    if(launch){event.preventDefault();event.stopImmediatePropagation();void activateMark("overview",true);return;}
    const stop=event.target.closest("#skydiveStopBtn");
    if(stop){event.preventDefault();event.stopImmediatePropagation();void stopVoice();return;}
    const other=event.target.closest(".nav-item[data-nav]");
    if(other && !["mark","mark-permissions"].includes(other.dataset.nav))hidePage();
  },true);

  document.addEventListener("keydown",event=>{
    if(event.ctrlKey && event.code==="Space"){
      event.preventDefault();event.stopImmediatePropagation();
      void activateMark("overview",true);
    }
  },true);

  document.addEventListener("DOMContentLoaded",()=>{ensureDom();});
  if(document.readyState!=="loading")ensureDom();
  window.addEventListener("beforeunload",()=>{if(statusTimer)clearInterval(statusTimer);closeEvents();});
  window.REPLIK_MARK=Object.freeze({
    open: (next="overview")=>activateMark(next),
    start: ()=>activateMark("overview",true),
    stop: ()=>stopVoice(),
    status: ()=>({serviceReady,configured,voiceState})
  });
})();