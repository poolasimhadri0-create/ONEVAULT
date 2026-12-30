import React, { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float } from '@react-three/drei';

function VaultDoorAssembly({ stepProgress = 0, channel = 'sms', isError = false, isUnlocking = false, paused = false }) {
  const outerRingRef = useRef(null);
  const midRingRef = useRef(null);
  const innerRingRef = useRef(null);
  const coreRef = useRef(null);

  const colors = useMemo(() => {
    if (isError) return { primary: '#FB7185', secondary: '#FB7185', emissive: '#581523' };
    if (isUnlocking) return { primary: '#2EE59D', secondary: '#38BDF8', emissive: '#0c4d35' };
    if (channel === 'email') return { primary: '#8B5CF6', secondary: '#38BDF8', emissive: '#221549' };
    return { primary: '#2EE59D', secondary: '#38BDF8', emissive: '#0d3f2e' };
  }, [isError, isUnlocking, channel]);

  useFrame((state, delta) => {
    if (paused) return;
    const t = state.clock.elapsedTime;
    const targetOuter = stepProgress * 0.65 + (isUnlocking ? t * 2.1 : 0);
    const targetMid = -stepProgress * 0.95 + (isUnlocking ? -t * 1.6 : 0);
    const targetInner = stepProgress * 1.35 + t * 0.25;

    if (outerRingRef.current) {
      outerRingRef.current.rotation.z += (targetOuter - outerRingRef.current.rotation.z) * Math.min(1, delta * 4.5);
    }
    if (midRingRef.current) {
      midRingRef.current.rotation.z += (targetMid - midRingRef.current.rotation.z) * Math.min(1, delta * 4.5);
      midRingRef.current.rotation.x = Math.sin(t * 0.9) * 0.14;
    }
    if (innerRingRef.current) {
      innerRingRef.current.rotation.z += (targetInner - innerRingRef.current.rotation.z) * Math.min(1, delta * 5);
    }
    if (coreRef.current) {
      coreRef.current.rotation.y += delta * (isUnlocking ? 2.4 : 0.55);
    }
  });

  return (
    <Float speed={paused ? 0 : 1.7} rotationIntensity={0.22} floatIntensity={0.35}>
      <group>
        {/* Outer metallic vault flange with locking lugs */}
        <group ref={outerRingRef}>
          <mesh>
            <torusGeometry args={[1.38, 0.085, 20, 64]} />
            <meshStandardMaterial color="#1B2642" metalness={0.85} roughness={0.25} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 6]}>
            <torusGeometry args={[1.45, 0.02, 12, 6]} />
            <meshStandardMaterial
              color={colors.primary}
              emissive={colors.emissive}
              emissiveIntensity={0.8}
              metalness={0.65}
              roughness={0.2}
            />
          </mesh>
        </group>

        {/* Middle rotating tumbler ring */}
        <group ref={midRingRef}>
          <mesh>
            <torusGeometry args={[1.05, 0.055, 18, 48]} />
            <meshStandardMaterial
              color={colors.secondary}
              emissive={colors.emissive}
              emissiveIntensity={0.55}
              metalness={0.8}
              roughness={0.18}
            />
          </mesh>
        </group>

        {/* Inner step-progress iris ring */}
        <group ref={innerRingRef}>
          <mesh>
            <torusGeometry args={[0.72, 0.04, 16, 40]} />
            <meshStandardMaterial
              color={colors.primary}
              emissive={colors.primary}
              emissiveIntensity={0.4}
              metalness={0.75}
              roughness={0.2}
            />
          </mesh>
        </group>

        {/* Vault core crystal */}
        <mesh ref={coreRef}>
          <octahedronGeometry args={[0.38, 0]} />
          <meshStandardMaterial
            color={colors.primary}
            emissive={colors.emissive}
            emissiveIntensity={0.95}
            metalness={0.55}
            roughness={0.15}
          />
        </mesh>
      </group>
    </Float>
  );
}

export default function AuthDoor3DCanvas({
  stepProgress = 0,
  channel = 'sms',
  isError = false,
  isUnlocking = false,
  paused = false,
}) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      frameloop={paused ? 'demand' : 'always'}
      camera={{ position: [0, 0, 4.1], fov: 40 }}
      gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
      style={{ width: '100%', height: '100%', pointerEvents: 'none' }}
    >
      <ambientLight intensity={0.7} />
      <directionalLight position={[3, 4, 5]} intensity={1.45} color="#ffffff" />
      <pointLight position={[-3, -2, 3]} intensity={1.1} color="#38BDF8" />
      <pointLight position={[2, 2, 2]} intensity={0.9} color="#2EE59D" />
      <VaultDoorAssembly
        stepProgress={stepProgress}
        channel={channel}
        isError={isError}
        isUnlocking={isUnlocking}
        paused={paused}
      />
    </Canvas>
  );
}
