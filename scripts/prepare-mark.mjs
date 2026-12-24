import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "mark", "Mark-LVIII");
const bootstrap = path.join(root, "mark", "Start-Mark.ps1");
const staging = path.join(root, "mark-package");
const bundledSource = path.join(staging, "Mark-LVIII");
const revision = "87ae1c6c50acbbee19020fe646b0f04512a70635";
const expectedMainBlob = "dd6de49aba52e15047ad5156a6a3c4b29352bea0";

await readdir(source).catch(() => {
  throw new Error("سورس pinned MARK LVIII پیدا نشد. مخزن را همراه submoduleها دریافت کن.");
});
for (const file of ["main.py", "ui.py", "setup.py", "requirements.txt", "LICENSE"]) {
  const entry = await stat(path.join(source, file)).catch(() => null);
  if (!entry?.isFile()) throw new Error("فایل اصلی MARK پیدا نشد: " + file);
}
for (const file of [bootstrap]) {
  const entry = await stat(file).catch(() => null);
  if (!entry?.isFile()) throw new Error("فایل اتصال بیرونی MARK پیدا نشد: " + path.basename(file));
}
const mainBytes = await readFile(path.join(source, "main.py"));
const mainBlob = createHash("sha1").update(Buffer.from("blob " + mainBytes.length + "\0")).update(mainBytes).digest("hex");
if (mainBlob !== expectedMainBlob) {
  throw new Error("نسخه سورس MARK با revision تأییدشده یکسان نیست؛ از بازنویسی یا بسته‌بندی نسخه ناشناس جلوگیری شد.");
}

await rm(staging, { recursive: true, force: true });
await mkdir(bundledSource, { recursive: true });
await cp(source, bundledSource, {
  recursive: true,
  filter: entryPath => {
    const relative = path.relative(source, entryPath);
    if (!relative) return true;
    const parts = relative.split(path.sep);
    const name = parts.at(-1)?.toLowerCase() || "";
    return !parts.includes(".git") &&
      !parts.includes("__pycache__") &&
      !parts.includes(".venv") &&
      !parts.includes("node_modules") &&
      !["api_keys.json", ".env", ".env.local", "credentials.json", "token.json"].includes(name) &&
      !name.endsWith(".pyc") &&
      !name.endsWith(".pyo");
  }
});
await cp(bootstrap, path.join(staging, "Start-Mark.ps1"));
await writeFile(path.join(staging, "revision.txt"), revision + "\n", "utf8");
const bundledMain = await readFile(path.join(bundledSource, "main.py"));
if (!bundledMain.equals(mainBytes)) throw new Error("فایل main.py هنگام بسته‌بندی تغییر کرده است.");
if (!(await stat(path.join(bundledSource, "LICENSE"))).isFile()) throw new Error("مجوز اصلی MARK در بسته وجود ندارد.");
console.log("Prepared one untouched MARK LVIII backend:", revision);
