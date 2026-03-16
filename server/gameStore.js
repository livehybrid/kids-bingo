import crypto from "crypto";
import { loadTheme } from "./themesLoader.js";

const CODES = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I
const CODE_LEN = 6;

/** @type {Map<string, Game>} */
const games = new Map();

/** @typedef { { gameId: string, roomCode: string, themeId: string, hostToken: string, cardSize: number, autoDrawInterval: number, bag: string[], drawn: string[], players: Player[], started: boolean, winnerId: string | null } } Game */
/** @typedef { { playerId: string, name: string, card: string[], marked: Set<string> } } Player */

function randomCode() {
  let s = "";
  for (let i = 0; i < CODE_LEN; i++) {
    s += CODES[crypto.randomInt(0, CODES.length)];
  }
  return s;
}

function shuffle(arr) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function pickN(arr, n) {
  const shuffled = shuffle([...arr]);
  return shuffled.slice(0, n);
}

const ROOM_CODE_REGEX = /^[A-Za-z0-9]{4,8}$/;

const DEFAULT_CARD_SIZE = 25;
const CARD_SIZE_OPTIONS = [12, 25];

/**
 * @param {string} themeId
 * @param {string} [customRoomCode] Optional room code (4–8 alphanumeric). Must be unique.
 * @param {number} [cardSize] Number of cells per card (12 = 3×4, 25 = 5×5). Default 25.
 * @param {number} [autoDrawInterval] Seconds between auto-draws (0 = off). Default 15.
 * @returns {{ gameId: string, roomCode: string, hostToken: string } | { error: string }}
 */
export function createGame(themeId, customRoomCode, cardSize = DEFAULT_CARD_SIZE, autoDrawInterval = 15) {
  const theme = loadTheme(themeId);
  const itemIds = theme.items.map((it) => it.id);
  const size = CARD_SIZE_OPTIONS.includes(cardSize) ? cardSize : DEFAULT_CARD_SIZE;
  let roomCode;
  if (customRoomCode && typeof customRoomCode === "string") {
    const trimmed = customRoomCode.trim();
    if (!ROOM_CODE_REGEX.test(trimmed)) return { error: "Room code must be 4–8 letters or numbers" };
    const upper = trimmed.toUpperCase();
    if (Array.from(games.values()).some((g) => g.roomCode === upper)) return { error: "Room code already in use" };
    roomCode = upper;
  } else {
    do {
      roomCode = randomCode();
    } while (Array.from(games.values()).some((g) => g.roomCode === roomCode));
  }

  const gameId = crypto.randomUUID();
  const hostToken = crypto.randomBytes(16).toString("hex");
  const game = {
    gameId,
    roomCode,
    themeId,
    hostToken,
    cardSize: size,
    autoDrawInterval: typeof autoDrawInterval === "number" && autoDrawInterval >= 0 ? autoDrawInterval : 0,
    bag: shuffle([...itemIds]),
    drawn: [],
    players: [],
    started: false,
    winnerId: null,
  };
  games.set(gameId, game);
  return { gameId, roomCode, hostToken };
}

/**
 * @param {string} roomCode
 * @param {string} playerName
 * @returns {{ gameId: string, playerId: string, card: string[] } | { error: string }}
 */
export function joinGame(roomCode, playerName) {
  const game = Array.from(games.values()).find((g) => g.roomCode.toUpperCase() === roomCode.toUpperCase());
  if (!game) return { error: "Room not found" };
  const theme = loadTheme(game.themeId);
  const itemIds = theme.items.map((it) => it.id);
  const cardSize = game.cardSize ?? DEFAULT_CARD_SIZE;
  const card = pickN(itemIds, cardSize);
  const playerId = crypto.randomUUID();
  game.players.push({
    playerId,
    name: (playerName || "Player").trim().slice(0, 32),
    card,
    marked: new Set(),
  });
  return { gameId: game.gameId, playerId, card };
}

/**
 * @param {string} gameId
 * @param {string} hostToken
 * @returns {{ ok: boolean, error?: string }}
 */
export function startGame(gameId, hostToken) {
  const game = games.get(gameId);
  if (!game) return { error: "Game not found" };
  if (game.hostToken !== hostToken) return { error: "Not the host" };
  if (game.started) return { error: "Already started" };
  game.started = true;
  return { ok: true };
}

/**
 * @param {string} gameId
 * @param {string} hostToken
 * @returns {{ itemId?: string, item?: { id: string, name: string, imageUrl: string }, error?: string }}
 */
