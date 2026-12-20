"use client"; // Visual feedback belongs to the renderer, never to Python pathfinding.
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useGame } from "@/lib/store";
type Burst = { x: number; z: number; age: number; seed: number; big: boolean };
export default function CombatEffects() {
  const mesh = useRef<THREE.InstancedMesh>(null); // One small draw call renders blood/kill particles.
  const bursts = useRef<Burst[]>([]); // Bound visual history instead of retaining every defeated enemy.
  const previous = useRef(new Map<number, { x: number; z: number; health: number }>());
  const run = useRef(-1); // A restarted mission clears effects rather than treating old agents as new kills.
  const transform = useMemo(() => new THREE.Object3D(), []); // Reuse the matrix-building helper each frame.
  const [reduced, setReduced] = useState(false); // Browser APIs are never read during prerender.
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(query.matches); // Honor the preference after hydration, like PlayHUD does.
  }, []);
  useFrame((_, delta) => {
    const state = useGame.getState();
    if (!mesh.current) return;
    if (run.current !== state.runId) {
      run.current = state.runId;
      previous.current.clear();
      bursts.current = [];
    }
    const current = new Map(
      state.zombies.map((z) => [z.id, { x: z.x, z: z.z, health: z.health }]),
    );
    for (const [id, before] of previous.current) {
      const now = current.get(id);
      if (!now && !reduced)
        bursts.current.push({ x: before.x, z: before.z, age: 0, seed: id, big: true }); // Kill burst.
      else if (now && now.health < before.health && !reduced)
        bursts.current.push({ x: now.x, z: now.z, age: 0, seed: id + now.health, big: false }); // Blood on hit.
    }
    previous.current = current;
    if (state.playing)
      bursts.current.forEach((burst) => {
        burst.age += Math.min(0.05, delta);
      });
    bursts.current = bursts.current
      .filter((burst) => burst.age < (burst.big ? 0.55 : 0.35))
      .slice(-12); // Bound total particles.
    let index = 0;
    for (const burst of bursts.current) {
      const count = burst.big ? 6 : 4;
      for (let particle = 0; particle < count; particle++) {
        const angle = (particle / count) * Math.PI * 2 + burst.seed;
        const spread = burst.age * (burst.big ? 2.3 : 1.2);
        transform.position.set(
          burst.x + Math.cos(angle) * spread,
          (burst.big ? 0.9 : 1.25) + Math.sin(particle + 1) * spread + burst.age * (burst.big ? 2 : 1.2) - burst.age ** 2 * (burst.big ? 4 : 2.5),
          burst.z + Math.sin(angle) * spread,
        );
        transform.rotation.set(burst.age * 4, angle, burst.age * 3);
        transform.scale.setScalar(Math.max(0, 1 - burst.age / (burst.big ? 0.55 : 0.35)) * (burst.big ? 0.16 : 0.09));
        transform.updateMatrix();
        mesh.current.setMatrixAt(index++, transform.matrix);
      }
    }
    mesh.current.count = index;
    mesh.current.visible = index > 0;
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh
      ref={mesh}
      args={[undefined, undefined, 72]}
      frustumCulled={false}
      visible={false}
    >
      <boxGeometry />
      <meshBasicMaterial color="#c43a2f" transparent opacity={0.82} />
    </instancedMesh>
  );
}
