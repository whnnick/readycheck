use super::*;
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    window::Monitor,
};
use windows::{
    core::HSTRING,
    Data::Xml::Dom::XmlDocument,
    Foundation::TypedEventHandler,
    UI::Notifications::{ToastNotification, ToastNotificationManager as Toasts},
};
use windows_sys::Win32::{Foundation::LocalFree, Security::Cryptography::*};
use winreg::{enums::HKEY_CURRENT_USER, RegKey};
const APP_ID: &str = "com.readycheck.app";

fn menu(app: &App, items: &V) -> Result<Menu<tauri::Wry>> {
    let m = Menu::new(app)?;
    for item in items.as_array().ok_or("menu")? {
        let title = item["label"].as_str().unwrap_or("").replace('&', "&&");
        let id = item["id"].as_str().ok_or("menu id")?;
        let enabled = item["enabled"] != false;
        if item["submenu"].is_array() {
            let group = Submenu::new(app, title, enabled)?;
            for child in menu(app, &item["submenu"])?.items()? {
                group.append(&child)?;
            }
            m.append(&group)?;
        } else if item["type"] == "separator" {
            m.append(&PredefinedMenuItem::separator(app)?)?;
        } else if item["checked"].is_boolean() {
            m.append(&CheckMenuItem::with_id(
                app,
                id,
                title,
                enabled,
                item["checked"] == true,
                None::<&str>,
            )?)?;
        } else {
            m.append(&MenuItem::with_id(app, id, title, enabled, None::<&str>)?)?;
        }
    }
    Ok(m)
}
pub fn init(app: &App) -> Result<()> {
    TrayIconBuilder::with_id("readycheck")
        .icon(app.default_window_icon().ok_or("icon")?.clone())
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, e| {
            if matches!(
                e,
                TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                }
            ) {
                event(tray.app_handle(), "", "trayClick", V::Null);
            }
        })
        .build(app)?;
    Ok(())
}

fn protect(data: &mut [u8], encrypt: bool) -> Result<Vec<u8>> {
    let input = CRYPT_INTEGER_BLOB {
        cbData: data.len().try_into()?,
        pbData: data.as_mut_ptr(),
    };
    let mut output = CRYPT_INTEGER_BLOB::default();
    unsafe {
        let ok = if encrypt {
            CryptProtectData(
                &input,
                std::ptr::null(),
                std::ptr::null(),
                std::ptr::null(),
                std::ptr::null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )
        } else {
            CryptUnprotectData(
                &input,
                std::ptr::null_mut(),
                std::ptr::null(),
                std::ptr::null(),
                std::ptr::null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )
        };
        if ok == 0 {
            return Err(std::io::Error::last_os_error().into());
        }
        let result = std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec();
        LocalFree(output.pbData.cast());
        Ok(result)
    }
}

#[cfg(not(feature = "smoke"))]
const LOGIN_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
#[cfg(feature = "smoke")]
const LOGIN_KEY: &str = r"Software\ReadyCheckSmoke\Run";

