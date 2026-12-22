/* REPLIK / ORBIT native bridge.
 * UI code must use this adapter instead of calling Tauri commands directly.
 * Sessions and every capability are opt-in; capabilities start disabled.
 */
(() => {
  "use strict";
  const ALLOWED_CAPABILITIES = new Set(["screen_preview", "pointer_control", "app_control"]);
  function invoke(command, args) {
    const nativeInvoke = window.__TAURI__?.core?.invoke;
    if (typeof nativeInvoke !== "function") {
      return Promise.reject(new Error("قابلیت ORBIT فقط در نسخه دسکتاپ REPLIK در دسترس است."));
    }
    return nativeInvoke(command, args);
  }
  const api = Object.freeze({
    getStatus() { return invoke("orbit_get_status"); },
    startSession() { return invoke("orbit_start_session"); },
    openApp(appId) { return invoke("orbit_open_app", { appId }); },
    openUrl(url) { return invoke("orbit_open_url", { url }); },
    googleSearch(query) { return invoke("orbit_google_search", { query }); },
    setPermission(capability, enabled) {
      if (!ALLOWED_CAPABILITIES.has(capability)) return Promise.reject(new Error("نوع دسترسی ORBIT معتبر نیست."));
      if (typeof enabled !== "boolean") return Promise.reject(new TypeError("وضعیت دسترسی باید روشن یا خاموش باشد."));
      return invoke("orbit_set_permission", { capability, enabled });
    },
    setPointerResumeDelay(delayMs) {
      if (!Number.isInteger(delayMs) || delayMs < 500 || delayMs > 5000) return Promise.reject(new RangeError("زمان بازگشت کنترل باید بین ۵۰۰ تا ۵۰۰۰ میلی‌ثانیه باشد."));
      return invoke("orbit_set_pointer_resume_delay", { delayMs });
    },
    noteHumanInput() { return invoke("orbit_note_human_input"); },
    resumePointerIfIdle() { return invoke("orbit_resume_pointer_if_idle"); },
    movePointer(x, y) {
      if (!Number.isInteger(x) || !Number.isInteger(y)) return Promise.reject(new TypeError("مختصات نشانگر باید عدد صحیح باشند."));
      return invoke("orbit_pointer_move", { x, y });
    },
    clickPrimary() { return invoke("orbit_pointer_click"); },
    stopAll() { return invoke("orbit_stop_all"); },
  });
  Object.defineProperty(window, "REPLIK_ORBIT", {
    value: api, configurable: false, enumerable: false, writable: false,
  });
})();
