import { useState, useEffect } from "react";

export default function Lobby({ password, setPassword, hostLoggedIn, onLogin, onLogout, onCreateGame, onJoinGame, onRejoinHost, rejoinRoomCode, isJoinLink, error }) {
  const [themes, setThemes] = useState([]);
  const [createTheme, setCreateTheme] = useState("");
  const [createRoomCode, setCreateRoomCode] = useState("");
  const [createCardSize, setCreateCardSize] = useState(25);
  const [autoDraw, setAutoDraw] = useState(true);
  const [joinCode, setJoinCode] = useState("");
  const [joinName, setJoinName] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const join = params.get("join");
    if (join) setJoinCode(join.toUpperCase().slice(0, 6));
  }, []);

  useEffect(() => {
    fetch("/api/themes")
      .then((r) => r.json())
      .then((list) => {
        setThemes(Array.isArray(list) ? list : []);
        if (Array.isArray(list) && list.length) setCreateTheme((prev) => prev || list[0].id);
      })
      .catch(() => setThemes([]));
  }, []);

  const handleCreate = (e) => {
    e.preventDefault();
    const room = createRoomCode.trim() || undefined;
    const autoDrawInterval = autoDraw ? 15 : 0;
    onCreateGame(createTheme || themes[0]?.id, room, createCardSize, autoDrawInterval);
  };

  const handleJoin = (e) => {
    e.preventDefault();
    onJoinGame(joinCode, joinName);
  };

  return (
    <div className="lobby">
      <h1>Kidz Bingo</h1>
      <p style={{ color: "var(--muted)", margin: 0 }}>
        {isJoinLink ? "Enter your name and join the game." : "Join as a guest or log in to create and run a game."}
      </p>

      {!isJoinLink && (
        <>
          <section className="lobby-section">
            <h2>Host login</h2>
            {hostLoggedIn ? (
              <>
                <p style={{ margin: 0 }}>Logged in. You can create and manage games.</p>
                <button type="button" onClick={onLogout} style={{ marginTop: "0.5rem" }}>Logout</button>
              </>
            ) : (
              <>
                <label>Password (to create and manage games)</label>
                <input
                  type="password"
                  placeholder="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && onLogin()}
                  autoComplete="current-password"
                />
                <button type="button" onClick={onLogin} style={{ marginTop: "0.5rem" }}>Login</button>
              </>
            )}
          </section>

          {onRejoinHost && rejoinRoomCode && (
            <section className="lobby-section">
              <h2>Rejoin your game</h2>
              <p style={{ color: "var(--muted)", margin: "0 0 0.75rem", fontSize: "0.9rem" }}>
                You have an active game (room {rejoinRoomCode}). Rejoin as host.
              </p>
              <button type="button" onClick={() => onRejoinHost(rejoinRoomCode)} style={{ width: "100%" }}>
                Rejoin as host
              </button>
            </section>
          )}

          {hostLoggedIn && (
            <section className="lobby-section">
              <h2>Create game</h2>
              <form onSubmit={handleCreate}>
                <label>Theme</label>
                <select
                  value={createTheme}
                  onChange={(e) => setCreateTheme(e.target.value)}
                  required
                >
                  {themes.length === 0 && <option value="">Loading…</option>}
                  {themes.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <label>Grid size</label>
                <select
                  value={createCardSize}
                  onChange={(e) => setCreateCardSize(Number(e.target.value))}
                >
                  <option value={25}>5×5 (25 cards)</option>
                  <option value={12}>3×4 (12 cards)</option>
                </select>
                <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginTop: "0.5rem" }}>
                  <input
                    type="checkbox"
                    checked={autoDraw}
                    onChange={(e) => setAutoDraw(e.target.checked)}
                  />
                  Auto-draw every 15 seconds
                </label>
                <label>Room code (optional, 4–8 letters/numbers)</label>
                <input
                  type="text"
                  placeholder="Leave blank for random"
                  value={createRoomCode}
                  onChange={(e) => setCreateRoomCode(e.target.value.replace(/[^A-Za-z0-9]/g, "").slice(0, 8))}
                  maxLength={8}
                />
                <button type="submit">Create game</button>
              </form>
            </section>
          )}
        </>
      )}

      <section className="lobby-section">
        <h2>Join game</h2>
        <form onSubmit={handleJoin}>
          <label>Room code</label>
          <input
            type="text"
            placeholder="e.g. ABC123"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 6))}
            maxLength={6}
          />
          <label>Your name</label>
          <input
            type="text"
            placeholder="Player"
            value={joinName}
            onChange={(e) => setJoinName(e.target.value)}
          />
          <button type="submit">Join</button>
        </form>
      </section>

      {error && <p className="error-msg">{error}</p>}
    </div>
  );
}
