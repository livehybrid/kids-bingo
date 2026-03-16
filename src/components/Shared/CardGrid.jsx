import { useState, useCallback } from "react";

/**
 * Renders a bingo card (12 or 25 items). items = array of theme items (id, name, imageUrl).
 * markedIds, drawnIds, itemMap, onMark. columns = 4 (3×4) or 5 (5×5); default from items.length.
 */
export default function CardGrid({ items, markedIds, drawnIds, itemMap, onMark, columns }) {
  const cols = columns ?? ((items?.length === 25) ? 5 : 4);
  const [imageErrors, setImageErrors] = useState(() => new Set());
  const markError = useCallback((id) => {
    setImageErrors((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
  }, []);

  const markedSet = Array.isArray(markedIds)
    ? new Set(markedIds)
    : markedIds instanceof Set
    ? markedIds
    : new Set();
  const drawnSet = Array.isArray(drawnIds)
    ? new Set(drawnIds)
    : drawnIds instanceof Set
    ? drawnIds
    : new Set();

  const list = (items || []).map((it) => {
    if (typeof it === "string") {
      const full = itemMap?.[it] || { id: it, name: it, imageUrl: "" };
      return full;
    }
    return it;
  });

  return (
    <div className={`card-grid card-grid-cols-${cols}`}>
      {list.map((item) => {
        const showImg = item.imageUrl && !imageErrors.has(item.id);
        const canMark = onMark && drawnSet.has(item.id) && !markedSet.has(item.id);
        const className = `card-cell ${markedSet.has(item.id) ? "marked" : ""} ${canMark ? "clickable" : ""}`;
        return (
          <div
            key={item.id}
            className={className}
            role={canMark ? "button" : undefined}
            tabIndex={canMark ? 0 : undefined}
            onClick={canMark ? () => onMark(item.id) : undefined}
            onKeyDown={canMark ? (e) => e.key === "Enter" && onMark(item.id) : undefined}
            aria-label={canMark ? `Mark ${item.name} as found` : undefined}
          >
            {showImg ? (
              <img
                src={item.imageUrl}
                alt={item.name}
                onError={() => markError(item.id)}
              />
            ) : (
              <span style={{ fontSize: "2rem" }}>🐦</span>
            )}
            <span className="name">{item.name}</span>
          </div>
        );
      })}
    </div>
  );
}
