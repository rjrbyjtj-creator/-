#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;
use std::{sync::{Arc, Mutex, atomic::{AtomicBool, Ordering}}, time::{Duration, Instant}};

#[cfg(target_os = "windows")]
mod orbit_input;
#[cfg(not(target_os = "windows"))]
#[path = "orbit_input_stub.rs"]
mod orbit_input;
#[cfg(target_os = "windows")]
mod orbit_apps;
#[cfg(target_os = "windows")]
mod orbit_browser;
#[cfg(not(target_os = "windows"))]
#[path = "orbit_browser_stub.rs"]
mod orbit_browser;
#[cfg(not(target_os = "windows"))]
#[path = "orbit_apps_stub.rs"]
mod orbit_apps;
#[cfg(target_os = "windows")]
mod orbit_pointer;
#[cfg(not(target_os = "windows"))]
#[path = "orbit_pointer_stub.rs"]
mod orbit_pointer;

mod mark;

use tauri::State;

struct OrbitState {
    session_active: bool,
    enabled: bool,
    screen_preview: bool,
    pointer_control: bool,
    app_control: bool,
    browser_control: bool,
    microphone_control: bool,
    pointer_owner: String,
    pointer_last_human_input: Option<Instant>,
    pointer_resume_delay_ms: u64,
}

#[derive(Serialize, Clone)]
struct OrbitStatus {
    session_active: bool,
    enabled: bool,
    screen_preview: bool,
    pointer_control: bool,
    app_control: bool,
    browser_control: bool,
    microphone_control: bool,
    pointer_owner: String,
    pointer_resume_delay_ms: u64,
}

#[derive(Serialize, Clone)]
struct OrbitScreenBounds {
    left: i32,
    top: i32,
    width: i32,
    height: i32,
    monitor_count: i32,
}

impl Default for OrbitState {
    fn default() -> Self {
        Self { session_active: false, enabled: false, screen_preview: false, pointer_control: false, app_control: false, browser_control: false, microphone_control: false, pointer_owner: "inactive".to_string(), pointer_last_human_input: None, pointer_resume_delay_ms: 1500 }
    }
}

impl OrbitState {
    fn status(&self) -> OrbitStatus {
        OrbitStatus {
            session_active: self.session_active,
            enabled: self.enabled,
            screen_preview: self.screen_preview,
            pointer_control: self.pointer_control,
            app_control: self.app_control,
            browser_control: self.browser_control,
            microphone_control: self.microphone_control,
            pointer_owner: self.pointer_owner.clone(),
            pointer_resume_delay_ms: self.pointer_resume_delay_ms,
        }
    }

    fn start_session(&mut self) {
        // Starting a session never grants a capability by itself.
        self.session_active = true;
    }

    fn set_permission(&mut self, capability: &str, enabled: bool) -> Result<(), String> {
        if enabled && !self.session_active {
            return Err("ابتدا باید نشست ORBIT را با اجازه کاربر فعال کنید.".to_string());
        }
        match capability {
            "screen_preview" => self.screen_preview = enabled,
            "app_control" => self.app_control = enabled,
            "browser_control" => self.browser_control = enabled,
            "microphone_control" => self.microphone_control = enabled,
            "pointer_control" => {
                self.pointer_control = enabled;
                self.pointer_owner = if enabled { "orbit" } else { "inactive" }.to_string();
                self.pointer_last_human_input = None;
            },
            _ => return Err("نوع دسترسی ناشناخته است.".to_string()),
        }
        self.enabled = self.screen_preview || self.pointer_control || self.app_control || self.browser_control || self.microphone_control;
        Ok(())
    }

    fn stop_all(&mut self) {
        self.session_active = false;
        self.enabled = false;
        self.screen_preview = false;
        self.pointer_control = false;
        self.app_control = false;
        self.browser_control = false;
        self.microphone_control = false;
        self.pointer_owner = "inactive".to_string();
        self.pointer_last_human_input = None;
    }

    fn set_pointer_resume_delay(&mut self, delay_ms: u64) -> Result<(), String> {
        if !(500..=5000).contains(&delay_ms) { return Err("زمان بازگشت کنترل باید بین ۵۰۰ تا ۵۰۰۰ میلی‌ثانیه باشد.".to_string()); }
        self.pointer_resume_delay_ms = delay_ms;
        Ok(())
    }

