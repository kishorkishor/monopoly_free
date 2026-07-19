import { describe, expect, it } from "vitest";
import { applyAction, classicBoard, legalActions, type Action } from "../src/index.js";
import { makeGame, roll, run } from "./helpers.js";

const B = classicBoard;

function ownBrazil(g: ReturnType<typeof makeGame>, ownerId = "p1") {
  g.properties["salvador"] = { ownerId, houses: 0, mortgaged: false };
  g.properties["rio"] = { ownerId, houses: 0, mortgaged: false };
}

describe("building", () => {
  it("builds a house on a full set and charges the house price", () => {
    const g = makeGame();
    ownBrazil(g);
    const s = applyAction(g, B, { type: "BUILD", playerId: "p1", tileId: "salvador" }).state;
    expect(s.properties["salvador"]!.houses).toBe(1);
    expect(s.players[0].cash).toBe(1500 - 50);
  });

  it("rejects building without the full set", () => {
    const g = makeGame();
    g.properties["salvador"] = { ownerId: "p1", houses: 0, mortgaged: false };
    expect(() => applyAction(g, B, { type: "BUILD", playerId: "p1", tileId: "salvador" })).toThrow();
  });

  it("even-build blocks a 2nd house before the sibling has 1", () => {
    const g = makeGame({ evenBuild: true });
    ownBrazil(g);
    let s = applyAction(g, B, { type: "BUILD", playerId: "p1", tileId: "salvador" }).state;
    expect(() => applyAction(s, B, { type: "BUILD", playerId: "p1", tileId: "salvador" })).toThrow();
    s = applyAction(s, B, { type: "BUILD", playerId: "p1", tileId: "rio" }).state;
    s = applyAction(s, B, { type: "BUILD", playerId: "p1", tileId: "salvador" }).state;
    expect(s.properties["salvador"]!.houses).toBe(2);
  });

  it("uneven building allowed when the rule is off", () => {
    const g = makeGame({ evenBuild: false });
    ownBrazil(g);
    let s = applyAction(g, B, { type: "BUILD", playerId: "p1", tileId: "salvador" }).state;
    s = applyAction(s, B, { type: "BUILD", playerId: "p1", tileId: "salvador" }).state;
    expect(s.properties["salvador"]!.houses).toBe(2);
  });

  it("builds up to hotel (5) and rent uses the house table", () => {
    const g = makeGame({ evenBuild: false });
    ownBrazil(g);
    let s = g;
    for (let i = 0; i < 5; i++) s = applyAction(s, B, { type: "BUILD", playerId: "p1", tileId: "rio" }).state;
    expect(s.properties["rio"]!.houses).toBe(5);
    expect(() => applyAction(s, B, { type: "BUILD", playerId: "p1", tileId: "rio" })).toThrow();
    // p1 finishes the turn by rolling onto own Rio, then p2 lands on the hotel
    s = applyAction(s, B, roll("p1", 1, 2)).state; // pos 3 = own Rio → manage
    s = applyAction(s, B, { type: "END_TURN", playerId: "p1" }).state;
    s = applyAction(s, B, roll("p2", 1, 2)).state; // rent 250
    expect(s.players[1].cash).toBe(1500 - 250);
  });

  it("selling a building refunds half", () => {
    const g = makeGame();
    ownBrazil(g);
    let s = applyAction(g, B, { type: "BUILD", playerId: "p1", tileId: "salvador" }).state;
    s = applyAction(s, B, { type: "SELL_BUILDING", playerId: "p1", tileId: "salvador" }).state;
    expect(s.properties["salvador"]!.houses).toBe(0);
    expect(s.players[0].cash).toBe(1500 - 50 + 25);
  });
});

describe("mortgage", () => {
  it("mortgage pays half value; unmortgage costs 55%", () => {
    const g = makeGame();
    g.properties["rio"] = { ownerId: "p1", houses: 0, mortgaged: false };
    let s = applyAction(g, B, { type: "MORTGAGE", playerId: "p1", tileId: "rio" }).state;
    expect(s.properties["rio"]!.mortgaged).toBe(true);
    expect(s.players[0].cash).toBe(1530);
    s = applyAction(s, B, { type: "UNMORTGAGE", playerId: "p1", tileId: "rio" }).state;
    expect(s.properties["rio"]!.mortgaged).toBe(false);
    expect(s.players[0].cash).toBe(1530 - 33);
  });

  it("cannot mortgage while the group has buildings", () => {
    const g = makeGame();
    ownBrazil(g);
    const s = applyAction(g, B, { type: "BUILD", playerId: "p1", tileId: "salvador" }).state;
    expect(() => applyAction(s, B, { type: "MORTGAGE", playerId: "p1", tileId: "rio" })).toThrow();
  });

  it("mortgage disabled by settings", () => {
    const g = makeGame({ mortgageEnabled: false });
    g.properties["rio"] = { ownerId: "p1", houses: 0, mortgaged: false };
    expect(() => applyAction(g, B, { type: "MORTGAGE", playerId: "p1", tileId: "rio" })).toThrow();
  });
});

