import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getBoard } from "@monopoly/shared";
import { attachSocketGame, joinRoom } from "../net/socket";
import { useRoomStore } from "../store/roomStore";
import { useGameStore } from "../store/gameStore";
import { getAppearance, getNickname } from "../game/session";
import LobbyPanel from "../components/lobby/LobbyPanel";
import Board from "../components/board/Board";
import PlayerSidebar from "../components/panels/PlayerSidebar";
import GameLog from "../components/panels/GameLog";
import ChatPanel from "../components/panels/ChatPanel";
import PropertyDialog from "../components/dialogs/PropertyDialog";
import TradeDialog from "../components/dialogs/TradeDialog";
import TimerPill from "../components/controls/TimerPill";
import MuteButton from "../components/controls/MuteButton";

type JoinState = "joining" | "joined" | "error";

export default function RoomPage() {
  const { code } = useParams<{ code: string }>();
  const view = useRoomStore((s) => s.view);
  const connected = useRoomStore((s) => s.connected);
  const myPlayerId = useRoomStore((s) => s.myPlayerId);
  const setIdentity = useRoomStore((s) => s.setIdentity);
  const resetRoom = useRoomStore((s) => s.reset);
  const gameState = useGameStore((s) => s.state);
  const [joinState, setJoinState] = useState<JoinState>("joining");
  const [error, setError] = useState<string | null>(null);
  const gameAttached = useRef(false);

  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    setJoinState("joining");
    joinRoom(code, getNickname() || "Player", getAppearance())
      .then((res) => {
        if (cancelled) return;
        setIdentity(res.playerId, res.spectator);
        setJoinState("joined");
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setError(err.message);
        setJoinState("error");
      });
    return () => {
      cancelled = true;
      resetRoom();
      useGameStore.getState().reset();
      gameAttached.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  // attach the socket game driver once the room reports a running game
  useEffect(() => {
    if (view && (view.phase === "playing" || view.phase === "ended") && myPlayerId && !gameAttached.current) {
      gameAttached.current = true;
      attachSocketGame(myPlayerId);
    }
  }, [view, myPlayerId]);

  if (joinState === "error") {
    return (
      <div className="home">
        <h1 style={{ fontSize: 34 }}>WORLDOPOLY</h1>
        <div className="card home-panel" style={{ textAlign: "center" }}>
          <div style={{ fontSize: 40 }}>😕</div>
          <div>{error}</div>
          <Link to="/"><button className="btn btn-primary" style={{ width: "100%" }}>Back to lobby</button></Link>
        </div>
      </div>
    );
  }

  if (joinState === "joining" || !view) {
    return (
      <div className="home">
        <h1 style={{ fontSize: 34 }}>WORLDOPOLY</h1>
        <div className="card home-panel" style={{ textAlign: "center" }}>
          <div className="tagline">Joining room {code}…</div>
          <div style={{ fontSize: 12.5, color: "var(--text-dim)" }}>
            Free servers can take up to a minute to wake up — hang tight.
          </div>
        </div>
      </div>
    );
  }

  if (view.phase === "lobby") return <LobbyPanel />;

  const board = getBoard(view.settings.boardId);

  return (
    <div className="game-layout">
      <div className="board-wrap">
        <Board board={board} state={gameState} />
      </div>
      <div className="side-panel">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <Link to="/" style={{ color: "var(--text-dim)", fontSize: 13 }}>← Leave</Link>
          {!connected && <span style={{ color: "var(--danger)", fontSize: 12.5 }}>⚠ reconnecting…</span>}
          <MuteButton />
          <TimerPill />
          <span className="timer-pill">Room {view.code}</span>
        </div>
        <PlayerSidebar />
        <GameLog />
        <ChatPanel />
      </div>
      <PropertyDialog />
      <TradeDialog />
    </div>
  );
}
