import {
  Action,
  BoardDef,
  CardDef,
  EngineError,
  GameEvent,
  GameState,
  PlayerState,
  TradeSide,
} from "../types.js";
import {
  alivePlayers,
  buildableTiles,
  currentPlayer,
  getPlayer,
  groupPropertyTiles,
  isOwnable,
  liquidatableValue,
  mortgageValue,
  mortgageableTiles,
  ownsFullGroup,
  prisonPos,
  rentFor,
  sellableBuildingTiles,
  tileAt,
  tileById,
  posOfTileId,
  unmortgageCost,
  unmortgageableTiles,
} from "./selectors.js";

export interface ApplyResult {
  state: GameState;
  events: GameEvent[];
}

/**
 * The single engine entry point. Pure: no RNG, no clocks, no I/O.
 * Dice values arrive pre-rolled inside the action.
 * Throws EngineError on illegal actions; never mutates the input state.
 */
export function applyAction(prev: GameState, board: BoardDef, action: Action): ApplyResult {
  if (prev.phase === "ended") throw new EngineError("game-over", "The game has ended");
  const state: GameState = structuredClone(prev);
  const events: GameEvent[] = [];

  switch (action.type) {
    case "ROLL":
      handleRoll(state, board, events, action.playerId, action.dice);
      break;
    case "BUY":
      handleBuy(state, board, events, action.playerId);
      break;
    case "SKIP_BUY":
      handleSkipBuy(state, board, events, action.playerId);
      break;
    case "AUCTION_BID":
      handleAuctionBid(state, board, events, action.playerId, action.amount);
      break;
    case "AUCTION_PASS":
      handleAuctionPass(state, board, events, action.playerId);
      break;
    case "FORCE_END_AUCTION":
      endAuction(state, board, events);
      break;
    case "BUILD":
      handleBuild(state, board, events, action.playerId, action.tileId);
      break;
    case "SELL_BUILDING":
      handleSellBuilding(state, board, events, action.playerId, action.tileId);
      break;
    case "MORTGAGE":
      handleMortgage(state, board, events, action.playerId, action.tileId);
      break;
    case "UNMORTGAGE":
      handleUnmortgage(state, board, events, action.playerId, action.tileId);
      break;
    case "PAY_PRISON_FINE":
      handlePayPrisonFine(state, board, events, action.playerId);
      break;
    case "USE_PRISON_CARD":
      handleUsePrisonCard(state, board, events, action.playerId);
      break;
    case "PROPOSE_TRADE":
      handleProposeTrade(state, board, events, action.playerId, action.tradeId, action.toId, action.give, action.take);
      break;
    case "ACCEPT_TRADE":
      handleAcceptTrade(state, board, events, action.playerId, action.tradeId);
      break;
    case "DECLINE_TRADE":
      handleDeclineTrade(state, events, action.playerId, action.tradeId);
      break;
    case "CANCEL_TRADE":
      handleCancelTrade(state, events, action.playerId, action.tradeId);
      break;
    case "DECLARE_BANKRUPTCY":
      handleDeclareBankruptcy(state, board, events, action.playerId);
      break;
    case "SURRENDER":
      handleSurrender(state, board, events, action.playerId, "surrender");
      break;
    case "END_TURN":
      handleEndTurn(state, events, action.playerId);
      break;
    case "REMOVE_PLAYER":
      handleSurrender(state, board, events, action.playerId, action.reason);
      break;
    default: {
      const never: never = action;
      throw new EngineError("unknown-action", `Unknown action ${(never as Action).type}`);
    }
  }

  state.seq++;
  return { state, events };
}

// ---------------------------------------------------------------------------
// Money plumbing
// ---------------------------------------------------------------------------

/**
 * Move money from a player to another player / the bank / the vacation pot.
 * If the debtor can't pay in full right now, the FULL amount becomes a debt
 * (front-first queue) and the game enters the "debt" phase.
 */
function transfer(
  state: GameState,
  events: GameEvent[],
  debtorId: string,
  creditorId: string | null,
  amount: number,
  reason: string,
  toVacationPot = false
): void {
  if (amount <= 0) return;
  const debtor = mustGetPlayer(state, debtorId);
  if (debtor.cash >= amount) {
    debtor.cash -= amount;
    creditMoney(state, events, creditorId, amount, reason, toVacationPot, debtorId);
  } else {
    if (state.turnPhase !== "debt") {
      state.phaseBeforeDebt = state.turnPhase;
      state.turnPhase = "debt";
    }
    state.debts.push({ debtorId, creditorId: toVacationPot ? null : creditorId, amount });
    events.push({ type: "DEBT_INCURRED", debtorId, creditorId, amount });
  }
}

