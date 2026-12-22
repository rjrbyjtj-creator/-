(() => {
"use strict";
if (window.__REPLIK_ORBIT_LIVE__) return;
window.__REPLIK_ORBIT_LIVE__ = true;
const $ = id => document.getElementById(id);
const api = () => window.REPLIK_ORBIT;
let active = false, recognition = null, listening = false, recorder = null, recorderStream = null, recorderChunks = [], discardRecording = false;
function panel() {
  if ($("orbitLivePanel")) return $("orbitLivePanel");
  const style = document.createElement("style");
  style.textContent = '#orbitLivePanel{position:fixed;z-index:99990;top:68px;right:22px;width:min(360px,calc(100vw - 32px));padding:16px;border:1px solid rgba(145,170,205,.28);border-radius:18px;background:rgba(18,22,30,.97);color:#f5f7fb;box-shadow:0 18px 55px rgba(0,0,0,.42);font:13px/1.65 Tahoma,sans-serif;backdrop-filter:blur(18px)}#orbitLivePanel[hidden]{display:none!important}#orbitLivePanel .ol-head{display:flex;align-items:center;gap:10px;margin-bottom:10px}#orbitLivePanel .ol-dot{width:9px;height:9px;border-radius:50%;background:#8a93a3}#orbitLivePanel[data-state=ready] .ol-dot{background:#45d49a}#orbitLivePanel[data-state=listening] .ol-dot{background:#58a6ff}#orbitLivePanel .ol-title{font-weight:700;font-size:14px}#orbitLivePanel .ol-sub{color:#aeb8c8;font-size:12px}#orbitLivePanel .ol-message{margin:12px 0;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.055);min-height:42px}#orbitLivePanel .ol-actions{display:flex;flex-wrap:wrap;gap:8px}#orbitLivePanel button{border:1px solid rgba(170,190,220,.22);border-radius:10px;padding:8px 11px;background:#252d3b;color:#f7f9fc;font:inherit;cursor:pointer}#orbitLivePanel button.primary{background:#e8edf6;color:#151a22;font-weight:700}#orbitLivePanel button.danger{background:#542c35}#orbitLivePanel button:disabled{opacity:.45;cursor:not-allowed}#orbitLivePanel .ol-foot{margin-top:10px;color:#9ca9bb;font-size:11px}';
  document.head.appendChild(style);
  const p = document.createElement("section");
  p.id = "orbitLivePanel"; p.hidden = true; p.dataset.state = "off";
  p.setAttribute("role","dialog"); p.setAttribute("aria-label","کنترل زنده ORBIT");
  p.innerHTML = '<div class="ol-head"><span class="ol-dot"></span><div><div class="ol-title">ORBIT</div><div class="ol-sub" id="orbitLiveStatus">غیرفعال</div></div><button id="orbitLiveClose" type="button" style="margin-right:auto">بستن</button></div><div class="ol-message" id="orbitLiveMessage">برای شروع، ORBIT را روشن کن.</div><div class="ol-actions"><button id="orbitLiveStart" class="primary" type="button">روشن‌کردن ORBIT</button><button id="orbitLiveListen" type="button" disabled>شروع شنیدن</button><button id="orbitLiveApps" type="button" disabled>اجازه اجرای برنامه</button><button id="orbitLiveBrowser" type="button" disabled>اجازه کنترل Chrome</button><button id="orbitLiveStop" class="danger" type="button" disabled>توقف کامل</button></div><div class="ol-foot">فرمان صوتی برای تحلیل به چت فرستاده می‌شود؛ اقدامات پیشنهادی پیش از اجرا برای تأیید نمایش داده می‌شوند.</div>';
  document.body.appendChild(p); return p;
}
function message(msg, state) {
  const p = panel(); p.dataset.state = state || (active ? "ready" : "off");
  $("orbitLiveMessage").textContent = msg;
  $("orbitLiveStatus").textContent = p.dataset.state === "listening" ? "در حال شنیدن" : p.dataset.state === "ready" ? "آماده‌ام" : "غیرفعال";
}
async function refresh() {
  panel();
  if (!api()) { message("پل ارتباطی نسخه دسکتاپ در دسترس نیست."); $("orbitLiveStart").disabled = true; return; }
  try {
    const s = await api().getStatus(); active = !!s.session_active;
    $("orbitLiveStart").disabled = active;
    $("orbitLiveListen").disabled = !active;
    $("orbitLiveListen").textContent = listening ? "توقف شنیدن" : "شروع شنیدن";
    $("orbitLiveApps").disabled = !active; $("orbitLiveBrowser").disabled = !active;
    $("orbitLiveStop").disabled = !active && !s.enabled;
    if (!active) message("برای شروع، ORBIT را روشن کن.");
    else message(s.pointer_control ? "آماده‌ام. نشانگر ORBIT فعال است؛ با حرکت موس، کنترل فوراً به تو برمی‌گردد." : "آماده‌ام. نشست فعال است؛ مجوز نشانگر موس هنوز خاموش است.");
  } catch(e) { message("ارتباط با ORBIT برقرار نشد: " + (e.message || e)); }
}
async function open() {
  panel().hidden = false;
  if (!api()) { await refresh(); return; }
  try {
    const status = await api().getStatus();
    if (!status.session_active) {
      message("در حال اتصال به موتور دسکتاپ ORBIT…", "ready");
      await api().startSession();
    }
    await refresh();
  } catch (error) {
    message("اتصال به موتور ORBIT برقرار نشد: " + (error?.message || error));
  }
}
function submitTranscript(transcript) {
  const input = $("composerInput"), send = $("sendBtn");
  if (!input || !send) { message("کادر گفت‌وگو پیدا نشد؛ متن تشخیص داده شد اما ارسال نشد."); return; }
  input.value = transcript; input.dispatchEvent(new Event("input", { bubbles: true }));
  message("فرمان دریافت شد: «" + transcript + "»؛ برای تحلیل ارسال شد.", "ready");
  send.click();
}
async function transcribeRecording(blob) {
  if (!blob || blob.size < 1024) { message("صدای ضبط‌شده خیلی کوتاه یا خالی بود."); return; }
  try {
    if (typeof API_BASE_URL === "undefined" || typeof Auth === "undefined" || !Auth.get()) throw new Error("برای تبدیل صدا ابتدا وارد حساب REPLIK شو.");
    const mimeType = (blob.type || "audio/webm").split(";")[0];
    const response = await fetch(API_BASE_URL + "/ai/transcribe", {
      method: "POST",
      headers: { ...Auth.headers(), "Content-Type": mimeType },
      body: blob
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok || typeof data.text !== "string") throw new Error(data.message || "تبدیل گفتار به متن انجام نشد.");
    submitTranscript(data.text.trim());
  } catch (error) {
    message("تبدیل صدا ناموفق بود: " + (error?.message || error), "ready");
  }
}
function stopListening(discard = false) {
  listening = false;
  if (recognition) {
    const current = recognition;
    recognition = null;
    try { current.stop(); } catch (_) {}
  }
  if (recorder && recorder.state !== "inactive") {
    discardRecording = Boolean(discard);
    try { recorder.stop(); } catch (_) {}
    return;
  }
  if (recorderStream) recorderStream.getTracks().forEach(track => { try { track.stop(); } catch (_) {} });
  recorderStream = null;
  if ($("orbitLiveListen")) $("orbitLiveListen").textContent = "شروع شنیدن";
}
async function startRecorderFallback(stream = null) {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    if (stream) stream.getTracks().forEach(track => { try { track.stop(); } catch (_) {} });
    recorderStream = null;
    message("ضبط صوت در این نسخه در دسترس نیست؛ از کادر چت استفاده کن.");
    return;
  }
  try {
    const activeStream = stream || await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    recorderStream = activeStream; recorderChunks = []; discardRecording = false;
    const preferred = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"].find(type => MediaRecorder.isTypeSupported?.(type));
    recorder = preferred ? new MediaRecorder(activeStream, { mimeType: preferred }) : new MediaRecorder(activeStream);
    recorder.ondataavailable = event => { if (event.data?.size) recorderChunks.push(event.data); };
    recorder.onerror = event => { discardRecording = true; message("خطای ضبط میکروفون: " + (event.error?.message || "unknown")); };
    recorder.onstop = () => {
      const current = recorder;
      const blob = new Blob(recorderChunks, { type: current?.mimeType || "audio/webm" });
      const discard = discardRecording;
      recorder = null; recorderChunks = []; listening = false;
      if (recorderStream) recorderStream.getTracks().forEach(track => { try { track.stop(); } catch (_) {} });
      recorderStream = null;
      if ($("orbitLiveListen")) $("orbitLiveListen").textContent = "شروع شنیدن";
      if (discard) message("ضبط صدا لغو شد.", "ready");
      else { message("صدا دریافت شد؛ در حال تبدیل گفتار به متن…", "ready"); transcribeRecording(blob); }
    };
    recorder.start(250);
    listening = true;
    $("orbitLiveListen").textContent = "پایان و تحلیل";
    message("در حال ضبط فرمان فارسی هستم. پس از گفتن فرمان، «پایان و تحلیل» را بزن.", "listening");
  } catch (error) {
    listening = false;
    if (recorderStream) recorderStream.getTracks().forEach(track => { try { track.stop(); } catch (_) {} });
    else if (stream) stream.getTracks().forEach(track => { try { track.stop(); } catch (_) {} });
    recorderStream = null; recorder = null;
    message("دسترسی به میکروفون ممکن نشد: " + (error?.message || error));
  }
}
async function listen() {
  if (listening) {
    if (recorder) { stopListening(false); message("ضبط پایان یافت؛ در حال تبدیل صدا…", "ready"); }
    else { stopListening(); message("شنیدن متوقف شد.", "ready"); }
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    message("دسترسی میکروفون در محیط فعلی در دسترس نیست. مجوز Microphone ویندوز را بررسی کن.");
    return;
  }
  let stream;
  try {
    // Request microphone permission directly from the user's button click.
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    recorderStream = stream;
  } catch (error) {
    message("دسترسی به میکروفون ممکن نشد: " + (error?.message || error) + "؛ مجوز Microphone ویندوز را بررسی کن.");
    return;
  }
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) { await startRecorderFallback(stream); return; }
  recognition = new Speech(); recognition.lang = "fa-IR"; recognition.continuous = true; recognition.interimResults = false;
  recognition.onstart = () => { listening = true; $("orbitLiveListen").textContent = "توقف شنیدن"; message("دارم گوش می‌دهم. فرمانت را بگو تا REPLIK تحلیلش کند.", "listening"); };
  recognition.onresult = event => {
    for (let i=event.resultIndex;i<event.results.length;i++) {
      if (!event.results[i].isFinal) continue;
      const transcript = event.results[i][0]?.transcript?.trim(); if (!transcript) continue;
      submitTranscript(transcript);
    }
  };
  recognition.onerror = event => {
    const activeStream = recorderStream;
    recognition = null; listening = false;
    if (activeStream?.getAudioTracks().some(track => track.readyState === "live") && window.MediaRecorder) {
      message("تشخیص مستقیم گفتار در دسترس نبود؛ ضبط صدا را جایگزین می‌کنم…", "ready");
      startRecorderFallback(activeStream);
    } else {
      stopListening();
      message("خطای میکروفون: " + (event.error || "unknown") + "؛ مجوز Microphone ویندوز را بررسی کن.");
    }
  };
  recognition.onend = () => {
    if (listening && active && recognition) { try { recognition.start(); } catch (_) { stopListening(); } }
  };
  try { recognition.start(); }
  catch (error) {
    recognition = null;
    await startRecorderFallback(stream);
  }
}
async function start() {
  $("orbitLiveStart").disabled = true;
  try {
    await api().startSession(); active = true;
    message("آماده‌ام. نشست ORBIT روشن شد.");
    message("اتصال به موتور دسکتاپ برقرار شد. هیچ مجوزی خودکار فعال نشده؛ می‌توانی شنیدن صدا را جداگانه شروع کنی.");
  } catch(e) { message("فعال‌سازی ناموفق بود: " + (e.message || e)); }
  await refresh();
}
async function permission(name, prompt) {
  try { const s=await api().getStatus(); if (!s[name] && !confirm(prompt)) return; await api().setPermission(name,!s[name]); await refresh(); }
  catch(e) { message("تغییر دسترسی ناموفق بود: " + (e.message || e)); }
}
async function stop() {
  stopListening(true);
  try { await api().stopAll(); active=false; message("ORBIT کاملاً متوقف شد و همه مجوزها خاموش شدند."); }
  catch(e) { message("توقف ناموفق بود: " + (e.message || e)); }
  await refresh();
}
document.addEventListener("click", e => {
  const trigger=e.target.closest("#skydiveBtn"), stopBtn=e.target.closest("#skydiveStopBtn");
  // Open the live panel but allow the workspace handler to keep its HUD in sync.
  if(trigger) { e.preventDefault(); e.stopImmediatePropagation(); open(); }
  else if(stopBtn) { e.preventDefault(); e.stopImmediatePropagation(); stop(); }
},true);
document.addEventListener("keydown", e => {
  if(e.ctrlKey && e.code==="Space") { e.preventDefault(); e.stopImmediatePropagation(); open(); }
},true);
document.addEventListener("click", e => {
  const b=e.target.closest("#orbitLiveStart,#orbitLiveListen,#orbitLiveApps,#orbitLiveBrowser,#orbitLiveStop,#orbitLiveClose");
  if(!b)return; e.preventDefault();
  if(b.id==="orbitLiveStart")start();
  else if(b.id==="orbitLiveListen")listen();
  else if(b.id==="orbitLiveApps")permission("app_control","اجازه می‌دهی ORBIT برنامه‌های مجاز ویندوز را باز کند؟");
  else if(b.id==="orbitLiveBrowser")permission("browser_control","اجازه می‌دهی ORBIT در Chrome اختصاصی خود صفحات را بررسی و در کادرها تایپ کند؟ ارسال پیام و ثبت فرم بدون تأیید جداگانه مجاز نیست.");
  else if(b.id==="orbitLiveStop")stop();
  else if(b.id==="orbitLiveClose"){$("orbitLivePanel").hidden=true;stopListening(true);}
});
window.addEventListener("beforeunload",() => stopListening(true));
})();