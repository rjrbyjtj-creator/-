import sharp from "sharp";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "src-tauri", "icons", "codex-app-icon.svg");
const output = path.join(root, "src-tauri", "icons", "codex-app-icon.png");

await sharp(source, { density: 384 })
  .resize(1024, 1024, { fit: "contain" })
  .png()
  .toFile(output);

console.log("Generated temporary Codex app icon:", output);
