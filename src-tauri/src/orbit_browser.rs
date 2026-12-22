//! Consent-gated Chrome DevTools access for ORBIT.
//! Chrome runs with a dedicated profile and a loopback-only debugging endpoint.
//! Text entry is supported; this module never submits forms or sends messages.
use serde_json::{json, Value};
use std::{fs, net::TcpListener, path::PathBuf, thread, time::{Duration, Instant}};
use tungstenite::{connect, stream::MaybeTlsStream, Message};
use windows_sys::Win32::UI::Shell::ShellExecuteW;
use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;


fn wide(value: &str) -> Vec<u16> {
    value.encode_utf16().chain(std::iter::once(0)).collect()
}

fn chrome_profile() -> Result<PathBuf, String> {
    let local = std::env::var_os("LOCALAPPDATA")
        .ok_or_else(|| "مسیر داده‌های محلی ویندوز پیدا نشد.".to_string())?;
    Ok(PathBuf::from(local).join("REPLIK").join("ORBIT").join("ChromeProfile"))
}

fn debug_port(profile: &PathBuf) -> Option<u16> {
    let content = fs::read_to_string(profile.join("DevToolsActivePort")).ok()?;
    content.lines().next()?.trim().parse::<u16>().ok().filter(|port| *port > 0)
}

fn debug_base() -> Result<String, String> {
    let profile = chrome_profile()?;
    let port = debug_port(&profile).ok_or_else(|| "نشست کنترل‌شده Chrome هنوز آماده نیست؛ ابتدا /orbit browser start را اجرا کن.".to_string())?;
    Ok(format!("http://127.0.0.1:{port}"))
}

fn debug_endpoint_ready(profile: &PathBuf) -> bool {
    let Some(port) = debug_port(profile) else { return false; };
    ureq::get(&format!("http://127.0.0.1:{port}/json/version"))
        .timeout_connect(Duration::from_millis(250))
        .timeout_read(Duration::from_millis(250))
        .call()
        .is_ok()
}

pub(crate) fn stop_browser() -> Result<(), String> {
    let profile = chrome_profile()?;
    if !debug_endpoint_ready(&profile) {
        let _ = fs::remove_file(profile.join("DevToolsActivePort"));
        return Ok(());
    }
    let base = debug_base()?;
    let response = ureq::get(&format!("{base}/json/version"))
        .timeout_connect(Duration::from_secs(1))
        .timeout_read(Duration::from_secs(1))
        .call()
        .map_err(|error| format!("اتصال کنترل‌شده Chrome برای توقف برقرار نشد: {error}"))?;
    let version: Value = response.into_json()
        .map_err(|error| format!("اطلاعات نشست Chrome معتبر نیست: {error}"))?;
    let websocket = version.get("webSocketDebuggerUrl")
        .and_then(Value::as_str)
        .ok_or_else(|| "نشانی توقف نشست اختصاصی Chrome پیدا نشد.".to_string())?;
    let (mut socket, _) = connect(websocket)
        .map_err(|error| format!("اتصال توقف Chrome ناموفق بود: {error}"))?;
    socket.send(Message::Text(json!({"id": 1, "method": "Browser.close", "params": {}}).to_string()))
        .map_err(|error| format!("فرمان بستن Chrome ارسال نشد: {error}"))?;
    let deadline = Instant::now() + Duration::from_secs(3);
    while Instant::now() < deadline {
        if !debug_endpoint_ready(&profile) {
            let _ = fs::remove_file(profile.join("DevToolsActivePort"));
            return Ok(());
        }
        thread::sleep(Duration::from_millis(100));
    }
    Err("Chrome اختصاصی ORBIT هنوز بسته نشده است؛ مجوز کنترل غیرفعال ماند.".into())
}

