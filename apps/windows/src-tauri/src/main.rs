#![windows_subsystem = "windows"]
mod desktop;
#[cfg(feature = "smoke")]
mod smoke;
mod strip;
mod views;
use serde_json::{json, Value as V};
use std::{
    collections::HashMap,
    io::{BufRead, BufReader, Write},
    os::windows::process::CommandExt,
    process::{ChildStdin, Command, Stdio},
    sync::{
        atomic::{AtomicU64, Ordering},
        Mutex,
    },
    time::Duration,
};
use tauri::{AppHandle as App, Manager, WebviewWindow as View};
use tokio::sync::oneshot;

type Result<T> = std::result::Result<T, Box<dyn std::error::Error + Send + Sync>>;
#[derive(Default)]
struct Backend {
    input: Mutex<Option<ChildStdin>>,
    waits: Mutex<HashMap<u64, oneshot::Sender<std::result::Result<V, ()>>>>,
    next: AtomicU64,
    components: [Mutex<()>; 2],
}
fn send(app: &App, msg: V) {
    if let Some(stdin) = app.state::<Backend>().input.lock().unwrap().as_mut() {
        let _ = writeln!(stdin, "{msg}");
    }
}
fn event(app: &App, label: &str, name: &str, value: V) {
    send(app, json!({"event":name,"label":label,"value":value}));
}

#[tauri::command]
async fn bridge(window: View, channel: String, args: Vec<V>) -> std::result::Result<V, ()> {
    let app = window.app_handle();
    let label = window.label();
    if !matches!(label, "main" | "widget" | "strip")
        || !views::local(&window.url().map_err(|_| ())?)
    {
        return Err(());
    }
    match channel.as_str() {
        "ready" => {
            event(app, label, "ready", V::Null);
            return Ok(V::Null);
        }
        "drag" if label == "widget" => {
            window.start_dragging().map_err(|_| ())?;
            return Ok(V::Null);
        }
        "readycheck:update-prefs"
            if label == "widget"
                && args.len() == 1
                && args[0].as_object().is_some_and(|prefs| prefs.len() == 1)
                && matches!(
                    args[0]["widgetDisplayMode"].as_str(),
                    Some("capsule" | "compact" | "detailed")
                ) => {}
        "readycheck:capsule"
        | "readycheck:get-state"
        | "readycheck:refresh"
        | "readycheck:show-main-window"
        | "readycheck:service" => {}
        other if label == "main" && other.starts_with("readycheck:") => {}
        _ => return Err(()),
    }
    let backend = app.state::<Backend>();
    let id = backend.next.fetch_add(1, Ordering::Relaxed) + 1;
    let (tx, rx) = oneshot::channel();
    backend.waits.lock().unwrap().insert(id, tx);
    send(
        app,
        json!({"event":"invoke","label":label,"channel":channel,"args":args,"id":id}),
    );
    let result = tokio::time::timeout(Duration::from_secs(310), rx).await;
    backend.waits.lock().unwrap().remove(&id);
    result.map_err(|_| ())?.map_err(|_| ())?
}

fn handle(app: &App, method: &str, a: &V) -> Result<V> {
    match method {
        "result" => {
            if let Some(tx) = app
                .state::<Backend>()
                .waits
                .lock()
                .unwrap()
                .remove(&a[0].as_u64().ok_or("request")?)
            {
                let _ = tx.send(if a[2] == true {
                    Err(())
                } else {
                    Ok(a[1].clone())
                });
            }
        }
        "paths" => return Ok(json!({"directory":directory(app)?,"base":app.path().data_dir()?})),
        "quit" => app.exit(0),
        "create" | "navigate" | "reload" | "destroy" | "show" | "hide" | "inactive" | "emit"
        | "bounds" | "top" | "shape" | "raise" => return views::handle(app, method, a),
        _ => return desktop::handle(app, method, a),
    }
    Ok(V::Null)
}

fn directory(app: &App) -> Result<std::path::PathBuf> {
    Ok(app.path().app_data_dir()?.join("state-v2"))
}

