import type { BoardDef, GameState } from "@monopoly/shared";
import { APPEARANCES } from "@monopoly/shared";
import { tileCenterPct } from "./layout";

/** classic pawn silhouette, colored per player */
export function Pawn({ color, size = "100%" }: { color: string; size?: number | string }) {
  return (
    <svg viewBox="0 0 24 26" width={size} height={size} style={{ display: "block" }}>
      <defs>
        <radialGradient id={`pawn-shine-${color.replace("#", "")}`} cx="35%" cy="30%" r="80%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.65" />
          <stop offset="45%" stopColor={color} />
          <stop offset="100%" stopColor={color} />
        </radialGradient>
      </defs>
      <ellipse cx="12" cy="24" rx="8" ry="2" fill="rgba(0,0,0,0.45)" />
      <path
        d="M12 1.5 a4.6 4.6 0 0 1 4.6 4.6 c0 1.9-1.1 3.4-2.5 4.2 c2.6 1.3 4.4 3.9 4.9 8.2 l0.4 4 H4.6 l0.4-4 c0.5-4.3 2.3-6.9 4.9-8.2 c-1.4-0.8-2.5-2.3-2.5-4.2 A4.6 4.6 0 0 1 12 1.5 Z"
        fill={`url(#pawn-shine-${color.replace("#", "")})`}
        stroke="rgba(255,255,255,0.85)"
        strokeWidth="1.1"
      />
    </svg>
  );
}

export default function TokenLayer({ board, state }: { board: BoardDef; state: GameState }) {
  const byPos = new Map<number, string[]>();
  for (const p of state.players) {
    if (p.bankrupt) continue;
    byPos.set(p.pos, [...(byPos.get(p.pos) ?? []), p.id]);
  }

  return (
    <div className="token-layer">
      {state.players.map((p) => {
        if (p.bankrupt) return null;
        const { x, y } = tileCenterPct(board, p.pos);
        const cohort = byPos.get(p.pos)!;
        const idx = cohort.indexOf(p.id);
        const angle = (idx / Math.max(cohort.length, 1)) * Math.PI * 2;
        const spread = cohort.length > 1 ? 1.6 : 0;
        const app = APPEARANCES[p.appearance] ?? APPEARANCES[0];
        return (
          <div
            key={p.id}
            className="token"
            style={{
              left: `${x + Math.cos(angle) * spread}%`,
              top: `${y + Math.sin(angle) * spread}%`,
            }}
            title={p.name}
          >
            <Pawn color={app.color} />
          </div>
        );
      })}
    </div>
  );
}
