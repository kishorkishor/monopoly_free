import { describe, expect, it } from "vitest";
import { applyAction, classicBoard, legalActions, worldwideBoard } from "../src/index.js";
import { makeGame, roll, run } from "./helpers.js";

const B = classicBoard;

describe("rolling and movement", () => {
  it("moves the player and enters buy phase on unowned property", () => {
    const g = makeGame();
    const { state } = run(g, B, [roll("p1", 1, 2)]); // pos 3 = Rio
    expect(state.players[0].pos).toBe(3);
    expect(state.turnPhase).toBe("buy");
    expect(legalActions(state, B, "p1")).toContain("BUY");
    expect(legalActions(state, B, "p1")).toContain("SKIP_BUY");
  });

  it("collects salary when passing START", () => {
    const g = makeGame();
    g.players[0].pos = 38; // Premium Tax tile; 4 steps → wraps to 2 (treasure)
    const { state, events } = run(g, B, [roll("p1", 1, 3)]);
    expect(state.players[0].pos).toBe(2);
    expect(events.some((e) => e.type === "SALARY_COLLECTED")).toBe(true);
  });

  it("doubles grant another roll after ending the segment", () => {
    const g = makeGame();
    const r1 = run(g, B, [roll("p1", 2, 2)]); // pos 4 = Earnings Tax → manage
    expect(r1.state.turnPhase).toBe("manage");
    const afterEnd = applyAction(r1.state, B, { type: "END_TURN", playerId: "p1" }).state;
    expect(afterEnd.currentPlayerIdx).toBe(0); // still p1
    expect(afterEnd.turnPhase).toBe("roll");
  });

  it("three consecutive doubles send you to prison", () => {
    const g = makeGame({ auctionOnSkip: false });
    let s = g;
    // helper to clear any buy phase then end turn back to roll
    const step = (d1: number, d2: number) => {
      s = applyAction(s, B, roll("p1", d1, d2)).state;
      if (s.turnPhase === "buy") s = applyAction(s, B, { type: "SKIP_BUY", playerId: "p1" }).state;
      if (s.turnPhase === "manage" && !s.players[0].inPrison && s.rolledDoubles) {
        s = applyAction(s, B, { type: "END_TURN", playerId: "p1" }).state;
      }
    };
    step(1, 1);
    step(2, 2);
    step(3, 3);
    expect(s.players[0].inPrison).toBe(true);
    expect(s.players[0].pos).toBe(10);
  });
});

describe("taxes and vacation pot", () => {
  it("earnings tax takes 10% of cash into the vacation pot", () => {
    const g = makeGame({ vacationCash: true });
    const { state } = run(g, B, [roll("p1", 1, 3)]); // pos 4 Earnings Tax
    expect(state.players[0].cash).toBe(1500 - 150);
    expect(state.vacationPot).toBe(150);
  });

  it("landing on vacation collects the pot", () => {
    const g = makeGame({ vacationCash: true });
    g.vacationPot = 300;
    g.players[0].pos = 15;
    const { state, events } = run(g, B, [roll("p1", 2, 3)]); // 15+5=20 vacation
    expect(state.players[0].cash).toBe(1800);
    expect(state.vacationPot).toBe(0);
    expect(events.some((e) => e.type === "VACATION_CASH_COLLECTED")).toBe(true);
  });

  it("tax goes nowhere special when vacationCash is off", () => {
    const g = makeGame({ vacationCash: false });
    const { state } = run(g, B, [roll("p1", 1, 3)]);
    expect(state.vacationPot).toBe(0);
  });
});

