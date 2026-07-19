/**
 * Rent tables derived from classic Monopoly proportions.
 * Anchor tables keyed by price; intermediate prices are linearly interpolated.
 */

type RentRow = [number, number, number, number, number, number];

const ANCHORS: [number, RentRow][] = [
  [60, [2, 10, 30, 90, 160, 250]],
  [100, [6, 30, 90, 270, 400, 550]],
  [120, [8, 40, 100, 300, 450, 600]],
  [140, [10, 50, 150, 450, 625, 750]],
  [160, [12, 60, 180, 500, 700, 900]],
  [180, [14, 70, 200, 550, 750, 950]],
  [200, [16, 80, 220, 600, 800, 1000]],
  [220, [18, 90, 250, 700, 875, 1050]],
  [240, [20, 100, 300, 750, 925, 1100]],
  [260, [22, 110, 330, 800, 975, 1150]],
  [280, [24, 120, 360, 850, 1025, 1200]],
  [300, [26, 130, 390, 900, 1100, 1275]],
  [320, [28, 150, 450, 1000, 1200, 1400]],
  [350, [35, 175, 500, 1100, 1300, 1500]],
  [400, [50, 200, 600, 1400, 1700, 2000]],
];

function roundTo(v: number, step: number): number {
  return Math.round(v / step) * step;
}

export function rentsForPrice(price: number): RentRow {
  const first = ANCHORS[0];
  const last = ANCHORS[ANCHORS.length - 1];
  if (price <= first[0]) return [...first[1]] as RentRow;
  if (price >= last[0]) return [...last[1]] as RentRow;
  for (let i = 0; i < ANCHORS.length - 1; i++) {
    const [p0, r0] = ANCHORS[i];
    const [p1, r1] = ANCHORS[i + 1];
    if (price >= p0 && price <= p1) {
      const t = (price - p0) / (p1 - p0);
      return r0.map((v, col) => {
        const raw = v + (r1[col] - v) * t;
        return col === 0 ? Math.round(raw) : roundTo(raw, 5);
      }) as RentRow;
    }
  }
  return [...last[1]] as RentRow;
}

/** House cost by board quadrant, like classic Monopoly's 50/100/150/200. */
export function housePriceForPos(pos: number, boardSize: number): number {
  const side = Math.floor(pos / (boardSize / 4));
  return [50, 100, 150, 200][Math.min(side, 3)];
}

export const AIRPORT_RENTS = [25, 50, 100, 200];
