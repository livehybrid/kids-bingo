import { useState, useMemo, useEffect } from "react";
import CardGrid from "./Shared/CardGrid";

export default function HostView({ game, onStartGame, onDraw, onRestart, onLeave, error }) {
  const [previewPlayer, setPreviewPlayer] = useState(null);
  const [currentDrawImgError, setCurrentDrawImgError] = useState(false);

  const currentDrawId = game?.drawn?.length ? game.drawn[game.drawn.length - 1] : null;
  useEffect(() => {
    setCurrentDrawImgError(false);
  }, [currentDrawId]);

  const itemMap = useMemo(() => {
    const map = {};
    (game?.items || []).forEach((it) => (map[it.id] = it));
    return map;
  }, [game?.items]);

  const currentItem = currentDrawId && itemMap[currentDrawId] ? itemMap[currentDrawId] : null;
  const winner = game?.winnerId ? game.players?.find((p) => p.playerId === game.winnerId) : null;
  const drawnCount = game?.drawn?.length ?? 0;
  const themeItemCount = game?.items?.length ?? 64;
  const canDraw = game?.started && !winner && drawnCount < themeItemCount;
  const bagCount = themeItemCount - drawnCount;
  const gameOver = !!winner || (game?.started && bagCount <= 0);
  const autoDrawInterval = game?.autoDrawInterval ?? 0;

  useEffect(() => {
    if (!autoDrawInterval || !canDraw || !onDraw) return;
    const id = setInterval(() => {
      onDraw();
    }, autoDrawInterval * 1000);
    return () => clearInterval(id);
  }, [autoDrawInterval, canDraw, onDraw]);

  const shareUrl = typeof window !== "undefined" && game?.roomCode
    ? `${window.location.origin}${(window.location.pathname || "/").replace(/\/$/, "") || "/"}?join=${game.roomCode}`
    : "";
  const [copied, setCopied] = useState(false);
  const copyLink = async () => {
    if (!shareUrl) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        return;
      }
    } catch (_) { /* clipboard API failed, try fallback */ }
    const input = document.querySelector(".host-bar .link-share input");
    if (input) {
      input.select();
      input.setSelectionRange(0, 99999);
      try {
        if (document.execCommand("copy")) {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }
      } catch (_) {}
    }
  };

  const playerToPreview = previewPlayer && game?.players?.find((p) => p.playerId === previewPlayer);

  return (
    <div className="app">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem", marginBottom: "1rem" }}>
        <h1 style={{ margin: 0 }}>Host — {game?.themeName || "Bingo"}</h1>
        <button onClick={onLeave} style={{ background: "var(--accent)" }}>Leave</button>
      </div>

      <div className="host-bar">
        <span style={{ color: "var(--muted)" }}>Room code</span>
        <span className="room-code">{game?.roomCode || "—"}</span>
        <button className="copy-btn" onClick={copyLink} disabled={!shareUrl}>{copied ? "Copied!" : "Copy link"}</button>
        <div className="link-share" style={{ width: "100%", marginTop: "0.25rem" }}>
          <input type="text" readOnly value={shareUrl} />
        </div>
      </div>

      {!game?.started && (
        <div style={{ marginBottom: "1rem" }}>
          <button onClick={onStartGame}>Start game</button>
          <p style={{ color: "var(--muted)", fontSize: "0.9rem", marginTop: "0.5rem" }}>
            Wait for players to join, then start.
          </p>
        </div>
      )}

      {winner && (
        <div className="winner-banner">
          🎉 {winner.name} wins! Bingo!
          {onRestart && (
            <div style={{ marginTop: "1rem" }}>
              <button type="button" onClick={onRestart}>New game (same players)</button>
            </div>
          )}
        </div>
      )}

      {gameOver && !winner && onRestart && (
        <div className="winner-banner" style={{ background: "var(--surface)" }}>
          <p style={{ margin: 0 }}>No more cards to draw.</p>
          <button type="button" onClick={onRestart} style={{ marginTop: "0.75rem" }}>New game (same players)</button>
        </div>
      )}

      {game?.started && !winner && (
        <div className="draw-area">
          {autoDrawInterval > 0 && (
            <p style={{ color: "var(--muted)", fontSize: "0.9rem", margin: "0 0 0.5rem" }}>
              Auto-drawing every {autoDrawInterval}s
            </p>
          )}
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", justifyContent: "center" }}>
            <button onClick={onDraw} disabled={!canDraw}>
              Draw next ({bagCount} left)
            </button>
            {onRestart && (
              <button type="button" onClick={onRestart} style={{ background: "var(--accent)" }}>Restart game</button>
            )}
          </div>
          {currentItem && (
            <div className="current-draw" style={{ marginTop: "1rem" }}>
              {currentItem.imageUrl && !currentDrawImgError ? (
                <img
                  src={currentItem.imageUrl}
                  alt={currentItem.name}
                  onError={() => setCurrentDrawImgError(true)}
                />
              ) : (
                <span style={{ fontSize: "3rem" }}>🐦</span>
              )}
              <span className="name">{currentItem.name}</span>
            </div>
          )}
          {game.drawn?.length > 0 && (
            <div className="drawn-list">
              {game.drawn.map((id) => {
                const it = itemMap[id];
                return <span key={id} className="chip">{it?.name || id}</span>;
              })}
            </div>
          )}
        </div>
      )}

      <div className="players-list">
        <h3>Players ({game?.players?.length || 0})</h3>
        {game?.players?.map((p) => {
          const pMarked = (p.marked || []).length;
          const pCardLen = (p.card || []).length;
          const pRemaining = pCardLen - pMarked;
          const drawnSet = new Set(game?.drawn || []);
          const pDrawnNotMarked = (p.card || []).filter((id) => drawnSet.has(id) && !(p.marked || []).includes(id)).length;
          return (
            <div key={p.playerId} className="player-row">
              <div className="player-row-info">
                <span>{p.name}</span>
                <span className="player-row-stats">
                  {pMarked} selected · {pRemaining} left · {pDrawnNotMarked} drawn, not marked
                </span>
              </div>
              <button type="button" onClick={() => setPreviewPlayer(p.playerId)}>
                Preview card
              </button>
            </div>
          );
        })}
      </div>

      {playerToPreview && (
        <div className="modal-overlay" onClick={() => setPreviewPlayer(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>{playerToPreview.name}’s card</h3>
            <CardGrid items={playerToPreview.card} markedIds={new Set(playerToPreview.marked || [])} itemMap={itemMap} columns={playerToPreview.card?.length === 25 ? 5 : 4} />
            <button className="close-btn" onClick={() => setPreviewPlayer(null)}>Close</button>
          </div>
        </div>
      )}

      {error && <p className="error-msg">{error}</p>}
    </div>
  );
}
