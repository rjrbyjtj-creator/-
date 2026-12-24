import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "vendor", "mark-lviii");
const bootstrap = path.join(root, "mark", "Start-Mark.ps1");
const service = path.join(root, "mark", "mark_service.py");
const revision = "87ae1c6c50acbbee19020fe646b0f04512a70635";

await readdir(source).catch(() => {
  throw new Error("سورس MARK LVIII پیدا نشد؛ submodule vendor/mark-lviii باید دریافت شده باشد.");
});
for (const file of ["main.py", "requirements.txt", "LICENSE", "memory/config_manager.py", "core/gemini.py"]) {
  const item = await stat(path.join(source, file)).catch(() => null);
  if (!item?.isFile()) throw new Error("فایل ضروری MARK پیدا نشد: " + file);
}
for (const [file, label] of [[bootstrap,"راه‌انداز"],[service,"سرویس داخلی REPLIK"]]) {
  await stat(file).catch(() => { throw new Error(label + " پیدا نشد."); });
}

const staging = path.join(root, "mark-package");
const bundledSource = path.join(staging, "Mark-LVIII");
await rm(staging, { recursive: true, force: true });
await mkdir(bundledSource, { recursive: true });

// Source is pinned, attributed, and copied without rewriting upstream files.
// Exclude only repository metadata, Python cache files and local secrets.
await cp(source, bundledSource, {
  recursive: true,
  filter: entryPath => {
    const relative = path.relative(source, entryPath);
    if (!relative) return true;
    const parts = relative.split(path.sep);
    return !parts.includes(".git") &&
      !parts.includes("__pycache__") &&
      !parts.some(part => part.toLowerCase() === "api_keys.json") &&
      !relative.endsWith(".pyc") &&
      !relative.endsWith(".pyo") &&
      !relative.endsWith(".broken");
  }
});

// The original PyQt interface is intentionally not installed or launched.
// Keep MARK's original runtime dependencies and exclude only PyQt6.
const requirements = await readFile(path.join(source, "requirements.txt"), "utf8");
const filtered = requirements
  .split(/\r?\n/)
  .filter(line => !/^\s*PyQt6(?:\s*[<>=!~].*)?\s*$/i.test(line))
  .join("\n")
  .replace(/\n{3,}/g, "\n\n")
  .trimEnd() + "\n";
if (/^\s*PyQt6\b/im.test(filtered)) {
  throw new Error("PyQt6 still appears in the REPLIK headless runtime requirements.");
}
await writeFile(path.join(bundledSource, "requirements-replik.txt"), filtered, "utf8");
await cp(service, path.join(bundledSource, "replik_mark_service.py"));
await cp(bootstrap, path.join(staging, "Start-Mark.ps1"));
await writeFile(path.join(staging, "revision.txt"), revision + "\n", "utf8");

const license = await readFile(path.join(source, "LICENSE"), "utf8");
if (!/Creative Commons/i.test(license) || !/NonCommercial|NC/i.test(license)) {
  throw new Error("The pinned MARK license was not recognized; refusing to package without attribution checks.");
}
console.log("Prepared the original MARK backend for the REPLIK-native UI; Qt UI excluded; source revision " + revision);
