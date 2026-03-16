import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const THEMES_DIR = path.join(__dirname, "themes");

/**
 * @typedef { { id: string, name: string, imageUrl?: string } } ThemeItem
 * @typedef { { id: string, name: string, items: ThemeItem[] } } Theme
 */

/** List available themes (id + display name). */
export function listThemes() {
  const names = fs.readdirSync(THEMES_DIR).filter((n) => n.endsWith(".json"));
  const list = [];
  for (const name of names) {
    const themeId = name.replace(/\.json$/, "");
    try {
      const theme = loadTheme(themeId);
      list.push({ id: theme.id, name: theme.name });
    } catch {
      // skip invalid
    }
  }
  return list;
}

/**
 * Load a theme by id. Items get imageUrl from convention if missing: /images/themes/<themeId>/<item.id>.png
 * @param {string} themeId
 * @returns {Theme}
 */
export function loadTheme(themeId) {
  const safe = themeId.replace(/[^a-z0-9-_]/gi, "");
  const filePath = path.join(THEMES_DIR, `${safe}.json`);
  if (!fs.existsSync(filePath)) throw new Error(`Theme not found: ${themeId}`);
  const raw = fs.readFileSync(filePath, "utf8");
  const theme = JSON.parse(raw);
  if (!theme.id) theme.id = safe;
  if (!theme.name) theme.name = theme.id;
  if (!Array.isArray(theme.items) || theme.items.length !== 64) {
    throw new Error(`Theme ${themeId} must have exactly 64 items`);
  }
  theme.items = theme.items.map((item, i) => {
    const id = item.id || `item-${i}`;
    const name = item.name || id;
    const imageUrl = item.imageUrl ?? `/images/themes/${theme.id}/${id}.png`;
    return { id, name, imageUrl };
  });
  return theme;
}
