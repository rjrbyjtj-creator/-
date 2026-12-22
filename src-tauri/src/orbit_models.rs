//! Local OpenAI-compatible model runtime adapted from the provider approach used by MARK LVIII.
//! The native host talks only to loopback services. Model output is text only;
//! it cannot invoke desktop actions or bypass ORBIT's native permission gates.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    sync::{Arc, Mutex},
    time::Duration,
};
use tauri::State;

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct LocalModelConfig {
    pub base_url: String,
    pub model: String,
}

impl Default for LocalModelConfig {
    fn default() -> Self {
        Self {
            base_url: "http://127.0.0.1:11434/v1".to_string(),
            model: String::new(),
        }
    }
}

#[derive(Clone, Debug, Deserialize)]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
}

#[derive(Serialize)]
pub struct LocalModelTest {
    pub reachable: bool,
    pub models: Vec<String>,
    pub message: String,
}

fn validate_loopback_url(value: &str) -> Result<String, String> {
    let value = value.trim().trim_end_matches('/');
    if value.is_empty()
        || value.len() > 240
        || value.chars().any(|c| c.is_control() || c.is_whitespace() || c == '\\\\')
        || value.contains('@')
        || value.contains('?')
        || value.contains('#')
    {
        return Err("نشانی مدل محلی معتبر نیست.".into());
    }

    let rest = value.strip_prefix("http://")
        .ok_or_else(|| "برای اتصال محلی فقط نشانی http:// روی localhost مجاز است.".to_string())?;
    let (authority, path) = rest.split_once('/').unwrap_or((rest, ""));
    if authority.is_empty() {
        return Err("نشانی مدل محلی معتبر نیست.".into());
    }

    let valid_port = |port: &str| {
        !port.is_empty() && port.parse::<u16>().map(|value| value > 0).unwrap_or(false)
    };
    let allowed_host = if let Some(after_open) = authority.strip_prefix('[') {
        let (host, suffix) = after_open.split_once(']')
            .ok_or_else(|| "نشانی IPv6 محلی معتبر نیست.".to_string())?;
        let port_ok = suffix.is_empty()
            || suffix.strip_prefix(':').map(valid_port).unwrap_or(false);
        host == "::1" && port_ok
    } else {
        let mut parts = authority.split(':');
        let host = parts.next().unwrap_or_default();
        let port = parts.next();
        let no_extra_colons = parts.next().is_none();
        let port_ok = port.map(valid_port).unwrap_or(true);
        no_extra_colons && port_ok && (host == "localhost" || host == "127.0.0.1")
    };

    if !allowed_host {
        return Err("برای امنیت، موتور محلی فقط به localhost و loopback متصل می‌شود.".into());
    }
    if !path.is_empty() && !path.starts_with('/') {
        return Err("مسیر سرویس مدل محلی معتبر نیست.".into());
    }
    Ok(value.to_string())
}

fn agent() -> ureq::Agent {
    ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(3))
        .timeout_read(Duration::from_secs(45))
        .timeout_write(Duration::from_secs(10))
        .build()
}

fn endpoint(config: &LocalModelConfig, suffix: &str) -> Result<String, String> {
    let base = validate_loopback_url(&config.base_url)?;
    Ok(format!("{}/{}", base, suffix))
}

#[tauri::command]
pub fn orbit_model_get_config(
    state: State<'_, Arc<Mutex<LocalModelConfig>>>,
) -> Result<LocalModelConfig, String> {
    state.lock().map(|value| value.clone()).map_err(|_| "تنظیمات مدل محلی در دسترس نیست.".into())
}

#[tauri::command]
pub fn orbit_model_set_config(
    base_url: String,
    model: String,
    state: State<'_, Arc<Mutex<LocalModelConfig>>>,
) -> Result<LocalModelConfig, String> {
    let base_url = validate_loopback_url(&base_url)?;
    let model = model.trim().to_string();
    if model.is_empty() || model.len() > 160 || model.chars().any(char::is_control) {
        return Err("نام مدل باید بین ۱ تا ۱۶۰ نویسه باشد.".into());
    }
    let config = LocalModelConfig { base_url, model };
    *state.lock().map_err(|_| "تنظیمات مدل محلی در دسترس نیست.".to_string())? = config.clone();
    Ok(config)
}

#[tauri::command]
pub fn orbit_model_test(
    state: State<'_, Arc<Mutex<LocalModelConfig>>>,
) -> Result<LocalModelTest, String> {
    let config = state.lock().map_err(|_| "تنظیمات مدل محلی در دسترس نیست.".to_string())?.clone();
    let url = endpoint(&config, "models")?;
    let response = agent().get(&url).call()
        .map_err(|error| format!("اتصال به مدل محلی برقرار نشد: {error}"))?;
    let body: Value = response.into_json()
        .map_err(|_| "پاسخ سرویس مدل محلی JSON معتبر نیست.".to_string())?;
    let models = body.get("data").and_then(Value::as_array)
        .map(|items| items.iter().filter_map(|item| item.get("id").and_then(Value::as_str).map(str::to_string)).take(50).collect())
        .unwrap_or_default();
    Ok(LocalModelTest {
        reachable: true,
        models,
        message: "اتصال به سرویس مدل محلی برقرار شد.".into(),
    })
}

