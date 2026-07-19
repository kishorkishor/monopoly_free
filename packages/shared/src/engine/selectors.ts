import type { ActionKind, BoardDef, GameState, PlayerState, TileDef } from "../types.js";

// ---------------------------------------------------------------------------
// Tile helpers
// ---------------------------------------------------------------------------

export type OwnableTile = Extract<TileDef, { kind: "property" | "airport" | "company" }>;

export function isOwnable(tile: TileDef): tile is OwnableTile {
  return tile.kind === "property" || tile.kind === "airport" || tile.kind === "company";
}

export function tileAt(board: BoardDef, pos: number): TileDef {
  return board.tiles[((pos % board.tiles.length) + board.tiles.length) % board.tiles.length];
}

export function posOfTileId(board: BoardDef, tileId: string): number {
  return board.tiles.findIndex((t) => isOwnable(t) && t.id === tileId);
}

export function tileById(board: BoardDef, tileId: string): OwnableTile | null {
  const pos = posOfTileId(board, tileId);
  return pos === -1 ? null : (board.tiles[pos] as OwnableTile);
}

export function prisonPos(board: BoardDef): number {
  return board.tiles.findIndex((t) => t.kind === "prison");
}

export function getPlayer(state: GameState, playerId: string): PlayerState | undefined {
  return state.players.find((p) => p.id === playerId);
}

export function currentPlayer(state: GameState): PlayerState {
  return state.players[state.currentPlayerIdx];
}

export function alivePlayers(state: GameState): PlayerState[] {
  return state.players.filter((p) => !p.bankrupt);
}

// ---------------------------------------------------------------------------
// Ownership
// ---------------------------------------------------------------------------

export function groupPropertyTiles(board: BoardDef, groupId: string): OwnableTile[] {
  return board.tiles.filter((t): t is OwnableTile => t.kind === "property" && t.group === groupId);
}

export function ownsFullGroup(state: GameState, board: BoardDef, playerId: string, groupId: string): boolean {
  const tiles = groupPropertyTiles(board, groupId);
  return tiles.length > 0 && tiles.every((t) => state.properties[t.id]?.ownerId === playerId);
}

export function countOwnedOfKind(state: GameState, board: BoardDef, playerId: string, kind: "airport" | "company"): number {
  return board.tiles.filter((t): t is OwnableTile => t.kind === kind && state.properties[t.id]?.ownerId === playerId).length;
}

export function playerProperties(state: GameState, board: BoardDef, playerId: string): OwnableTile[] {
  return board.tiles.filter((t): t is OwnableTile => isOwnable(t) && state.properties[t.id]?.ownerId === playerId);
}

// ---------------------------------------------------------------------------
// Rent
// ---------------------------------------------------------------------------

export function rentFor(state: GameState, board: BoardDef, tilePos: number, diceTotal: number): number {
  const tile = board.tiles[tilePos];
  if (!isOwnable(tile)) return 0;
  const owned = state.properties[tile.id];
  if (!owned || owned.mortgaged) return 0;
  const owner = getPlayer(state, owned.ownerId);
  if (!owner || owner.bankrupt) return 0;
  if (state.settings.noRentInPrison && owner.inPrison) return 0;

  if (tile.kind === "property") {
    if (owned.houses > 0) return tile.rent[owned.houses];
    const fullSet = ownsFullGroup(state, board, owned.ownerId, tile.group);
    // full set with no buildings: double base rent when the setting is on;
    // richup (like classic Monopoly) always doubles unimproved full-set rent
    // only if the setting is enabled.
    const base = tile.rent[0];
    return fullSet && state.settings.doubleRentOnFullSet ? base * 2 : base;
  }
  if (tile.kind === "airport") {
    const count = countOwnedOfKind(state, board, owned.ownerId, "airport");
    return tile.rent[Math.min(count, tile.rent.length) - 1] ?? 0;
  }
  // company
  const count = countOwnedOfKind(state, board, owned.ownerId, "company");
  const mult = tile.multipliers[Math.min(count, tile.multipliers.length) - 1] ?? 0;
  return mult * diceTotal;
}

// ---------------------------------------------------------------------------
// Building / mortgage eligibility
// ---------------------------------------------------------------------------

export function buildableTiles(state: GameState, board: BoardDef, playerId: string): string[] {
  const result: string[] = [];
  for (const tile of board.tiles) {
    if (tile.kind !== "property") continue;
    const owned = state.properties[tile.id];
    if (!owned || owned.ownerId !== playerId || owned.mortgaged) continue;
    if (!ownsFullGroup(state, board, playerId, tile.group)) continue;
    const group = groupPropertyTiles(board, tile.group);
    if (group.some((t) => state.properties[t.id]?.mortgaged)) continue;
    if (owned.houses >= 5) continue;
    if (state.settings.evenBuild) {
      const minHouses = Math.min(...group.map((t) => state.properties[t.id]?.houses ?? 0));
      if (owned.houses > minHouses) continue;
    }
    const player = getPlayer(state, playerId);
    if (!player || player.cash < tile.housePrice) continue;
    result.push(tile.id);
  }
  return result;
}

export function sellableBuildingTiles(state: GameState, board: BoardDef, playerId: string): string[] {
  const result: string[] = [];
  for (const tile of board.tiles) {
    if (tile.kind !== "property") continue;
    const owned = state.properties[tile.id];
    if (!owned || owned.ownerId !== playerId || owned.houses === 0) continue;
    if (state.settings.evenBuild) {
      const group = groupPropertyTiles(board, tile.group);
      const maxHouses = Math.max(...group.map((t) => state.properties[t.id]?.houses ?? 0));
      if (owned.houses < maxHouses) continue;
    }
    result.push(tile.id);
  }
  return result;
}