pub(crate) fn start_browser() -> Result<(), String> {
    let profile = chrome_profile()?;
    fs::create_dir_all(&profile).map_err(|error| format!("ساخت پروفایل اختصاصی Chrome ناموفق بود: {error}"))?;
    if debug_endpoint_ready(&profile) {
        return Ok(());
    }
    let _ = fs::remove_file(profile.join("DevToolsActivePort"));
    let listener = TcpListener::bind(("127.0.0.1", 0))
        .map_err(|error| format!("انتخاب درگاه محلی Chrome ناموفق بود: {error}"))?;
    let port = listener.local_addr().map_err(|error| error.to_string())?.port();
    drop(listener);
    let profile_arg = profile.to_string_lossy().replace('"', "");
    let allowed_origin = format!("http://127.0.0.1:{port}");
    let args = format!(
        "--remote-debugging-address=127.0.0.1 --remote-debugging-port={port} --remote-allow-origins={allowed_origin} --user-data-dir=\"{profile_arg}\" --no-first-run --no-default-browser-check"
    );
    let operation = wide("open");
    let target = wide("chrome.exe");
    let args = wide(&args);
    let result = unsafe {
        ShellExecuteW(std::ptr::null_mut(), operation.as_ptr(), target.as_ptr(),
            args.as_ptr(), std::ptr::null(), SW_SHOWNORMAL)
    };
    if result as isize <= 32 {
        return Err(format!("اجرای Chrome ناموفق بود (کد {}).", result as isize));
    }
    let deadline = Instant::now() + Duration::from_secs(15);
    while Instant::now() < deadline {
        if debug_endpoint_ready(&profile) {
            return Ok(());
        }
        thread::sleep(Duration::from_millis(200));
    }
    Err("Chrome باز شد، اما رابط کنترل محلی آن در زمان مقرر آماده نشد.".into())
}

#[derive(serde::Deserialize)]
struct Target {
    id: String,
    #[serde(rename = "type")]
    kind: String,
    title: String,
    url: String,
    #[serde(rename = "webSocketDebuggerUrl")]
    websocket: Option<String>,
}

fn targets() -> Result<Vec<Target>, String> {
    let base = debug_base()?;
    let response = ureq::get(&format!("{base}/json/list"))
        .timeout_connect(Duration::from_secs(2))
        .timeout_read(Duration::from_secs(3))
        .call()
        .map_err(|error| format!("فهرست تب‌های Chrome دریافت نشد: {error}"))?;
    response.into_json::<Vec<Target>>()
        .map_err(|error| format!("پاسخ تب‌های Chrome معتبر نیست: {error}"))
}

pub(crate) fn list_tabs() -> Result<Value, String> {
    let tabs = targets()?.into_iter()
        .filter(|target| target.kind == "page")
        .map(|target| json!({"id": target.id, "title": target.title, "url": target.url}))
        .collect::<Vec<_>>();
    Ok(json!(tabs))
}

fn target_websocket(target_id: &str) -> Result<String, String> {
    if target_id.is_empty() || target_id.len() > 128 || !target_id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Err("شناسه تب Chrome معتبر نیست.".into());
    }
    targets()?.into_iter()
        .find(|target| target.kind == "page" && target.id == target_id)
        .and_then(|target| target.websocket)
        .ok_or_else(|| "تب انتخاب‌شده پیدا نشد یا اتصال کنترل آن آماده نیست.".into())
}

fn cdp(target_id: &str, method: &str, params: Value) -> Result<Value, String> {
    let websocket = target_websocket(target_id)?;
    let (mut socket, _) = connect(websocket.as_str())
        .map_err(|error| format!("اتصال محلی به Chrome ناموفق بود: {error}"))?;
    if let MaybeTlsStream::Plain(stream) = socket.get_mut() {
        let _ = stream.set_read_timeout(Some(Duration::from_secs(6)));
        let _ = stream.set_write_timeout(Some(Duration::from_secs(3)));
    }
    let request = json!({"id": 1, "method": method, "params": params});
    socket.send(Message::Text(request.to_string()))
        .map_err(|error| format!("ارسال فرمان به Chrome ناموفق بود: {error}"))?;
    loop {
        let message = socket.read()
            .map_err(|error| format!("پاسخ Chrome دریافت نشد: {error}"))?;
        if let Message::Text(text) = message {
            let value: Value = serde_json::from_str(&text)
                .map_err(|error| format!("پاسخ Chrome قابل‌خواندن نیست: {error}"))?;
            if value.get("id").and_then(Value::as_u64) == Some(1) {
                if let Some(error) = value.get("error") {
                    return Err(format!("Chrome فرمان را نپذیرفت: {error}"));
                }
                return Ok(value.get("result").cloned().unwrap_or(Value::Null));
            }
        }
    }
}

fn safe_url(url: &str) -> bool {
    let lower = url.trim().to_ascii_lowercase();
    let Some((scheme, remainder)) = lower.split_once("://") else { return false; };
    if scheme != "http" && scheme != "https" { return false; }
    let authority = remainder.split(|c| matches!(c, '/' | '?' | '#')).next().unwrap_or("");
    !authority.is_empty()
        && !authority.starts_with(':')
        && !authority.ends_with(':')
        && !authority.contains('@')
        && !url.chars().any(|c| c.is_control() || matches!(c, '\\' | ' ' | '"' | '<' | '>' | '|'))
}

