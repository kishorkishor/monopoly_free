import type { BoardDef } from "../types.js";
import { classicBoard } from "./classic.js";
import { worldwideBoard } from "./worldwide.js";

export const BOARDS: Record<string, BoardDef> = {
  classic: classicBoard,
  worldwide: worldwideBoard,
};

export function getBoard(id: string): BoardDef {
  const board = BOARDS[id];
  if (!board) throw new Error(`Unknown board: ${id}`);
  return board;
}

export { classicBoard, worldwideBoard };