export function draw(gameId, hostToken) {
  const game = games.get(gameId);
  if (!game) return { error: "Game not found" };
  if (game.hostToken !== hostToken) return { error: "Not the host" };
  if (!game.started) return { error: "Game not started" };
  if (game.winnerId) return { error: "Game over" };
  if (game.bag.length === 0) return { error: "No more items in bag" };
  const itemId = game.bag.shift();
  game.drawn.push(itemId);
  const theme = loadTheme(game.themeId);
  const item = theme.items.find((i) => i.id === itemId);
  return { itemId, item: item || { id: itemId, name: itemId, imageUrl: "" } };
}

/**
 * @param {string} gameId
 * @param {string} playerId
 * @returns {{ valid: boolean, playerName?: string, error?: string }}
 */
export function bingo(gameId, playerId) {
  const game = games.get(gameId);
  if (!game) return { error: "Game not found" };
  if (game.winnerId) return { valid: false, error: "Game already has a winner" };
  const player = game.players.find((p) => p.playerId === playerId);
  if (!player) return { error: "Player not found" };
  const drawnSet = new Set(game.drawn);
  const allMarked = player.card.every((id) => player.marked.has(id));
  if (!allMarked) return { valid: false };
  game.winnerId = playerId;
  return { valid: true, playerName: player.name };
}

/**
 * Get game state for client. For host: full players with cards. For player: own card only, others just name.
 * @param {Game} game
 * @param {{ role: 'host'|'player', playerId?: string }} context
 */
export function getGameState(game, context) {
  const theme = loadTheme(game.themeId);
  const isHost = context.role === "host";
  const players = game.players.map((p) => {
    const base = { playerId: p.playerId, name: p.name, markedCount: p.marked.size };
    if (isHost) {
      return { ...base, card: p.card, marked: Array.from(p.marked) };
    }
    if (p.playerId === context.playerId) {
      return { ...base, card: p.card, marked: Array.from(p.marked) };
    }
    return { ...base };
  });
  return {
    gameId: game.gameId,
    roomCode: game.roomCode,
    themeId: game.themeId,
    themeName: theme.name,
    cardSize: game.cardSize ?? DEFAULT_CARD_SIZE,
    autoDrawInterval: game.autoDrawInterval ?? 0,
    items: theme.items,
    drawn: game.drawn,
    players,
    started: game.started,
    winnerId: game.winnerId,
  };
}

export function getGame(gameId) {
  return games.get(gameId);
}

/**
 * Restart the game: same room and players, new round (new cards, cleared drawn/winner).
 * @param {string} gameId
 * @param {string} hostToken
 */
export function restartGame(gameId, hostToken) {
  const game = games.get(gameId);
  if (!game) return { error: "Game not found" };
  if (game.hostToken !== hostToken) return { error: "Not the host" };
  const theme = loadTheme(game.themeId);
  const itemIds = theme.items.map((it) => it.id);
  const cardSize = game.cardSize ?? DEFAULT_CARD_SIZE;
  game.bag = shuffle([...itemIds]);
  game.drawn = [];
  game.winnerId = null;
  game.started = false;
  for (const p of game.players) {
    p.card = pickN(itemIds, cardSize);
    p.marked = new Set();
  }
  return { ok: true };
}

/**
 * Rejoin as host by room code + hostToken. Client persists hostToken in sessionStorage.
 */
export function rejoinHost(roomCode, hostToken) {
  const game = Array.from(games.values()).find((g) => g.roomCode.toUpperCase() === roomCode.toUpperCase());
  if (!game) return { error: "Room not found" };
  if (game.hostToken !== hostToken) return { error: "Not the host for this game" };
  return { gameId: game.gameId, roomCode: game.roomCode, hostToken: game.hostToken };
}

/**
 * Rejoin as player by room code + playerId (e.g. after refresh). Returns current game state and the player's card.
 * @param {string} roomCode
 * @param {string} playerId
 * @returns {{ gameId: string, playerId: string, card: string[] } | { error: string }}
 */
export function rejoinPlayer(roomCode, playerId) {
  const game = Array.from(games.values()).find((g) => g.roomCode.toUpperCase() === roomCode.toUpperCase());
  if (!game) return { error: "Room not found" };
  const player = game.players.find((p) => p.playerId === playerId);
  if (!player) return { error: "Player not found in this game" };
  return {
    gameId: game.gameId,
    playerId: player.playerId,
    card: player.card,
  };
}

/**
 * Mark an item on a player's card. Only allowed if the item is in game.drawn and on the player's card.
 */
export function markItem(gameId, playerId, itemId) {
  const game = games.get(gameId);
  if (!game) return { error: "Game not found" };
  const player = game.players.find((p) => p.playerId === playerId);
  if (!player) return { error: "Player not found" };
  if (!game.drawn.includes(itemId)) return { error: "Item not drawn yet" };
  if (!player.card.includes(itemId)) return { error: "Item not on your card" };
  player.marked.add(itemId);
  return { ok: true };
}
