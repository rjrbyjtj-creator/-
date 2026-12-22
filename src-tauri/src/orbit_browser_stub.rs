//! Non-Windows fail-closed browser automation implementation.
use serde_json::Value;

pub(crate) fn start_browser() -> Result<(), String> {
    Err("کنترل Chrome از طریق ORBIT فقط در نسخه Windows پشتیبانی می‌شود.".into())
}
pub(crate) fn list_tabs() -> Result<Value, String> {
    Err("فهرست تب‌های Chrome فقط در نسخه Windows در دسترس است.".into())
}
pub(crate) fn navigate(_target_id: &str, _url: &str) -> Result<Value, String> {
    Err("هدایت تب‌های Chrome فقط در نسخه Windows در دسترس است.".into())
}
pub(crate) fn inspect(_target_id: &str) -> Result<Value, String> {
    Err("بررسی عناصر صفحه فقط در نسخه Windows در دسترس است.".into())
}
pub(crate) fn fill_textbox(_target_id: &str, _index: usize, _text: &str) -> Result<Value, String> {
    Err("ورود متن به کادرها فقط در نسخه Windows در دسترس است.".into())
}
pub(crate) fn stop_browser() -> Result<(), String> { Ok(()) }
pub(crate) fn click_control(_target_id: &str, _index: usize, _label: &str, _confirmation: &str) -> Result<Value, String> {
    Err("کلیک کنترل‌های Chrome فقط در نسخه Windows در دسترس است.".into())
}
