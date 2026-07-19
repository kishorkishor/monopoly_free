import {
  Action,
  BoardDef,
  EngineError,
  GameEvent,
  GameSettings,
  GameState,
  applyAction,
  createInitialState,
  decideBotAction,
  getBoard,
  type SetupPlayer,
} from "@monopoly/shared";
import { rollDice, shuffle } from "./rng.js";

export interface RunnerCallbacks {
  broadcast(state: GameState, events: GameEvent[]): void;
  broadcastTimer(kind: "turn" | "auction", playerId: string | null, deadlineTs: number): void;
  clearTimer(): void;
  onGameEnd(winnerId: string): void;
}

const AUCTION_TIMEOUT_MS = 12_000;
const BOT_DELAY_MS = () => 600 + Math.random() * 600;

/**
 * Authoritative game loop for one room: validates intents, injects real dice,
 * runs turn/auction timers with auto-actions, and drives bot players.
 * All engine calls are serialized through act().
 */
export class GameRunner {
  state: GameState;
  readonly board: BoardDef;
  private botTimer: NodeJS.Timeout | null = null;
  private turnTimer: NodeJS.Timeout | null = null;
  private auctionTimer: NodeJS.Timeout | null = null;
  private stopped = false;
  private acting = false;

  constructor(
    settings: GameSettings,
    players: SetupPlayer[],
    private cb: RunnerCallbacks
  ) {
    this.board = getBoard(settings.boardId);
    const order = settings.randomizeOrder ? shuffle(players) : players;
    this.state = createInitialState(settings, this.board, order, {
      treasure: shuffle(this.board.treasureDeck.map((c) => c.id)),
      surprise: shuffle(this.board.surpriseDeck.map((c) => c.id)),
    });
  }

  start(): void {
    this.cb.broadcast(this.state, []);
    this.afterAction();
  }

  stop(): void {
    this.stopped = true;
    for (const t of [this.botTimer, this.turnTimer, this.auctionTimer]) if (t) clearTimeout(t);
  }

  /** player intent from a socket; returns an error string or null */
  playerAction(playerId: string, action: Action): string | null {
    if (this.stopped) return "Game is over";
    if ("playerId" in action && action.playerId !== playerId) return "Action does not belong to you";
    if (action.type === "FORCE_END_AUCTION" || action.type === "REMOVE_PLAYER") return "Not allowed";
    return this.act(action);
  }

  /** system action (timers, disconnects) */
  systemAction(action: Action): string | null {
    if (this.stopped) return "Game is over";
    return this.act(action);
  }

  private act(action: Action): string | null {
    if (this.acting) return "Busy, try again"; // engine is sync; this should never trigger
    this.acting = true;
    try {
      const resolved = action.type === "ROLL" ? { ...action, dice: rollDice() } : action;
      const { state, events } = applyAction(this.state, this.board, resolved);
      this.state = state;
      this.cb.broadcast(state, events);
      this.afterAction();
      if (state.phase === "ended" && state.winnerId) {
        this.stop();
        this.cb.onGameEnd(state.winnerId);
      }
      return null;
    } catch (err) {
      if (err instanceof EngineError) return err.message;
      console.error("engine error", err);
      return "Internal error";
    } finally {
      this.acting = false;
    }
  }

  /** reschedule bots and timers after every state change */
  private afterAction(): void {
    if (this.stopped || this.state.phase === "ended") return;
    this.scheduleBots();
    this.scheduleTurnTimer();
    this.scheduleAuctionTimer();
  }

  private scheduleBots(): void {
    if (this.botTimer) clearTimeout(this.botTimer);
    const bot = this.state.players.find(
      (p) => p.isBot && !p.bankrupt && decideBotAction(this.state, this.board, p.id) !== null
    );
    if (!bot) return;
    this.botTimer = setTimeout(() => {
      if (this.stopped) return;
      const action = decideBotAction(this.state, this.board, bot.id);
      if (action) this.act(action);
    }, BOT_DELAY_MS());
  }

  /** whose decision the turn timer is waiting on */
  private pendingActorId(): string | null {
    const s = this.state;
    if (s.turnPhase === "debt") return s.debts[0]?.debtorId ?? null;
    if (s.turnPhase === "auction") return null; // auction has its own timer
    return s.players[s.currentPlayerIdx]?.id ?? null;
  }

  private scheduleTurnTimer(): void {
    if (this.turnTimer) clearTimeout(this.turnTimer);
    this.turnTimer = null;
    const seconds = this.state.settings.turnTimerSec;
    const actorId = this.pendingActorId();
    if (!seconds || !actorId) {
      if (!this.state.auction) this.cb.clearTimer();
      return;
    }
    const actor = this.state.players.find((p) => p.id === actorId);
    if (!actor || actor.isBot || actor.bankrupt) {
      this.cb.clearTimer();
      return;
    }
    const deadline = Date.now() + seconds * 1000;
    this.cb.broadcastTimer("turn", actorId, deadline);
    this.turnTimer = setTimeout(() => this.autoAct(actorId), seconds * 1000);
  }

  /** timeout: let the bot brain decide for the stalled human (roll/skip/end/settle debt) */
  private autoAct(actorId: string): void {
    if (this.stopped || this.state.phase === "ended") return;
    for (let i = 0; i < 30; i++) {
      if (this.pendingActorId() !== actorId) break;
      const action = decideBotAction(this.state, this.board, actorId);
      if (!action) break;
      const err = this.act(action);
      if (err) break;
      // stop once the turn moved on
      if (this.state.players[this.state.currentPlayerIdx]?.id !== actorId && this.state.turnPhase !== "debt") break;
    }
  }

  private scheduleAuctionTimer(): void {
    if (this.auctionTimer) {
      clearTimeout(this.auctionTimer);
      this.auctionTimer = null;
    }
    if (!this.state.auction) return;
    const deadline = Date.now() + AUCTION_TIMEOUT_MS;
    this.cb.broadcastTimer("auction", null, deadline);
    this.auctionTimer = setTimeout(() => {
      if (!this.stopped && this.state.auction) this.act({ type: "FORCE_END_AUCTION" });
    }, AUCTION_TIMEOUT_MS);
  }

  removePlayer(playerId: string, reason: "disconnect" | "kicked" | "surrender"): void {
    const player = this.state.players.find((p) => p.id === playerId);
    if (!player || player.bankrupt || this.state.phase === "ended") return;
    this.systemAction({ type: "REMOVE_PLAYER", playerId, reason });
  }

  setConnected(playerId: string, connected: boolean): void {
    const player = this.state.players.find((p) => p.id === playerId);
    if (!player) return;
    player.connected = connected;
    this.cb.broadcast(this.state, []);
  }
}