function creditMoney(
  state: GameState,
  events: GameEvent[],
  creditorId: string | null,
  amount: number,
  reason: string,
  toVacationPot: boolean,
  fromId: string
): void {
  if (toVacationPot && state.settings.vacationCash) {
    state.vacationPot += amount;
    events.push({ type: "PAID_BANK", playerId: fromId, amount, reason: `${reason} (to vacation pot)` });
    return;
  }
  if (creditorId === null) {
    events.push({ type: "PAID_BANK", playerId: fromId, amount, reason });
    return;
  }
  const creditor = getPlayer(state, creditorId);
  if (!creditor || creditor.bankrupt) {
    events.push({ type: "PAID_BANK", playerId: fromId, amount, reason });
    return;
  }
  creditor.cash += amount;
  events.push({ type: "PAID_PLAYER", fromId, toId: creditorId, amount, reason });
}

/** After any action that raises cash, try to settle debts front-first. */
function trySettleDebts(state: GameState, events: GameEvent[]): void {
  while (state.debts.length > 0) {
    const debt = state.debts[0];
    const debtor = mustGetPlayer(state, debt.debtorId);
    if (debtor.bankrupt) {
      state.debts.shift();
      continue;
    }
    if (debtor.cash < debt.amount) break;
    debtor.cash -= debt.amount;
    creditMoney(state, events, debt.creditorId, debt.amount, "debt settled", false, debt.debtorId);
    state.debts.shift();
    events.push({ type: "DEBT_SETTLED", debtorId: debt.debtorId });
  }
  if (state.debts.length === 0 && state.turnPhase === "debt") {
    state.turnPhase = state.phaseBeforeDebt ?? "manage";
    state.phaseBeforeDebt = null;
  }
}

function mustGetPlayer(state: GameState, playerId: string): PlayerState {
  const player = getPlayer(state, playerId);
  if (!player) throw new EngineError("no-player", `Unknown player ${playerId}`);
  return player;
}

function assertCurrentTurn(state: GameState, playerId: string): PlayerState {
  const player = mustGetPlayer(state, playerId);
  if (player.bankrupt) throw new EngineError("bankrupt", "You are bankrupt");
  if (currentPlayer(state).id !== playerId) throw new EngineError("not-your-turn", "It is not your turn");
  return player;
}

// ---------------------------------------------------------------------------
// Rolling & movement
// ---------------------------------------------------------------------------

function handleRoll(state: GameState, board: BoardDef, events: GameEvent[], playerId: string, dice: [number, number]): void {
  const player = assertCurrentTurn(state, playerId);
  if (state.turnPhase !== "roll") throw new EngineError("bad-phase", "You cannot roll now");
  if (dice[0] < 1 || dice[0] > 6 || dice[1] < 1 || dice[1] > 6) throw new EngineError("bad-dice", "Invalid dice");

  const isDoubles = dice[0] === dice[1];
  state.dice = dice;
  events.push({ type: "DICE_ROLLED", playerId, dice, isDoubles });

  if (player.inPrison) {
    if (isDoubles) {
      player.inPrison = false;
      player.prisonTurns = 0;
      events.push({ type: "LEFT_PRISON", playerId, how: "doubles" });
      state.rolledDoubles = false; // no bonus roll when escaping prison
      movePlayer(state, board, events, player, dice[0] + dice[1]);
    } else {
      player.prisonTurns++;
      if (player.prisonTurns >= 3) {
        // forced exit: pay the fine and move
        events.push({ type: "LEFT_PRISON", playerId, how: "forced" });
        player.inPrison = false;
        player.prisonTurns = 0;
        state.turnPhase = "manage"; // debts incurred by the fine restore here
        transfer(state, events, playerId, null, board.prisonFine, "prison fine", true);
        movePlayer(state, board, events, player, dice[0] + dice[1]);
      } else {
        events.push({ type: "PRISON_ROLL_FAILED", playerId, attempt: player.prisonTurns });
        state.turnPhase = "manage";
      }
    }
    return;
  }

  if (isDoubles) {
    state.doublesCount++;
    if (state.doublesCount >= 3) {
      sendToPrison(state, board, events, player);
      state.rolledDoubles = false;
      state.turnPhase = "manage";
      return;
    }
    state.rolledDoubles = true;
  } else {
    state.rolledDoubles = false;
  }

  movePlayer(state, board, events, player, dice[0] + dice[1]);
}

