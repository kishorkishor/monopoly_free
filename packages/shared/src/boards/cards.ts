import type { CardDef } from "../types.js";

/**
 * Card deck builders. Original wording (not copied from any game).
 * Positions are parameterized because boards differ in size.
 */

export interface DeckTargets {
  /** the most expensive property position */
  topProperty: { pos: number; name: string };
  /** a mid-board property position */
  midProperty: { pos: number; name: string };
  /** the first airport position */
  firstAirport: { pos: number; name: string };
}

export function makeTreasureDeck(): CardDef[] {
  return [
    { id: "t-bank-error", text: "Bank error in your favor. Collect $200.", effect: { type: "collect", amount: 200 } },
    { id: "t-doctor", text: "Doctor's fees. Pay $50.", effect: { type: "pay", amount: 50 } },
    { id: "t-tax-refund", text: "Income tax refund. Collect $20.", effect: { type: "collect", amount: 20 } },
    { id: "t-birthday", text: "It's your birthday! Collect $10 from every player.", effect: { type: "collect-from-each", amount: 10 } },
    { id: "t-insurance", text: "Life insurance matures. Collect $100.", effect: { type: "collect", amount: 100 } },
    { id: "t-hospital", text: "Hospital fees. Pay $100.", effect: { type: "pay", amount: 100 } },
    { id: "t-school", text: "School fees. Pay $50.", effect: { type: "pay", amount: 50 } },
    { id: "t-consult", text: "Consultancy fee. Collect $25.", effect: { type: "collect", amount: 25 } },
    { id: "t-repairs", text: "Street repairs: pay $40 per house and $115 per hotel you own.", effect: { type: "repairs", perHouse: 40, perHotel: 115 } },
    { id: "t-contest", text: "You won second prize in a beauty contest. Collect $10.", effect: { type: "collect", amount: 10 } },
    { id: "t-inherit", text: "You inherit $100.", effect: { type: "collect", amount: 100 } },
    { id: "t-holiday", text: "Holiday fund matures. Collect $100.", effect: { type: "collect", amount: 100 } },
    { id: "t-stock", text: "You sell some stock. Collect $50.", effect: { type: "collect", amount: 50 } },
    { id: "t-jail-free", text: "Get out of prison free. Keep this card until needed or trade it.", effect: { type: "get-out-of-prison" } },
    { id: "t-goto-prison", text: "Go directly to prison. Do not pass START, do not collect salary.", effect: { type: "goto-prison" } },
    { id: "t-advance-start", text: "Advance to START and collect your salary.", effect: { type: "move-to", pos: 0, collectStart: true } },
  ];
}

export function makeSurpriseDeck(t: DeckTargets): CardDef[] {
  return [
    { id: "s-advance-start", text: "Advance to START and collect your salary.", effect: { type: "move-to", pos: 0, collectStart: true } },
    { id: "s-advance-top", text: `Take a trip to ${t.topProperty.name}.`, effect: { type: "move-to", pos: t.topProperty.pos, collectStart: true } },
    { id: "s-advance-mid", text: `Advance to ${t.midProperty.name}. If you pass START, collect your salary.`, effect: { type: "move-to", pos: t.midProperty.pos, collectStart: true } },
    { id: "s-nearest-airport", text: "Advance to the nearest airport.", effect: { type: "move-nearest", tileKind: "airport" } },
    { id: "s-nearest-company", text: "Advance to the nearest company.", effect: { type: "move-nearest", tileKind: "company" } },
    { id: "s-dividend", text: "The bank pays you a dividend of $50.", effect: { type: "collect", amount: 50 } },
    { id: "s-jail-free", text: "Get out of prison free. Keep this card until needed or trade it.", effect: { type: "get-out-of-prison" } },
    { id: "s-back-3", text: "Go back 3 spaces.", effect: { type: "move-steps", steps: -3 } },
    { id: "s-goto-prison", text: "Go directly to prison. Do not pass START, do not collect salary.", effect: { type: "goto-prison" } },
    { id: "s-repairs", text: "General repairs: pay $25 per house and $100 per hotel you own.", effect: { type: "repairs", perHouse: 25, perHotel: 100 } },
    { id: "s-speeding", text: "Speeding fine. Pay $15.", effect: { type: "pay", amount: 15 } },
    { id: "s-trip-airport", text: `Take a flight from ${t.firstAirport.name}. If you pass START, collect your salary.`, effect: { type: "move-to", pos: t.firstAirport.pos, collectStart: true } },
    { id: "s-chairman", text: "You have been elected chairman of the board. Pay every player $50.", effect: { type: "pay-each", amount: 50 } },
    { id: "s-loan", text: "Your building loan matures. Collect $150.", effect: { type: "collect", amount: 150 } },
    { id: "s-crypto", text: "Crypto windfall! Collect $100.", effect: { type: "collect", amount: 100 } },
    { id: "s-poor-tax", text: "Pay poor tax of $15.", effect: { type: "pay", amount: 15 } },
  ];
}
