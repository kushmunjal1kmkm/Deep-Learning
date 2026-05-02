import { Canvas } from '@react-three/fiber';
import { OrbitControls, Environment, ContactShadows, Text } from '@react-three/drei';
import { StructureGroup } from './StructureScene';
import { useStore } from '../store';
import { STRUCTURES } from '../lib/structures';

function Ground() {
  return (
    <group>
      {/* Grid floor */}
      <gridHelper args={[30, 30, '#333366', '#1a1a2e']} position={[0, 0, 0]} />
      <mesh receiveShadow position={[0, -0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[30, 30]} />
        <meshStandardMaterial color="#0c0c18" roughness={1} />
      </mesh>
    </group>
  );
}

function StructureLabel({ text, position }: { text: string; position: [number, number, number] }) {
  return (
    <Text
      position={position}
      fontSize={0.35}
      color="#aaaacc"
      anchorX="center"
      anchorY="bottom"
      font="https://fonts.gstatic.com/s/outfit/v11/QGYyz_MVcBeNP4NjuGObqx1XmO1I4TC1C4G-EiAou6Y.woff2"
    >
      {text}
    </Text>
  );
}

export function Experience() {
  const { mode, activeStructure, compareA, compareB } = useStore();

  return (
    <Canvas shadows camera={{ position: [0, 5, 14], fov: 45 }}>
      <color attach="background" args={['#0d0d16']} />

      <ambientLight intensity={0.35} />
      <directionalLight
        castShadow
        position={[6, 12, 6]}
        intensity={1.4}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
      />
      <directionalLight position={[-5, 4, -6]} intensity={0.3} color="#4040ff" />
      <Environment preset="city" />

      <Ground />

      {mode === 'explore' && (
        <StructureGroup structureKey={activeStructure} interactive />
      )}

      {mode === 'compare' && (
        <>
          <StructureGroup structureKey={compareA} offsetX={-5} />
          <StructureLabel
            text={STRUCTURES[compareA]?.shortLabel ?? 'A'}
            position={[-5, -0.3, 3]}
          />
          <StructureGroup structureKey={compareB} offsetX={5} />
          <StructureLabel
            text={STRUCTURES[compareB]?.shortLabel ?? 'B'}
            position={[5, -0.3, 3]}
          />
        </>
      )}

      <ContactShadows position={[0, 0.01, 0]} opacity={0.5} scale={20} blur={2.5} far={6} />
      <OrbitControls makeDefault minPolarAngle={0.1} maxPolarAngle={Math.PI / 2 + 0.05} />
    </Canvas>
  );
}
