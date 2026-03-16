import HostView from "../components/HostView";
import PlayerView from "../components/PlayerView";

export default function GamePage({
  game,
  role,
  playerId,
  card,
  hostToken,
  onStartGame,
  onDraw,
  onBingo,
  onMark,
  onRestart,
  onLeave,
  error,
}) {
  return (
    <>
      {role === "host" && (
        <HostView
          game={game}
          onStartGame={onStartGame}
          onDraw={onDraw}
          onRestart={onRestart}
          onLeave={onLeave}
          error={error}
        />
      )}
      {role === "player" && (
        <PlayerView
          game={game}
          playerId={playerId}
          card={card}
          onBingo={onBingo}
          onMark={onMark}
          onLeave={onLeave}
          error={error}
        />
      )}
    </>
  );
}
