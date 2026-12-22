//! Non-Windows fail-closed implementation.
pub(crate) fn open_app(_app_id: &str) -> Result<(), String> {
    Err("اجرای برنامه‌های ویندوز فقط در نسخه Windows پشتیبانی می‌شود.".into())
}
pub(crate) fn open_url(_url: &str) -> Result<(), String> {
    Err("بازکردن برنامه‌ها فقط در نسخه Windows پشتیبانی می‌شود.".into())
}
pub(crate) fn google_search(_query: &str) -> Result<(), String> {
    Err("جست‌وجوی مستقیم ویندوز فقط در نسخه Windows پشتیبانی می‌شود.".into())
}
