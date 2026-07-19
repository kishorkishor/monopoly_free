import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { APPEARANCES, DEFAULT_SETTINGS, type GameSettings } from "@monopoly/shared";
import SettingsForm from "../components/lobby/SettingsForm";
import {
  getAppearance,
  getLocalOptions,
  getNickname,
  setAppearance,
  setLocalOptions,
  setNickname,
} from "../game/session";
import { createRoom } from "../net/socket";

export default function Home() {
  const navigate = useNavigate();
  const [name, setName] = useState(getNickname());
  const [appearance, setAppearanceState] = useState(getAppearance());
  const [mode, setMode] = useState<"menu" | "bots" | "join">("menu");
  const [botCount, setBotCount] = useState(getLocalOptions().botCount);
  const [settings, setSettings] = useState<GameSettings>({ ...DEFAULT_SETTINGS, ...getLocalOptions().settings });
  const [joinCode, setJoinCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const saveIdentity = () => {
    setNickname(name.trim() || "Player");
    setAppearance(appearance);
  };

  const playBots = () => {
    saveIdentity();
    setLocalOptions({ botCount, settings });
    navigate("/play");
  };

  const createOnline = async () => {
    saveIdentity();
    setBusy(true);
    setError(null);
    try {
      const roomCode = await createRoom(name.trim() || "Player", appearance);
      navigate(`/room/${roomCode}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach the game server");
    } finally {
      setBusy(false);
    }
  };

  const joinOnline = () => {
    if (!joinCode.trim()) return;
    saveIdentity();
    navigate(`/room/${joinCode.trim().toLowerCase()}`);
  };

  return (
    <div className="home">
      <h1>WORLDOPOLY</h1>
      <div className="tagline">Rule the world economy — play with friends online</div>

      <div className="home-panel card">
        <input
          placeholder="Your nickname..."
          value={name}
          maxLength={20}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="section-label" style={{ textAlign: "center" }}>Pick your color</div>
        <div className="appearance-grid">
          {APPEARANCES.map((a, i) => (
            <div
              key={i}
              className={`appearance-pick${i === appearance ? " selected" : ""}`}
              style={{ background: `radial-gradient(circle at 32% 28%, ${a.color}, ${a.color}99)` }}
              title={a.name}
              onClick={() => setAppearanceState(i)}
            />
          ))}
        </div>

        {mode === "menu" && (
          <>
            <button className="btn btn-primary" disabled={busy} onClick={createOnline}>
              {busy ? "Waking the game server…" : "🌐 Create a private game"}
            </button>
            <button className="btn" onClick={() => setMode("join")}>🔑 Join with a code</button>
            <button className="btn btn-green" onClick={() => setMode("bots")}>🤖 Play vs bots</button>
          </>
        )}

        {mode === "join" && (
          <>
            <input
              placeholder="Room code (e.g. ab12c)"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && joinOnline()}
            />
            <div style={{ display: "flex", gap: 8 }}>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={joinOnline}>Join game</button>
              <button className="btn" onClick={() => setMode("menu")}>Back</button>
            </div>
          </>
        )}

        {mode === "bots" && (
          <>
            <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>Bots</span>
              <select value={botCount} onChange={(e) => setBotCount(Number(e.target.value))}>
                {[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <SettingsForm settings={settings} onChange={(p) => setSettings((s) => ({ ...s, ...p }))} />
            <div style={{ display: "flex", gap: 8 }}>
              <button className="btn btn-green" style={{ flex: 1 }} onClick={playBots}>Start game</button>
              <button className="btn" onClick={() => setMode("menu")}>Back</button>
            </div>
          </>
        )}

        {error && <div style={{ color: "var(--danger)", fontSize: 13.5 }}>{error}</div>}
      </div>

      <div style={{ color: "var(--text-dim)", fontSize: 12.5, maxWidth: 460, textAlign: "center" }}>
        All players start with cash, roll to move, buy properties, collect rent, build houses and
        bankrupt your friends. Last one standing wins.
      </div>
    </div>
  );
}
