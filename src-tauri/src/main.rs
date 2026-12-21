#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;
use std::sync::Mutex;
use tauri::State;

#[derive(Default)]
struct OrbitState {
    enabled: bool,
    screen_preview: bool,
    pointer_control: bool,
}

#[derive(Serialize, Clone)]
struct OrbitStatus {
    enabled: bool,
    screen_preview: bool,
    pointer_control: bool,
}

fn status_from(state: &OrbitState) -> OrbitStatus {
    OrbitStatus {
        enabled: state.enabled,
        screen_preview: state.screen_preview,
        pointer_control: state.pointer_control,
    }
}

#[tauri::command]
fn orbit_get_status(state: State<'_, Mutex<OrbitState>>) -> Result<OrbitStatus, String> {
    let state = state.lock().map_err(|_| "وضعیت ORBIT در دسترس نیست.".to_string())?;
    Ok(status_from(&state))
}

#[tauri::command]
fn orbit_set_permission(
    capability: String,
    enabled: bool,
    state: State<'_, Mutex<OrbitState>>,
) -> Result<OrbitStatus, String> {
    let mut state = state.lock().map_err(|_| "وضعیت ORBIT در دسترس نیست.".to_string())?;
    match capability.as_str() {
        "screen_preview" => state.screen_preview = enabled,
        "pointer_control" => state.pointer_control = enabled,
        _ => return Err("نوع دسترسی ناشناخته است.".to_string()),
    }
    state.enabled = state.screen_preview || state.pointer_control;
    if !state.enabled {
        state.screen_preview = false;
        state.pointer_control = false;
    }
    Ok(status_from(&state))
}

#[tauri::command]
fn orbit_stop_all(state: State<'_, Mutex<OrbitState>>) -> Result<OrbitStatus, String> {
    let mut state = state.lock().map_err(|_| "وضعیت ORBIT در دسترس نیست.".to_string())?;
    state.enabled = false;
    state.screen_preview = false;
    state.pointer_control = false;
    Ok(status_from(&state))
}

use tauri::{utils::config::WebviewUrl, webview::WebviewWindowBuilder};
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

fn main() {
    tauri::Builder::default()
        .manage(Mutex::new(OrbitState::default()))\n        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![check_for_update, install_update, get_app_version, orbit_get_status, orbit_set_permission, orbit_stop_all])
        .setup(|app| {
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("REPLIK | مدار")
                .inner_size(1180.0, 820.0)
                .min_inner_size(760.0, 620.0)
                .center()
                .resizable(true)
                .on_navigation(|url| {
                    let host = url.host_str().unwrap_or_default();
                    matches!(host, "tauri.localhost" | "localhost") && matches!(url.scheme(), "http" | "https" | "tauri")
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Madar Robo desktop application");
}
