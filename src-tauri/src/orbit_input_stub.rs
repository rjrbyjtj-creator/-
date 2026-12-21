use std::{sync::{Arc, Mutex}};
use super::OrbitState;

/// Non-Windows build stub. Pointer control fails closed when no Windows hook is available.
pub(crate) struct MouseHookHandle;

impl MouseHookHandle {
    pub(crate) fn start(_state: Arc<Mutex<OrbitState>>, _app: tauri::AppHandle) -> Result<Self, String> {
        Err("پایش ورودی فیزیکی موس ORBIT فعلاً فقط در ویندوز پشتیبانی می‌شود.".to_string())
    }
}

pub(crate) fn human_override_active() -> bool { false }
