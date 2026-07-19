import type { BoardDef, TileDef } from "../types.js";
import { rentsForPrice, housePriceForPos, AIRPORT_RENTS } from "./rents.js";
import { makeTreasureDeck, makeSurpriseDeck } from "./cards.js";

/** richup.io-style default world board: 40 tiles. */

function prop(pos: number, id: string, name: string, group: string, price: number): TileDef {
  return {
    kind: "property",
    id,
    name,
    group,
    price,
    rent: rentsForPrice(price),
    housePrice: housePriceForPos(pos, 40),
  };
}

const tiles: TileDef[] = [
  { kind: "start", name: "START", salary: 200 }, // 0
  prop(1, "salvador", "Salvador", "brazil", 60),
  { kind: "treasure" }, // 2
  prop(3, "rio", "Rio", "brazil", 60),
  { kind: "tax", name: "Earnings Tax", percent: 10 }, // 4
  { kind: "airport", id: "tlv-airport", name: "TLV Airport", price: 200, rent: AIRPORT_RENTS }, // 5
  prop(6, "tel-aviv", "Tel Aviv", "israel", 100),
  { kind: "surprise" }, // 7
  prop(8, "haifa", "Haifa", "israel", 110),
  prop(9, "jerusalem", "Jerusalem", "israel", 120),
  { kind: "prison" }, // 10
  prop(11, "venice", "Venice", "italy", 130),
  { kind: "company", id: "power-company", name: "Power Company", icon: "⚡", price: 150, multipliers: [4, 10] }, // 12
  prop(13, "milan", "Milan", "italy", 140),
  prop(14, "rome", "Rome", "italy", 160),
  { kind: "airport", id: "muc-airport", name: "MUC Airport", price: 200, rent: AIRPORT_RENTS }, // 15
  prop(16, "frankfurt", "Frankfurt", "germany", 180),
  { kind: "treasure" }, // 17
  prop(18, "munich", "Munich", "germany", 190),
  prop(19, "berlin", "Berlin", "germany", 200),
  { kind: "vacation" }, // 20
  prop(21, "shenzhen", "Shenzhen", "china", 210),
  { kind: "surprise" }, // 22
  prop(23, "beijing", "Beijing", "china", 220),
  prop(24, "shanghai", "Shanghai", "china", 240),
  { kind: "airport", id: "cdg-airport", name: "CDG Airport", price: 200, rent: AIRPORT_RENTS }, // 25
  prop(26, "lyon", "Lyon", "france", 260),
  { kind: "company", id: "water-company", name: "Water Company", icon: "🚰", price: 150, multipliers: [4, 10] }, // 27
  prop(28, "toulouse", "Toulouse", "france", 270),
  prop(29, "paris", "Paris", "france", 280),
  { kind: "go-to-prison" }, // 30
  prop(31, "liverpool", "Liverpool", "uk", 290),
  prop(32, "manchester", "Manchester", "uk", 300),
  { kind: "treasure" }, // 33
  prop(34, "london", "London", "uk", 320),
  { kind: "airport", id: "jfk-airport", name: "JFK Airport", price: 200, rent: AIRPORT_RENTS }, // 35
  { kind: "surprise" }, // 36
  prop(37, "san-francisco", "San Francisco", "usa", 360),
  { kind: "tax", name: "Premium Tax", amount: 75 }, // 38
  prop(39, "new-york", "New York", "usa", 400),
];

export const classicBoard: BoardDef = {
  id: "classic",
  name: "Classic",
  currency: "$",
  tiles,
  groups: {
    brazil: { id: "brazil", name: "Brazil", color: "#8B4513", flag: "🇧🇷" },
    israel: { id: "israel", name: "Israel", color: "#87CEEB", flag: "🇮🇱" },
    italy: { id: "italy", name: "Italy", color: "#d946ef", flag: "🇮🇹" },
    germany: { id: "germany", name: "Germany", color: "#f97316", flag: "🇩🇪" },
    china: { id: "china", name: "China", color: "#dc2626", flag: "🇨🇳" },
    france: { id: "france", name: "France", color: "#facc15", flag: "🇫🇷" },
    uk: { id: "uk", name: "United Kingdom", color: "#16a34a", flag: "🇬🇧" },
    usa: { id: "usa", name: "USA", color: "#2563eb", flag: "🇺🇸" },
  },
  treasureDeck: makeTreasureDeck(),
  surpriseDeck: makeSurpriseDeck({
    topProperty: { pos: 39, name: "New York" },
    midProperty: { pos: 14, name: "Rome" },
    firstAirport: { pos: 5, name: "TLV Airport" },
  }),
  prisonFine: 50,
};
