import { Canvas } from '@react-three/fiber';
import { OrbitControls, Environment, ContactShadows } from '@react-three/drei';
import { PhysicalObject } from './Objects';

function TestingPlatform() {
  return (
    <group position={[0, -0.5, 0]}>
      {/* Platform */}
      <mesh receiveShadow position={[0, -0.25, 0]}>
        <cylinderGeometry args={[1.5, 1.5, 0.5, 32]} />
        <meshStandardMaterial color="#2a2a35" roughness={0.8} />
      </mesh>
      
      {/* Floor */}
      <mesh receiveShadow position={[0, -5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[100, 100]} />
        <meshStandardMaterial color="#111116" roughness={1} />
      </mesh>
    </group>
  );
}

export function Experience() {
  return (
    <Canvas shadows camera={{ position: [0, 4, 10], fov: 45 }}>
      <color attach="background" args={['#16171d']} />
      
      <ambientLight intensity={0.4} />
      <directionalLight 
        castShadow 
        position={[5, 10, 5]} 
        intensity={1.5} 
        shadow-mapSize-width={1024} 
        shadow-mapSize-height={1024} 
      />
      <Environment preset="city" />

      <TestingPlatform />
      <PhysicalObject />

      <ContactShadows position={[0, -0.24, 0]} opacity={0.6} scale={10} blur={2} far={4} />
      
      {/* Allow zooming and panning, but not when user interacts via gestures natively? 
          OrbitControls runs separately from hand gestures. So the user can move the camera with the mouse.
      */}
      <OrbitControls makeDefault minPolarAngle={0} maxPolarAngle={Math.PI / 2 + 0.1} />
    </Canvas>
  );
}
