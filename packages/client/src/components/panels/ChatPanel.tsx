import { useEffect, useRef, useState } from "react";
import { getSocket } from "../../net/socket";
import { useRoomStore } from "../../store/roomStore";

export default function ChatPanel() {
  const chat = useRoomStore((s) => s.chat);
  const spectator = useRoomStore((s) => s.spectator);
  const [text, setText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [chat]);

  const send = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    getSocket().emit("chat:send", trimmed.slice(0, 500));
    setText("");
  };

  return (
    <div className="card" style={{ padding: 10, display: "flex", flexDirection: "column", gap: 8, minHeight: 140 }}>
      <div className="section-label">Chat</div>
      <div ref={scrollRef} style={{ flex: 1, overflowY: "auto", fontSize: 13, maxHeight: 160 }}>
        {chat.map((m, i) => (
          <div key={i} style={{ padding: "2px 0" }}>
            <strong style={{ color: "var(--accent-2)" }}>{m.nickname}:</strong> {m.text}
          </div>
        ))}
        {chat.length === 0 && <div style={{ color: "var(--text-dim)" }}>Say hi 👋</div>}
      </div>
      {spectator ? (
        <div style={{ fontSize: 12, color: "var(--text-dim)" }}>Only game players can send chat messages</div>
      ) : (
        <div style={{ display: "flex", gap: 6 }}>
          <input
            style={{ flex: 1, padding: "7px 10px", fontSize: 13.5 }}
            placeholder="Message…"
            value={text}
            maxLength={500}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
          />
          <button className="btn btn-sm btn-primary" onClick={send}>Send</button>
        </div>
      )}
    </div>
  );
}
