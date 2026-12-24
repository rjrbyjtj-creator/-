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
