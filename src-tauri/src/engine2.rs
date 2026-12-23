use serde::{Deserialize, Serialize};
use std::{
    fs::{self, OpenOptions},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::Mutex,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Manager, State};

const ENGINE2_REVISION: &str = "87ae1c6c50acbbee19020fe646b0f04512a70635";

#[derive(Default)]
pub struct Engine2State {
    runtime: Mutex<Runtime>,
}

#[derive(Default)]
struct Runtime {
    child: Option<Child>,
    data_dir: Option<PathBuf>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Engine2Status {
    pub state: String,
    pub message: String,
    pub pid: Option<u32>,
    pub revision: String,
    pub updated_at: String,
}

fn timestamp() -> String {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
        .to_string()
}

fn status_path(data_dir: &Path) -> PathBuf {
    data_dir.join("engine2-status.json")
}

fn write_status(data_dir: &Path, status: &Engine2Status) -> Result<(), String> {
    fs::create_dir_all(data_dir).map_err(|error| format!("ساخت پوشه موتور دوم ناموفق بود: {error}"))?;
    let path = status_path(data_dir);
    let temp = path.with_extension("json.tmp");
    let encoded = serde_json::to_vec_pretty(status).map_err(|error| error.to_string())?;
    fs::write(&temp, encoded).map_err(|error| format!("ذخیره وضعیت موتور دوم ناموفق بود: {error}"))?;
    fs::rename(&temp, &path).or_else(|_| {
        let _ = fs::remove_file(&path);
        fs::rename(&temp, &path)
    }).map_err(|error| format!("ثبت وضعیت موتور دوم ناموفق بود: {error}"))?;
    Ok(())
}

fn read_status(data_dir: &Path) -> Option<Engine2Status> {
    let bytes = fs::read(status_path(data_dir)).ok()?;
    serde_json::from_slice(&bytes).ok()
}

fn is_bootstrap_state(state: &str) -> bool {
    matches!(
        state,
        "starting" | "preparing" | "installing_python" | "installing_dependencies"
    )
}

fn recent_launcher_log(data_dir: &Path) -> Option<String> {
    for name in ["engine2-install.log", "engine2-launch.log"] {
        let content = match fs::read_to_string(data_dir.join(name)) {
            Ok(content) => content,
            Err(_) => continue,
        };
        let lines: Vec<&str> = content
            .lines()
            .filter(|line| !line.trim().is_empty())
            .rev()
            .take(12)
            .collect();
        if lines.is_empty() {
            continue;
        }
        let joined = lines.into_iter().rev().collect::<Vec<_>>().join(" | ");
        let chars: Vec<char> = joined.chars().collect();
        if chars.len() > 900 {
            return Some(chars[chars.len() - 900..].iter().collect());
        }
        return Some(joined);
    }
    None
}

fn make_status(state: &str, message: &str, pid: Option<u32>) -> Engine2Status {
    Engine2Status {
        state: state.to_string(),
        message: message.to_string(),
        pid,
        revision: ENGINE2_REVISION.to_string(),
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
pub fn engine2_start(app: AppHandle, state: State<'_, Engine2State>) -> Result<Engine2Status, String> {
    #[cfg(not(target_os = "windows"))]
    {
        let _ = app;
        let _ = state;
        return Err("موتور MARK LVIII فعلاً فقط در نسخه ویندوز REPLIK قابل اجراست.".into());
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let mut runtime = state.runtime.lock().map_err(|_| "قفل موتور دوم در دسترس نیست.".to_string())?;
        let already_running = match runtime.child.as_mut() {
            Some(child) => child.try_wait().map_err(|error| format!("بررسی وضعیت موتور دوم ناموفق بود: {error}"))?.is_none(),
            None => false,
        };
        if already_running {
            if let Some(dir) = runtime.data_dir.as_deref() {
                return Ok(read_status(dir).unwrap_or_else(|| make_status(
                    "starting",
                    "موتور دوم در حال راه‌اندازی است.",
                    runtime.child.as_ref().map(Child::id),
                )));
            }
        }
        runtime.child.take();

        let resource_dir = app.path().resource_dir().map_err(|error| format!("مسیر منابع برنامه پیدا نشد: {error}"))?;
        let source_dir = resource_dir.join("engine2").join("Mark-LVIII");
        let script = resource_dir.join("engine2").join("Start-Engine2.ps1");
        if !source_dir.join("main.py").is_file() || !script.is_file() {
            return Err("فایل‌های موتور دوم داخل بسته دسکتاپ پیدا نشدند. نصب‌کننده REPLIK را به نسخه جدید به‌روزرسانی کن.".into());
        }

        let data_dir = app.path().app_local_data_dir()
            .map_err(|error| format!("مسیر داده‌های محلی REPLIK پیدا نشد: {error}"))?
            .join("engine2");
        fs::create_dir_all(&data_dir).map_err(|error| format!("ساخت پوشه داده موتور دوم ناموفق بود: {error}"))?;

        let log_path = data_dir.join("engine2-launch.log");
        // Each attempt gets a clean diagnostic log so stale errors cannot
        // obscure the current launch failure.
        let _ = fs::write(data_dir.join("engine2-install.log"), "");
        let log = OpenOptions::new().create(true).truncate(true).write(true).open(&log_path)
            .map_err(|error| format!("فایل گزارش موتور دوم باز نشد: {error}"))?;
        let log_err = log.try_clone().map_err(|error| error.to_string())?;

        let mut command = Command::new("powershell.exe");
        command
            .args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File"])
            .arg(&script)
            .arg("-SourceDir").arg(&source_dir)
            .arg("-DataDir").arg(&data_dir)
            .arg("-Revision").arg(ENGINE2_REVISION)
            .arg("-EngineId").arg("2")
            .creation_flags(0x08000000)
            .stdin(Stdio::null())
            .stdout(Stdio::from(log))
            .stderr(Stdio::from(log_err));

        // Persist the initial state before spawning PowerShell. Writing it
        // afterwards can overwrite the installer's first "preparing" or
        // "installing_dependencies" update when the child starts quickly.
        let starting_message = "موتور دوم راه‌اندازی شد. در اجرای اول وابستگی‌ها نصب می‌شوند و سپس پنجره مستقل آن باز می‌شود.";
        write_status(&data_dir, &make_status("starting", starting_message, None))?;

        let child = match command.spawn() {
            Ok(child) => child,
            Err(error) => {
                let message = format!("اجرای راه‌انداز موتور دوم ناموفق بود: {error}");
                let _ = write_status(&data_dir, &make_status("failed", &message, None));
                return Err(message);
            }
        };
        let pid = child.id();
        runtime.child = Some(child);
        runtime.data_dir = Some(data_dir.clone());
        Ok(make_status("starting", starting_message, Some(pid)))
    }
}

#[tauri::command]
pub fn engine2_status(state: State<'_, Engine2State>) -> Result<Engine2Status, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "قفل موتور دوم در دسترس نیست.".to_string())?;
    let exit_status = match runtime.child.as_mut() {
        Some(child) => child.try_wait().map_err(|error| format!("خواندن وضعیت موتور دوم ناموفق بود: {error}"))?,
        None => None,
    };

    if exit_status.is_none() && runtime.child.is_some() {
        if let Some(dir) = runtime.data_dir.as_deref() {
            return Ok(read_status(dir).unwrap_or_else(|| make_status(
                "starting",
                "موتور دوم در حال آماده‌سازی است.",
                runtime.child.as_ref().map(Child::id),
            )));
        }
    }

    if let Some(exit_status) = exit_status {
        runtime.child.take();
        if let Some(dir) = runtime.data_dir.as_deref() {
            if let Some(mut status) = read_status(dir) {
                let was_bootstrapping = is_bootstrap_state(&status.state);
                let was_running = status.state == "running";

                if was_bootstrapping || was_running {
                    let exit_code = exit_status
                        .code()
                        .map(|code| code.to_string())
                        .unwrap_or_else(|| "نامشخص".to_string());
                    let diagnostics = recent_launcher_log(dir)
                        .map(|text| format!(" جزئیات گزارش: {text}"))
                        .unwrap_or_default();

                    if !exit_status.success() || was_bootstrapping {
                        status.state = "failed".into();
                        status.message = format!(
                            "راه‌انداز موتور دوم پیش از تکمیل اجرا متوقف شد (کد خروج {exit_code}).{diagnostics}"
                        );
                    } else {
                        status.state = "stopped".into();
                        status.message = "فرایند موتور دوم متوقف شده است.".into();
                    }
                    status.pid = None;
                    status.updated_at = timestamp();
                    let _ = write_status(dir, &status);
                }
                return Ok(status);
            }

            let diagnostics = recent_launcher_log(dir).unwrap_or_else(|| {
                "فایل وضعیت ساخته نشد؛ گزارش engine2-launch.log را بررسی کن.".to_string()
            });
            return Ok(make_status(
                "failed",
                &format!("راه‌انداز موتور دوم بدون ثبت وضعیت پایان یافت. {diagnostics}"),
                None,
            ));
        }
    }

    if let Some(dir) = runtime.data_dir.as_deref() {
        return Ok(read_status(dir).unwrap_or_else(|| make_status(
            "not_installed",
            "موتور دوم هنوز اجرا نشده است.",
            None,
        )));
    }

    Ok(make_status("not_installed", "موتور دوم هنوز اجرا نشده است.", None))
}

#[tauri::command]
pub fn engine2_stop(state: State<'_, Engine2State>) -> Result<Engine2Status, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "قفل موتور دوم در دسترس نیست.".to_string())?;
    if let Some(mut child) = runtime.child.take() {
        terminate_process_tree(&mut child);
    }
    if let Some(dir) = runtime.data_dir.as_deref() {
        let status = make_status("stopped", "موتور دوم متوقف شد.", None);
        write_status(dir, &status)?;
        return Ok(status);
    }
    Ok(make_status("stopped", "موتور دوم متوقف است.", None))
}

pub fn shutdown(app: &AppHandle) {
    if let Some(state) = app.try_state::<Engine2State>() {
        if let Ok(mut runtime) = state.runtime.lock() {
            if let Some(mut child) = runtime.child.take() {
                terminate_process_tree(&mut child);
            }
            if let Some(dir) = runtime.data_dir.as_deref() {
                let status = make_status("stopped", "REPLIK بسته شد و موتور دوم نیز متوقف شد.", None);
                let _ = write_status(dir, &status);
            }
        }
    }
}
