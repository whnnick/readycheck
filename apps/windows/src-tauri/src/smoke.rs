// Compiled only in the disposable Windows runner, never in the distributed binary.
use super::*;
// Same local origin in both WebView2 profiles. Only synthetic markers in hosted CI.
fn profiles(app: &App, phase: &str) -> Result<()> {
    for label in ["muse", "tripo"] {
        views::handle(
            app,
            "create",
            &json!([label, 400, 300, false, "profile-fixture"]),
        )?;
        let w = app.get_webview_window(label).ok_or("profile missing")?;
        let mut ready = false;
        for _ in 0..100 {
            if views::eval(
                &w,
                "location.pathname==='/readycheck.png' && document.readyState==='complete'".into(),
            )
            .ok()
                == Some(json!(true))
            {
                ready = true;
                break;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        if !ready {
            return Err(format!("{label} profile load").into());
        }
        let read = || {
            views::eval(&w,"[localStorage.getItem('rc_test'),document.cookie.split('; ').find(s=>s.startsWith('rc_test='))||null]".into())
        };
        let marker = json!([label, format!("rc_test={label}")]);
        let expected = if phase == "move" || (phase == "login" && label == "tripo") {
            marker.clone()
        } else {
            json!([null, null])
        };
        if read()? != expected {
            return Err(format!("{label} profile isolation or persistence in {phase}").into());
        }
        if phase == "seed" {
            views::eval(&w,format!("localStorage.setItem('rc_test','{label}');document.cookie='rc_test={label}; Max-Age=3600; Path=/';true"))?;
            if read()? != marker {
                return Err(format!("{label} marker write").into());
            }
        } else if (phase == "move" && label == "muse") || (phase == "login" && label == "tripo") {
            views::handle(app, "clear", &json!([label]))?;
        }
        views::handle(app, "destroy", &json!([label]))?;
    }
    Ok(())
}

pub fn simulate_startup(label: &str) -> Result<()> {
    static REJECT: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(true);
    let long = std::env::args().any(|a| a == "--readycheck-timeout");
    if long || std::env::args().any(|a| a == "--readycheck-slow") {
        if label == "widget" {
            std::thread::sleep(Duration::from_secs(if long { 32 } else { 16 }));
        } else if REJECT.swap(false, Ordering::Relaxed) {
            return Err("simulated strip failure".into());
        }
    }
    Ok(())
}

fn check(app: &App) -> Result<()> {
    let find = |id: &str| {
        for _ in 0..150 {
            if let Some(w) = app.get_webview_window(id) {
                if views::eval(&w,"typeof window.readyCheck==='object' && typeof currentState!=='undefined' && !!currentState".into()).ok()==Some(V::Bool(true)){return Ok(w)}
            }
            std::thread::sleep(Duration::from_millis(200));
        }
        Err::<View, Box<dyn std::error::Error + Send + Sync>>(
            format!("missing rendered {id}").into(),
        )
    };
    let sample = std::env::current_exe()?.with_extension("fixture");
    if std::env::args().any(|a| a == "--readycheck-login") {
        let widget = find("widget")?;
        if app.get_webview_window("main").is_some() {
            return Err("login opened main".into());
        }
        if views::eval(&widget, "currentState.prefs.widgetDisplayMode".into())? != "compact" {
            return Err("restart preferences".into());
        }
        let bytes = std::fs::read(&sample)?;
        if desktop::handle(app, "unprotect", &json!([bytes]))? != "synthetic-only" {
            return Err("restart DPAPI".into());
        }
        profiles(app, "login")?;
        std::fs::remove_file(sample)?;
        use windows_sys::Win32::UI::WindowsAndMessaging::{
            PostMessageW, PBT_APMRESUMEAUTOMATIC, PBT_APMRESUMESUSPEND, WM_POWERBROADCAST,
        };
        views::eval(
            &widget,
            r#"(()=>{
        let last=currentState.lastAttemptAt;
        window.__wakeCount=0;
        window.readyCheck.onState(s=>{
            if(s.lastAttemptAt && s.lastAttemptAt!==last){
                last=s.lastAttemptAt;
                window.__wakeCount++;
            }
        });
        return true;
    })()"#
                .into(),
        )?;
        for reason in [PBT_APMRESUMEAUTOMATIC, PBT_APMRESUMESUSPEND] {
            if unsafe { PostMessageW(widget.hwnd()?.0, WM_POWERBROADCAST, reason as usize, 0) } == 0
            {
                return Err("post wake".into());
            }
        }
        std::thread::sleep(Duration::from_millis(2600));
        if views::eval(&widget, "window.__wakeCount".into())? != json!(1)
            || app.get_webview_window("main").is_some()
        {
            return Err("background wake refresh".into());
        }
        event(app, "", "trayClick", V::Null);
        find("main")?;
        return Ok(());
    }
    let main = find("main")?;
    if std::env::args().any(|a| a == "--readycheck-slow" || a == "--readycheck-timeout") {
        let long = std::env::args().any(|a| a == "--readycheck-timeout");
        let log = directory(app)?.join("startup.log");
        let latest = || -> Result<String> {
            Ok(std::fs::read_to_string(&log)?
                .rsplit("backend start")
                .next()
                .unwrap_or_default()
                .to_string())
        };
        find("strip")?;
        if app.tray_by_id("readycheck").is_none() || app.get_webview_window("widget").is_some() {
            return Err("expected tray and strip during widget delay".into());
        }
        event(app, "", "trayClick", V::Null);
        main.eval("window.readyCheck.getState().then(s=>window.__alive=!!s.prefs)")?;
        for _ in 0..30 {
            if views::eval(&main, "window.__alive===true".into())? == json!(true) {
                break;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        if !main.is_visible()? || views::eval(&main, "window.__alive===true".into())? != json!(true)
        {
            return Err("unresponsive during recovery".into());
        }
        for _ in 0..230 {
            if latest()?.contains("widget ready") {
                break;
            }
            std::thread::sleep(Duration::from_millis(200));
        }
        let trace = latest()?;
        if !trace.contains("strip failure")
            || !trace.contains("strip ready")
            || trace.matches("widget ready").count() != 1
            || trace.contains("widget timeout") != long
        {
            return Err("component trace mismatch".into());
        }
        find("widget")?;
        return Ok(());
    }
    if std::env::args().any(|a| a == "--readycheck-upgrade") {
        profiles(app, "move")?;
        return Ok(());
    }
    if std::env::args().any(|a| a == "--readycheck-cleared") {
        return profiles(app, "cleared");
    }
    profiles(app, "seed")?;
    for id in ["widget", "strip"] {
        let w = find(id)?;
        if views::eval(
            &w,
            "document.body.classList.contains('bottom-strip')".into(),
        )? != json!(id == "strip")
        {
            return Err("placement".into());
        }
        let result=views::eval(&w,r#"(()=>{const s={...currentState,connected:true,status:'available',quota:{windows:[{id:'h5',labelKey:'quota.window.codex.5h',remainingRatio:0.38,unit:'percent'}]},services:{},prefs:{...currentState.prefs,widgetDisplayMode:'capsule',taskbarVisible:true,hiddenServices:[]}};window.__readyReceive('readycheck:state',s);return document.querySelector('.meter strong')?.textContent})()"#.into())?;
        if result != "38%" {
            return Err(format!("meter on {id}").into());
        }
    }
    if views::eval(
        &main,
        "document.querySelectorAll('.connection').length".into(),
    )? != 5
    {
        return Err("connection rows".into());
    }
    let enc = desktop::handle(app, "protect", &json!(["synthetic-only"]))?;
    std::fs::write(sample, serde_json::from_value::<Vec<u8>>(enc.clone())?)?;
    if desktop::handle(app, "unprotect", &json!([enc]))? != "synthetic-only" {
        return Err("DPAPI".into());
    }
    main.eval("window.readyCheck.updatePrefs({language:'en',widgetDisplayMode:'compact',widgetVisible:true})")?;
    std::thread::sleep(Duration::from_secs(2));
    if views::eval(&main, "currentState.prefs.language".into())? != "en" {
        return Err("preferences".into());
    }
    let widget = find("widget")?;
    for mode in ["detailed", "compact"] {
        widget.eval(format!(
            "document.querySelector('[data-widget-mode-option={mode}]').click()"
        ))?;
        for _ in 0..50 {
            if views::eval(&main, "currentState.prefs.widgetDisplayMode".into())? == mode {
                break;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        if views::eval(&main, "currentState.prefs.widgetDisplayMode".into())? != mode {
            return Err(format!("widget switch to {mode}").into());
        }
    }
    let strip = find("strip")?;
    views::handle(
        app,
        "bounds",
        &json!(["strip",{"x":45,"y":45,"width":76,"height":48}]),
    )?;
    views::handle(
        app,
        "shape",
        &json!(["strip",[{"x":0,"y":0,"width":76,"height":48}]]),
    )?;
    views::handle(app, "inactive", &json!(["strip"]))?;
    views::handle(app, "raise", &json!(["strip"]))?;
    if !strip.is_visible()? || !widget.is_visible()? {
        return Err("inactive windows".into());
    }
    strip::check(strip.hwnd()?.0, main.hwnd()?.0)?;
    main.close()?;
    std::thread::sleep(Duration::from_secs(2));
    if app.get_webview_window("main").is_some() || app.tray_by_id("readycheck").is_none() {
        return Err("close".into());
    }
    if !widget.is_visible()? || !strip.is_visible()? {
        return Err("lost widget after close".into());
    }
    event(app, "", "trayClick", V::Null);
    let reopened = find("main")?;
    if views::eval(&reopened, "currentState.prefs.widgetDisplayMode".into())? != "compact" {
        return Err("tray restore".into());
    }
    Ok(())
}
pub fn start(app: App) {
    std::thread::spawn(move || {
        let result = check(&app);
        let log = std::env::current_exe().unwrap().with_extension("smoke.txt");
        let _ = std::fs::write(
            log,
            match &result {
                Ok(()) => "WebView2 smoke phase passed".into(),
                Err(e) => e.to_string(),
            },
        );
        app.exit(if result.is_ok() { 0 } else { 2 });
    });
}
