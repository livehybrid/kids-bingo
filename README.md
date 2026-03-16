# Kidz Bingo

Web-based multiplayer bingo game. One host creates a game (picks a theme), shares a room code; players join as guests and get a random 12-item card. Host draws from the “bag” one item at a time; first player to mark all 12 wins. No sign-up — named guests only. Host can preview any player’s card.

## Themes

Themes are 64-item sets. Each item has `id`, `name`, and optional `imageUrl`. Images can be generated with the Open Router image skill (see below).

**Available themes:** Birds, Cats, Animals, Countries (Flags), UK Children's TV, Ice Cream Flavours, Books, Plants, Dinosaurs, Superheroes, Fruits.

## Password (host only)

Users are in **guest mode** by default: they can join any game with a room code and name (no password). To **create games** and **manage** them (start game, draw), a user must log in with the host password. Set **`KIDZ_BINGO_PASSWORD`** in the environment (no default; host features are disabled until set). In the lobby, use "Host login" to enter the password and unlock the "Create game" section.

## Run locally

**Development** (Vite dev server + Node API/WS):

```bash
# Terminal 1: backend + WebSocket
cd apps/kidz-bingo && npm run server

# Terminal 2: frontend (proxies /api and /ws to 3456)
cd apps/kidz-bingo && npm run dev
```

Open [http://localhost:5174](http://localhost:5174) (or the port Vite prints). Create a game, copy the link, open in another tab/window and join.

**Production** (single server):

```bash
cd apps/kidz-bingo
npm install
npm run build
KIDZ_BINGO_PASSWORD=your-secret npm run start
```

Open [http://localhost:3456](http://localhost:3456) (or set `PORT`). Set `KIDZ_BINGO_PASSWORD` in the environment for host login.

## Docker / GitHub Actions

The app can be built as a Docker image. A GitHub Action (`.github/workflows/kidz-bingo-build.yml`) builds and pushes the image to GitHub Container Registry on push to `main` or `production` when `apps/kidz-bingo/**` changes. Set `KIDZ_BINGO_PASSWORD` (and optionally `PORT`) when running the container.

## Generate theme images

Square (1:1) images for each theme item can be generated with the `openrouter-image-generator` skill. From the **repo root**:

1. Ensure `OPENROUTER_API_KEY` is in `.env` (not committed).
2. Run:

```bash
node apps/kidz-bingo/scripts/generate-theme-images.js birds
# or
node apps/kidz-bingo/scripts/generate-theme-images.js cats
```

The script uses **sourceful/riverflow-v2-fast-preview** by default (free on Open Router). To use a different model (e.g. Gemini): `node apps/kidz-bingo/scripts/generate-theme-images.js birds --model google/gemini-3.1-flash-image-preview`.

Images are written to `apps/kidz-bingo/public/images/themes/<themeId>/<itemId>.png`. The app serves them at `/images/themes/...`. Run the script for any theme id to populate images; themes without generated images show a placeholder and the item name.

### Resize theme images (smaller, mobile-friendly)

If theme images are very large, resize to max 500×500 in place:

```bash
node apps/kidz-bingo/scripts/resize-theme-images.js birds
# or
node apps/kidz-bingo/scripts/resize-theme-images.js all
```

Options: `--max 500` (default), `--format png|webp|jpeg` (default `png`). Output stays as `.png` by default so existing URLs keep working.

## Stack

- **Backend**: Node, Express, `ws` (WebSocket)
- **Frontend**: Vite, React
- **State**: In-memory (no DB); one game per room code

