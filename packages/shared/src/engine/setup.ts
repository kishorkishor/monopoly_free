import type { BoardDef, GameSettings, GameState } from "../types.js";

export interface SetupPlayer {
  id: string;
  name: string;
  appearance: number;
  isBot: boolean;
}

/**
 * Create the initial game state. All randomness is resolved by the caller:
 * pass players already in turn order and decks already shuffled.
 */
export function createInitialState(
  settings: GameSettings,
  board: BoardDef,
  players: SetupPlayer[],
  decks?: { treasure: string[]; surprise: string[] }
): GameState {
  if (players.length < 2) throw new Error("Need at least 2 players");
  return {
    boardId: board.id,
    settings,
    phase: "playing",
    players: players.map((p) => ({
      id: p.id,
      name: p.name,
      appearance: p.appearance,
      cash: settings.startingCash,
      pos: 0,
      inPrison: false,
      prisonTurns: 0,
      getOutCards: 0,
      bankrupt: false,
      connected: true,
      isBot: p.isBot,
    })),
    currentPlayerIdx: 0,
    turnPhase: "roll",
    turnCount: 1,
    dice: null,
    doublesCount: 0,
    rolledDoubles: false,
    properties: {},
    treasureDeck: decks?.treasure ?? board.treasureDeck.map((c) => c.id),
    surpriseDeck: decks?.surprise ?? board.surpriseDeck.map((c) => c.id),
    auction: null,
    trades: [],
    debts: [],
    phaseBeforeDebt: null,
    vacationPot: 0,
    winnerId: null,
    seq: 0,
  };
}
