use rand::{rngs::OsRng, RngCore};
use serde::Serialize;
use std::{
    fs,
    net::TcpListener,
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::Mutex,
    time::{Duration, SystemTime, UNIX_EPOCH},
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
    port: Option<u16>,
    token: Option<String>,
    last_message: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct MarkStatus {
    pub state: String,
    pub message: String,
    pub pid: Option<u32>,
    pub revision: String,
    pub updated_at: String,
    pub api_url: Option<String>,
    pub api_token: Option<String>,
}

fn timestamp() -> String {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
        .to_string()
}

fn build_status(
    state: &str,
    message: &str,
    pid: Option<u32>,
    port: Option<u16>,
    token: Option<&str>,
) -> MarkStatus {
    MarkStatus {
        state: state.to_string(),
        message: message.to_string(),
        pid,
        revision: MARK_REVISION.to_string(),
        updated_at: timestamp(),
        api_url: port.map(|p| format!("http://127.0.0.1:{p}")),
        api_token: token.map(str::to_string),
    }
}

fn allocate_local_port() -> Result<u16, String> {
    let listener = TcpListener::bind(("127.0.0.1", 0))
        .map_err(|e| format!("اختصاص درگاه محلی MARK ناموفق بود: {e}"))?;
    listener.local_addr().map(|a| a.port()).map_err(|e| e.to_string())
}

fn create_token() -> String {
    let mut bytes = [0u8; 32];
    OsRng.fill_bytes(&mut bytes);
    let mut out = String::with_capacity(64);
    for byte in bytes {
        use std::fmt::Write;
        let _ = write!(&mut out, "{byte:02x}");
    }
    out
}

fn copy_missing_tree(source: &Path, target: &Path) -> Result<(), String> {
    fs::create_dir_all(target).map_err(|e| format!("ساخت پوشه مهاجرت MARK ناموفق بود: {e}"))?;
    let entries = fs::read_dir(source).map_err(|e| format!("خواندن اطلاعات قبلی MARK ناموفق بود: {e}"))?;
    for entry in entries {
        let entry = entry.map_err(|e| e.to_string())?;
        let source_path = entry.path();
        let target_path = target.join(entry.file_name());
        let file_type = entry.file_type().map_err(|e| e.to_string())?;
        if file_type.is_symlink() {
            continue;
        }
        if file_type.is_dir() {
            copy_missing_tree(&source_path, &target_path)?;
        } else if file_type.is_file() && !target_path.exists() {
            if let Some(parent) = target_path.parent() {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            fs::copy(&source_path, &target_path).map_err(|e| {
                format!("کپی اطلاعات محلی MARK ناموفق بود: {e}")
            })?;
        }
    }
    Ok(())
}

fn migrate_user_data(local_data: &PathBuf, target: &PathBuf) -> Result<(), String> {
    for old_name in ["engine3", "engine2", "engine1"] {
        let old = local_data.join(old_name);
        if !old.is_dir() {
            continue;
        }
        if !target.exists() {
            // Fast path: a complete previous install is moved intact.
            match fs::rename(&old, target) {
                Ok(()) => return Ok(()),
                Err(_) => {
                    // Cross-volume and locked-folder cases use a non-destructive copy.
                    copy_missing_tree(&old, target)?;
                    return Ok(());
                }
            }
        }
        // A partial MARK directory may already exist after an interrupted
        // first launch. Fill only missing files from the prior install and
        // leave that original directory intact as a recovery copy.
        copy_missing_tree(&old, target)?;
        return Ok(());
    }
    Ok(())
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

fn service_ready(port: u16) -> bool {
    ureq::get(&format!("http://127.0.0.1:{port}/healthz"))
        .timeout(Duration::from_millis(350))
        .call()
        .map(|response| response.status() == 200)
        .unwrap_or(false)
}

#[tauri::command]
pub fn mark_start(app: AppHandle, state: State<'_, MarkState>) -> Result<MarkStatus, String> {
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (app, state);
        return Err("سرویس یکپارچه MARK در این نسخه فقط برای Windows بسته‌بندی شده است.".into());
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let mut runtime = state.runtime.lock()
            .map_err(|_| "وضعیت سرویس MARK در دسترس نیست.".to_string())?;

        if runtime.child.is_some() {
            let (pid, exit) = {
                let child = runtime.child.as_mut().expect("child was checked above");
                let pid = child.id();
                let exit = child.try_wait()
                    .map_err(|e| format!("بررسی فرایند MARK ناموفق بود: {e}"))?;
                (pid, exit)
            };
            match exit {
                None => {
                    let port = runtime.port;
                    let token = runtime.token.clone();
                    let ready = port.map(service_ready).unwrap_or(false);
                    return Ok(build_status(
                        if ready { "running" } else { "starting" },
                        if ready { "سرویس MARK آماده است." } else { "سرویس MARK در حال راه‌اندازی است." },
                        Some(pid),
                        port,
                        token.as_deref(),
                    ));
                }
                Some(exit) => {
                    runtime.child.take();
                    runtime.token = None;
                    runtime.port = None;
                    runtime.last_message = if exit.success() {
                        "سرویس MARK متوقف شده است.".into()
                    } else {
                        format!("سرویس MARK با کد خروج {:?} متوقف شد. گزارش محلی mark-service-stderr.log را بررسی کن.", exit.code())
                    };
                }
            }
        }

        let resources = app.path().resource_dir()
            .map_err(|e| format!("مسیر منابع REPLIK پیدا نشد: {e}"))?;
        let mark_root = resources.join("mark");
        let source_dir = mark_root.join("Mark-LVIII");
        let script = mark_root.join("Start-Mark.ps1");
        for required in ["main.py", "replik_mark_service.py", "requirements-replik.txt"] {
            if !source_dir.join(required).is_file() {
                return Err(format!("بسته محلی MARK ناقص است؛ فایل {required} پیدا نشد. نصاب را دوباره دریافت کن."));
            }
        }
        if !script.is_file() {
            return Err("راه‌انداز محلی MARK داخل بسته REPLIK پیدا نشد.".into());
        }

        let local_data = app.path().app_local_data_dir()
            .map_err(|e| format!("مسیر داده‌های محلی REPLIK پیدا نشد: {e}"))?;
        fs::create_dir_all(&local_data)
            .map_err(|e| format!("ساخت مسیر داده‌های REPLIK ناموفق بود: {e}"))?;
        let data_dir = local_data.join("mark");
        migrate_user_data(&local_data, &data_dir)?;
        fs::create_dir_all(&data_dir)
            .map_err(|e| format!("ساخت پوشه اطلاعات MARK ناموفق بود: {e}"))?;

        let port = allocate_local_port()?;
        let token = create_token();
        let stdout_path = data_dir.join("mark-launch.log");
        let stderr_path = data_dir.join("mark-service-stderr.log");
        let stdout = fs::OpenOptions::new().create(true).append(true).open(&stdout_path)
            .map_err(|e| format!("گزارش راه‌اندازی MARK باز نشد: {e}"))?;
        let stderr = fs::OpenOptions::new().create(true).append(true).open(&stderr_path)
            .map_err(|e| format!("گزارش خطای MARK باز نشد: {e}"))?;

        let mut command = Command::new("powershell.exe");
        command
            .args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File"])
            .arg(&script)
            .arg("-SourceDir").arg(&source_dir)
            .arg("-DataDir").arg(&data_dir)
            .arg("-Port").arg(port.to_string())
            .arg("-Revision").arg(MARK_REVISION)
            .env("REPLIK_MARK_TOKEN", &token)
            .env("PYTHONUTF8", "1")
            .env("PYTHONIOENCODING", "utf-8:backslashreplace")
            .creation_flags(0x08000000)
            .stdin(Stdio::null())
            .stdout(Stdio::from(stdout))
            .stderr(Stdio::from(stderr));

        let child = command.spawn()
            .map_err(|e| format!("اجرای سرویس MARK ناموفق بود: {e}"))?;
        let pid = child.id();

        runtime.child = Some(child);
        runtime.data_dir = Some(data_dir);
        runtime.port = Some(port);
        runtime.token = Some(token.clone());
        runtime.last_message = "سرویس MARK در حال آماده‌سازی است؛ اجرای اول ممکن است وابستگی‌ها را نصب کند.".into();

        Ok(build_status(
            "starting",
            &runtime.last_message,
            Some(pid),
            Some(port),
            Some(&token),
        ))
    }
}

#[tauri::command]
pub fn mark_status(state: State<'_, MarkState>) -> Result<MarkStatus, String> {
    let mut runtime = state.runtime.lock()
        .map_err(|_| "وضعیت سرویس MARK در دسترس نیست.".to_string())?;

    let exit = match runtime.child.as_mut() {
        Some(child) => child.try_wait().map_err(|e| format!("خواندن وضعیت MARK ناموفق بود: {e}"))?,
        None => None,
    };
    if let Some(exit) = exit {
        runtime.child.take();
        runtime.last_message = if exit.success() {
            "سرویس MARK متوقف شده است.".into()
        } else {
            format!("سرویس MARK با کد خروج {:?} متوقف شد. گزارش‌های محلی MARK را بررسی کن.", exit.code())
        };
        let final_state = if exit.success() { "stopped" } else { "failed" };
        runtime.token = None;
        runtime.port = None;
        return Ok(build_status(final_state, &runtime.last_message, None, None, None));
    }

    if let Some(child) = runtime.child.as_ref() {
        let port = runtime.port;
        let token = runtime.token.clone();
        let ready = port.map(service_ready).unwrap_or(false);
        let message = if ready {
            "سرویس MARK آماده است."
        } else {
            "در حال آماده‌سازی رابط و backend داخلی MARK…"
        };
        return Ok(build_status(
            if ready { "running" } else { "starting" },
            message,
            Some(child.id()),
            port,
            token.as_deref(),
        ));
    }

    Ok(build_status(
        "not_installed",
        if runtime.last_message.is_empty() { "سرویس MARK هنوز اجرا نشده است." } else { &runtime.last_message },
        None,
        None,
        None,
    ))
}

#[tauri::command]
pub fn mark_stop(state: State<'_, MarkState>) -> Result<MarkStatus, String> {
    let mut runtime = state.runtime.lock()
        .map_err(|_| "وضعیت سرویس MARK در دسترس نیست.".to_string())?;
    if let Some(mut child) = runtime.child.take() {
        terminate_process_tree(&mut child);
    }
    runtime.token = None;
    runtime.port = None;
    runtime.last_message = "سرویس MARK متوقف شد.".into();
    Ok(build_status("stopped", &runtime.last_message, None, None, None))
}

pub fn shutdown(app: &AppHandle) {
    if let Some(state) = app.try_state::<MarkState>() {
        if let Ok(mut runtime) = state.runtime.lock() {
            if let Some(mut child) = runtime.child.take() {
                terminate_process_tree(&mut child);
            }
            runtime.token = None;
            runtime.port = None;
            runtime.last_message = "REPLIK بسته شد؛ سرویس MARK نیز متوقف شد.".into();
        }
    }
}
