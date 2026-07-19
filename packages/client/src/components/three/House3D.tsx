import { useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import { Color, Mesh, MeshStandardMaterial } from "three";
import { HOUSE_TUNING, MODEL } from "./models";

/**
 * A Quaternius townhouse for a given upgrade level (1..5), tinted with the
 * owner's colour. The tint preserves each material's light/dark structure so
 * roofs stay darker than walls while the whole building reads as one colour.
 */
export default function House3D({
  level,
  colorHex,
  position,
  rotation = 0,
}: {
  level: number;
  colorHex: string;
  position: [number, number, number];
  rotation?: number;
}) {
  const { scene } = useGLTF(MODEL.house(level));
  const tune = HOUSE_TUNING[Math.min(5, Math.max(1, level))];

  const tinted = useMemo(() => {
    const root = scene.clone(true);
    const player = new Color(colorHex);
    root.traverse((obj) => {
      const mesh = obj as unknown as Mesh;
      if (!mesh.isMesh) return;
      const src = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const base = (src as MeshStandardMaterial)?.color ?? new Color("#ffffff");
      const lum = 0.3 * base.r + 0.59 * base.g + 0.11 * base.b; // 0=dark, 1=light
      const factor = 0.5 + lum * 0.6; // roofs darker, walls brighter
      mesh.material = new MeshStandardMaterial({
        color: player.clone().multiplyScalar(factor),
        roughness: 0.75,
        metalness: 0,
      });
      mesh.castShadow = true;
    });
    return root;
  }, [scene, colorHex]);

  return (
    <group position={[position[0], position[1] - tune.y, position[2]]} rotation={[0, rotation, 0]}>
      <primitive object={tinted} scale={tune.scale} />
    </group>
  );
}
