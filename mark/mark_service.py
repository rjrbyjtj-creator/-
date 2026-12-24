"""Local MARK backend host for REPLIK.

The upstream MARK source remains intact. This module replaces only its Qt
presentation layer with a small authenticated localhost API that the REPLIK
WebView consumes. No PyQt window is imported or launched.
"""
from __future__ import annotations

import asyncio
import base64
import importlib
import json
import os
import sys
import threading
import time
import types as pytypes
import uuid
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Body, FastAPI, Header, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import uvicorn

ROOT = Path(__file__).resolve().parent
os.chdir(ROOT)
sys.path.insert(0, str(ROOT))
os.environ.setdefault("PYTHONUTF8", "1")
os.environ.setdefault("PYTHONIOENCODING", "utf-8:backslashreplace")

PORT = int(os.environ.get("REPLIK_MARK_PORT", "49731"))
TOKEN = os.environ.get("REPLIK_MARK_TOKEN", "")
REVISION = os.environ.get("REPLIK_MARK_REVISION", "unknown")
EVENTS: "EventHub"
_live = None
_live_ui = None
_voice_task: asyncio.Task | None = None
_main_module = None
_plugin_registry = None
_permissions_lock = threading.RLock()
_permission_defaults = {
    "microphone": False,
    "screen_capture": False,
    "camera": False,
    "desktop_control": False,
    "browser_control": False,
    "file_access": False,
    "web_access": False,
    "plugins": False,
    "remote_dashboard": False,
}

# Tools that can touch the local computer are explicit, separately granted
# capabilities. Everything not listed remains available as a normal answer.
_ACTION_CAPABILITIES = {
    "computer_control": "desktop_control",
    "computer_settings": "desktop_control",
    "desktop": "desktop_control",
    "desktop_control": "desktop_control",
    "background_tasks": "desktop_control",
    "window_control": "desktop_control",
    "open_app": "desktop_control",
    "close_app": "desktop_control",
    "game_updater": "desktop_control",
    "browser_control": "browser_control",
    "browser": "browser_control",
    "browser_navigate": "browser_control",
    "open_url": "browser_control",
    "file_controller": "file_access",
    "file_processor": "file_access",
    "dev_agent": "file_access",
    "code_helper": "file_access",
    "excel_writer": "file_access",
    "screen_process": "screen_capture",
    "web_search": "web_access",
    "flight_finder": "web_access",
    "weather_report": "web_access",
    "youtube_video": "web_access",
    "video_player": "web_access",
    "send_message": "plugins",
    "calendar_control": "plugins",
    "gmail_control": "plugins",
    "telegram_control": "plugins",
    "whatsapp_control": "plugins",
}

_CAPABILITY_INFO = {
    "microphone": ("میکروفون", "برای شنیدن گفتار و اجرای مکالمه زنده MARK."),
    "screen_capture": ("مشاهده صفحه", "برای گرفتن تصویر صفحه و تحلیل محتوای قابل مشاهده."),
    "camera": ("دوربین", "برای دریافت تصویر دوربین هنگام درخواست صریح."),
    "desktop_control": ("کنترل دسکتاپ", "برای بازکردن برنامه‌ها، مدیریت پنجره‌ها و کنترل سیستم."),
    "browser_control": ("کنترل مرورگر", "برای مشاهده و تعامل با تب‌های مرورگر."),
    "file_access": ("دسترسی فایل‌ها", "برای خواندن، نوشتن و پردازش فایل‌ها و پروژه‌ها."),
    "web_access": ("دسترسی وب", "برای جست‌وجوی وب و دریافت محتوای آنلاین."),
    "plugins": ("افزونه‌ها", "برای فعال‌کردن ابزارها و افزونه‌های نصب‌شده MARK."),
    "remote_dashboard": ("داشبورد شبکه", "برای دسترسی از دستگاه دیگر؛ به‌صورت پیش‌فرض خاموش است."),
}


def _load_config_manager():
    return importlib.import_module("memory.config_manager")


def _current_permissions() -> dict[str, bool]:
    cm = _load_config_manager()
    raw = cm.load_api_keys().get("mark_permissions")
    raw = raw if isinstance(raw, dict) else {}
    return {
        key: bool(raw.get(key, default))
        for key, default in _permission_defaults.items()
    }


def _save_permissions(values: dict[str, Any]) -> dict[str, bool]:
    with _permissions_lock:
        current = _current_permissions()
        for key, value in values.items():
            if key not in _permission_defaults:
                raise HTTPException(status_code=400, detail=f"مجوز ناشناخته: {key}")
            if not isinstance(value, bool):
                raise HTTPException(status_code=400, detail=f"مقدار مجوز {key} باید روشن/خاموش باشد.")
            current[key] = value
        _load_config_manager().update_config(mark_permissions=current)
        EVENTS.publish({"type": "permissions", "permissions": current})
        return current


def _permission_for_tool(name: str, args: dict | None = None) -> str | None:
    args = args or {}
    if name == "screen_process":
        return "camera" if str(args.get("angle", "screen")).lower() == "camera" else "screen_capture"
    if name == "close_camera":
        return "camera"
    explicit = _ACTION_CAPABILITIES.get(name)
    if explicit:
        return explicit
    lowered = name.lower()
    if "camera" in lowered:
        return "camera"
    if any(part in lowered for part in ("screen", "screenshot", "capture", "vision")):
        return "screen_capture"
    if any(part in lowered for part in ("browser", "chrome", "web_tab", "navigate", "_url")):
        return "browser_control"
    if any(part in lowered for part in ("file", "folder", "document", "spreadsheet", "presentation", "project")):
        return "file_access"
    if any(part in lowered for part in ("computer", "window", "mouse", "keyboard", "app_", "system_setting", "volume", "process_control")):
        return "desktop_control"
    if any(part in lowered for part in ("search", "website", "youtube", "weather", "news")):
        return "web_access"
    return None


