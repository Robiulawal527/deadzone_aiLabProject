"use client";
import { Canvas, useFrame } from "@react-three/fiber";
import { Billboard, Line, Sky } from "@react-three/drei";
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { grid, UNIT, supplies, evacuation } from "@/lib/world";
import { useGame } from "@/lib/store";

import GameController from "./game/GameController";
import CombatEffects from "./game/CombatEffects";
import GraphicsBoundary from "./game/GraphicsFallback";

type V3 = [number, number, number];
function Box({
  p,
  s,
  color,
  glow,
  ...rest
}: {
  p: V3;
  s: V3;
  color: string;
  glow?: string;
  [key: string]: unknown;
}) {
  return (
    <mesh position={p} scale={s} castShadow receiveShadow {...rest}>
      <boxGeometry />
      <meshStandardMaterial
        color={color}
        emissive={glow || "#000000"}
        emissiveIntensity={glow ? 1.8 : 0}
        roughness={0.75}
      />
    </mesh>
  );
}
function Sign({
  text,
  position,
  width = 4,
  color = "#cbf9e6",
  rotation = 0,
}: {
  text: string;
  position: V3;
  width?: number;
  color?: string;
  rotation?: number;
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 256;
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#10222c";
    c.fillRect(0, 0, 1024, 256);
    c.strokeStyle = color;
    c.lineWidth = 8;
    c.strokeRect(10, 10, 1004, 236);
    c.fillStyle = color;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "bold 85px Arial";
    c.fillText(text, 512, 135, 970);
    return new THREE.CanvasTexture(canvas);
  }, [text, color]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh position={position} rotation={[0, rotation, 0]}>
      <planeGeometry args={[width, width / 4]} />
      <meshBasicMaterial
        map={texture}
        toneMapped={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}
/** Draw repeated windows in two batches instead of hundreds of separate objects. */
function WindowPanels({
  x,
  z,
  height,
  index,
}: {
  x: number;
  z: number;
  height: number;
  index: number;
}) {
  const dark = useRef<THREE.InstancedMesh>(null); // One batch contains all unlit windows for this building.
  const lit = useRef<THREE.InstancedMesh>(null); // A second material supplies the warm emissive windows.
  const panels = useMemo(() => {
    const groups: THREE.Matrix4[][] = [[], []]; // Separate matrices by their material, not by individual meshes.
    const object = new THREE.Object3D(); // Reuse a temporary transform while generating the facade.
    for (let side = 0; side < 4; side++) {
      const angle = (side * Math.PI) / 2; // Rotate the same facade pattern around four sides.
      for (let column = 0; column < 4; column++) {
        for (let row = 0; row < Math.floor(height / 2.6); row++) {
          const localX = -4.4 + column * 2.9; // Space window columns across the building face.
          object.position.set(
            x + localX * Math.cos(angle) + 6.01 * Math.sin(angle),
            2.2 + row * 2.6,
            z - localX * Math.sin(angle) + 6.01 * Math.cos(angle),
          ); // Convert facade coordinates into world coordinates.
          object.rotation.set(0, angle, 0); // Keep the thin panel aligned with its wall.
          object.scale.set(1.6, 1.2, 0.05); // A shared unit cube becomes a thin window panel.
          object.updateMatrix(); // Compose position, rotation and scale into the instance transform.
          groups[(column + row + index + side) % 4 === 0 ? 1 : 0].push(
            object.matrix.clone(),
          ); // Keep the light pattern deterministic across launches.
        }
      }
    }
    return groups; // Geometry stays fixed while the player moves.
  }, [x, z, height, index]);
  useLayoutEffect(() => {
    [dark.current, lit.current].forEach((mesh, group) => {
      if (!mesh) return; // Refs become available after React creates the meshes.
      panels[group].forEach((matrix, instance) =>
        mesh.setMatrixAt(instance, matrix),
      ); // Upload one transform for each repeated window.
      mesh.instanceMatrix.needsUpdate = true; // Notify Three.js that the GPU buffer changed.
      mesh.computeBoundingSphere(); // Keep frustum culling correct for all instance positions.
    });
  }, [panels]);
  return (
    <group>
      <instancedMesh ref={dark} args={[undefined, undefined, panels[0].length]}>
        <boxGeometry />
        <meshStandardMaterial color="#1b3546" roughness={0.6} />
      </instancedMesh>
      <instancedMesh ref={lit} args={[undefined, undefined, panels[1].length]}>
        <boxGeometry />
        <meshStandardMaterial
          color="#ffc382"
          emissive="#f0a95b"
          emissiveIntensity={1.5}
        />
      </instancedMesh>
    </group>
  );
}
const City = memo(function City() {
  const buildings = [
    { x: 16.5, z: 16.5, h: 11, color: "#687b85", name: "NORTHLINE" },
    { x: 37.5, z: 16.5, h: 17, color: "#49616b", name: "MEDICAL" },
    { x: 16.5, z: 37.5, h: 15, color: "#52616e", name: "SECTOR 07" },
    { x: 37.5, z: 37.5, h: 10, color: "#73817c", name: "EVAC ROUTE" },
  ];
  return (
    <group>
      <Box p={[28.5, -0.25, 28.5]} s={[64, 0.5, 64]} color="#29353e" />
      {buildings.map((b, i) => (
        <group key={i}>
          <WindowPanels x={b.x} z={b.z} height={b.h} index={i} />
          <Box p={[b.x, 0.08, b.z]} s={[13.5, 0.16, 13.5]} color="#84908d" />
          <Box
            p={[b.x, b.h / 2, b.z]}
            s={[11.96, b.h, 11.96]}
            color={b.color}
          />
          <Box p={[b.x, b.h, b.z]} s={[12.4, 0.35, 12.4]} color="#273d49" />
          {[0, 1, 2, 3].map((side) => (
            <group
              key={side}
              position={[b.x, 0, b.z]}
              rotation={[0, (side * Math.PI) / 2, 0]}
            >
              <Box p={[0, 0.45, 6]} s={[12, 0.9, 0.15]} color="#314853" />
              <Box
                p={[0, b.h - 0.3, 6.05]}
                s={[11.5, 0.07, 0.08]}
                color={i % 2 ? "#79e3df" : "#fcb95d"}
                glow={i % 2 ? "#53abae" : "#9e6531"}
              />
            </group>
          ))}
          <Box p={[b.x + 2, b.h + 0.7, b.z]} s={[3, 1.3, 2]} color="#8a9696" />
          <Box p={[b.x - 2, b.h + 2, b.z]} s={[0.1, 4, 0.1]} color="#53646d" />
          <Sign
            text={b.name}
            position={[b.x, 2.7, b.z - 6.04]}
            width={5}
            rotation={Math.PI}
            color={i % 2 ? "#7ce3df" : "#ffd08d"}
          />
        </group>
      ))}
      {/* Lane markings, curbs, and crosswalks establish readable streets instead of a maze. */}
      {[6, 27, 54].map((x) =>
        Array.from({ length: 15 }, (_, i) => (
          <Box
            key={`${x}-${i}`}
            p={[x, 0.025, 3 + i * 3.6]}
            s={[0.09, 0.025, 1.6]}
            color="#c7c5a8"
          />
        )),
      )}
      {[6, 27, 54].map((z) =>
        Array.from({ length: 15 }, (_, i) => (
          <Box
            key={`${z}-${i}`}
            p={[3 + i * 3.6, 0.026, z]}
            s={[1.6, 0.025, 0.09]}
            color="#c7c5a8"
          />
        )),
      )}
      {[9, 30, 51].map((x) =>
        Array.from({ length: 6 }, (_, i) => (
          <Box
            key={`${x}-cross-${i}`}
            p={[x, 0.03, 24 + i * 0.8]}
            s={[2, 0.025, 0.35]}
            color="#acb7b3"
          />
        )),
      )}
      {[0, 57].map((v) => (
        <group key={v}>
          <Box p={[v, 0.8, 28.5]} s={[2.95, 1.6, 60]} color="#465a61" />
          <Box p={[28.5, 0.8, v]} s={[60, 1.6, 2.95]} color="#465a61" />
        </group>
      ))}
      {[
        [-9, 8],
        [-10, 35],
        [12, -12],
        [37, -14],
        [68, 16],
        [70, 42],
        [25, 70],
      ].map(([x, z], i) => (
        <Box
          key={i}
          p={[x, 12 + i, z]}
          s={[8, 24 + i * 2, 9]}
          color="#3e5567"
        />
      ))}
      {[
        [9, 9],
        [30, 9],
        [51, 30],
        [9, 51],
        [30, 51],
      ].map(([x, z], i) => (
        <group key={i}>
          <Box p={[x, 2.5, z]} s={[0.12, 5, 0.12]} color="#162f3d" />
          <Box
            p={[x + 0.5, 5, z]}
            s={[1.3, 0.15, 0.4]}
            color="#ffe3a5"
            glow="#efb65d"
          />
          <mesh position={[x + 0.5, 0.035, z]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[2.8, 24]} />
            <meshBasicMaterial
              color="#e3b869"
              transparent
              opacity={0.07}
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}
      {grid.flatMap((row, r) =>
        row.map(
          (cost, c) =>
            cost === 4 && (
              <group
                key={`debris-${r}-${c}`}
                position={[c * UNIT, 0, r * UNIT]}
              >
                <Box p={[0, 0.03, 0]} s={[2.4, 0.06, 2.4]} color="#685f4d" />
                <Box
                  p={[-0.4, 0.14, 0.35]}
                  s={[0.6, 0.28, 0.4]}
                  color="#84867a"
                  rotation={[0.2, 0.3, 0.1]}
                />
                <Box
                  p={[0.5, 0.1, -0.4]}
                  s={[0.8, 0.2, 0.3]}
                  color="#747c75"
                  rotation={[0, -0.7, 0.1]}
                />
              </group>
            ),
        ),
      )}
      {[9, 18, 39, 48].map((z) => (
        <group key={`barrel-${z}`} position={[0.9, 0, z]}>
          <mesh position={[0, 0.7, 0]} castShadow>
            <cylinderGeometry args={[0.48, 0.48, 1.4, 10]} />
            <meshStandardMaterial color="#9c5745" />
          </mesh>
          <Box p={[0.48, 0.65, 0]} s={[0.02, 0.25, 0.7]} color="#d6b87b" />
        </group>
      ))}
      <Sign
        text="DEADZONE / 07"
        position={[1.52, 2.5, 6]}
        width={5}
        rotation={Math.PI / 2}
      />
      <Sign
        text="EXTRACTION"
        position={[54, 3, 56.9]}
        width={5}
        color="#b8ff79"
      />
    </group>
  );
});
function Supplies() {
  const picked = useGame((s) => s.picked);
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (ref.current)
      ref.current.children.forEach((g, i) => {
        g.position.y = 0.08 + Math.sin(clock.elapsedTime * 2 + i) * 0.05;
      });
  });
  return (
    <group ref={ref}>
      {supplies.map(
        (p, i) =>
          !picked.includes(i) && (
            <group key={i} position={[p[1] * UNIT, 0, p[0] * UNIT]}>
              <Box p={[0, 0.5, 0]} s={[1.15, 1, 0.85]} color="#314f4a" />
              <Box
                p={[0, 1.03, 0]}
                s={[1.25, 0.1, 0.95]}
                color="#bcff88"
                glow="#76b746"
              />
              <Box
                p={[0, 0.5, 0.44]}
                s={[0.55, 0.13, 0.03]}
                color="#cbff9e"
                glow="#7aa34c"
              />
              <Box p={[0, 0.5, 0.44]} s={[0.13, 0.55, 0.03]} color="#cbff9e" />
              <Billboard position={[0, 2.4, 0]}>
                <Sign
                  text={`SUPPLY 0${i + 1}`}
                  position={[0, 0, 0]}
                  width={2.3}
                  color="#b9ff84"
                />
              </Billboard>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
                <ringGeometry args={[1.2, 1.3, 32]} />
                <meshBasicMaterial color="#9eff7c" transparent opacity={0.8} />
              </mesh>
            </group>
          ),
      )}
    </group>
  );
}
function RescueAircraft() {
  const rotor = useRef<THREE.Group>(null); // A lightweight procedural rotor supplies the rescue animation.
  const body = useRef<THREE.Group>(null); // Keep decorative movement outside the navigation grid.
  useFrame(({ clock }) => {
    if (rotor.current) rotor.current.rotation.y = clock.elapsedTime * 22; // Spin only a few meshes, not a physical flight simulation.
    if (body.current)
      body.current.position.y = 3.9 + Math.sin(clock.elapsedTime * 2) * 0.12; // Hover over the extraction pad.
  });
  return (
    <group ref={body}>
      <mesh scale={[1.05, 0.85, 1.9]} castShadow>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial color="#2b4b53" roughness={0.5} />
      </mesh>
      <Box p={[0, 0.15, -1.1]} s={[1.35, 0.65, 0.5]} color="#86bbca" />
      <Box p={[0, 0.15, 2.4]} s={[0.26, 0.3, 3]} color="#31545b" />
      <Box p={[0, 0.6, 3.6]} s={[0.15, 1.2, 0.7]} color="#afc7ba" />
      <Box p={[-0.8, -0.9, 0.1]} s={[0.1, 0.12, 2.8]} color="#1d323c" />
      <Box p={[0.8, -0.9, 0.1]} s={[0.1, 0.12, 2.8]} color="#1d323c" />
      <group ref={rotor} position={[0, 1.15, 0]}>
        <Box p={[0, 0, 0]} s={[6.2, 0.05, 0.2]} color="#263f46" />
        <Box p={[0, 0, 0]} s={[0.2, 0.05, 6.2]} color="#263f46" />
      </group>
    </group>
  );
}
function Extraction() {
  const ready = useGame(
    (s) => s.collected === 3 && s.wave === 3 && !s.zombies.length,
  );
  const color = ready ? "#aaff7c" : "#71cce6";
  return (
    <group position={[evacuation[1] * UNIT, 0, evacuation[0] * UNIT]}>
      {ready && <RescueAircraft />}
      <Box p={[0, 0.025, 0]} s={[4.3, 0.05, 4.3]} color="#284d55" />
      <Box p={[-0.9, 0.06, 0]} s={[0.25, 0.02, 2.1]} color={color} />
      <Box p={[0.9, 0.06, 0]} s={[0.25, 0.02, 2.1]} color={color} />
      <Box p={[0, 0.06, 0]} s={[1.7, 0.02, 0.25]} color={color} />
      <mesh position={[0, 4, 0]}>
        <cylinderGeometry args={[1.9, 1.9, 8, 32, 1, true]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.045}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 0]}>
        <ringGeometry args={[2, 2.15, 48]} />
        <meshBasicMaterial color={color} />
      </mesh>
    </group>
  );
}
function ZombieMesh({ id }: { id: number }) {
  const root = useRef<THREE.Group>(null),
    left = useRef<THREE.Group>(null),
    right = useRef<THREE.Group>(null);
  const bar = useRef<THREE.Mesh>(null);
  const barMate = useRef<THREE.MeshBasicMaterial>(null);
  const body = useRef<THREE.MeshStandardMaterial>(null);
  const dekhaHealth = useRef(60); // jombi-er bar ta slowly kombe, ek sathe naya.
  useFrame(({ clock }, delta) => {
    const s = useGame.getState(),
      z = s.zombies.find((z) => z.id === id);
    if (!z || !root.current) return;
    root.current.position.set(
      z.x,
      Math.sin(clock.elapsedTime * 5 + id) * 0.025,
      z.z,
    );
    const target = z.path[z.step];
    if (target)
      root.current.rotation.y = Math.atan2(
        target[1] * UNIT - z.x,
        target[0] * UNIT - z.z,
      );
    if (left.current && right.current) {
      left.current.rotation.x = Math.sin(clock.elapsedTime * 5 + id) * 0.35;
      right.current.rotation.x = -left.current.rotation.x;
    }
    // Health kome dekha: asol health ta quickly, bar ta ek-tu slow-e chole.
    const asol = Math.max(0, z.health / 60); // 0-1 er moddhe
    dekhaHealth.current += (asol - dekhaHealth.current) * Math.min(1, delta * 9); // smooth koma
    if (bar.current) {
      bar.current.scale.x = Math.max(0.001, dekhaHealth.current); // bar bame theke kome
      bar.current.position.x = -0.41 * (1 - dekhaHealth.current); // center na, left anchor
    }
    if (barMate.current)
      barMate.current.color.set(
        asol < 0.34 ? "#ff3b2f" : asol < 0.67 ? "#ff9b4a" : "#8dff9c",
      ); // kome gale lal, full-e sabuj
    if (body.current)
      body.current.color.set(z.hurt > 0 ? "#ffbf9b" : "#637f68");
    root.current.rotation.x = z.hurt > 0 ? -0.14 * (z.hurt / 0.22) : 0; // guli lagle pichu-e jhukbe (flinch)
  });
  return (
    <group ref={root}>
      <mesh position={[0, 1.3, 0]} castShadow>
        <boxGeometry args={[0.7, 0.85, 0.4]} />
        <meshStandardMaterial color="#637f68" ref={body} />
      </mesh>
      <Box p={[0, 1.85, 0]} s={[0.36, 0.2, 0.32]} color="#83957b" />
      <mesh position={[0, 2.02, 0]} castShadow>
        <sphereGeometry args={[0.3, 6, 5]} />
        <meshStandardMaterial color="#a0b68b" roughness={1} />
      </mesh>
      <Box
        p={[0, 2.04, 0.25]}
        s={[0.36, 0.07, 0.04]}
        color="#ff755f"
        glow="#df332b"
      />
      <Box p={[0, 1.89, 0.25]} s={[0.21, 0.07, 0.03]} color="#33463d" />
      <Box
        p={[-0.44, 1.27, 0.22]}
        s={[0.2, 0.75, 0.22]}
        color="#8ca582"
        rotation={[-0.65, 0, -0.1]}
      />
      <Box
        p={[0.44, 1.27, 0.22]}
        s={[0.2, 0.75, 0.22]}
        color="#8ca582"
        rotation={[-0.8, 0, 0.1]}
      />
      <group position={[0.42, 1.02, 0.72]} rotation={[-0.08, 0, 0]}>
        <Box p={[0, 0, 0]} s={[0.1, 0.12, 0.46]} color="#2a3640" />
        <Box p={[0, 0.03, 0.34]} s={[0.055, 0.055, 0.28]} color="#1a232b" />
        <Box p={[0, 0.08, -0.05]} s={[0.03, 0.08, 0.12]} color="#111922" />
        <Box p={[0, -0.13, -0.05]} s={[0.085, 0.18, 0.11]} color="#3a2e28" />
        <Box p={[0, -0.14, 0.12]} s={[0.075, 0.16, 0.1]} color="#3b2a22" rotation={[0.28, 0, 0]} />
        <Box p={[0, -0.03, -0.2]} s={[0.09, 0.1, 0.08]} color="#465a57" />
      </group>
      <group ref={left} position={[-0.2, 0.85, 0]}>
        <Box p={[0, -0.39, 0]} s={[0.26, 0.8, 0.28]} color="#344552" />
        <Box p={[0, -0.8, 0.1]} s={[0.3, 0.15, 0.45]} color="#172b34" />
      </group>
      <group ref={right} position={[0.2, 0.85, 0]}>
        <Box p={[0, -0.39, 0]} s={[0.26, 0.8, 0.28]} color="#344552" />
        <Box p={[0, -0.8, 0.1]} s={[0.3, 0.15, 0.45]} color="#172b34" />
      </group>
      <Billboard position={[0, 2.65, 0]}>
        <Box p={[0, 0, 0]} s={[0.85, 0.075, 0.01]} color="#253843" />
        <mesh ref={bar} position={[0, 0, 0.01]}>
          <planeGeometry args={[0.82, 0.045]} />
          <meshBasicMaterial ref={barMate} color="#8dff9c" />
        </mesh>
      </Billboard>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
        <circleGeometry args={[0.48, 16]} />
        <meshBasicMaterial color="#0b1720" transparent opacity={0.35} />
      </mesh>
    </group>
  );
}
function Weapon() {
  const group = useRef<THREE.Group>(null),
    rifle = useRef<THREE.Group>(null),
    flash = useRef<THREE.Group>(null);
  const isAk = useGame((s) => s.weapon === "ak47" || s.wave >= 3);
  useFrame(({ camera, clock }) => {
    const s = useGame.getState();
    if (!group.current || !rifle.current || !flash.current) return;
    group.current.position.copy(camera.position);
    group.current.quaternion.copy(camera.quaternion);
    const ak = s.weapon === "ak47" || s.wave >= 3;
    rifle.current.position.set(
      0.3 + Math.sin(clock.elapsedTime * 1.5) * 0.004,
      -0.3 - Math.sin(s.distance * 2) * 0.01,
      -0.6 + s.recoil * (ak ? 0.06 : 0.08),
    );
    rifle.current.rotation.z = s.reloading
      ? -0.6 * Math.sin((s.reloading / 1.25) * Math.PI)
      : 0;
    flash.current.visible = s.recoil > (ak ? 0.55 : 0.75);
    flash.current.rotation.z = clock.elapsedTime * 70;
  });
  return (
    <group ref={group}>
      <group ref={rifle} scale={0.78}>
        {isAk ? (
          <>
            <Box p={[0, -0.01, 0.02]} s={[0.17, 0.17, 0.62]} color="#3a2f26" />
            <Box p={[0, 0.07, -0.08]} s={[0.12, 0.06, 0.52]} color="#2a2a2a" />
            <Box p={[0, 0.03, -0.58]} s={[0.055, 0.055, 0.55]} color="#2b2b2b" />
            <Box p={[0, 0.03, -0.88]} s={[0.075, 0.075, 0.1]} color="#4a3a2f" />
            <Box p={[0, -0.16, 0.1]} s={[0.09, 0.28, 0.16]} color="#5a3f2a" rotation={[0.32, 0, 0]} />
            <Box p={[0, -0.11, -0.24]} s={[0.1, 0.18, 0.12]} color="#6b4a2f" />
            <Box p={[0, 0.13, -0.05]} s={[0.03, 0.1, 0.16]} color="#1f1f1f" />
            <Box p={[0, 0.16, -0.28]} s={[0.035, 0.06, 0.04]} color="#111" />
            <Box p={[0, 0.16, 0.14]} s={[0.05, 0.06, 0.03]} color="#222" />
            <Box p={[0.05, -0.22, 0.35]} s={[0.13, 0.16, 0.42]} color="#6a4a2e" rotation={[-0.2, -0.08, 0]} />
            <Box p={[-0.1, -0.12, -0.22]} s={[0.1, 0.12, 0.28]} color="#6a4a2e" rotation={[0, 0.5, -0.2]} />
            <group ref={flash} position={[0, 0.03, -0.95]}>
              <mesh>
                <octahedronGeometry args={[0.13]} />
                <meshBasicMaterial color="#ffe38a" toneMapped={false} />
              </mesh>
              <pointLight color="#ffb85a" intensity={2.4} distance={4.5} />
            </group>
          </>
        ) : (
          <>
            <Box p={[0, 0, 0]} s={[0.16, 0.16, 0.55]} color="#182d39" />
            <Box p={[0, 0.06, -0.04]} s={[0.19, 0.07, 0.4]} color="#587180" />
            <Box p={[0, -0.13, 0.03]} s={[0.1, 0.24, 0.13]} color="#253b46" rotation={[0.15, 0, 0]} />
            <Box p={[0, -0.13, -0.17]} s={[0.1, 0.18, 0.14]} color="#6b7e81" />
            <Box p={[0, 0.035, -0.42]} s={[0.065, 0.07, 0.4]} color="#182730" />
            <Box p={[0, 0.13, -0.25]} s={[0.04, 0.1, 0.04]} color="#77f9cf" />
            <Box p={[0, 0.14, 0.12]} s={[0.08, 0.07, 0.04]} color="#182730" />
            <Box p={[0.04, -0.19, 0.18]} s={[0.13, 0.15, 0.35]} color="#475c5a" rotation={[-0.3, -0.1, 0]} />
            <Box p={[-0.12, -0.13, -0.22]} s={[0.12, 0.13, 0.3]} color="#465a57" rotation={[0, 0.6, -0.3]} />
            <Box p={[0.05, -0.28, 0.35]} s={[0.14, 0.18, 0.5]} color="#73877c" rotation={[-0.3, -0.1, 0]} />
            <group ref={flash} position={[0, 0.035, -0.64]}>
              <mesh>
                <octahedronGeometry args={[0.12]} />
                <meshBasicMaterial color="#fff2a2" toneMapped={false} />
              </mesh>
              <pointLight color="#ffca74" intensity={2} distance={4} />
            </group>
          </>
        )}
      </group>
    </group>
  );
}
export default function World({ preview = false }: { preview?: boolean }) {
  const zombies = useGame((s) => s.zombies),
    showPaths = useGame((s) => s.showPaths),
    playerPath = useGame((s) => s.playerPath),
    tracer = useGame((s) => s.tracer),
    enemyTracer = useGame((s) => s.enemyTracer);
  return (
    <GraphicsBoundary>
      <Canvas
        id="game-canvas"
        shadows
        dpr={[1, 1.5]}
        camera={{
          position: preview ? [68, 46, 77] : [6, 1.7, 6],
          fov: 72,
          near: 0.05,
          far: 180,
        }}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.15,
        }}
        onCreated={({ camera }) => {
          if (preview) camera.lookAt(15, 0, 25);
        }}
      >
        <color attach="background" args={["#566c7a"]} />
        <fog attach="fog" args={["#66717b", 48, 135]} />
        <Sky sunPosition={[-60, 9, -80]} turbidity={8} rayleigh={1.2} />
        <hemisphereLight args={["#c4e4ff", "#6e7b68", 2.3]} />
        <directionalLight
          position={[-25, 45, -20]}
          intensity={2.8}
          color="#ffd7a3"
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-camera-left={-65}
          shadow-camera-right={65}
          shadow-camera-top={65}
          shadow-camera-bottom={-65}
          shadow-bias={-0.002}
        />
        <City />
        <Supplies />
        <Extraction />
        {!preview && (
          <>
            <GameController />
            <CombatEffects />
            <Weapon />
            {zombies.map((z) => (
              <ZombieMesh key={z.id} id={z.id} />
            ))}
            {showPaths && playerPath.length > 1 && (
              <Line
                points={playerPath.map((p) => [p[1] * UNIT, 0.12, p[0] * UNIT])}
                color="#b8ff79"
                lineWidth={2}
                transparent
                opacity={0.9}
              />
            )}
            {showPaths &&
              zombies.map(
                (z) =>
                  z.path.length > 1 && (
                    <Line
                      key={z.id}
                      points={z.path.map((p) => [
                        p[1] * UNIT,
                        0.08,
                        p[0] * UNIT,
                      ])}
                      color="#6affe2"
                      lineWidth={1}
                      transparent
                      opacity={0.65}
                    />
                  ),
              )}
            {tracer && (
              <Line
                points={[tracer.from as V3, tracer.to as V3]}
                color="#fff4b3"
                lineWidth={2}
              />
            )}
            {enemyTracer && (
              <Line
                points={[enemyTracer.from as V3, enemyTracer.to as V3]}
                color="#ff6b5e"
                lineWidth={2}
              />
            )}
          </>
        )}
      </Canvas>
    </GraphicsBoundary>
  );
}
