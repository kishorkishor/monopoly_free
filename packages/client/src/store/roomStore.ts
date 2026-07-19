import { create } from "zustand";
import type { ChatMessage, RoomView, TimerInfo } from "@monopoly/shared";

interface KickVote {
  targetId: string;
  votes: number;
  needed: number;
}

interface RoomStore {
  connected: boolean;
  view: RoomView | null;
  chat: ChatMessage[];
  timer: TimerInfo | null;
  kickVote: KickVote | null;
  error: string | null;
  myPlayerId: string | null;
  spectator: boolean;
  setConnected(v: boolean): void;
  setView(view: RoomView): void;
  addChat(msg: ChatMessage): void;
  setTimer(info: TimerInfo | null): void;
  setKickVote(v: KickVote | null): void;
  setError(msg: string | null): void;
  setIdentity(playerId: string, spectator: boolean): void;
  reset(): void;
}

export const useRoomStore = create<RoomStore>((set) => ({
  connected: false,
  view: null,
  chat: [],
  timer: null,
  kickVote: null,
  error: null,
  myPlayerId: null,
  spectator: false,
  setConnected: (connected) => set({ connected }),
  setView: (view) => set({ view }),
  addChat: (msg) => set((s) => ({ chat: [...s.chat, msg].slice(-100) })),
  setTimer: (timer) => set({ timer }),
  setKickVote: (kickVote) => set({ kickVote }),
  setError: (error) => set({ error }),
  setIdentity: (myPlayerId, spectator) => set({ myPlayerId, spectator }),
  reset: () => set({ view: null, chat: [], timer: null, kickVote: null, error: null, myPlayerId: null, spectator: false }),
}));
