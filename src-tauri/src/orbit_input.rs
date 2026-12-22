//! Windows-only physical input monitor for ORBIT.
//! Mouse and keyboard hooks exist only while the user has explicitly enabled pointer_control.

use std::{
    sync::{mpsc::{sync_channel, SyncSender, TryRecvError}, Arc, Mutex, OnceLock, atomic::{AtomicBool, AtomicU64, Ordering}},
    thread::{self, JoinHandle},
    time::{Duration, Instant},
};
use windows_sys::Win32::{
    Foundation::{GetLastError, LPARAM, LRESULT, WPARAM},
    System::LibraryLoader::GetModuleHandleW,
    UI::WindowsAndMessaging::{
        CallNextHookEx, DispatchMessageW, PeekMessageW, SetWindowsHookExW,
        TranslateMessage, UnhookWindowsHookEx, HHOOK, KBDLLHOOKSTRUCT, MSLLHOOKSTRUCT,
        LLMHF_INJECTED, LLMHF_LOWER_IL_INJECTED, LLKHF_INJECTED, LLKHF_LOWER_IL_INJECTED,
        PM_REMOVE, WH_KEYBOARD_LL, WH_MOUSE_LL, WM_KEYDOWN, WM_KEYUP, WM_SYSKEYDOWN,
        WM_SYSKEYUP, WM_LBUTTONDOWN, WM_LBUTTONUP, WM_MBUTTONDOWN, WM_MBUTTONUP,
        WM_MOUSEHWHEEL, WM_MOUSEMOVE, WM_MOUSEWHEEL, WM_RBUTTONDOWN,
        WM_RBUTTONUP, WM_XBUTTONDOWN, WM_XBUTTONUP, MSG,
    },
};

use super::OrbitState;
use tauri::{AppHandle, Emitter, Manager};

static ACTIVITY_SENDER: OnceLock<Mutex<Option<SyncSender<()>>>> = OnceLock::new();
static HUMAN_OVERRIDE_ACTIVE: AtomicBool = AtomicBool::new(false);
static HUMAN_INPUT_EPOCH: AtomicU64 = AtomicU64::new(0);
static PROCESSED_INPUT_EPOCH: AtomicU64 = AtomicU64::new(0);

fn override_gate_is_active(active: bool, input_epoch: u64, processed_epoch: u64) -> bool {
    active || input_epoch != processed_epoch
}

pub(crate) fn human_override_active() -> bool {
    override_gate_is_active(
        HUMAN_OVERRIDE_ACTIVE.load(Ordering::Acquire),
        HUMAN_INPUT_EPOCH.load(Ordering::Acquire),
        PROCESSED_INPUT_EPOCH.load(Ordering::Acquire),
    )
}

fn sender_slot() -> &'static Mutex<Option<SyncSender<()>>> {
    ACTIVITY_SENDER.get_or_init(|| Mutex::new(None))
}

fn is_mouse_activity(message: u32) -> bool {
    matches!(message,
        WM_MOUSEMOVE | WM_LBUTTONDOWN | WM_LBUTTONUP | WM_RBUTTONDOWN |
        WM_RBUTTONUP | WM_MBUTTONDOWN | WM_MBUTTONUP | WM_MOUSEWHEEL |
        WM_MOUSEHWHEEL | WM_XBUTTONDOWN | WM_XBUTTONUP
    )
}

fn is_human_mouse_activity(message: u32, flags: u32) -> bool {
    let injected = LLMHF_INJECTED | LLMHF_LOWER_IL_INJECTED;
    is_mouse_activity(message) && flags & injected == 0
}

fn is_keyboard_activity(message: u32) -> bool {
    matches!(message, WM_KEYDOWN | WM_KEYUP | WM_SYSKEYDOWN | WM_SYSKEYUP)
}

fn is_human_keyboard_activity(message: u32, flags: u32) -> bool {
    let injected = LLKHF_INJECTED | LLKHF_LOWER_IL_INJECTED;
    is_keyboard_activity(message) && flags & injected == 0
}

fn note_physical_input() {
    // Set the lock-free action gate before notifying the state worker.
    HUMAN_INPUT_EPOCH.fetch_add(1, Ordering::AcqRel);
    HUMAN_OVERRIDE_ACTIVE.store(true, Ordering::Release);
    if let Ok(slot) = sender_slot().lock() {
        if let Some(sender) = slot.as_ref() {
            // Coalesce bursts: one pending event is enough to yield ownership.
            let _ = sender.try_send(());
        }
    }
}

unsafe extern "system" fn low_level_mouse_proc(code: i32, w_param: WPARAM, l_param: LPARAM) -> LRESULT {
    if code >= 0 {
        let event = &*(l_param as *const MSLLHOOKSTRUCT);
        if is_human_mouse_activity(w_param as u32, event.flags) {
            note_physical_input();
        }
    }
    CallNextHookEx(std::ptr::null_mut(), code, w_param, l_param)
}

