import { useEffect, useState } from "react";
import { useRoomStore } from "../../store/roomStore";

/** countdown for the server-driven turn/auction timer */
export default function TimerPill() {
  const timer = useRoomStore((s) => s.timer);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!timer) return;
    const iv = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(iv);
  }, [timer]);

  if (!timer) return null;
  const skew = timer.serverNow - Date.now();
  const remaining = Math.max(0, Math.ceil((timer.deadlineTs - (now + skew)) / 1000));
  if (remaining <= 0) return null;

  return (
    <span className="timer-pill" style={remaining <= 10 ? { color: "var(--danger)", borderColor: "var(--danger)" } : undefined}>
      ⏱ {remaining}s
    </span>
  );
}
