/// Non-Windows builds never attempt to inject pointer input.
pub(crate) fn move_pointer(_x: i32, _y: i32) -> Result<(), String> {
    Err("کنترل نشانگر ORBIT فقط در نسخه ویندوز پشتیبانی می‌شود.".into())
}
pub(crate) fn click_primary() -> Result<(), String> {
    Err("کنترل نشانگر ORBIT فقط در نسخه ویندوز پشتیبانی می‌شود.".into())
}