    fn note_human_input(&mut self) {
        if self.session_active && self.pointer_control {
            self.pointer_owner = "user".to_string();
            self.pointer_last_human_input = Some(Instant::now());
        }
    }

    fn resume_pointer_if_idle(&mut self) -> bool {
        if !self.session_active || !self.pointer_control || self.pointer_owner != "user" { return false; }
        let idle = self.pointer_last_human_input.map(|last| last.elapsed() >= Duration::from_millis(self.pointer_resume_delay_ms)).unwrap_or(false);
        if idle { self.pointer_owner = "orbit".to_string(); return true; }
        false
    }
}

#[tauri::command]
fn orbit_get_status(state: State<'_, Arc<Mutex<OrbitState>>>) -> Result<OrbitStatus, String> {
    let state = state.lock().map_err(|_| "وضعیت ORBIT در دسترس نیست.".to_string())?;
    Ok(state.status())
}

#[tauri::command]
fn orbit_get_screen_bounds(state: State<'_, Arc<Mutex<OrbitState>>>) -> Result<OrbitScreenBounds, String> {
    let state = state.lock().map_err(|_| "وضعیت ORBIT در دسترس نیست.".to_string())?;
    if !state.session_active || !state.pointer_control || !state.screen_preview {
        return Err("برای خواندن محدوده نمایشگر، نشست، پیش‌نمایش صفحه و مجوز موس باید فعال باشند.".into());
    }
    drop(state);
    let (left, top, width, height) = orbit_pointer::virtual_screen_bounds();
    if width <= 1 || height <= 1 {
        return Err("ابعاد نمایشگر قابل خواندن نیست.".into());
    }
    Ok(OrbitScreenBounds { left, top, width, height, monitor_count: orbit_pointer::monitor_count() })
}

#[tauri::command]
fn orbit_start_session(state: State<'_, Arc<Mutex<OrbitState>>>) -> Result<OrbitStatus, String> {
    let mut state = state.lock().map_err(|_| "وضعیت ORBIT در دسترس نیست.".to_string())?;
    state.start_session();
    Ok(state.status())
}


fn orbit_require_app_control(state: &State<'_, Arc<Mutex<OrbitState>>>) -> Result<(), String> {
    let state = state.lock().map_err(|_| "وضعیت ORBIT در دسترس نیست.".to_string())?;
    if !state.session_active || !state.app_control {
        return Err("برای اجرای برنامه یا جست‌وجو، نشست فعال و مجوز اجرای برنامه‌ها لازم است.".into());
    }
    Ok(())
}

fn orbit_require_browser_control(state: &State<'_, Arc<Mutex<OrbitState>>>) -> Result<(), String> {
    let state = state.lock().map_err(|_| "وضعیت ORBIT در دسترس نیست.".to_string())?;
    if !state.session_active || !state.browser_control {
        return Err("برای کنترل تب‌ها و ورود متن، نشست فعال و مجوز مستقل کنترل مرورگر لازم است.".into());
    }
    Ok(())
}

#[tauri::command]
fn orbit_open_app(app_id: String, state: State<'_, Arc<Mutex<OrbitState>>>) -> Result<(), String> {
    orbit_require_app_control(&state)?;
    orbit_apps::open_app(&app_id)
}

#[tauri::command]
fn orbit_open_url(url: String, state: State<'_, Arc<Mutex<OrbitState>>>) -> Result<(), String> {
    orbit_require_app_control(&state)?;
    orbit_apps::open_url(&url)
}

#[tauri::command]
fn orbit_google_search(query: String, state: State<'_, Arc<Mutex<OrbitState>>>) -> Result<(), String> {
    orbit_require_app_control(&state)?;
    orbit_apps::google_search(&query)
}

#[tauri::command]
fn orbit_browser_start(state: State<'_, Arc<Mutex<OrbitState>>>) -> Result<(), String> {
    orbit_require_browser_control(&state)?;
    orbit_browser::start_browser()
}

#[tauri::command]
fn orbit_browser_tabs(state: State<'_, Arc<Mutex<OrbitState>>>) -> Result<serde_json::Value, String> {
    orbit_require_browser_control(&state)?;
    orbit_browser::list_tabs()
}

#[tauri::command]
fn orbit_browser_navigate(target_id: String, url: String, state: State<'_, Arc<Mutex<OrbitState>>>) -> Result<serde_json::Value, String> {
    orbit_require_browser_control(&state)?;
    orbit_browser::navigate(&target_id, &url)
}

