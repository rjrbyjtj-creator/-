(() => {
  "use strict";
  const api = window.__TAURI__ && window.__TAURI__.core;
  if (!api || typeof api.invoke !== "function") return;

  try {
    if (sessionStorage.getItem("replik.desktop.update.checked") === "1") return;
    sessionStorage.setItem("replik.desktop.update.checked", "1");
  } catch {}

  function addStyles() {
    if (document.getElementById("replik-desktop-update-style")) return;
    const style = document.createElement("style");
    style.id = "replik-desktop-update-style";
    style.textContent = [
      "#replik-desktop-update{position:fixed;z-index:2147483000;right:18px;bottom:18px;width:min(390px,calc(100vw - 36px));padding:16px;border:1px solid rgba(130,150,180,.28);border-radius:16px;background:rgba(20,25,36,.97);color:#f5f7fb;box-shadow:0 18px 55px rgba(0,0,0,.28);font:13px/1.8 Vazirmatn,Tahoma,sans-serif;direction:rtl}",
      "#replik-desktop-update strong{display:block;font-size:14px;margin-bottom:3px}",
      "#replik-desktop-update p{margin:0 0 12px;color:#c4ccda}",
      "#replik-desktop-update .actions{display:flex;gap:8px;align-items:center}",
      "#replik-desktop-update button{border:0;border-radius:9px;padding:8px 13px;font:inherit;cursor:pointer}",
      "#replik-desktop-update .install{background:#ef7d22;color:#fff;font-weight:700}",
      "#replik-desktop-update .later{background:rgba(255,255,255,.09);color:#e4e9f1}",
      "#replik-desktop-update .status{margin-top:8px;color:#f6c58d;min-height:1.5em}"
    ].join("");
    document.head.appendChild(style);
  }

  function autoCheckEnabled() {
    for (const key of ["codex_workspace_prefs_v1", "replik_workspace_prefs_v2"]) {
      try {
        const prefs = JSON.parse(localStorage.getItem(key) || "{}");
        if (prefs?.settings?.autoUpdate === false) return false;
      } catch {}
    }
    return true;
  }

  async function getVersion() {
    return api.invoke("get_app_version");
  }

  async function install() {
    return api.invoke("install_update");
  }

  function showUpdate(info) {
    if (document.getElementById("replik-desktop-update")) return;
    addStyles();
    const box = document.createElement("section");
    box.id = "replik-desktop-update";
    const heading = document.createElement("strong");
    heading.textContent = "نسخه جدید REPLIK آماده است";
    const detail = document.createElement("p");
    detail.textContent = "نسخه " + info.version + " در دسترس است. برای دریافت و نصب، دکمه زیر را انتخاب کنید.";
    const actions = document.createElement("div");
    actions.className = "actions";
    const install = document.createElement("button");
    install.className = "install";
    install.textContent = "دریافت و نصب";
    const later = document.createElement("button");
    later.className = "later";
    later.textContent = "بعداً";
    const status = document.createElement("div");
    status.className = "status";
    status.setAttribute("role", "status");
    later.addEventListener("click", () => box.remove());
    install.addEventListener("click", async () => {
      install.disabled = true;
      later.disabled = true;
      status.textContent = "در حال دریافت و نصب به‌روزرسانی امن…";
      try {
        await api.invoke("install_update");
        status.textContent = "به‌روزرسانی دریافت شد؛ برنامه در حال راه‌اندازی مجدد است.";
      } catch (error) {
        status.textContent = "نصب انجام نشد: " + String(error);
        install.disabled = false;
        later.disabled = false;
      }
    });
    actions.append(install, later);
    box.append(heading, detail, actions, status);
    document.body.appendChild(box);
  }

  async function check(options = {}) {
    try {
      const update = await api.invoke("check_for_update");
      if (update && update.version && options.notify !== false) showUpdate(update);
      return update || null;
    } catch (error) {
      console.warn("[REPLIK desktop] Update check failed:", error);
      if (options.throwOnError) throw error;
      return null;
    }
  }

  window.REPLIK_UPDATER = Object.freeze({ check, install, getVersion });

  async function automaticCheck() {
    if (autoCheckEnabled()) await check();
    window.setInterval(() => {
      if (autoCheckEnabled()) check();
    }, 6 * 60 * 60 * 1000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", automaticCheck, { once: true });
  } else {
    automaticCheck();
  }
})();