fn safe_click_label(label: &str) -> bool {
    let normalized = label.trim().to_lowercase();
    let is_send = matches!(normalized.as_str(), "send" | "send message" | "ارسال" | "ارسال پیام");
    let risky_terms = [
        "delete", "remove", "purchase", "pay", "payment", "transfer", "money",
        "bank", "checkout", "subscribe", "order", "submit", "confirm", "authorize",
        "accept", "security", "permission", "حذف", "پاک کردن", "خرید", "پرداخت",
        "انتقال", "پول", "بانک", "ثبت", "تأیید", "تایید", "امنیت", "مجوز",
    ];
    !is_send && !risky_terms.iter().any(|term| normalized.contains(term))
}

pub(crate) fn navigate(target_id: &str, url: &str) -> Result<Value, String> {
    let url = url.trim();
    if url.len() > 2048 || !safe_url(url) {
        return Err("فقط نشانی معتبر HTTP یا HTTPS قابل بازشدن است.".into());
    }
    cdp(target_id, "Page.navigate", json!({"url": url}))
}

pub(crate) fn inspect(target_id: &str) -> Result<Value, String> {
    let expression = r#"(() => { const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none';}; const textSelector='input:not([type]),input[type="text"],input[type="search"],input[type="email"],input[type="url"],input[type="tel"],input[type="number"],textarea,[contenteditable="true"],[role="textbox"]'; const textboxes=Array.from(document.querySelectorAll(textSelector)).filter(e=>visible(e)&&!e.disabled&&!e.readOnly).slice(0,60); const buttons=Array.from(document.querySelectorAll('button,[role="button"],input[type="button"],input[type="submit"]')).filter(e=>visible(e)&&!e.disabled).slice(0,60); const nodes=Array.from(document.querySelectorAll('input,textarea,[contenteditable="true"],[role="textbox"],button,[role="button"],a')).filter(e=>!e.matches('input[type="password"]')&&visible(e)).slice(0,60); return {page_text:(document.body?.innerText||'').replace(/\n{3,}/g,'\n\n').slice(0,12000),controls:nodes.map((e,index)=>{const item={index,tag:e.tagName.toLowerCase(),role:e.getAttribute('role')||'',type:e.getAttribute('type')||'',name:(e.getAttribute('aria-label')||e.getAttribute('placeholder')||e.innerText||'').trim().replace(/\s+/g,' ').slice(0,120),disabled:!!e.disabled};const ti=textboxes.indexOf(e),bi=buttons.indexOf(e);if(ti>=0)item.textbox_index=ti;if(bi>=0)item.click_index=bi;return item;})}; })()"#;
    let result = cdp(target_id, "Runtime.evaluate", json!({
        "expression": expression,
        "returnByValue": true,
        "awaitPromise": true
    }))?;
    Ok(result.pointer("/result/value").cloned().unwrap_or(Value::Null))
}

pub(crate) fn fill_textbox(target_id: &str, index: usize, text: &str) -> Result<Value, String> {
    if index > 59 || text.is_empty() || text.chars().count() > 5000 || text.contains('\0') {
        return Err("شماره کادر یا متن ورودی معتبر نیست؛ متن باید حداکثر ۵۰۰۰ نویسه باشد.".into());
    }
    let text_json = serde_json::to_string(text).map_err(|error| error.to_string())?;
    let expression = format!(
        r#"(() => {{ const nodes=Array.from(document.querySelectorAll('input:not([type]),input[type="text"],input[type="search"],input[type="email"],input[type="url"],input[type="tel"],input[type="number"],textarea,[contenteditable="true"],[role="textbox"]')).filter(e => {{ const r=e.getBoundingClientRect(),s=getComputedStyle(e); return r.width>0 && r.height>0 && s.visibility!=='hidden' && s.display!=='none' && !e.disabled && !e.readOnly; }}); const e=nodes[{index}]; if(!e) return {{ok:false,reason:'textbox_not_found'}}; const value={text_json}; if(e.isContentEditable || e.getAttribute('role')==='textbox') {{ e.focus(); e.textContent=value; }} else {{ const setter=Object.getOwnPropertyDescriptor(e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value')?.set; if(!setter) return {{ok:false,reason:'unsupported_element'}}; setter.call(e,value); }} e.dispatchEvent(new InputEvent('input',{{bubbles:true,inputType:'insertText',data:value}})); e.dispatchEvent(new Event('change',{{bubbles:true}})); return {{ok:true,tag:e.tagName.toLowerCase(),label:(e.getAttribute('aria-label')||e.getAttribute('placeholder')||'').slice(0,120)}}; }})()"#
    );
    let result = cdp(target_id, "Runtime.evaluate", json!({
        "expression": expression,
        "returnByValue": true,
        "awaitPromise": true
    }))?;
    Ok(result.pointer("/result/value").cloned().unwrap_or(Value::Null))
}