#[tauri::command]
fn orbit_browser_inspect(target_id: String, state: State<'_, Arc<Mutex<OrbitState>>>) -> Result<serde_json::Value, String> {
    orbit_require_browser_control(&state)?;
    orbit_browser::inspect(&target_id)
}

#[tauri::command]
fn orbit_browser_fill_textbox(target_id: String, index: usize, text: String, state: State<'_, Arc<Mutex<OrbitState>>>) -> Result<serde_json::Value, String> {
    orbit_require_browser_control(&state)?;
    orbit_browser::fill_textbox(&target_id, index, &text)
}

#[tauri::command]
fn orbit_browser_click_control(target_id: String, index: usize, label: String, confirmation: String, state: State<'_, Arc<Mutex<OrbitState>>>) -> Result<serde_json::Value, String> {
    orbit_require_browser_control(&state)?;
    orbit_browser::click_control(&target_id, index, &label, &confirmation)
}

#[tauri::command]
fn orbit_set_permission(
    app: tauri::AppHandle,
    capability: String,
    enabled: bool,
    state: State<'_, Arc<Mutex<OrbitState>>>,
    input_monitor: State<'_, Mutex<Option<orbit_input::MouseHookHandle>>>,
) -> Result<OrbitStatus, String> {
    // Recover a poisoned monitor mutex so revocation and emergency stop can still
    // take and drop the hook instead of leaving an OS hook installed.
    let mut monitor = if capability == "pointer_control" {
        Some(input_monitor.lock().unwrap_or_else(|poisoned| poisoned.into_inner()))
    } else {
        None
    };

    let status = {
        let mut state = state.lock().map_err(|_| "وضعیت ORBIT در دسترس نیست.".to_string())?;
        state.set_permission(&capability, enabled)?;
        state.status()
    };

    if capability == "pointer_control" {
        let monitor = monitor.as_deref_mut().expect("pointer monitor lock is acquired above");
        if enabled && monitor.is_none() {
            match orbit_input::MouseHookHandle::start(Arc::clone(state.inner()), app.clone()) {
                Ok(handle) => *monitor = Some(handle),
                Err(error) => {
                    if let Ok(mut state) = state.lock() { let _ = state.set_permission("pointer_control", false); }
                    return Err(error);
                }
            }
        } else if !enabled {
            monitor.take();
        }
    }
    if capability == "pointer_control" {
        if let Some(overlay) = app.get_webview_window("orbit-overlay") {
            if enabled {
                overlay.show().map_err(|error| format!("نمایش نشانگر ORBIT ناموفق بود: {error}"))?;
                if let Ok((x, y)) = orbit_pointer::cursor_position() {
                    let scale_factor = overlay.scale_factor().unwrap_or(1.0);
                    let (overlay_x, overlay_y) = orbit_pointer::overlay_position(x, y, scale_factor);
                    let _ = app.emit_to("orbit-overlay", "orbit-pointer-show", serde_json::json!({"x": overlay_x, "y": overlay_y}));
                }
            } else {
                let _ = overlay.hide();
            }
        }
    }
    if capability == "browser_control" && !enabled {
        // Revoke the debugging endpoint as well as the permission bit so a
        // dedicated Chrome session is not left remotely controllable.
        orbit_browser::stop_browser()?;
    }
    Ok(status)
}

#[tauri::command]
fn orbit_set_pointer_resume_delay(delay_ms: u64, state: State<'_, Arc<Mutex<OrbitState>>>) -> Result<OrbitStatus, String> {
    let mut state = state.lock().map_err(|_| "وضعیت ORBIT در دسترس نیست.".to_string())?;
    state.set_pointer_resume_delay(delay_ms)?;
    Ok(state.status())
}

#[tauri::command]
fn orbit_note_human_input(state: State<'_, Arc<Mutex<OrbitState>>>) -> Result<OrbitStatus, String> {
    let mut state = state.lock().map_err(|_| "وضعیت ORBIT در دسترس نیست.".to_string())?;
    state.note_human_input();
    Ok(state.status())
}

