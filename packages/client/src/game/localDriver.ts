import {
  Action,
  BoardDef,
  DEFAULT_SETTINGS,
  EngineError,
  GameEvent,
  GameSettings,
  GameState,
  applyAction,
  createInitialState,
  decideBotAction,
  getBoard,
} from "@monopoly/shared";
import type { DispatchResult, GameDriver } from "./driver";

const BOT_NAMES = ["Ada Bot", "Turing Bot", "Nova Bot", "Pixel Bot", "Mono Bot", "Lucky Bot", "Rich Bot"];

export interface LocalGameOptions {
  nickname: string;
  appearance: number;
  botCount: number;
  settings: Partial<GameSettings>;
}

/** Runs the whole game in the browser: 1 human + N bots. */
export class LocalGameDriver implements GameDriver {
  readonly myPlayerId = "me";
  private state: GameState;
  private board: BoardDef;
  private listeners = new Set<(state: GameState, events: GameEvent[]) => void>();
  private botTimer: ReturnType<typeof setTimeout> | null = null;
  private auctionTimer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;

  constructor(options: LocalGameOptions) {
    const settings: GameSettings = { ...DEFAULT_SETTINGS, ...options.settings };
    this.board = getBoard(settings.boardId);
    const players = [
      { id: "me", name: options.nickname || "You", appearance: options.appearance, isBot: false },
      ...Array.from({ length: options.botCount }, (_, i) => ({
        id: `bot${i + 1}`,
        name: BOT_NAMES[i % BOT_NAMES.length],
        appearance: (options.appearance + i + 1) % 12,
        isBot: true,
      })),
    ];
    const order = settings.randomizeOrder ? shuffle(players) : players;
    this.state = createInitialState(settings, this.board, order, {
      treasure: shuffle(this.board.treasureDeck.map((c) => c.id)),
      surprise: shuffle(this.board.surpriseDeck.map((c) => c.id)),
    });
  }

  get currentState(): GameState {
    return this.state;
  }

  get boardDef(): BoardDef {
    return this.board;
  }

  start(): void {
    this.emit([]);
    this.scheduleBots();
  }

  async dispatch(action: Action): Promise<DispatchResult> {
    if (this.destroyed) return { ok: false, error: "Game closed" };
    try {
      const resolved = action.type === "ROLL" ? { ...action, dice: rollDice() } : action;
      const { state, events } = applyAction(this.state, this.board, resolved);
      this.state = state;
      this.emit(events);
      this.scheduleBots();
      this.manageAuctionTimer();
      return { ok: true };
    } catch (err) {
      if (err instanceof EngineError) return { ok: false, error: err.message };
      throw err;
    }
  }

  subscribe(cb: (state: GameState, events: GameEvent[]) => void): () => void {
    this.listeners.add(cb);
    cb(this.state, []);
    return () => this.listeners.delete(cb);
  }

  destroy(): void {
    this.destroyed = true;
    if (this.botTimer) clearTimeout(this.botTimer);
    if (this.auctionTimer) clearTimeout(this.auctionTimer);
    this.listeners.clear();
  }

  private emit(events: GameEvent[]): void {
    for (const cb of this.listeners) cb(this.state, events);
  }

  /** find any bot with something to do and act after a human-feeling delay */
  private scheduleBots(): void {
    if (this.destroyed || this.state.phase === "ended") return;
    if (this.botTimer) clearTimeout(this.botTimer);
    const bot = this.state.players.find(
      (p) => p.isBot && !p.bankrupt && decideBotAction(this.state, this.board, p.id) !== null
    );
    if (!bot) return;
    this.botTimer = setTimeout(() => {
      if (this.destroyed || this.state.phase === "ended") return;
      const action = decideBotAction(this.state, this.board, bot.id);
      if (!action) return;
      void this.dispatch(action);
    }, 500 + Math.random() * 700);
  }

  /** auctions end automatically if humans stall */
  private manageAuctionTimer(): void {
    if (this.auctionTimer) {
      clearTimeout(this.auctionTimer);
      this.auctionTimer = null;
    }
    if (this.state.auction) {
      this.auctionTimer = setTimeout(() => {
        if (!this.destroyed && this.state.auction) {
          void this.dispatch({ type: "FORCE_END_AUCTION" });
        }
      }, 15000);
    }
  }
}

function rollDice(): [number, number] {
  return [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
