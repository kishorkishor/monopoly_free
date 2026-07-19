import { useState } from "react";
import { isOwnable, legalActions, tileAt } from "@monopoly/shared";
import { useGameStore } from "../../store/gameStore";
import { useUiStore } from "../../store/uiStore";

/** buttons derived from legalActions — the UI can never offer an illegal move */
export default function ActionBar() {
  const { driver, board, state } = useGameStore();
  const openTrade = useUiStore((s) => s.openTrade);
  const [error, setError] = useState<string | null>(null);

  if (!driver || !board || !state || state.phase === "ended") return null;
  const me = driver.myPlayerId;
  const player = state.players.find((p) => p.id === me);
  if (!player || player.bankrupt) return null;

  const kinds = legalActions(state, board, me);
  const act = async (action: Parameters<typeof driver.dispatch>[0]) => {
    setError(null);
    const res = await driver.dispatch(action);
    if (!res.ok && res.error) {
      setError(res.error);
      setTimeout(() => setError(null), 3000);
    }
  };

  const buyTile = state.turnPhase === "buy" ? tileAt(board, player.pos) : null;
  const debt = state.debts[0];
  const myDebt = debt && debt.debtorId === me ? debt : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "center" }}>
      {myDebt && (
        <div style={{ color: "var(--danger)", fontSize: 14, fontWeight: 600 }}>
          You owe ${myDebt.amount}! Sell or mortgage from your properties, or declare bankruptcy.
        </div>
      )}
      <div className="action-bar">
        {kinds.includes("ROLL") && (
          <button className="btn btn-green" onClick={() => act({ type: "ROLL", playerId: me, dice: [1, 1] })}>
            🎲 Roll dice
          </button>
        )}
        {kinds.includes("PAY_PRISON_FINE") && (
          <button className="btn btn-gold" onClick={() => act({ type: "PAY_PRISON_FINE", playerId: me })}>
            Pay ${board.prisonFine} fine
          </button>
        )}
        {kinds.includes("USE_PRISON_CARD") && (
          <button className="btn btn-gold" onClick={() => act({ type: "USE_PRISON_CARD", playerId: me })}>
            Use get-out card
          </button>
        )}
        {kinds.includes("BUY") && buyTile && isOwnable(buyTile) && (
          <button className="btn btn-green" onClick={() => act({ type: "BUY", playerId: me })}>
            Buy {buyTile.name} (${buyTile.price})
          </button>
        )}
        {kinds.includes("SKIP_BUY") && (
          <button className="btn" onClick={() => act({ type: "SKIP_BUY", playerId: me })}>
            {state.settings.auctionOnSkip ? "Auction it" : "Skip"}
          </button>
        )}
        {kinds.includes("END_TURN") && (
          <button className="btn btn-primary" onClick={() => act({ type: "END_TURN", playerId: me })}>
            {state.rolledDoubles ? "Roll again ➜" : "End turn"}
          </button>
        )}
        {kinds.includes("PROPOSE_TRADE") && state.players.some((p) => p.id !== me && !p.bankrupt) && (
          <button className="btn btn-sm" onClick={() => openTrade()}>
            🤝 Trade
          </button>
        )}
        {kinds.includes("DECLARE_BANKRUPTCY") && myDebt && (
          <button className="btn btn-danger" onClick={() => act({ type: "DECLARE_BANKRUPTCY", playerId: me })}>
            Declare bankruptcy
          </button>
        )}
      </div>
      {error && <div style={{ color: "var(--danger)", fontSize: 13 }}>{error}</div>}
    </div>
  );
}
