import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import Safe3D from "./Safe3D";
import { useGLTF, ContactShadows } from "@react-three/drei";
import { Euler, Group, Quaternion, Vector3 } from "three";
import { MODEL } from "./models";

/**
 * Rotation (as Euler) that brings each die value to the top (+Y).
 * Calibrated from the KayKit D6_A model: at identity +Y=1, -Y=6, +Z=3, -Z=4, +X=2, -X=5.
 */
const FACE_UP: Record<number, [number, number, number]> = {
  1: [0, 0, 0],
  2: [0, 0, Math.PI / 2],
  3: [-Math.PI / 2, 0, 0],
  4: [Math.PI / 2, 0, 0],
  5: [0, 0, -Math.PI / 2],
  6: [Math.PI, 0, 0],
};

const HALF_PI_STEPS = [0, Math.PI / 2, Math.PI, -Math.PI / 2];

function targetQuat(value: number, spinKey: number): Quaternion {
  const [x, y, z] = FACE_UP[value] ?? FACE_UP[1];
  // add a quarter-turn about Y so dice don't always face the same way (keeps top face)
  const yaw = HALF_PI_STEPS[spinKey % 4];
  return new Quaternion().setFromEuler(new Euler(x, y + yaw, z));
}

function OneDie({
  value,
  rolling,
  model,
  x,
  spinKey,
}: {
  value: number;
  rolling: boolean;
  model: string;
  x: number;
  spinKey: number;
}) {
  const { scene } = useGLTF(model);
  const cloned = useMemo(() => scene.clone(), [scene]);
  const ref = useRef<Group>(null);
  const vel = useRef(new Vector3(8, 11, 9));
  const bounce = useRef(0);

  const target = useMemo(() => targetQuat(value, spinKey), [value, spinKey]);

  useEffect(() => {
    if (rolling) {
      // randomize tumble direction each roll (vary by x so the two dice differ)
      vel.current.set(9 + x * 2, 12 - x * 3, 8 + x, );
      bounce.current = 0;
    }
  }, [rolling, x]);

  useFrame((_, dtRaw) => {
    const g = ref.current;
    if (!g) return;
    const dt = Math.min(dtRaw, 0.05);
    if (rolling) {
      g.rotation.x += vel.current.x * dt;
      g.rotation.y += vel.current.y * dt;
      g.rotation.z += vel.current.z * dt;
      // little vertical hop
      bounce.current += dt * 9;
      g.position.y = Math.abs(Math.sin(bounce.current)) * 0.35;
    } else {
      g.quaternion.slerp(target, Math.min(1, dt * 12));
      g.position.y += (0 - g.position.y) * Math.min(1, dt * 12);
    }
  });

  return (
    <group ref={ref as never} position={[x, 0, 0]}>
      <primitive object={cloned} scale={1.15} />
    </group>
  );
}

function Scene({ dice, rolling, spinKey }: { dice: [number, number]; rolling: boolean; spinKey: number }) {
  return (
    <>
      <ambientLight intensity={0.85} />
      <directionalLight position={[3, 6, 4]} intensity={1.4} castShadow />
      <directionalLight position={[-4, 3, -2]} intensity={0.4} />
      <OneDie value={dice[0]} rolling={rolling} model={MODEL.die} x={-0.85} spinKey={spinKey} />
      <OneDie value={dice[1]} rolling={rolling} model={MODEL.die} x={0.85} spinKey={spinKey + 1} />
      <ContactShadows position={[0, -0.72, 0]} opacity={0.5} scale={6} blur={2.4} far={2} color="#000000" />
    </>
  );
}

export default function Dice3D({ dice, rolling }: { dice: [number, number] | null; rolling: boolean }) {
  const shown = dice ?? [1, 1];
  // bump a spin key each time a roll starts so orientations vary
  const [spinKey, setSpinKey] = useState(0);
  const wasRolling = useRef(false);
  useEffect(() => {
    if (rolling && !wasRolling.current) setSpinKey((k) => k + 2);
    wasRolling.current = rolling;
  }, [rolling]);

  return (
    <Safe3D>
      <div style={{ width: 200, height: 116, pointerEvents: "none" }}>
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{ position: [0, 4.1, 2.5], fov: 32 }}
          onCreated={({ camera }) => camera.lookAt(0, -0.2, 0)}
          gl={{ alpha: true, antialias: true }}
        >
          <Suspense fallback={null}>
            <Scene dice={[shown[0], shown[1]]} rolling={rolling} spinKey={spinKey} />
          </Suspense>
        </Canvas>
      </div>
    </Safe3D>
  );
}

useGLTF.preload(MODEL.die);
