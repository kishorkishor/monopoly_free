import type { BoardDef } from "@monopoly/shared";

/**
 * Tile position → grid cell. Position 0 (START) is top-left; play proceeds
 * clockwise: across the top, down the right, across the bottom right-to-left,
 * up the left column — matching richup's orientation.
 */
export function gridPos(board: BoardDef, pos: number): { row: number; col: number } {
  const side = board.tiles.length / 4;
  if (pos <= side) return { row: 0, col: pos };
  if (pos <= 2 * side) return { row: pos - side, col: side };
  if (pos <= 3 * side) return { row: side, col: 3 * side - pos };
  return { row: 4 * side - pos, col: 0 };
}

/** which board edge the tile sits on (for orienting the color bar) */
export function tileEdge(board: BoardDef, pos: number): "top" | "right" | "bottom" | "left" {
  const side = board.tiles.length / 4;
  if (pos === 0 || pos === side || pos === 2 * side || pos === 3 * side) return "top";
  if (pos < side) return "top";
  if (pos < 2 * side) return "right";
  if (pos < 3 * side) return "bottom";
  return "left";
}

/** must match CORNER_FR in Board.tsx: corner tracks are 1.4fr, edges 1fr */
const CORNER_FR = 1.4;

/** center of grid track k (0-based) as a fraction of total board size */
function trackCenter(k: number, side: number): number {
  const total = side - 1 + 2 * CORNER_FR;
  if (k === 0) return CORNER_FR / 2 / total;
  if (k === side) return (total - CORNER_FR / 2) / total;
  return (CORNER_FR + (k - 1) + 0.5) / total;
}

/** tile center as a % of board size, for token positioning */
export function tileCenterPct(board: BoardDef, pos: number): { x: number; y: number } {
  const side = board.tiles.length / 4;
  const { row, col } = gridPos(board, pos);
  return { x: trackCenter(col, side) * 100, y: trackCenter(row, side) * 100 };
}
