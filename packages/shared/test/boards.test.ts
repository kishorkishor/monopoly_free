import { describe, expect, it } from "vitest";
import { BOARDS, classicBoard, worldwideBoard, isOwnable, groupPropertyTiles } from "../src/index.js";
import type { BoardDef } from "../src/index.js";

function checkBoard(board: BoardDef) {
  const n = board.tiles.length;
  it(`${board.id}: size is a multiple of 4`, () => {
    expect(n % 4).toBe(0);
  });
  it(`${board.id}: corners are correct`, () => {
    expect(board.tiles[0].kind).toBe("start");
    expect(board.tiles[n / 4].kind).toBe("prison");
    expect(board.tiles[n / 2].kind).toBe("vacation");
    expect(board.tiles[(3 * n) / 4].kind).toBe("go-to-prison");
  });
  it(`${board.id}: ownable tile ids are unique`, () => {
    const ids = board.tiles.filter(isOwnable).map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it(`${board.id}: every property group exists and has >= 2 members`, () => {
    for (const tile of board.tiles) {
      if (tile.kind !== "property") continue;
      expect(board.groups[tile.group], `group ${tile.group}`).toBeDefined();
      expect(groupPropertyTiles(board, tile.group).length).toBeGreaterThanOrEqual(2);
    }
  });
  it(`${board.id}: property rent tables have 6 ascending entries`, () => {
    for (const tile of board.tiles) {
      if (tile.kind !== "property") continue;
      expect(tile.rent).toHaveLength(6);
      for (let i = 1; i < 6; i++) expect(tile.rent[i]).toBeGreaterThan(tile.rent[i - 1]);
    }
  });
  it(`${board.id}: decks are non-trivial and reference valid positions`, () => {
    expect(board.treasureDeck.length).toBeGreaterThanOrEqual(16);
    expect(board.surpriseDeck.length).toBeGreaterThanOrEqual(16);
    for (const card of [...board.treasureDeck, ...board.surpriseDeck]) {
      if (card.effect.type === "move-to") {
        expect(card.effect.pos).toBeGreaterThanOrEqual(0);
        expect(card.effect.pos).toBeLessThan(n);
      }
    }
  });
  it(`${board.id}: has 4 airports`, () => {
    expect(board.tiles.filter((t) => t.kind === "airport")).toHaveLength(4);
  });
}

describe("board data", () => {
  checkBoard(classicBoard);
  checkBoard(worldwideBoard);

  it("classic is 40 tiles, worldwide is 48", () => {
    expect(classicBoard.tiles.length).toBe(40);
    expect(worldwideBoard.tiles.length).toBe(48);
  });
  it("worldwide has 3 companies, classic has 2", () => {
    expect(worldwideBoard.tiles.filter((t) => t.kind === "company")).toHaveLength(3);
    expect(classicBoard.tiles.filter((t) => t.kind === "company")).toHaveLength(2);
  });
  it("registry exposes both boards", () => {
    expect(Object.keys(BOARDS).sort()).toEqual(["classic", "worldwide"]);
  });
});
