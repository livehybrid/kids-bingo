import { useState, useEffect, useCallback, useRef } from "react";
import { createConnection, send, onMessage } from "./api/ws";
import Lobby from "./components/Lobby";
import GamePage from "./pages/GamePage";

const PASSWORD_STORAGE_KEY = "bird_bingo_password";
const HOST_TOKEN_PREFIX = "bird_bingo_host_";
const LAST_HOST_ROOM_KEY = "bird_bingo_last_room";
const PLAYER_SESSION_KEY = "bird_bingo_player";

function getHostTokenForRoom(roomCode) {
  try {
    return roomCode ? sessionStorage.getItem(HOST_TOKEN_PREFIX + roomCode.toUpperCase()) : null;
  } catch {
    return null;
  }
}

function setHostTokenForRoom(roomCode, token) {
  try {
    if (roomCode) {
      sessionStorage.setItem(HOST_TOKEN_PREFIX + roomCode.toUpperCase(), token);
      sessionStorage.setItem(LAST_HOST_ROOM_KEY, roomCode.toUpperCase());
    }
  } catch (_) {}
}

function getPlayerSession() {
  try {
    const raw = sessionStorage.getItem(PLAYER_SESSION_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return data?.roomCode && data?.playerId ? data : null;
  } catch {
    return null;
  }
}

function setPlayerSession({ roomCode, gameId, playerId, playerName }) {
  try {
    if (roomCode && playerId) {
      sessionStorage.setItem(PLAYER_SESSION_KEY, JSON.stringify({ roomCode, gameId, playerId, playerName: playerName || "Player" }));
    }
  } catch (_) {}
}

function clearPlayerSession() {
  try {
    sessionStorage.removeItem(PLAYER_SESSION_KEY);
  } catch (_) {}
}

export default function App() {
  const [screen, setScreen] = useState("lobby");
  const [game, setGame] = useState(null);
  const [role, setRole] = useState(null);
  const [gameId, setGameId] = useState(null);
  const [hostToken, setHostToken] = useState(null);
  const [playerId, setPlayerId] = useState(null);
  const [card, setCard] = useState(null);
  const [error, setError] = useState(null);
  const [password, setPasswordState] = useState(() => {
    if (typeof sessionStorage !== "undefined") return sessionStorage.getItem(PASSWORD_STORAGE_KEY) || "";
    return "";
  });
  const [hostLoggedIn, setHostLoggedIn] = useState(false);
  const rejoinAttempted = useRef(false);

  const setPassword = useCallback((value) => {
    setPasswordState(value);
    try {
      if (value) sessionStorage.setItem(PASSWORD_STORAGE_KEY, value);
      else sessionStorage.removeItem(PASSWORD_STORAGE_KEY);
    } catch (_) {}
  }, []);

  const verifyHostLogin = useCallback(async () => {
    setError(null);
    const res = await fetch("/api/verify-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (res.ok) {
      setHostLoggedIn(true);
    } else {
      setError("Wrong password");
    }
  }, [password]);

  const logoutHost = useCallback(() => {
    setHostLoggedIn(false);
    setError(null);
  }, []);

  useEffect(() => {
    createConnection();
    const unsub = onMessage((data) => {
      switch (data.type) {
        case "game-created":
          setGameId(data.gameId);
          setHostToken(data.hostToken);
          setGame(data.game);
          setRole("host");
          setScreen("game");
          setError(null);
          if (data.roomCode && typeof window !== "undefined") {
            setHostTokenForRoom(data.roomCode, data.hostToken);
            const url = new URL(window.location.href);
            url.searchParams.set("room", data.roomCode);
            window.history.pushState({ room: data.roomCode }, "", url.pathname + "?" + url.searchParams.toString());
          }
          break;
        case "game-joined":
          setGameId(data.gameId);
          setPlayerId(data.playerId);
          setCard(data.card);
          setGame(data.game);
          setRole("player");
          setScreen("game");
          setError(null);
          const roomCodeForSession = data.roomCode ?? data.game?.roomCode;
          if (roomCodeForSession && data.playerId && typeof window !== "undefined") {
            setPlayerSession({ roomCode: roomCodeForSession, gameId: data.gameId, playerId: data.playerId, playerName: data.game?.players?.find((p) => p.playerId === data.playerId)?.name });
          }
          break;
        case "game-state":
          setGame(data.game);
          break;
        case "game-restarted":
          setGame(data.game);
          setCard(data.card ?? null);
          setError(null);
          break;
        case "draw":
          setGame((g) => (g ? { ...g, drawn: [...(g.drawn || []), data.itemId] } : g));
          break;
        case "winner":
          setGame((g) => (g ? { ...g, winnerId: data.playerId } : g));
          break;
        case "bingo-invalid":
          setError("Your card isn't full yet!");
          break;
        case "error":
          if (data.code === "rejoin_failed") clearPlayerSession();
          setError(data.code === "unauthorized" ? "Wrong password" : (data.message || data.code));
          break;
        default:
          break;
      }
    });
    if (!rejoinAttempted.current && typeof window !== "undefined") {
      rejoinAttempted.current = true;
      const playerSession = getPlayerSession();
      if (playerSession) {
        send({ type: "rejoin-player", roomCode: playerSession.roomCode, playerId: playerSession.playerId });
      } else {
        const room = new URLSearchParams(window.location.search).get("room") || sessionStorage.getItem(LAST_HOST_ROOM_KEY);
        const token = room ? getHostTokenForRoom(room) : null;
        if (room && token) {
          send({ type: "rejoin-host", roomCode: String(room).trim().toUpperCase(), hostToken: token });
        }
      }
    }
    return unsub;
  }, []);

  const createGame = useCallback(async (themeId, customRoomCode, cardSize, autoDrawInterval = 15) => {
    setError(null);
    await send({ type: "create-game", themeId, roomCode: customRoomCode || undefined, cardSize: cardSize ?? 25, autoDrawInterval: autoDrawInterval ?? 0, password });
  }, [password]);

  const joinGame = useCallback(async (roomCode, playerName) => {
    setError(null);
    await send({ type: "join-game", roomCode: roomCode.trim().toUpperCase(), playerName: playerName?.trim() || "Player" });
  }, []);

  const rejoinHost = useCallback(async (roomCode) => {
    const token = getHostTokenForRoom(roomCode);
    if (!token) {
      setError("Cannot rejoin: host session expired. Create a new game.");
      return;
    }
    setError(null);
    try {
      await send({ type: "rejoin-host", roomCode: String(roomCode).trim().toUpperCase(), hostToken: token });
    } catch (err) {
      setError("Connection failed. Check your network and try again.");
    }
  }, []);

  const startGame = useCallback(async () => {
    if (!gameId || !hostToken) return;
    setError(null);
    await send({ type: "start-game", gameId, hostToken, password });
  }, [gameId, hostToken, password]);

  const draw = useCallback(async () => {
    if (!gameId || !hostToken) return;
    setError(null);
    await send({ type: "draw", gameId, hostToken, password });
  }, [gameId, hostToken, password]);

  const mark = useCallback(async (itemId) => {
    if (!gameId || !playerId) return;
    setError(null);
    await send({ type: "mark", gameId, playerId, itemId });
  }, [gameId, playerId]);

  const bingo = useCallback(async () => {
    if (!gameId || !playerId) return;
    setError(null);
    await send({ type: "bingo", gameId, playerId });
  }, [gameId, playerId]);

  const restartGame = useCallback(async () => {
    if (!gameId || !hostToken) return;
    setError(null);
    await send({ type: "restart-game", gameId, hostToken, password });
  }, [gameId, hostToken, password]);

  const leaveGame = useCallback(() => {
    const room = game?.roomCode;
    const wasPlayer = role === "player";
    setScreen("lobby");
    setGame(null);
    setRole(null);
    setGameId(null);
    setHostToken(null);
    setPlayerId(null);
    setCard(null);
    setError(null);
    if (typeof window !== "undefined") {
      if (room) {
        const url = new URL(window.location.href);
        url.searchParams.delete("room");
        const q = url.searchParams.toString();
        window.history.replaceState({}, "", url.pathname + (q ? "?" + q : ""));
      }
      if (wasPlayer) clearPlayerSession();
    }
  }, [game?.roomCode, role]);

  const rejoinRoomCode = typeof window !== "undefined"
    ? (new URLSearchParams(window.location.search).get("room") || sessionStorage.getItem(LAST_HOST_ROOM_KEY) || "")
    : "";
  const canRejoinHost = rejoinRoomCode && getHostTokenForRoom(rejoinRoomCode);
  const isJoinLink = typeof window !== "undefined" && !!new URLSearchParams(window.location.search).get("join");

  return (
    <div className="app">
      {screen === "lobby" && (
        <Lobby
          password={password}
          setPassword={setPassword}
          hostLoggedIn={hostLoggedIn}
          onLogin={verifyHostLogin}
          onLogout={logoutHost}
          onCreateGame={createGame}
          onJoinGame={joinGame}
          onRejoinHost={canRejoinHost ? rejoinHost : null}
          rejoinRoomCode={canRejoinHost ? rejoinRoomCode : null}
          isJoinLink={isJoinLink}
          error={error}
        />
      )}
      {screen === "game" && game && (
        <GamePage
          game={game}
          role={role}
          playerId={playerId}
          card={card}
          hostToken={hostToken}
          onStartGame={startGame}
          onDraw={draw}
          onBingo={bingo}
          onMark={mark}
          onRestart={restartGame}
          onLeave={leaveGame}
          error={error}
        />
      )}
    </div>
  );
}