describe("auction", () => {
  it("skip with auction setting starts an auction won by highest bidder", () => {
    const g = makeGame({ auctionOnSkip: true });
    let s = run(g, B, [roll("p1", 1, 2), { type: "SKIP_BUY", playerId: "p1" }]).state; // Rio auction
    expect(s.turnPhase).toBe("auction");
    s = applyAction(s, B, { type: "AUCTION_BID", playerId: "p2", amount: 40 }).state;
    s = applyAction(s, B, { type: "AUCTION_BID", playerId: "p3", amount: 60 }).state;
    s = applyAction(s, B, { type: "AUCTION_PASS", playerId: "p2" }).state;
    s = applyAction(s, B, { type: "AUCTION_PASS", playerId: "p1" }).state;
    expect(s.auction).toBeNull();
    expect(s.properties["rio"]).toMatchObject({ ownerId: "p3" });
    expect(s.players[2].cash).toBe(1440);
    expect(s.turnPhase).toBe("manage");
  });

  it("all pass → unsold", () => {
    const g = makeGame({ auctionOnSkip: true });
    let s = run(g, B, [roll("p1", 1, 2), { type: "SKIP_BUY", playerId: "p1" }]).state;
    s = applyAction(s, B, { type: "AUCTION_PASS", playerId: "p1" }).state;
    s = applyAction(s, B, { type: "AUCTION_PASS", playerId: "p2" }).state;
    s = applyAction(s, B, { type: "AUCTION_PASS", playerId: "p3" }).state;
    expect(s.auction).toBeNull();
    expect(s.properties["rio"]).toBeUndefined();
  });

  it("high bidder cannot pass; low bids rejected", () => {
    const g = makeGame({ auctionOnSkip: true });
    let s = run(g, B, [roll("p1", 1, 2), { type: "SKIP_BUY", playerId: "p1" }]).state;
    s = applyAction(s, B, { type: "AUCTION_BID", playerId: "p2", amount: 40 }).state;
    expect(() => applyAction(s, B, { type: "AUCTION_PASS", playerId: "p2" })).toThrow();
    expect(() => applyAction(s, B, { type: "AUCTION_BID", playerId: "p3", amount: 40 })).toThrow();
  });

  it("FORCE_END_AUCTION awards to the current high bidder", () => {
    const g = makeGame({ auctionOnSkip: true });
    let s = run(g, B, [roll("p1", 1, 2), { type: "SKIP_BUY", playerId: "p1" }]).state;
    s = applyAction(s, B, { type: "AUCTION_BID", playerId: "p2", amount: 40 }).state;
    s = applyAction(s, B, { type: "FORCE_END_AUCTION" }).state;
    expect(s.properties["rio"]).toMatchObject({ ownerId: "p2" });
  });
});

describe("trading", () => {
  it("full trade lifecycle transfers cash, properties and cards", () => {
    const g = makeGame();
    g.properties["rio"] = { ownerId: "p1", houses: 0, mortgaged: false };
    g.players[1].getOutCards = 1;
    let s = applyAction(g, B, {
      type: "PROPOSE_TRADE",
      playerId: "p1",
      tradeId: "tr1",
      toId: "p2",
      give: { cash: 100, properties: ["rio"], getOutCards: 0 },
      take: { cash: 0, properties: [], getOutCards: 1 },
    }).state;
    expect(s.trades).toHaveLength(1);
    s = applyAction(s, B, { type: "ACCEPT_TRADE", playerId: "p2", tradeId: "tr1" }).state;
    expect(s.trades).toHaveLength(0);
    expect(s.properties["rio"]!.ownerId).toBe("p2");
    expect(s.players[0].cash).toBe(1400);
    expect(s.players[1].cash).toBe(1600);
    expect(s.players[0].getOutCards).toBe(1);
    expect(s.players[1].getOutCards).toBe(0);
  });

  it("decline and cancel remove the offer", () => {
    const g = makeGame();
    g.properties["rio"] = { ownerId: "p1", houses: 0, mortgaged: false };
    const propose = (id: string): Action => ({
      type: "PROPOSE_TRADE",
      playerId: "p1",
      tradeId: id,
      toId: "p2",
      give: { cash: 0, properties: ["rio"], getOutCards: 0 },
      take: { cash: 50, properties: [], getOutCards: 0 },
    });
    let s = applyAction(g, B, propose("tr1")).state;
    s = applyAction(s, B, { type: "DECLINE_TRADE", playerId: "p2", tradeId: "tr1" }).state;
    expect(s.trades).toHaveLength(0);
    s = applyAction(s, B, propose("tr2")).state;
    s = applyAction(s, B, { type: "CANCEL_TRADE", playerId: "p1", tradeId: "tr2" }).state;
    expect(s.trades).toHaveLength(0);
  });

  it("cannot trade properties with buildings", () => {
    const g = makeGame();
    ownBrazil(g);
    const s = applyAction(g, B, { type: "BUILD", playerId: "p1", tileId: "rio" }).state;
    expect(() =>
      applyAction(s, B, {
        type: "PROPOSE_TRADE",
        playerId: "p1",
        tradeId: "tr1",
        toId: "p2",
        give: { cash: 0, properties: ["rio"], getOutCards: 0 },
        take: { cash: 500, properties: [], getOutCards: 0 },
      })
    ).toThrow();
  });

  it("accept fails if the proposer no longer owns the asset", () => {
    const g = makeGame();
    g.properties["rio"] = { ownerId: "p1", houses: 0, mortgaged: false };
    let s = applyAction(g, B, {
      type: "PROPOSE_TRADE",
      playerId: "p1",
      tradeId: "tr1",
      toId: "p2",
      give: { cash: 0, properties: ["rio"], getOutCards: 0 },
      take: { cash: 50, properties: [], getOutCards: 0 },
    }).state;
    s.properties["rio"]!.ownerId = "p3"; // simulate losing it
    expect(() => applyAction(s, B, { type: "ACCEPT_TRADE", playerId: "p2", tradeId: "tr1" })).toThrow();
  });
});

