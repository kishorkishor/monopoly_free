import type { BoardDef, GameEvent, GameState } from "@monopoly/shared";
import { isOwnable } from "@monopoly/shared";

function playerName(state: GameState | null, id: string | null): string {
  if (!id) return "the bank";
  return state?.players.find((p) => p.id === id)?.name ?? id;
}

function tileName(board: BoardDef, pos: number): string {
  const tile = board.tiles[pos];
  if (!tile) return `tile ${pos}`;
  if (isOwnable(tile)) return tile.name;
  if (tile.kind === "tax") return tile.name;
  if (tile.kind === "start") return "START";
  return tile.kind;
}

export function logText(event: GameEvent, state: GameState | null, board: BoardDef): string {
  const n = (id: string | null) => playerName(state, id);
  const t = (pos: number) => tileName(board, pos);
  switch (event.type) {
    case "TURN_STARTED": return `${n(event.playerId)}'s turn`;
    case "DICE_ROLLED": return `${n(event.playerId)} rolled ${event.dice[0]} + ${event.dice[1]}${event.isDoubles ? " — doubles!" : ""}`;
    case "MOVED": return `${n(event.playerId)} moved to ${t(event.to)}`;
    case "TELEPORTED": return `${n(event.playerId)} was moved to ${t(event.to)}`;
    case "SALARY_COLLECTED": return `${n(event.playerId)} collected $${event.amount} salary`;
    case "PROPERTY_BOUGHT": return `${n(event.playerId)} bought ${t(event.tilePos)} for $${event.price}`;
    case "RENT_PAID": return `${n(event.payerId)} paid $${event.amount} rent to ${n(event.ownerId)} for ${t(event.tilePos)}`;
    case "TAX_PAID": return `${n(event.playerId)} paid $${event.amount} ${t(event.tilePos)}`;
    case "CARD_DRAWN": return `${n(event.playerId)} drew: "${event.text}"`;
    case "PAID_BANK": return `${n(event.playerId)} paid $${event.amount} (${event.reason})`;
    case "COLLECTED_BANK": return `${n(event.playerId)} collected $${event.amount}`;
    case "PAID_PLAYER": return `${n(event.fromId)} paid $${event.amount} to ${n(event.toId)}`;
    case "SENT_TO_PRISON": return `${n(event.playerId)} was sent to prison!`;
    case "LEFT_PRISON": return `${n(event.playerId)} left prison (${event.how})`;
    case "PRISON_ROLL_FAILED": return `${n(event.playerId)} failed to roll doubles (attempt ${event.attempt})`;
    case "BUILT": return `${n(event.playerId)} built on ${t(event.tilePos)} (${event.houses === 5 ? "hotel" : `${event.houses} house${event.houses > 1 ? "s" : ""}`})`;
    case "SOLD_BUILDING": return `${n(event.playerId)} sold a building on ${t(event.tilePos)} (+$${event.refund})`;
    case "MORTGAGED": return `${n(event.playerId)} mortgaged ${t(event.tilePos)} (+$${event.amount})`;
    case "UNMORTGAGED": return `${n(event.playerId)} unmortgaged ${t(event.tilePos)} (-$${event.cost})`;
    case "AUCTION_STARTED": return `Auction started for ${t(event.tilePos)}!`;
    case "AUCTION_BID": return `${n(event.playerId)} bid $${event.amount}`;
    case "AUCTION_PASSED": return `${n(event.playerId)} passed`;
    case "AUCTION_WON": return `${n(event.playerId)} won the auction for ${t(event.tilePos)} at $${event.amount}`;
    case "AUCTION_UNSOLD": return `Nobody bid on ${t(event.tilePos)}`;
    case "TRADE_PROPOSED": return `${n(event.trade.fromId)} proposed a trade to ${n(event.trade.toId)}`;
    case "TRADE_ACCEPTED": return `${n(event.toId)} accepted the trade from ${n(event.fromId)}`;
    case "TRADE_DECLINED": return `${n(event.byId)} declined the trade`;
    case "TRADE_CANCELLED": return `Trade offer withdrawn`;
    case "DEBT_INCURRED": return `${n(event.debtorId)} owes $${event.amount} to ${n(event.creditorId)} and must raise money!`;
    case "DEBT_SETTLED": return `${n(event.debtorId)} settled their debt`;
    case "VACATION_CASH_COLLECTED": return `${n(event.playerId)} collected $${event.amount} vacation cash!`;
    case "PLAYER_BANKRUPT": return `${n(event.playerId)} went bankrupt!`;
    case "PLAYER_LEFT": return `${n(event.playerId)} left the game (${event.reason})`;
    case "GAME_ENDED": return `🏆 ${n(event.winnerId)} wins the game!`;
    default: return "";
  }
}