describe("buying and rent", () => {
  it("BUY assigns the property and deducts cash", () => {
    const g = makeGame();
    const { state } = run(g, B, [roll("p1", 1, 2), { type: "BUY", playerId: "p1" }]);
    expect(state.properties["rio"]).toEqual({ ownerId: "p1", houses: 0, mortgaged: false });
    expect(state.players[0].cash).toBe(1440);
    expect(state.turnPhase).toBe("manage");
  });

  it("landing on an owned property pays rent", () => {
    const g = makeGame();
    g.properties["rio"] = { ownerId: "p2", houses: 0, mortgaged: false };
    const { state, events } = run(g, B, [roll("p1", 1, 2)]);
    expect(events.some((e) => e.type === "RENT_PAID")).toBe(true);
    expect(state.players[0].cash).toBe(1500 - 2);
    expect(state.players[1].cash).toBe(1500 + 2);
  });

  it("full set doubles base rent when the setting is on", () => {
    const g = makeGame({ doubleRentOnFullSet: true });
    g.properties["salvador"] = { ownerId: "p2", houses: 0, mortgaged: false };
    g.properties["rio"] = { ownerId: "p2", houses: 0, mortgaged: false };
    const { state } = run(g, B, [roll("p1", 1, 2)]);
    expect(state.players[0].cash).toBe(1500 - 4);
  });

  it("mortgaged properties collect no rent", () => {
    const g = makeGame();
    g.properties["rio"] = { ownerId: "p2", houses: 0, mortgaged: true };
    const { state } = run(g, B, [roll("p1", 1, 2)]);
    expect(state.players[0].cash).toBe(1500);
    expect(state.turnPhase).toBe("manage");
  });

  it("no rent while owner is in prison when setting enabled", () => {
    const g = makeGame({ noRentInPrison: true });
    g.properties["rio"] = { ownerId: "p2", houses: 0, mortgaged: false };
    g.players[1].inPrison = true;
    const { state } = run(g, B, [roll("p1", 1, 2)]);
    expect(state.players[0].cash).toBe(1500);
  });

  it("airport rent scales with airports owned", () => {
    const g = makeGame();
    g.properties["tlv-airport"] = { ownerId: "p2", houses: 0, mortgaged: false };
    g.properties["muc-airport"] = { ownerId: "p2", houses: 0, mortgaged: false };
    const { state } = run(g, B, [roll("p1", 2, 3)]); // pos 5 TLV
    expect(state.players[0].cash).toBe(1500 - 50);
  });

  it("company rent is dice total times multiplier", () => {
    const g = makeGame();
    g.properties["power-company"] = { ownerId: "p2", houses: 0, mortgaged: false };
    g.players[0].pos = 5;
    const { state } = run(g, B, [roll("p1", 3, 4)]); // 5+7=12 power company
    expect(state.players[0].cash).toBe(1500 - 7 * 4);
  });

  it("worldwide company rent uses x20 with all three companies", () => {
    const g = makeGame({}, worldwideBoard);
    g.properties["power-company"] = { ownerId: "p2", houses: 0, mortgaged: false };
    g.properties["gas-company"] = { ownerId: "p2", houses: 0, mortgaged: false };
    g.properties["water-company"] = { ownerId: "p2", houses: 0, mortgaged: false };
    g.players[0].pos = 10;
    const { state } = run(g, worldwideBoard, [roll("p1", 2, 3)]); // 10+5=15 power company
    expect(state.players[0].cash).toBe(1500 - 5 * 20);
  });
});

describe("prison", () => {
  it("go-to-prison corner sends you to prison without salary", () => {
    const g = makeGame();
    g.players[0].pos = 25;
    const { state } = run(g, B, [roll("p1", 2, 3)]); // 30 go-to-prison
    expect(state.players[0].inPrison).toBe(true);
    expect(state.players[0].pos).toBe(10);
    expect(state.players[0].cash).toBe(1500);
  });

  it("rolling doubles escapes prison and moves without a bonus roll", () => {
    const g = makeGame();
    g.players[0].inPrison = true;
    g.players[0].pos = 10;
    const { state } = run(g, B, [roll("p1", 2, 2)]);
    expect(state.players[0].inPrison).toBe(false);
    expect(state.players[0].pos).toBe(14);
    expect(state.rolledDoubles).toBe(false);
  });

  it("failing three times forces the fine and moves you", () => {
    const g = makeGame();
    g.players[0].inPrison = true;
    g.players[0].pos = 10;
    let s = g;
    const finishTurn = (playerId: string, d1: number, d2: number) => {
      s = applyAction(s, B, roll(playerId, d1, d2)).state;
      if (s.turnPhase === "buy") s = applyAction(s, B, { type: "SKIP_BUY", playerId }).state;
      if (s.turnPhase === "manage") s = applyAction(s, B, { type: "END_TURN", playerId }).state;
    };
    s = applyAction(s, B, roll("p1", 1, 2)).state; // fail 1
    expect(s.players[0].inPrison).toBe(true);
    s = applyAction(s, B, { type: "END_TURN", playerId: "p1" }).state;
    finishTurn("p2", 1, 3);
    finishTurn("p3", 1, 5);
    s = applyAction(s, B, roll("p1", 1, 2)).state; // fail 2
    s = applyAction(s, B, { type: "END_TURN", playerId: "p1" }).state;
    finishTurn("p2", 1, 3);
    finishTurn("p3", 2, 4);
    s = applyAction(s, B, roll("p1", 1, 2)).state; // fail 3 → forced out
    expect(s.players[0].inPrison).toBe(false);
    expect(s.players[0].pos).toBe(13);
    expect(s.players[0].cash).toBe(1500 - 50);
  });

  it("paying the fine frees you and you still roll", () => {
    const g = makeGame();
    g.players[0].inPrison = true;
    g.players[0].pos = 10;
    let s = applyAction(g, B, { type: "PAY_PRISON_FINE", playerId: "p1" }).state;
    expect(s.players[0].inPrison).toBe(false);
    expect(s.turnPhase).toBe("roll");
    expect(s.players[0].cash).toBe(1450);
    s = applyAction(s, B, roll("p1", 1, 2)).state;
    expect(s.players[0].pos).toBe(13);
  });

  it("a get-out card frees you and returns to a deck", () => {
    const g = makeGame();
    g.players[0].inPrison = true;
    g.players[0].pos = 10;
    g.players[0].getOutCards = 1;
    g.treasureDeck = g.treasureDeck.filter((id) => id !== "t-jail-free");
    const s = applyAction(g, B, { type: "USE_PRISON_CARD", playerId: "p1" }).state;
    expect(s.players[0].getOutCards).toBe(0);
    expect(s.players[0].inPrison).toBe(false);
    expect(s.treasureDeck).toContain("t-jail-free");
  });
});

