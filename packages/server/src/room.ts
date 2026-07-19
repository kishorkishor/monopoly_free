import type { Server } from "socket.io";
import {
  Action,
  ChatMessage,
  DEFAULT_SETTINGS,
  GameSettings,
  RoomMember,
  RoomView,
  STARTING_CASH_OPTIONS,
  type GameState,
  type GameEvent,
} from "@monopoly/shared";
import { GameRunner } from "./gameRunner.js";
import { makeId, makeToken } from "./rng.js";

const BOT_NAMES = ["Ada Bot", "Turing Bot", "Nova Bot", "Pixel Bot", "Mono Bot", "Lucky Bot", "Rich Bot"];
const DISCONNECT_GRACE_LOBBY_MS = 60_000;
const DISCONNECT_GRACE_GAME_MS = 120_000;

interface Member {
  playerId: string;
  token: string;
  nickname: string;
  appearance: number;
  isHost: boolean;
  isBot: boolean;
  spectator: boolean;
  socketId: string | null;
  disconnectTimer: NodeJS.Timeout | null;
}

export class Room {
  readonly code: string;
  phase: "lobby" | "playing" | "ended" = "lobby";
  settings: GameSettings = { ...DEFAULT_SETTINGS, allowBots: true };
  members = new Map<string, Member>(); // by token
  chat: ChatMessage[] = [];
  runner: GameRunner | null = null;
  lastActivity = Date.now();
  private kickVotes = new Map<string, Set<string>>();

  constructor(
    code: string,
    private io: Server
  ) {
    this.code = code;
  }

  get channel(): string {
    return `room:${this.code}`;
  }

  touch(): void {
    this.lastActivity = Date.now();
  }

  connectedCount(): number {
    return [...this.members.values()].filter((m) => m.socketId !== null).length;
  }

  playerMembers(): Member[] {
    return [...this.members.values()].filter((m) => !m.spectator);
  }

  // -------------------------------------------------------------------------
  // membership
  // -------------------------------------------------------------------------

  join(
    socketId: string,
    opts: { nickname: string; appearance: number; token?: string; spectate?: boolean; asHost?: boolean }
  ): { ok: true; member: Member } | { ok: false; error: string } {
    this.touch();

    // reconnect with an existing token
    if (opts.token) {
      const existing = this.members.get(opts.token);
      if (existing && !existing.isBot) {
        existing.socketId = socketId;
        if (existing.disconnectTimer) {
          clearTimeout(existing.disconnectTimer);
          existing.disconnectTimer = null;
        }
        this.runner?.setConnected(existing.playerId, true);
        this.broadcastView();
        return { ok: true, member: existing };
      }
    }

    const nickname = sanitizeName(opts.nickname);
    const nameTaken = [...this.members.values()].some(
      (m) => m.nickname.toLowerCase() === nickname.toLowerCase()
    );
    const finalName = nameTaken ? `${nickname}-${this.members.size}` : nickname;

    const wantSpectate =
      opts.spectate ||
      this.phase !== "lobby" ||
      this.playerMembers().length >= this.settings.maxPlayers;

    const member: Member = {
      playerId: makeId(),
      token: makeToken(),
      nickname: finalName,
      appearance: opts.appearance ?? 0,
      isHost: opts.asHost ?? false,
      isBot: false,
      spectator: wantSpectate && !opts.asHost,
      socketId,
      disconnectTimer: null,
    };
    this.members.set(member.token, member);
    this.broadcastView();
    return { ok: true, member };
  }

  handleDisconnect(token: string): void {
    const member = this.members.get(token);
    if (!member) return;
    member.socketId = null;
    this.runner?.setConnected(member.playerId, false);
    this.broadcastView();

    const grace = this.phase === "playing" ? DISCONNECT_GRACE_GAME_MS : DISCONNECT_GRACE_LOBBY_MS;
    member.disconnectTimer = setTimeout(() => {
      if (this.phase === "playing" && !member.spectator) {
        this.runner?.removePlayer(member.playerId, "disconnect");
      }
      this.members.delete(token);
      this.migrateHost();
      this.broadcastView();
    }, grace);
  }

