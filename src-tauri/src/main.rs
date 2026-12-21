#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;
use serde::{Deserialize, Serialize};
use std::{fs, path::PathBuf};
use tauri::Manager;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct OrbitPermissions {
    launch_apps: bool,
    manage_windows: bool,
    media_controls: bool,
    screen_reading: bool,
}

impl Default for OrbitPermissions {
    fn default() -> Self {
        Self {
            launch_apps: false,
            manage_windows: false,
            media_controls: false,
            screen_reading: false,
        }
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
enum OrbitPermission {
    LaunchApps,
    ManageWindows,
    MediaControls,
    ScreenReading,
}

fn orbit_permissions_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("orbit-permissions.json"))
}

fn read_orbit_permissions(app: &tauri::AppHandle) -> Result<OrbitPermissions, String> {
    let path = orbit_permissions_path(app)?;
    if !path.exists() {
        return Ok(OrbitPermissions::default());
    }
    let raw = fs::read_to_string(path).map_err(|e| e.to_string())?;
    serde_json::from_str(&raw).map_err(|e| format!("تنظیمات دسترسی اوربیت قابل خواندن نیست: {e}"))
}

#[tauri::command]
fn orbit_get_permissions(app: tauri::AppHandle) -> Result<OrbitPermissions, String> {
    read_orbit_permissions(&app)
}

#[tauri::command]
fn orbit_set_permission(
    app: tauri::AppHandle,
    permission: OrbitPermission,
    enabled: bool,
) -> Result<OrbitPermissions, String> {
    let mut permissions = read_orbit_permissions(&app)?;
    match permission {
        OrbitPermission::LaunchApps => permissions.launch_apps = enabled,
        OrbitPermission::ManageWindows => permissions.manage_windows = enabled,
        OrbitPermission::MediaControls => permissions.media_controls = enabled,
        OrbitPermission::ScreenReading => permissions.screen_reading = enabled,
    }
    let raw = serde_json::to_string_pretty(&permissions).map_err(|e| e.to_string())?;
    fs::write(orbit_permissions_path(&app)?, raw).map_err(|e| e.to_string())?;
    Ok(permissions)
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
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![check_for_update, install_update, get_app_version, orbit_get_permissions, orbit_set_permission])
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
