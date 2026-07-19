import { useState } from "react";
import { isMuted, setMuted } from "../../game/sound";

export default function MuteButton() {
  const [muted, setMutedState] = useState(isMuted());
  return (
    <button
      className="btn btn-sm"
      title={muted ? "Unmute sounds" : "Mute sounds"}
      style={{ padding: "4px 8px" }}
      onClick={() => {
        setMuted(!muted);
        setMutedState(!muted);
      }}
    >
      {muted ? "🔇" : "🔊"}
    </button>
  );
}
