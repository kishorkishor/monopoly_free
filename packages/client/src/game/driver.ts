import type { Action, GameEvent, GameState } from "@monopoly/shared";

export interface DispatchResult {
  ok: boolean;
  error?: string;
}

/**
 * Common interface for a game backend. LocalGameDriver runs the engine
 * in-browser (practice vs bots); SocketGameDriver talks to the server.
 * The future 3D client uses the same interface.
 */
export interface GameDriver {
  readonly myPlayerId: string;
  dispatch(action: Action): Promise<DispatchResult>;
  subscribe(cb: (state: GameState, events: GameEvent[]) => void): () => void;
  destroy(): void;
}