#[tauri::command]
fn orbit_resume_pointer_if_idle(state: State<'_, Arc<Mutex<OrbitState>>>) -> Result<OrbitStatus, String> {
    let mut state = state.lock().map_err(|_| "وضعیت ORBIT در دسترس نیست.".to_string())?;
    state.resume_pointer_if_idle();
    Ok(state.status())
}

#[tauri::command]
fn orbit_pointer_move(app: tauri::AppHandle, x: i32, y: i32, state: State<'_, Arc<Mutex<OrbitState>>>) -> Result<OrbitStatus, String> {
    if orbit_input::human_override_active() {
        return Err("کنترل نشانگر در اختیار کاربر است؛ ORBIT هیچ ورودی‌ای ارسال نکرد.".into());
    }
    let state = state.lock().map_err(|_| "وضعیت ORBIT در دسترس نیست.".to_string())?;
    if !state.session_active || !state.pointer_control || state.pointer_owner != "orbit" {
        return Err("برای حرکت نشانگر، نشست فعال و مجوز کنترل ORBIT لازم است.".into());
    }
    if orbit_input::human_override_active() {
        return Err("ورودی انسانی اولویت دارد؛ فرمان حرکت لغو شد.".into());
    }
    orbit_pointer::move_pointer(x, y)?;
    let scale_factor = app.get_webview_window("orbit-overlay")
        .and_then(|overlay| overlay.scale_factor().ok())
        .unwrap_or(1.0);
    let (overlay_x, overlay_y) = orbit_pointer::overlay_position(x, y, scale_factor);
    let _ = app.emit_to("orbit-overlay", "orbit-pointer-update", serde_json::json!({"x": overlay_x, "y": overlay_y}));
    Ok(state.status())
}

#[tauri::command]
fn orbit_pointer_move_relative(app: tauri::AppHandle, x: i32, y: i32, state: State<'_, Arc<Mutex<OrbitState>>>) -> Result<OrbitStatus, String> {
    let mut state = state.lock().map_err(|_| "وضعیت ORBIT در دسترس نیست.".to_string())?;
    if !state.session_active || !state.pointer_control || !state.screen_preview {
        return Err("ابتدا نشست ORBIT، مجوز موس و پیش‌نمایش نمایشگر را فعال کن.".into());
    }
    // Human input always wins, but the previous implementation never called
    // resume_pointer_if_idle; after one manual mouse movement ORBIT stayed
    // permanently in user ownership and every later pointer action failed.
    state.resume_pointer_if_idle();
    if state.pointer_owner != "orbit" || orbit_input::human_override_active() {
        return Err("کنترل هنوز در اختیار توست. موس را رها کن؛ ORBIT پس از مکث کوتاه دوباره آماده می‌شود.".into());
    }
    let (actual_x, actual_y) = orbit_pointer::move_pointer_relative(x, y)?;
    let scale_factor = app.get_webview_window("orbit-overlay")
        .and_then(|overlay| overlay.scale_factor().ok())
        .unwrap_or(1.0);
    let (overlay_x, overlay_y) = orbit_pointer::overlay_position(actual_x, actual_y, scale_factor);
    let _ = app.emit_to("orbit-overlay", "orbit-pointer-update", serde_json::json!({"x": overlay_x, "y": overlay_y}));
    Ok(state.status())
}

#[tauri::command]
fn orbit_pointer_click(app: tauri::AppHandle, state: State<'_, Arc<Mutex<OrbitState>>>) -> Result<OrbitStatus, String> {
    if orbit_input::human_override_active() {
        return Err("کنترل نشانگر در اختیار کاربر است؛ ORBIT هیچ ورودی‌ای ارسال نکرد.".into());
    }
    let state = state.lock().map_err(|_| "وضعیت ORBIT در دسترس نیست.".to_string())?;
    if !state.session_active || !state.pointer_control || state.pointer_owner != "orbit" {
        return Err("برای کلیک، نشست فعال و مجوز کنترل ORBIT لازم است.".into());
    }
    if orbit_input::human_override_active() {
        return Err("ورودی انسانی اولویت دارد؛ فرمان کلیک لغو شد.".into());
    }
    orbit_pointer::click_primary()?;
    let _ = app.emit_to("orbit-overlay", "orbit-pointer-click", ());
    Ok(state.status())
}

