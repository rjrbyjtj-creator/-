/// Non-Windows builds never attempt to inject pointer input.
pub(crate) fn move_pointer(_x: i32, _y: i32) -> Result<(), String> {
    Err("کنترل نشانگر ORBIT فقط در نسخه ویندوز پشتیبانی می‌شود.".into())
}
pub(crate) fn move_pointer_relative(_x: i32, _y: i32) -> Result<(i32, i32), String> {
    Err("حرکت نسبی نشانگر ORBIT فقط در نسخه ویندوز پشتیبانی می‌شود.".into())
}
pub(crate) fn monitor_count() -> i32 { 0 }
pub(crate) fn click_primary() -> Result<(), String> {
    Err("کنترل نشانگر ORBIT فقط در نسخه ویندوز پشتیبانی می‌شود.".into())
}

pub(crate) fn virtual_screen_bounds() -> (i32, i32, i32, i32) { (0, 0, 0, 0) }
pub(crate) fn overlay_position(x: i32, y: i32) -> (i32, i32) { (x, y) }
pub(crate) fn cursor_position() -> Result<(i32, i32), String> {
    Err("موقعیت نشانگر فقط در ویندوز قابل خواندن است.".into())
}
