/**
 * All shared types: board data, game state, settings, actions, events, protocol.
 * This file must stay free of any runtime dependency (no DOM, no Node, no RNG).
 */

// ---------------------------------------------------------------------------
// Board data
// ---------------------------------------------------------------------------

export type TileDef =
  | { kind: "start"; name: string; salary: number }
  | {
      kind: "property";
      id: string;
      name: string;
      group: string;
      price: number;
      /** [base, 1 house, 2, 3, 4 houses, hotel] */
      rent: [number, number, number, number, number, number];
      housePrice: number;
    }
  | {
      kind: "airport";
      id: string;
      name: string;
      price: number;
      /** rent by number of airports owned (index = count-1) */
      rent: number[];
    }
  | {
      kind: "company";
      id: string;
      name: string;
      icon: string;
      price: number;
      /** dice-total multiplier by number of companies owned (index = count-1) */
      multipliers: number[];
    }
  | { kind: "tax"; name: string; amount?: number; percent?: number }
  | { kind: "treasure" }
  | { kind: "surprise" }
  | { kind: "prison" }
  | { kind: "vacation" }
  | { kind: "go-to-prison" };

export interface GroupDef {
  id: string;
  name: string;
  color: string;
  flag: string;
}

export type CardEffect =
  | { type: "collect"; amount: number }
  | { type: "pay"; amount: number }
  | { type: "collect-from-each"; amount: number }
  | { type: "pay-each"; amount: number }
  | { type: "move-to"; pos: number; collectStart: boolean }
  | { type: "move-steps"; steps: number }
  | { type: "move-nearest"; tileKind: "airport" | "company" }
  | { type: "goto-prison" }
  | { type: "get-out-of-prison" }
  | { type: "repairs"; perHouse: number; perHotel: number };

export interface CardDef {
  id: string;
  text: string;
  effect: CardEffect;
}

