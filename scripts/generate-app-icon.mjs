import sharp from "sharp";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "assets", "orbit-user-assets", "لوگوی ابری شیشه_ای با دکمه پخش.png");
const output = path.join(root, "src-tauri", "icons", "replik-app-icon.png");

await sharp(source)
  .resize(1024, 1024, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toFile(output);

console.log("Generated REPLIK application icon:", output);