#[tauri::command]
fn orbit_stop_all(
    app: tauri::AppHandle,
    state: State<'_, Arc<Mutex<OrbitState>>>,
    input_monitor: State<'_, Mutex<Option<orbit_input::MouseHookHandle>>>,
) -> Result<OrbitStatus, String> {
    let status = {
        let mut state = state.lock().map_err(|_| "وضعیت ORBIT در دسترس نیست.".to_string())?;
        state.stop_all();
        state.status()
    };
    input_monitor.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).take();
    if let Some(overlay) = app.get_webview_window("orbit-overlay") { let _ = overlay.hide(); }
    let _ = app.emit_to("orbit-overlay", "orbit-pointer-hide", ());
    orbit_browser::stop_browser()?;
    Ok(status)
}

use tauri::{utils::config::WebviewUrl, webview::{PermissionKind, PermissionResponse, WebviewWindowBuilder}, Emitter, Manager, PhysicalPosition, PhysicalSize};
use tauri_plugin_updater::UpdaterExt;

#[derive(Serialize)]
struct UpdateInfo {
    version: String,
    current_version: String,
    notes: Option<String>,
    date: Option<String>,
}

#[tauri::command]
async fn check_for_update(app: tauri::AppHandle) -> Result<Option<UpdateInfo>, String> {
    let update = app.updater().map_err(|error| error.to_string())?.check().await.map_err(|error| error.to_string())?;
    Ok(update.map(|item| UpdateInfo {
        version: item.version,
        current_version: item.current_version,
        notes: item.body,
        date: item.date.map(|value| value.to_string()),
    }))
}

#[tauri::command]
fn get_app_version() -> String { env!("CARGO_PKG_VERSION").to_string() }

#[tauri::command]
async fn install_update(app: tauri::AppHandle) -> Result<(), String> {
    let update = app.updater().map_err(|error| error.to_string())?.check().await.map_err(|error| error.to_string())?.ok_or_else(|| "در حال حاضر به‌روزرسانی جدیدی وجود ندارد.".to_string())?;
    update.download_and_install(|_, _| {}, || {}).await.map_err(|error| error.to_string())?;
    app.restart();
}


fn validate_gemini_api_key(api_key: &str) -> Result<String, String> {
    let key = api_key.trim();
    if key.len() < 20 || key.len() > 256 || key.chars().any(char::is_whitespace) {
        return Err("کلید Gemini معتبر نیست؛ کلید کامل را از Google AI Studio وارد کن.".to_string());
    }
    Ok(key.to_string())
}

#[tauri::command]
fn orbit_gemini_has_api_key() -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    {
        let entry = keyring::Entry::new("REPLIK-ORBIT", "gemini-api-key")
            .map_err(|_| "دسترسی به Windows Credential Manager ممکن نشد.".to_string())?;
        return Ok(entry.get_password().is_ok());
    }
    #[cfg(not(target_os = "windows"))]
    { Ok(false) }
}

#[tauri::command]
fn orbit_gemini_save_api_key(api_key: String) -> Result<(), String> {
    let key = validate_gemini_api_key(&api_key)?;
    #[cfg(target_os = "windows")]
    {
        let entry = keyring::Entry::new("REPLIK-ORBIT", "gemini-api-key")
            .map_err(|_| "دسترسی به Windows Credential Manager ممکن نشد.".to_string())?;
        entry.set_password(&key)
            .map_err(|_| "ذخیره امن کلید Gemini در Windows Credential Manager ناموفق بود.".to_string())?;
        return Ok(());
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = key;
        Err("ذخیره کلید ORBIT در این سیستم‌عامل پشتیبانی نمی‌شود.".to_string())
    }
}

#[tauri::command]
fn orbit_gemini_delete_api_key() -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        let entry = keyring::Entry::new("REPLIK-ORBIT", "gemini-api-key")
            .map_err(|_| "دسترسی به Windows Credential Manager ممکن نشد.".to_string())?;
        let _ = entry.delete_credential();
        return Ok(());
    }
    #[cfg(not(target_os = "windows"))]
    { Err("مدیریت کلید ORBIT در این سیستم‌عامل پشتیبانی نمی‌شود.".to_string()) }
}

#[derive(Serialize)]
struct OrbitGeminiLiveToken {
    token: String,
    model: String,
}

