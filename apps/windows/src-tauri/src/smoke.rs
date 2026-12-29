// Compiled only in the disposable Windows runner, never in the distributed binary.
use super::*;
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
    let main = find("main")?;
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
    if desktop::handle(app, "unprotect", &json!([enc]))? != "synthetic-only" {
        return Err("DPAPI".into());
    }
    main.eval("window.readyCheck.updatePrefs({language:'en',widgetDisplayMode:'compact',widgetVisible:true})")?;
    std::thread::sleep(Duration::from_secs(2));
    if views::eval(&main, "currentState.prefs.language".into())? != "en" {
        return Err("preferences".into());
    }
    main.close()?;
    std::thread::sleep(Duration::from_secs(2));
    if app.get_webview_window("main").is_some() || app.tray_by_id("readycheck").is_none() {
        return Err("close".into());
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
        let _=std::fs::write(log,match &result{Ok(())=>"WebView2 main, five services, widget, strip, DPAPI, preferences and tray restore passed".into(),Err(e)=>e.to_string()});
        app.exit(if result.is_ok() { 0 } else { 2 });
    });
}
