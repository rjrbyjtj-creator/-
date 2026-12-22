//! Allowlisted Windows application launching and safe web navigation for ORBIT.
use windows_sys::Win32::UI::Shell::ShellExecuteW;
use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

fn app_target(app_id: &str) -> Option<&'static str> {
    match app_id.trim().to_ascii_lowercase().as_str() {
        "chrome" | "google" | "google-chrome" => Some("chrome.exe"),
        "notepad" => Some("notepad.exe"),
        "calculator" | "calc" => Some("calc.exe"),
        "explorer" | "file-explorer" => Some("explorer.exe"),
        "paint" | "mspaint" => Some("mspaint.exe"),
        "telegram" => Some("tg://"),
        _ => None,
    }
}

fn wide(value: &str) -> Vec<u16> {
    value.encode_utf16().chain(std::iter::once(0)).collect()
}

fn shell_open(target: &str) -> Result<(), String> {
    let operation = wide("open");
    let target = wide(target);
    let result = unsafe {
        ShellExecuteW(std::ptr::null_mut(), operation.as_ptr(), target.as_ptr(),
            std::ptr::null(), std::ptr::null(), SW_SHOWNORMAL)
    };
    if result as isize <= 32 {
        return Err(format!("ویندوز نتوانست برنامه یا نشانی درخواستی را باز کند (کد {}).", result as isize));
    }
    Ok(())
}

fn shell_open_with_args(target: &str, args: &str) -> Result<(), String> {
    let operation = wide("open");
    let target_wide = wide(target);
    let args_wide = wide(args);
    let result = unsafe {
        ShellExecuteW(std::ptr::null_mut(), operation.as_ptr(), target_wide.as_ptr(),
            args_wide.as_ptr(), std::ptr::null(), SW_SHOWNORMAL)
    };
    if result as isize <= 32 {
        return Err(format!("ویندوز نتوانست {} را با نشانی درخواستی باز کند (کد {}).", target, result as isize));
    }
    Ok(())
}

pub(crate) fn open_app(app_id: &str) -> Result<(), String> {
    let target = app_target(app_id).ok_or_else(|| "این برنامه در فهرست مجاز ORBIT نیست.".to_string())?;
    shell_open(target)
}

fn is_safe_web_url(url: &str) -> bool {
    let trimmed = url.trim();
    let lower = trimmed.to_ascii_lowercase();
    (lower.starts_with("https://") || lower.starts_with("http://"))
        && !trimmed.chars().any(|c| c.is_control() || matches!(c, '\\' | ' ' | '"' | '<' | '>' | '|'))
}

pub(crate) fn open_url(url: &str) -> Result<(), String> {
    let trimmed = url.trim();
    if !is_safe_web_url(trimmed) {
        return Err("فقط نشانی‌های معتبر HTTP و HTTPS قابل بازشدن هستند.".into());
    }
    // Keep browser navigation inside the dedicated Chrome workflow rather than
    // unexpectedly opening a different system-default browser.
    shell_open_with_args("chrome.exe", trimmed)
}

fn encode_query(query: &str) -> String {
    let mut encoded = String::new();
    for byte in query.bytes() {
        if byte.is_ascii_alphanumeric() || b"-_.~".contains(&byte) {
            encoded.push(byte as char);
        } else {
            encoded.push_str(&format!("%{byte:02X}"));
        }
    }
    encoded
}

pub(crate) fn google_search(query: &str) -> Result<(), String> {
    let query = query.trim();
    if query.is_empty() || query.len() > 500 {
        return Err("عبارت جست‌وجو باید بین ۱ تا ۵۰۰ نویسه باشد.".into());
    }
    let url = format!("https://www.google.com/search?q={}", encode_query(query));
    // Search requests explicitly target Chrome instead of silently using the system default browser.
    shell_open_with_args("chrome.exe", &url)
}

#[cfg(test)]
mod tests {
    use super::{app_target, encode_query, is_safe_web_url};
    #[test] fn only_allowlisted_app_ids_resolve() {
        assert_eq!(app_target("chrome"), Some("chrome.exe"));
        assert_eq!(app_target("google"), Some("chrome.exe"));
        assert_eq!(app_target("telegram"), Some("tg://"));
        assert_eq!(app_target("powershell"), None);
        assert_eq!(app_target("cmd /c whoami"), None);
    }
    #[test] fn search_query_is_percent_encoded() {
        assert_eq!(encode_query("hello world"), "hello%20world");
        assert_eq!(encode_query("تلگرام"), "%D8%AA%D9%84%DA%AF%D8%B1%D8%A7%D9%85");
    }
    #[test] fn web_navigation_accepts_only_safe_http_urls() {
        assert!(is_safe_web_url("https://web.telegram.org/"));
        assert!(is_safe_web_url("http://localhost:3000"));
        assert!(!is_safe_web_url("javascript:alert(1)"));
        assert!(!is_safe_web_url("https://example.com/with space"));
        assert!(!is_safe_web_url("https://example.com/\" onclick=\"x"));
        assert!(!is_safe_web_url("https://example.com\\path"));
    }
}
