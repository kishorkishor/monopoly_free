import type { Action, BoardDef, GameState, TradeOffer } from "../types.js";
import {
  buildableTiles,
  currentPlayer,
  getPlayer,
  isOwnable,
  legalActions,
  liquidatableValue,
  mortgageableTiles,
  sellableBuildingTiles,
  tileAt,
  tileById,
  unmortgageableTiles,
} from "../engine/selectors.js";

/**
 * Simple heuristic bot. Pure decision function: given a state, return the next
 * action for `playerId`, or null if the bot has nothing to do right now.
 * Dice for ROLL actions are placeholders — the server replaces them with real rolls.
 */
export function decideBotAction(state: GameState, board: BoardDef, playerId: string): Action | null {
  if (state.phase === "ended") return null;
  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt) return null;

  const kinds = legalActions(state, board, playerId);
  if (kinds.length === 0) return null;

  const SAFETY_BUFFER = 150;

  // respond to trades addressed to the bot
  const incoming = state.trades.find((t) => t.toId === playerId);
  if (incoming) {
    return tradeValue(state, board, incoming) >= 0
      ? { type: "ACCEPT_TRADE", playerId, tradeId: incoming.id }
      : { type: "DECLINE_TRADE", playerId, tradeId: incoming.id };
  }

  // debt settlement: sell/mortgage until covered, else bankrupt
  if (state.turnPhase === "debt") {
    const debt = state.debts[0];
    if (!debt || debt.debtorId !== playerId) return null;
    if (kinds.includes("SELL_BUILDING")) {
      const tiles = sellableBuildingTiles(state, board, playerId);
      if (tiles.length > 0) return { type: "SELL_BUILDING", playerId, tileId: tiles[0] };
    }
    if (kinds.includes("MORTGAGE")) {
      const tiles = mortgageableTiles(state, board, playerId);
      if (tiles.length > 0) return { type: "MORTGAGE", playerId, tileId: cheapestFirst(board, tiles)[0] };
    }
    if (kinds.includes("DECLARE_BANKRUPTCY")) return { type: "DECLARE_BANKRUPTCY", playerId };
    return null;
  }

  // auctions: bid up to ~90% of face value while keeping a buffer
  if (state.turnPhase === "auction" && state.auction) {
    if (!state.auction.activeBidders.includes(playerId)) return null;
    if (state.auction.highBidderId === playerId) return null;
    const tile = board.tiles[state.auction.tilePos];
    if (isOwnable(tile)) {
      const limit = Math.min(Math.floor(tile.price * 0.9), player.cash - SAFETY_BUFFER);
      const nextBid = state.auction.highBid + Math.max(5, Math.floor(tile.price * 0.05));
      if (nextBid <= limit && kinds.includes("AUCTION_BID")) {
        return { type: "AUCTION_BID", playerId, amount: nextBid };
      }
    }
    if (kinds.includes("AUCTION_PASS")) return { type: "AUCTION_PASS", playerId };
    return null;
  }

  const isCurrent = currentPlayer(state).id === playerId;
  if (!isCurrent) return null;

  if (state.turnPhase === "roll") {
    if (player.inPrison) {
      if (kinds.includes("USE_PRISON_CARD")) return { type: "USE_PRISON_CARD", playerId };
      // pay the fine when property is scarce (late game); otherwise try doubles
      const unownedCount = board.tiles.filter((t) => isOwnable(t) && !state.properties[t.id]).length;
      if (kinds.includes("PAY_PRISON_FINE") && unownedCount > 5 && player.cash > 200) {
        return { type: "PAY_PRISON_FINE", playerId };
      }
    }
    // build before rolling if rich
    if (kinds.includes("BUILD") && player.cash > SAFETY_BUFFER + 200) {
      const tiles = buildableTiles(state, board, playerId);
      if (tiles.length > 0) return { type: "BUILD", playerId, tileId: cheapestFirst(board, tiles)[0] };
    }
    if (kinds.includes("UNMORTGAGE") && player.cash > SAFETY_BUFFER + 300) {
      const tiles = unmortgageableTiles(state, board, playerId);
      if (tiles.length > 0) return { type: "UNMORTGAGE", playerId, tileId: tiles[0] };
    }
    return { type: "ROLL", playerId, dice: [1, 1] };
  }

  if (state.turnPhase === "buy") {
    const tile = tileAt(board, player.pos);
    if (isOwnable(tile) && kinds.includes("BUY") && player.cash - tile.price >= SAFETY_BUFFER) {
      return { type: "BUY", playerId };
    }
    return { type: "SKIP_BUY", playerId };
  }

  if (state.turnPhase === "manage") {
    if (kinds.includes("BUILD") && player.cash > SAFETY_BUFFER + 200) {
      const tiles = buildableTiles(state, board, playerId);
      if (tiles.length > 0) return { type: "BUILD", playerId, tileId: cheapestFirst(board, tiles)[0] };
    }
    if (kinds.includes("END_TURN")) return { type: "END_TURN", playerId };
  }

  return null;
}

function cheapestFirst(board: BoardDef, tileIds: string[]): string[] {
  return [...tileIds].sort((a, b) => (tileById(board, a)?.price ?? 0) - (tileById(board, b)?.price ?? 0));
}

/** Net value of a trade from the receiver's perspective (positive = good for receiver). */
function tradeValue(state: GameState, board: BoardDef, trade: TradeOffer): number {
  const sideValue = (side: { cash: number; properties: string[]; getOutCards: number }) => {
    let v = side.cash + side.getOutCards * 50;
    for (const tileId of side.properties) {
      const tile = tileById(board, tileId);
      if (!tile) continue;
      const mortgaged = state.properties[tileId]?.mortgaged;
      v += mortgaged ? Math.floor(tile.price * 0.4) : tile.price;
    }
    return v;
  };
  // receiver gets `give`, pays `take`; demand a 10% edge before accepting
  return sideValue(trade.give) - sideValue(trade.take) * 1.1;
}
