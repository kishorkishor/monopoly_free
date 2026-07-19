import { io, type Socket } from "socket.io-client";
import type {
  Action,
  ClientToServerEvents,
  GameEvent,
  GameState,
  ServerToClientEvents,
} from "@monopoly/shared";
import { getBoard } from "@monopoly/shared";
import type { DispatchResult, GameDriver } from "../game/driver";
import { setRoomToken, getRoomToken } from "../game/session";
import { useRoomStore } from "../store/roomStore";
import { useGameStore } from "../store/gameStore";

export const SERVER_URL: string =
  (import.meta.env.VITE_SERVER_URL as string | undefined) ?? "http://localhost:3001";

type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: GameSocket | null = null;

export function getSocket(): GameSocket {
  if (!socket) {
    socket = io(SERVER_URL, {
      autoConnect: false,
      reconnection: true,
      reconnectionAttempts: Infinity,
      timeout: 60000, // generous: free-tier servers cold-start slowly
    });
    bindGlobalHandlers(socket);
  }
  if (!socket.connected) socket.connect();
  return socket;
}

function bindGlobalHandlers(s: GameSocket): void {
  s.on("connect", () => useRoomStore.getState().setConnected(true));
  s.on("disconnect", () => useRoomStore.getState().setConnected(false));
  s.on("room:state", (view) => useRoomStore.getState().setView(view));
  s.on("chat:message", (msg) => useRoomStore.getState().addChat(msg));
  s.on("game:timer", (info) => useRoomStore.getState().setTimer(info));
  s.on("kick:vote", (payload) => useRoomStore.getState().setKickVote(payload));
  s.on("room:error", (payload) => useRoomStore.getState().setError(payload.message));
  s.on("game:started", (state) => activeDriver?.receive(state, []));
  s.on("game:update", ({ events, state }) => activeDriver?.receive(state, events));
  s.on("game:ended", ({ state }) => activeDriver?.receive(state, []));
}

export function createRoom(nickname: string, appearance: number): Promise<string> {
  const s = getSocket();
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Server did not respond — try again in a minute")), 70000);
    s.emit("room:create", { nickname, appearance }, (res) => {
      clearTimeout(timeout);
      if (res.ok) {
        setRoomToken(res.roomCode, res.playerToken);
        resolve(res.roomCode);
      } else {
        reject(new Error(res.error));
      }
    });
  });
}

export interface JoinResult {
  playerId: string;
  spectator: boolean;
}

const joinsInFlight = new Map<string, Promise<JoinResult>>();

export function joinRoom(roomCode: string, nickname: string, appearance: number, spectate = false): Promise<JoinResult> {
  // React StrictMode double-mounts pages; reuse the in-flight join so we
  // never create two memberships for one browser
  const existing = joinsInFlight.get(roomCode);
  if (existing) return existing;
  const promise = joinRoomInner(roomCode, nickname, appearance, spectate);
  joinsInFlight.set(roomCode, promise);
  promise.finally(() => joinsInFlight.delete(roomCode));
  return promise;
}

function joinRoomInner(roomCode: string, nickname: string, appearance: number, spectate: boolean): Promise<JoinResult> {
  const s = getSocket();
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Server did not respond — try again in a minute")), 70000);
    s.emit(
      "room:join",
      { roomCode, nickname, appearance, playerToken: getRoomToken(roomCode) ?? undefined, spectate },
      (res) => {
        clearTimeout(timeout);
        if (res.ok) {
          setRoomToken(roomCode, res.playerToken);
          resolve({ playerId: res.playerId, spectator: res.spectator });
        } else {
          reject(new Error(res.error));
        }
      }
    );
  });
}

// ---------------------------------------------------------------------------
// Socket-backed game driver
// ---------------------------------------------------------------------------

let activeDriver: SocketGameDriver | null = null;

export class SocketGameDriver implements GameDriver {
  private listeners = new Set<(state: GameState, events: GameEvent[]) => void>();
  private lastState: GameState | null = null;

  constructor(public readonly myPlayerId: string) {
    activeDriver = this;
  }

  receive(state: GameState, events: GameEvent[]): void {
    this.lastState = state;
    for (const cb of this.listeners) cb(state, events);
  }

  get state(): GameState | null {
    return this.lastState;
  }

  dispatch(action: Action): Promise<DispatchResult> {
    const s = getSocket();
    return new Promise((resolve) => {
      s.emit("game:action", action, (res) => {
        resolve(res.ok ? { ok: true } : { ok: false, error: res.error });
      });
    });
  }

  subscribe(cb: (state: GameState, events: GameEvent[]) => void): () => void {
    this.listeners.add(cb);
    if (this.lastState) cb(this.lastState, []);
    return () => this.listeners.delete(cb);
  }

  destroy(): void {
    if (activeDriver === this) activeDriver = null;
    this.listeners.clear();
  }
}

/** wire a driver into the game store once the server reports a started game */
export function attachSocketGame(playerId: string): SocketGameDriver {
  const driver = new SocketGameDriver(playerId);
  const view = useRoomStore.getState().view;
  const boardId = view?.settings.boardId ?? "worldwide";
  useGameStore.getState().attach(driver, getBoard(boardId));
  return driver;
}
