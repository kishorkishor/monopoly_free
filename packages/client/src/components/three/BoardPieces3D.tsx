import { Suspense, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import Safe3D from "./Safe3D";
import { useGLTF, ContactShadows } from "@react-three/drei";
import { Group, MathUtils } from "three";
import type { BoardDef, GameState } from "@monopoly/shared";
import { APPEARANCES, isOwnable } from "@monopoly/shared";
import { tileCenterPct } from "../board/layout";
import { MODEL, nearestPieceColor, type PieceColor } from "./models";
import House3D from "./House3D";

// world size the board plane spans; tuned so pieces sit on tiles
const W = 10.3;
// near-top-down perspective; small vertical stretch keeps the top row aligned
const TILT_COMPENSATE = 1.045;

function toWorld(board: BoardDef, pos: number): [number, number] {
  const { x, y } = tileCenterPct(board, pos);
  return [(x / 100 - 0.5) * W, (y / 100 - 0.5) * W * TILT_COMPENSATE];
}

function Pawn3D({ color, target, active }: { color: PieceColor; target: [number, number]; active: boolean }) {
  const { scene } = useGLTF(MODEL.pawn(color));
  const cloned = useMemo(() => scene.clone(), [scene]);
  const ref = useRef<Group>(null);
  const t = useRef(0);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const k = Math.min(1, dt * 6);
    g.position.x = MathUtils.lerp(g.position.x, target[0], k);
    g.position.z = MathUtils.lerp(g.position.z, target[1], k);
    if (active) {
      // the current player's pawn gently hops and turns to draw the eye
      t.current += dt;
      g.position.y = Math.abs(Math.sin(t.current * 3)) * 0.32;
      g.rotation.y += dt * 1.6;
    } else {
      g.position.y = MathUtils.lerp(g.position.y, 0, k);
      g.rotation.y = MathUtils.lerp(g.rotation.y, 0.5, k);
    }
  });
  return (
    <group ref={ref as never} position={[target[0], 0, target[1]]}>
      <primitive object={cloned} scale={0.85} />
    </group>
  );
}

function Scene({ board, state }: { board: BoardDef; state: GameState }) {
  // pawns: fan out players sharing a tile
  const byPos = new Map<number, string[]>();
  for (const p of state.players) {
    if (p.bankrupt) continue;
    byPos.set(p.pos, [...(byPos.get(p.pos) ?? []), p.id]);
  }

  // one tinted townhouse per improved property; taller model = more upgrades
  const houses: { key: string; level: number; colorHex: string; pos: [number, number, number]; rot: number }[] = [];
  for (let idx = 0; idx < board.tiles.length; idx++) {
    const tile = board.tiles[idx];
    if (tile.kind !== "property") continue;
    const owned = state.properties[tile.id];
    if (!owned || owned.houses === 0) continue;
    const ownerAppr = state.players.find((pp) => pp.id === owned.ownerId)?.appearance ?? 0;
    const colorHex = APPEARANCES[ownerAppr]?.color ?? "#3b82f6";
    const [wx, wz] = toWorld(board, idx);
    houses.push({ key: tile.id, level: owned.houses, colorHex, pos: [wx, 0, wz], rot: 0.4 });
  }

  return (
    <>
      <ambientLight intensity={0.95} />
      <directionalLight position={[6, 12, 6]} intensity={1.5} castShadow />
      <directionalLight position={[-6, 6, -4]} intensity={0.4} />
      {state.players.map((p) => {
        if (p.bankrupt) return null;
        const cohort = byPos.get(p.pos)!;
        const i = cohort.indexOf(p.id);
        const angle = (i / Math.max(cohort.length, 1)) * Math.PI * 2;
        const spread = cohort.length > 1 ? 0.5 : 0;
        const [wx, wz] = toWorld(board, p.pos);
        const color = nearestPieceColor(APPEARANCES[p.appearance]?.color ?? "#3b82f6");
        return (
          <Pawn3D
            key={p.id}
            color={color}
            active={state.players[state.currentPlayerIdx]?.id === p.id}
            target={[wx + Math.cos(angle) * spread, wz + Math.sin(angle) * spread]}
          />
        );
      })}
      {houses.map((h) => (
        <House3D key={h.key} level={h.level} colorHex={h.colorHex} position={h.pos} rotation={h.rot} />
      ))}
      <ContactShadows position={[0, -0.01, 0]} opacity={0.35} scale={W * 2.2} blur={2} far={3} />
    </>
  );
}

export default function BoardPieces3D({ board, state }: { board: BoardDef; state: GameState | null }) {
  if (!state) return null;
  return (
    <Safe3D>
      <div style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 4 }}>
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{ position: [0, 34, 4.2], fov: 17 }}
          onCreated={({ camera }) => camera.lookAt(0, 0, 0)}
          gl={{ alpha: true, antialias: true }}
        >
          <Suspense fallback={null}>
            <Scene board={board} state={state} />
          </Suspense>
        </Canvas>
      </div>
    </Safe3D>
  );
}
