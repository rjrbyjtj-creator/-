//! Narrow Windows pointer actions for an explicitly consented ORBIT session.
//! Only absolute pointer movement and a primary-button click are exposed.
//! No keyboard injection, shell execution, or background task loop is provided.

use windows_sys::Win32::{
    Foundation::POINT,
    UI::{
        Input::KeyboardAndMouse::{
            SendInput, INPUT, INPUT_0, INPUT_MOUSE, MOUSEINPUT,
            MOUSEEVENTF_ABSOLUTE, MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP,
            MOUSEEVENTF_MOVE, MOUSEEVENTF_VIRTUALDESK,
        },
        WindowsAndMessaging::{
            GetCursorPos, GetSystemMetrics, SM_CMONITORS, SM_CXVIRTUALSCREEN, SM_CYVIRTUALSCREEN,
            SM_XVIRTUALSCREEN, SM_YVIRTUALSCREEN,
        },
    },
};

fn normalize_coordinate(value: i32, origin: i32, extent: i32) -> Result<i32, String> {
    if extent <= 1 || value < origin || value >= origin + extent {
        return Err("مختصات نشانگر خارج از محدوده نمایشگر است.".into());
    }
    Ok((((value - origin) as i64 * 65535) / (extent - 1) as i64) as i32)
}

fn mouse_input(dx: i32, dy: i32, flags: u32) -> INPUT {
    INPUT {
        r#type: INPUT_MOUSE,
        Anonymous: INPUT_0 {
            mi: MOUSEINPUT {
                dx,
                dy,
                mouseData: 0,
                dwFlags: flags,
                time: 0,
                dwExtraInfo: 0,
            },
        },
    }
}

fn relative_coordinate(value: i32, origin: i32, extent: i32) -> Result<i32, String> {
    if !(0..=1000).contains(&value) || extent <= 1 {
        return Err("مختصات نسبی باید بین ۰ تا ۱۰۰۰ و محدوده نمایشگر معتبر باشد.".into());
    }
    Ok(origin + ((value as i64 * (extent - 1) as i64) / 1000) as i32)
}

pub(crate) fn monitor_count() -> i32 {
    unsafe { GetSystemMetrics(SM_CMONITORS) }
}

pub(crate) fn move_pointer_relative(x: i32, y: i32) -> Result<(i32, i32), String> {
    if monitor_count() != 1 {
        return Err("حرکت نسبی ORBIT فعلاً فقط با یک نمایشگر فعال پشتیبانی می‌شود.".into());
    }
    let (left, top, width, height) = virtual_screen_bounds();
    let x = relative_coordinate(x, left, width)?;
    let y = relative_coordinate(y, top, height)?;
    move_pointer(x, y)?;
    Ok((x, y))
}

pub(crate) fn virtual_screen_bounds() -> (i32, i32, i32, i32) {
    unsafe {
        (
            GetSystemMetrics(SM_XVIRTUALSCREEN),
            GetSystemMetrics(SM_YVIRTUALSCREEN),
            GetSystemMetrics(SM_CXVIRTUALSCREEN),
            GetSystemMetrics(SM_CYVIRTUALSCREEN),
        )
    }
}

fn physical_to_logical(value: i32, scale_factor: f64) -> i32 {
    let scale = if scale_factor.is_finite() && scale_factor >= 0.5 {
        scale_factor
    } else {
        1.0
    };
    (value as f64 / scale).round() as i32
}

pub(crate) fn overlay_position(x: i32, y: i32, scale_factor: f64) -> (i32, i32) {
    let (left, top, _, _) = virtual_screen_bounds();
    (
        physical_to_logical(x - left, scale_factor),
        physical_to_logical(y - top, scale_factor),
    )
}

pub(crate) fn cursor_position() -> Result<(i32, i32), String> {
    let mut point: POINT = unsafe { std::mem::zeroed() };
    if unsafe { GetCursorPos(&mut point) } == 0 {
        return Err("خواندن موقعیت نشانگر ویندوز ناموفق بود.".into());
    }
    Ok((point.x, point.y))
}

pub(crate) fn move_pointer(x: i32, y: i32) -> Result<(), String> {
    let left = unsafe { GetSystemMetrics(SM_XVIRTUALSCREEN) };
    let top = unsafe { GetSystemMetrics(SM_YVIRTUALSCREEN) };
    let width = unsafe { GetSystemMetrics(SM_CXVIRTUALSCREEN) };
    let height = unsafe { GetSystemMetrics(SM_CYVIRTUALSCREEN) };
    let dx = normalize_coordinate(x, left, width)?;
    let dy = normalize_coordinate(y, top, height)?;
    let input = mouse_input(dx, dy, MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK);
    let sent = unsafe { SendInput(1, &input, std::mem::size_of::<INPUT>() as i32) };
    if sent != 1 { return Err("ارسال فرمان حرکت نشانگر به ویندوز ناموفق بود.".into()); }
    Ok(())
}

pub(crate) fn click_primary() -> Result<(), String> {
    let inputs = [
        mouse_input(0, 0, MOUSEEVENTF_LEFTDOWN),
        mouse_input(0, 0, MOUSEEVENTF_LEFTUP),
    ];
    let sent = unsafe { SendInput(inputs.len() as u32, inputs.as_ptr(), std::mem::size_of::<INPUT>() as i32) };
    if sent != inputs.len() as u32 { return Err("ارسال فرمان کلیک به ویندوز ناموفق بود.".into()); }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{normalize_coordinate, physical_to_logical};

    #[test]
    fn maps_relative_image_coordinates_to_screen_edges() {
        assert_eq!(super::relative_coordinate(0, -100, 200).unwrap(), -100);
        assert_eq!(super::relative_coordinate(1000, -100, 200).unwrap(), 99);
        assert_eq!(super::relative_coordinate(500, 0, 101).unwrap(), 50);
    }

    #[test]
    fn rejects_relative_coordinates_outside_the_image() {
        assert!(super::relative_coordinate(-1, 0, 100).is_err());
        assert!(super::relative_coordinate(1001, 0, 100).is_err());
        assert!(super::relative_coordinate(500, 0, 1).is_err());
    }

    #[test]
    fn converts_physical_overlay_coordinates_to_logical_css_pixels() {
        assert_eq!(physical_to_logical(0, 1.5), 0);
        assert_eq!(physical_to_logical(150, 1.5), 100);
        assert_eq!(physical_to_logical(300, 2.0), 150);
        assert_eq!(physical_to_logical(100, 0.0), 100);
        assert_eq!(physical_to_logical(100, f64::NAN), 100);
    }

    #[test]
    fn maps_virtual_screen_edges_to_absolute_input_range() {
        assert_eq!(normalize_coordinate(-1920, -1920, 3840).unwrap(), 0);
        assert_eq!(normalize_coordinate(1919, -1920, 3840).unwrap(), 65535);
    }

    #[test]
    fn rejects_coordinates_outside_virtual_screen() {
        assert!(normalize_coordinate(-1921, -1920, 3840).is_err());
        assert!(normalize_coordinate(1920, -1920, 3840).is_err());
        assert!(normalize_coordinate(0, 0, 1).is_err());
    }
}