export function mortgageableTiles(state: GameState, board: BoardDef, playerId: string): string[] {
  if (!state.settings.mortgageEnabled) return [];
  const result: string[] = [];
  for (const tile of board.tiles) {
    if (!isOwnable(tile)) continue;
    const owned = state.properties[tile.id];
    if (!owned || owned.ownerId !== playerId || owned.mortgaged) continue;
    if (tile.kind === "property") {
      const group = groupPropertyTiles(board, tile.group);
      if (group.some((t) => (state.properties[t.id]?.houses ?? 0) > 0)) continue;
    }
    result.push(tile.id);
  }
  return result;
}

export function unmortgageableTiles(state: GameState, board: BoardDef, playerId: string): string[] {
  const player = getPlayer(state, playerId);
  if (!player) return [];
  const result: string[] = [];
  for (const tile of board.tiles) {
    if (!isOwnable(tile)) continue;
    const owned = state.properties[tile.id];
    if (!owned || owned.ownerId !== playerId || !owned.mortgaged) continue;
    if (player.cash < unmortgageCost(tile)) continue;
    result.push(tile.id);
  }
  return result;
}

export function mortgageValue(tile: OwnableTile): number {
  return Math.floor(tile.price / 2);
}

export function unmortgageCost(tile: OwnableTile): number {
  return Math.ceil((tile.price / 2) * 1.1);
}

// ---------------------------------------------------------------------------
// Wealth
// ---------------------------------------------------------------------------

/** cash a player could still raise by selling buildings + mortgaging */
export function liquidatableValue(state: GameState, board: BoardDef, playerId: string): number {
  let total = 0;
  for (const tile of playerProperties(state, board, playerId)) {
    const owned = state.properties[tile.id]!;
    if (tile.kind === "property" && owned.houses > 0) {
      total += owned.houses * Math.floor(tile.housePrice / 2);
    }
    if (!owned.mortgaged) total += mortgageValue(tile);
  }
  return total;
}

export function netWorth(state: GameState, board: BoardDef, playerId: string): number {
  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt) return 0;
  let total = player.cash;
  for (const tile of playerProperties(state, board, playerId)) {
    const owned = state.properties[tile.id]!;
    total += owned.mortgaged ? 0 : tile.price;
    if (tile.kind === "property") total += owned.houses * tile.housePrice;
  }
  return total;
}

// ---------------------------------------------------------------------------
// Legal actions
// ---------------------------------------------------------------------------

export function legalActions(state: GameState, board: BoardDef, playerId: string): ActionKind[] {
  if (state.phase === "ended") return [];
  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt) return [];

  const kinds = new Set<ActionKind>();
  const isCurrent = currentPlayer(state).id === playerId;

  // debt settlement dominates everything for the debtor at the front of the queue
  if (state.turnPhase === "debt") {
    const debt = state.debts[0];
    if (debt && debt.debtorId === playerId) {
      if (sellableBuildingTiles(state, board, playerId).length > 0) kinds.add("SELL_BUILDING");
      if (mortgageableTiles(state, board, playerId).length > 0) kinds.add("MORTGAGE");
      kinds.add("DECLARE_BANKRUPTCY");
    }
    // trades still allowed while in debt (a trade can raise cash)
    addTradeActions(state, playerId, kinds);
    return [...kinds];
  }

  if (state.turnPhase === "auction") {
    if (state.auction && state.auction.activeBidders.includes(playerId)) {
      if (player.cash > state.auction.highBid) kinds.add("AUCTION_BID");
      if (state.auction.highBidderId !== playerId) kinds.add("AUCTION_PASS");
    }
    return [...kinds];
  }

  addTradeActions(state, playerId, kinds);
  kinds.add("SURRENDER");

  if (isCurrent && state.turnPhase === "roll") {
    kinds.add("ROLL");
    if (player.inPrison) {
      if (player.cash >= board.prisonFine) kinds.add("PAY_PRISON_FINE");
      if (player.getOutCards > 0) kinds.add("USE_PRISON_CARD");
    }
  }

  if (isCurrent && state.turnPhase === "buy") {
    const tile = tileAt(board, player.pos);
    if (isOwnable(tile) && player.cash >= tile.price) kinds.add("BUY");
    kinds.add("SKIP_BUY");
  }

  if (isCurrent && state.turnPhase === "manage") {
    kinds.add("END_TURN");
  }

  // property management allowed on your turn while rolling or managing
  if (isCurrent && (state.turnPhase === "roll" || state.turnPhase === "manage")) {
    if (buildableTiles(state, board, playerId).length > 0) kinds.add("BUILD");
    if (sellableBuildingTiles(state, board, playerId).length > 0) kinds.add("SELL_BUILDING");
    if (mortgageableTiles(state, board, playerId).length > 0) kinds.add("MORTGAGE");
    if (unmortgageableTiles(state, board, playerId).length > 0) kinds.add("UNMORTGAGE");
  }

  return [...kinds];
}

function addTradeActions(state: GameState, playerId: string, kinds: Set<ActionKind>): void {
  kinds.add("PROPOSE_TRADE");
  for (const trade of state.trades) {
    if (trade.toId === playerId) {
      kinds.add("ACCEPT_TRADE");
      kinds.add("DECLINE_TRADE");
    }
    if (trade.fromId === playerId) kinds.add("CANCEL_TRADE");
  }
}
