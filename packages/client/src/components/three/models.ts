import { useGLTF } from "@react-three/drei";

/** All KayKit BoardGameBits models live in /public/models. */
export const MODEL = {
  die: "/models/D6_A.gltf",
  dieBlue: "/models/D6_A_blue.gltf",
  dieGreen: "/models/D6_A_green.gltf",
  dieRed: "/models/D6_A_red.gltf",
  dieYellow: "/models/D6_A_yellow.gltf",
  pawn: (color: PieceColor) => `/models/pawn_A_${color}.gltf`,
  building: (color: PieceColor) => `/models/building_${color}.gltf`,
  flag: (color: PieceColor) => `/models/flag_A_${color}.gltf`,
  /** Quaternius townhouses, one per upgrade level 1..5 (5 = hotel) */
  house: (level: number) => `/models/houses/house_${Math.min(5, Math.max(1, level))}.glb`,
} as const;

/** on-board scale + how far each house model sits below y=0 so it rests on the tile */
export const HOUSE_TUNING: Record<number, { scale: number; y: number }> = {
  1: { scale: 0.18, y: 0.26 },
  2: { scale: 0.155, y: 0.35 },
  3: { scale: 0.15, y: 0.36 },
  4: { scale: 0.14, y: 0.4 },
  5: { scale: 0.135, y: 0.4 },
};

export type PieceColor = "blue" | "green" | "red" | "yellow";

/** map an arbitrary player hex color to the nearest KayKit piece color */
const PIECE_HEXES: Record<PieceColor, [number, number, number]> = {
  red: [0xef, 0x44, 0x44],
  blue: [0x3b, 0x82, 0xf6],
  green: [0x22, 0xc5, 0x5e],
  yellow: [0xea, 0xb3, 0x08],
};

export function nearestPieceColor(hex: string): PieceColor {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  let best: PieceColor = "blue";
  let bestDist = Infinity;
  for (const [name, [pr, pg, pb]] of Object.entries(PIECE_HEXES) as [PieceColor, number[]][]) {
    const d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = name;
    }
  }
  return best;
}

export function preloadModels(): void {
  Object.values(MODEL).forEach((m) => {
    if (typeof m === "string") useGLTF.preload(m);
  });
  (["blue", "green", "red", "yellow"] as PieceColor[]).forEach((c) => {
    useGLTF.preload(MODEL.pawn(c));
    useGLTF.preload(MODEL.building(c));
    useGLTF.preload(MODEL.flag(c));
  });
}
