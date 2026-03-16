import * as store from "./gameStore.js";

/**
 * Broadcast a message to every socket in a game.
 * @param {Map<string, Set<WebSocket>>} gameSockets
 * @param {string} gameId
 * @param {object} data
 * @param {(ws: WebSocket) => void} sendFn
 */
export function broadcastToGame(gameSockets, gameId, data, sendFn) {
  const set = gameSockets.get(gameId);
  if (!set) return;
  set.forEach((ws) => sendFn(ws, data));
}

function register(ws, gameId, gameSockets, context) {
  if (!gameSockets.has(gameId)) gameSockets.set(gameId, new Set());
  gameSockets.get(gameId).add(ws);
  ws.context = { ...ws.context, gameId, ...context };
}

function checkPassword(msg, s, ws, appPassword) {
  if (msg.password !== appPassword) {
    s(ws, { type: "error", code: "unauthorized", message: "Wrong password" });
    return false;
  }
  return true;
}

export const gameHandlers = {
  "create-game"(ws, msg, { gameSockets: gs, send: s, appPassword }) {
    if (!checkPassword(msg, s, ws, appPassword)) return;
    const { themeId, roomCode: customRoomCode, cardSize, autoDrawInterval } = msg;
    if (!themeId) {
      s(ws, { type: "error", code: "bad_request", message: "themeId required" });
      return;
    }
    const result = store.createGame(themeId, customRoomCode, cardSize, autoDrawInterval);
    if (result.error) {
      s(ws, { type: "error", code: "create_failed", message: result.error });
      return;
    }
    const game = store.getGame(result.gameId);
    register(ws, result.gameId, gs, { role: "host", hostToken: result.hostToken });
    const state = store.getGameState(game, { role: "host" });
    s(ws, {
      type: "game-created",
      gameId: result.gameId,
      roomCode: result.roomCode,
      hostToken: result.hostToken,
      game: state,
    });
  },

  "rejoin-host"(ws, msg, { gameSockets: gs, send: s }) {
    const { roomCode, hostToken } = msg;
    if (!roomCode || !hostToken) {
      s(ws, { type: "error", code: "bad_request", message: "roomCode and hostToken required" });
      return;
    }
    const result = store.rejoinHost(roomCode.trim().toUpperCase(), hostToken);
    if (result.error) {
      s(ws, { type: "error", code: "rejoin_failed", message: result.error });
      return;
    }
    const game = store.getGame(result.gameId);
    register(ws, result.gameId, gs, { role: "host", hostToken: result.hostToken });
    const state = store.getGameState(game, { role: "host" });
    s(ws, {
      type: "game-created",
      gameId: result.gameId,
      roomCode: result.roomCode,
      hostToken: result.hostToken,
      game: state,
    });
  },

  "rejoin-player"(ws, msg, { gameSockets: gs, send: s }) {
    const { roomCode, playerId } = msg;
    if (!roomCode || !playerId) {
      s(ws, { type: "error", code: "bad_request", message: "roomCode and playerId required" });
      return;
    }
    const result = store.rejoinPlayer(roomCode.trim().toUpperCase(), playerId);
    if (result.error) {
      s(ws, { type: "error", code: "rejoin_failed", message: result.error });
      return;
    }
    const game = store.getGame(result.gameId);
    register(ws, result.gameId, gs, { role: "player", playerId: result.playerId });
    const state = store.getGameState(game, { role: "player", playerId: result.playerId });
    s(ws, {
      type: "game-joined",
      gameId: result.gameId,
      roomCode: game.roomCode,
      playerId: result.playerId,
      card: result.card,
      game: state,
    });
  },

  "join-game"(ws, msg, { gameSockets: gs, send: s }) {
    // No password required — guests can join with just room code and name
    const { roomCode, playerName } = msg;
    if (!roomCode) {
      s(ws, { type: "error", code: "bad_request", message: "roomCode required" });
      return;
    }
    const result = store.joinGame(roomCode, playerName);
    if (result.error) {
      s(ws, { type: "error", code: "join_failed", message: result.error });
      return;
    }
    const game = store.getGame(result.gameId);
    register(ws, result.gameId, gs, { role: "player", playerId: result.playerId });
    const state = store.getGameState(game, { role: "player", playerId: result.playerId });
    s(ws, {
      type: "game-joined",
      gameId: result.gameId,
      roomCode: game.roomCode,
      playerId: result.playerId,
      card: result.card,
      game: state,
    });
    gs.get(result.gameId).forEach((w) => {
      const role = w.context?.role;
      const playerId = w.context?.playerId;
      const fullState = store.getGameState(game, role === "host" ? { role: "host" } : { role: "player", playerId });
      s(w, { type: "game-state", game: fullState });
    });
  },

  "restart-game"(ws, msg, { gameSockets: gs, send: s, appPassword }) {
    if (!checkPassword(msg, s, ws, appPassword)) return;
    const { gameId, hostToken } = msg;
    if (!gameId || !hostToken) {
      s(ws, { type: "error", code: "bad_request", message: "gameId and hostToken required" });
      return;
    }
    const result = store.restartGame(gameId, hostToken);
    if (result.error) {
      s(ws, { type: "error", code: "restart_failed", message: result.error });
      return;
    }
    const game = store.getGame(gameId);
    gs.get(gameId).forEach((w) => {
      const role = w.context?.role;
      const playerId = w.context?.playerId;
      if (role === "host") {
        s(w, { type: "game-state", game: store.getGameState(game, { role: "host" }) });
      } else {
        const state = store.getGameState(game, { role: "player", playerId });
        s(w, { type: "game-restarted", game: state, card: game.players.find((p) => p.playerId === playerId)?.card ?? [] });
      }
    });
  },

  "start-game"(ws, msg, { gameSockets: gs, send: s, appPassword }) {
    if (!checkPassword(msg, s, ws, appPassword)) return;
    const { gameId, hostToken } = msg;
    if (!gameId || !hostToken) {
      s(ws, { type: "error", code: "bad_request", message: "gameId and hostToken required" });
      return;
    }
    const result = store.startGame(gameId, hostToken);
    if (result.error) {
      s(ws, { type: "error", code: "start_failed", message: result.error });
      return;
    }
    const game = store.getGame(gameId);
    gs.get(gameId).forEach((w) => {
      const role = w.context?.role;
      const playerId = w.context?.playerId;
      const fullState = store.getGameState(game, role === "host" ? { role: "host" } : { role: "player", playerId });
      s(w, { type: "game-state", game: fullState });
    });
  },

  draw(ws, msg, { gameSockets: gs, send: s, appPassword }) {
    if (!checkPassword(msg, s, ws, appPassword)) return;
    const { gameId, hostToken } = msg;
    if (!gameId || !hostToken) {
      s(ws, { type: "error", code: "bad_request", message: "gameId and hostToken required" });
      return;
    }
    const result = store.draw(gameId, hostToken);
    if (result.error) {
      s(ws, { type: "error", code: "draw_failed", message: result.error });
      return;
    }
    const game = store.getGame(gameId);
    gs.get(gameId).forEach((w) => {
      s(w, { type: "draw", itemId: result.itemId, item: result.item });
      const role = w.context?.role;
      const playerId = w.context?.playerId;
      s(w, { type: "game-state", game: store.getGameState(game, role === "host" ? { role: "host" } : { role: "player", playerId }) });
    });
  },

  mark(ws, msg, { gameSockets: gs, send: s }) {
    const { gameId, playerId, itemId } = msg;
    if (!gameId || !playerId || !itemId) {
      s(ws, { type: "error", code: "bad_request", message: "gameId, playerId, and itemId required" });
      return;
    }
    const result = store.markItem(gameId, playerId, itemId);
    if (result.error) {
      s(ws, { type: "error", code: "mark_failed", message: result.error });
      return;
    }
    const game = store.getGame(gameId);
    gs.get(gameId).forEach((w) => {
      const role = w.context?.role;
      const pid = w.context?.playerId;
      s(w, { type: "game-state", game: store.getGameState(game, role === "host" ? { role: "host" } : { role: "player", playerId: pid }) });
    });
  },

  bingo(ws, msg, { gameSockets: gs, send: s }) {
    const { gameId, playerId } = msg;
    if (!gameId || !playerId) {
      s(ws, { type: "error", code: "bad_request", message: "gameId and playerId required" });
      return;
    }
    const result = store.bingo(gameId, playerId);
    if (result.error) {
      s(ws, { type: "error", code: "bingo_failed", message: result.error });
      return;
    }
    if (!result.valid) {
      s(ws, { type: "bingo-invalid" });
      return;
    }
    const game = store.getGame(gameId);
    gs.get(gameId).forEach((w) => {
      s(w, { type: "winner", playerId, playerName: result.playerName });
      const role = w.context?.role;
      const pid = w.context?.playerId;
      s(w, { type: "game-state", game: store.getGameState(game, role === "host" ? { role: "host" } : { role: "player", playerId: pid }) });
    });
  },
};