def _load_main_module():
    """Import MARK's real engine after supplying its non-Qt UI contract."""
    global _main_module
    if _main_module is not None:
        return _main_module

    fake_ui = pytypes.ModuleType("ui")
    fake_ui.JarvisUI = HeadlessUI
    sys.modules["ui"] = fake_ui
    _main_module = importlib.import_module("main")

    # The optional phone dashboard binds a second HTTP service. REPLIK's
    # service stays loopback-only; remote access is not silently opened.
    try:
        dashboard = importlib.import_module("dashboard.server")

        OriginalDashboardServer = dashboard.DashboardServer

        def PermissionGatedDashboardServer(*args, **kwargs):
            if not _current_permissions().get("remote_dashboard", False):
                raise RuntimeError("Remote dashboard is disabled. Enable it in MARK Access before starting the voice session.")
            return OriginalDashboardServer(*args, **kwargs)

        dashboard.DashboardServer = PermissionGatedDashboardServer
    except Exception:
        pass
    return _main_module


class EventHub:
    def __init__(self):
        self.loop: asyncio.AbstractEventLoop | None = None
        self.queues: set[asyncio.Queue] = set()
        self.lock = threading.RLock()

    def attach(self, loop: asyncio.AbstractEventLoop):
        self.loop = loop

    def subscribe(self) -> asyncio.Queue:
        queue: asyncio.Queue = asyncio.Queue(maxsize=160)
        with self.lock:
            self.queues.add(queue)
        return queue

    def unsubscribe(self, queue: asyncio.Queue):
        with self.lock:
            self.queues.discard(queue)

    @staticmethod
    def _enqueue(queue: asyncio.Queue, event: dict):
        if queue.full():
            try:
                queue.get_nowait()
            except asyncio.QueueEmpty:
                pass
        try:
            queue.put_nowait(event)
        except asyncio.QueueFull:
            pass

    def publish(self, event: dict):
        loop = self.loop
        if loop is None or loop.is_closed():
            return
        with self.lock:
            queues = tuple(self.queues)
        payload = {"time": time.time(), **event}
        for queue in queues:
            try:
                loop.call_soon_threadsafe(self._enqueue, queue, payload)
            except RuntimeError:
                return


EVENTS = EventHub()


