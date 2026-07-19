import {
  Action,
  BoardDef,
  DEFAULT_SETTINGS,
  GameEvent,
  GameSettings,
  GameState,
  applyAction,
  classicBoard,
  createInitialState,
} from "../src/index.js";

export function makeGame(
  overrides: Partial<GameSettings> = {},
  board: BoardDef = classicBoard,
  playerCount = 3
): GameState {
  const settings = { ...DEFAULT_SETTINGS, ...overrides };
  const players = Array.from({ length: playerCount }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
    appearance: i,
    isBot: false,
  }));
  return createInitialState(settings, board, players);
}

export interface StepResult {
  state: GameState;
  events: GameEvent[];
}

/** apply a list of actions, returning final state and all events */
export function run(state: GameState, board: BoardDef, actions: Action[]): StepResult {
  const allEvents: GameEvent[] = [];
  let s = state;
  for (const action of actions) {
    const result = applyAction(s, board, action);
    s = result.state;
    allEvents.push(...result.events);
  }
  return { state: s, events: allEvents };
}

export function roll(playerId: string, d1: number, d2: number): Action {
  return { type: "ROLL", playerId, dice: [d1, d2] };
}

/** deterministic LCG for the simulation test */
export function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}
