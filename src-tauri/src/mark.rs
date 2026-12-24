use serde::{Deserialize, Serialize};
use std::{
    fs::{self, OpenOptions},
    path::PathBuf,
    process::{Child, Command, Stdio},
    sync::Mutex,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Manager, State};

const MARK_REVISION: &str = "87ae1c6c50acbbee19020fe646b0f04512a70635";

#[derive(Default)]
pub struct MarkState {
    runtime: Mutex<Runtime>,
}

#[derive(Default)]
struct Runtime {
    child: Option<Child>,
    data_dir: Option<PathBuf>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarkStatus {
    pub state: String,
    pub message: String,
    pub pid: Option<u32>,
    pub revision: String,
    pub updated_at: String,
}

fn timestamp() -> String {
    SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs().to_string()
}

fn status_path(data_dir: &PathBuf) -> PathBuf {
    data_dir.join("mark-status.json")
}

fn write_status(data_dir: &PathBuf, status: &MarkStatus) -> Result<(), String> {
    fs::create_dir_all(data_dir).map_err(|e| format!("ساخت پوشه داده MARK ناموفق بود: {e}"))?;
    let path = status_path(data_dir);
    let temp = path.with_extension("json.tmp");
    let bytes = serde_json::to_vec_pretty(status).map_err(|e| e.to_string())?;
    fs::write(&temp, bytes).map_err(|e| format!("ذخیره وضعیت MARK ناموفق بود: {e}"))?;
    fs::rename(&temp, &path).or_else(|_| {
        let _ = fs::remove_file(&path);
        fs::rename(&temp, &path)
    }).map_err(|e| format!("ثبت وضعیت MARK ناموفق بود: {e}"))?;
    Ok(())
}

fn read_status(data_dir: &PathBuf) -> Option<MarkStatus> {
    serde_json::from_slice(&fs::read(status_path(data_dir)).ok()?).ok()
}

fn make_status(state: &str, message: &str, pid: Option<u32>) -> MarkStatus {
    MarkStatus {
        state: state.to_string(),
        message: message.to_string(),
        pid,
        revision: MARK_REVISION.to_string(),
        updated_at: timestamp(),
    }
}

#[cfg(target_os = "windows")]
fn terminate_process_tree(child: &mut Child) {
    use std::os::windows::process::CommandExt;
    let pid = child.id().to_string();
    let _ = Command::new("taskkill")
        .args(["/PID", pid.as_str(), "/T", "/F"])
        .creation_flags(0x08000000)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status();
    let _ = child.wait();
}

#[cfg(not(target_os = "windows"))]
fn terminate_process_tree(child: &mut Child) {
    let _ = child.kill();
    let _ = child.wait();
}

#[tauri::command]
pub fn mark_start(app: AppHandle, state: State<'_, MarkState>) -> Result<MarkStatus, String> {
    #[cfg(not(target_os = "windows"))]
    {
        let _ = app;
        let _ = state;
        return Err("اجرای پنجره تعبیه‌شده MARK فعلاً فقط در نسخه Windows پشتیبانی می‌شود.".into());
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let mut runtime = state.runtime.lock().map_err(|_| "وضعیت MARK در دسترس نیست.".to_string())?;
        let still_running = match runtime.child.as_mut() {
            Some(child) => child.try_wait().map_err(|e| format!("بررسی فرایند MARK ناموفق بود: {e}"))?.is_none(),
            None => false,
        };
        if still_running {
            if let Some(dir) = runtime.data_dir.as_ref() {
                return Ok(read_status(dir).unwrap_or_else(|| make_status(
                    "starting", "MARK در حال آماده‌سازی داخل REPLIK است.", runtime.child.as_ref().map(Child::id)
                )));
            }
        }
        runtime.child.take();

        let resource_dir = app.path().resource_dir().map_err(|e| format!("مسیر منابع برنامه پیدا نشد: {e}"))?;
        let source_dir = resource_dir.join("mark").join("Mark-LVIII");
        let script = resource_dir.join("mark").join("Start-Mark.ps1");
        if !source_dir.join("main.py").is_file() || !source_dir.join("mark_host.py").is_file() || !script.is_file() {
            return Err("بسته MARK داخل نصب REPLIK کامل نیست؛ نصب‌کننده را دوباره دریافت کن.".into());
        }

        let local_data = app.path().app_local_data_dir().map_err(|e| format!("مسیر داده‌های REPLIK پیدا نشد: {e}"))?;
        let data_dir = local_data.join("mark");
        // Reuse the previous single-engine installation when present. This keeps
        // the user's local key, memory and already-installed Python dependencies.
        // Recover data and the installed Python environment from any earlier
        // experimental engine folder. Prefer the most recent single-engine
        // folder so an already-entered Gemini key and dependencies survive.
        let legacy_dir = ["engine3", "engine2", "engine1"]
            .into_iter()
            .map(|name| local_data.join(name))
            .find(|path| {
                path.is_dir() && (
                    path.join(".venv").is_dir()
                    || path.join("Mark-LVIII").is_dir()
                    || path.join("Mark-LVIII").join("config").join("api_keys.json").is_file()
                )
            });
        if !data_dir.exists() {
            if let Some(legacy_dir) = legacy_dir {
                fs::rename(&legacy_dir, &data_dir).or_else(|_| {
                    fs::create_dir_all(&data_dir)?;
                    Ok::<(), std::io::Error>(())
                }).map_err(|e| format!("انتقال تنظیمات محلی MARK ناموفق بود: {e}"))?;
            }
        }
        fs::create_dir_all(&data_dir).map_err(|e| format!("ساخت پوشه داده MARK ناموفق بود: {e}"))?;

        let main_window = app.get_webview_window("main").ok_or("پنجره اصلی REPLIK پیدا نشد.")?;
        let parent_hwnd = main_window.hwnd().map_err(|e| format!("شناسه پنجره REPLIK خوانده نشد: {e}"))?.0 as isize;

        let log_path = data_dir.join("mark-launch.log");
        let _ = fs::write(data_dir.join("mark-install.log"), "");
        let log = OpenOptions::new().create(true).truncate(true).write(true).open(&log_path)
            .map_err(|e| format!("فایل گزارش MARK باز نشد: {e}"))?;
        let log_err = log.try_clone().map_err(|e| e.to_string())?;

        let mut command = Command::new("powershell.exe");
        command
            .args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File"])
            .arg(&script)
            .arg("-SourceDir").arg(&source_dir)
            .arg("-DataDir").arg(&data_dir)
            .arg("-Revision").arg(MARK_REVISION)
            .env("REPLIK_MARK_PARENT_HWND", parent_hwnd.to_string())
            .creation_flags(0x08000000)
            .stdin(Stdio::null())
            .stdout(Stdio::from(log))
            .stderr(Stdio::from(log_err));

        let starting = make_status("starting", "در حال آماده‌سازی MARK برای نمایش داخل REPLIK…", None);
        write_status(&data_dir, &starting)?;
        let child = command.spawn().map_err(|e| {
            let message = format!("راه‌اندازی MARK ناموفق بود: {e}");
            let _ = write_status(&data_dir, &make_status("failed", &message, None));
            message
        })?;
        let pid = child.id();
        runtime.child = Some(child);
        runtime.data_dir = Some(data_dir);
        Ok(make_status("starting", "MARK در حال شروع داخل REPLIK است؛ در اجرای اول وابستگی‌ها بررسی می‌شوند.", Some(pid)))
    }
}

#[tauri::command]
pub fn mark_status(state: State<'_, MarkState>) -> Result<MarkStatus, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "وضعیت MARK در دسترس نیست.".to_string())?;
    let exit_status = match runtime.child.as_mut() {
        Some(child) => child.try_wait().map_err(|e| format!("خواندن وضعیت MARK ناموفق بود: {e}"))?,
        None => None,
    };
    if exit_status.is_none() && runtime.child.is_some() {
        if let Some(dir) = runtime.data_dir.as_ref() {
            return Ok(read_status(dir).unwrap_or_else(|| make_status("starting", "MARK در حال آماده‌سازی است.", runtime.child.as_ref().map(Child::id))));
        }
    }
    if let Some(exit_status) = exit_status {
        runtime.child.take();
        if let Some(dir) = runtime.data_dir.as_ref() {
            if let Some(mut status) = read_status(dir) {
                if matches!(status.state.as_str(), "starting" | "preparing" | "installing_python" | "installing_dependencies" | "running") {
                    status.state = if exit_status.success() { "stopped" } else { "failed" }.into();
                    if !exit_status.success() {
                        status.message = format!("فرایند MARK پیش از پایان عادی متوقف شد. گزارش mark-launch.log را بررسی کن. (کد {})", exit_status.code().map(|v| v.to_string()).unwrap_or_else(|| "نامشخص".into()));
                    } else {
                        status.message = "MARK متوقف شد.".into();
                    }
                    status.pid = None;
                    status.updated_at = timestamp();
                    let _ = write_status(dir, &status);
                }
                return Ok(status);
            }
        }
    }
    if let Some(dir) = runtime.data_dir.as_ref() {
        return Ok(read_status(dir).unwrap_or_else(|| make_status("not_installed", "MARK هنوز اجرا نشده است.", None)));
    }
    Ok(make_status("not_installed", "MARK هنوز اجرا نشده است.", None))
}

#[tauri::command]
pub fn mark_stop(state: State<'_, MarkState>) -> Result<MarkStatus, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "وضعیت MARK در دسترس نیست.".to_string())?;
    if let Some(mut child) = runtime.child.take() {
        terminate_process_tree(&mut child);
    }
    if let Some(dir) = runtime.data_dir.as_ref() {
        let status = make_status("stopped", "MARK متوقف شد.", None);
        write_status(dir, &status)?;
        return Ok(status);
    }
    Ok(make_status("stopped", "MARK متوقف است.", None))
}

#[tauri::command]
pub fn mark_set_bounds(
    app: AppHandle,
    x: i32,
    y: i32,
    width: i32,
    height: i32,
    visible: bool,
    state: State<'_, MarkState>,
) -> Result<bool, String> {
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (app, x, y, width, height, visible, state);
        return Ok(false);
    }
    #[cfg(target_os = "windows")]
    {
        use windows_sys::Win32::Foundation::{BOOL, HWND, LPARAM};
        use windows_sys::Win32::UI::WindowsAndMessaging::{
            EnumChildWindows, GetParent, GetWindowThreadProcessId, SetWindowPos, ShowWindow,
            SW_HIDE, SWP_NOACTIVATE, SWP_SHOWWINDOW,
        };
        let runtime = state.runtime.lock().map_err(|_| "وضعیت MARK در دسترس نیست.".to_string())?;
        let Some(dir) = runtime.data_dir.as_ref() else { return Ok(false); };
        let Some(status) = read_status(dir) else { return Ok(false); };
        let Some(pid) = status.pid else { return Ok(false); };
        if status.state != "running" { return Ok(false); }
        let parent = app.get_webview_window("main").ok_or("پنجره اصلی REPLIK پیدا نشد.")?
            .hwnd().map_err(|e| e.to_string())?.0 as HWND;

        struct Search { pid: u32, parent: HWND, hwnd: HWND }
        unsafe extern "system" fn find_child(hwnd: HWND, data: LPARAM) -> BOOL {
            let search = &mut *(data as *mut Search);
            let mut window_pid = 0u32;
            GetWindowThreadProcessId(hwnd, &mut window_pid);
            if window_pid == search.pid && GetParent(hwnd) == search.parent {
                search.hwnd = hwnd;
                return 0;
            }
            1
        }
        let mut search = Search { pid, parent, hwnd: std::ptr::null_mut() };
        unsafe { EnumChildWindows(parent, Some(find_child), &mut search as *mut Search as LPARAM); }
        if search.hwnd.is_null() { return Ok(false); }
        unsafe {
            if !visible {
                ShowWindow(search.hwnd, SW_HIDE);
                return Ok(true);
            }
            let width = width.max(1);
            let height = height.max(1);
            // HWND_TOP (null) places the embedded Qt child above WebView2.
            // Its bounds stay inside .center-stage, below the existing HUD.
            let flags = SWP_NOACTIVATE | SWP_SHOWWINDOW;
            if SetWindowPos(search.hwnd, std::ptr::null_mut(), x, y, width, height, flags) == 0 {
                return Err("تغییر اندازه پنجره تعبیه‌شده MARK ناموفق بود.".into());
            }
        }
        Ok(true)
    }
}

pub fn shutdown(app: &AppHandle) {
    if let Some(state) = app.try_state::<MarkState>() {
        if let Ok(mut runtime) = state.runtime.lock() {
            if let Some(mut child) = runtime.child.take() {
                terminate_process_tree(&mut child);
            }
            if let Some(dir) = runtime.data_dir.as_ref() {
                let _ = write_status(dir, &make_status("stopped", "REPLIK بسته شد و MARK نیز متوقف شد.", None));
            }
        }
    }
}
