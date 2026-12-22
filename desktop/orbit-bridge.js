/* REPLIK / ORBIT native bridge.
 * UI code must use this adapter instead of calling Tauri commands directly.
 * Sessions and every capability are opt-in; capabilities start disabled.
 */
(() => {
  "use strict";
  const ALLOWED_CAPABILITIES = new Set(["screen_preview", "pointer_control", "app_control", "browser_control", "microphone_control"]);
  function invoke(command, args) {
    const nativeInvoke = window.__TAURI__?.core?.invoke;
    if (typeof nativeInvoke !== "function") {
      return Promise.reject(new Error("قابلیت ORBIT فقط در نسخه دسکتاپ REPLIK در دسترس است."));
    }
    return nativeInvoke(command, args);
  }
  const api = Object.freeze({
    getStatus() { return invoke("orbit_get_status"); },
    modelGetConfig() { return invoke("orbit_model_get_config"); },
    modelSetConfig(baseUrl, model) {
      if (typeof baseUrl !== "string" || baseUrl.length > 240 || !/^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?(?:\/[^\\s?#]*)?$/.test(baseUrl.trim())) return Promise.reject(new TypeError("فقط نشانی HTTP محلی مانند http://127.0.0.1:11434/v1 مجاز است."));
      if (typeof model !== "string" || !model.trim() || model.length > 160) return Promise.reject(new TypeError("نام مدل معتبر نیست."));
      return invoke("orbit_model_set_config", { baseUrl, model });
    },
    modelTest() { return invoke("orbit_model_test"); },
    modelChat(messages) {
      if (!Array.isArray(messages) || messages.length < 1 || messages.length > 32) return Promise.reject(new TypeError("تعداد پیام‌های مدل محلی معتبر نیست."));
      const allowedRoles = new Set(["system", "user", "assistant"]);
      let total = 0;
      for (const message of messages) {
        if (!message || !allowedRoles.has(message.role) || typeof message.content !== "string" || !message.content.length || message.content.length > 8000) {
          return Promise.reject(new TypeError("ساختار پیام مدل محلی معتبر نیست."));
        }
        total += [...message.content].length;
      }
      if (total > 32000) return Promise.reject(new RangeError("حجم گفتگو از حد مجاز بیشتر است."));
      return invoke("orbit_model_chat", { messages });
    },
    getScreenBounds() { return invoke("orbit_get_screen_bounds"); },
    startSession() { return invoke("orbit_start_session"); },
    openApp(appId) { return invoke("orbit_open_app", { appId }); },
    openUrl(url) { return invoke("orbit_open_url", { url }); },
    googleSearch(query) { return invoke("orbit_google_search", { query }); },
    startBrowser() { return invoke("orbit_browser_start"); },
    browserTabs() { return invoke("orbit_browser_tabs"); },
    browserNavigate(targetId, url) {
      if (typeof targetId !== "string" || !/^[a-zA-Z0-9-]{1,128}$/.test(targetId)) return Promise.reject(new TypeError("شناسه تب Chrome معتبر نیست."));
      const lower = typeof url === "string" ? url.toLowerCase() : "";
      const forbidden = "\"'<>|\\";
      if (typeof url !== "string" || !(lower.startsWith("https://") || lower.startsWith("http://")) || [...url].some((character) => character.charCodeAt(0) <= 32 || forbidden.includes(character))) return Promise.reject(new TypeError("نشانی وب معتبر نیست."));
      return invoke("orbit_browser_navigate", { targetId, url });
    },
    browserInspect(targetId) {
      if (typeof targetId !== "string" || !/^[a-zA-Z0-9-]{1,128}$/.test(targetId)) return Promise.reject(new TypeError("شناسه تب Chrome معتبر نیست."));
      return invoke("orbit_browser_inspect", { targetId });
    },
    browserFillTextbox(targetId, index, text) {
      if (typeof targetId !== "string" || !/^[a-zA-Z0-9-]{1,128}$/.test(targetId)) return Promise.reject(new TypeError("شناسه تب Chrome معتبر نیست."));
      if (!Number.isInteger(index) || index < 0 || index > 59) return Promise.reject(new RangeError("شماره کادر معتبر نیست."));
      if (typeof text !== "string" || !text.length || [...text].length > 5000) return Promise.reject(new TypeError("متن ورودی باید بین ۱ تا ۵۰۰۰ نویسه باشد."));
      return invoke("orbit_browser_fill_textbox", { targetId, index, text });
    },
    browserClickControl(targetId, index, label, confirmation) {
      if (typeof targetId !== "string" || !/^[a-zA-Z0-9-]{1,128}$/.test(targetId)) return Promise.reject(new TypeError("شناسه تب Chrome معتبر نیست."));
      if (!Number.isInteger(index) || index < 0 || index > 59) return Promise.reject(new RangeError("شماره دکمه معتبر نیست."));
      if (typeof label !== "string" || !label.trim() || [...label].length > 120) return Promise.reject(new TypeError("عنوان دکمه معتبر نیست."));
      if (typeof confirmation !== "string" || [...confirmation].length < 8 || [...confirmation].length > 500) return Promise.reject(new TypeError("خلاصه تأیید باید بین ۸ تا ۵۰۰ نویسه باشد."));
      return invoke("orbit_browser_click_control", { targetId, index, label, confirmation });
    },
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
    movePointerRelative(x, y) {
      if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x > 1000 || y < 0 || y > 1000) return Promise.reject(new RangeError("مختصات نسبی باید عدد صحیح بین ۰ تا ۱۰۰۰ باشند."));
      return invoke("orbit_pointer_move_relative", { x, y });
    },
    clickPrimary() { return invoke("orbit_pointer_click"); },
    stopAll() { return invoke("orbit_stop_all"); },
  });
  Object.defineProperty(window, "REPLIK_ORBIT", {
    value: api, configurable: false, enumerable: false, writable: false,
  });
})();
