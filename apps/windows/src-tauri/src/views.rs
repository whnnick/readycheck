use super::*;
use tauri::{
    webview::{NewWindowResponse, PageLoadEvent, PermissionResponse},
    Url, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};
use webview2_com::{
    take_pwstr, ClearBrowsingDataCompletedHandler, Microsoft::Web::WebView2::Win32::*,
    NavigationCompletedEventHandler,
};
use windows_core::{Interface, PWSTR};
use windows_sys::Win32::{
    Foundation::HWND,
    Graphics::Gdi::*,
    UI::{
        Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass},
        WindowsAndMessaging::*,
    },
};

// The widget outlives the main window, including when all services are hidden.
thread_local! {
    static WAKE_APP: std::cell::RefCell<Option<App>> = const { std::cell::RefCell::new(None) };
}

unsafe extern "system" fn widget_proc(
    hwnd: HWND,
    msg: u32,
    wp: usize,
    lp: isize,
    id: usize,
    _: usize,
) -> isize {
    if msg == WM_POWERBROADCAST
        && matches!(
            wp as u32,
            PBT_APMRESUMEAUTOMATIC | PBT_APMRESUMESUSPEND | PBT_APMRESUMECRITICAL
        )
    {
        if let Some(app) = WAKE_APP.with(|slot| slot.borrow().clone()) {
            tauri::async_runtime::spawn_blocking(move || event(&app, "", "resume", V::Null));
        }
    } else if msg == WM_NCDESTROY {
        RemoveWindowSubclass(hwnd, Some(widget_proc), id);
        WAKE_APP.with(|slot| slot.borrow_mut().take());
    }
    DefSubclassProc(hwnd, msg, wp, lp)
}