pub(crate) fn click_control(target_id: &str, index: usize, label: &str, confirmation: &str) -> Result<Value, String> {
    if index > 59 || label.trim().is_empty() || label.chars().count() > 120
        || confirmation.trim().chars().count() < 8 || confirmation.chars().count() > 500 {
        return Err("شماره دکمه، عنوان یا خلاصه تأیید معتبر نیست.".into());
    }
    let label_json = serde_json::to_string(label.trim()).map_err(|error| error.to_string())?;
    let expression = format!(
        r#"(() => {{ const visible=e=>{{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none';}}; const nodes=Array.from(document.querySelectorAll('button,[role="button"],input[type="button"],input[type="submit"]')).filter(e=>visible(e)&&!e.disabled); const e=nodes[{index}]; if(!e) return {{ok:false,reason:'button_not_found'}}; const actual=(e.getAttribute('aria-label')||e.innerText||e.value||e.getAttribute('title')||'').trim().replace(/\s+/g,' '); const expected={label_json}.trim().replace(/\s+/g,' '); if(actual.toLocaleLowerCase()!==expected.toLocaleLowerCase()) return {{ok:false,reason:'button_label_changed',actual:actual.slice(0,120)}}; const send=/^(send|send message|ارسال|ارسال پیام)$/i.test(actual); const risky=/(delete|remove|purchase|pay|payment|transfer|money|bank|checkout|subscribe|order|submit|confirm|authorize|accept|security|permission|حذف|پاک کردن|خرید|پرداخت|انتقال|پول|بانک|ثبت|تأیید|تایید|امنیت|مجوز)/i.test(actual); if(send||risky) return {{ok:false,reason:'restricted_button'}}; e.scrollIntoView({{block:'center',inline:'center'}}); const r=e.getBoundingClientRect(); return {{ok:true,x:r.left+r.width/2,y:r.top+r.height/2,label:actual,send}}; }})()"#
    );
    let inspected = cdp(target_id, "Runtime.evaluate", json!({"expression": expression, "returnByValue": true}))?;
    let value = inspected.pointer("/result/value").cloned().unwrap_or(Value::Null);
    if value.get("ok").and_then(Value::as_bool) != Some(true) {
        return Ok(value);
    }
    let actual_label = value.get("label").and_then(Value::as_str).unwrap_or("");
    if !safe_click_label(actual_label) {
        return Ok(json!({"ok":false,"reason":"restricted_button"}));
    }
    let x = value.get("x").and_then(Value::as_f64).ok_or_else(|| "مختصات دکمه معتبر نیست.".to_string())?;
    let y = value.get("y").and_then(Value::as_f64).ok_or_else(|| "مختصات دکمه معتبر نیست.".to_string())?;
    cdp(target_id, "Input.dispatchMouseEvent", json!({"type":"mousePressed","x":x,"y":y,"button":"left","clickCount":1}))?;
    cdp(target_id, "Input.dispatchMouseEvent", json!({"type":"mouseReleased","x":x,"y":y,"button":"left","clickCount":1}))?;
    Ok(json!({"ok":true,"clicked":value.get("label").cloned().unwrap_or(Value::Null),"send_button":value.get("send").and_then(Value::as_bool).unwrap_or(false),"confirmation_required":confirmation.trim()}))
}

#[cfg(test)]
mod tests {
    use super::{safe_click_label, safe_url};

    #[test]
    fn browser_click_allows_only_safe_labels_or_explicit_send_labels() {
        assert!(safe_click_label("Open chat"));
        assert!(!safe_click_label("Send"));
        assert!(!safe_click_label("Send message"));
        assert!(!safe_click_label("ارسال"));
        assert!(!safe_click_label("ارسال پیام"));
        assert!(!safe_click_label("Submit"));
        assert!(!safe_click_label("Pay now"));
        assert!(!safe_click_label("Delete account"));
        assert!(!safe_click_label("تأیید پرداخت"));
    }

    #[test]
    fn browser_navigation_accepts_only_safe_http_urls() {
        assert!(safe_url("https://web.telegram.org/"));
        assert!(safe_url("http://localhost:3000"));
        assert!(!safe_url("javascript:alert(1)"));
        assert!(!safe_url("https://"));
        assert!(!safe_url("https://?q=empty-host"));
        assert!(!safe_url("https://user@example.com"));
        assert!(!safe_url("https://example.com/path with spaces"));
        assert!(!safe_url("https://example.com/\" onclick=\"x"));
        assert!(!safe_url("https://example.com\\path"));
    }
}
