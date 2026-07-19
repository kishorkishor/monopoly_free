import { isOwnable } from "@monopoly/shared";
import { useGameStore } from "../../store/gameStore";

export default function AuctionPanel() {
  const { driver, board, state } = useGameStore();
  if (!driver || !board || !state?.auction) return null;
  const me = driver.myPlayerId;
  const auction = state.auction;
  const tile = board.tiles[auction.tilePos];
  if (!isOwnable(tile)) return null;

  const player = state.players.find((p) => p.id === me);
  const active = auction.activeBidders.includes(me) && player && !player.bankrupt;
  const highBidder = auction.highBidderId ? state.players.find((p) => p.id === auction.highBidderId) : null;
  const increments = [10, 50, 100];

  return (
    <div className="card" style={{ minWidth: 260 }}>
      <div className="section-label">Auction</div>
      <h3 style={{ margin: "2px 0 8px" }}>
        {tile.name} <span style={{ color: "var(--text-dim)", fontSize: 14 }}>(value ${tile.price})</span>
      </h3>
      <div style={{ fontSize: 15, marginBottom: 10 }}>
        {highBidder ? (
          <>High bid <strong style={{ color: "var(--gold)" }}>${auction.highBid}</strong> by {highBidder.name}</>
        ) : (
          <>No bids yet</>
        )}
      </div>
      {active ? (
        <div className="action-bar">
          {increments.map((inc) => {
            const amount = auction.highBid + inc;
            const disabled = !player || amount > player.cash || auction.highBidderId === me;
            return (
              <button
                key={inc}
                className="btn btn-sm btn-gold"
                disabled={disabled}
                onClick={() => driver.dispatch({ type: "AUCTION_BID", playerId: me, amount })}
              >
                Bid ${amount}
              </button>
            );
          })}
          <button
            className="btn btn-sm"
            disabled={auction.highBidderId === me}
            onClick={() => driver.dispatch({ type: "AUCTION_PASS", playerId: me })}
          >
            Pass
          </button>
        </div>
      ) : (
        <div style={{ color: "var(--text-dim)", fontSize: 13 }}>Waiting for bidders…</div>
      )}
    </div>
  );
}
