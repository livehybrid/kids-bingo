#!/usr/bin/env node
/**
 * Resize theme images to max 500×500 and compress for mobile-friendly size.
 * Overwrites files in place (keeps .png convention). Run from repo root:
 *   node apps/bird-bingo/scripts/resize-theme-images.js [themeId|all]
 * Optional: --max 500 (default 500), --format png|webp|jpeg (default png).
 * With --format webp or jpeg, outputs .webp/.jpg and you must update themesLoader to use that extension.
 */
import sharp from "sharp";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { tmpdir } from "os";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, "..");
const OUT_BASE = path.join(APP_DIR, "public", "images", "themes");

const argv = process.argv.slice(2);
const maxIdx = argv.indexOf("--max");
const maxPx = maxIdx >= 0 && argv[maxIdx + 1] ? parseInt(argv[maxIdx + 1], 10) : 500;
const formatIdx = argv.indexOf("--format");
const format = formatIdx >= 0 && argv[formatIdx + 1] ? argv[formatIdx + 1].toLowerCase() : "png";
const skip = new Set();
if (maxIdx >= 0 && argv[maxIdx + 1]) skip.add(argv[maxIdx + 1]);
if (formatIdx >= 0 && argv[formatIdx + 1]) skip.add(argv[formatIdx + 1]);
const positionals = argv.filter((a) => !a.startsWith("--") && !skip.has(a));
const themeArg = positionals[0] || "all";

const EXT = { png: ".png", webp: ".webp", jpeg: ".jpg" }[format] || ".png";
const VALID_EXT = /\.(png|jpe?g|webp)$/i;

function getThemeDirs() {
  if (themeArg !== "all") {
    const dir = path.join(OUT_BASE, themeArg);
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
      console.error("Theme directory not found:", dir);
      process.exit(1);
    }
    return [dir];
  }
  if (!fs.existsSync(OUT_BASE)) {
    console.error("No themes directory:", OUT_BASE);
    process.exit(1);
  }
  return fs.readdirSync(OUT_BASE, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => path.join(OUT_BASE, d.name));
}

async function resizeFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (!VALID_EXT.test(filePath)) return null;
  const dir = path.dirname(filePath);
  const base = path.basename(filePath, path.extname(filePath));
  const outPath = path.join(dir, `${base}${EXT}`);
  const stat = fs.statSync(filePath);
  let pipeline = sharp(filePath)
    .resize(maxPx, maxPx, { fit: "inside", withoutEnlargement: true });
  if (format === "png") {
    pipeline = pipeline.png({ compressionLevel: 9 });
  } else if (format === "webp") {
    pipeline = pipeline.webp({ quality: 82 });
  } else {
    pipeline = pipeline.jpeg({ quality: 85 });
  }
  const samePath = path.resolve(outPath) === path.resolve(filePath);
  const dest = samePath ? path.join(tmpdir(), `resize-${base}-${Date.now()}${EXT}`) : outPath;
  await pipeline.toFile(dest);
  if (samePath) {
    fs.unlinkSync(filePath);
    fs.renameSync(dest, outPath);
  } else if (dest !== filePath) {
    fs.unlinkSync(filePath);
  }
  const newStat = fs.statSync(outPath);
  return { before: stat.size, after: newStat.size, path: outPath };
}

async function main() {
  const dirs = getThemeDirs();
  console.log(`Resizing theme images to max ${maxPx}×${maxPx}, format ${format}…`);
  let totalBefore = 0;
  let totalAfter = 0;
  let count = 0;
  for (const dir of dirs) {
    const themeId = path.basename(dir);
    const entries = fs.readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && VALID_EXT.test(e.name));
    for (const e of entries) {
      const filePath = path.join(dir, e.name);
      try {
        const result = await resizeFile(filePath);
        if (result) {
          totalBefore += result.before;
          totalAfter += result.after;
          count++;
          const pct = result.before ? Math.round((1 - result.after / result.before) * 100) : 0;
          console.log(`  [${themeId}] ${e.name} → ${(result.after / 1024).toFixed(1)} KB${pct ? ` (-${pct}%)` : ""}`);
        }
      } catch (err) {
        console.error("  Error:", filePath, err.message);
      }
    }
  }
  const saved = totalBefore - totalAfter;
  const pct = totalBefore ? Math.round((saved / totalBefore) * 100) : 0;
  console.log(`Done. ${count} images. Total ${(totalBefore / 1024 / 1024).toFixed(2)} MB → ${(totalAfter / 1024 / 1024).toFixed(2)} MB (saved ${(saved / 1024 / 1024).toFixed(2)} MB, -${pct}%).`);
  if (format !== "png") {
    console.log("Note: Theme images are now", EXT, "- update server/themesLoader.js imageUrl convention if needed.");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