unsafe extern "system" fn low_level_keyboard_proc(code: i32, w_param: WPARAM, l_param: LPARAM) -> LRESULT {
    if code >= 0 {
        let event = &*(l_param as *const KBDLLHOOKSTRUCT);
        if is_human_keyboard_activity(w_param as u32, event.flags) {
            note_physical_input();
        }
    }
    CallNextHookEx(std::ptr::null_mut(), code, w_param, l_param)
}

pub(crate) struct MouseHookHandle {
    stop: Arc<AtomicBool>,
    thread: Option<JoinHandle<()>>,
}

impl MouseHookHandle {
    pub(crate) fn start(state: Arc<Mutex<OrbitState>>, app: AppHandle) -> Result<Self, String> {
        HUMAN_OVERRIDE_ACTIVE.store(false, Ordering::Release);
        let current_epoch = HUMAN_INPUT_EPOCH.load(Ordering::Acquire);
        PROCESSED_INPUT_EPOCH.store(current_epoch, Ordering::Release);
        let stop = Arc::new(AtomicBool::new(false));
        let worker_stop = Arc::clone(&stop);
        let (ready_tx, ready_rx) = sync_channel::<Result<(), String>>(1);
        let worker = thread::Builder::new()
            .name("replik-orbit-mouse-hook".into())
            .spawn(move || {
                let (activity_tx, activity_rx) = sync_channel::<()>(1);
                {
                    let mut slot = match sender_slot().lock() {
                        Ok(slot) => slot,
                        Err(_) => { let _ = ready_tx.send(Err("قفل سرویس تشخیص موس در دسترس نیست.".into())); return; }
                    };
                    if slot.is_some() {
                        let _ = ready_tx.send(Err("سرویس تشخیص ورودی موس از قبل فعال است.".into()));
                        return;
                    }
                    *slot = Some(activity_tx);
                }

                let module = unsafe { GetModuleHandleW(std::ptr::null()) };
                let hook: HHOOK = unsafe { SetWindowsHookExW(WH_MOUSE_LL, Some(low_level_mouse_proc), module, 0) };
                if hook.is_null() {
                    if let Ok(mut slot) = sender_slot().lock() { *slot = None; }
                    let code = unsafe { GetLastError() };
                    let _ = ready_tx.send(Err(format!("نصب پایشگر ورودی موس ویندوز ناموفق بود (کد {code}).")));
                    return;
                }
                let keyboard_hook: HHOOK = unsafe { SetWindowsHookExW(WH_KEYBOARD_LL, Some(low_level_keyboard_proc), module, 0) };
                if keyboard_hook.is_null() {
                    unsafe { UnhookWindowsHookEx(hook); }
                    if let Ok(mut slot) = sender_slot().lock() { *slot = None; }
                    let code = unsafe { GetLastError() };
                    let _ = ready_tx.send(Err(format!("نصب پایشگر ورودی صفحه‌کلید ویندوز ناموفق بود (کد {code}).")));
                    return;
                }

                // A message queue must exist on this thread for both low-level hooks.
                let mut message: MSG = unsafe { std::mem::zeroed() };
                unsafe { PeekMessageW(&mut message, std::ptr::null_mut(), 0, 0, PM_REMOVE); }
                let _ = ready_tx.send(Ok(()));
                let mut last_idle_check = Instant::now();

                while !worker_stop.load(Ordering::Acquire) {
                    while unsafe { PeekMessageW(&mut message, std::ptr::null_mut(), 0, 0, PM_REMOVE) } > 0 {
                        unsafe { TranslateMessage(&message); DispatchMessageW(&message); }
                    }

                    loop {
                        match activity_rx.try_recv() {
                            Ok(()) => {
                                // Snapshot before updating state. Any event arriving after this
                                // read remains visible as an unprocessed epoch to the action gate.
                                let observed_epoch = HUMAN_INPUT_EPOCH.load(Ordering::Acquire);
                                if let Ok(mut current) = state.lock() { current.note_human_input(); }
                                PROCESSED_INPUT_EPOCH.store(observed_epoch, Ordering::Release);
                                let _ = app.emit_to("orbit-overlay", "orbit-pointer-hide", ());
                            },
                            Err(TryRecvError::Empty) | Err(TryRecvError::Disconnected) => break,
                        }
                    }

                    if last_idle_check.elapsed() >= Duration::from_millis(40) {
                        // Never resume from a stale idle timestamp while an input notification
                        // is still pending. The epoch comparison also catches input arriving
                        // after this snapshot but before the ownership transition completes.
                        let observed_epoch = HUMAN_INPUT_EPOCH.load(Ordering::Acquire);
                        if observed_epoch == PROCESSED_INPUT_EPOCH.load(Ordering::Acquire) {
                            if let Ok(mut current) = state.lock() {
                                if current.resume_pointer_if_idle() {
                                    HUMAN_OVERRIDE_ACTIVE.store(false, Ordering::Release);
                                    if HUMAN_INPUT_EPOCH.load(Ordering::Acquire) != observed_epoch {
                                        HUMAN_OVERRIDE_ACTIVE.store(true, Ordering::Release);
                                        let _ = app.emit_to("orbit-overlay", "orbit-pointer-hide", ());
                                    } else if let Ok((x, y)) = super::orbit_pointer::cursor_position() {
                                        let scale_factor = app.get_webview_window("orbit-overlay")
                                            .and_then(|overlay| overlay.scale_factor().ok())
                                            .unwrap_or(1.0);
                                        let (overlay_x, overlay_y) = super::orbit_pointer::overlay_position(x, y, scale_factor);
                                        let _ = app.emit_to("orbit-overlay", "orbit-pointer-show", serde_json::json!({"x": overlay_x, "y": overlay_y}));
                                    }
                                }
                            }
                        }
                        last_idle_check = Instant::now();
                    }
                    thread::sleep(Duration::from_millis(8));
                }

                if let Ok(mut slot) = sender_slot().lock() { *slot = None; }
                unsafe {
                    UnhookWindowsHookEx(keyboard_hook);
                    UnhookWindowsHookEx(hook);
                }
            })
            .map_err(|error| format!("ساخت نخ پایشگر موس ناموفق بود: {error}"))?;

        match ready_rx.recv() {
            Ok(Ok(())) => Ok(Self { stop, thread: Some(worker) }),
            Ok(Err(error)) => { let _ = worker.join(); Err(error) }
            Err(_) => { stop.store(true, Ordering::Release); let _ = worker.join(); Err("پایشگر ورودی موس راه‌اندازی نشد.".into()) }
        }
    }
}

