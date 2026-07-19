import type { CSSProperties } from "react";
import type { BoardDef, GameState, TileDef } from "@monopoly/shared";
import { APPEARANCES, isOwnable } from "@monopoly/shared";
import { useUiStore } from "../../store/uiStore";
import { tileEdge } from "./layout";
import Flag from "./Flag";

const CORNERS = new Set(["start", "prison", "vacation", "go-to-prison"]);

interface Props {
  board: BoardDef;
  state: GameState | null;
  pos: number;
  tile: TileDef;
  style?: CSSProperties;
}

export default function Tile({ board, state, pos, tile, style }: Props) {
  const selectTile = useUiStore((s) => s.selectTile);
  const isCorner = CORNERS.has(tile.kind);
  const edge = tileEdge(board, pos);

  const owned = isOwnable(tile) ? state?.properties[tile.id] : undefined;
  const owner = owned ? state?.players.find((p) => p.id === owned.ownerId) : undefined;
  const ownerColor = owner ? APPEARANCES[owner.appearance]?.color : undefined;

  if (isCorner) {
    return (
      <div className={`tile corner edge-${edge}`} style={style} onClick={() => selectTile(pos)}>
        <div className="corner-content">
          {tile.kind === "start" && (
            <>
              <div className="tile-icon" style={{ color: "var(--accent)", fontWeight: 900, letterSpacing: 1 }}>▶▶</div>
              <div className="tile-name" style={{ color: "var(--accent)" }}>START</div>
            </>
          )}
          {tile.kind === "prison" && (
            <>
              <div className="tile-icon">🔒</div>
              <div className="tile-name">In Prison</div>
              <div className="tile-sub">passing by</div>
            </>
          )}
          {tile.kind === "vacation" && (
            <>
              <div className="tile-icon">🏝️</div>
              <div className="tile-name">Vacation</div>
            </>
          )}
          {tile.kind === "go-to-prison" && (
            <>
              <div className="tile-icon">🚔</div>
              <div className="tile-name">Go to prison</div>
            </>
          )}
        </div>
      </div>
    );
  }

  const price = isOwnable(tile) ? tile.price : undefined;
  const group = tile.kind === "property" ? board.groups[tile.group] : null;

  let icon: React.ReactNode = null;
  let label = "";
  let labelColor: string | undefined;
  if (tile.kind === "property") {
    label = tile.name;
    icon = (
      <span className="flag-pole-wrap" style={{ animationDelay: `${(pos % 8) * 0.35}s` }}>
        <Flag groupId={tile.group} round={false} className="tile-flag-img" size="100%" />
      </span>
    );
  } else if (tile.kind === "airport") {
    label = tile.name;
    icon = <span className="tile-emoji">✈️</span>;
  } else if (tile.kind === "company") {
    label = tile.name;
    icon = <span className="tile-emoji">{tile.icon}</span>;
  } else if (tile.kind === "tax") {
    label = tile.name;
    icon = <span className="tile-emoji">💸</span>;
  } else if (tile.kind === "treasure") {
    label = "Treasure";
    labelColor = "var(--gold)";
    icon = <span className="tile-emoji">🧰</span>;
  } else {
    label = "Surprise";
    labelColor = "#f472b6";
    icon = <span className="tile-emoji">❓</span>;
  }

  const taxTag = tile.kind === "tax" ? (tile.amount ? `$${tile.amount}` : `${tile.percent}%`) : null;

  // owned tiles are shaded with the owner's color so territory reads at a glance
  const ownedStyle: CSSProperties | undefined = ownerColor
    ? {
        background: `linear-gradient(160deg, ${ownerColor}52, ${ownerColor}24), linear-gradient(160deg, var(--tile-bg), var(--tile-bg-2))`,
        borderColor: `${ownerColor}88`,
      }
    : undefined;

  return (
    <div
      className={`tile edge-${edge}`}
      style={{ ...style, ...ownedStyle }}
      onClick={() => selectTile(pos)}
      title={label}
    >
      {group && <div className="group-bar" style={{ background: group.color }} />}
      <div className="tile-body">
        {(price !== undefined || taxTag) && (
          <div className="price-chip">{taxTag ?? `${price}$`}</div>
        )}
        {icon}
        <div className="tile-name" style={labelColor ? { color: labelColor } : undefined}>{label}</div>
      </div>
      {owned && owned.houses > 0 && (
        <div className="houses">{owned.houses === 5 ? "🏨" : "🏠".repeat(owned.houses)}</div>
      )}
      {ownerColor && <div className="owner-strip" style={{ background: ownerColor }} />}
      {owned?.mortgaged && <div className="mortgage-marker">⛔</div>}
    </div>
  );
}
