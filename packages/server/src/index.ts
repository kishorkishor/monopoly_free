import http from "node:http";
import express from "express";
import { Server } from "socket.io";
import type { ClientToServerEvents, ServerToClientEvents } from "@monopoly/shared";
import { RoomManager } from "./roomManager.js";

const PORT = Number(process.env.PORT ?? 3001);
const ORIGINS = process.env.CLIENT_ORIGIN
  ? process.env.CLIENT_ORIGIN.split(",").map((s) => s.trim())
  : true; // dev default: allow all

const app = express();
app.get("/health", (_req, res) => {
  res.json({ ok: true, rooms: manager.roomCount(), uptime: process.uptime() });
});
app.get("/rooms", (_req, res) => {
  res.json(manager.publicRooms());
});

const httpServer = http.createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: { origin: ORIGINS, methods: ["GET", "POST"] },
});
const manager = new RoomManager(io as unknown as Server);

interface SocketSession {
  roomCode: string | null;
  token: string | null;
  playerId: string | null;
}

// simple per-socket rate limiter
function makeLimiter(maxPerSec: number) {
  let count = 0;
  let windowStart = Date.now();
  return () => {
    const now = Date.now();
    if (now - windowStart > 1000) {
      windowStart = now;
      count = 0;
    }
    return ++count <= maxPerSec;
  };
}

io.on("connection", (socket) => {
  const session: SocketSession = { roomCode: null, token: null, playerId: null };
  const allowAction = makeLimiter(10);
  const allowChat = makeLimiter(3);

  socket.on("room:create", ({ nickname, appearance }, ack) => {
    try {
      const room = manager.create();
      const result = room.join(socket.id, { nickname, appearance, asHost: true });
      if (!result.ok) return ack({ ok: false, error: result.error });
      session.roomCode = room.code;
      session.token = result.member.token;
      session.playerId = result.member.playerId;
      void socket.join(room.channel);
      room.broadcastView();
      ack({ ok: true, roomCode: room.code, playerToken: result.member.token, playerId: result.member.playerId });
    } catch (err) {
      console.error(err);
      ack({ ok: false, error: "Could not create the room" });
    }
  });

  socket.on("room:join", ({ roomCode, nickname, appearance, playerToken, spectate }, ack) => {
    try {
      const room = manager.get(roomCode);
      if (!room) return ack({ ok: false, error: "Room not found — it may have expired" });
      // same socket re-joining the same room replaces its previous membership
      if (session.roomCode === room.code && session.token && session.token !== playerToken) {
        room.leave(session.token);
      }
      const result = room.join(socket.id, { nickname, appearance, token: playerToken, spectate });
      if (!result.ok) return ack({ ok: false, error: result.error });
      session.roomCode = room.code;
      session.token = result.member.token;
      session.playerId = result.member.playerId;
      void socket.join(room.channel);
      ack({
        ok: true,
        playerToken: result.member.token,
        playerId: result.member.playerId,
        spectator: result.member.spectator,
      });
      room.broadcastView();
      // late joiner: replay chat + current game state to this socket only
      for (const msg of room.chat) socket.emit("chat:message", msg);
      if (room.runner) socket.emit("game:started", room.runner.state);
    } catch (err) {
      console.error(err);
      ack({ ok: false, error: "Could not join the room" });
    }
  });

  socket.on("room:settings", (partial) => {
    const room = session.roomCode ? manager.get(session.roomCode) : undefined;
    if (room && session.playerId) room.updateSettings(session.playerId, partial ?? {});
  });

  socket.on("room:start", () => {
    const room = session.roomCode ? manager.get(session.roomCode) : undefined;
    if (room && session.playerId) room.startGame(session.playerId);
  });

  socket.on("room:add-bot", () => {
    const room = session.roomCode ? manager.get(session.roomCode) : undefined;
    if (room && session.playerId) room.addBot(session.playerId);
  });

  socket.on("room:remove-bot", (botId) => {
    const room = session.roomCode ? manager.get(session.roomCode) : undefined;
    if (room && session.playerId && typeof botId === "string") room.removeBot(session.playerId, botId);
  });

  socket.on("room:kick-vote", (targetId) => {
    const room = session.roomCode ? manager.get(session.roomCode) : undefined;
    if (room && session.playerId && typeof targetId === "string") room.voteKick(session.playerId, targetId);
  });

  socket.on("chat:send", (text) => {
    if (!allowChat()) return;
    const room = session.roomCode ? manager.get(session.roomCode) : undefined;
    if (room && session.playerId && typeof text === "string" && text.trim()) {
      room.sendChat(session.playerId, text.trim());
    }
  });

  socket.on("game:action", (action, ack) => {
    if (!allowAction()) return ack?.({ ok: false, error: "Slow down" });
    const room = session.roomCode ? manager.get(session.roomCode) : undefined;
    if (!room || !session.playerId) return ack?.({ ok: false, error: "Not in a room" });
    if (!action || typeof action !== "object" || typeof (action as { type?: unknown }).type !== "string") {
      return ack?.({ ok: false, error: "Bad action" });
    }
    const error = room.handleAction(session.playerId, action);
    ack?.(error ? { ok: false, error } : { ok: true });
  });

  socket.on("disconnect", () => {
    const room = session.roomCode ? manager.get(session.roomCode) : undefined;
    if (room && session.token) room.handleDisconnect(session.token);
  });
});

httpServer.listen(PORT, () => {
  console.log(`monopoly server listening on :${PORT}`);
});