describe("debt and bankruptcy", () => {
  it("rent debt enters debt phase; mortgaging settles it", () => {
    const g = makeGame();
    g.properties["rio"] = { ownerId: "p2", houses: 0, mortgaged: false };
    g.properties["new-york"] = { ownerId: "p1", houses: 0, mortgaged: false };
    g.players[0].cash = 1;
    let s = applyAction(g, B, roll("p1", 1, 2)).state; // owes 2, has 1
    expect(s.turnPhase).toBe("debt");
    expect(legalActions(s, B, "p1")).toContain("MORTGAGE");
    s = applyAction(s, B, { type: "MORTGAGE", playerId: "p1", tileId: "new-york" }).state;
    expect(s.debts).toHaveLength(0);
    expect(s.turnPhase).toBe("manage");
    expect(s.players[1].cash).toBe(1502);
    expect(s.players[0].cash).toBe(1 + 200 - 2);
  });

  it("bankruptcy to a creditor transfers everything", () => {
    const g = makeGame();
    g.properties["rio"] = { ownerId: "p2", houses: 0, mortgaged: false };
    g.properties["salvador"] = { ownerId: "p1", houses: 0, mortgaged: true };
    g.players[0].cash = 1;
    g.players[0].getOutCards = 1;
    let s = applyAction(g, B, roll("p1", 1, 2)).state; // owes 2 to p2
    s = applyAction(s, B, { type: "DECLARE_BANKRUPTCY", playerId: "p1" }).state;
    expect(s.players[0].bankrupt).toBe(true);
    expect(s.properties["salvador"]).toMatchObject({ ownerId: "p2", mortgaged: true });
    expect(s.players[1].cash).toBe(1501);
    expect(s.players[1].getOutCards).toBe(1);
    expect(s.players[s.currentPlayerIdx].id).toBe("p2");
  });

  it("bankruptcy to the bank releases properties", () => {
    const g = makeGame({ vacationCash: false });
    g.properties["salvador"] = { ownerId: "p1", houses: 0, mortgaged: false };
    g.players[0].cash = 0;
    g.players[0].pos = 36; // 2 steps → 38 premium tax $75
    let s = applyAction(g, B, roll("p1", 1, 1)).state;
    expect(s.turnPhase).toBe("debt");
    s = applyAction(s, B, { type: "DECLARE_BANKRUPTCY", playerId: "p1" }).state;
    expect(s.players[0].bankrupt).toBe(true);
    expect(s.properties["salvador"]).toBeUndefined();
  });

  it("surrender works anytime and last player standing wins", () => {
    const g = makeGame({}, B, 2);
    const s = applyAction(g, B, { type: "SURRENDER", playerId: "p2" }).state;
    expect(s.phase).toBe("ended");
    expect(s.winnerId).toBe("p1");
  });

  it("buildings are liquidated to the creditor as cash", () => {
    const g = makeGame();
    ownBrazil(g, "p1");
    g.properties["salvador"]!.houses = 2; // liquidates for 2*25=50
    g.properties["jerusalem"] = { ownerId: "p2", houses: 0, mortgaged: false };
    g.players[0].cash = 0;
    g.players[0].pos = 6;
    let s = applyAction(g, B, roll("p1", 1, 2)).state; // 9 jerusalem, rent 8, cash 0 → debt
    s = applyAction(s, B, { type: "DECLARE_BANKRUPTCY", playerId: "p1" }).state;
    expect(s.players[1].cash).toBe(1550); // 1500 + 50 building cash (rent 8 unpaid, wrapped into estate)
    expect(s.properties["salvador"]).toMatchObject({ ownerId: "p2", houses: 0 });
    expect(s.properties["rio"]).toMatchObject({ ownerId: "p2" });
  });

  it("three-player game continues after one bankruptcy, ends after two", () => {
    const g = makeGame();
    let s = applyAction(g, B, { type: "SURRENDER", playerId: "p3" }).state;
    expect(s.phase).toBe("playing");
    s = applyAction(s, B, { type: "SURRENDER", playerId: "p2" }).state;
    expect(s.phase).toBe("ended");
    expect(s.winnerId).toBe("p1");
  });
});