fn owned_command(raw: &str) -> bool {
    let Some(path) = raw
        .strip_prefix('"')
        .and_then(|s| s.strip_suffix(r#"" --readycheck-login"#))
    else {
        return false;
    };
    let exe = std::path::Path::new(path);
    !path.contains('"')
        && exe.is_absolute()
        && exe
            .file_name()
            .is_some_and(|name| name.eq_ignore_ascii_case("ReadyCheck.exe"))
}

fn login(value: Option<bool>) -> Result<bool> {
    let (key, _) = RegKey::predef(HKEY_CURRENT_USER).create_subkey(LOGIN_KEY)?;
    let exe = std::env::current_exe()?;
    let command = format!("\"{}\" --readycheck-login", exe.display());
    let previous = match key.get_value::<String, _>("ReadyCheck") {
        Ok(v) => Some(v),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => None,
        Err(e) => return Err(e.into()),
    };
    // Never replace an unrelated command or recreate a removed startup entry.
    if let Some(old) = previous.as_deref() {
        if !owned_command(old) && old != command {
            return Ok(false);
        }
    }
    match value {
        Some(true) => key.set_value("ReadyCheck", &command)?,
        Some(false) if previous.is_some() => key.delete_value("ReadyCheck")?,
        None if previous.is_some()
            && previous.as_ref() != Some(&command)
            && owned_command(&command)
            && !std::env::args().any(|a| a == "--readycheck-login") =>
        {
            key.set_value("ReadyCheck", &command)?;
        }
        _ => {}
    }
    Ok(key.get_value::<String, _>("ReadyCheck").ok().as_ref() == Some(&command))
}
fn notify(app: &App, a: &V) -> Result<()> {
    let (key, _) = RegKey::predef(HKEY_CURRENT_USER)
        .create_subkey(format!("Software\\Classes\\AppUserModelId\\{APP_ID}"))?;
    key.set_value("DisplayName", &"ReadyCheck")?;
    let xml = XmlDocument::new()?;
    let text = |k: &str| {
        a[1][k]
            .as_str()
            .unwrap_or("")
            .replace('&', "&amp;")
            .replace('<', "&lt;")
            .replace('>', "&gt;")
    };
    xml.LoadXml(&format!(r#"<toast><visual><binding template="ToastGeneric"><text>{}</text><text>{}</text></binding></visual></toast>"#,text("title"),text("body")).into())?;
    let toast = ToastNotification::CreateToastNotification(&xml)?;
    let id = a[0].as_str().ok_or("id")?.to_owned();
    toast.SetTag(&HSTRING::from(&id))?;
    toast.SetGroup(&"ReadyCheck".into())?;
    let handle = app.clone();
    toast.Activated(&TypedEventHandler::new(move |_, _| {
        event(&handle, "", "notification", json!(id));
        Ok(())
    }))?;
    Toasts::CreateToastNotifierWithId(&APP_ID.into())?.Show(&toast)?;
    Ok(())
}
fn dialog(a: &V) -> V {
    let file = match a[0].as_str() {
        Some("openFile") => rfd::FileDialog::new()
            .add_filter("Claude Code", &["exe"])
            .pick_file(),
        Some("openDirectory") => rfd::FileDialog::new().pick_folder(),
        Some("confirm") => {
            let b = &a[1]["buttons"];
            let button = |i: usize| b[i].as_str().unwrap_or("").to_owned();
            let answer = rfd::MessageDialog::new()
                .set_title(a[1]["message"].as_str().unwrap_or(""))
                .set_description(a[1]["detail"].as_str().unwrap_or(""))
                .set_level(rfd::MessageLevel::Warning)
                .set_buttons(rfd::MessageButtons::YesNoCancelCustom(
                    button(0),
                    button(1),
                    button(2),
                ))
                .show();
            let response = match answer {
                rfd::MessageDialogResult::Custom(text) if text == button(1) => 1,
                rfd::MessageDialogResult::Custom(text) if text == button(2) => 2,
                _ => 0,
            };
            return json!({"response":response});
        }
        _ => None,
    };
    json!({"canceled":file.is_none(),"filePaths":file.into_iter().collect::<Vec<_>>()})
}

fn monitor(app: &App, p: &V) -> Result<Monitor> {
    if let (Some(x), Some(y)) = (p["x"].as_f64(), p["y"].as_f64()) {
        for m in app.available_monitors()? {
            let (dx, dy) = (x - m.position().x as f64, y - m.position().y as f64);
            if dx >= 0.
                && dy >= 0.
                && dx * m.scale_factor() < (m.size().width as f64)
                && dy * m.scale_factor() < (m.size().height as f64)
            {
                return Ok(m);
            }
        }
    }
    app.primary_monitor()?.ok_or("monitor".into())
}
pub fn point(app: &App, x: f64, y: f64) -> Result<V> {
    let m = app
        .monitor_from_point(x, y)?
        .unwrap_or(monitor(app, &V::Null)?);
    let p = m.position();
    let dip = |v: f64, o: i32| o + ((v - o as f64) / m.scale_factor()).round() as i32;
    Ok(json!({"x":dip(x,p.x),"y":dip(y,p.y)}))
}
pub fn physical(app: &App, p: &V) -> Result<(i32, i32, f64)> {
    let m = monitor(app, p)?;
    let s = m.scale_factor();
    let px = |k: &str, o: i32| o + ((p[k].as_f64().unwrap_or(0.) - o as f64) * s).round() as i32;
    Ok((px("x", m.position().x), px("y", m.position().y), s))
}
pub fn handle(app: &App, method: &str, a: &V) -> Result<V> {
    match method {
        "tray" => app
            .tray_by_id("readycheck")
            .ok_or("tray")?
            .set_menu(Some(menu(app, &a[0])?))?,
        "popup" => app
            .get_webview_window("widget")
            .ok_or("widget")?
            .popup_menu(&menu(app, &a[0])?)?,
        "tooltip" => app
            .tray_by_id("readycheck")
            .ok_or("tray")?
            .set_tooltip(a[0].as_str())?,
        "protect" => {
            return Ok(json!(protect(
                &mut a[0].as_str().ok_or("data")?.as_bytes().to_vec(),
                true
            )?))
        }
        "unprotect" => {
            return Ok(json!(String::from_utf8(protect(
                &mut serde_json::from_value::<Vec<u8>>(a[0].clone())?,
                false
            )?)?))
        }
        "login" => return Ok(json!(login(a[0].as_bool())?)),
        "notify" => notify(app, a)?,
        "withdraw" => Toasts::History()?.RemoveGroupedTagWithId(
            &a[0].as_str().ok_or("tag")?.into(),
            &"ReadyCheck".into(),
            &APP_ID.into(),
        )?,
        "dialog" => return Ok(dialog(a)),
        "open" => {
            let url = a[0].as_str().ok_or("url")?;
            if ![
                "https://auth.openai.com/",
                "https://help.openai.com/",
                "https://github.com/whnnick/readycheck/",
            ]
            .iter()
            .any(|s| url.starts_with(s))
                && url != "ms-settings:notifications"
            {
                return Err("destination".into());
            }
            open::that(url)?;
        }
        "cursor" => {
            let p = app.cursor_position()?;
            return point(app, p.x, p.y);
        }
        "display" => {
            let m = monitor(app, &a[0])?;
            let (p, s, w) = (m.position(), m.scale_factor(), m.work_area());
            let dip = |v: i32| (v as f64 / s).round() as i32;
            return Ok(
                json!({"scaleFactor":s,"bounds":{"x":p.x,"y":p.y,"width":dip(m.size().width as i32),"height":dip(m.size().height as i32)},
   "workArea":{"x":p.x+dip(w.position.x-p.x),"y":p.y+dip(w.position.y-p.y),"width":dip(w.size.width as i32),"height":dip(w.size.height as i32)}}),
            );
        }
        _ => return Err("operation".into()),
    }
    Ok(V::Null)
}