  leave(token: string): void {
    const member = this.members.get(token);
    if (!member) return;
    if (this.phase === "playing" && !member.spectator) {
      this.runner?.removePlayer(member.playerId, "surrender");
    }
    if (member.disconnectTimer) clearTimeout(member.disconnectTimer);
    this.members.delete(token);
    this.migrateHost();
    this.broadcastView();
  }

  private migrateHost(): void {
    if ([...this.members.values()].some((m) => m.isHost)) return;
    const next = [...this.members.values()].find((m) => !m.isBot && !m.spectator);
    if (next) next.isHost = true;
  }

  private memberByPlayerId(playerId: string): Member | undefined {
    return [...this.members.values()].find((m) => m.playerId === playerId);
  }

  isHost(playerId: string): boolean {
    return this.memberByPlayerId(playerId)?.isHost ?? false;
  }

  // -------------------------------------------------------------------------
  // lobby controls
  // -------------------------------------------------------------------------

  updateSettings(playerId: string, partial: Partial<GameSettings>): void {
    if (!this.isHost(playerId) || this.phase !== "lobby") return;
    const next = { ...this.settings, ...sanitizeSettings(partial) };
    this.settings = next;
    // demote overflow players to spectators if maxPlayers shrank
    const players = this.playerMembers();
    if (players.length > next.maxPlayers) {
      for (const m of players.slice(next.maxPlayers)) m.spectator = true;
    }
    this.touch();
    this.broadcastView();
  }

  addBot(playerId: string): void {
    if (!this.isHost(playerId) || this.phase !== "lobby" || !this.settings.allowBots) return;
    if (this.playerMembers().length >= this.settings.maxPlayers) return;
    const botNumber = this.playerMembers().filter((m) => m.isBot).length;
    const member: Member = {
      playerId: makeId(),
      token: makeToken(),
      nickname: BOT_NAMES[botNumber % BOT_NAMES.length],
      appearance: (7 + botNumber) % 12,
      isHost: false,
      isBot: true,
      spectator: false,
      socketId: null,
      disconnectTimer: null,
    };
    this.members.set(member.token, member);
    this.touch();
    this.broadcastView();
  }

  removeBot(playerId: string, botId: string): void {
    if (!this.isHost(playerId) || this.phase !== "lobby") return;
    for (const [token, m] of this.members) {
      if (m.playerId === botId && m.isBot) this.members.delete(token);
    }
    this.broadcastView();
  }

  startGame(playerId: string): void {
    if (!this.isHost(playerId) || this.phase !== "lobby") return;
    const players = this.playerMembers();
    if (players.length < 2) return;
    this.phase = "playing";
    this.touch();

    this.runner = new GameRunner(
      { ...this.settings },
      players.map((m) => ({
        id: m.playerId,
        name: m.nickname,
        appearance: m.appearance,
        isBot: m.isBot,
      })),
      {
        broadcast: (state, events) => this.broadcastGame(state, events),
        broadcastTimer: (kind, pid, deadlineTs) =>
          this.io.to(this.channel).emit("game:timer", { kind, playerId: pid, deadlineTs, serverNow: Date.now() }),
        clearTimer: () => this.io.to(this.channel).emit("game:timer", null),
        onGameEnd: (winnerId) => {
          this.phase = "ended";
          this.io.to(this.channel).emit("game:ended", { winnerId, state: this.runner!.state });
          this.broadcastView();
        },
      }
    );
    this.broadcastView();
    this.io.to(this.channel).emit("game:started", this.runner.state);
    this.runner.start();
  }

  // -------------------------------------------------------------------------
  // in-game
  // -------------------------------------------------------------------------

  handleAction(playerId: string, action: Action): string | null {
    if (!this.runner || this.phase !== "playing") return "No game in progress";
    const member = this.memberByPlayerId(playerId);
    if (!member || member.spectator) return "Spectators cannot play";
    this.touch();
    return this.runner.playerAction(playerId, action);
  }

