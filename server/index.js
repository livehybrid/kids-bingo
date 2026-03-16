import dotenv from "dotenv";
import express from "express";
import { createServer } from "http";
import { WebSocketServer } from "ws";
import path from "path";
import { fileURLToPath } from "url";
import { gameHandlers, broadcastToGame } from "./gameHandlers.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load .env from app root then workspace root (so KIDZ_BINGO_PASSWORD is set)
dotenv.config({ path: path.join(__dirname, "..", ".env") });
dotenv.config({ path: path.join(__dirname, "..", "..", ".env") });

const PORT = process.env.PORT || 3456;
const raw = process.env.KIDZ_BINGO_PASSWORD ?? process.env.BIRD_BINGO_PASSWORD ?? "";
const APP_PASSWORD = String(raw).trim().replace(/^["']|["']$/g, "");

const app = express();
const server = createServer(app);
const wss = new WebSocketServer({ noServer: true });

const distPath = path.join(__dirname, "..", "dist");
const publicPath = path.join(__dirname, "..", "public");
app.use(express.json());

// Password check for REST (header X-Password or Authorization Bearer or body/query password)
function getPassword(req) {
  const header = req.headers["x-password"];
  const auth = req.headers.authorization;
  const bearer = auth && auth.startsWith("Bearer ") ? auth.slice(7) : null;
  const query = req.query.password;
  const body = req.body?.password;
  const raw = header ?? bearer ?? query ?? body ?? "";
  return String(raw).trim();
}
function checkPassword(req) {
  return getPassword(req) === APP_PASSWORD;
}

// REST: list themes (public — guests and hosts both need to see theme list)
app.get("/api/themes", async (req, res) => {
  try {
    const { listThemes } = await import("./themesLoader.js");
    const themes = listThemes();
    res.json(themes);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// REST: host login — verify password so client can show "Create game" only when logged in
app.post("/api/verify-password", (req, res) => {
  if (checkPassword(req)) {
    res.status(200).json({ ok: true });
  } else {
    res.status(401).json({ error: "Unauthorized" });
  }
});

// Static: serve built frontend and images (after API so /api/* is never served as static)
app.use(express.static(distPath));
app.use(express.static(publicPath));

// SPA fallback: any non-file request goes to index
app.get("*", (req, res, next) => {
  if (path.extname(req.path)) return next();
  res.sendFile(path.join(distPath, "index.html"), (err) => {
    if (err) res.status(404).send("Not found");
  });
});

server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url || "", `http://${req.headers.host}`);
  if (url.pathname === "/ws") {
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit("connection", ws, req);
    });
  } else {
    socket.destroy();
  }
});

// gameId -> Set<ws>; ws.context = { gameId, role: 'host'|'player', playerId?, hostToken? }
const gameSockets = new Map();

wss.on("connection", (ws) => {
  ws.context = {};

  ws.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      send(ws, { type: "error", code: "invalid_json", message: "Invalid JSON" });
      return;
    }
    const { type } = msg;

    const handle = gameHandlers[type];
    if (handle) {
      try {
        handle(ws, msg, { gameSockets, send: (target, data) => send(target, data), appPassword: APP_PASSWORD });
      } catch (e) {
        send(ws, { type: "error", code: "server_error", message: e.message });
      }
      return;
    }
    send(ws, { type: "error", code: "unknown_type", message: `Unknown type: ${type}` });
  });

  ws.on("close", () => {
    const { gameId } = ws.context || {};
    if (gameId && gameSockets.has(gameId)) {
      const set = gameSockets.get(gameId);
      set.delete(ws);
      if (set.size === 0) gameSockets.delete(gameId);
    }
  });
});

function send(ws, data) {
  if (ws.readyState === 1) ws.send(JSON.stringify(data));
}

export { gameSockets, send, broadcastToGame };

server.listen(PORT, () => {
  console.log(`Kidz Bingo server at http://localhost:${PORT}`);
});
