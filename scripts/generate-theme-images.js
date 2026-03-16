#!/usr/bin/env node
/**
 * Generate square (1:1) images for each item in a theme using the openrouter-image-generator skill.
 * Run from repo root: node apps/bird-bingo/scripts/generate-theme-images.js <themeId>
 * Requires: OPENROUTER_API_KEY in .env
 * Uses sourceful/riverflow-v2-fast-preview by default (free on Open Router). Override with --model <id>.
 * Optional: --skip-feedback for faster batch (default: skip feedback)
 *
 * Open Router API calls: one per image generated. Each theme item is one call (e.g. 64 calls per theme
 * with 64 items, or fewer when skipping existing files unless --force is used).
 */
import { spawn } from "child_process";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(APP_DIR, "..", "..");
const THEMES_DIR = path.join(APP_DIR, "server", "themes");
const OUT_BASE = path.join(APP_DIR, "public", "images", "themes");
const SCRIPT_PATH = path.join(REPO_ROOT, ".claude", "skills", "openrouter-image-generator", "scripts", "generate_blog_image.py");

const DEFAULT_IMAGE_MODEL = "sourceful/riverflow-v2-fast-preview";

const argv = process.argv.slice(2);
const modelIdx = argv.indexOf("--model");
const imageModel = modelIdx >= 0 && argv[modelIdx + 1] ? argv[modelIdx + 1] : DEFAULT_IMAGE_MODEL;
const skipModelValue = new Set();
if (modelIdx >= 0 && argv[modelIdx + 1]) skipModelValue.add(argv[modelIdx + 1]);
const positionals = argv.filter((a) => !a.startsWith("--") && !skipModelValue.has(a));
const themeIdArg = positionals[0];
const skipExisting = !argv.includes("--force");

if (!themeIdArg) {
  console.error("Usage: node generate-theme-images.js <themeId|all> [--model <modelId>] [--skip-feedback] [--force]");
  console.error("  themeId: e.g. birds, cats, space. Use 'all' to process every theme.");
  console.error("  By default skips items that already have an image; use --force to regenerate all.");
  console.error("  default model: sourceful/riverflow-v2-fast-preview (free).");
  process.exit(1);
}

function getThemesToRun() {
  if (themeIdArg === "all") {
    return fs.readdirSync(THEMES_DIR)
      .filter((n) => n.endsWith(".json"))
      .map((n) => n.replace(/\.json$/, ""));
  }
  const themePath = path.join(THEMES_DIR, `${themeIdArg}.json`);
  if (!fs.existsSync(themePath)) {
    console.error("Theme not found:", themePath);
    process.exit(1);
  }
  return [themeIdArg];
}

const themeIds = getThemesToRun();

function runOne(item, index, total, themeId, subject, outDir) {
  const outFile = path.join(outDir, `${item.id}.png`);
  if (skipExisting && fs.existsSync(outFile)) {
    console.log(`  skip (exists): ${item.name}`);
    return Promise.resolve();
  }
  const prompt = `Clear, friendly illustration of a ${item.name}, ${subject}, single subject, no text, square composition, suitable for a family board game.`;
  return new Promise((resolve, reject) => {
    const args = [
      SCRIPT_PATH,
      "--prompt", prompt,
      "--aspect-ratio", "1:1",
      "--output", outFile,
      "--model", imageModel,
      "--skip-feedback",
    ];
    const proc = spawn("python3", args, {
      cwd: REPO_ROOT,
      stdio: "inherit",
    });
    proc.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`Exit ${code}`))));
  });
}

async function runTheme(themeId) {
  const themePath = path.join(THEMES_DIR, `${themeId}.json`);
  const theme = JSON.parse(fs.readFileSync(themePath, "utf8"));
  const subject = theme.name?.toLowerCase() || themeId;
  const items = theme.items || [];
  const outDir = path.join(OUT_BASE, themeId);
  fs.mkdirSync(outDir, { recursive: true });
  const toGenerate = skipExisting ? items.filter((it) => !fs.existsSync(path.join(outDir, `${it.id}.png`))) : items;
  if (toGenerate.length === 0) {
    console.log(`Theme "${themeId}": all ${items.length} images already exist.`);
    return;
  }
  console.log(`Theme "${themeId}": generating ${toGenerate.length} missing images (${items.length} total)…`);
  for (let i = 0; i < toGenerate.length; i++) {
    const item = toGenerate[i];
    console.log(`[${i + 1}/${toGenerate.length}] ${item.name} (${item.id})`);
    try {
      await runOne(item, i, toGenerate.length, themeId, subject, outDir);
    } catch (e) {
      console.error("Failed:", item.id, e.message);
    }
  }
  console.log("Done. Images in", outDir);
}

(async () => {
  for (const themeId of themeIds) {
    await runTheme(themeId);
  }
  console.log("All themes done.");
})();