pub fn local(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https")
        && url.host_str() == Some("tauri.localhost")
        && url.port().is_none()
}
fn allowed(label: &str, url: &Url) -> bool {
    if url.scheme() != "https" || url.port().is_some() {
        return false;
    }
    let host = url.host_str().unwrap_or("");
    match label {
        "muse" => ["muse.ai", "meta.com", "facebook.com", "instagram.com"]
            .iter()
            .any(|s| host == *s || host.ends_with(&format!(".{s}"))),
        "tripo" => host != "tauri.localhost",
        _ => false,
    }
}
fn create(app: &App, label: &str, a: &V) -> Result<V> {
    let widget = matches!(label, "widget" | "strip");
    let remote = matches!(label, "muse" | "tripo");
    let url = match label {
        "main" => WebviewUrl::App("renderer.html".into()),
        "widget" => WebviewUrl::App("widget.html".into()),
        "strip" => WebviewUrl::App("strip.html".into()),
        "muse" | "tripo" => WebviewUrl::External("about:blank".parse()?),
        _ => return Err("label".into()),
    };
    #[cfg(feature = "smoke")]
    let fixture = remote && a[4] == "profile-fixture";
    #[cfg(feature = "smoke")]
    let url = if fixture {
        WebviewUrl::App("readycheck.png".into())
    } else {
        url
    };
    let name = label.to_owned();
    let other = name.clone();
    let handle = app.clone();
    let mut builder = WebviewWindowBuilder::new(app, label, url)
        .title(match label {
            "muse" => "Muse",
            "tripo" => "Tripo Studio",
            _ => "ReadyCheck",
        })
        .inner_size(a[1].as_f64().unwrap(), a[2].as_f64().unwrap())
        .visible(false)
        .focused(false)
        .decorations(!widget)
        .transparent(widget)
        .shadow(!widget)
        .resizable(!widget)
        .skip_taskbar(widget)
        .always_on_top(a[3] == true)
        .disable_drag_drop_handler()
        .on_permission_request(|_, _| PermissionResponse::Deny)
        .on_navigation(move |url| {
            #[cfg(feature = "smoke")]
            if fixture {
                return local(url) && url.path() == "/readycheck.png";
            }
            if remote {
                url.as_str() == "about:blank" || allowed(&name, url)
            } else {
                local(url)
            }
        })
        .on_new_window(move |url, _| {
            if remote && allowed(&other, &url) {
                event(&handle, &other, "popup", json!(url.as_str()));
            }
            NewWindowResponse::Deny
        });
    if label == "main" {
        builder = builder.min_inner_size(850., 580.)
    }
    if remote {
        builder = builder
            .data_directory(
                app.path()
                    .app_local_data_dir()?
                    .join("profiles")
                    .join(label),
            )
            .on_page_load(|win, page| {
                let url = page.url();
                if page.event() == PageLoadEvent::Started && url.scheme() == "https" {
                    event(
                        win.app_handle(),
                        win.label(),
                        "start",
                        json!(url.origin().ascii_serialization() + "/"),
                    );
                }
            });
    }
    let win = builder.build()?;
    if remote {
        // Wry reports Finished even for DNS errors. Only parse a successfully loaded page.
        let host = app.clone();
        let id = label.to_owned();
        let (tx, rx) = std::sync::mpsc::channel();
        win.with_webview(move |view| unsafe {
            let listener = NavigationCompletedEventHandler::create(Box::new(move |web, args| {
                let (Some(web), Some(args)) = (web, args) else {
                    return Ok(());
                };
                let mut ok = Default::default();
                args.IsSuccess(&mut ok)?;
                if !ok.as_bool() {
                    let mut status = COREWEBVIEW2_WEB_ERROR_STATUS(0);
                    args.WebErrorStatus(&mut status)?;
                    if status != COREWEBVIEW2_WEB_ERROR_STATUS_OPERATION_CANCELED {
                        event(&host, &id, "failed", V::Null);
                    }
                    return Ok(());
                }
                let mut raw = PWSTR::null();
                web.Source(&mut raw)?;
                if let Ok(url) = Url::parse(&take_pwstr(raw)) {
                    if allowed(&id, &url) {
                        event(
                            &host,
                            &id,
                            "finish",
                            json!(url.origin().ascii_serialization() + "/"),
                        );
                    }
                }
                Ok(())
            }));
            let mut token = 0;
            let result = view
                .controller()
                .CoreWebView2()
                .and_then(|web| web.add_NavigationCompleted(&listener, &mut token));
            let _ = tx.send(result);
        })?;
        rx.recv_timeout(Duration::from_secs(5))??;
    }
    if label == "widget" {
        let hwnd = win.hwnd()?.0 as usize;
        let owner = app.clone();
        app.run_on_main_thread(move || unsafe {
            if SetWindowSubclass(hwnd as HWND, Some(widget_proc), 1, 0) != 0 {
                WAKE_APP.with(|slot| slot.replace(Some(owner)));
            }
        })?;
    }
    if label == "strip" {
        let hwnd = win.hwnd()?.0 as usize;
        app.run_on_main_thread(move || strip::install(hwnd))?;
    }
    let handle = app.clone();
    let id = label.to_string();
    win.on_window_event(move |e| match e {
        WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            event(&handle, &id, "close", V::Null);
        }
        WindowEvent::Destroyed if id == "strip" => strip::remove(),
        WindowEvent::Focused(true) => event(&handle, &id, "focus", V::Null),
        WindowEvent::ScaleFactorChanged { .. } => event(&handle, &id, "display", V::Null),
        WindowEvent::Moved(pos) if id == "widget" => {
            if let Ok(point) = super::desktop::point(&handle, pos.x as f64, pos.y as f64) {
                event(&handle, &id, "moved", point)
            }
        }
        _ => (),
    });
    Ok(json!((win.hwnd()?.0 as usize).to_string()))
}

pub fn eval(win: &View, script: String) -> Result<V> {
    let (tx, rx) = std::sync::mpsc::channel();
    win.eval_with_callback(script, move |s| {
        let _ = tx.send(s);
    })?;
    let text = rx.recv_timeout(Duration::from_secs(3))?;
    if text.len() > 65536 {
        return Err("oversized reading".into());
    }
    Ok(serde_json::from_str(&text)?)
}
pub fn read(app: &App, a: &V) -> Result<V> {
    let label = a[0].as_str().ok_or("label")?;
    let win = app.get_webview_window(label).ok_or("closed")?;
    let expected = match label {
        "muse" => "https://muse.ai",
        "tripo" => "https://studio.tripo3d.ai",
        _ => return Err("origin".into()),
    };
    if win.url()?.origin().ascii_serialization() != expected {
        return Err("origin".into());
    }
    let code = a[1].as_str().ok_or("code")?;
    if label == "tripo" {
        let (selector, reader) = code.split_once(';').ok_or("reader")?;
        return eval(&win,format!("(()=>{{if(location.origin!=='{expected}')return null;{selector};return {reader}}})()"));
    }
    let key = format!("__rc_read_{}", NEXT.fetch_add(1, Ordering::Relaxed));
    win.eval(format!("if(location.origin==='{expected}'){{({code}).then(v=>window.{key}=v,()=>window.{key}='{{}}')}}"))?;
    for _ in 0..135 {
        std::thread::sleep(Duration::from_millis(200));
        let value=eval(&win,format!("(()=>{{if(location.origin!=='{expected}')return null;const v=window.{key};delete window.{key};return v}})()"))?;
        if value.is_string() {
            return Ok(value);
        }
        if win.url()?.origin().ascii_serialization() != expected {
            break;
        }
    }
    Err("timeout".into())
}
static NEXT: AtomicU64 = AtomicU64::new(1);

