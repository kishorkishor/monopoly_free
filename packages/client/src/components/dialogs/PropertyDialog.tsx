import {
  buildableTiles,
  isOwnable,
  mortgageValue,
  mortgageableTiles,
  sellableBuildingTiles,
  unmortgageCost,
  unmortgageableTiles,
} from "@monopoly/shared";
import { useGameStore } from "../../store/gameStore";
import { useUiStore } from "../../store/uiStore";
import Flag from "../board/Flag";

/** tile detail popup with rent table + manage buttons */
export default function PropertyDialog() {
  const { driver, board, state } = useGameStore();
  const pos = useUiStore((s) => s.selectedTilePos);
  const selectTile = useUiStore((s) => s.selectTile);
  if (pos === null || !board) return null;
  const tile = board.tiles[pos];
  if (!tile || !isOwnable(tile)) return null;

  const me = driver?.myPlayerId;
  const owned = state?.properties[tile.id];
  const owner = owned ? state?.players.find((p) => p.id === owned.ownerId) : null;
  const isMine = me && owned?.ownerId === me;

  const canBuild = !!(state && me && isMine && buildableTiles(state, board, me).includes(tile.id));
  const canSell = !!(state && me && isMine && sellableBuildingTiles(state, board, me).includes(tile.id));
  const canMortgage = !!(state && me && isMine && mortgageableTiles(state, board, me).includes(tile.id));
  const canUnmortgage = !!(state && me && isMine && unmortgageableTiles(state, board, me).includes(tile.id));

  const group = tile.kind === "property" ? board.groups[tile.group] : null;

  return (
    <div className="overlay" onClick={() => selectTile(null)}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        {group && (
          <div style={{ background: group.color, margin: "-20px -20px 12px", padding: "14px 20px", borderRadius: "14px 14px 0 0", display: "flex", alignItems: "center", gap: 10 }}>
            {tile.kind === "property" && <Flag groupId={tile.group} size={30} />}
            <strong style={{ fontSize: 18, color: "#fff", textShadow: "0 1px 3px rgba(0,0,0,.5)" }}>
              {tile.name}
            </strong>
          </div>
        )}
        {!group && <h3>{tile.kind === "airport" ? "✈️" : (tile as { icon?: string }).icon ?? ""} {tile.name}</h3>}

        <table className="rent-table">
          <tbody>
            <tr><td>Price</td><td>${tile.price}</td></tr>
            {tile.kind === "property" && (
              <>
                <tr><td>Base rent</td><td>${tile.rent[0]}</td></tr>
                <tr><td>Full set rent</td><td>${tile.rent[0] * 2}</td></tr>
                {[1, 2, 3, 4].map((h) => (
                  <tr key={h}><td>{h} house{h > 1 ? "s" : ""}</td><td>${tile.rent[h]}</td></tr>
                ))}
                <tr><td>Hotel</td><td>${tile.rent[5]}</td></tr>
                <tr><td>House cost</td><td>${tile.housePrice}</td></tr>
              </>
            )}
            {tile.kind === "airport" && tile.rent.map((r, i) => (
              <tr key={i}><td>{i + 1} airport{i > 0 ? "s" : ""} owned</td><td>${r}</td></tr>
            ))}
            {tile.kind === "company" && tile.multipliers.map((m, i) => (
              <tr key={i}><td>{i + 1} compan{i > 0 ? "ies" : "y"} owned</td><td>dice × {m}</td></tr>
            ))}
            <tr><td>Mortgage value</td><td>${mortgageValue(tile)}</td></tr>
            {owner && (
              <tr><td>Owner</td><td>{owner.name}{owned?.mortgaged ? " (mortgaged)" : ""}</td></tr>
            )}
          </tbody>
        </table>

        {(canBuild || canSell || canMortgage || canUnmortgage) && driver && me && (
          <div className="action-bar" style={{ marginTop: 14 }}>
            {canBuild && tile.kind === "property" && (
              <button className="btn btn-sm btn-green" onClick={() => driver.dispatch({ type: "BUILD", playerId: me, tileId: tile.id })}>
                Build (${tile.housePrice})
              </button>
            )}
            {canSell && tile.kind === "property" && (
              <button className="btn btn-sm" onClick={() => driver.dispatch({ type: "SELL_BUILDING", playerId: me, tileId: tile.id })}>
                Sell building (+${Math.floor(tile.housePrice / 2)})
              </button>
            )}
            {canMortgage && (
              <button className="btn btn-sm btn-gold" onClick={() => driver.dispatch({ type: "MORTGAGE", playerId: me, tileId: tile.id })}>
                Mortgage (+${mortgageValue(tile)})
              </button>
            )}
            {canUnmortgage && (
              <button className="btn btn-sm btn-gold" onClick={() => driver.dispatch({ type: "UNMORTGAGE", playerId: me, tileId: tile.id })}>
                Unmortgage (-${unmortgageCost(tile)})
              </button>
            )}
          </div>
        )}

        <div style={{ textAlign: "right", marginTop: 12 }}>
          <button className="btn btn-sm" onClick={() => selectTile(null)}>Close</button>
        </div>
      </div>
    </div>
  );
}
