import { cp, mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "vendor", "mark-lviii");
const bootstrap = path.join(root, "mark", "Start-Mark.ps1");
const host = path.join(root, "mark", "mark_host.py");
const revision = "87ae1c6c50acbbee19020fe646b0f04512a70635";
await readdir(source).catch(() => { throw new Error("سورس اصلی MARK LVIII پیدا نشد؛ دریافت submodule را بررسی کن."); });
for (const file of ["main.py", "ui.py", "setup.py", "requirements.txt", "LICENSE"]) {
  const item = await stat(path.join(source, file)).catch(() => null);
  if (!item?.isFile()) throw new Error("فایل ضروری MARK پیدا نشد: " + file);
}
await stat(bootstrap).catch(() => { throw new Error("راه‌انداز واحد MARK پیدا نشد."); });
await stat(host).catch(() => { throw new Error("لایه میزبانی پنجره MARK پیدا نشد."); });
const staging = path.join(root, "mark-package");
const bundledSource = path.join(staging, "Mark-LVIII");
await rm(staging, { recursive: true, force: true });
await mkdir(bundledSource, { recursive: true });
// Copy upstream source unchanged; only add the external host adapter.
await cp(source, bundledSource, {
  recursive: true,
  filter: entryPath => {
    const relative = path.relative(source, entryPath);
    if (!relative) return true;
    const parts = relative.split(path.sep);
    return !parts.includes(".git") && !parts.includes("__pycache__") &&
      !parts.some(part => part.toLowerCase() === "api_keys.json") &&
      !relative.endsWith(".pyc") && !relative.endsWith(".pyo");
  }
});
await cp(host, path.join(bundledSource, "mark_host.py"));
await cp(bootstrap, path.join(staging, "Start-Mark.ps1"));
await writeFile(path.join(staging, "revision.txt"), revision + "\n", "utf8");
console.log("Prepared one embedded MARK LVIII runtime from " + revision);
