(() => {
"use strict";
if (window.__REPLIK_ORBIT_LIVE__) return;
window.__REPLIK_ORBIT_LIVE__ = true;
const $ = id => document.getElementById(id);
const api = () => window.REPLIK_ORBIT;
let active = false, recognition = null, listening = false;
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
    $("orbitLiveListen").disabled = !active || !(window.SpeechRecognition || window.webkitSpeechRecognition);
    $("orbitLiveListen").textContent = listening ? "توقف شنیدن" : "شروع شنیدن";
    $("orbitLiveApps").disabled = !active; $("orbitLiveBrowser").disabled = !active;
    $("orbitLiveStop").disabled = !active && !s.enabled;
    if (!active) message("برای شروع، ORBIT را روشن کن.");
    else message(s.pointer_control ? "آماده‌ام. نشانگر ORBIT فعال است؛ با حرکت موس، کنترل فوراً به تو برمی‌گردد." : "آماده‌ام. نشست فعال است؛ مجوز نشانگر موس هنوز خاموش است.");
  } catch(e) { message("ارتباط با ORBIT برقرار نشد: " + (e.message || e)); }
}
function open() { panel().hidden = false; refresh(); }
function stopListening() {
  listening = false;
  if (recognition) { try { recognition.stop(); } catch (_) {} recognition = null; }
  if ($("orbitLiveListen")) $("orbitLiveListen").textContent = "شروع شنیدن";
}
function listen() {
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) { message("تشخیص گفتار در این نسخه از WebView پشتیبانی نمی‌شود؛ از کادر چت استفاده کن."); return; }
  if (listening) { stopListening(); message("شنیدن متوقف شد.", "ready"); return; }
  recognition = new Speech(); recognition.lang = "fa-IR"; recognition.continuous = true; recognition.interimResults = false;
  recognition.onstart = () => { listening = true; $("orbitLiveListen").textContent = "توقف شنیدن"; message("دارم گوش می‌دهم. فرمانت را بگو تا REPLIK تحلیلش کند.", "listening"); };
  recognition.onresult = event => {
    for (let i=event.resultIndex;i<event.results.length;i++) {
      if (!event.results[i].isFinal) continue;
      const transcript = event.results[i][0]?.transcript?.trim(); if (!transcript) continue;
      const input = $("composerInput"), send = $("sendBtn");
      if (!input || !send) { message("کادر گفت‌وگو پیدا نشد؛ متن تشخیص داده شد اما ارسال نشد."); continue; }
      input.value = transcript; input.dispatchEvent(new Event("input",{bubbles:true}));
      message("فرمان دریافت شد: «" + transcript + "»؛ برای تحلیل ارسال شد.", "ready"); send.click();
    }
  };
  recognition.onerror = event => { message("خطای میکروفون: " + (event.error || "unknown")); if (["not-allowed","service-not-allowed"].includes(event.error)) stopListening(); };
  recognition.onend = () => { if (listening && active) { try { recognition && recognition.start(); } catch (_) { stopListening(); } } };
  try { recognition.start(); } catch(e) { message("شروع شنیدن ناموفق بود: " + (e.message || e)); }
}
async function start() {
  $("orbitLiveStart").disabled = true;
  try {
    await api().startSession(); active = true;
    message("آماده‌ام. نشست ORBIT روشن شد.");
    if (confirm("آیا اجازه می‌دهی نشانگر ORBIT روی دسکتاپ ظاهر شود و کنترل موس فقط با فرمان مجاز انجام شود؟ حرکت موس تو فوراً کنترل را پس می‌گیرد.")) {
      await api().setPermission("pointer_control", true);
      message("آماده‌ام. نشانگر ORBIT فعال شد. حالا می‌توانی شنیدن فرمان صوتی را شروع کنی.");
    } else message("نشست روشن است؛ مجوز موس خاموش ماند. می‌توانی فرمان صوتی را فقط برای تحلیل بگویی.");
  } catch(e) { message("فعال‌سازی ناموفق بود: " + (e.message || e)); }
  await refresh();
}
async function permission(name, prompt) {
  try { const s=await api().getStatus(); if (!s[name] && !confirm(prompt)) return; await api().setPermission(name,!s[name]); await refresh(); }
  catch(e) { message("تغییر دسترسی ناموفق بود: " + (e.message || e)); }
}
async function stop() {
  stopListening();
  try { await api().stopAll(); active=false; message("ORBIT کاملاً متوقف شد و همه مجوزها خاموش شدند."); }
  catch(e) { message("توقف ناموفق بود: " + (e.message || e)); }
  await refresh();
}
document.addEventListener("click", e => {
  const trigger=e.target.closest("#skydiveBtn"), stopBtn=e.target.closest("#skydiveStopBtn");
  if(trigger){e.preventDefault();e.stopImmediatePropagation();open();}
  else if(stopBtn){e.preventDefault();e.stopImmediatePropagation();stop();}
},true);
document.addEventListener("keydown", e => { if(e.ctrlKey && e.code==="Space"){e.preventDefault();e.stopImmediatePropagation();open();}},true);
document.addEventListener("click", e => {
  const b=e.target.closest("#orbitLiveStart,#orbitLiveListen,#orbitLiveApps,#orbitLiveBrowser,#orbitLiveStop,#orbitLiveClose");
  if(!b)return; e.preventDefault();
  if(b.id==="orbitLiveStart")start();
  else if(b.id==="orbitLiveListen")listen();
  else if(b.id==="orbitLiveApps")permission("app_control","اجازه می‌دهی ORBIT برنامه‌های مجاز ویندوز را باز کند؟");
  else if(b.id==="orbitLiveBrowser")permission("browser_control","اجازه می‌دهی ORBIT در Chrome اختصاصی خود صفحات را بررسی و در کادرها تایپ کند؟ ارسال پیام و ثبت فرم بدون تأیید جداگانه مجاز نیست.");
  else if(b.id==="orbitLiveStop")stop();
  else if(b.id==="orbitLiveClose"){$("orbitLivePanel").hidden=true;stopListening();}
});
window.addEventListener("beforeunload",stopListening);
})();