// Keep the profile alive until WebView2 confirms the explicit disconnect.
fn clear_profile(win: &View) -> Result<()> {
    let (tx, rx) = std::sync::mpsc::channel();
    win.with_webview(move |view| unsafe {
        let done = tx.clone();
        let handler = ClearBrowsingDataCompletedHandler::create(Box::new(move |result| {
            let _ = done.send(result);
            Ok(())
        }));
        let result = (|| {
            view.controller()
                .CoreWebView2()?
                .cast::<ICoreWebView2_13>()?
                .Profile()?
                .cast::<ICoreWebView2Profile2>()?
                .ClearBrowsingDataAll(&handler)
        })();
        if let Err(err) = result {
            let _ = tx.send(Err(err));
        }
    })?;
    rx.recv_timeout(Duration::from_secs(20))??;
    Ok(())
}

pub fn handle(app: &App, method: &str, a: &V) -> Result<V> {
    let label = a[0].as_str().ok_or("window")?;
    if method == "create" {
        // A slow main window can finish after the backend deadline.
        if label == "main" {
            if let Some(win) = app.get_webview_window(label) {
                event(app, label, "ready", V::Null);
                return Ok(json!((win.hwnd()?.0 as usize).to_string()));
            }
        }
        return create(app, label, a);
    }
    let win = app.get_webview_window(label).ok_or("closed")?;
    let hwnd = win.hwnd()?.0;
    match method {
        "emit" if matches!(label, "main" | "widget" | "strip") => {
            win.eval(format!("window.__readyReceive?.({},{})", a[1], a[2]))?
        }
        "navigate" => {
            let url = Url::parse(a[1].as_str().ok_or("url")?)?;
            if !allowed(label, &url) {
                return Err("navigation".into());
            }
            win.navigate(url)?
        }
        "reload" => win.reload()?,
        "clear" if matches!(label, "muse" | "tripo") => clear_profile(&win)?,
        "destroy" => win.destroy()?,
        "show" => {
            win.show()?;
            win.set_focus()?
        }
        "hide" => win.hide()?,
        "top" => win.set_always_on_top(a[1] == true)?,
        "inactive" => unsafe {
            ShowWindow(hwnd, SW_SHOWNOACTIVATE);
        },
        "raise" => unsafe {
            SetWindowPos(
                hwnd,
                HWND_TOPMOST,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            );
        },
        "bounds" => {
            let (x, y, s) = desktop::physical(app, &a[1])?;
            let size = |k: &str| (a[1][k].as_f64().unwrap_or(0.) * s).round() as i32;
            unsafe {
                SetWindowPos(
                    hwnd,
                    std::ptr::null_mut(),
                    x,
                    y,
                    size("width"),
                    size("height"),
                    SWP_NOZORDER | SWP_NOACTIVATE,
                );
            }
        }
        "shape" if label == "strip" => {
            let scale = app.primary_monitor()?.ok_or("monitor")?.scale_factor();
            let parts = a[1].as_array().ok_or("shape")?;
            unsafe {
                let region = CreateRectRgn(0, 0, 0, 0);
                for part in parts {
                    let n = |k: &str| (part[k].as_f64().unwrap_or(0.) * scale).round() as i32;
                    let rect =
                        CreateRectRgn(n("x"), n("y"), n("x") + n("width"), n("y") + n("height"));
                    CombineRgn(region, region, rect, RGN_OR);
                    DeleteObject(rect);
                }
                if SetWindowRgn(hwnd, region, 1) == 0 {
                    DeleteObject(region);
                }
            }
        }
        _ => return Err("operation".into()),
    }
    Ok(V::Null)
}