function movePlayer(state: GameState, board: BoardDef, events: GameEvent[], player: PlayerState, steps: number): void {
  const size = board.tiles.length;
  const from = player.pos;
  const rawTarget = player.pos + steps;
  const to = ((rawTarget % size) + size) % size;
  const passedStart = steps > 0 && rawTarget >= size;
  player.pos = to;
  events.push({ type: "MOVED", playerId: player.id, from, to, passedStart });
  if (passedStart) collectSalary(state, board, events, player);
  resolveLanding(state, board, events, player);
}

function teleportPlayer(
  state: GameState,
  board: BoardDef,
  events: GameEvent[],
  player: PlayerState,
  to: number,
  collectStart: boolean
): void {
  const from = player.pos;
  const passedStart = collectStart && (to <= from || to === 0);
  player.pos = to;
  events.push({ type: "TELEPORTED", playerId: player.id, from, to });
  if (passedStart) collectSalary(state, board, events, player);
  resolveLanding(state, board, events, player);
}

function collectSalary(state: GameState, board: BoardDef, events: GameEvent[], player: PlayerState): void {
  const start = board.tiles[0];
  const salary = start.kind === "start" ? start.salary : 200;
  player.cash += salary;
  events.push({ type: "SALARY_COLLECTED", playerId: player.id, amount: salary });
}

function resolveLanding(state: GameState, board: BoardDef, events: GameEvent[], player: PlayerState): void {
  // default the post-landing phase to "manage" BEFORE any payment, so a debt
  // incurred here restores to "manage" (not back to "roll") once settled
  const setPhase = (phase: "manage" | "buy") => {
    if (state.debts.length === 0) state.turnPhase = phase;
  };
  setPhase("manage");
  const tile = tileAt(board, player.pos);
  switch (tile.kind) {
    case "start":
    case "prison":
      break;
    case "vacation": {
      if (state.settings.vacationCash && state.vacationPot > 0) {
        player.cash += state.vacationPot;
        events.push({ type: "VACATION_CASH_COLLECTED", playerId: player.id, amount: state.vacationPot });
        state.vacationPot = 0;
      }
      break;
    }
    case "go-to-prison":
      sendToPrison(state, board, events, player);
      state.rolledDoubles = false;
      break;
    case "tax": {
      const amount = tile.amount ?? Math.floor((player.cash * (tile.percent ?? 0)) / 100);
      events.push({ type: "TAX_PAID", playerId: player.id, tilePos: player.pos, amount });
      transfer(state, events, player.id, null, amount, tile.name, true);
      break;
    }
    case "treasure":
      drawCard(state, board, events, player, "treasure");
      break;
    case "surprise":
      drawCard(state, board, events, player, "surprise");
      break;
    case "property":
    case "airport":
    case "company": {
      const owned = state.properties[tile.id];
      if (!owned) {
        // if the player is mid-debt (e.g. forced prison fine), skip the buy offer
        setPhase("buy");
      } else if (owned.ownerId !== player.id) {
        const diceTotal = state.dice ? state.dice[0] + state.dice[1] : 7;
        const rent = rentFor(state, board, player.pos, diceTotal);
        if (rent > 0) {
          events.push({ type: "RENT_PAID", payerId: player.id, ownerId: owned.ownerId, tilePos: player.pos, amount: rent });
          transfer(state, events, player.id, owned.ownerId, rent, `rent for ${tile.name}`);
        }
      }
      break;
    }
  }
}