class HeadlessUI:
    """Small compatibility façade for MARK's JarvisLive, not a second GUI."""

    def __init__(self, *_args, **_kwargs):
        self._win = pytypes.SimpleNamespace(_ready=False)
        self._muted = False
        self._video_state = {
            "kind": "", "source": "", "title": "",
            "position": 0.0, "duration": 0.0,
            "paused": True, "muted": True,
        }
        self.current_file: str | None = None
        self.assistant_name = _load_config_manager().get_assistant_name()
        self.on_push_to_talk = None
        self.ptt_hold = None
        self.on_text_command = None
        self.on_remote_clicked = None
        self.on_interrupt = None
        self.on_voice_change = None
        self.on_audio_device_change = None
        self.on_wake_toggle = None
        self.on_wake_manual = None
        self.on_wake_install = None
        self.wake_is_ready = None
        self.wake_get_state = None
        self.get_plugins = None
        self.get_plugin_settings = None
        self.request_say = None
        self.tool_catalog = None
        self.run_tool = None

    @property
    def muted(self) -> bool:
        return self._muted

    @muted.setter
    def muted(self, value: bool):
        self._muted = bool(value)
        EVENTS.publish({"type": "mute", "muted": self._muted})

    def set_state(self, state: str):
        EVENTS.publish({"type": "state", "state": str(state)})

    def write_log(self, text: str):
        value = str(text)[:6000]
        EVENTS.publish({"type": "log", "text": value})
        if value.startswith("You: "):
            EVENTS.publish({"type": "transcript", "role": "user", "text": value[5:]})
        elif ": " in value and value.split(": ", 1)[0].replace(" ", "").isalnum():
            name, body = value.split(": ", 1)
            if name.upper() in ("JARVIS", "MARK") or name == self.assistant_name:
                EVENTS.publish({"type": "transcript", "role": "assistant", "text": body})

    def show_confirm(self, title: str, detail: str):
        EVENTS.publish({"type": "confirmation", "id": str(uuid.uuid4()), "title": str(title)[:160], "detail": str(detail)[:1000]})

    def hide_confirm(self):
        EVENTS.publish({"type": "confirmation_hide"})

    def show_content(self, title: str, text: str):
        EVENTS.publish({"type": "content", "title": str(title)[:100], "text": str(text)[:12000]})

    def show_code_job(self, job: dict):
        EVENTS.publish({"type": "code_job", "job": job if isinstance(job, dict) else {}})

    def show_quiz(self, topic: str, questions, grade=None):
        EVENTS.publish({"type": "quiz", "topic": str(topic)[:160], "questions": list(questions or [])})

    def hide_quiz(self):
        EVENTS.publish({"type": "quiz_hide"})

    def show_review(self, title: str, summary: str, findings, unclear=None):
        EVENTS.publish({"type": "review", "title": str(title)[:180], "summary": str(summary)[:4000], "findings": list(findings or []), "unclear": list(unclear or [])})

    def prompt_reconfig(self):
        self._win._ready = False
        EVENTS.publish({"type": "setup_required", "reason": "invalid_key"})

    def show_camera_frame(self, img_bytes: bytes):
        # Camera frames are only published after the permission-gated vision tool
        # explicitly requested them. A single JPEG data URL avoids file URLs or
        # a second local media server in the WebView.
        data_url = ""
        if img_bytes:
            data_url = "data:image/jpeg;base64," + base64.b64encode(img_bytes).decode("ascii")
        EVENTS.publish({"type": "camera_frame", "available": bool(img_bytes), "data_url": data_url})

    def show_video(self, source: str, title: str = "", muted: bool = True, audio_source: str = ""):
        self._video_state = {
            "kind": "video", "source": str(source), "title": str(title),
            "position": 0.0, "duration": 0.0, "paused": True, "muted": bool(muted),
        }
        EVENTS.publish({"type": "media", **self._video_state, "audio_source": str(audio_source or "")})

    def show_image(self, path: str, title: str = ""):
        self._video_state = {
            "kind": "image", "source": str(path), "title": str(title),
            "position": 0.0, "duration": 0.0, "paused": True, "muted": True,
        }
        EVENTS.publish({"type": "media", "kind": "image", "path": str(path), "title": str(title)})

    def stop_video(self):
        self._video_state = {
            "kind": "", "source": "", "title": "",
            "position": 0.0, "duration": 0.0, "paused": True, "muted": True,
        }
        EVENTS.publish({"type": "media", "kind": "stop"})

    def set_video_muted(self, muted: bool):
        self._video_state["muted"] = bool(muted)
        EVENTS.publish({"type": "media_mute", "muted": bool(muted)})

    def video_is_playing(self) -> bool:
        return self._video_state.get("kind") == "video" and not bool(self._video_state.get("paused", True))

    def seek_video(self, seconds: float, relative: bool = True):
        position = float(seconds)
        if relative:
            position += float(self._video_state.get("position", 0.0))
        duration = float(self._video_state.get("duration", 0.0))
        self._video_state["position"] = max(0.0, min(duration, position)) if duration > 0 else max(0.0, position)
        EVENTS.publish({"type": "media_seek", "seconds": float(seconds), "relative": bool(relative)})

    def pause_video(self, paused: bool = True):
        self._video_state["paused"] = bool(paused)
        EVENTS.publish({"type": "media_pause", "paused": bool(paused)})

    def video_state(self) -> dict:
        return dict(self._video_state)

    def update_video_state(self, values: dict):
        if self._video_state.get("kind") != "video":
            return self.video_state()
        for key in ("position", "duration"):
            try:
                self._video_state[key] = max(0.0, float(values.get(key, self._video_state[key])))
            except (TypeError, ValueError):
                pass
        for key in ("paused", "muted"):
            if isinstance(values.get(key), bool):
                self._video_state[key] = values[key]
        return self.video_state()

    def start_camera_stream(self):
        EVENTS.publish({"type": "camera", "active": True})

    def stop_camera_stream(self):
        EVENTS.publish({"type": "camera", "active": False})

    def set_audio_level(self, level: float):
        EVENTS.publish({"type": "audio_level", "level": max(0.0, min(1.0, float(level)))})

    def push_visemes(self, frames, hop: float, at: float):
        # The original avatar renderer is deliberately not imported. The REPLIK
        # HUD can still use the live level and transcript events.
        return None

    def notify_phone_connected(self):
        EVENTS.publish({"type": "phone", "connected": True})

    def glance(self, *_args, **_kwargs):
        return None

    def start_speaking(self):
        self.set_state("SPEAKING")

    def stop_speaking(self):
        if not self.muted:
            self.set_state("LISTENING")


