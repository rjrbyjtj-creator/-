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
await cp(path.join(root, "desktop", "orbit-overlay.html"), path.join(dist, "orbit-overlay.html"));

// Bundle the supplied workspace design and the user-provided local brand assets.
const windowsWorkspaceDist = path.join(dist, "desktop", "workspace");
await mkdir(windowsWorkspaceDist, { recursive: true });
await cp(path.join(root, "desktop", "workspace"), windowsWorkspaceDist, { recursive: true });
const windowsWorkspaceHtml = path.join(windowsWorkspaceDist, "replik_workspace.html");
const userAssetDir = path.join(root, "assets", "orbit-user-assets");
await cp(path.join(userAssetDir, "لوگوی ابری شیشه_ای با دکمه پخش.png"), path.join(windowsWorkspaceDist, "skydive-logo.png"));
await mkdir(path.join(dist, "orbit-assets"), { recursive: true });
await cp(path.join(userAssetDir, "mouse-cursor.png"), path.join(dist, "orbit-assets", "mouse-cursor.png"));
const legacyWorkspaceContent = await readFile(windowsWorkspaceHtml, "utf8");
const legacyInlineScripts = [...legacyWorkspaceContent.matchAll(/<script\\b(?![^>]*\\bsrc=)[^>]*>([\\s\\S]*?)<\\/script>/gi)];
const legacyInlineScript = legacyInlineScripts.at(-1)?.[1];
if (!legacyInlineScript) throw new Error("Live REPLIK/ORBIT workspace script was not found.");

const designParts = await Promise.all(
  Array.from({ length: 6 }, (_, index) =>
    readFile(path.join(root, "assets", "replik-chat-design", `design.br.part${String(index + 1).padStart(2, "0")}`))
  )
);
const submittedDesign = brotliDecompressSync(Buffer.concat(designParts)).toString("utf8");
let windowsWorkspaceContent = submittedDesign.replace(
  /<script\\b(?![^>]*\\bsrc=)[^>]*>[\\s\\S]*?<\\/script>/i,
  `<script>\\n${legacyInlineScript}\\n</script>`
);
if (!windowsWorkspaceContent.includes('/js/config.js')) {
  windowsWorkspaceContent = windowsWorkspaceContent.replace(
    /<\\/head>/i,
    '<script src="/js/config.js"></script>\\n<script src="/js/auth.js"></script>\\n</head>'
  );
}
const modelDropdown = legacyWorkspaceContent.match(/<div id="modelDropdown" class="popover-menu right-aligned" hidden>[\\s\\S]*?<\\/div>/)?.[0];
if (!modelDropdown) throw new Error("Live REPLIK model provider menu was not found.");
windowsWorkspaceContent = windowsWorkspaceContent.replace(
  /<div id="modelDropdown" class="popover-menu right-aligned" hidden>[\\s\\S]*?<\\/div>/,
  modelDropdown
);
windowsWorkspaceContent = windowsWorkspaceContent
  .replace(/<title>[^<]*<\\/title>/i, "<title>REPLIK | گفت‌وگوی هوشمند</title>")
  .replaceAll("Codex", "REPLIK")
  .replaceAll("Skydive", "ORBIT")
  .replaceAll("ChatGPT", "REPLIK")
  .replaceAll("Madar Robo", "REPLIK")
  .replaceAll("Madar", "REPLIK")
  .replaceAll("مدار", "REPLIK")
  .replaceAll("Egop Gogo-job", "REPLIK")
  .replaceAll("Try Plus for free", "REPLIK Account")
  .replaceAll("PR #142 checks passed", "هیچ اعلان تازه‌ای وجود ندارد")
  .replaceAll("Codex Security ready", "ORBIT is ready");
windowsWorkspaceContent = injectDesktopScripts(windowsWorkspaceContent);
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
