import { cp, mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "engine2", "Mark-LVIII");
const staging = path.join(root, "engine2-package");
const bundledSource = path.join(staging, "Mark-LVIII");
const revision = "87ae1c6c50acbbee19020fe646b0f04512a70635";

await readdir(source).catch(() => {
  throw new Error("سورس MARK LVIII پیدا نشد. مخزن را با submoduleهای بازشده دریافت کن.");
});
const entry = await stat(path.join(source, "main.py")).catch(() => null);
if (!entry || !entry.isFile()) {
  throw new Error("فایل main.py در سورس MARK LVIII پیدا نشد.");
}

await rm(staging, { recursive: true, force: true });
await mkdir(bundledSource, { recursive: true });
await cp(source, bundledSource, {
  recursive: true,
  filter: (entryPath) => {
    const relative = path.relative(source, entryPath);
    if (!relative) return true;
    const parts = relative.split(path.sep);
    return !parts.includes(".git") &&
      !parts.includes("__pycache__") &&
      !parts.some(part => part.toLowerCase() === "api_keys.json") &&
      !relative.endsWith(".pyc") &&
      !relative.endsWith(".pyo");
  },
});
await cp(path.join(root, "engine2", "Start-Engine2.ps1"), path.join(staging, "Start-Engine2.ps1"));
await writeFile(path.join(staging, "revision.txt"), revision + "\n", "utf8");
console.log("Prepared isolated MARK LVIII engine:", bundledSource);