function sendToPrison(state: GameState, board: BoardDef, events: GameEvent[], player: PlayerState): void {
  player.pos = prisonPos(board);
  player.inPrison = true;
  player.prisonTurns = 0;
  state.doublesCount = 0;
  events.push({ type: "SENT_TO_PRISON", playerId: player.id });
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

function drawCard(state: GameState, board: BoardDef, events: GameEvent[], player: PlayerState, deck: "treasure" | "surprise"): void {
  const deckIds = deck === "treasure" ? state.treasureDeck : state.surpriseDeck;
  const defs = deck === "treasure" ? board.treasureDeck : board.surpriseDeck;
  if (deckIds.length === 0) {
    if (state.turnPhase !== "debt") state.turnPhase = "manage";
    return;
  }
  const cardId = deckIds.shift()!;
  const card = defs.find((c) => c.id === cardId);
  if (!card) {
    if (state.turnPhase !== "debt") state.turnPhase = "manage";
    return;
  }
  events.push({ type: "CARD_DRAWN", playerId: player.id, deck, cardId, text: card.text });
  // recycle to the bottom unless it's a keepable card
  if (card.effect.type !== "get-out-of-prison") deckIds.push(cardId);
  applyCardEffect(state, board, events, player, card);
}

function applyCardEffect(state: GameState, board: BoardDef, events: GameEvent[], player: PlayerState, card: CardDef): void {
  const effect = card.effect;
  const endManage = () => {
    if (state.debts.length === 0) state.turnPhase = "manage";
  };
  switch (effect.type) {
    case "collect":
      player.cash += effect.amount;
      events.push({ type: "COLLECTED_BANK", playerId: player.id, amount: effect.amount, reason: card.text });
      endManage();
      break;
    case "pay":
      transfer(state, events, player.id, null, effect.amount, card.text, true);
      endManage();
      break;
    case "collect-from-each":
      for (const other of alivePlayers(state)) {
        if (other.id === player.id) continue;
        transfer(state, events, other.id, player.id, effect.amount, card.text);
      }
      endManage();
      break;
    case "pay-each":
      for (const other of alivePlayers(state)) {
        if (other.id === player.id) continue;
        transfer(state, events, player.id, other.id, effect.amount, card.text);
      }
      endManage();
      break;
    case "move-to":
      teleportPlayer(state, board, events, player, effect.pos, effect.collectStart);
      break;
    case "move-steps": {
      const size = board.tiles.length;
      const from = player.pos;
      const to = ((player.pos + effect.steps) % size + size) % size;
      player.pos = to;
      events.push({ type: "TELEPORTED", playerId: player.id, from, to });
      resolveLanding(state, board, events, player);
      break;
    }
    case "move-nearest": {
      const size = board.tiles.length;
      let target = -1;
      for (let i = 1; i <= size; i++) {
        const pos = (player.pos + i) % size;
        if (board.tiles[pos].kind === effect.tileKind) {
          target = pos;
          break;
        }
      }
      if (target === -1) {
        endManage();
        break;
      }
      teleportPlayer(state, board, events, player, target, true);
      break;
    }
    case "goto-prison":
      sendToPrison(state, board, events, player);
      state.rolledDoubles = false;
      endManage();
      break;
    case "get-out-of-prison":
      player.getOutCards++;
      endManage();
      break;
    case "repairs": {
      let total = 0;
      for (const tile of board.tiles) {
        if (tile.kind !== "property") continue;
        const owned = state.properties[tile.id];
        if (!owned || owned.ownerId !== player.id) continue;
        if (owned.houses === 5) total += effect.perHotel;
        else total += owned.houses * effect.perHouse;
      }
      if (total > 0) transfer(state, events, player.id, null, total, card.text, true);
      endManage();
      break;
    }
  }
}

/** Return a used/liberated get-out card to whichever deck is missing one. */
function recycleJailCard(state: GameState, board: BoardDef): void {
  const treasureHas = state.treasureDeck.some((id) => board.treasureDeck.find((c) => c.id === id)?.effect.type === "get-out-of-prison");
  if (!treasureHas && board.treasureDeck.some((c) => c.effect.type === "get-out-of-prison")) {
    const card = board.treasureDeck.find((c) => c.effect.type === "get-out-of-prison")!;
    state.treasureDeck.push(card.id);
    return;
  }
  const surpriseHas = state.surpriseDeck.some((id) => board.surpriseDeck.find((c) => c.id === id)?.effect.type === "get-out-of-prison");
  if (!surpriseHas && board.surpriseDeck.some((c) => c.effect.type === "get-out-of-prison")) {
    const card = board.surpriseDeck.find((c) => c.effect.type === "get-out-of-prison")!;
    state.surpriseDeck.push(card.id);
  }
}

// ---------------------------------------------------------------------------
// Buying / auctions
// ---------------------------------------------------------------------------

function handleBuy(state: GameState, board: BoardDef, events: GameEvent[], playerId: string): void {
  const player = assertCurrentTurn(state, playerId);
  if (state.turnPhase !== "buy") throw new EngineError("bad-phase", "Nothing to buy");
  const tile = tileAt(board, player.pos);
  if (!isOwnable(tile)) throw new EngineError("bad-tile", "This tile cannot be bought");
  if (state.properties[tile.id]) throw new EngineError("owned", "Already owned");
  if (player.cash < tile.price) throw new EngineError("no-cash", "Not enough money");
  player.cash -= tile.price;
  state.properties[tile.id] = { ownerId: playerId, houses: 0, mortgaged: false };
  events.push({ type: "PROPERTY_BOUGHT", playerId, tilePos: player.pos, price: tile.price });
  state.turnPhase = "manage";
}

function handleSkipBuy(state: GameState, board: BoardDef, events: GameEvent[], playerId: string): void {
  const player = assertCurrentTurn(state, playerId);
  if (state.turnPhase !== "buy") throw new EngineError("bad-phase", "Nothing to skip");
  const tile = tileAt(board, player.pos);
  if (state.settings.auctionOnSkip && isOwnable(tile)) {
    state.auction = {
      tilePos: player.pos,
      highBid: 0,
      highBidderId: null,
      activeBidders: alivePlayers(state).map((p) => p.id),
    };
    state.turnPhase = "auction";
    events.push({ type: "AUCTION_STARTED", tilePos: player.pos });
  } else {
    state.turnPhase = "manage";
  }
}

function handleAuctionBid(state: GameState, board: BoardDef, events: GameEvent[], playerId: string, amount: number): void {
  const auction = state.auction;
  if (!auction || state.turnPhase !== "auction") throw new EngineError("no-auction", "No auction in progress");
  const player = mustGetPlayer(state, playerId);
  if (player.bankrupt || !auction.activeBidders.includes(playerId)) throw new EngineError("not-bidding", "You are not in this auction");
  if (!Number.isInteger(amount) || amount <= auction.highBid) throw new EngineError("low-bid", "Bid must beat the current high bid");
  if (amount > player.cash) throw new EngineError("no-cash", "You cannot afford that bid");
  auction.highBid = amount;
  auction.highBidderId = playerId;
  events.push({ type: "AUCTION_BID", playerId, amount });
  checkAuctionEnd(state, board, events);
}

function handleAuctionPass(state: GameState, board: BoardDef, events: GameEvent[], playerId: string): void {
  const auction = state.auction;
  if (!auction || state.turnPhase !== "auction") throw new EngineError("no-auction", "No auction in progress");
  if (!auction.activeBidders.includes(playerId)) throw new EngineError("not-bidding", "You are not in this auction");
  if (auction.highBidderId === playerId) throw new EngineError("high-bidder", "The highest bidder cannot pass");
  auction.activeBidders = auction.activeBidders.filter((id) => id !== playerId);
  events.push({ type: "AUCTION_PASSED", playerId });
  checkAuctionEnd(state, board, events);
}

function checkAuctionEnd(state: GameState, board: BoardDef, events: GameEvent[]): void {
  const auction = state.auction!;
  const done =
    auction.activeBidders.length === 0 ||
    (auction.activeBidders.length === 1 && auction.highBidderId === auction.activeBidders[0]);
  if (done) endAuction(state, board, events);
}

function endAuction(state: GameState, board: BoardDef, events: GameEvent[]): void {
  const auction = state.auction;
  if (!auction) throw new EngineError("no-auction", "No auction in progress");
  const tile = board.tiles[auction.tilePos];
  if (auction.highBidderId && isOwnable(tile)) {
    const winner = mustGetPlayer(state, auction.highBidderId);
    winner.cash -= Math.min(winner.cash, auction.highBid);
    state.properties[tile.id] = { ownerId: winner.id, houses: 0, mortgaged: false };
    events.push({ type: "AUCTION_WON", playerId: winner.id, tilePos: auction.tilePos, amount: auction.highBid });
  } else {
    events.push({ type: "AUCTION_UNSOLD", tilePos: auction.tilePos });
  }
  state.auction = null;
  state.turnPhase = "manage";
}

// ---------------------------------------------------------------------------
// Building / mortgage
// ---------------------------------------------------------------------------

function assertManagePhase(state: GameState, playerId: string, forDebt = false): PlayerState {
  const player = mustGetPlayer(state, playerId);
  if (player.bankrupt) throw new EngineError("bankrupt", "You are bankrupt");
  if (state.turnPhase === "debt") {
    const debt = state.debts[0];
    if (!forDebt || !debt || debt.debtorId !== playerId) {
      throw new EngineError("bad-phase", "Debts must be settled first");
    }
    return player;
  }
  if (currentPlayer(state).id !== playerId) throw new EngineError("not-your-turn", "It is not your turn");
  if (state.turnPhase !== "roll" && state.turnPhase !== "manage") {
    throw new EngineError("bad-phase", "You cannot manage properties now");
  }
  return player;
}

function handleBuild(state: GameState, board: BoardDef, events: GameEvent[], playerId: string, tileId: string): void {
  const player = assertManagePhase(state, playerId);
  if (!buildableTiles(state, board, playerId).includes(tileId)) {
    throw new EngineError("cannot-build", "You cannot build there");
  }
  const tile = tileById(board, tileId)!;
  if (tile.kind !== "property") throw new EngineError("cannot-build", "Not a property");
  player.cash -= tile.housePrice;
  const owned = state.properties[tileId]!;
  owned.houses++;
  events.push({ type: "BUILT", playerId, tilePos: posOfTileId(board, tileId), houses: owned.houses });
}

function handleSellBuilding(state: GameState, board: BoardDef, events: GameEvent[], playerId: string, tileId: string): void {
  const player = assertManagePhase(state, playerId, true);
  if (!sellableBuildingTiles(state, board, playerId).includes(tileId)) {
    throw new EngineError("cannot-sell", "You cannot sell a building there");
  }
  const tile = tileById(board, tileId)!;
  if (tile.kind !== "property") throw new EngineError("cannot-sell", "Not a property");
  const owned = state.properties[tileId]!;
  owned.houses--;
  const refund = Math.floor(tile.housePrice / 2);
  player.cash += refund;
  events.push({ type: "SOLD_BUILDING", playerId, tilePos: posOfTileId(board, tileId), houses: owned.houses, refund });
  trySettleDebts(state, events);
}

function handleMortgage(state: GameState, board: BoardDef, events: GameEvent[], playerId: string, tileId: string): void {
  const player = assertManagePhase(state, playerId, true);
  if (!mortgageableTiles(state, board, playerId).includes(tileId)) {
    throw new EngineError("cannot-mortgage", "You cannot mortgage that");
  }
  const tile = tileById(board, tileId)!;
  const owned = state.properties[tileId]!;
  owned.mortgaged = true;
  const amount = mortgageValue(tile);
  player.cash += amount;
  events.push({ type: "MORTGAGED", playerId, tilePos: posOfTileId(board, tileId), amount });
  trySettleDebts(state, events);
}

function handleUnmortgage(state: GameState, board: BoardDef, events: GameEvent[], playerId: string, tileId: string): void {
  const player = assertManagePhase(state, playerId);
  if (!unmortgageableTiles(state, board, playerId).includes(tileId)) {
    throw new EngineError("cannot-unmortgage", "You cannot unmortgage that");
  }
  const tile = tileById(board, tileId)!;
  const cost = unmortgageCost(tile);
  player.cash -= cost;
  state.properties[tileId]!.mortgaged = false;
  events.push({ type: "UNMORTGAGED", playerId, tilePos: posOfTileId(board, tileId), cost });
}

// ---------------------------------------------------------------------------
// Prison exits
// ---------------------------------------------------------------------------

function handlePayPrisonFine(state: GameState, board: BoardDef, events: GameEvent[], playerId: string): void {
  const player = assertCurrentTurn(state, playerId);
  if (state.turnPhase !== "roll" || !player.inPrison) throw new EngineError("bad-phase", "You are not in prison");
  if (player.cash < board.prisonFine) throw new EngineError("no-cash", "Not enough money for the fine");
  player.cash -= board.prisonFine;
  if (state.settings.vacationCash) state.vacationPot += board.prisonFine;
  player.inPrison = false;
  player.prisonTurns = 0;
  events.push({ type: "LEFT_PRISON", playerId, how: "fine" });
  // still your roll: turnPhase stays "roll"
}

function handleUsePrisonCard(state: GameState, board: BoardDef, events: GameEvent[], playerId: string): void {
  const player = assertCurrentTurn(state, playerId);
  if (state.turnPhase !== "roll" || !player.inPrison) throw new EngineError("bad-phase", "You are not in prison");
  if (player.getOutCards <= 0) throw new EngineError("no-card", "You have no get-out card");
  player.getOutCards--;
  recycleJailCard(state, board);
  player.inPrison = false;
  player.prisonTurns = 0;
  events.push({ type: "LEFT_PRISON", playerId, how: "card" });
}

// ---------------------------------------------------------------------------
// Trades
// ---------------------------------------------------------------------------

function validateTradeSide(state: GameState, board: BoardDef, ownerId: string, side: TradeSide): void {
  if (side.cash < 0 || !Number.isInteger(side.cash)) throw new EngineError("bad-trade", "Invalid cash amount");
  const player = mustGetPlayer(state, ownerId);
  if (side.getOutCards < 0 || side.getOutCards > player.getOutCards) {
    throw new EngineError("bad-trade", "Not enough get-out cards");
  }
  for (const tileId of side.properties) {
    const owned = state.properties[tileId];
    if (!owned || owned.ownerId !== ownerId) throw new EngineError("bad-trade", "Property not owned by trader");
    if (owned.houses > 0) throw new EngineError("bad-trade", "Sell buildings before trading a property");
    if (!tileById(board, tileId)) throw new EngineError("bad-trade", "Unknown property");
  }
}

function handleProposeTrade(
  state: GameState,
  board: BoardDef,
  events: GameEvent[],
  playerId: string,
  tradeId: string,
  toId: string,
  give: TradeSide,
  take: TradeSide
): void {
  if (state.turnPhase === "auction") throw new EngineError("bad-phase", "No trading during an auction");
  const from = mustGetPlayer(state, playerId);
  const to = mustGetPlayer(state, toId);
  if (from.bankrupt || to.bankrupt) throw new EngineError("bankrupt", "Bankrupt players cannot trade");
  if (playerId === toId) throw new EngineError("bad-trade", "Cannot trade with yourself");
  if (state.trades.filter((t) => t.fromId === playerId).length >= 3) {
    throw new EngineError("too-many-trades", "Too many open trade offers");
  }
  const empty = (s: TradeSide) => s.cash === 0 && s.properties.length === 0 && s.getOutCards === 0;
  if (empty(give) && empty(take)) throw new EngineError("bad-trade", "Trade is empty");
  validateTradeSide(state, board, playerId, give);
  validateTradeSide(state, board, toId, take);
  const trade = { id: tradeId, fromId: playerId, toId, give, take };
  state.trades.push(trade);
  events.push({ type: "TRADE_PROPOSED", trade });
}

function handleAcceptTrade(state: GameState, board: BoardDef, events: GameEvent[], playerId: string, tradeId: string): void {
  if (state.turnPhase === "auction") throw new EngineError("bad-phase", "No trading during an auction");
  const trade = state.trades.find((t) => t.id === tradeId);
  if (!trade) throw new EngineError("no-trade", "Trade not found");
  if (trade.toId !== playerId) throw new EngineError("not-yours", "This offer is not addressed to you");
  const from = mustGetPlayer(state, trade.fromId);
  const to = mustGetPlayer(state, trade.toId);
  if (from.bankrupt || to.bankrupt) throw new EngineError("bankrupt", "A trader is bankrupt");
  // re-validate: things may have changed since proposal
  validateTradeSide(state, board, trade.fromId, trade.give);
  validateTradeSide(state, board, trade.toId, trade.take);
  if (from.cash < trade.give.cash) throw new EngineError("no-cash", "Proposer can no longer afford this");
  if (to.cash < trade.take.cash) throw new EngineError("no-cash", "You cannot afford this");

  from.cash -= trade.give.cash;
  to.cash += trade.give.cash;
  to.cash -= trade.take.cash;
  from.cash += trade.take.cash;
  from.getOutCards -= trade.give.getOutCards;
  to.getOutCards += trade.give.getOutCards;
  to.getOutCards -= trade.take.getOutCards;
  from.getOutCards += trade.take.getOutCards;
  for (const tileId of trade.give.properties) state.properties[tileId]!.ownerId = trade.toId;
  for (const tileId of trade.take.properties) state.properties[tileId]!.ownerId = trade.fromId;

  state.trades = state.trades.filter((t) => t.id !== tradeId);
  events.push({ type: "TRADE_ACCEPTED", tradeId, fromId: trade.fromId, toId: trade.toId });
  trySettleDebts(state, events);
}

function handleDeclineTrade(state: GameState, events: GameEvent[], playerId: string, tradeId: string): void {
  const trade = state.trades.find((t) => t.id === tradeId);
  if (!trade) throw new EngineError("no-trade", "Trade not found");
  if (trade.toId !== playerId) throw new EngineError("not-yours", "This offer is not addressed to you");
  state.trades = state.trades.filter((t) => t.id !== tradeId);
  events.push({ type: "TRADE_DECLINED", tradeId, byId: playerId });
}

function handleCancelTrade(state: GameState, events: GameEvent[], playerId: string, tradeId: string): void {
  const trade = state.trades.find((t) => t.id === tradeId);
  if (!trade) throw new EngineError("no-trade", "Trade not found");
  if (trade.fromId !== playerId) throw new EngineError("not-yours", "You did not propose this trade");
  state.trades = state.trades.filter((t) => t.id !== tradeId);
  events.push({ type: "TRADE_CANCELLED", tradeId });
}

// ---------------------------------------------------------------------------
// Bankruptcy / leaving
// ---------------------------------------------------------------------------

function handleDeclareBankruptcy(state: GameState, board: BoardDef, events: GameEvent[], playerId: string): void {
  if (state.turnPhase !== "debt") throw new EngineError("bad-phase", "You have no unpayable debt");
  const debt = state.debts[0];
  if (!debt || debt.debtorId !== playerId) throw new EngineError("not-debtor", "You are not the current debtor");
  bankruptPlayer(state, board, events, playerId, debt.creditorId);
}

function handleSurrender(
  state: GameState,
  board: BoardDef,
  events: GameEvent[],
  playerId: string,
  reason: "surrender" | "disconnect" | "kicked"
): void {
  const player = mustGetPlayer(state, playerId);
  if (player.bankrupt) return; // already out; no-op for idempotent server calls
  events.push({ type: "PLAYER_LEFT", playerId, reason });
  bankruptPlayer(state, board, events, playerId, null);
}

function bankruptPlayer(state: GameState, board: BoardDef, events: GameEvent[], playerId: string, creditorId: string | null): void {
  const player = mustGetPlayer(state, playerId);
  const creditor = creditorId ? getPlayer(state, creditorId) : undefined;
  const wasCurrent = currentPlayer(state).id === playerId;

  // liquidate buildings at half price (cash goes to the estate first)
  for (const tile of board.tiles) {
    if (tile.kind !== "property") continue;
    const owned = state.properties[tile.id];
    if (!owned || owned.ownerId !== playerId) continue;
    if (owned.houses > 0) {
      player.cash += owned.houses * Math.floor(tile.housePrice / 2);
      owned.houses = 0;
    }
  }

  // transfer or release properties
  for (const tile of board.tiles) {
    if (!isOwnable(tile)) continue;
    const owned = state.properties[tile.id];
    if (!owned || owned.ownerId !== playerId) continue;
    if (creditor && !creditor.bankrupt) {
      owned.ownerId = creditor.id; // mortgage state carries over
    } else {
      delete state.properties[tile.id]; // back to the bank, unowned
    }
  }

  // cash and get-out cards
  if (creditor && !creditor.bankrupt) {
    creditor.cash += player.cash;
    creditor.getOutCards += player.getOutCards;
  } else {
    for (let i = 0; i < player.getOutCards; i++) recycleJailCard(state, board);
  }
  player.cash = 0;
  player.getOutCards = 0;
  player.bankrupt = true;
  player.inPrison = false;

  // clean up trades involving this player
  state.trades = state.trades.filter((t) => t.fromId !== playerId && t.toId !== playerId);

  // debts: this player's debts die with them; debts owed TO them go to the bank
  state.debts = state.debts.filter((d) => d.debtorId !== playerId);
  for (const d of state.debts) if (d.creditorId === playerId) d.creditorId = null;

  // auction cleanup
  if (state.auction) {
    state.auction.activeBidders = state.auction.activeBidders.filter((id) => id !== playerId);
    if (state.auction.highBidderId === playerId) {
      state.auction.highBidderId = null;
      state.auction.highBid = 0;
    }
    if (state.auction.activeBidders.length === 0) {
      endAuction(state, board, events);
    } else if (state.auction.activeBidders.length === 1 && state.auction.highBidderId === state.auction.activeBidders[0]) {
      endAuction(state, board, events);
    }
  }

  events.push({ type: "PLAYER_BANKRUPT", playerId, creditorId: creditor && !creditor.bankrupt ? creditor.id : null });

  // win check
  const alive = alivePlayers(state);
  if (alive.length === 1) {
    state.phase = "ended";
    state.winnerId = alive[0].id;
    state.turnPhase = "manage";
    state.debts = [];
    events.push({ type: "GAME_ENDED", winnerId: alive[0].id });
    return;
  }

  // if debts remain for someone else, stay in debt phase; otherwise restore
  if (state.debts.length === 0 && state.turnPhase === "debt") {
    state.turnPhase = state.phaseBeforeDebt ?? "manage";
    state.phaseBeforeDebt = null;
  }

  if (wasCurrent && state.phase === "playing") {
    advanceTurn(state, events);
  } else if (currentPlayer(state).bankrupt && state.phase === "playing") {
    advanceTurn(state, events);
  }
}

// ---------------------------------------------------------------------------
// End of turn
// ---------------------------------------------------------------------------

function handleEndTurn(state: GameState, events: GameEvent[], playerId: string): void {
  const player = assertCurrentTurn(state, playerId);
  if (state.turnPhase !== "manage") throw new EngineError("bad-phase", "You cannot end your turn now");
  if (state.debts.length > 0) throw new EngineError("debts", "Settle your debts first");

  if (state.rolledDoubles && !player.inPrison && !player.bankrupt) {
    state.rolledDoubles = false;
    state.turnPhase = "roll";
    return;
  }
  advanceTurn(state, events);
}

function advanceTurn(state: GameState, events: GameEvent[]): void {
  const n = state.players.length;
  let idx = state.currentPlayerIdx;
  for (let i = 1; i <= n; i++) {
    const next = (state.currentPlayerIdx + i) % n;
    if (!state.players[next].bankrupt) {
      idx = next;
      break;
    }
  }
  state.currentPlayerIdx = idx;
  state.turnPhase = "roll";
  state.dice = null;
  state.doublesCount = 0;
  state.rolledDoubles = false;
  state.turnCount++;
  events.push({ type: "TURN_STARTED", playerId: state.players[idx].id, turnCount: state.turnCount });
}