describe("cards", () => {
  it("drawing a collect card pays out and recycles the card", () => {
    const g = makeGame();
    g.treasureDeck = ["t-bank-error", ...g.treasureDeck.filter((id) => id !== "t-bank-error")];
    const { state } = run(g, B, [roll("p1", 1, 1), { type: "END_TURN", playerId: "p1" }]); // pos 2 treasure
    expect(state.players[0].cash).toBe(1700);
    expect(state.treasureDeck[state.treasureDeck.length - 1]).toBe("t-bank-error");
  });

  it("birthday card collects from every player, queueing debts for the broke", () => {
    const g = makeGame();
    g.treasureDeck = ["t-birthday", ...g.treasureDeck.filter((id) => id !== "t-birthday")];
    g.players[1].cash = 3; // p2 can't pay 10
    const { state } = run(g, B, [roll("p1", 1, 1)]);
    expect(state.players[2].cash).toBe(1490);
    expect(state.turnPhase).toBe("debt");
    expect(state.debts[0]).toMatchObject({ debtorId: "p2", creditorId: "p1", amount: 10 });
  });

  it("go back 3 spaces resolves the new tile", () => {
    const g = makeGame();
    g.surpriseDeck = ["s-back-3", ...g.surpriseDeck.filter((id) => id !== "s-back-3")];
    g.players[0].pos = 2;
    const { state } = run(g, B, [roll("p1", 2, 3)]); // 2+5=7 surprise → back 3 → 4 earnings tax
    expect(state.players[0].pos).toBe(4);
    expect(state.players[0].cash).toBe(1500 - 150);
  });

  it("goto-prison card imprisons immediately", () => {
    const g = makeGame();
    g.surpriseDeck = ["s-goto-prison", ...g.surpriseDeck.filter((id) => id !== "s-goto-prison")];
    g.players[0].pos = 2;
    const { state } = run(g, B, [roll("p1", 2, 3)]);
    expect(state.players[0].inPrison).toBe(true);
    expect(state.players[0].pos).toBe(10);
  });

  it("get-out card is kept and removed from the deck", () => {
    const g = makeGame();
    g.surpriseDeck = ["s-jail-free", ...g.surpriseDeck.filter((id) => id !== "s-jail-free")];
    g.players[0].pos = 2;
    const { state } = run(g, B, [roll("p1", 2, 3)]);
    expect(state.players[0].getOutCards).toBe(1);
    expect(state.surpriseDeck).not.toContain("s-jail-free");
  });

  it("advance-to-START collects salary", () => {
    const g = makeGame();
    g.surpriseDeck = ["s-advance-start", ...g.surpriseDeck.filter((id) => id !== "s-advance-start")];
    g.players[0].pos = 2;
    const { state } = run(g, B, [roll("p1", 2, 3)]);
    expect(state.players[0].pos).toBe(0);
    expect(state.players[0].cash).toBe(1700);
  });

  it("repairs card charges per building", () => {
    const g = makeGame();
    g.surpriseDeck = ["s-repairs", ...g.surpriseDeck.filter((id) => id !== "s-repairs")];
    g.players[0].pos = 2;
    g.properties["salvador"] = { ownerId: "p1", houses: 3, mortgaged: false };
    g.properties["rio"] = { ownerId: "p1", houses: 5, mortgaged: false };
    const { state } = run(g, B, [roll("p1", 2, 3)]);
    expect(state.players[0].cash).toBe(1500 - (3 * 25 + 100));
  });

  it("nearest-airport card wraps and lands correctly", () => {
    const g = makeGame();
    g.surpriseDeck = ["s-nearest-airport", ...g.surpriseDeck.filter((id) => id !== "s-nearest-airport")];
    g.players[0].pos = 31; // next surprise at 36
    const { state } = run(g, B, [roll("p1", 2, 3)]); // land 36 surprise → nearest airport = 5 (wrap, +salary)
    expect(state.players[0].pos).toBe(5);
    expect(state.players[0].cash).toBe(1700);
    expect(state.turnPhase).toBe("buy");
  });
});

describe("turn rotation", () => {
  it("END_TURN advances to the next non-bankrupt player", () => {
    const g = makeGame();
    g.players[1].bankrupt = true;
    const { state } = run(g, B, [roll("p1", 1, 3), { type: "END_TURN", playerId: "p1" }]);
    expect(state.players[state.currentPlayerIdx].id).toBe("p3");
  });

  it("acting out of turn throws", () => {
    const g = makeGame();
    expect(() => applyAction(g, B, roll("p2", 1, 2))).toThrow(/not your turn/i);
  });
});
