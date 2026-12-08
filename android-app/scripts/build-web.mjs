// Copies the browser game from ../public into www/ with the game as the app entry point.
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(here, "../../public");
const out = path.resolve(here, "../www");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const item of ["game", "icons", "manifest.webmanifest"]) cpSync(path.join(src, item), path.join(out, item), { recursive: true });
const html = readFileSync(path.join(src, "play.html"), "utf8")
  .replace('<a class="back" href="/">← BACK TO PORTAL</a>', "")
  .replace('<script type="module"', '<script>window.RECKONING_NATIVE_APP = true;</script>\n  <script type="module"');
writeFileSync(path.join(out, "index.html"), html);
console.log(`Android web bundle written to ${out}`);
