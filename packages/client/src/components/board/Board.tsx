import type { BoardDef, GameState } from "@monopoly/shared";
import { gridPos } from "./layout";
import Tile from "./Tile";
import CenterArea from "./CenterArea";
import BoardPieces3D from "../three/BoardPieces3D";

/** corner cells are 1.4x the edge cells, like a real monopoly board */
export const CORNER_FR = 1.4;

export default function Board({ board, state }: { board: BoardDef; state: GameState | null }) {
  const side = board.tiles.length / 4;
  const tracks = `${CORNER_FR}fr repeat(${side - 1}, 1fr) ${CORNER_FR}fr`;

  return (
    <div
      className="board"
      style={{ gridTemplateColumns: tracks, gridTemplateRows: tracks }}
    >
      {board.tiles.map((tile, pos) => {
        const { row, col } = gridPos(board, pos);
        return (
          <Tile
            key={pos}
            board={board}
            state={state}
            pos={pos}
            tile={tile}
            style={{ gridRow: row + 1, gridColumn: col + 1 }}
          />
        );
      })}
      <div className="board-watermark">🌍</div>
      <CenterArea board={board} />
      <BoardPieces3D board={board} state={state} />
    </div>
  );
}
