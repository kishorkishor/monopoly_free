import { useEffect, useState } from "react";
import type { BoardDef } from "@monopoly/shared";
import { APPEARANCES } from "@monopoly/shared";
import { useGameStore } from "../../store/gameStore";
import ActionBar from "../controls/ActionBar";
import AuctionPanel from "../controls/AuctionPanel";
import Dice3D from "../three/Dice3D";
import { Pawn } from "./TokenLayer";

export default function CenterArea({ board }: { board: BoardDef }) {
  const state = useGameStore((s) => s.state);
  const lastEvents = useGameStore((s) => s.lastEvents);
  const [rolling, setRolling] = useState(false);
  const [cardText, setCardText] = useState<string | null>(null);
  // keep the last roll on screen after the engine clears dice at turn end
  const [lastDice, setLastDice] = useState<[number, number] | null>(null);

  useEffect(() => {
    if (state?.dice) setLastDice(state.dice);
  }, [state?.dice]);

  useEffect(() => {
    if (lastEvents.some((e) => e.type === "DICE_ROLLED")) {
      setRolling(true);
      const t = setTimeout(() => setRolling(false), 550);
      return () => clearTimeout(t);
    }
  }, [lastEvents]);

  useEffect(() => {
    const card = lastEvents.find((e) => e.type === "CARD_DRAWN");
    if (card && card.type === "CARD_DRAWN") {
      setCardText(card.text);
      const t = setTimeout(() => setCardText(null), 5200);
      return () => clearTimeout(t);
    }
  }, [lastEvents]);

  if (!state) {
    return (
      <div className="center-area">
        <div className="board-title">Board preview</div>
        <h2 style={{ margin: 0 }}>{board.name}</h2>
      </div>
    );
  }

  const current = state.players[state.currentPlayerIdx];
  const app = APPEARANCES[current.appearance] ?? APPEARANCES[0];
  const winner = state.winnerId ? state.players.find((p) => p.id === state.winnerId) : null;

  return (
    <div className="center-area">
      <div className="board-title">{board.name}</div>

      {winner ? (
        <div className="winner-banner">🏆 {winner.name} wins the game!</div>
      ) : (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ width: 26, height: 26, display: "inline-flex" }}>
              <Pawn color={app.color} />
            </span>
            <strong style={{ fontSize: 17, color: app.color }}>{current.name}</strong>
            <span style={{ color: "var(--text-dim)", fontSize: 14 }}>
              {state.turnPhase === "roll" && "to roll"}
              {state.turnPhase === "buy" && "deciding to buy"}
              {state.turnPhase === "manage" && "managing"}
              {state.turnPhase === "auction" && "— auction!"}
              {state.turnPhase === "debt" && "must raise money"}
            </span>
          </div>

          <Dice3D dice={state.dice ?? lastDice} rolling={rolling} />

          {cardText && <div className="drawn-card">{cardText}</div>}

          {state.auction ? <AuctionPanel /> : <ActionBar />}
        </>
      )}
    </div>
  );
}
