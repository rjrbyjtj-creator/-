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

impl OrbitState {
    fn status(&self) -> OrbitStatus {
        OrbitStatus {
            enabled: self.enabled,
            screen_preview: self.screen_preview,
            pointer_control: self.pointer_control,
        }
    }

    fn set_permission(&mut self, capability: &str, enabled: bool) -> Result<(), String> {
        match capability {
            "screen_preview" => self.screen_preview = enabled,
            "pointer_control" => self.pointer_control = enabled,
            _ => return Err("نوع دسترسی ناشناخته است.".to_string()),
        }
        self.enabled = self.screen_preview || self.pointer_control;
        Ok(())
    }

    fn stop_all(&mut self) {
        self.enabled = false;
        self.screen_preview = false;
        self.pointer_control = false;
    }
}

#[tauri::command]
fn orbit_get_status(state: State<'_, Mutex<OrbitState>>) -> Result<OrbitStatus, String> {
    let state = state.lock().map_err(|_| "وضعیت ORBIT در دسترس نیست.".to_string())?;
    Ok(state.status())
}

#[tauri::command]
fn orbit_set_permission(
    capability: String,
    enabled: bool,
    state: State<'_, Mutex<OrbitState>>,
) -> Result<OrbitStatus, String> {
    let mut state = state.lock().map_err(|_| "وضعیت ORBIT در دسترس نیست.".to_string())?;
    state.set_permission(&capability, enabled)?;
    Ok(state.status())
}

#[tauri::command]
fn orbit_stop_all(state: State<'_, Mutex<OrbitState>>) -> Result<OrbitStatus, String> {
    let mut state = state.lock().map_err(|_| "وضعیت ORBIT در دسترس نیست.".to_string())?;
    state.stop_all();
    Ok(state.status())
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
        .manage(Mutex::new(OrbitState::default()))
        .plugin(tauri_plugin_updater::Builder::new().build())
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


#[cfg(test)]
mod orbit_state_tests {
    use super::OrbitState;

    #[test]
    fn permissions_start_disabled() {
        let state = OrbitState::default();
        let status = state.status();
        assert!(!status.enabled);
        assert!(!status.screen_preview);
        assert!(!status.pointer_control);
    }

    #[test]
    fn permissions_are_independent() {
        let mut state = OrbitState::default();
        state.set_permission("screen_preview", true).unwrap();
        state.set_permission("pointer_control", true).unwrap();
        state.set_permission("screen_preview", false).unwrap();

        let status = state.status();
        assert!(status.enabled);
        assert!(!status.screen_preview);
        assert!(status.pointer_control);
    }

    #[test]
    fn unknown_permission_is_rejected_without_changing_state() {
        let mut state = OrbitState::default();
        assert!(state.set_permission("unknown", true).is_err());
        let status = state.status();
        assert!(!status.enabled);
        assert!(!status.screen_preview);
        assert!(!status.pointer_control);
    }

    #[test]
    fn emergency_stop_disables_every_permission() {
        let mut state = OrbitState::default();
        state.set_permission("screen_preview", true).unwrap();
        state.set_permission("pointer_control", true).unwrap();
        state.stop_all();

        let status = state.status();
        assert!(!status.enabled);
        assert!(!status.screen_preview);
        assert!(!status.pointer_control);
    }
}
