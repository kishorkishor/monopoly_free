import type { BoardDef, TileDef } from "../types.js";
import { rentsForPrice, housePriceForPos, AIRPORT_RENTS } from "./rents.js";
import { makeTreasureDeck, makeSurpriseDeck } from "./cards.js";

/**
 * "Mr. Worldwide" board — 48 tiles (12 per side), transcribed from richup.io's
 * premium board. Corners at 0 / 12 / 24 / 36. Three companies instead of two.
 */

function prop(pos: number, id: string, name: string, group: string, price: number): TileDef {
  return {
    kind: "property",
    id,
    name,
    group,
    price,
    rent: rentsForPrice(price),
    housePrice: housePriceForPos(pos, 48),
  };
}

const tiles: TileDef[] = [
  { kind: "start", name: "START", salary: 200 }, // 0
  prop(1, "salvador", "Salvador", "brazil", 60),
  { kind: "treasure" }, // 2
  prop(3, "rio", "Rio", "brazil", 60),
  { kind: "tax", name: "Earnings Tax", percent: 10 }, // 4
  prop(5, "tel-aviv", "Tel Aviv", "israel", 100),
  { kind: "airport", id: "tlv-airport", name: "TLV Airport", price: 200, rent: AIRPORT_RENTS }, // 6
  prop(7, "haifa", "Haifa", "israel", 100),
  prop(8, "jerusalem", "Jerusalem", "israel", 110),
  { kind: "surprise" }, // 9
  prop(10, "mumbai", "Mumbai", "india", 120),
  prop(11, "new-delhi", "New Delhi", "india", 130),
  { kind: "prison" }, // 12
  prop(13, "venice", "Venice", "italy", 140),
  prop(14, "bologna", "Bologna", "italy", 140),
  { kind: "company", id: "power-company", name: "Power Company", icon: "⚡", price: 150, multipliers: [4, 10, 20] }, // 15
  prop(16, "milan", "Milan", "italy", 160),
  prop(17, "rome", "Rome", "italy", 160),
  { kind: "airport", id: "muc-airport", name: "MUC Airport", price: 200, rent: AIRPORT_RENTS }, // 18
  prop(19, "frankfurt", "Frankfurt", "germany", 180),
  { kind: "treasure" }, // 20
  prop(21, "munich", "Munich", "germany", 180),
  { kind: "company", id: "gas-company", name: "Gas Company", icon: "🔥", price: 150, multipliers: [4, 10, 20] }, // 22
  prop(23, "berlin", "Berlin", "germany", 200),
  { kind: "vacation" }, // 24
  prop(25, "shenzhen", "Shenzhen", "china", 220),
  { kind: "surprise" }, // 26
  prop(27, "beijing", "Beijing", "china", 220),
  { kind: "treasure" }, // 28
  prop(29, "shanghai", "Shanghai", "china", 240),
  { kind: "airport", id: "cdg-airport", name: "CDG Airport", price: 200, rent: AIRPORT_RENTS }, // 30
  prop(31, "toulouse", "Toulouse", "france", 260),
  prop(32, "paris", "Paris", "france", 260),
  { kind: "company", id: "water-company", name: "Water Company", icon: "🚰", price: 150, multipliers: [4, 10, 20] }, // 33
  prop(34, "yokohama", "Yokohama", "japan", 280),
  prop(35, "tokyo", "Tokyo", "japan", 280),
  { kind: "go-to-prison" }, // 36
  prop(37, "liverpool", "Liverpool", "uk", 300),
  prop(38, "manchester", "Manchester", "uk", 300),
  { kind: "treasure" }, // 39
  prop(40, "birmingham", "Birmingham", "uk", 320),
  prop(41, "london", "London", "uk", 320),
  { kind: "airport", id: "jfk-airport", name: "JFK Airport", price: 200, rent: AIRPORT_RENTS }, // 42
  prop(43, "los-angeles", "Los Angeles", "usa", 350),
  { kind: "surprise" }, // 44
  prop(45, "san-francisco", "San Francisco", "usa", 360),
  { kind: "tax", name: "Premium Tax", amount: 75 }, // 46
  prop(47, "new-york", "New York", "usa", 400),
];

export const worldwideBoard: BoardDef = {
  id: "worldwide",
  name: "Mr. Worldwide",
  currency: "$",
  tiles,
  groups: {
    brazil: { id: "brazil", name: "Brazil", color: "#8B4513", flag: "🇧🇷" },
    israel: { id: "israel", name: "Israel", color: "#87CEEB", flag: "🇮🇱" },
    india: { id: "india", name: "India", color: "#f59e0b", flag: "🇮🇳" },
    italy: { id: "italy", name: "Italy", color: "#d946ef", flag: "🇮🇹" },
    germany: { id: "germany", name: "Germany", color: "#f97316", flag: "🇩🇪" },
    china: { id: "china", name: "China", color: "#dc2626", flag: "🇨🇳" },
    france: { id: "france", name: "France", color: "#facc15", flag: "🇫🇷" },
    japan: { id: "japan", name: "Japan", color: "#f43f5e", flag: "🇯🇵" },
    uk: { id: "uk", name: "United Kingdom", color: "#16a34a", flag: "🇬🇧" },
    usa: { id: "usa", name: "USA", color: "#2563eb", flag: "🇺🇸" },
  },
  treasureDeck: makeTreasureDeck(),
  surpriseDeck: makeSurpriseDeck({
    topProperty: { pos: 47, name: "New York" },
    midProperty: { pos: 17, name: "Rome" },
    firstAirport: { pos: 6, name: "TLV Airport" },
  }),
  prisonFine: 50,
};
