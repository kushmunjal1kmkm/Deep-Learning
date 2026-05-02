/**
 * StructureScene — renders predefined structural models in the 3D scene.
 * Supports gesture-driven interaction (grab, rotate, scale) and stress heatmap colouring.
 */

import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useStore } from '../store';
import { STRUCTURES } from '../lib/structures';

/* ── stress → colour ramp (green → yellow → red) ────────────────────────── */
function stressColor(risk: number): THREE.Color {
  const r = Math.min(1, risk * 2);
  const g = Math.min(1, 2 - risk * 2);
  return new THREE.Color(r, g, 0.1);
}

/* ── Single element mesh ─────────────────────────────────────────────────── */
function ElementMesh({
  type,
  scale,
  position,
  color,
  stressRisk,
  showStress,
}: {
  type: string;
  scale: [number, number, number];
  position: [number, number, number];
  color: string;
  stressRisk: number;
  showStress: boolean;
}) {
  const matRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame(() => {
    if (!matRef.current) return;
    const target = showStress ? stressColor(stressRisk) : new THREE.Color(color);
    matRef.current.color.lerp(target, 0.08);
  });

  return (
    <mesh castShadow receiveShadow position={position}>
      {type === 'box' && <boxGeometry args={scale} />}
      {type === 'cylinder' && (
        <cylinderGeometry args={[scale[0] * 0.5, scale[0] * 0.5, scale[1], 32]} />
      )}
      {type === 'sphere' && <sphereGeometry args={[scale[0] * 0.5, 24, 24]} />}
      <meshStandardMaterial ref={matRef} color={color} roughness={0.35} metalness={0.3} />
    </mesh>
  );
}

/* ── Full structure group (gesture-interactive) ──────────────────────────── */
export function StructureGroup({
  structureKey,
  offsetX = 0,
  interactive = false,
}: {
  structureKey: string;
  offsetX?: number;
  interactive?: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const grabbed = useRef(false);
  const { gesture, handPosition, handRotation, stressHeatmap, physicsResult } = useStore();

  useFrame((_, dt) => {
    if (!groupRef.current || !interactive) return;

    if (gesture === 'Grab') {
      grabbed.current = true;
    } else if (gesture === 'Release') {
      grabbed.current = false;
    }

    if (grabbed.current) {
      groupRef.current.position.lerp(
        new THREE.Vector3(handPosition.x, handPosition.y, handPosition.z),
        12 * dt,
      );
      const q = new THREE.Quaternion().setFromEuler(handRotation);
      groupRef.current.quaternion.slerp(q, 8 * dt);
    }

    if (gesture === 'Rotate' && !grabbed.current) {
      groupRef.current.rotation.y += 2.5 * dt;
    }

    if (gesture === 'Scale') {
      const s = groupRef.current.scale.x;
      const next = Math.min(2.5, s + 0.8 * dt);
      groupRef.current.scale.setScalar(next);
    } else if (!grabbed.current) {
      groupRef.current.scale.lerp(new THREE.Vector3(1, 1, 1), 3 * dt);
    }
  });

  const def = STRUCTURES[structureKey];
  if (!def) return null;

  return (
    <group ref={groupRef} position={[offsetX, 0, 0]}>
      {def.elements.map((el, i) => (
        <ElementMesh
          key={i}
          type={el.type}
          scale={el.scale}
          position={el.position}
          color={def.accent}
          stressRisk={physicsResult?.elementResults?.[i]?.stressRiskScore ?? 0}
          showStress={stressHeatmap}
        />
      ))}
    </group>
  );
}
