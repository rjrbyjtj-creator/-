import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { injectDesktopScripts } from "./desktop-script-injection.mjs";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "frontend-source");
const dist = path.join(root, "dist");
const updaterSource = path.join(root, "desktop", "desktop-updater.js");
const orbitBridgeSource = path.join(root, "desktop", "orbit-bridge.js");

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
    if (item.name === "auth.html") {
      // Preserve the supplied login design but keep desktop navigation inside the packaged chat.
      content = content.replace(/<a class="back-home-link" href="[^"]*">/, '<a class="back-home-link" href="/ai/">');
    }
    if (item.name === "auth-page.js" && fullPath.endsWith(path.join("js", "auth-page.js"))) {
      // The web source still points at an old exported workspace file. In desktop builds,
      // the current authenticated workspace is packaged at /ai/.
      content = content.replace(/location\.href\s*=\s*['"][^'"]*codex_workspace_settings[^'"]*['"]\s*;/, "location.href = '/ai/';");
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
await cp(path.join(root, "desktop", "orbit-audio-worklet.js"), path.join(dist, "orbit-audio-worklet.js"));
await cp(path.join(root, "desktop", "orbit-overlay.html"), path.join(dist, "orbit-overlay.html"));

// Package the maintained workspace design without injecting visual patches.
// The only behavior replacement is the prototype controller, which is loaded from the
// existing authenticated REPLIK runtime. All supplied markup, CSS, fonts and inline assets remain intact.
const windowsWorkspaceDist = path.join(dist, "desktop", "workspace");
await mkdir(windowsWorkspaceDist, { recursive: true });
await cp(path.join(root, "desktop", "workspace"), windowsWorkspaceDist, { recursive: true });

const windowsWorkspaceHtml = path.join(windowsWorkspaceDist, "replik_workspace.html");
const sourceWorkspaceHtml = path.join(root, "desktop", "workspace", "replik_workspace.html");
const runtimeScriptPath = path.join(root, "desktop", "workspace", "replik_runtime.js");
const runtimeScript = await readFile(runtimeScriptPath, "utf8");
if (!runtimeScript.trim()) throw new Error("REPLIK/ORBIT runtime script is empty.");

let windowsWorkspaceContent = await readFile(sourceWorkspaceHtml, "utf8");
if (!/<script\b(?=[^>]*\bsrc=["']\/desktop\/workspace\/replik_runtime\.js["'])[^>]*>\s*<\/script>/i.test(windowsWorkspaceContent)) {
  throw new Error("The maintained workspace must load the authenticated REPLIK runtime.");
}
if (!windowsWorkspaceContent.includes('src="/js/config.js"')) {
  windowsWorkspaceContent = windowsWorkspaceContent.replace(/<\/head>/i, '<script src="/js/config.js"></script>\n<script src="/js/auth.js"></script>\n</head>');
} else if (!windowsWorkspaceContent.includes('src="/js/auth.js"')) {
  windowsWorkspaceContent = windowsWorkspaceContent.replace(/<\/head>/i, '<script src="/js/auth.js"></script>\n</head>');
}
windowsWorkspaceContent = injectDesktopScripts(windowsWorkspaceContent);

const orbitMountPoints = [
  ["floating ORBIT HUD", /id=["']skydiveHud["']/],
  ["floating ORBIT button", /id=["']skydiveBtn["']/],
  ["floating ORBIT stop button", /id=["']skydiveStopBtn["']/],
];
for (const [label, pattern] of orbitMountPoints) {
  if (!pattern.test(windowsWorkspaceContent)) {
    throw new Error("The submitted desktop design is missing the ORBIT mount point: " + label);
  }
}
for (const requiredScript of ["/js/config.js", "/js/auth.js", "/orbit-bridge.js", "/desktop-updater.js", "/desktop/workspace/replik_runtime.js"]) {
  if (!windowsWorkspaceContent.includes(requiredScript)) {
    throw new Error("The desktop workspace is missing required runtime integration: " + requiredScript);
  }
}
await writeFile(windowsWorkspaceHtml, windowsWorkspaceContent, "utf8");

const desktopChatPage = path.join(dist, "ai", "index.html");
await mkdir(path.dirname(desktopChatPage), { recursive: true });
await writeFile(desktopChatPage, windowsWorkspaceContent, "utf8");

const authHelper = path.join(dist, "js", "auth.js");
const authHelperText = await readFile(authHelper, "utf8");
if (!authHelperText.includes('const LOGIN_PAGE = "/auth.html";')) {
  throw new Error("مسیر ورود محلی در js/auth.js اصلاح نشده است.");
}
const desktopAuthPage = await readFile(path.join(dist, "auth.html"), "utf8");
const hasSupportedAuthDesign =
  desktopAuthPage.includes('id="replik-auth-codex-design"') ||
  desktopAuthPage.includes('id="replik-auth-refresh"');
const hasSupportedThemeControl =
  desktopAuthPage.includes('id="replikThemeBtn"') ||
  desktopAuthPage.includes('id="codexThemeBtn"');
if (!hasSupportedAuthDesign ||
    !hasSupportedThemeControl ||
    !desktopAuthPage.includes('id="panel-login"') ||
    !desktopAuthPage.includes('id="panel-register" class="form-core panel-anim" hidden')) {
  throw new Error("صفحه ورود با طراحی جدید REPLIK در بسته دسکتاپ کامل نیست.");
}
if (!desktopAuthPage.includes('<a class="back-home-link" href="/ai/">')) {
  throw new Error("پیوند بازگشت از صفحه ورود باید به فضای گفت‌وگوی دسکتاپ برگردد.");
}
for (const requiredScript of ["/orbit-bridge.js", "/desktop-updater.js"]) {
  if (!desktopAuthPage.includes(requiredScript)) {
    throw new Error("The desktop login page is missing runtime integration: " + requiredScript);
  }
}
console.log("Standalone frontend prepared:", dist);