export interface BoardDef {
  id: string;
  name: string;
  currency: string;
  /** length must be a multiple of 4; corners at 0, n/4, n/2, 3n/4 */
  tiles: TileDef[];
  groups: Record<string, GroupDef>;
  treasureDeck: CardDef[];
  surpriseDeck: CardDef[];
  prisonFine: number;
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export interface GameSettings {
  maxPlayers: number; // 2-8
  privateRoom: boolean;
  allowBots: boolean;
  boardId: string;
  doubleRentOnFullSet: boolean;
  vacationCash: boolean;
  auctionOnSkip: boolean;
  noRentInPrison: boolean;
  mortgageEnabled: boolean;
  evenBuild: boolean;
  startingCash: number;
  randomizeOrder: boolean;
  /** seconds per decision; null = no timer */
  turnTimerSec: number | null;
}

export const DEFAULT_SETTINGS: GameSettings = {
  maxPlayers: 4,
  privateRoom: true,
  allowBots: false,
  boardId: "worldwide",
  doubleRentOnFullSet: true,
  vacationCash: true,
  auctionOnSkip: false,
  noRentInPrison: false,
  mortgageEnabled: true,
  evenBuild: true,
  startingCash: 1500,
  randomizeOrder: false,
  turnTimerSec: 90,
};

export const STARTING_CASH_OPTIONS = [500, 1000, 1500, 2000, 2500, 3000];

// ---------------------------------------------------------------------------
// Game state
// ---------------------------------------------------------------------------

export interface PlayerState {
  id: string;
  name: string;
  /** index into APPEARANCES */
  appearance: number;
  cash: number;
  pos: number;
  inPrison: boolean;
  /** failed doubles attempts while in prison */
  prisonTurns: number;
  getOutCards: number;
  bankrupt: boolean;
  connected: boolean;
  isBot: boolean;
}

export interface OwnedProperty {
  ownerId: string;
  /** 0-4 houses, 5 = hotel */
  houses: number;
  mortgaged: boolean;
}

export type TurnPhase =
  | "roll" // current player must roll (or resolve prison)
  | "buy" // may buy the tile landed on, or skip
  | "auction" // auction in progress
  | "debt" // pendingDebt must be settled (sell/mortgage or bankrupt)
  | "manage"; // post-move; may build/mortgage/trade, then end turn

export interface AuctionState {
  tilePos: number;
  highBid: number;
  highBidderId: string | null;
  /** player ids still allowed to bid */
  activeBidders: string[];
}

export interface TradeSide {
  cash: number;
  properties: string[]; // property tile ids
  getOutCards: number;
}

export interface TradeOffer {
  id: string;
  fromId: string;
  toId: string;
  give: TradeSide; // what `from` gives
  take: TradeSide; // what `from` receives
}

export interface PendingDebt {
  debtorId: string;
  /** null = bank */
  creditorId: string | null;
  amount: number;
}

export interface GameState {
  boardId: string;
  settings: GameSettings;
  phase: "playing" | "ended";
  players: PlayerState[];
  currentPlayerIdx: number;
  turnPhase: TurnPhase;
  turnCount: number;
  dice: [number, number] | null;
  doublesCount: number;
  /** player rolled doubles and gets another roll after this turn segment */
  rolledDoubles: boolean;
  /** tileId -> ownership */
  properties: Record<string, OwnedProperty>;
  /** card ids, draw from front, recycle to back */
  treasureDeck: string[];
  surpriseDeck: string[];
  auction: AuctionState | null;
  trades: TradeOffer[];
  /** unpaid obligations, settled front-first; non-empty forces turnPhase "debt" */
  debts: PendingDebt[];
  /** phase to restore once all debts are settled */
  phaseBeforeDebt: TurnPhase | null;
  vacationPot: number;
  winnerId: string | null;
  /** monotonically increasing action counter */
  seq: number;
}

// ---------------------------------------------------------------------------
// Actions (player intents + server-resolved randomness)
// ---------------------------------------------------------------------------

export type Action =
  | { type: "ROLL"; playerId: string; dice: [number, number] }
  | { type: "BUY"; playerId: string }
  | { type: "SKIP_BUY"; playerId: string }
  | { type: "AUCTION_BID"; playerId: string; amount: number }
  | { type: "AUCTION_PASS"; playerId: string }
  | { type: "BUILD"; playerId: string; tileId: string }
  | { type: "SELL_BUILDING"; playerId: string; tileId: string }
  | { type: "MORTGAGE"; playerId: string; tileId: string }
  | { type: "UNMORTGAGE"; playerId: string; tileId: string }
  | { type: "PAY_PRISON_FINE"; playerId: string }
  | { type: "USE_PRISON_CARD"; playerId: string }
  | { type: "PROPOSE_TRADE"; playerId: string; tradeId: string; toId: string; give: TradeSide; take: TradeSide }
  | { type: "ACCEPT_TRADE"; playerId: string; tradeId: string }
  | { type: "DECLINE_TRADE"; playerId: string; tradeId: string }
  | { type: "CANCEL_TRADE"; playerId: string; tradeId: string }
  | { type: "DECLARE_BANKRUPTCY"; playerId: string }
  | { type: "SURRENDER"; playerId: string }
  | { type: "END_TURN"; playerId: string }
  // system actions injected by the server (timers / room lifecycle)
  | { type: "FORCE_END_AUCTION" }
  | { type: "REMOVE_PLAYER"; playerId: string; reason: "disconnect" | "kicked" | "surrender" };

export type ActionKind = Action["type"];

// ---------------------------------------------------------------------------
// Events (engine output for log / animation / sound)
// ---------------------------------------------------------------------------

export type GameEvent =
  | { type: "TURN_STARTED"; playerId: string; turnCount: number }
  | { type: "DICE_ROLLED"; playerId: string; dice: [number, number]; isDoubles: boolean }
  | { type: "MOVED"; playerId: string; from: number; to: number; passedStart: boolean }
  | { type: "TELEPORTED"; playerId: string; from: number; to: number }
  | { type: "SALARY_COLLECTED"; playerId: string; amount: number }
  | { type: "PROPERTY_BOUGHT"; playerId: string; tilePos: number; price: number }
  | { type: "RENT_PAID"; payerId: string; ownerId: string; tilePos: number; amount: number }
  | { type: "TAX_PAID"; playerId: string; tilePos: number; amount: number }
  | { type: "CARD_DRAWN"; playerId: string; deck: "treasure" | "surprise"; cardId: string; text: string }
  | { type: "PAID_BANK"; playerId: string; amount: number; reason: string }
  | { type: "COLLECTED_BANK"; playerId: string; amount: number; reason: string }
  | { type: "PAID_PLAYER"; fromId: string; toId: string; amount: number; reason: string }
  | { type: "SENT_TO_PRISON"; playerId: string }
  | { type: "LEFT_PRISON"; playerId: string; how: "fine" | "card" | "doubles" | "forced" }
  | { type: "PRISON_ROLL_FAILED"; playerId: string; attempt: number }
  | { type: "BUILT"; playerId: string; tilePos: number; houses: number }
  | { type: "SOLD_BUILDING"; playerId: string; tilePos: number; houses: number; refund: number }
  | { type: "MORTGAGED"; playerId: string; tilePos: number; amount: number }
  | { type: "UNMORTGAGED"; playerId: string; tilePos: number; cost: number }
  | { type: "AUCTION_STARTED"; tilePos: number }
  | { type: "AUCTION_BID"; playerId: string; amount: number }
  | { type: "AUCTION_PASSED"; playerId: string }
  | { type: "AUCTION_WON"; playerId: string; tilePos: number; amount: number }
  | { type: "AUCTION_UNSOLD"; tilePos: number }
  | { type: "TRADE_PROPOSED"; trade: TradeOffer }
  | { type: "TRADE_ACCEPTED"; tradeId: string; fromId: string; toId: string }
  | { type: "TRADE_DECLINED"; tradeId: string; byId: string }
  | { type: "TRADE_CANCELLED"; tradeId: string }
  | { type: "DEBT_INCURRED"; debtorId: string; creditorId: string | null; amount: number }
  | { type: "DEBT_SETTLED"; debtorId: string }
  | { type: "VACATION_CASH_COLLECTED"; playerId: string; amount: number }
  | { type: "PLAYER_BANKRUPT"; playerId: string; creditorId: string | null }
  | { type: "PLAYER_LEFT"; playerId: string; reason: string }
  | { type: "GAME_ENDED"; winnerId: string };

// ---------------------------------------------------------------------------
// Room / protocol types (used by server + client)
// ---------------------------------------------------------------------------

export interface RoomMember {
  playerId: string;
  nickname: string;
  appearance: number;
  isHost: boolean;
  isBot: boolean;
  spectator: boolean;
  connected: boolean;
}

export interface RoomView {
  code: string;
  phase: "lobby" | "playing" | "ended";
  hostId: string;
  members: RoomMember[];
  settings: GameSettings;
}

export interface ChatMessage {
  playerId: string;
  nickname: string;
  text: string;
  ts: number;
}

export interface PublicRoomInfo {
  code: string;
  players: number;
  maxPlayers: number;
  boardId: string;
  phase: "lobby" | "playing" | "ended";
}

export interface TimerInfo {
  kind: "turn" | "auction" | "reconnect";
  playerId: string | null;
  deadlineTs: number;
  serverNow: number;
}

export interface ServerToClientEvents {
  "room:state": (view: RoomView) => void;
  "chat:message": (msg: ChatMessage) => void;
  "game:started": (state: GameState) => void;
  "game:update": (payload: { events: GameEvent[]; state: GameState }) => void;
  "game:timer": (info: TimerInfo | null) => void;
  "game:ended": (payload: { winnerId: string; state: GameState }) => void;
  "room:error": (payload: { code: string; message: string }) => void;
  "kick:vote": (payload: { targetId: string; votes: number; needed: number }) => void;
}

export interface ClientToServerEvents {
  "room:create": (
    payload: { nickname: string; appearance: number },
    ack: (res: { ok: true; roomCode: string; playerToken: string; playerId: string } | { ok: false; error: string }) => void
  ) => void;
  "room:join": (
    payload: { roomCode: string; nickname: string; appearance: number; playerToken?: string; spectate?: boolean },
    ack: (res: { ok: true; playerToken: string; playerId: string; spectator: boolean } | { ok: false; error: string }) => void
  ) => void;
  "room:settings": (partial: Partial<GameSettings>) => void;
  "room:start": () => void;
  "room:add-bot": () => void;
  "room:remove-bot": (botId: string) => void;
  "room:kick-vote": (targetId: string) => void;
  "chat:send": (text: string) => void;
  "game:action": (action: Action, ack?: (res: { ok: true } | { ok: false; error: string }) => void) => void;
}

// ---------------------------------------------------------------------------
// Player appearances (color + emoji token)
// ---------------------------------------------------------------------------

export interface Appearance {
  color: string;
  name: string;
}

/** players are identified by color, richup-style */
export const APPEARANCES: Appearance[] = [
  { color: "#ef4444", name: "Crimson" },
  { color: "#3b82f6", name: "Azure" },
  { color: "#22c55e", name: "Emerald" },
  { color: "#eab308", name: "Gold" },
  { color: "#a855f7", name: "Violet" },
  { color: "#ec4899", name: "Rose" },
  { color: "#14b8a6", name: "Teal" },
  { color: "#f97316", name: "Tangerine" },
  { color: "#84cc16", name: "Lime" },
  { color: "#06b6d4", name: "Cyan" },
  { color: "#6366f1", name: "Indigo" },
  { color: "#e2e8f0", name: "Silver" },
];

export class EngineError extends Error {
  constructor(public code: string, message: string) {
    super(message);
    this.name = "EngineError";
  }
}
