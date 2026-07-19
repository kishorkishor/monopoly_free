import { useState } from "react";
import { APPEARANCES } from "@monopoly/shared";
import { getSocket } from "../../net/socket";
import { useRoomStore } from "../../store/roomStore";
import SettingsForm from "./SettingsForm";
import ChatPanel from "../panels/ChatPanel";

export default function LobbyPanel() {
  const view = useRoomStore((s) => s.view);
  const myPlayerId = useRoomStore((s) => s.myPlayerId);
  const [copied, setCopied] = useState(false);
  if (!view) return null;

  const isHost = myPlayerId === view.hostId;
  const players = view.members.filter((m) => !m.spectator);
  const spectators = view.members.filter((m) => m.spectator);
  const canStart = isHost && players.length >= 2;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard may be unavailable; the URL bar still shows the link
    }
  };

  return (
    <div className="home" style={{ justifyContent: "flex-start", paddingTop: 40 }}>
      <h1 style={{ fontSize: 34 }}>WORLDOPOLY</h1>
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap", justifyContent: "center", width: "100%", maxWidth: 900 }}>
        <div className="card home-panel" style={{ maxWidth: 420 }}>
          <div className="section-label">Share this game</div>
          <div style={{ display: "flex", gap: 8 }}>
            <input readOnly value={window.location.href} style={{ flex: 1, fontSize: 12.5 }} />
            <button className="btn btn-sm btn-primary" onClick={copyLink}>{copied ? "Copied!" : "Copy"}</button>
          </div>

          <div className="section-label" style={{ marginTop: 8 }}>
            Players ({players.length}/{view.settings.maxPlayers})
          </div>
          {players.map((m) => {
            const app = APPEARANCES[m.appearance] ?? APPEARANCES[0];
            return (
              <div key={m.playerId} className="player-row">
                <span className="player-avatar" style={{ background: `radial-gradient(circle at 32% 28%, ${app.color}, ${app.color}88)` }} />
                <span className="player-name">
                  {m.nickname}
                  {m.playerId === myPlayerId && " (you)"}
                  {m.isBot && " 🤖"}
                </span>
                <span style={{ marginLeft: "auto", fontSize: 12, color: "var(--text-dim)" }}>
                  {m.isHost ? "👑 host" : m.connected ? "ready" : "…"}
                </span>
                {isHost && m.isBot && (
                  <button className="btn btn-sm" onClick={() => getSocket().emit("room:remove-bot", m.playerId)}>✕</button>
                )}
              </div>
            );
          })}
          {spectators.length > 0 && (
            <div style={{ fontSize: 12.5, color: "var(--text-dim)" }}>👁 {spectators.length} spectating</div>
          )}

          {isHost && view.settings.allowBots && players.length < view.settings.maxPlayers && (
            <button className="btn btn-sm" onClick={() => getSocket().emit("room:add-bot")}>+ Add bot</button>
          )}

          {isHost ? (
            <button className="btn btn-green" disabled={!canStart} onClick={() => getSocket().emit("room:start")}>
              {canStart ? "▶ Start game" : "Waiting for players…"}
            </button>
          ) : (
            <div style={{ textAlign: "center", color: "var(--text-dim)" }}>Waiting for the host to start…</div>
          )}

          <ChatPanel />
        </div>

        <div className="card home-panel" style={{ maxWidth: 380 }}>
          <div className="section-label">Game settings {isHost ? "" : "(host only)"}</div>
          <SettingsForm
            settings={view.settings}
            disabled={!isHost}
            showMaxPlayers
            onChange={(partial) => getSocket().emit("room:settings", partial)}
          />
          <label style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
            <span>Allow bots</span>
            <input
              type="checkbox"
              disabled={!isHost}
              checked={view.settings.allowBots}
              onChange={(e) => getSocket().emit("room:settings", { allowBots: e.target.checked })}
              style={{ width: 18, height: 18 }}
            />
          </label>
          <label style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
            <span>Private room</span>
            <input
              type="checkbox"
              disabled={!isHost}
              checked={view.settings.privateRoom}
              onChange={(e) => getSocket().emit("room:settings", { privateRoom: e.target.checked })}
              style={{ width: 18, height: 18 }}
            />
          </label>
        </div>
      </div>
    </div>
  );
}
