import { useRef, useState, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { useStore, type ShapeType } from '../store';
import { MATERIALS, analyzeStructure, getShapeGeometry } from '../lib/PhysicsEngine';
import type { MaterialKey } from '../lib/PhysicsEngine';
import * as THREE from 'three';
import { Line, Html } from '@react-three/drei';

/** Get material visual properties for the selected material */
function getMaterialProps(matKey: MaterialKey) {
  const m = MATERIALS[matKey];
  return { color: m.color, metalness: m.metalness, roughness: m.roughness };
}

// ── Physics Visualization (COM line, force arrow, base indicator) ────────────
function PhysicsVisualization({ shape, objectPos, objectRot, appliedForce, analysis, material }: {
  shape: ShapeType;
  objectPos: THREE.Vector3;
  objectRot: THREE.Euler;
  appliedForce: number;
  analysis: any;
  material: MaterialKey;
}) {
  const geo = getShapeGeometry(shape);
  const comHeight = geo.comHeight;
  const halfHeight = geo.height / 2;
  const baseWidth = Math.sqrt(geo.baseArea);

  // Object tilt angle in degrees
  const tiltAngle = Math.sqrt(objectRot.x * objectRot.x + objectRot.z * objectRot.z);
  const tiltDegrees = (tiltAngle * 180 / Math.PI);

  // Stability color
  const stabilityColor = analysis
    ? analysis.stabilityScore > 65 ? '#33ffaa' : analysis.stabilityScore > 40 ? '#ffaa33' : '#ff4444'
    : '#33ffaa';

  const forceScale = Math.min(2, appliedForce / 100000); // Scale arrow to max 2 units

  return (
    <group position={[objectPos.x, objectPos.y, objectPos.z]}>
      {/* ── Center of Gravity (COM) dot ── */}
      <mesh position={[0, comHeight - halfHeight, 0]}>
        <sphereGeometry args={[0.08, 16, 16]} />
        <meshBasicMaterial color="#ffcc00" />
      </mesh>

      {/* ── COM vertical line (gravity direction) ── */}
      <Line
        points={[
          [0, halfHeight + 0.5, 0],
          [0, -halfHeight - 0.3, 0],
        ]}
        color="#ffcc00"
        lineWidth={1.5}
        dashed
        dashSize={0.15}
        gapSize={0.1}
      />

      {/* ── COM label ── */}
      <Html position={[0.2, comHeight - halfHeight, 0]} style={{ pointerEvents: 'none' }}>
        <div style={{
          color: '#ffcc00', fontSize: '10px', fontFamily: 'monospace',
          background: '#00000088', padding: '2px 6px', borderRadius: '4px',
          whiteSpace: 'nowrap',
        }}>
          CoG ↕ {comHeight.toFixed(1)}m
        </div>
      </Html>

      {/* ── Base support circle ── */}
      <mesh position={[0, -halfHeight, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[baseWidth / 2 - 0.03, baseWidth / 2, 32]} />
        <meshBasicMaterial color={stabilityColor} transparent opacity={0.6} side={THREE.DoubleSide} />
      </mesh>

      {/* ── Force arrow (when force is applied) ── */}
      {appliedForce > 0 && (
        <group>
          {/* Arrow shaft */}
          <Line
            points={[
              [0, halfHeight + 0.5 + forceScale, 0],
              [0, halfHeight + 0.5, 0],
            ]}
            color="#ff4444"
            lineWidth={3}
          />
          {/* Arrow head */}
          <mesh position={[0, halfHeight + 0.45, 0]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.1, 0.2, 8]} />
            <meshBasicMaterial color="#ff4444" />
          </mesh>
          {/* Force label */}
          <Html position={[0.3, halfHeight + 0.5 + forceScale / 2, 0]} style={{ pointerEvents: 'none' }}>
            <div style={{
              color: '#ff4444', fontSize: '10px', fontFamily: 'monospace',
              background: '#00000088', padding: '2px 6px', borderRadius: '4px',
              whiteSpace: 'nowrap',
            }}>
              F = {appliedForce >= 1000 ? `${(appliedForce / 1000).toFixed(0)} kN` : `${appliedForce} N`}
            </div>
          </Html>
        </group>
      )}

      {/* ── Tilt indicator (when object is rotated) ── */}
      {tiltDegrees > 2 && (
        <Html position={[baseWidth / 2 + 0.3, 0, 0]} style={{ pointerEvents: 'none' }}>
          <div style={{
            color: tiltDegrees > 15 ? '#ff4444' : '#ffaa33',
            fontSize: '10px', fontFamily: 'monospace',
            background: '#00000088', padding: '2px 6px', borderRadius: '4px',
            whiteSpace: 'nowrap',
          }}>
            Tilt: {tiltDegrees.toFixed(1)}°
          </div>
        </Html>
      )}

      {/* ── Weight label at base ── */}
      {analysis && (
        <Html position={[-baseWidth / 2 - 0.3, -halfHeight, 0]} style={{ pointerEvents: 'none' }}>
          <div style={{
            color: '#aaaacc', fontSize: '9px', fontFamily: 'monospace',
            background: '#00000088', padding: '2px 6px', borderRadius: '4px',
            whiteSpace: 'nowrap',
          }}>
            W = {analysis.weight >= 1000 ? `${(analysis.weight / 1000).toFixed(1)} kN` : `${analysis.weight} N`}
          </div>
        </Html>
      )}
    </group>
  );
}


export function PhysicalObject() {
  const meshRef = useRef<THREE.Group>(null);
  const materialRef1 = useRef<THREE.MeshStandardMaterial>(null);
  const materialRef2 = useRef<THREE.MeshStandardMaterial>(null);
  const materialRef3 = useRef<THREE.MeshStandardMaterial>(null);
  const materialRef4 = useRef<THREE.MeshStandardMaterial>(null);

  const {
    gesture, handPosition, handRotation, shape, material,
    updatePhysics, appliedForce, selectedTime, setAnalysis, analysis,
  } = useStore();
  const [isGrabbed, setIsGrabbed] = useState(false);
  const [velocity, setVelocity] = useState(0);

  const targetScale = useRef(new THREE.Vector3(1, 1, 1));
  const currentPos = useRef(new THREE.Vector3(0, 1, 0));
  const currentRot = useRef(new THREE.Euler(0, 0, 0));
  const isFalling = useRef(false);
  const lastAnalysisTime = useRef(0);

  // Delta rotation tracking: store hand rotation at grab start
  const grabStartHandRot = useRef(new THREE.Euler(0, 0, 0));
  const grabStartObjRot = useRef(new THREE.Euler(0, 0, 0));
  const wasGrabbed = useRef(false);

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
      currentRot.current.set(0, 0, 0);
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
      // ── First frame of grab: capture starting rotations ─────────────
      if (!wasGrabbed.current) {
        grabStartHandRot.current.copy(handRotation);
        grabStartObjRot.current.copy(meshRef.current.rotation);
        wasGrabbed.current = true;
      }

      // Follow hand position
      currentPos.current.lerp(handPosition, 15 * delta);
      meshRef.current.position.copy(currentPos.current);

      // ── Full 3D rotation using DELTA from grab start ──────────────
      // Only the CHANGE in hand rotation since grab is applied
      // This prevents the initial flip — object keeps its orientation
      const deltaRotX = handRotation.x - grabStartHandRot.current.x;
      const deltaRotY = handRotation.y - grabStartHandRot.current.y;
      const deltaRotZ = handRotation.z - grabStartHandRot.current.z;

      const targetRotX = grabStartObjRot.current.x + deltaRotX;
      const targetRotY = grabStartObjRot.current.y + deltaRotY;
      const targetRotZ = grabStartObjRot.current.z + deltaRotZ;

      meshRef.current.rotation.x += (targetRotX - meshRef.current.rotation.x) * 5 * delta;
      meshRef.current.rotation.y += (targetRotY - meshRef.current.rotation.y) * 5 * delta;
      meshRef.current.rotation.z += (targetRotZ - meshRef.current.rotation.z) * 5 * delta;

      currentRot.current.copy(meshRef.current.rotation);

      isFalling.current = false;
      setVelocity(0);
      updatePhysics(0, true, null);
      targetScale.current.set(1, 1, 1);

    } else {
      // Reset grab tracking
      wasGrabbed.current = false;

      if (!isGrabbed && timeSinceChange > 500) {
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
      } // end timeSinceChange > 500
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
    if (materialRef4.current) {
      materialRef4.current.color.copy(color);
      materialRef4.current.metalness = mat.metalness;
      materialRef4.current.roughness = mat.roughness;
    }
  });

  return (
    <>
    {/* ── Physics Visualization Overlay ── */}
    <PhysicsVisualization
      shape={shape}
      objectPos={currentPos.current}
      objectRot={currentRot.current}
      appliedForce={appliedForce}
      analysis={analysis}
      material={material}
    />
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
      {shape === 'House' && (
        <group scale={[0.6, 0.6, 0.6]}>
          {/* Main body / walls: 4m wide × 3m deep × 3m tall */}
          <mesh position={[0, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={[4, 3, 3]} />
            <meshStandardMaterial ref={materialRef1} roughness={0.7} metalness={0.05} />
          </mesh>

          {/* Triangular roof: cone with 4 sides to make a ridge shape */}
          <mesh position={[0, 2.25, 0]} rotation={[0, Math.PI / 4, 0]} castShadow receiveShadow>
            <coneGeometry args={[2.9, 1.5, 4]} />
            <meshStandardMaterial ref={materialRef2} color={0xcc4422} roughness={0.8} metalness={0.05} />
          </mesh>

          {/* Front door */}
          <mesh position={[0, -0.7, 1.52]} castShadow>
            <boxGeometry args={[0.8, 1.6, 0.06]} />
            <meshStandardMaterial color={0x5c3a1e} roughness={0.9} metalness={0.0} />
          </mesh>

          {/* Door knob */}
          <mesh position={[0.25, -0.7, 1.56]}>
            <sphereGeometry args={[0.06, 8, 8]} />
            <meshStandardMaterial color={0xddaa44} metalness={0.8} roughness={0.2} />
          </mesh>

          {/* Window left */}
          <mesh position={[-1.2, 0.3, 1.52]} castShadow>
            <boxGeometry args={[0.7, 0.7, 0.06]} />
            <meshStandardMaterial color={0x88ccee} roughness={0.1} metalness={0.3} opacity={0.6} transparent />
          </mesh>

          {/* Window right */}
          <mesh position={[1.2, 0.3, 1.52]} castShadow>
            <boxGeometry args={[0.7, 0.7, 0.06]} />
            <meshStandardMaterial color={0x88ccee} roughness={0.1} metalness={0.3} opacity={0.6} transparent />
          </mesh>

          {/* Window cross bars - left */}
          <mesh position={[-1.2, 0.3, 1.56]}>
            <boxGeometry args={[0.7, 0.04, 0.02]} />
            <meshStandardMaterial color={0xffffff} roughness={0.5} />
          </mesh>
          <mesh position={[-1.2, 0.3, 1.56]}>
            <boxGeometry args={[0.04, 0.7, 0.02]} />
            <meshStandardMaterial color={0xffffff} roughness={0.5} />
          </mesh>

          {/* Window cross bars - right */}
          <mesh position={[1.2, 0.3, 1.56]}>
            <boxGeometry args={[0.7, 0.04, 0.02]} />
            <meshStandardMaterial color={0xffffff} roughness={0.5} />
          </mesh>
          <mesh position={[1.2, 0.3, 1.56]}>
            <boxGeometry args={[0.04, 0.7, 0.02]} />
            <meshStandardMaterial color={0xffffff} roughness={0.5} />
          </mesh>

          {/* Chimney */}
          <mesh position={[1.3, 2.7, -0.5]} castShadow>
            <boxGeometry args={[0.45, 1.4, 0.45]} />
            <meshStandardMaterial ref={materialRef3} color={0x994433} roughness={0.85} metalness={0.05} />
          </mesh>
        </group>
      )}
    </group>
    </>
  );
}