#[tauri::command]
fn orbit_gemini_create_live_token() -> Result<OrbitGeminiLiveToken, String> {
    #[cfg(target_os = "windows")]
    {
        let entry = keyring::Entry::new("REPLIK-ORBIT", "gemini-api-key")
            .map_err(|_| "دسترسی به Windows Credential Manager ممکن نشد.".to_string())?;
        let api_key = entry.get_password()
            .map_err(|_| "ابتدا کلید شخصی Gemini را در تنظیمات ORBIT ثبت کن.".to_string())?;

        // Keep the permanent key in native code. Prefer the current Live model,
        // then fall back for API keys that only have access to the legacy Live tier.
        let mut last_model_status: Option<u16> = None;
        for model in ["gemini-live-1", "gemini-4-live"] {
            let response = ureq::post("https://generativelanguage.googleapis.com/v1beta/auth_tokens")
                .set("x-goog-api-key", &api_key)
                .send_json(serde_json::json!({
                    "uses": 1,
                    "bidiGenerateContentSetup": {
                        "model": format!("models/{model}"),
                        "generationConfig": {
                            "responseModalities": ["AUDIO"],
                            "speechConfig": {
                                "voiceConfig": { "prebuiltVoiceConfig": { "voiceName": "Algieba" } }
                            }
                        },
                        "inputAudioTranscription": {},
                        "outputAudioTranscription": {}
                    }
                }));

            let response = match response {
                Ok(response) => response,
                Err(ureq::Error::Status(401, _)) => {
                    return Err("کلید Gemini رد شد؛ آن را در تنظیمات بررسی و دوباره ذخیره کن.".to_string());
                }
                Err(ureq::Error::Status(status, _)) if matches!(status, 400 | 403 | 404) => {
                    last_model_status = Some(status);
                    continue;
                }
                Err(ureq::Error::Status(_, _)) => {
                    return Err("Google نتوانست توکن موقت Gemini Live را صادر کند؛ دسترسی یا سهمیه را بررسی کن.".to_string());
                }
                Err(ureq::Error::Transport(_)) => {
                    return Err("اتصال امن به سرویس Gemini برقرار نشد.".to_string());
                }
            };

            let payload: serde_json::Value = response.into_json()
                .map_err(|_| "پاسخ صدور توکن Gemini قابل خواندن نبود.".to_string())?;
            let token = payload.get("name").and_then(serde_json::Value::as_str)
                .filter(|value| value.starts_with("auth_tokens/"))
                .ok_or_else(|| "Google توکن موقت معتبر برنگرداند.".to_string())?
                .to_string();

            return Ok(OrbitGeminiLiveToken { token, model: model.to_string() });
        }

        Err(match last_model_status {
            Some(403) => "این کلید به مدل‌های در دسترس Gemini Live دسترسی ندارد؛ دسترسی مدل را در Google AI Studio بررسی کن.".to_string(),
            Some(_) => "مدل‌های Gemini Live برای این کلید در دسترس نیستند؛ سهمیه و دسترسی مدل را بررسی کن.".to_string(),
            None => "صدور توکن Gemini Live ناموفق بود.".to_string(),
        })
    }
    #[cfg(not(target_os = "windows"))]
    { Err("اتصال Gemini Live شخصی ORBIT فقط در نسخه Windows پشتیبانی می‌شود.".to_string()) }
}

fn microphone_permission_allowed(state: &OrbitState) -> bool {
    state.session_active && state.microphone_control
}

static ORBIT_SHUTDOWN_STARTED: AtomicBool = AtomicBool::new(false);

fn shutdown_orbit_runtime(app: &tauri::AppHandle) {
    // The same idempotent shutdown path is used by the main-window close event
    // and Tauri's final Exit event.
    if ORBIT_SHUTDOWN_STARTED.swap(true, Ordering::AcqRel) {
        return;
    }

    // Stop the separately managed MARK LVIII process tree when REPLIK exits.
    mark::shutdown(app);

    if let Some(state) = app.try_state::<Arc<Mutex<OrbitState>>>() {
        state.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).stop_all();
    }

    // Taking the handle runs Drop, which stops the hook worker and unhooks both
    // low-level mouse and keyboard listeners before the process exits.
    if let Some(input_monitor) = app.try_state::<Mutex<Option<orbit_input::MouseHookHandle>>>() {
        input_monitor.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).take();
    }

    if let Some(overlay) = app.get_webview_window("orbit-overlay") {
        let _ = app.emit_to("orbit-overlay", "orbit-pointer-hide", ());
        let _ = overlay.hide();
        let _ = overlay.close();
    }

    // Only the dedicated ORBIT Chrome profile is owned by this process.
    let _ = orbit_browser::stop_browser();
}

