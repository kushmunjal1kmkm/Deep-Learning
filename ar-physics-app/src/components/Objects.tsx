import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useStore, type ShapeType } from '../store';
import { MATERIALS, analyzeStructure } from '../lib/PhysicsEngine';
import type { MaterialKey } from '../lib/PhysicsEngine';
import * as THREE from 'three';

/** Get material visual properties for the selected material */
function getMaterialProps(matKey: MaterialKey) {
  const m = MATERIALS[matKey];
  return { color: m.color, metalness: m.metalness, roughness: m.roughness };
}

export function PhysicalObject() {
  const meshRef = useRef<THREE.Group>(null);
  const materialRef1 = useRef<THREE.MeshStandardMaterial>(null);
  const materialRef2 = useRef<THREE.MeshStandardMaterial>(null);
  const materialRef3 = useRef<THREE.MeshStandardMaterial>(null);

  const {
    gesture, handPosition, handRotation, shape, material,
    updatePhysics, appliedForce, selectedTime, setAnalysis,
  } = useStore();
  const [isGrabbed, setIsGrabbed] = useState(false);
  const [velocity, setVelocity] = useState(0);

  const targetScale = useRef(new THREE.Vector3(1, 1, 1));
  const currentPos = useRef(new THREE.Vector3(0, 1, 0));
  const isFalling = useRef(false);
  const lastAnalysisTime = useRef(0);

  // Material-aware colors
  const mat = MATERIALS[material];
  const baseColor = new THREE.Color(mat.color);
  const dangerColor = new THREE.Color(0xFF0044);
  const grabColor = new THREE.Color(0x33ffaa);

  useFrame((_, delta) => {
    if (!meshRef.current) return;

    const timeSinceChange = Date.now() - selectedTime;
    if (timeSinceChange < 500 && !isGrabbed) {
      currentPos.current.lerp(new THREE.Vector3(0, 1, 0), 0.1);
      meshRef.current.position.copy(currentPos.current);
      meshRef.current.rotation.set(0, 0, 0);
      isFalling.current = false;
      targetScale.current.set(1, 1, 1);
    }

    let nextGrabbed = isGrabbed;

    // ── Gesture-driven object behavior ────────────────────────────────────
    if (gesture === 'Grab') {
      const dist = currentPos.current.distanceTo(handPosition);
      if (dist < 3 || isGrabbed) {
        nextGrabbed = true;
      }
    } else if (gesture === 'Release') {
      nextGrabbed = false;
    }

    setIsGrabbed(nextGrabbed);

    let currentStress = 0;
    let stable = true;
    let alertMsg: string | null = null;

    if (nextGrabbed) {
      // Follow hand
      currentPos.current.lerp(handPosition, 15 * delta);
      meshRef.current.position.copy(currentPos.current);

      const currentRot = new THREE.Quaternion().setFromEuler(meshRef.current.rotation);
      const targetRot = new THREE.Quaternion().setFromEuler(handRotation);
      currentRot.slerp(targetRot, 10 * delta);
      meshRef.current.rotation.setFromQuaternion(currentRot);

      isFalling.current = false;
      setVelocity(0);
      updatePhysics(0, true, null);
      targetScale.current.set(1, 1, 1);

    } else if (!isGrabbed && timeSinceChange > 500) {
      // Physics simulation
      const distanceFromCenter = Math.sqrt(
        Math.pow(currentPos.current.x, 2) + Math.pow(currentPos.current.z, 2)
      );

      // ── Structural analysis (run every 200ms for performance) ──────────
      const now = Date.now();
      if (now - lastAnalysisTime.current > 200) {
        lastAnalysisTime.current = now;
        const result = analyzeStructure(shape, mat, appliedForce, distanceFromCenter);
        setAnalysis(result);

        currentStress = result.totalStress;
        stable = result.stabilityScore > 30;

        // Use analysis results for alerts
        if (result.status === 'DANGER') {
          alertMsg = result.statusMessage;
        } else if (result.status === 'WARNING') {
          alertMsg = result.statusMessage;
        }
      }

      // ── Stability check (object tips off platform) ─────────────────────
      if (currentPos.current.y > 0 && currentPos.current.y < 3 && !isFalling.current) {
        if (distanceFromCenter > 1.5) {
          stable = false;
          alertMsg = 'Stability Warning: Center of mass outside base!';
          isFalling.current = true;
        }
      }

      if (isFalling.current) {
        stable = false;
        setVelocity(v => v + 9.8 * delta);
        currentPos.current.y -= velocity * delta;
        meshRef.current.rotation.x += velocity * delta;
        meshRef.current.rotation.z += velocity * delta;
        if (currentPos.current.y < -5) {
          currentPos.current.y = -5;
          setVelocity(0);
        }
      } else {
        if (currentPos.current.y > 1) {
          currentPos.current.y -= 5 * delta;
          if (currentPos.current.y < 1) currentPos.current.y = 1;
        }

        // ── Deformation visualization based on real stress analysis ──────
        if (appliedForce > 0 && currentStress > 0) {
          // Strain ε = σ / E  (stress / Young's modulus)
          // Visual squeeze is exaggerated for visibility (×5)
          const strain = (currentStress / (mat.youngsModulus * 1000)) * 5;
          const squeeze = Math.min(0.5, strain);
          targetScale.current.set(1 + squeeze / 2, 1 - squeeze, 1 + squeeze / 2);
        } else {
          targetScale.current.set(1, 1, 1);
        }
      }

      updatePhysics(currentStress, stable, alertMsg);
      meshRef.current.position.copy(currentPos.current);
    }

    // ── Rotate gesture: spin the object ──────────────────────────────────
    if (gesture === 'Rotate') {
      meshRef.current.rotation.y += 3 * delta;
    }

    // ── Scale gesture: make the object grow ───────────────────────────────
    if (gesture === 'Scale') {
      targetScale.current.set(1.6, 1.6, 1.6);
    }

    meshRef.current.scale.lerp(targetScale.current, 10 * delta);

    // ── Color feedback (material-aware) ──────────────────────────────────
    let color: THREE.Color;
    if (nextGrabbed) {
      color = grabColor.clone();
    } else if (gesture === 'Rotate') {
      color = new THREE.Color(0x44aaff);
    } else if (gesture === 'Scale') {
      color = new THREE.Color(0xffaa33);
    } else {
      // Lerp from material base color to danger red based on stress ratio
      const stressRatio = mat.yieldStrength > 0 ? currentStress / mat.yieldStrength : 0;
      color = baseColor.clone().lerp(dangerColor, Math.min(1, stressRatio));
    }
    if (materialRef1.current) {
      materialRef1.current.color.copy(color);
      materialRef1.current.metalness = mat.metalness;
      materialRef1.current.roughness = mat.roughness;
    }
    if (materialRef2.current) {
      materialRef2.current.color.copy(color);
      materialRef2.current.metalness = mat.metalness;
      materialRef2.current.roughness = mat.roughness;
    }
    if (materialRef3.current) {
      materialRef3.current.color.copy(color);
      materialRef3.current.metalness = mat.metalness;
      materialRef3.current.roughness = mat.roughness;
    }
  });

  return (
    <group ref={meshRef}>
      {shape === 'Cube' && (
        <mesh castShadow receiveShadow>
          <boxGeometry args={[2, 2, 2]} />
          <meshStandardMaterial ref={materialRef1} roughness={0.3} metalness={0.4} />
        </mesh>
      )}
      {shape === 'Sphere' && (
        <mesh castShadow receiveShadow>
          <sphereGeometry args={[1.2, 32, 32]} />
          <meshStandardMaterial ref={materialRef1} roughness={0.2} metalness={0.5} />
        </mesh>
      )}
      {shape === 'Cylinder' && (
        <mesh castShadow receiveShadow>
          <cylinderGeometry args={[1, 1, 2.5, 32]} />
          <meshStandardMaterial ref={materialRef1} roughness={0.3} metalness={0.3} />
        </mesh>
      )}
      {shape === 'Table' && (
        <group>
          <mesh position={[0, 1, 0]} castShadow receiveShadow>
            <boxGeometry args={[3, 0.2, 3]} />
            <meshStandardMaterial ref={materialRef1} roughness={0.3} />
          </mesh>
          <mesh position={[0, -1, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.3, 0.3, 2]} />
            <meshStandardMaterial ref={materialRef2} roughness={0.3} />
          </mesh>
        </group>
      )}
      {shape === 'Dumbbell' && (
        <group>
          <mesh position={[-1.5, 0, 0]} castShadow receiveShadow>
            <sphereGeometry args={[0.8, 16, 16]} />
            <meshStandardMaterial ref={materialRef1} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
            <cylinderGeometry args={[0.2, 0.2, 3]} />
            <meshStandardMaterial ref={materialRef2} roughness={0.3} />
          </mesh>
          <mesh position={[1.5, 0, 0]} castShadow receiveShadow>
            <sphereGeometry args={[0.8, 16, 16]} />
            <meshStandardMaterial ref={materialRef3} roughness={0.3} />
          </mesh>
        </group>
      )}
    </group>
  );
}