impl Drop for MouseHookHandle {
    fn drop(&mut self) {
        HUMAN_OVERRIDE_ACTIVE.store(false, Ordering::Release);
        self.stop.store(true, Ordering::Release);
        if let Some(worker) = self.thread.take() { let _ = worker.join(); }
    }
}

#[cfg(test)]
mod tests {
    use super::{is_human_keyboard_activity, is_human_mouse_activity, is_keyboard_activity, is_mouse_activity};
    use windows_sys::Win32::UI::WindowsAndMessaging::{LLKHF_INJECTED, LLKHF_LOWER_IL_INJECTED, LLMHF_INJECTED, LLMHF_LOWER_IL_INJECTED};
    use windows_sys::Win32::UI::WindowsAndMessaging::{WM_KEYDOWN, WM_KEYUP, WM_SYSKEYDOWN, WM_SYSKEYUP, WM_MOUSEMOVE, WM_LBUTTONDOWN, WM_MOUSEWHEEL};

    #[test]
    fn unprocessed_human_input_epoch_keeps_action_gate_closed() {
        assert!(super::override_gate_is_active(false, 8, 7));
        assert!(super::override_gate_is_active(true, 7, 7));
        assert!(!super::override_gate_is_active(false, 7, 7));
    }

    #[test]
    fn recognizes_pointer_activity_without_treating_keyboard_as_mouse() {
        assert!(is_mouse_activity(WM_MOUSEMOVE));
        assert!(is_mouse_activity(WM_LBUTTONDOWN));
        assert!(is_mouse_activity(WM_MOUSEWHEEL));
        assert!(!is_mouse_activity(0x0100)); // WM_KEYDOWN
    }

    #[test]
    fn ignores_injected_mouse_events_but_accepts_physical_activity() {
        assert!(is_human_mouse_activity(WM_MOUSEMOVE, 0));
        assert!(is_human_mouse_activity(WM_LBUTTONDOWN, 0));
        assert!(!is_human_mouse_activity(WM_MOUSEMOVE, LLMHF_INJECTED));
        assert!(!is_human_mouse_activity(WM_MOUSEMOVE, LLMHF_LOWER_IL_INJECTED));
        assert!(!is_human_mouse_activity(0x0100, 0));
    }

    #[test]
    fn physical_keyboard_input_also_yields_pointer_control() {
        assert!(is_keyboard_activity(WM_KEYDOWN));
        assert!(is_keyboard_activity(WM_KEYUP));
        assert!(is_keyboard_activity(WM_SYSKEYDOWN));
        assert!(is_keyboard_activity(WM_SYSKEYUP));
        assert!(is_human_keyboard_activity(WM_KEYDOWN, 0));
        assert!(is_human_keyboard_activity(WM_SYSKEYDOWN, 0));
        assert!(!is_human_keyboard_activity(WM_KEYDOWN, LLKHF_INJECTED));
        assert!(!is_human_keyboard_activity(WM_KEYDOWN, LLKHF_LOWER_IL_INJECTED));
        assert!(!is_human_keyboard_activity(WM_MOUSEMOVE, 0));
    }
}