fn main() {
    tauri::Builder::default()
        .manage(Arc::new(Mutex::new(OrbitState::default())))
        .manage(Mutex::new(None::<orbit_input::MouseHookHandle>))
        .manage(mark::MarkState::default())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![check_for_update, install_update, get_app_version, orbit_get_status, orbit_start_session, orbit_open_app, orbit_open_url, orbit_google_search, orbit_browser_start, orbit_browser_tabs, orbit_browser_navigate, orbit_browser_inspect, orbit_browser_fill_textbox, orbit_browser_click_control, orbit_set_permission, orbit_stop_all, orbit_note_human_input, orbit_resume_pointer_if_idle, orbit_set_pointer_resume_delay, orbit_get_screen_bounds, orbit_pointer_move, orbit_pointer_move_relative, orbit_pointer_click, orbit_gemini_has_api_key, orbit_gemini_save_api_key, orbit_gemini_delete_api_key, orbit_gemini_create_live_token, mark::mark_start, mark::mark_status, mark::mark_stop])
        .setup(|app| {
            let orbit_permission_state = app.state::<Arc<Mutex<OrbitState>>>().inner().clone();
            let main_window = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("REPLIK | ORBIT")
                .inner_size(1180.0, 820.0)
                .min_inner_size(760.0, 620.0)
                .center()
                .resizable(true)
                .on_permission_request(move |_webview, kind| match kind {
                    PermissionKind::Microphone => {
                        match orbit_permission_state.lock() {
                            Ok(state) if microphone_permission_allowed(&state) => PermissionResponse::Allow,
                            _ => PermissionResponse::Deny,
                        }
                    }
                    // Camera and any unknown permission remain denied/default; ORBIT only needs audio input.
                    PermissionKind::Camera => PermissionResponse::Deny,
                    _ => PermissionResponse::Default,
                })
                .on_navigation(|url| {
                    let host = url.host_str().unwrap_or_default();
                    matches!(host, "tauri.localhost" | "localhost") && matches!(url.scheme(), "http" | "https" | "tauri")
                })
                .build()?;

            // Closing the visible application window must end the whole app, not
            // leave the hidden full-screen overlay keeping the event loop alive.
            let shutdown_handle = app.handle().clone();
            main_window.on_window_event(move |event| {
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    shutdown_orbit_runtime(&shutdown_handle);
                    shutdown_handle.exit(0);
                }
            });

            let (left, top, width, height) = orbit_pointer::virtual_screen_bounds();
            if width > 0 && height > 0 {
                let mut overlay_builder = WebviewWindowBuilder::new(app, "orbit-overlay", WebviewUrl::App("orbit-overlay.html".into()));
                #[cfg(target_os = "windows")]
                {
                    // A native owner ties the overlay lifetime to the main window.
                    overlay_builder = overlay_builder.parent(&main_window)?;
                }
                overlay_builder = overlay_builder
                    .title("ORBIT Pointer Overlay")
                    .position(0.0, 0.0)
                    .inner_size(1.0, 1.0)
                    .transparent(true)
                    .decorations(false)
                    .always_on_top(true)
                    .skip_taskbar(true)
                    .focusable(false)
                    .visible(false);
                #[cfg(target_os = "windows")]
                {
                    // Avoid the white WebView2 flash on transparent full-screen windows.
                    overlay_builder = overlay_builder.no_redirection_bitmap(true);
                }
                let overlay = overlay_builder.build()?;
                overlay.set_position(PhysicalPosition::new(left, top))?;
                overlay.set_size(PhysicalSize::new(width as u32, height as u32))?;
                overlay.set_ignore_cursor_events(true)?;
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building REPLIK desktop application")
        .run(|app_handle, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                shutdown_orbit_runtime(app_handle);
            }
        });
}

#[cfg(test)]
mod orbit_state_tests {
    use super::{microphone_permission_allowed, OrbitState, Duration, Instant};

    #[test]
    fn permissions_and_session_start_disabled() {
        let status = OrbitState::default().status();
        assert!(!status.session_active);
        assert!(!status.enabled);
        assert!(!status.screen_preview);
        assert!(!status.pointer_control);
        assert!(!status.app_control);
        assert!(!status.microphone_control);
    }

