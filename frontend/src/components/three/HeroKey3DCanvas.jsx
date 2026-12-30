import React, { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float } from '@react-three/drei';

function FloatingVaultKey({ paused = false }) {
  const groupRef = useRef(null);

  useFrame((state, delta) => {
    if (paused || !groupRef.current) return;
    const dt = Math.min(delta, 0.05);
    groupRef.current.rotation.y += dt * 0.75;
    groupRef.current.rotation.z = Math.sin(state.clock.elapsedTime * 1.1) * 0.14;
  });

  return (
    <group>
      <ambientLight intensity={0.7} />
      <pointLight position={[2, 2, 2.5]} intensity={2.4} color="#2EE59D" />
      <pointLight position={[-2, -1.5, 2]} intensity={1.3} color="#38BDF8" />
      <Float speed={paused ? 0 : 1.8} rotationIntensity={0.25} floatIntensity={0.35}>
        <group ref={groupRef} scale={0.92}>
          {/* Key bow (outer emerald torus) */}
          <mesh position={[0, 0.55, 0]}>
            <torusGeometry args={[0.42, 0.11, 14, 42]} />
            <meshStandardMaterial
              color="#1A3A3A"
              emissive="#2EE59D"
              emissiveIntensity={0.65}
              metalness={0.85}
              roughness={0.18}
            />
          </mesh>
          {/* Key stem */}
          <mesh position={[0, -0.25, 0]}>
            <cylinderGeometry args={[0.095, 0.095, 1.05, 16]} />
            <meshStandardMaterial
              color="#1A2C46"
              emissive="#38BDF8"
              emissiveIntensity={0.45}
              metalness={0.9}
              roughness={0.2}
            />
          </mesh>
          {/* Key teeth */}
          <mesh position={[0.2, -0.52, 0]}>
            <boxGeometry args={[0.3, 0.14, 0.12]} />
            <meshStandardMaterial color="#2EE59D" emissive="#2EE59D" emissiveIntensity={0.8} metalness={0.8} roughness={0.2} />
          </mesh>
          <mesh position={[0.16, -0.74, 0]}>
            <boxGeometry args={[0.22, 0.12, 0.12]} />
            <meshStandardMaterial color="#38BDF8" emissive="#38BDF8" emissiveIntensity={0.7} metalness={0.8} roughness={0.2} />
          </mesh>
        </group>
      </Float>
    </group>
  );
}

export default function HeroKey3DCanvas({ paused = false }) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      frameloop={paused ? 'demand' : 'always'}
      camera={{ position: [0, 0, 3.3], fov: 40 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
      style={{ width: '100%', height: '100%' }}
    >
      <FloatingVaultKey paused={paused} />
    </Canvas>
  );
}