// A late native creation can finish after its JS deadline. Reattach to it
// instead of building another WebView or blocking unrelated host requests.
fn component(app: &App, args: &V, index: usize) -> Result<V> {
    let state = app.state::<Backend>();
    let _guard = state.components[index]
        .try_lock()
        .map_err(|_| "component busy")?;
    let label = args[0].as_str().ok_or("component")?;
    if let Some(win) = app.get_webview_window(label) {
        return Ok(json!((win.hwnd()?.0 as usize).to_string()));
    }
    #[cfg(feature = "smoke")]
    smoke::simulate_startup(label)?;
    views::handle(app, "create", args)
}

fn launch(app: App) -> Result<()> {
    let root = std::env::current_exe()?
        .parent()
        .ok_or("install directory")?
        .join("service");
    let mut cmd = Command::new(root.join("node.exe"));
    cmd.current_dir(&root)
        .args(["--use-system-ca", "--use-env-proxy", "host/transport.cjs"])
        .env_remove("NODE_OPTIONS")
        .env_remove("NODE_PATH")
        .env_remove("NODE_EXTRA_CA_CERTS")
        .creation_flags(0x08000000)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    if std::env::args().any(|a| a == "--readycheck-login") {
        cmd.arg("--readycheck-login");
    }
    let mut child = cmd.spawn()?;
    *app.state::<Backend>().input.lock().unwrap() = child.stdin.take();
    let reader = BufReader::new(child.stdout.take().unwrap());
    std::thread::spawn(move || {
        for line in reader.lines().map_while(std::result::Result::ok) {
            let Ok(msg) = serde_json::from_str::<V>(&line) else {
                continue;
            };
            let Some(method) = msg["method"].as_str() else {
                continue;
            };
            if method == "create" && matches!(msg["args"][0].as_str(), Some("widget" | "strip")) {
                let host = app.clone();
                std::thread::spawn(move || {
                    let index = usize::from(msg["args"][0] == "strip");
                    let result = component(&host, &msg["args"], index);
                    send(
                        &host,
                        json!({"reply":msg["id"],"error":result.is_err(),"value":result.unwrap_or(V::Null)}),
                    );
                });
                continue;
            }
            if matches!(method, "read" | "dialog" | "clear") {
                let host = app.clone();
                std::thread::spawn(move || {
                    let result = if msg["method"] == "clear" {
                        views::handle(&host, "clear", &msg["args"])
                    } else if msg["method"] == "read" {
                        views::read(&host, &msg["args"])
                    } else {
                        desktop::handle(&host, "dialog", &msg["args"])
                    };
                    send(
                        &host,
                        json!({"reply":msg["id"],"error":result.is_err(),"value":result.unwrap_or(V::Null)}),
                    );
                });
                continue;
            }
            let result = handle(&app, method, &msg["args"]);
            if !msg["id"].is_null() {
                send(
                    &app,
                    json!({"reply":msg["id"],"sync":msg["sync"],"error":result.is_err(),"value":result.unwrap_or(V::Null)}),
                );
            }
        }
        let _ = child.wait();
        app.exit(1);
    });
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .manage(Backend::default())
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            event(app, "", "second", V::Null)
        }))
        .invoke_handler(tauri::generate_handler![bridge])
        .on_menu_event(|app, e| event(app, "", "menu", json!(e.id().as_ref())))
        .setup(|app| {
            let handle = app.handle().clone();
            desktop::init(&handle).map_err(|e| e.to_string())?;
            #[cfg(feature = "smoke")]
            smoke::start(handle.clone());
            launch(handle).map_err(|e| e.to_string())?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("ReadyCheck startup")
        .run(|app, run| match run {
            tauri::RunEvent::ExitRequested {
                api, code: None, ..
            } => api.prevent_exit(),
            tauri::RunEvent::Resumed => event(app, "", "resume", V::Null),
            tauri::RunEvent::Exit => {
                app.state::<Backend>().input.lock().unwrap().take();
            }
            _ => (),
        });
}
