import { useGameStore } from "../../store/gameStore";
import { logText } from "../../game/logText";

export default function GameLog() {
  const { board, state, log } = useGameStore();
  if (!board) return null;
  return (
    <div className="card" style={{ padding: 10, flex: "1 1 140px", display: "flex", flexDirection: "column", minHeight: 120 }}>
      <div className="section-label">Game log</div>
      <div className="game-log">
        {[...log].reverse().map((entry) => {
          const text = logText(entry.event, state, board);
          if (!text) return null;
          return <div key={entry.id}>{text}</div>;
        })}
      </div>
    </div>
  );
}
