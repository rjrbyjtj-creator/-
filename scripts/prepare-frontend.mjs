import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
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

// Package the exact new REPLIK workspace shipped by the website repository.
// The source HTML is copied after the common path rewriting and native script injection above.
const desktopChatSource = path.join(dist, "ai", "codex_workspace_settings (2).html");
const desktopChatPage = path.join(dist, "ai", "index.html");
const desktopWorkspaceMirror = path.join(dist, "desktop", "workspace", "replik_workspace.html");
await mkdir(path.dirname(desktopChatPage), { recursive: true });
const desktopChatContent = await readFile(desktopChatSource, "utf8");
const windowsWorkspaceContent = injectDesktopScripts(desktopChatContent);

// Keep the native MARK/ORBIT bridge compatible with the page's real mount points.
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
    throw new Error("The new REPLIK design is missing a native MARK/ORBIT mount point: " + label);
  }
}
if (!windowsWorkspaceContent.includes("const MADAR_BACKEND =") ||
    !windowsWorkspaceContent.includes("madar-jmy5.onrender.com/api")) {
  throw new Error("The new REPLIK design does not contain its authenticated backend integration.");
}
for (const requiredScript of ["/orbit-bridge.js", "/desktop-updater.js", "/mark-embedded.js"]) {
  if (!windowsWorkspaceContent.includes(requiredScript)) {
    throw new Error("The new REPLIK design is missing native desktop integration: " + requiredScript);
  }
}
await writeFile(desktopChatPage, windowsWorkspaceContent, "utf8");
await mkdir(path.dirname(desktopWorkspaceMirror), { recursive: true });
await writeFile(desktopWorkspaceMirror, windowsWorkspaceContent, "utf8");

// After login, open the desktop entry point (the website keeps its own route unchanged).
const authPageScript = path.join(dist, "js", "auth-page.js");
let authPageContent = await readFile(authPageScript, "utf8");
const oldWorkspaceRedirect = /location\.href\s*=\s*(['"])[^'"]*codex_workspace_settings%20\(2\)\.html\1\s*;/;
if (!oldWorkspaceRedirect.test(authPageContent)) {
  throw new Error("Could not locate the copied website login redirect to the new workspace.");
}
authPageContent = authPageContent.replace(oldWorkspaceRedirect, 'location.href = "/ai/index.html";');
await writeFile(authPageScript, authPageContent, "utf8");

const authHelper = path.join(dist, "js", "auth.js");
const authHelperText = await readFile(authHelper, "utf8");
if (!authHelperText.includes('const LOGIN_PAGE = "/auth.html";')) {
  throw new Error("مسیر ورود محلی در js/auth.js اصلاح نشده است.");
}
try { await readFile(path.join(dist, "auth.html"), "utf8"); } catch {
  throw new Error("صفحه auth.html در مخزن رابط کاربری پیدا نشد؛ بسته دسکتاپ ساخته نشد.");
}
console.log("Standalone frontend prepared with the current website workspace:", desktopChatPage);