app = FastAPI(title="REPLIK MARK Local Service", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["tauri://localhost", "https://tauri.localhost", "http://tauri.localhost", "http://localhost", "http://127.0.0.1"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-REPLIK-MARK-TOKEN"],
)


@app.on_event("startup")
async def _on_startup():
    EVENTS.attach(asyncio.get_running_loop())


@app.get("/healthz")
async def healthz():
    return {"ok": True, "service": "replik-mark", "revision": REVISION}


def _auth(token: str | None):
    if not TOKEN or token != TOKEN:
        raise HTTPException(status_code=401, detail="شناسه دسترسی MARK معتبر نیست.")


router = APIRouter(prefix="/api")


@router.get("/health")
async def api_health(x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN")):
    _auth(x_replik_mark_token)
    cm = _load_config_manager()
    return {
        "ok": True,
        "configured": bool(cm.is_configured()),
        "assistant_name": cm.get_assistant_name(),
        "voice_state": _voice_state(),
        "muted": bool(_live_ui.muted) if _live_ui is not None else False,
        "revision": REVISION,
        "permissions": _current_permissions(),
        "revision": REVISION,
    }


def _voice_state() -> str:
    global _voice_task
    if _voice_task is None:
        return "stopped"
    if _voice_task.cancelled():
        return "stopped"
    if _voice_task.done():
        try:
            return "failed" if _voice_task.exception() else "stopped"
        except asyncio.CancelledError:
            return "stopped"
    return "running"


def _settings_payload() -> dict:
    cm = _load_config_manager()
    return {
        "assistant_name": cm.get_assistant_name(),
        "user_name": cm.get_user_name(),
        "voice_name": cm.get_voice(),
        "available_voices": list(cm.AVAILABLE_VOICES),
        "wake_word_enabled": bool(cm.get_wake_word_enabled()),
        "push_to_talk_enabled": bool(cm.get_push_to_talk_enabled()),
        "thinking_enabled": bool(cm.get_thinking_enabled()),
        "proactive_audio": bool(cm.get_proactive_audio_enabled()),
        "media_resolution": cm.get_media_resolution(),
        "morning_brief_enabled": bool(cm.get_brief_enabled()),
        "input_device": cm.get_input_device(),
        "output_device": cm.get_output_device(),
        "turn_tuning": cm.get_turn_tuning(),
        "provider_mode": cm.get_provider_mode(),
        "providers": {
            "mode": cm.get_provider_mode(),
            "pipeline": cm.get_pipeline(),
            "sidecar": cm.get_sidecar_provider(),
            "sidecar_first": cm.get_sidecar_first(),
            "coding": cm.get_coding_provider(),
        },
        "ui_look": cm.get_ui_look(),
        "permissions": _current_permissions(),
    }


@router.get("/settings")
async def get_settings(x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN")):
    _auth(x_replik_mark_token)
    return _settings_payload()


@router.patch("/settings")
async def patch_settings(
    payload: dict = Body(...),
    x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN"),
):
    _auth(x_replik_mark_token)
    cm = _load_config_manager()
    allowed = {
        "voice_name", "wake_word_enabled", "push_to_talk_enabled",
        "thinking_enabled", "proactive_audio", "media_resolution",
        "morning_brief_enabled", "input_device", "output_device",
        "turn_tuning",
    }
    unknown = set(payload) - (allowed | {"assistant_name", "user_name", "ui_look"})
    if unknown:
        raise HTTPException(status_code=400, detail="تنظیم ناشناخته: " + ", ".join(sorted(unknown)))
    if "assistant_name" in payload or "user_name" in payload:
        cm.save_assistant_config(
            str(payload.get("assistant_name", cm.get_assistant_name())),
            str(payload.get("user_name", cm.get_user_name())),
        )
    if "voice_name" in payload:
        cm.save_voice(str(payload["voice_name"]))
    if "ui_look" in payload:
        if not isinstance(payload["ui_look"], dict):
            raise HTTPException(status_code=400, detail="تنظیمات ظاهر MARK معتبر نیست.")
        cm.save_ui_look(payload["ui_look"])
    live_running = _live is not None and _voice_state() == "running"
    for key, saver in (
        ("wake_word_enabled", cm.save_wake_word_enabled),
        ("push_to_talk_enabled", cm.save_push_to_talk_enabled),
        ("thinking_enabled", cm.save_thinking_enabled),
        ("proactive_audio", cm.save_proactive_audio_enabled),
        ("media_resolution", cm.save_media_resolution),
        ("morning_brief_enabled", cm.save_brief_enabled),
        ("input_device", cm.save_input_device),
        ("output_device", cm.save_output_device),
        ("turn_tuning", cm.save_turn_tuning),
    ):
        if key in payload and not (key == "wake_word_enabled" and live_running):
            saver(payload[key])
    wake_result = None
    if "wake_word_enabled" in payload and live_running:
        wake_result = await asyncio.to_thread(_live._ui_wake_toggle, bool(payload["wake_word_enabled"]))
    if "push_to_talk_enabled" in payload and _live is not None and _voice_state() == "running":
        _live.set_push_to_talk(bool(payload["push_to_talk_enabled"]))
    if _live is not None and _voice_state() == "running":
        reconnect_keys = {
            "voice_name", "input_device", "output_device",
            "thinking_enabled", "proactive_audio", "media_resolution",
            "turn_tuning",
        }
        if reconnect_keys.intersection(payload):
            _live.request_reconnect(keep_context=True, reason="voice/settings update")
    EVENTS.publish({"type": "settings_updated"})
    result = _settings_payload()
    result["wake_result"] = wake_result
    return result


@router.post("/setup")
async def setup_key(
    payload: dict = Body(...),
    x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN"),
):
    _auth(x_replik_mark_token)
    key = str(payload.get("gemini_api_key") or "").strip()
    if len(key) < 20 or len(key) > 300:
        raise HTTPException(status_code=400, detail="کلید Gemini معتبر به نظر نمی‌رسد.")
    try:
        from google import genai

        def check_key():
            from google.genai import types
            client = genai.Client(api_key=key, http_options=types.HttpOptions(timeout=12000))
            page = client.models.list(config={"page_size": 1})
            next(iter(page), None)

        await asyncio.to_thread(check_key)
    except Exception as exc:
        safe_error = str(exc).replace(key, "[hidden key]")[:220]
        raise HTTPException(status_code=400, detail=f"اتصال Gemini تأیید نشد: {safe_error}") from None

    cm = _load_config_manager()
    cm.save_api_keys(key)
    if "assistant_name" in payload or "user_name" in payload:
        cm.save_assistant_config(
            str(payload.get("assistant_name") or cm.get_assistant_name()),
            str(payload.get("user_name") or cm.get_user_name()),
        )
    if _live is not None:
        _live.request_reconnect(keep_context=False, reason="Gemini key updated")
    if _live_ui is not None:
        _live_ui._win._ready = True
    EVENTS.publish({"type": "setup_saved"})
    return {"ok": True, "configured": True, "assistant_name": cm.get_assistant_name()}


@router.get("/permissions")
async def get_permissions(x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN")):
    _auth(x_replik_mark_token)
    current = _current_permissions()
    return {
        "permissions": [
            {"id": key, "title": _CAPABILITY_INFO[key][0], "description": _CAPABILITY_INFO[key][1], "enabled": current[key]}
            for key in _permission_defaults
        ]
    }


@router.patch("/permissions")
async def patch_permissions(
    payload: dict = Body(...),
    x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN"),
):
    _auth(x_replik_mark_token)
    values = payload.get("permissions", payload)
    if not isinstance(values, dict):
        raise HTTPException(status_code=400, detail="فهرست مجوزها معتبر نیست.")
    return {"permissions": _save_permissions(values)}



def _wake_payload() -> dict:
    cm = _load_config_manager()
    try:
        from core.wake_word import is_ready
        ready = bool(is_ready())
    except Exception:
        ready = False
    if _live is not None:
        try:
            state = _live._wake_state()
        except Exception:
            state = {}
    else:
        state = {}
    enabled = bool(state.get("enabled", cm.get_wake_word_enabled()))
    return {
        "enabled": enabled,
        "awake": bool(state.get("awake", not enabled)),
        "ready": ready,
        "available": _live is not None,
    }


@router.get("/wake/state")
async def wake_state(x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN")):
    _auth(x_replik_mark_token)
    return _wake_payload()


@router.post("/wake/toggle")
async def wake_toggle(
    payload: dict = Body(...),
    x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN"),
):
    _auth(x_replik_mark_token)
    enabled = payload.get("enabled")
    if not isinstance(enabled, bool):
        raise HTTPException(status_code=400, detail="وضعیت بیدارباش معتبر نیست.")
    if _live is None or _voice_state() != "running":
        _load_config_manager().save_wake_word_enabled(enabled)
        return {"ok": True, "state": "saved_for_next_voice_session", **_wake_payload()}
    result = await asyncio.to_thread(_live._ui_wake_toggle, enabled)
    if result == "need_download":
        return {"ok": False, "state": "need_download", **_wake_payload()}
    EVENTS.publish({"type": "wake_updated", "wake": _wake_payload()})
    return {"ok": True, "state": result, **_wake_payload()}


@router.post("/wake/install")
async def wake_install(
    x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN"),
):
    _auth(x_replik_mark_token)
    def install():
        if _live is not None:
            return _live._ui_wake_install()
        from core.wake_word import install_and_download
        return install_and_download(
            logger=lambda message: EVENTS.publish({"type": "log", "text": str(message)}),
            notify=lambda message: EVENTS.publish({"type": "log", "text": str(message)}),
        )
    ok, message = await asyncio.to_thread(install)
    return {"ok": bool(ok), "message": str(message)[:500], **_wake_payload()}


@router.post("/wake/manual")
async def wake_manual(
    x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN"),
):
    _auth(x_replik_mark_token)
    if _live is None or _voice_state() != "running":
        raise HTTPException(status_code=409, detail="ابتدا مکالمه صوتی MARK را فعال کن.")
    _live._ui_wake_manual()
    result = _wake_payload()
    EVENTS.publish({"type": "wake_updated", "wake": result})
    return result


@router.post("/voice/ptt")
async def voice_ptt(
    payload: dict = Body(...),
    x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN"),
):
    _auth(x_replik_mark_token)
    enabled = payload.get("enabled")
    if not isinstance(enabled, bool):
        raise HTTPException(status_code=400, detail="وضعیت Push-to-talk معتبر نیست.")
    if _live is None or _voice_state() != "running":
        _load_config_manager().save_push_to_talk_enabled(enabled)
        return {"ok": True, "state": "saved_for_next_voice_session"}
    result = _live.set_push_to_talk(enabled)
    _load_config_manager().save_push_to_talk_enabled(enabled)
    return {"ok": True, "scope": result, "enabled": enabled}



@router.post("/dashboard/pair")
async def dashboard_pair(x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN")):
    _auth(x_replik_mark_token)
    if not _current_permissions().get("remote_dashboard", False):
        raise HTTPException(status_code=403, detail="ابتدا مجوز داشبورد شبکه را در تب دسترسی‌ها فعال کن.")
    if _live is None or _voice_state() != "running":
        raise HTTPException(status_code=409, detail="ابتدا دستیار صوتی MARK را اجرا کن.")
    try:
        result = _live._make_remote_key()
        if not result:
            raise HTTPException(status_code=503, detail="داشبورد شبکه هنوز آماده نیست.")
        url, pairing_key, auto_login_url, manual_url, warning = result
        return {
            "ok": True,
            "url": str(url),
            "pairing_key": str(pairing_key),
            "auto_login_url": str(auto_login_url),
            "manual_url": str(manual_url),
            "warning": str(warning or "")[:400],
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"راه‌اندازی داشبورد شبکه ناموفق بود: {str(exc)[:220]}") from None


@router.get("/audio-devices")
async def audio_devices_list(x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN")):
    _auth(x_replik_mark_token)
    try:
        import sounddevice as sd
        devices = sd.query_devices()
        inputs, outputs = [], []
        for device in devices:
            name = str(device.get("name") or "").strip()
            if not name:
                continue
            if int(device.get("max_input_channels") or 0) > 0 and name not in inputs:
                inputs.append(name)
            if int(device.get("max_output_channels") or 0) > 0 and name not in outputs:
                outputs.append(name)
        return {"inputs": ["", *inputs], "outputs": ["", *outputs]}
    except Exception as exc:
        return {"inputs": [""], "outputs": [""], "warning": str(exc)[:180]}


@router.get("/memory")
async def memory_entries(x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN")):
    _auth(x_replik_mark_token)
    from memory.memory_manager import all_entries_for_ui
    return {"entries": all_entries_for_ui()}


@router.get("/memory/search")
async def memory_search(
    q: str = Query(default="", max_length=180),
    x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN"),
):
    _auth(x_replik_mark_token)
    from memory.memory_manager import search_memory
    return {"result": search_memory(q, limit=20)}


@router.post("/memory")
async def memory_add(
    payload: dict = Body(...),
    x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN"),
):
    _auth(x_replik_mark_token)
    category = str(payload.get("category") or "notes")
    key = str(payload.get("key") or "").strip()
    value = str(payload.get("value") or "").strip()
    if not key or not value:
        raise HTTPException(status_code=400, detail="عنوان و مقدار حافظه لازم است.")
    from memory.memory_manager import remember, all_entries_for_ui
    remember(key[:120], value[:380], category)
    EVENTS.publish({"type": "memory_updated"})
    return {"ok": True, "entries": all_entries_for_ui()}


@router.delete("/memory/{category}/{key}")
async def memory_forget(
    category: str,
    key: str,
    x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN"),
):
    _auth(x_replik_mark_token)
    from memory.memory_manager import forget, all_entries_for_ui
    result = forget(key, category)
    EVENTS.publish({"type": "memory_updated"})
    return {"ok": True, "result": result, "entries": all_entries_for_ui()}


def _plugin_index():
    global _plugin_registry
    if _plugin_registry is not None:
        return _plugin_registry
    main_mod = _load_main_module()
    from core.action_loader import discover_actions
    from core.plugin_loader import discover_plugins
    inline = {item["name"] for item in main_mod.TOOL_DECLARATIONS}
    actions = discover_actions(ROOT / "actions", reserved_names=inline, logger=lambda _m: None)
    _plugin_registry = discover_plugins(
        plugins_dir=ROOT / "plugins",
        core_tool_names=inline | actions.names(),
        logger=lambda _m: None,
        notify=lambda _m: None,
    )
    return _plugin_registry


def _safe_plugin_settings() -> list[dict]:
    registry = _plugin_index()
    output = []
    for section in registry.settings_schemas():
        safe = dict(section)
        fields = safe.get("fields") or []
        values = dict(safe.get("values") or {})
        safe_fields = []
        for field in fields:
            item = dict(field) if isinstance(field, dict) else {}
            key = str(item.get("key") or "")
            kind = str(item.get("type") or item.get("kind") or "").lower()
            if key and kind in ("secret", "password", "token"):
                if values.get(key):
                    values[key + "_configured"] = True
                values[key] = ""
            safe_fields.append(item)
        safe["fields"] = safe_fields
        safe["values"] = values
        action = safe.get("action")
        if isinstance(action, dict):
            safe["action"] = {"label": action.get("label") or "TEST", "available": callable(action.get("run"))}
        else:
            safe["action"] = None
        output.append(safe)
    return output


@router.get("/plugins")
async def plugins_list(x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN")):
    _auth(x_replik_mark_token)
    return {"plugins": _plugin_index().list_for_ui(), "settings": _safe_plugin_settings()}


@router.post("/plugins/{namespace}/test")
async def plugin_test(
    namespace: str,
    payload: dict = Body(default={}),
    x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN"),
):
    _auth(x_replik_mark_token)
    if not _current_permissions().get("plugins", False):
        raise HTTPException(status_code=403, detail="ابتدا مجوز افزونه‌ها را در تب دسترسی‌ها فعال کن.")
    section = next((s for s in _plugin_index().settings_schemas()
                    if (s.get("namespace") or s.get("plugin")) == namespace), None)
    action = (section or {}).get("action") or {}
    run = action.get("run")
    if not callable(run):
        raise HTTPException(status_code=404, detail="این بخش آزمایش اتصال ندارد.")
    _load_config_manager().save_plugin_config(namespace, payload)
    try:
        result = await asyncio.to_thread(run, payload)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)[:300]) from None
    ok, message = (bool(result[0]), str(result[1])) if isinstance(result, tuple) and len(result) == 2 else (bool(result), str(result))
    return {"ok": ok, "message": message[:400]}


@router.patch("/plugins/{name}/enabled")
async def plugin_toggle(
    name: str,
    payload: dict = Body(...),
    x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN"),
):
    _auth(x_replik_mark_token)
    enabled = payload.get("enabled")
    if not isinstance(enabled, bool):
        raise HTTPException(status_code=400, detail="وضعیت افزونه باید روشن/خاموش باشد.")
    cm = _load_config_manager()
    cm.save_plugin_enabled(name, enabled)
    if _live is not None and _voice_state() == "running":
        _live.request_reconnect(keep_context=True, reason="plugin settings")
    EVENTS.publish({"type": "plugins_updated"})
    return {"ok": True}


@router.patch("/plugins/{namespace}/settings")
async def plugin_settings(
    namespace: str,
    payload: dict = Body(...),
    x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN"),
):
    _auth(x_replik_mark_token)
    _load_config_manager().save_plugin_config(namespace, payload)
    EVENTS.publish({"type": "plugins_updated"})
    return {"ok": True}



def _provider_public_config(config: dict, fields: list[dict]) -> dict:
    values = dict(config or {})
    for field in fields or []:
        if not isinstance(field, dict):
            continue
        key = str(field.get("key") or "")
        kind = str(field.get("kind") or field.get("type") or "").lower()
        if key and kind in ("secret", "password", "token"):
            values[key] = ""
            if config.get(key):
                values[key + "_configured"] = True
    return values


@router.get("/providers")
async def providers_list(x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN")):
    _auth(x_replik_mark_token)
    cm = _load_config_manager()
    try:
        from providers.registry import discover
        declarations = discover()
    except Exception as exc:
        return {"providers": [], "warning": str(exc)[:220]}
    items = []
    for declaration in declarations:
        if not isinstance(declaration, dict):
            continue
        base_id = str(declaration.get("id") or "")
        if not base_id:
            continue
        field_defs = []
        for field in declaration.get("needs") or ():
            if hasattr(field, "__dict__"):
                field_defs.append({
                    "key": field.key,
                    "label": field.label,
                    "kind": field.kind,
                    "default": field.default,
                    "choices": list(field.choices or ()),
                    "required": bool(field.required),
                    "hint": field.hint,
                    "advanced": bool(field.advanced),
                })
            elif isinstance(field, dict):
                field_defs.append(dict(field))
        catalog = declaration.get("catalog") or []
        services = catalog if catalog else [{"id": base_id, "label": declaration.get("label") or base_id, "values": {}}]
        for service in services:
            if not isinstance(service, dict):
                continue
            entry_id = str(service.get("id") or base_id)
            service_id = base_id if entry_id == base_id else f"{base_id}@{entry_id}"
            config = cm.get_provider_config(service_id)
            defaults = dict(service.get("values") or {})
            defaults.update(config)
            items.append({
                "id": service_id,
                "base_id": base_id,
                "name": service.get("label") or declaration.get("label") or service_id,
                "kind": declaration.get("kind") or "",
                "description": service.get("note") or declaration.get("hint") or "",
                "available": bool(declaration.get("_available", True)),
                "local": bool(service.get("local", False)),
                "fields": field_defs,
                "config": _provider_public_config(defaults, field_defs),
            })
    return {
        "mode": cm.get_provider_mode(),
        "pipeline": cm.get_pipeline(),
        "sidecar": cm.get_sidecar_provider(),
        "sidecar_first": cm.get_sidecar_first(),
        "coding": cm.get_coding_provider(),
        "providers": items,
    }


@router.patch("/providers")
async def providers_update(
    payload: dict = Body(...),
    x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN"),
):
    _auth(x_replik_mark_token)
    cm = _load_config_manager()
    allowed = {"mode", "pipeline", "creds", "sidecar", "sidecar_first", "coding"}
    if set(payload) - allowed:
        raise HTTPException(status_code=400, detail="تنظیم تأمین‌کننده ناشناخته است.")
    cm.save_providers(
        mode=payload.get("mode"),
        pipeline=payload.get("pipeline"),
        creds=payload.get("creds"),
        sidecar=payload.get("sidecar"),
        sidecar_first=payload.get("sidecar_first"),
        coding=payload.get("coding"),
    )
    if _live is not None and _voice_state() == "running":
        _live.request_reconnect(keep_context=True, reason="provider settings")
    EVENTS.publish({"type": "settings_updated"})
    return await providers_list(x_replik_mark_token)



@router.post("/confirmation/resolve")
async def confirmation_resolve(
    payload: dict = Body(...),
    x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN"),
):
    _auth(x_replik_mark_token)
    accepted = payload.get("accepted")
    if not isinstance(accepted, bool):
        raise HTTPException(status_code=400, detail="پاسخ تأیید معتبر نیست.")
    from core import confirm
    confirm.resolve(accepted)
    EVENTS.publish({"type": "confirmation_resolved", "accepted": accepted})
    return {"ok": True}


@router.get("/tools")
async def tool_catalog(x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN")):
    _auth(x_replik_mark_token)
    if _live is not None:
        tools = _live._tool_catalog()
        plugin_registry = _live._plugin_registry
    else:
        main_mod = _load_main_module()
        from core.action_loader import discover_actions
        inline = {item["name"] for item in main_mod.TOOL_DECLARATIONS}
        action_registry = discover_actions(
            ROOT / "actions", reserved_names=inline, logger=lambda _message: None
        )
        plugin_registry = _plugin_index()
        tools = (
            list(main_mod.TOOL_DECLARATIONS)
            + action_registry.get_tool_declarations()
            + plugin_registry.get_tool_declarations()
        )
    permissions = _current_permissions()
    decorated = []
    for tool in tools:
        item = dict(tool)
        name = str(item.get("name") or "")
        capability = _permission_for_tool(name, {})
        if plugin_registry.has(name):
            capability = "plugins"
        item["required_permission"] = capability
        item["permission_enabled"] = True if capability is None else bool(permissions.get(capability, False))
        decorated.append(item)
    return {"tools": decorated}


def _install_permission_guards(live):
    original_execute = live._execute_tool

    async def guarded_execute(function_call):
        name = str(getattr(function_call, "name", "") or "")
        args = dict(getattr(function_call, "args", {}) or {})
        capability = _permission_for_tool(name, args)
        if capability and not _current_permissions().get(capability, False):
            from google.genai import types
            EVENTS.publish({"type": "permission_required", "permission": capability, "tool": name})
            return types.FunctionResponse(
                id=function_call.id,
                name=name,
                response={"error": f"User permission '{capability}' has not been granted. Ask the user to enable it in REPLIK MARK permissions."},
            )
        if _live is not None and _live._plugin_registry.has(name) and not _current_permissions().get("plugins", False):
            from google.genai import types
            EVENTS.publish({"type": "permission_required", "permission": "plugins", "tool": name})
            return types.FunctionResponse(
                id=function_call.id,
                name=name,
                response={"error": "User has not enabled MARK plugins in REPLIK permissions."},
            )
        return await original_execute(function_call)

    live._execute_tool = guarded_execute

    original_plugin_tool = live._run_tool_for_plugin

    def guarded_plugin_tool(name, parameters):
        capability = _permission_for_tool(str(name), parameters if isinstance(parameters, dict) else {})
        permissions = _current_permissions()
        if capability and not permissions.get(capability, False):
            EVENTS.publish({"type": "permission_required", "permission": capability, "tool": str(name)})
            raise PermissionError(f"مجوز «{_CAPABILITY_INFO[capability][0]}» فعال نشده است.")
        if live._plugin_registry.has(name) and not permissions.get("plugins", False):
            EVENTS.publish({"type": "permission_required", "permission": "plugins", "tool": str(name)})
            raise PermissionError("مجوز افزونه‌ها فعال نشده است.")
        return original_plugin_tool(name, parameters)

    live._run_tool_for_plugin = guarded_plugin_tool
    # JarvisLive assigned the original bound method to HeadlessUI during
    # construction. Replace that reference as well so nested plugin plans cannot
    # bypass the same capability checks used by direct model tool calls.
    live.ui.run_tool = guarded_plugin_tool



@router.post("/voice/start")
async def voice_start(x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN")):
    global _live, _live_ui, _voice_task
    _auth(x_replik_mark_token)
    cm = _load_config_manager()
    if not cm.is_configured():
        raise HTTPException(status_code=409, detail="ابتدا کلید Gemini را در تنظیمات MARK وارد کن.")
    if not _current_permissions().get("microphone", False):
        raise HTTPException(status_code=403, detail="برای شروع مکالمه زنده، ابتدا مجوز میکروفون را در تب دسترسی‌ها فعال کن.")
    if _voice_task is not None and not _voice_task.done():
        return {"ok": True, "state": "running"}

    main_mod = _load_main_module()
    _live_ui = HeadlessUI()
    _live_ui._win._ready = True
    _live = main_mod.JarvisLive(_live_ui)
    _install_permission_guards(_live)
    _voice_task = asyncio.create_task(_live.run(), name="mark-live-session")
    EVENTS.publish({"type": "state", "state": "CONNECTING"})
    asyncio.create_task(_watch_voice_task(_voice_task))
    return {"ok": True, "state": "starting"}


async def _finalize_live(live):
    """Persist the session summary and stop background routines once.

    The original desktop app calls finish() from its Qt thread. REPLIK has no
    Qt thread, so it awaits the same wrap-up coroutine on this event loop.
    """
    if live is None or getattr(live, "_replik_finalize_started", False):
        return
    live._replik_finalize_started = True
    try:
        pending = tuple(getattr(live, "__dict__", {}).get("_bg_tasks", set()))
        if pending:
            try:
                await asyncio.wait_for(
                    asyncio.gather(*pending, return_exceptions=True), timeout=2
                )
            except asyncio.TimeoutError:
                EVENTS.publish({"type": "log", "text": "MARK: برخی کارهای پس‌زمینه در زمان بسته‌شدن کامل نشدند."})
        await asyncio.wait_for(live._wrap_up(), timeout=13)
    except Exception as exc:
        EVENTS.publish({"type": "log", "text": f"MARK: ذخیره خلاصه نشست کامل نشد: {str(exc)[:220]}"})
    try:
        live._stop_engines()
    except Exception as exc:
        EVENTS.publish({"type": "log", "text": f"MARK: توقف کارهای پس‌زمینه کامل نشد: {str(exc)[:220]}"})


async def _watch_voice_task(task: asyncio.Task):
    global _live, _live_ui
    try:
        await task
    except asyncio.CancelledError:
        pass
    except Exception as exc:
        EVENTS.publish({"type": "error", "message": str(exc)[:400]})
    finally:
        if task is _voice_task:
            EVENTS.publish({"type": "state", "state": "STOPPED"})
            if task.done():
                await _finalize_live(_live)


@router.post("/voice/stop")
async def voice_stop(x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN")):
    global _live, _live_ui, _voice_task
    _auth(x_replik_mark_token)
    task, live = _voice_task, _live
    if task is not None and not task.done():
        task.cancel()
        try:
            await asyncio.wait_for(task, timeout=12)
        except (asyncio.CancelledError, asyncio.TimeoutError):
            pass
    await _finalize_live(live)
    _voice_task = None
    _live = None
    _live_ui = None
    EVENTS.publish({"type": "state", "state": "STOPPED"})
    return {"ok": True, "state": "stopped"}


@router.post("/voice/mute")
async def voice_mute(
    payload: dict = Body(...),
    x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN"),
):
    _auth(x_replik_mark_token)
    if _live_ui is None:
        raise HTTPException(status_code=409, detail="مکالمه زنده فعال نیست.")
    muted = payload.get("muted")
    if not isinstance(muted, bool):
        raise HTTPException(status_code=400, detail="وضعیت میکروفون معتبر نیست.")
    _live_ui.muted = muted
    return {"ok": True, "muted": muted}


@router.post("/media/state")
async def media_state(
    payload: dict = Body(...),
    x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN"),
):
    _auth(x_replik_mark_token)
    if _live_ui is None:
        raise HTTPException(status_code=409, detail="پخش‌کننده MARK فعال نیست.")
    return _live_ui.update_video_state(payload)


@router.post("/chat")
async def chat_send(
    payload: dict = Body(...),
    x_replik_mark_token: str | None = Header(default=None, alias="X-REPLIK-MARK-TOKEN"),
):
    _auth(x_replik_mark_token)
    text = str(payload.get("text") or "").strip()
    if not text or len(text) > 12000:
        raise HTTPException(status_code=400, detail="متن پیام خالی یا بیش از حد طولانی است.")
    if _live is None or _voice_state() != "running" or _live.session is None:
        raise HTTPException(status_code=409, detail="ابتدا مکالمه زنده MARK را فعال کن.")
    _live._on_text_command(text)
    return {"ok": True}


@app.websocket("/api/events")
async def websocket_events(websocket: WebSocket):
    _auth(websocket.query_params.get("token"))
    await websocket.accept()
    queue = EVENTS.subscribe()
    try:
        while True:
            try:
                event = await asyncio.wait_for(queue.get(), timeout=25)
            except asyncio.TimeoutError:
                event = {"type": "heartbeat", "time": time.time()}
            await websocket.send_json(event)
    except WebSocketDisconnect:
        pass
    finally:
        EVENTS.unsubscribe(queue)


app.include_router(router)


def main():
    if not TOKEN:
        raise SystemExit("REPLIK_MARK_TOKEN was not provided.")
    uvicorn.run(app, host="127.0.0.1", port=PORT, log_level="warning", access_log=False)


if __name__ == "__main__":
    main()
