import type { Server } from "socket.io";
import type { PublicRoomInfo } from "@monopoly/shared";
import { Room } from "./room.js";
import { makeRoomCode } from "./rng.js";

const ROOM_IDLE_MS = 10 * 60 * 1000; // empty rooms die after 10 min
const ROOM_MAX_AGE_MS = 12 * 60 * 60 * 1000;

export class RoomManager {
  private rooms = new Map<string, Room>();
  private createdAt = new Map<string, number>();

  constructor(private io: Server) {
    setInterval(() => this.sweep(), 60_000).unref();
  }

  create(): Room {
    let code = makeRoomCode();
    while (this.rooms.has(code)) code = makeRoomCode();
    const room = new Room(code, this.io);
    this.rooms.set(code, room);
    this.createdAt.set(code, Date.now());
    return room;
  }

  get(code: string): Room | undefined {
    return this.rooms.get(code.toLowerCase());
  }

  publicRooms(): PublicRoomInfo[] {
    return [...this.rooms.values()]
      .filter((r) => !r.settings.privateRoom && r.phase === "lobby")
      .map((r) => ({
        code: r.code,
        players: r.playerMembers().length,
        maxPlayers: r.settings.maxPlayers,
        boardId: r.settings.boardId,
        phase: r.phase,
      }));
  }

  roomCount(): number {
    return this.rooms.size;
  }

  private sweep(): void {
    const now = Date.now();
    for (const [code, room] of this.rooms) {
      const age = now - (this.createdAt.get(code) ?? now);
      const idle = room.connectedCount() === 0 && now - room.lastActivity > ROOM_IDLE_MS;
      if (idle || age > ROOM_MAX_AGE_MS) {
        room.destroy();
        this.rooms.delete(code);
        this.createdAt.delete(code);
      }
    }
  }
}