    #[test]
    fn starting_session_does_not_grant_capabilities() {
        let mut state = OrbitState::default();
        state.start_session();
        let status = state.status();
        assert!(status.session_active);
        assert!(!status.enabled);
        assert!(!status.screen_preview);
        assert!(!status.pointer_control);
        assert!(!status.app_control);
        assert!(!status.microphone_control);
    }

    #[test]
    fn enabling_permission_requires_active_session() {
        let mut state = OrbitState::default();
        assert!(state.set_permission("pointer_control", true).is_err());
        assert!(state.set_permission("microphone_control", true).is_err());
        assert!(!state.status().pointer_control);
        assert!(!state.status().microphone_control);
        assert!(!state.status().enabled);
    }

    #[test]
    fn microphone_permission_is_denied_until_explicitly_enabled_and_revoked_on_stop() {
        let mut state = OrbitState::default();
        assert!(!microphone_permission_allowed(&state));
        state.start_session();
        assert!(!microphone_permission_allowed(&state));
        state.set_permission("microphone_control", true).unwrap();
        assert!(microphone_permission_allowed(&state));
        state.stop_all();
        assert!(!microphone_permission_allowed(&state));
    }

    #[test]
    fn permissions_are_independent_inside_session() {
        let mut state = OrbitState::default();
        state.start_session();
        state.set_permission("screen_preview", true).unwrap();
        state.set_permission("pointer_control", true).unwrap();
        state.set_permission("app_control", true).unwrap();
        state.set_permission("microphone_control", true).unwrap();
        state.set_permission("screen_preview", false).unwrap();

        let status = state.status();
        assert!(status.session_active);
        assert!(status.enabled);
        assert!(!status.screen_preview);
        assert!(status.pointer_control);
        assert!(status.app_control);
        assert!(status.microphone_control);
    }

    #[test]
    fn unknown_permission_is_rejected_without_changing_state() {
        let mut state = OrbitState::default();
        state.start_session();
        assert!(state.set_permission("unknown", true).is_err());
        let status = state.status();
        assert!(status.session_active);
        assert!(!status.enabled);
        assert!(!status.screen_preview);
        assert!(!status.pointer_control);
    }

    #[test]
    fn disabling_permission_is_always_allowed() {
        let mut state = OrbitState::default();
        assert!(state.set_permission("screen_preview", false).is_ok());
        assert!(!state.status().screen_preview);
    }



    #[test]
    fn pointer_resume_delay_is_bounded_and_configurable() {
        let mut state = OrbitState::default();
        assert!(state.set_pointer_resume_delay(250).is_err());
        assert!(state.set_pointer_resume_delay(6000).is_err());
        assert!(state.set_pointer_resume_delay(2200).is_ok());
        assert_eq!(state.status().pointer_resume_delay_ms, 2200);
    }

    #[test]
    fn manual_input_takes_pointer_control_and_idle_window_can_return_it() {
        let mut state = OrbitState::default();
        state.start_session();
        state.set_permission("pointer_control", true).unwrap();
        assert_eq!(state.status().pointer_owner, "orbit");
        state.note_human_input();
        assert_eq!(state.status().pointer_owner, "user");
        state.pointer_last_human_input = Some(Instant::now() - Duration::from_millis(1600));
        assert!(state.resume_pointer_if_idle());
        assert_eq!(state.status().pointer_owner, "orbit");
    }

    #[test]
    fn manual_input_cannot_reactivate_pointer_after_revocation() {
        let mut state = OrbitState::default();
        state.start_session();
        state.set_permission("pointer_control", true).unwrap();
        state.set_permission("pointer_control", false).unwrap();
        state.note_human_input();
        assert_eq!(state.status().pointer_owner, "inactive");
        assert!(!state.resume_pointer_if_idle());
    }

    #[test]
    fn emergency_stop_ends_session_and_disables_every_permission() {
        let mut state = OrbitState::default();
        state.start_session();
        state.set_permission("screen_preview", true).unwrap();
        state.set_permission("pointer_control", true).unwrap();
        state.set_permission("app_control", true).unwrap();
        state.stop_all();

        let status = state.status();
        assert!(!status.session_active);
        assert!(!status.enabled);
        assert!(!status.screen_preview);
        assert!(!status.pointer_control);
        assert!(!status.microphone_control);
    }
}
