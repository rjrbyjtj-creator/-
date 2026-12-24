import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { brotliDecompressSync } from "node:zlib";
import { injectDesktopScripts } from "./desktop-script-injection.mjs";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "frontend-source");
const dist = path.join(root, "dist");
const updaterSource = path.join(root, "desktop", "desktop-updater.js");
const orbitBridgeSource = path.join(root, "desktop", "orbit-bridge.js");
const markEmbeddedSource = path.join(root, "desktop", "mark-embedded.js");

try { await readdir(source); } catch {
  throw new Error("پوشه frontend-source پیدا نشد. مخزن رابط کاربری REPLIK را در این مسیر دریافت کنید.");
}

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await cp(source, dist, {
  recursive: true,
  filter: (entry) => {
    const parts = path.relative(source, entry).split(path.sep);
    return !parts.includes(".git") && !parts.includes(".github") &&
      !parts.includes("design-source-pages") &&
      !parts.some((part) => part.endsWith(".backup-20261116"));
  },
});

const buttonMotionStyles = `<style id="replik-button-motion">
:where(button,input[type="button"],input[type="submit"],input[type="reset"],[role="button"],.btn,.button,a.button){
 transition:transform .18s cubic-bezier(.2,.75,.25,1),box-shadow .18s ease,background-color .18s ease,border-color .18s ease,color .18s ease,filter .18s ease;
 -webkit-tap-highlight-color:transparent;
}
:where(button,input[type="button"],input[type="submit"],input[type="reset"],[role="button"],.btn,.button,a.button):not(:disabled):not([aria-disabled="true"]){cursor:pointer}
@media(hover:hover) and (pointer:fine){
 :where(button,input[type="button"],input[type="submit"],input[type="reset"],[role="button"],.btn,.button,a.button):not(:disabled):not([aria-disabled="true"]):hover{transform:translateY(-2px);filter:brightness(1.045);box-shadow:0 5px 16px rgba(0,0,0,.12)}
}
:where(button,input[type="button"],input[type="submit"],input[type="reset"],[role="button"],.btn,.button,a.button):not(:disabled):not([aria-disabled="true"]):active{transform:translateY(0) scale(.975);filter:brightness(.98);box-shadow:none;transition-duration:.08s}
:where(button,input[type="button"],input[type="submit"],input[type="reset"],[role="button"],.btn,.button,a.button):focus-visible{outline:2px solid var(--accent-blue,#6b9cff);outline-offset:3px}
:where(button,input[type="button"],input[type="submit"],input[type="reset"],[role="button"],.btn,.button,a.button):disabled,
:where(button,input[type="button"],input[type="submit"],input[type="reset"],[role="button"],.btn,.button,a.button)[aria-disabled="true"]{cursor:not-allowed}
@media(hover:none),(pointer:coarse){
 :where(button,input[type="button"],input[type="submit"],input[type="reset"],[role="button"],.btn,.button,a.button):active{transform:scale(.975)}
}
@media(prefers-reduced-motion:reduce){
 :where(button,input[type="button"],input[type="submit"],input[type="reset"],[role="button"],.btn,.button,a.button){transition:none!important;animation:none!important;transform:none!important}
}
</style>`;
const composerBehaviorStyles = `<style id="replik-composer-bidi-autogrow">
/* Keep mixed Persian/English typing in natural bidirectional order. */
#composerInput.composer-input{
  direction:auto;
  unicode-bidi:plaintext;
  text-align:start;
  overflow-wrap:anywhere;
  max-height:min(240px,32vh);
  overflow-y:auto;
  scrollbar-width:thin;
}
#composerInput.composer-input:focus{unicode-bidi:plaintext}
</style>`;
const textExtensions = new Set([".html", ".js", ".css", ".json", ".xml", ".txt", ".svg", ".webmanifest"]);
async function rewriteDirectory(directory) {
  for (const item of await readdir(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, item.name);
    if (item.isDirectory()) { await rewriteDirectory(fullPath); continue; }
    if (!textExtensions.has(path.extname(item.name).toLowerCase())) continue;
    let content = await readFile(fullPath, "utf8");
    content = content.replaceAll("https://rjrbyjtj-creator.github.io/Madar-F", "")
      .replaceAll("/Madar-F/", "/")
      .replaceAll("madar-railway-production.up.railway.app", "madar-railway-production-04ec2fc5.up.railway.app");
    if (item.name === "auth.js" && fullPath.endsWith(path.join("js", "auth.js"))) {
      content = content.replace(/const LOGIN_PAGE\s*=\s*[\"'][^\"']*[\"'];/, 'const LOGIN_PAGE = "/auth.html";');
    }
    if (item.name.endsWith(".html")) {
      if (/<\/head>/i.test(content) && !content.includes('replik-button-motion')) {
        content = content.replace(/<\/head>/i, buttonMotionStyles + "</head>");
      }
      // Register the bridge before deferred application scripts.
      content = injectDesktopScripts(content);
    }
    await writeFile(fullPath, content, "utf8");
  }
}

await rewriteDirectory(dist);

const launcher = [
  "<!doctype html>",
  '<html lang="fa" dir="rtl"><head>',
  '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
  '<meta name="theme-color" content="#141416"><title>REPLIK Desktop</title>',
  '<style>html,body{margin:0;min-height:100%;background:#141416;color:#f8fafc;font-family:Tahoma,sans-serif}body{display:grid;place-items:center;min-height:100vh}.loading{opacity:.8;font-size:14px}</style>',
  "</head><body><div class=\"loading\">در حال راه‌اندازی REPLIK…</div>",
  '<script>location.replace("/auth.html");</script></body></html>',
].join("\n");
await writeFile(path.join(dist, "index.html"), launcher, "utf8");
await writeFile(path.join(dist, "desktop-updater.js"), await readFile(updaterSource, "utf8"), "utf8");
await writeFile(path.join(dist, "orbit-bridge.js"), await readFile(orbitBridgeSource, "utf8"), "utf8");
await writeFile(path.join(dist, "mark-embedded.js"), await readFile(markEmbeddedSource, "utf8"), "utf8");
await cp(path.join(root, "desktop", "orbit-audio-worklet.js"), path.join(dist, "orbit-audio-worklet.js"));
await cp(path.join(root, "desktop", "orbit-overlay.html"), path.join(dist, "orbit-overlay.html"));

// Bundle the supplied workspace design and the user-provided local brand assets.
const windowsWorkspaceDist = path.join(dist, "desktop", "workspace");
await mkdir(windowsWorkspaceDist, { recursive: true });
await cp(path.join(root, "desktop", "workspace"), windowsWorkspaceDist, { recursive: true });
const windowsWorkspaceHtml = path.join(windowsWorkspaceDist, "replik_workspace.html");
const userAssetDir = path.join(root, "assets", "orbit-user-assets");
await cp(path.join(userAssetDir, "لوگوی ابری شیشه_ای با دکمه پخش.png"), path.join(windowsWorkspaceDist, "skydive-logo.png"));
// ORBIT pointer glyph is an inline 16×22 SVG matching the Windows arrow cursor.
const runtimeScriptPath = path.join(root, "desktop", "workspace", "replik_runtime.js");
const runtimeScript = await readFile(runtimeScriptPath, "utf8");
if (!runtimeScript.trim()) throw new Error("REPLIK/ORBIT runtime script is empty.");

const designParts = await Promise.all(
  Array.from({ length: 6 }, (_, index) =>
    readFile(path.join(root, "assets", "replik-chat-design", `design.br.part${String(index + 1).padStart(2, "0")}`))
  )
);
const submittedDesign = brotliDecompressSync(Buffer.concat(designParts)).toString("utf8");
let windowsWorkspaceContent = submittedDesign;
if (/<\/head>/i.test(windowsWorkspaceContent) && !windowsWorkspaceContent.includes('replik-composer-bidi-autogrow')) {
  windowsWorkspaceContent = windowsWorkspaceContent.replace(/<\/head>/i, composerBehaviorStyles + "</head>");
}
windowsWorkspaceContent = windowsWorkspaceContent.replace(
  /(<textarea\b(?=[^>]*\bid=["']composerInput["'])[^>]*)(>)/i,
  (full, opening, close) => /\bdir=/.test(opening) ? opening + close : opening + ' dir="auto"' + close
);
// Apply composer auto-growth independently of the source design's internal handler.
const composerAutoGrowScript = `<script id="replik-composer-autogrow">
(() => {
  const init = () => {
    const textarea = document.getElementById('composerInput');
    if (!textarea || textarea.dataset.replikAutogrow === 'true') return;
    textarea.dataset.replikAutogrow = 'true';
    const resize = () => {
      const maxHeight = Math.min(240, Math.max(120, Math.round(window.innerHeight * 0.32)));
      textarea.style.height = 'auto';
      const contentHeight = textarea.scrollHeight;
      textarea.style.height = Math.min(contentHeight, maxHeight) + 'px';
      textarea.style.overflowY = contentHeight > maxHeight ? 'auto' : 'hidden';
    };
    textarea.addEventListener('input', resize);
    window.addEventListener('resize', resize);
    resize();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
</script>`;
if (!windowsWorkspaceContent.includes('id="replik-composer-autogrow"')) {
  if (!/<\/body>/i.test(windowsWorkspaceContent)) {
    throw new Error("Could not find the workspace body insertion point for composer auto-growth.");
  }
  windowsWorkspaceContent = windowsWorkspaceContent.replace(/<\/body>/i, composerAutoGrowScript + "</body>");
}

const messageToolbarStyles = `<style id="replik-chat-message-actions">
.msg-user-wrap{align-self:flex-end;display:flex;flex-direction:column;gap:5px;width:fit-content;max-width:80%}
.msg-user-wrap .msg-user{align-self:stretch;max-width:none}
.msg-user-wrap .msg-actions{justify-content:flex-end}
.msg-actions{flex-wrap:wrap}
.replik-ai-status-frame{display:block;width:250px;height:30px;border:0;overflow:hidden;background:transparent}
.msg-pending .msg-body{min-height:30px;justify-content:center}
</style>`;
if (!windowsWorkspaceContent.includes('replik-chat-message-actions')) {
  windowsWorkspaceContent = windowsWorkspaceContent.replace('</head>', messageToolbarStyles + '</head>');
}
const replikChatRuntimePatch = `
function createReplikPendingStatus(initialStage) {
  const node = document.createElement('div');
  node.className = 'msg-assistant msg-pending';
  const avatar = document.createElement('div');
  avatar.className = 'msg-avatar';
  avatar.innerHTML = replikAvatarHtml;
  const body = document.createElement('div');
  body.className = 'msg-body';
  const frame = document.createElement('iframe');
  frame.className = 'replik-ai-status-frame';
  frame.title = 'AI processing status';
  frame.src = './ai-status-indicator.html';
  let currentStage = initialStage || 'think';
  const sendStage = () => { if (frame.contentWindow) frame.contentWindow.postMessage({ type: 'replik-ai-status', name: currentStage }, '*'); };
  frame.addEventListener('load', sendStage, { once: true });
  body.appendChild(frame);
  node.append(avatar, body);
  return { node, setStage(name) { currentStage = name; sendStage(); } };
}
function mapReplikJobStage(job) {
  const raw = String(job && (job.stage || job.step || job.phase) || '').toLowerCase();
  if (!raw) return null;
  if (/search|web|browse/.test(raw)) return 'search';
  if (/read|inspect|page/.test(raw)) return 'read';
  if (/file|document/.test(raw)) return 'files';
  if (/code|program/.test(raw)) return 'code';
  if (/execut|run/.test(raw)) return 'run';
  if (/analys|reason/.test(raw)) return 'analyze';
  if (/writ|generat|respond/.test(raw)) return 'write';
  if (/tool|action/.test(raw)) return 'tool';
  if (/translat/.test(raw)) return 'translate';
  if (/memory/.test(raw)) return 'memory';
  if (/image|visual/.test(raw)) return 'image';
  return null;
}
const replikMessageActionsHtml =
  '<div class="msg-actions" dir="ltr">' +
  '<button class="msg-action-btn" type="button" data-msg-act="copy" title="Copy" aria-label="Copy"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button>' +
  '<button class="msg-action-btn" type="button" data-msg-act="download" title="Download" aria-label="Download"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/></svg></button>' +
  '<button class="msg-action-btn" type="button" data-msg-act="like" title="Good response" aria-label="Like"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg></button>' +
  '<button class="msg-action-btn" type="button" data-msg-act="dislike" title="Bad response" aria-label="Dislike"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17"/></svg></button>' +
  '<button class="msg-action-btn" type="button" data-msg-act="regen" title="Regenerate" aria-label="Regenerate"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg></button>' +
  '</div>';
function bindReplikMessageActions(host, originalPrompt) {
  const text = host.querySelector('.msg-reply-text');
  const plain = () => text ? text.textContent : '';
  const copy = host.querySelector('[data-msg-act="copy"]');
  const download = host.querySelector('[data-msg-act="download"]');
  const like = host.querySelector('[data-msg-act="like"]');
  const dislike = host.querySelector('[data-msg-act="dislike"]');
  const regen = host.querySelector('[data-msg-act="regen"]');
  if (copy) copy.addEventListener('click', () => {
    const value = plain();
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(value).then(() => showToast('Copied to clipboard')).catch(() => showToast('Copy failed'));
    else showToast('Clipboard is unavailable');
  });
  if (download) download.addEventListener('click', () => {
    const blob = new Blob([plain()], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'replik-message.txt';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  if (like && dislike) {
    like.addEventListener('click', () => { like.classList.toggle('active'); dislike.classList.remove('active'); });
    dislike.addEventListener('click', () => { dislike.classList.toggle('active'); like.classList.remove('active'); });
  }
  if (regen) regen.addEventListener('click', () => {
    composerInput.value = originalPrompt || plain();
    composerInput.dispatchEvent(new Event('input'));
    sendMessage();
  });
}
function renderReplikMessage(role, text, originalPrompt) {
  const node = document.createElement('div');
  const content = document.createElement('div');
  content.className = 'msg-reply-text';
  content.style.whiteSpace = 'pre-wrap';
  content.textContent = text;
  if (role === 'user') {
    node.className = 'msg-user-wrap';
    const bubble = document.createElement('div');
    bubble.className = 'msg-user';
    bubble.dir = /[\\u0600-\\u06FF]/.test(text) ? 'rtl' : 'auto';
    bubble.appendChild(content);
    node.appendChild(bubble);
    node.insertAdjacentHTML('beforeend', replikMessageActionsHtml);
    bindReplikMessageActions(node, originalPrompt || text);
  } else {
    node.className = 'msg-assistant';
    const avatar = document.createElement('div');
    avatar.className = 'msg-avatar';
    avatar.innerHTML = replikAvatarHtml;
    const body = document.createElement('div');
    body.className = 'msg-body';
    body.dir = /[\\u0600-\\u06FF]/.test(text) ? 'rtl' : 'auto';
    body.appendChild(content);
    body.insertAdjacentHTML('beforeend', replikMessageActionsHtml);
    bindReplikMessageActions(body, originalPrompt || '');
    node.append(avatar, body);
  }
  chatThread.appendChild(node);
  chatThread.scrollTop = chatThread.scrollHeight;
}
`;
const renderAnchor = 'function renderReplikRecents(items) {';
if (!windowsWorkspaceContent.includes(renderAnchor)) throw new Error('Message renderer anchor missing in packaged design.');
windowsWorkspaceContent = windowsWorkspaceContent.replace(renderAnchor, replikChatRuntimePatch + '\n' + renderAnchor);
const orbitPendingAnchor = "const pendingOrbit = document.createElement('div');\n          pendingOrbit.className = 'msg-assistant';\n          pendingOrbit.textContent = 'در حال اجرای فرمان محلی ORBIT…';";
if (!windowsWorkspaceContent.includes(orbitPendingAnchor)) throw new Error('ORBIT pending anchor missing in packaged design.');
windowsWorkspaceContent = windowsWorkspaceContent.replace(orbitPendingAnchor, "const pendingOrbitStatus = createReplikPendingStatus('run');\n          const pendingOrbit = pendingOrbitStatus.node;\n          pendingOrbitStatus.setStage('run');");
const chatPendingAnchor = "const pending = document.createElement('div');\n        pending.className = 'msg-assistant';\n        pending.textContent = 'در حال دریافت پاسخ از REPLIK…';";
if (!windowsWorkspaceContent.includes(chatPendingAnchor)) throw new Error('Chat pending anchor missing in packaged design.');
windowsWorkspaceContent = windowsWorkspaceContent.replace(chatPendingAnchor, "const pendingStatus = createReplikPendingStatus('think');\n        const pending = pendingStatus.node;");
windowsWorkspaceContent = windowsWorkspaceContent.replace(
  "pendingOrbit.remove();",
  "pendingOrbitStatus.setStage('done');\n          await new Promise(resolve => setTimeout(resolve, 650));\n          pendingOrbit.remove();"
);
windowsWorkspaceContent = windowsWorkspaceContent.replace(
  "if (orbitScreenStream) {\n            try { screenFrame = await captureOrbitScreenFrame();",
  "if (orbitScreenStream) {\n            pendingStatus.setStage('analyze');\n            try { screenFrame = await captureOrbitScreenFrame();"
);
windowsWorkspaceContent = windowsWorkspaceContent.replace(
  "orbitActionMode = orbitAppMode || orbitBrowserMode || Boolean(screenFrame && orbitStatus.session_active && orbitStatus.pointer_control);",
  "orbitActionMode = orbitAppMode || orbitBrowserMode || Boolean(screenFrame && orbitStatus.session_active && orbitStatus.pointer_control);\n              if (orbitBrowserMode) pendingStatus.setStage('read'); else if (orbitActionMode) pendingStatus.setStage('tool');"
);
windowsWorkspaceContent = windowsWorkspaceContent.replace(
  "const response = await fetch(base + '/ai/chat', {",
  "pendingStatus.setStage('think');\n          const response = await fetch(base + '/ai/chat', {"
);
windowsWorkspaceContent = windowsWorkspaceContent.replace(
  "if (!jobResponse.ok) throw new Error(job.message || 'وضعیت پاسخ دریافت نشد.');",
  "if (!jobResponse.ok) throw new Error(job.message || 'وضعیت پاسخ دریافت نشد.');\n              const reportedStage = mapReplikJobStage(job);\n              if (reportedStage) pendingStatus.setStage(reportedStage);"
);
windowsWorkspaceContent = windowsWorkspaceContent.replace(
  "renderReplikMessage('assistant', data.reply);",
  "renderReplikMessage('assistant', data.reply, prompt);\n          pendingStatus.setStage('done');\n          await new Promise(resolve => setTimeout(resolve, 650));"
);
windowsWorkspaceContent = windowsWorkspaceContent.replace(
  "pending.remove();\n          renderReplikMessage('assistant', data.reply, prompt);\n          pendingStatus.setStage('done');\n          await new Promise(resolve => setTimeout(resolve, 650));",
  "renderReplikMessage('assistant', data.reply, prompt);\n          pendingStatus.setStage('done');\n          await new Promise(resolve => setTimeout(resolve, 650));\n          pending.remove();"
);
windowsWorkspaceContent = windowsWorkspaceContent.replaceAll(
  "renderReplikMessage('assistant', reply);",
  "renderReplikMessage('assistant', reply, text);"
);
windowsWorkspaceContent = windowsWorkspaceContent.replace(
  "renderReplikMessage('user', text);",
  "renderReplikMessage('user', text, text);"
);
windowsWorkspaceContent = windowsWorkspaceContent.replace(
  "(data.conversation.messages || []).forEach(message => {\n            const role = message.role === 'user' ? 'user' : 'assistant';\n            renderReplikMessage(role, message.content || '');\n            state.messages.push({ role, text: message.content || '' });\n          });",
  "let lastUserPrompt = '';\n          (data.conversation.messages || []).forEach(message => {\n            const role = message.role === 'user' ? 'user' : 'assistant';\n            const messageText = message.content || '';\n            if (role === 'user') lastUserPrompt = messageText;\n            renderReplikMessage(role, messageText, role === 'user' ? messageText : lastUserPrompt);\n            state.messages.push({ role, text: messageText });\n          });"
);


// Keep the packaged desktop HTML in sync with the maintained workspace source.
// The Windows build starts from the compressed submitted design, not the checked-in
// replik_workspace.html, so apply the profile-menu visibility/accessibility fix here too.
const profileMenuStyles = `<style id="replik-profile-menu-fix">
.sidebar-bottom{position:relative!important;z-index:45!important}
.profile-popover{z-index:90!important;overflow-y:auto;overscroll-behavior:contain}
.profile-popover.open{max-height:min(520px,calc(100vh - 120px))!important;opacity:1!important;pointer-events:auto!important;transform:translateY(0)!important}
#openSettingsProfile{position:relative;z-index:46;pointer-events:auto}
</style>`;
const orbitSettingsStyles = `<style id="replik-orbit-settings-styles">
.orbit-settings-card{width:100%;display:flex;flex-direction:column;align-items:stretch;gap:12px;padding:15px;border:1px solid var(--border-subtle);border-radius:14px;background:var(--bg-surface)}
.orbit-settings-card .setting-desc{line-height:1.65;max-width:760px}
.orbit-settings-card .setting-label{font-size:13px;font-weight:650}
.orbit-settings-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;width:100%}
.orbit-settings-actions .connector-btn{min-height:36px;padding:8px 11px;border-radius:9px;text-align:center;white-space:normal}
.orbit-settings-inline{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.orbit-screen-preview{width:100%;max-height:210px;object-fit:contain;background:#08090b;border:1px solid var(--border-subtle);border-radius:10px}
#orbitVoiceWakeBtn[aria-pressed="true"]{border-color:rgba(16,185,129,.5);background:rgba(16,185,129,.13);color:#6ee7b7}
@media(max-width:620px){.orbit-settings-actions{grid-template-columns:1fr}.orbit-settings-card{padding:12px}}
</style>`;
if (/<\/head>/i.test(windowsWorkspaceContent) && !windowsWorkspaceContent.includes('replik-profile-menu-fix')) {
  windowsWorkspaceContent = windowsWorkspaceContent.replace(/<\/head>/i, profileMenuStyles + "</head>");
}
if (/<\/head>/i.test(windowsWorkspaceContent) && !windowsWorkspaceContent.includes('replik-orbit-settings-styles')) {
  windowsWorkspaceContent = windowsWorkspaceContent.replace(/<\/head>/i, orbitSettingsStyles + "</head>");
}
const settingsLayoutStyles = `<style id="replik-settings-claude-layout">
/* Wider, calmer settings workspace inspired by Claude's settings layout. */
#settingsModal.modal-backdrop{padding:24px}
#settingsModal .settings-modal{
  width:min(1160px,calc(100vw - 48px));
  max-width:1160px;
  height:min(740px,calc(100vh - 48px));
  max-height:calc(100vh - 48px);
  border-radius:16px;
  border-color:var(--border-strong);
  box-shadow:0 30px 90px rgba(0,0,0,.42),inset 0 1px 0 rgba(255,255,255,.035)
}
#settingsModal .settings-nav{
  width:248px;
  padding:22px 16px;
  gap:6px;
  background:var(--bg-sidebar);
}
#settingsModal .settings-nav-title{
  padding:5px 12px 14px;
  font-size:11px;
  letter-spacing:.08em;
}
#settingsModal .settings-tab-btn{
  min-height:40px;
  padding:9px 12px;
  border-radius:9px;
  font-size:13px;
  gap:11px;
}
#settingsModal .settings-tab-btn.active{
  background:var(--bg-surface-hover);
  color:var(--text-primary);
  box-shadow:inset 0 0 0 1px var(--border-subtle)
}
#settingsModal .settings-tab-btn.active svg{color:var(--accent-blue)}
#settingsModal .settings-content{min-width:0;background:var(--bg-surface)}
#settingsModal .settings-content-header{
  min-height:68px;
  padding:18px 32px;
}
#settingsModal .settings-content-title{font-size:17px;letter-spacing:-.02em}
#settingsModal .settings-body{
  width:100%;
  max-width:1000px;
  margin:0 auto;
  padding:26px 32px 34px;
  gap:12px;
}
#settingsModal .setting-row{
  min-height:72px;
  padding:16px 18px;
  gap:24px;
  border:1px solid var(--border-subtle);
  border-radius:12px;
  background:rgba(255,255,255,.018);
}
html.light #settingsModal .setting-row{background:#fff}
#settingsModal .setting-row:last-child{border-bottom:1px solid var(--border-subtle)}
#settingsModal .setting-label{font-size:13px;font-weight:600;line-height:1.5}
#settingsModal .setting-desc{max-width:600px;line-height:1.65;margin-top:4px}
#settingsModal .setting-select,
#settingsModal .setting-input,
#settingsModal .setting-textarea{border-radius:9px;min-height:38px}
#settingsModal .color-mode-grid{gap:12px;margin-top:14px}
#settingsModal .color-mode-card{min-height:70px;border-radius:12px;padding:13px 15px}
@media(max-width:760px){
  #settingsModal.modal-backdrop{padding:12px}
  #settingsModal .settings-modal{
    width:calc(100vw - 24px);
    height:calc(100vh - 24px);
    max-height:calc(100vh - 24px);
    flex-direction:column;
    border-radius:14px
  }
  #settingsModal .settings-nav{
    width:100%;
    flex-direction:row;
    flex-wrap:nowrap;
    overflow-x:auto;
    overflow-y:hidden;
    padding:9px 12px;
    gap:6px;
    border-right:0;
    border-bottom:1px solid var(--border-subtle)
  }
  #settingsModal .settings-nav-title{display:none}
  #settingsModal .settings-tab-btn{width:auto;flex:0 0 auto;white-space:nowrap;min-height:36px;padding:8px 10px}
  #settingsModal .settings-content-header{min-height:58px;padding:14px 18px}
  #settingsModal .settings-body{padding:16px 18px 22px;gap:10px}
}
@media(max-width:520px){
  #settingsModal .setting-row{align-items:stretch;flex-direction:column;gap:12px;padding:14px}
  #settingsModal .setting-row> :last-child{width:100%;max-width:none}
  #settingsModal .setting-select,
  #settingsModal .setting-input{width:100%;max-width:none}
  #settingsModal .color-mode-grid{grid-template-columns:1fr}
}
</style>`;
if (/<\/head>/i.test(windowsWorkspaceContent) && !windowsWorkspaceContent.includes('replik-settings-claude-layout')) {
  windowsWorkspaceContent = windowsWorkspaceContent.replace(/<\/head>/i, settingsLayoutStyles + "</head>");
}
if (/<\/head>/i.test(windowsWorkspaceContent) && !windowsWorkspaceContent.includes('replik-button-motion')) {
  windowsWorkspaceContent = windowsWorkspaceContent.replace(/<\/head>/i, buttonMotionStyles + "</head>");
}
const modelDropdownThemeStyles = `<style id="replik-model-dropdown-theme-fix">
#modelDropdown[hidden]{display:none!important}
html.light #modelDropdown{background:#fff!important;color:#111827!important;border-color:#cbd5e1!important;box-shadow:0 14px 36px rgba(15,23,42,.16)!important}
html.light #modelDropdown .popover-item{color:#1f2937!important;background:transparent!important}
html.light #modelDropdown .popover-item:hover,html.light #modelDropdown .popover-item:focus-visible{background:#eff6ff!important;color:#0f172a!important}
html.light #modelDropdown .popover-item-sub{color:#64748b!important}
html.dark #modelDropdown{background:#1d1d20!important;color:#e4e4e7!important;border-color:var(--border-strong)!important}
html.dark #modelDropdown .popover-item{color:#e4e4e7!important}
html.dark #modelDropdown .popover-item:hover,html.dark #modelDropdown .popover-item:focus-visible{background:rgba(255,255,255,.08)!important}
html.dark #modelDropdown .popover-item-sub{color:#a1a1aa!important}
</style>`;
if (/<\/head>/i.test(windowsWorkspaceContent) && !windowsWorkspaceContent.includes('replik-model-dropdown-theme-fix')) {
  windowsWorkspaceContent = windowsWorkspaceContent.replace(/<\/head>/i, modelDropdownThemeStyles + "</head>");
}
const orbitScrollbarStyles = `<style id="replik-orbit-scrollbar-styles">
html, body, *, *::before, *::after {
  scrollbar-width: none !important;
  -ms-overflow-style: none !important;
}
*::-webkit-scrollbar,
*::-webkit-scrollbar-button,
*::-webkit-scrollbar-thumb,
*::-webkit-scrollbar-track {
  display: none !important;
  width: 0 !important;
  height: 0 !important;
  background: transparent !important;
}
</style>`;
if (/<\/head>/i.test(windowsWorkspaceContent) && !windowsWorkspaceContent.includes('replik-orbit-scrollbar-styles')) {
  windowsWorkspaceContent = windowsWorkspaceContent.replace(/<\/head>/i, orbitScrollbarStyles + "</head>");
}
windowsWorkspaceContent = windowsWorkspaceContent.replace(
  /(<button\b[^>]*\bid=["']openSettingsProfile["'][^>]*)(>)/i,
  (full, opening, close) => {
    let updated = opening;
    if (!/\baria-haspopup=/.test(updated)) updated += ' aria-haspopup="true"';
    if (!/\baria-controls=/.test(updated)) updated += ' aria-controls="profileDropdown"';
    if (!/\baria-expanded=/.test(updated)) updated += ' aria-expanded="false"';
    return updated + close;
  }
);
if (!windowsWorkspaceContent.includes("/js/config.js")) {
  windowsWorkspaceContent = windowsWorkspaceContent.replace(
    /<\/head>/i,
    '<script src="/js/config.js"></script>\n<script src="/js/auth.js"></script>\n</head>'
  );
}
// Add the updater section to the submitted design used by the Windows bundle.
if (!windowsWorkspaceContent.includes('data-stab="updates"')) {
  const updatesNavButton = `
        <button class="settings-tab-btn" type="button" data-stab="updates">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 7v5h-5"></path><path d="M4 17v-5h5"></path><path d="M5.6 9a7 7 0 0 1 11.6-2L20 12M4 12l2.8 5a7 7 0 0 0 11.6-2"></path></svg>
          <span>Version &amp; Updates</span>
        </button>`;
  const accountButton = /(<button\b(?=[^>]*data-stab=["']account["'])[\s\S]*?<\/button>)/i;
  if (!accountButton.test(windowsWorkspaceContent)) throw new Error("Could not find settings navigation to add Version & Updates.");
  windowsWorkspaceContent = windowsWorkspaceContent.replace(accountButton, "$1\n" + updatesNavButton);
}
const modelDropdownMarkup = `<div id="modelDropdown" class="popover-menu right-aligned" hidden>
  <button class="popover-item" type="button" data-model="gemini" data-model-id="gemini-3.8-flash" data-model-label="Gemini 3.8 Flash" data-provider-label="Google">
    <span>Gemini 3.8 Flash</span><span class="popover-item-sub">Google Gemini</span>
  </button>
  <button class="popover-item" type="button" data-model="groq" data-model-id="openai/gpt-oss-120b" data-model-label="GPT-OSS 120B" data-provider-label="Groq">
    <span>GPT-OSS 120B</span><span class="popover-item-sub">Groq</span>
  </button>
  <button class="popover-item" type="button" data-model="openrouter" data-model-id="nvidia/nemotron-3-ultra-550b-a55b:free" data-model-label="Nemotron 3 Ultra" data-provider-label="OpenRouter">
    <span>Nemotron 3 Ultra</span><span class="popover-item-sub">OpenRouter</span>
  </button>
  <button class="popover-item" type="button" data-model="cloudflare" data-model-id="@cf/zai-org/glm-4.7-flash" data-model-label="GLM 4.7 Flash" data-provider-label="Cloudflare">
    <span>GLM 4.7 Flash</span><span class="popover-item-sub">Cloudflare Workers AI</span>
  </button>
  <button class="popover-item" type="button" data-model="huggingface" data-model-id="meta-llama/Llama-3.3-70B-Instruct" data-model-label="Llama 3.3 70B" data-provider-label="Hugging Face">
    <span>Llama 3.3 70B</span><span class="popover-item-sub">Hugging Face</span>
  </button>
  <button class="popover-item" type="button" data-model="coarena" data-model-id="gemini-3-8-flash" data-model-label="Gemini 3.8 Flash" data-provider-label="CoArena">
    <span>Gemini 3.8 Flash</span><span class="popover-item-sub">CoArena</span>
  </button>
</div>`;
windowsWorkspaceContent = windowsWorkspaceContent.replace(
  /<div\b(?=[^>]*\bid=["']modelDropdown["'])[^>]*>[\s\S]*?<\/div>/i,
  modelDropdownMarkup
);
windowsWorkspaceContent = windowsWorkspaceContent
  .replace(/<title>[^<]*<\/title>/i, "<title>REPLIK | گفت‌وگوی هوشمند</title>")
  .replace(/<span id=["']modelName["'][^>]*>[^<]*<\/span>/i, '<span id="modelName">Gemini 3.8 Flash</span>')
  .replace(/<span id=["']modelEffort["'][^>]*>[^<]*<\/span>/i, '<span id="modelEffort" class="effort">Google</span>')
  .replaceAll("Codex", "REPLIK")
  .replaceAll("Skydive", "ORBIT")
  .replaceAll("ChatGPT", "REPLIK")
  .replaceAll("Madar Robo", "REPLIK")
  .replaceAll("Madar", "REPLIK")
  .replaceAll("مدار", "REPLIK")
  .replaceAll("Egop Gogo-job", "REPLIK");
windowsWorkspaceContent = windowsWorkspaceContent
  .replace(/<div id=["']notifList["'][^>]*>[\s\S]*?<\/div>/i, '<div id="notifList" style="padding-top:4px;"><div style="padding:12px;color:var(--muted);">No new notifications</div></div>')
  .replace(/<button class=["']profile-menu-item accent-plus["'][\s\S]*?<\/button>/i, "")
  .replace(/(<span class=["']profile-popover-plan["']>)[\s\S]*?(<\/span>)/i, "$1Desktop$2");
if (!/<\/body>/i.test(windowsWorkspaceContent)) throw new Error("Submitted REPLIK design has no closing body tag.");
windowsWorkspaceContent = windowsWorkspaceContent.replace(
  /<\/body>/i,
  `<script>\n${runtimeScript}\n</script>\n</body>`
);
windowsWorkspaceContent = injectDesktopScripts(windowsWorkspaceContent);

// Validate the actual compressed design used by the Windows bundle. The
// maintained workspace HTML is only a reference copy; this is the page users
// really see after authentication.
const nativeMarkMountPoints = [
  ["main stage", /class=["'][^"']*\bcenter-stage\b/],
  ["main area", /id=["']mainArea["']/],
  ["navigation list", /class=["'][^"']*\bnav-list\b/],
  ["floating ORBIT HUD", /id=["']skydiveHud["']/],
  ["floating ORBIT button", /id=["']skydiveBtn["']/],
  ["floating ORBIT stop button", /id=["']skydiveStopBtn["']/],
];
for (const [label, pattern] of nativeMarkMountPoints) {
  if (!pattern.test(windowsWorkspaceContent)) {
    throw new Error("The submitted desktop design is missing the MARK/ORBIT mount point: " + label);
  }
}
if (!windowsWorkspaceContent.includes("/mark-embedded.js") ||
    !windowsWorkspaceContent.includes("/orbit-bridge.js")) {
  throw new Error("The submitted desktop design did not receive the native MARK controller and Tauri bridge.");
}
await writeFile(windowsWorkspaceHtml, windowsWorkspaceContent, "utf8");

// Use the submitted design with the existing authenticated chat and ORBIT runtime.
const desktopChatPage = path.join(dist, "ai", "index.html");
const desktopChatLogo = path.join(dist, "ai", "skydive-logo.png");
await mkdir(path.dirname(desktopChatPage), { recursive: true });
await writeFile(desktopChatPage, windowsWorkspaceContent, "utf8");
await cp(path.join(windowsWorkspaceDist, "skydive-logo.png"), desktopChatLogo);

const authHelper = path.join(dist, "js", "auth.js");
const authHelperText = await readFile(authHelper, "utf8");
if (!authHelperText.includes('const LOGIN_PAGE = "/auth.html";')) {
  throw new Error("مسیر ورود محلی در js/auth.js اصلاح نشده است.");
}

try { await readFile(path.join(dist, "auth.html"), "utf8"); } catch {
  throw new Error("صفحه auth.html در مخزن رابط کاربری پیدا نشد؛ بسته دسکتاپ ساخته نشد.");
}
console.log("Standalone frontend prepared:", dist);
