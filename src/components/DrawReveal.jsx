import { useEffect, useState, useRef } from "react";

/**
 * Full-screen overlay: shows card BACK first, then flips to show the drawn card (front),
 * then hides after 3 seconds.
 */
export default function DrawReveal({ item, onDone }) {
  const [flipped, setFlipped] = useState(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (!item) return;
    setFlipped(false);
    const showBackMs = 500;
    const flipId = setTimeout(() => setFlipped(true), showBackMs);
    const doneId = setTimeout(() => {
      onDoneRef.current?.();
    }, 3000);
    return () => {
      clearTimeout(flipId);
      clearTimeout(doneId);
    };
  }, [item?.id]);

  if (!item) return null;

  return (
    <div className="draw-reveal-overlay" aria-live="polite">
      <div className="draw-reveal-container" key={item.id}>
        <div className={`draw-reveal-card ${flipped ? "flipped" : ""}`}>
          <div className="draw-reveal-card-inner back">
            <div className="draw-reveal-card-back-pattern">
              <span className="draw-reveal-card-back-text">BINGO</span>
            </div>
          </div>
          <div className="draw-reveal-card-inner front">
            {item.imageUrl ? (
              <img src={item.imageUrl} alt={item.name} />
            ) : (
              <span className="draw-reveal-emoji">🐦</span>
            )}
            <span className="draw-reveal-name">{item.name}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
