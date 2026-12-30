use std::{cell::Cell, ptr::null_mut};
use windows_sys::Win32::{
    Foundation::HWND,
    UI::{Accessibility::*, WindowsAndMessaging::*},
};

// Out-of-context events run on the installing window thread. No Explorer injection.
thread_local! {
    static STRIP: Cell<HWND> = const { Cell::new(null_mut()) };
    static HOOKS: Cell<[HWINEVENTHOOK;2]> = const { Cell::new([null_mut();2]) };
}

#[cfg(feature = "smoke")]
static TEST_BAR: std::sync::atomic::AtomicPtr<std::ffi::c_void> =
    std::sync::atomic::AtomicPtr::new(null_mut());

#[cfg(feature = "smoke")]
pub fn check(strip: HWND, stand_in: HWND) -> super::Result<()> {
    use std::{sync::atomic::Ordering, time::Duration};
    unsafe {
        let flags = SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE;
        SetWindowPos(stand_in, HWND_TOPMOST, 0, 0, 0, 0, flags);
        if !covered(strip, stand_in) {
            return Err("strip occlusion fixture".into());
        }
        TEST_BAR.store(stand_in, Ordering::Relaxed);
        NotifyWinEvent(EVENT_OBJECT_REORDER, stand_in, 0, 0);
        for _ in 0..50 {
            if !covered(strip, stand_in) {
                break;
            }
            std::thread::sleep(Duration::from_millis(10));
        }
        TEST_BAR.store(null_mut(), Ordering::Relaxed);
        let restored = !covered(strip, stand_in);
        SetWindowPos(stand_in, HWND_NOTOPMOST, 0, 0, 0, 0, flags);
        if !restored {
            return Err("strip did not recover before polling".into());
        }
    }
    Ok(())
}

unsafe fn covered(mut strip: HWND, bar: HWND) -> bool {
    for _ in 0..128 {
        strip = GetWindow(strip, GW_HWNDPREV);
        if strip.is_null() {
            break;
        }
        if strip == bar {
            return true;
        }
    }
    false
}

unsafe extern "system" fn changed(
    _: HWINEVENTHOOK,
    event: u32,
    source: HWND,
    _: i32,
    _: i32,
    _: u32,
    _: u32,
) {
    let strip = STRIP.get();
    if strip.is_null() || IsWindowVisible(strip) == 0 {
        return;
    }
    let bar = FindWindowW(windows_sys::core::w!("Shell_TrayWnd"), std::ptr::null());
    #[cfg(feature = "smoke")]
    let bar = match TEST_BAR.load(std::sync::atomic::Ordering::Relaxed) {
        p if !p.is_null() => p,
        _ => bar,
    };
    if bar.is_null() || IsWindowVisible(bar) == 0 {
        return;
    }
    if event == EVENT_SYSTEM_FOREGROUND && source != bar {
        return;
    }
    if event == EVENT_OBJECT_REORDER
        && !source.is_null()
        && source != GetDesktopWindow()
        && source != bar
    {
        return;
    }
    if covered(strip, bar) {
        SetWindowPos(
            strip,
            HWND_TOPMOST,
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
        );
    }
}

pub fn install(hwnd: usize) {
    STRIP.set(hwnd as HWND);
    HOOKS.set(
        [EVENT_SYSTEM_FOREGROUND, EVENT_OBJECT_REORDER].map(|event| unsafe {
            SetWinEventHook(
                event,
                event,
                null_mut(),
                Some(changed),
                0,
                0,
                WINEVENT_OUTOFCONTEXT,
            )
        }),
    );
}

pub fn remove() {
    STRIP.set(null_mut());
    for hook in HOOKS.replace([null_mut(); 2]) {
        if !hook.is_null() {
            unsafe {
                UnhookWinEvent(hook);
            }
        }
    }
}
