import React, { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float } from '@react-three/drei';
import * as THREE from 'three';

function ShieldLockCore({ litRings = 0, isError = false, isUnlocked = false }) {
  const coreRef = useRef(null);
  const ringRefs = [useRef(null), useRef(null), useRef(null), useRef(null)];

  const colors = useMemo(
    () => ({
      emerald: new THREE.Color('#2EE59D'),
      cyan: new THREE.Color('#38BDF8'),
      violet: new THREE.Color('#8B5CF6'),
      coral: new THREE.Color('#FB7185'),
      dim: new THREE.Color('#1E293B')
    }),
    []
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    if (coreRef.current) {
      const targetScale = isUnlocked ? 1.32 : isError ? 0.9 : 1 + litRings * 0.03;
      coreRef.current.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.14);
      coreRef.current.rotation.y += dt * (isUnlocked ? 3.4 : 0.7 + litRings * 0.25);
      coreRef.current.rotation.x = isError
        ? Math.sin(t * 36) * 0.28
        : Math.sin(t * 1.4) * 0.16;
    }

    ringRefs.forEach((ref, idx) => {
      const mesh = ref.current;
      if (!mesh) return;
      const speed = (idx % 2 === 0 ? 1 : -1) * (0.4 + idx * 0.18 + (isUnlocked ? 2.2 : 0));
      mesh.rotation.z += dt * speed;
      mesh.rotation.x = Math.PI / 3 + Math.sin(t * 0.8 + idx) * 0.22;
      mesh.rotation.y = Math.cos(t * 0.6 + idx * 1.2) * 0.35;
    });
  });

  const coreColor = isError ? colors.coral : isUnlocked || litRings > 0 ? colors.emerald : colors.cyan;

  return (
    <group>
      <ambientLight intensity={0.65} />
      <pointLight position={[2.5, 2.5, 3]} intensity={2.2} color="#2EE59D" />
      <pointLight position={[-2.5, -2, 2]} intensity={1.4} color="#8B5CF6" />

      <Float speed={1.6} rotationIntensity={0.2} floatIntensity={0.35}>
        <mesh ref={coreRef}>
          <octahedronGeometry args={[0.62, 0]} />
          <meshStandardMaterial
            color={isError ? '#4C1D2A' : '#102438'}
            emissive={coreColor}
            emissiveIntensity={isError ? 0.95 : isUnlocked ? 1.25 : 0.35 + litRings * 0.15}
            metalness={0.82}
            roughness={0.22}
          />
        </mesh>

        {[0.96, 1.18, 1.4, 1.62].map((radius, idx) => {
          const lit = isUnlocked || idx < litRings;
          const ringColor = isError ? colors.coral : lit ? colors.emerald : colors.dim;
          return (
            <mesh key={radius} ref={ringRefs[idx]}>
              <torusGeometry args={[radius, lit ? 0.032 : 0.018, 12, 56]} />
              <meshStandardMaterial
                color={ringColor}
                emissive={ringColor}
                emissiveIntensity={isError ? 0.9 : lit ? 1.1 : 0.08}
                metalness={0.85}
                roughness={0.2}
              />
            </mesh>
          );
        })}
      </Float>
    </group>
  );
}

export default function PinShield3DCanvas({ litRings = 0, isError = false, isUnlocked = false }) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 0, 4.4], fov: 42 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
      style={{ width: '100%', height: '100%' }}
    >
      <ShieldLockCore litRings={litRings} isError={isError} isUnlocked={isUnlocked} />
    </Canvas>
  );
}
