import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useGameStore } from "../store/gameStore";
import { LocalGameDriver } from "../game/localDriver";
import { getAppearance, getLocalOptions, getNickname } from "../game/session";
import Board from "../components/board/Board";
import PlayerSidebar from "../components/panels/PlayerSidebar";
import GameLog from "../components/panels/GameLog";
import PropertyDialog from "../components/dialogs/PropertyDialog";
import TradeDialog from "../components/dialogs/TradeDialog";
import MuteButton from "../components/controls/MuteButton";

export default function LocalGamePage() {
  const attach = useGameStore((s) => s.attach);
  const board = useGameStore((s) => s.board);
  const state = useGameStore((s) => s.state);

  // driver lives inside the effect so StrictMode's double-mount gets a fresh one
  useEffect(() => {
    const opts = getLocalOptions();
    const driver = new LocalGameDriver({
      nickname: getNickname() || "You",
      appearance: getAppearance(),
      botCount: opts.botCount,
      settings: opts.settings,
    });
    const detach = attach(driver, driver.boardDef);
    driver.start();
    return detach;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!board) return null;

  return (
    <div className="game-layout">
      <div className="board-wrap">
        <Board board={board} state={state} />
      </div>
      <div className="side-panel">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <Link to="/" style={{ color: "var(--text-dim)", fontSize: 13 }}>← Leave game</Link>
          <MuteButton />
          <span className="timer-pill">Practice vs bots</span>
        </div>
        <PlayerSidebar />
        <GameLog />
      </div>
      <PropertyDialog />
      <TradeDialog />
    </div>
  );
}
