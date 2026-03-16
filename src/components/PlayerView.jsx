import { useMemo, useState, useEffect, useRef, useCallback } from "react";
import CardGrid from "./Shared/CardGrid";
import DrawReveal from "./DrawReveal";

export default function PlayerView({ game, playerId, card, onBingo, onMark, onLeave, error }) {
  const itemMap = useMemo(() => {
    const map = {};
    (game?.items || []).forEach((it) => (map[it.id] = it));
    return map;
  }, [game?.items]);

  const drawnIds = useMemo(() => new Set(game?.drawn || []), [game?.drawn]);
  const me = useMemo(() => game?.players?.find((p) => p.playerId === playerId), [game?.players, playerId]);
  const markedIds = useMemo(() => new Set(me?.marked || []), [me?.marked]);
  const cardItemIds = card || [];
  const cardSize = cardItemIds.length;
  const markedOnCard = cardItemIds.filter((id) => markedIds.has(id));
  const selected = markedOnCard.length;
  const remaining = cardSize - selected;
  const drawnNotMarked = cardItemIds.filter((id) => drawnIds.has(id) && !markedIds.has(id)).length;
  const isFull = cardSize > 0 && selected === cardSize;
  const currentDrawId = game?.drawn?.length ? game.drawn[game.drawn.length - 1] : null;
  const currentItem = currentDrawId && itemMap[currentDrawId] ? itemMap[currentDrawId] : null;

  const [revealItem, setRevealItem] = useState(null);
  const [currentDrawImgError, setCurrentDrawImgError] = useState(false);
  const prevDrawnLen = useRef(game?.drawn?.length ?? 0);

  useEffect(() => {
    const len = game?.drawn?.length ?? 0;
    if (len > prevDrawnLen.current && game?.items) {
      const lastId = game.drawn[len - 1];
      const item = itemMap[lastId] || { id: lastId, name: lastId, imageUrl: "" };
      setRevealItem(item);
    }
    prevDrawnLen.current = len;
  }, [game?.drawn, game?.items, itemMap]);

  useEffect(() => {
    setCurrentDrawImgError(false);
  }, [currentDrawId]);

  const winner = game?.winnerId ? game.players?.find((p) => p.playerId === game.winnerId) : null;
  const iWon = game?.winnerId === playerId;

  const handleRevealDone = useCallback(() => setRevealItem(null), []);

  return (
    <div className="app player-view-app">
      <div className="player-view-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
        <h1 style={{ margin: 0, fontSize: "1.25rem" }}>Your card</h1>
        <button onClick={onLeave} style={{ background: "var(--accent)" }}>Leave</button>
      </div>

      {winner && (
        <div className="winner-banner" style={{ flexShrink: 0 }}>
          {iWon ? "🎉 You won! Bingo!" : `${winner?.name || "Someone"} wins! Bingo!`}
        </div>
      )}

      <DrawReveal item={revealItem} onDone={handleRevealDone} />

      {!winner && currentItem && (
        <div className="draw-area" style={{ flexShrink: 0, marginBottom: "0.5rem" }}>
          <p style={{ margin: "0 0 0.25rem", color: "var(--muted)", fontSize: "0.85rem" }}>Current draw</p>
          <div className="current-draw">
            {currentItem.imageUrl && !currentDrawImgError ? (
              <img
                src={currentItem.imageUrl}
                alt={currentItem.name}
                onError={() => setCurrentDrawImgError(true)}
              />
            ) : (
              <span style={{ fontSize: "2rem" }}>🐦</span>
            )}
            <span className="name">{currentItem.name}</span>
          </div>
        </div>
      )}

      {!winner && (
        <>
          <div className="player-view-deck">
            <div className="card-grid-wrap">
              <CardGrid
                items={cardItemIds}
                markedIds={markedIds}
                drawnIds={drawnIds}
                itemMap={itemMap}
                onMark={onMark}
                columns={cardSize === 25 ? 5 : 4}
              />
            </div>
          </div>
          <div className="bingo-section">
            <button
              className="bingo-btn"
              onClick={onBingo}
              disabled={!isFull}
            title={isFull ? "Claim bingo!" : `Mark all ${cardSize} to call bingo`}
          >
            Bingo!
          </button>
          <p style={{ color: "var(--muted)", fontSize: "0.9rem", marginTop: "0.25rem" }}>
            {selected} / {cardSize} marked
          </p>
          <p className="player-stats" style={{ color: "var(--muted)", fontSize: "0.8rem", marginTop: "0.15rem" }}>
            {selected} selected · {remaining} remaining · {drawnNotMarked} drawn, tap to mark
          </p>
          </div>
        </>
      )}

      {error && <p className="error-msg">{error}</p>}
    </div>
  );
}