fn chat_with_config(messages: Vec<ChatMessage>, config: LocalModelConfig) -> Result<String, String> {
    if messages.is_empty() || messages.len() > 32 {
        return Err("تعداد پیام‌ها باید بین ۱ تا ۳۲ باشد.".into());
    }
    let total_chars: usize = messages.iter().map(|message| message.content.chars().count()).sum();
    if total_chars > 32_000 {
        return Err("حجم متن گفتگو از حد مجاز بیشتر است.".into());
    }
    for message in &messages {
        if !matches!(message.role.as_str(), "system" | "user" | "assistant")
            || message.content.is_empty()
            || message.content.chars().count() > 8_000
            || message.content.chars().any(|character| character == '\0')
        {
            return Err("ساختار پیام برای مدل محلی معتبر نیست.".into());
        }
    }

    if config.model.is_empty() {
        return Err("ابتدا یک مدل محلی انتخاب کن.".into());
    }
    let url = endpoint(&config, "chat/completions")?;
    let payload = json!({
        "model": config.model,
        "messages": messages.iter().map(|message| json!({
            "role": message.role,
            "content": message.content
        })).collect::<Vec<_>>(),
        "temperature": 0.4,
        "max_tokens": 512,
        "stream": false
    });
    let response = agent().post(&url).send_json(payload)
        .map_err(|error| format!("پاسخ‌گویی مدل محلی ناموفق بود: {error}"))?;
    let body: Value = response.into_json()
        .map_err(|_| "پاسخ مدل محلی JSON معتبر نیست.".to_string())?;
    let content = body.pointer("/choices/0/message/content")
        .and_then(Value::as_str)
        .ok_or_else(|| "مدل محلی پاسخ متنی سازگار با OpenAI برنگرداند.".to_string())?;
    let content = content.trim();
    if content.is_empty() || content.chars().count() > 16_000 {
        return Err("پاسخ مدل محلی خالی یا بیش از حد بزرگ است.".into());
    }
    Ok(content.to_string())
}

#[tauri::command]
pub async fn orbit_model_chat(
    messages: Vec<ChatMessage>,
    state: State<'_, Arc<Mutex<LocalModelConfig>>>,
) -> Result<String, String> {
    let config = state.lock().map_err(|_| "تنظیمات مدل محلی در دسترس نیست.".to_string())?.clone();
    tauri::async_runtime::spawn_blocking(move || chat_with_config(messages, config))
        .await
        .map_err(|error| format!("اجرای مدل محلی متوقف شد: {error}"))?
}

#[cfg(test)]
mod tests {
    use super::{validate_loopback_url, LocalModelConfig};

    #[test]
    fn only_loopback_http_endpoints_are_allowed() {
        assert!(validate_loopback_url("http://127.0.0.1:11434/v1").is_ok());
        assert!(validate_loopback_url("http://localhost:1234/v1").is_ok());
        assert!(validate_loopback_url("http://[::1]:8080/v1").is_ok());
        assert!(validate_loopback_url("https://example.com/v1").is_err());
        assert!(validate_loopback_url("http://localhost.attacker.test/v1").is_err());
        assert!(validate_loopback_url("http://127.0.0.1:11434/v1?x=1").is_err());
        assert!(validate_loopback_url("http://user@localhost:11434/v1").is_err());
        assert!(validate_loopback_url("http://localhost:/v1").is_err());
        assert!(validate_loopback_url("http://localhost:0/v1").is_err());
        assert!(validate_loopback_url("http://localhost:65536/v1").is_err());
        assert!(validate_loopback_url("http://localhost:abc/v1").is_err());
        assert!(validate_loopback_url("http://127.0.0.1:11434:80/v1").is_err());
        assert!(validate_loopback_url("http://[::1]:8080/v1").is_ok());
        assert!(validate_loopback_url("http://[::1]:bad/v1").is_err());
        assert!(validate_loopback_url("http://[::1]extra/v1").is_err());
        assert!(validate_loopback_url("http://localhost\\\\evil/v1").is_err());
        assert!(validate_loopback_url(&format!("http://localhost/{}", "x".repeat(250))).is_err());
    }

    #[test]
    fn default_provider_points_to_local_ollama_compatible_api() {
        let config = LocalModelConfig::default();
        assert_eq!(config.base_url, "http://127.0.0.1:11434/v1");
        assert!(config.model.is_empty());
    }
}