  sendChat(playerId: string, text: string): void {
    const member = this.memberByPlayerId(playerId);
    if (!member || member.spectator) return;
    const msg: ChatMessage = {
      playerId,
      nickname: member.nickname,
      text: text.slice(0, 500),
      ts: Date.now(),
    };
    this.chat.push(msg);
    if (this.chat.length > 100) this.chat.shift();
    this.touch();
    this.io.to(this.channel).emit("chat:message", msg);
  }

  voteKick(voterId: string, targetId: string): void {
    if (this.phase !== "playing" || !this.runner) return;
    const voter = this.memberByPlayerId(voterId);
    const target = this.memberByPlayerId(targetId);
    if (!voter || voter.spectator || !target || target.spectator || target.isBot) return;
    if (voterId === targetId) return;

    let votes = this.kickVotes.get(targetId);
    if (!votes) {
      votes = new Set();
      this.kickVotes.set(targetId, votes);
    }
    votes.add(voterId);

    const eligible = this.playerMembers().filter(
      (m) => m.playerId !== targetId && !m.isBot && this.runner!.state.players.some((p) => p.id === m.playerId && !p.bankrupt)
    ).length;
    const needed = Math.floor(eligible / 2) + 1;
    this.io.to(this.channel).emit("kick:vote", { targetId, votes: votes.size, needed });
    if (votes.size >= needed) {
      this.kickVotes.delete(targetId);
      this.runner.removePlayer(targetId, "kicked");
    }
  }

  // -------------------------------------------------------------------------
  // broadcast
  // -------------------------------------------------------------------------

  view(): RoomView {
    const members: RoomMember[] = [...this.members.values()].map((m) => ({
      playerId: m.playerId,
      nickname: m.nickname,
      appearance: m.appearance,
      isHost: m.isHost,
      isBot: m.isBot,
      spectator: m.spectator,
      connected: m.isBot || m.socketId !== null,
    }));
    const host = members.find((m) => m.isHost);
    return {
      code: this.code,
      phase: this.phase,
      hostId: host?.playerId ?? "",
      members,
      settings: this.settings,
    };
  }

  broadcastView(): void {
    this.io.to(this.channel).emit("room:state", this.view());
  }

  private broadcastGame(state: GameState, events: GameEvent[]): void {
    this.io.to(this.channel).emit("game:update", { events, state });
  }

  destroy(): void {
    this.runner?.stop();
    for (const m of this.members.values()) {
      if (m.disconnectTimer) clearTimeout(m.disconnectTimer);
    }
  }
}

function sanitizeName(name: string): string {
  const cleaned = (name ?? "").replace(/[^\p{L}\p{N} _.\-]/gu, "").trim().slice(0, 20);
  return cleaned || "Player";
}

function sanitizeSettings(partial: Partial<GameSettings>): Partial<GameSettings> {
  const out: Partial<GameSettings> = {};
  if (typeof partial.maxPlayers === "number") out.maxPlayers = Math.min(8, Math.max(2, Math.floor(partial.maxPlayers)));
  if (typeof partial.privateRoom === "boolean") out.privateRoom = partial.privateRoom;
  if (typeof partial.allowBots === "boolean") out.allowBots = partial.allowBots;
  if (typeof partial.boardId === "string" && ["classic", "worldwide"].includes(partial.boardId)) out.boardId = partial.boardId;
  for (const key of ["doubleRentOnFullSet", "vacationCash", "auctionOnSkip", "noRentInPrison", "mortgageEnabled", "evenBuild", "randomizeOrder"] as const) {
    if (typeof partial[key] === "boolean") out[key] = partial[key];
  }
  if (typeof partial.startingCash === "number" && STARTING_CASH_OPTIONS.includes(partial.startingCash)) {
    out.startingCash = partial.startingCash;
  }
  if (partial.turnTimerSec === null) out.turnTimerSec = null;
  else if (typeof partial.turnTimerSec === "number") out.turnTimerSec = Math.min(300, Math.max(15, Math.floor(partial.turnTimerSec)));
  return out;
}
