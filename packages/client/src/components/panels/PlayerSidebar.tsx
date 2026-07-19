import { useEffect, useRef, useState } from "react";
import { APPEARANCES, playerProperties, posOfTileId } from "@monopoly/shared";
import { useGameStore } from "../../store/gameStore";
import { useUiStore } from "../../store/uiStore";
import { useRoomStore } from "../../store/roomStore";
import { getSocket } from "../../net/socket";
import { Pawn } from "../board/TokenLayer";

/** cash readout that flashes green/red on change */
function CashAmount({ value }: { value: number }) {
  const prev = useRef(value);
  const [flash, setFlash] = useState<"" | "flash-up" | "flash-down">("");
  useEffect(() => {
    if (value !== prev.current) {
      setFlash(value > prev.current ? "flash-up" : "flash-down");
      prev.current = value;
      const t = setTimeout(() => setFlash(""), 750);
      return () => clearTimeout(t);
    }
  }, [value]);
  return <div className={`player-cash ${flash}`}>${value}</div>;
}

export default function PlayerSidebar() {
  const { driver, board, state } = useGameStore();
  const selectTile = useUiStore((s) => s.selectTile);
  const roomView = useRoomStore((s) => s.view);
  const kickVote = useRoomStore((s) => s.kickVote);
  if (!board || !state) return null;
  const me = driver?.myPlayerId;
  const isOnline = roomView !== null && roomView.phase !== "lobby";
  const mePlayer = state.players.find((p) => p.id === me);

  const surrender = () => {
    if (me && window.confirm("Surrender and leave the game?")) {
      void driver?.dispatch({ type: "SURRENDER", playerId: me });
    }
  };

  return (
    <div className="card" style={{ padding: 10, display: "flex", flexDirection: "column", gap: 6 }}>
      <div className="section-label">Players</div>
      {state.players.map((p, idx) => {
        const app = APPEARANCES[p.appearance] ?? APPEARANCES[0];
        const props = playerProperties(state, board, p.id);
        return (
          <div key={p.id}>
            <div
              className={`player-row${idx === state.currentPlayerIdx ? " current" : ""}${p.bankrupt ? " bankrupt" : ""}`}
              style={{ borderLeft: `4px solid ${app.color}` }}
            >
              <span className="player-avatar" style={{ background: `${app.color}22` }}>
                <Pawn color={app.color} size="80%" />
              </span>
              <div style={{ minWidth: 0 }}>
                <div className="player-name" style={{ color: p.bankrupt ? undefined : app.color }}>
                  {p.name}
                  {p.id === me && <span style={{ color: "var(--text-dim)", fontWeight: 400 }}> (you)</span>}
                  {p.isBot && <span style={{ color: "var(--text-dim)", fontSize: 11 }}> 🤖</span>}
                  {p.inPrison && " 🔒"}
                  {p.getOutCards > 0 && ` 🎫×${p.getOutCards}`}
                  {!p.connected && !p.isBot && " ⚠️"}
                  {isOnline && !p.isBot && p.id !== me && !p.bankrupt && (
                    <button
                      className="btn btn-sm"
                      style={{ marginLeft: 6, padding: "1px 6px", fontSize: 10 }}
                      title="Vote to kick this player"
                      onClick={() => getSocket().emit("room:kick-vote", p.id)}
                    >
                      kick{kickVote?.targetId === p.id ? ` ${kickVote.votes}/${kickVote.needed}` : ""}
                    </button>
                  )}
                </div>
                {props.length > 0 && (
                  <div className="player-props">
                    {props.map((tile) => {
                      const owned = state.properties[tile.id]!;
                      const color =
                        tile.kind === "property"
                          ? board.groups[tile.group]?.color
                          : tile.kind === "airport"
                            ? "#94a3b8"
                            : "#38bdf8";
                      return (
                        <div
                          key={tile.id}
                          className={`prop-chip${owned.mortgaged ? " mortgaged" : ""}`}
                          style={{ background: color }}
                          title={tile.name}
                          onClick={() => selectTile(posOfTileId(board, tile.id))}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
              <CashAmount value={p.cash} />
            </div>
          </div>
        );
      })}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        {mePlayer && !mePlayer.bankrupt && state.phase === "playing" ? (
          <button className="btn btn-sm" style={{ fontSize: 11, color: "var(--danger)" }} onClick={surrender}>
            🏳 Surrender
          </button>
        ) : <span />}
        {state.settings.vacationCash && (
          <div style={{ fontSize: 13, color: "var(--text-dim)", textAlign: "right" }}>
            🏝️ Vacation pot: <strong style={{ color: "var(--gold)" }}>${state.vacationPot}</strong>
          </div>
        )}
      </div>
    </div>
  );
}
