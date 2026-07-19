import { useMemo, useState } from "react";
import { APPEARANCES, playerProperties, type TradeSide } from "@monopoly/shared";
import { useGameStore } from "../../store/gameStore";
import { useUiStore } from "../../store/uiStore";

const EMPTY: TradeSide = { cash: 0, properties: [], getOutCards: 0 };

/** compose + review trade offers */
export default function TradeDialog() {
  const { driver, board, state } = useGameStore();
  const tradeOpen = useUiStore((s) => s.tradeOpen);
  const closeTrade = useUiStore((s) => s.closeTrade);
  const initialPartner = useUiStore((s) => s.tradePartnerId);

  const me = driver?.myPlayerId;
  const others = useMemo(
    () => state?.players.filter((p) => p.id !== me && !p.bankrupt) ?? [],
    [state, me]
  );
  const [partnerId, setPartnerId] = useState<string | null>(initialPartner);
  const [give, setGive] = useState<TradeSide>(EMPTY);
  const [take, setTake] = useState<TradeSide>(EMPTY);
  const [error, setError] = useState<string | null>(null);

  if (!tradeOpen || !driver || !board || !state || !me) return null;
  const partner = others.find((p) => p.id === partnerId) ?? others[0];
  if (!partner) return null;
  const myPlayer = state.players.find((p) => p.id === me)!;

  const incoming = state.trades.filter((t) => t.toId === me);
  const outgoing = state.trades.filter((t) => t.fromId === me);

  const toggleTile = (side: "give" | "take", tileId: string) => {
    const [value, setter] = side === "give" ? [give, setGive] : [take, setTake];
    setter({
      ...value,
      properties: value.properties.includes(tileId)
        ? value.properties.filter((id) => id !== tileId)
        : [...value.properties, tileId],
    });
  };

  const propose = async () => {
    setError(null);
    const res = await driver.dispatch({
      type: "PROPOSE_TRADE",
      playerId: me,
      tradeId: `tr-${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
      toId: partner.id,
      give,
      take,
    });
    if (!res.ok) setError(res.error ?? "Trade rejected");
    else {
      setGive(EMPTY);
      setTake(EMPTY);
    }
  };

  const sidePicker = (
    label: string,
    ownerId: string,
    side: TradeSide,
    setSide: (s: TradeSide) => void,
    which: "give" | "take"
  ) => {
    const ownerPlayer = state.players.find((p) => p.id === ownerId)!;
    const props = playerProperties(state, board, ownerId).filter(
      (t) => (state.properties[t.id]?.houses ?? 0) === 0
    );
    return (
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="section-label">{label}</div>
        <input
          type="number"
          min={0}
          max={ownerPlayer.cash}
          value={side.cash}
          style={{ width: "100%", marginBottom: 6 }}
          onChange={(e) => setSide({ ...side, cash: Math.max(0, Math.min(ownerPlayer.cash, Number(e.target.value) || 0)) })}
        />
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {props.map((tile) => {
            const on = side.properties.includes(tile.id);
            const color = tile.kind === "property" ? board.groups[tile.group]?.color : "#94a3b8";
            return (
              <span
                key={tile.id}
                className={`chip-toggle${on ? " on" : ""}`}
                onClick={() => toggleTile(which, tile.id)}
              >
                <span style={{ width: 9, height: 9, borderRadius: 2, background: color, display: "inline-block" }} />
                {tile.name}
              </span>
            );
          })}
          {props.length === 0 && <span style={{ fontSize: 12, color: "var(--text-dim)" }}>No tradeable properties</span>}
        </div>
        {ownerPlayer.getOutCards > 0 && (
          <label style={{ fontSize: 12.5, display: "block", marginTop: 6 }}>
            🎫 Get-out cards:{" "}
            <input
              type="number"
              min={0}
              max={ownerPlayer.getOutCards}
              value={side.getOutCards}
              style={{ width: 60, padding: "4px 6px" }}
              onChange={(e) =>
                setSide({ ...side, getOutCards: Math.max(0, Math.min(ownerPlayer.getOutCards, Number(e.target.value) || 0)) })
              }
            />
          </label>
        )}
      </div>
    );
  };

  return (
    <div className="overlay" onClick={closeTrade}>
      <div className="dialog" style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
        <h3>🤝 Trade</h3>

        {incoming.length > 0 && (
          <div className="card" style={{ marginBottom: 12, background: "var(--bg-2)" }}>
            <div className="section-label">Offers to you</div>
            {incoming.map((t) => {
              const from = state.players.find((p) => p.id === t.fromId);
              return (
                <div key={t.id} style={{ fontSize: 13.5, marginBottom: 8 }}>
                  <strong>{from?.name}</strong> offers: {describeSide(t.give, board)} — for: {describeSide(t.take, board)}
                  <div className="action-bar" style={{ justifyContent: "flex-start", marginTop: 4 }}>
                    <button className="btn btn-sm btn-green" onClick={() => driver.dispatch({ type: "ACCEPT_TRADE", playerId: me, tradeId: t.id })}>
                      Accept
                    </button>
                    <button className="btn btn-sm btn-danger" onClick={() => driver.dispatch({ type: "DECLINE_TRADE", playerId: me, tradeId: t.id })}>
                      Decline
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <span style={{ fontSize: 13.5 }}>Trade with</span>
          <select value={partner.id} onChange={(e) => setPartnerId(e.target.value)}>
            {others.map((p) => (
              <option key={p.id} value={p.id}>
                {APPEARANCES[p.appearance]?.name} — {p.name}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
          {sidePicker(`You give (cash ≤ $${myPlayer.cash})`, me, give, setGive, "give")}
          {sidePicker(`You receive from ${partner.name}`, partner.id, take, setTake, "take")}
        </div>

        {error && <div style={{ color: "var(--danger)", fontSize: 13, marginTop: 8 }}>{error}</div>}

        <div className="action-bar" style={{ marginTop: 14, justifyContent: "flex-end" }}>
          {outgoing.map((t) => (
            <button key={t.id} className="btn btn-sm" onClick={() => driver.dispatch({ type: "CANCEL_TRADE", playerId: me, tradeId: t.id })}>
              Withdraw offer to {state.players.find((p) => p.id === t.toId)?.name}
            </button>
          ))}
          <button className="btn btn-primary" onClick={propose}>Send offer</button>
          <button className="btn" onClick={closeTrade}>Close</button>
        </div>
      </div>
    </div>
  );
}

function describeSide(side: TradeSide, board: { tiles: { kind: string; id?: string; name?: string }[] }): string {
  const parts: string[] = [];
  if (side.cash > 0) parts.push(`$${side.cash}`);
  for (const id of side.properties) {
    const tile = board.tiles.find((t) => "id" in t && t.id === id) as { name?: string } | undefined;
    if (tile?.name) parts.push(tile.name);
  }
  if (side.getOutCards > 0) parts.push(`${side.getOutCards} get-out card(s)`);
  return parts.length > 0 ? parts.join(", ") : "nothing";
}
