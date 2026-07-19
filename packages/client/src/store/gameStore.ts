import { create } from "zustand";
import type { BoardDef, GameEvent, GameState } from "@monopoly/shared";
import type { GameDriver } from "../game/driver";
import { playEventSounds } from "../game/sound";

export interface LogEntry {
  id: number;
  event: GameEvent;
}

interface GameStore {
  driver: GameDriver | null;
  board: BoardDef | null;
  state: GameState | null;
  log: LogEntry[];
  lastEvents: GameEvent[];
  attach(driver: GameDriver, board: BoardDef): () => void;
  reset(): void;
}

let logId = 0;

export const useGameStore = create<GameStore>((set, get) => ({
  driver: null,
  board: null,
  state: null,
  log: [],
  lastEvents: [],
  attach(driver, board) {
    const unsub = driver.subscribe((state, events) => {
      const entries = events.map((event) => ({ id: ++logId, event }));
      playEventSounds(events, driver.myPlayerId);
      set((prev) => ({
        state,
        lastEvents: events,
        log: [...prev.log, ...entries].slice(-200),
      }));
    });
    set({ driver, board, log: [], lastEvents: [] });
    return () => {
      unsub();
      driver.destroy();
      get().reset();
    };
  },
  reset() {
    set({ driver: null, board: null, state: null, log: [], lastEvents: [] });
  },
}));
