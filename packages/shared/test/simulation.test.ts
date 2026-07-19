import { describe, expect, it } from "vitest";
import {
  Action,
  applyAction,
  BOARDS,
  decideBotAction,
  legalActions,
  alivePlayers,
} from "../src/index.js";
import { lcg, makeGame } from "./helpers.js";

/**
 * Bot-driven full games: four bots play with random dice until the game ends
 * or an action cap is reached. The engine must never throw on bot decisions,
 * and core invariants must hold after every action.
 */
describe("bot simulation", () => {
  for (const boardId of Object.keys(BOARDS)) {
    for (const seed of [1, 42, 1337]) {
      it(`plays a clean game on ${boardId} (seed ${seed})`, { timeout: 120_000 }, () => {
        const board = BOARDS[boardId];
        const rand = lcg(seed);
        const die = () => 1 + Math.floor(rand() * 6);
        let state = makeGame(
          { auctionOnSkip: true, startingCash: 1000, boardId },
          board,
          4
        );

        let actions = 0;
        const MAX_ACTIONS = 8000;
        let stuckCounter = 0;

        while (state.phase === "playing" && actions < MAX_ACTIONS) {
          let acted = false;
          for (const player of state.players) {
            if (state.phase !== "playing") break;
            let action: Action | null = decideBotAction(state, board, player.id);
            if (!action) continue;
            if (action.type === "ROLL") action = { ...action, dice: [die(), die()] };
            const result = applyAction(state, board, action);
            state = result.state;
            actions++;
            acted = true;

            // invariants (cheap plain checks; expect() only on failure)
            for (const p of state.players) {
              if (p.cash < 0 || p.pos < 0 || p.pos >= board.tiles.length) {
                expect.fail(`player ${p.id} invalid: cash=${p.cash} pos=${p.pos}`);
              }
            }
            for (const [tileId, owned] of Object.entries(state.properties)) {
              const owner = state.players.find((p) => p.id === owned.ownerId);
              if (owned.houses < 0 || owned.houses > 5 || !owner || owner.bankrupt) {
                expect.fail(`property ${tileId} invalid: houses=${owned.houses} owner=${owned.ownerId}`);
              }
            }
            if (state.vacationPot < 0) expect.fail("negative vacation pot");
          }
          if (!acted) {
            stuckCounter++;
            // no bot could act — the auction may need the server's force-end
            if (state.turnPhase === "auction") {
              state = applyAction(state, board, { type: "FORCE_END_AUCTION" }).state;
            }
            expect(stuckCounter, `game stuck in phase ${state.turnPhase}`).toBeLessThan(5);
          } else {
            stuckCounter = 0;
          }
        }

        // the game must reach a terminal state or at least remain healthy
        if (state.phase === "ended") {
          expect(state.winnerId).toBeTruthy();
          expect(alivePlayers(state)).toHaveLength(1);
        } else {
          // long stalemates are possible in Monopoly; the game must still be live
          expect(alivePlayers(state).length).toBeGreaterThanOrEqual(2);
        }
      });
    }
  }

  it("legalActions never offers an action that throws", () => {
    const board = BOARDS.classic;
    const rand = lcg(7);
    const die = () => 1 + Math.floor(rand() * 6);
    let state = makeGame({ auctionOnSkip: true, startingCash: 500 }, board, 3);
    for (let i = 0; i < 3000 && state.phase === "playing"; i++) {
      const ids = state.players.filter((p) => !p.bankrupt).map((p) => p.id);
      const playerId = ids[Math.floor(rand() * ids.length)];
      const kinds = legalActions(state, board, playerId);
      if (kinds.length === 0) continue;
      const kind = kinds[Math.floor(rand() * kinds.length)];
      // build a concrete action for the kind; skip complex ones randomly
      const action = concretize(state, board, playerId, kind, die, rand);
      if (!action) continue;
      state = applyAction(state, board, action).state;
    }
  });
});

import type { BoardDef, GameState, ActionKind } from "../src/index.js";
import {
  buildableTiles,
  mortgageableTiles,
  sellableBuildingTiles,
  unmortgageableTiles,
} from "../src/index.js";

function concretize(
  state: GameState,
  board: BoardDef,
  playerId: string,
  kind: ActionKind,
  die: () => number,
  rand: () => number
): Action | null {
  const pick = <T>(arr: T[]): T | undefined => arr[Math.floor(rand() * arr.length)];
  switch (kind) {
    case "ROLL":
      return { type: "ROLL", playerId, dice: [die(), die()] };
    case "BUY":
      return { type: "BUY", playerId };
    case "SKIP_BUY":
      return { type: "SKIP_BUY", playerId };
    case "END_TURN":
      return { type: "END_TURN", playerId };
    case "PAY_PRISON_FINE":
      return { type: "PAY_PRISON_FINE", playerId };
    case "USE_PRISON_CARD":
      return { type: "USE_PRISON_CARD", playerId };
    case "BUILD": {
      const t = pick(buildableTiles(state, board, playerId));
      return t ? { type: "BUILD", playerId, tileId: t } : null;
    }
    case "SELL_BUILDING": {
      const t = pick(sellableBuildingTiles(state, board, playerId));
      return t ? { type: "SELL_BUILDING", playerId, tileId: t } : null;
    }
    case "MORTGAGE": {
      const t = pick(mortgageableTiles(state, board, playerId));
      return t ? { type: "MORTGAGE", playerId, tileId: t } : null;
    }
    case "UNMORTGAGE": {
      const t = pick(unmortgageableTiles(state, board, playerId));
      return t ? { type: "UNMORTGAGE", playerId, tileId: t } : null;
    }
    case "AUCTION_BID": {
      const player = state.players.find((p) => p.id === playerId)!;
      const bid = (state.auction?.highBid ?? 0) + 1;
      return bid <= player.cash ? { type: "AUCTION_BID", playerId, amount: bid } : null;
    }
    case "AUCTION_PASS":
      return { type: "AUCTION_PASS", playerId };
    case "DECLARE_BANKRUPTCY":
      // only occasionally, or games end instantly
      return rand() < 0.1 ? { type: "DECLARE_BANKRUPTCY", playerId } : null;
    default:
      return null; // skip trades/surrender in random fuzzing
  }
}
