import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useAgentStore, type CameraPreset } from '../agent/store';
import { QpuChip } from './QpuChip';

const CAMERA_PRESETS: Record<CameraPreset, THREE.Vector3> = {
  iso: new THREE.Vector3(0, 5.4, 6.8),
  top: new THREE.Vector3(0, 9.2, 0.7),
  side: new THREE.Vector3(7.0, 2.25, 5.0),
  macro: new THREE.Vector3(2.9, 2.35, 3.65),
};

function CameraRig() {
  const cameraPreset = useAgentStore((s) => s.cameraPreset);
  const cameraNonce = useAgentStore((s) => s.cameraNonce);
  const selectedPhysicalQubit = useAgentStore((s) => s.selectedPhysicalQubit);
  const topology = useAgentStore((s) => s.topology);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera } = useThree();

  const desiredPos = useRef(CAMERA_PRESETS.iso.clone());
  const desiredTarget = useRef(new THREE.Vector3(0, 0.2, 0));
  const animating = useRef(false);

  useEffect(() => {
    if (cameraNonce === 0) return;
    desiredPos.current.copy(CAMERA_PRESETS[cameraPreset]);
    desiredTarget.current.set(0, 0.2, 0);
    animating.current = true;
  }, [cameraPreset, cameraNonce]);

  useEffect(() => {
    if (selectedPhysicalQubit === null) return;
    const pos = topology.positions[selectedPhysicalQubit];
    if (!pos) return;
    desiredTarget.current.set(pos.x * 0.45, 0.25, pos.y * 0.45);
    animating.current = true;
  }, [selectedPhysicalQubit, topology.positions]);

  useFrame(() => {
    const ctrl = controlsRef.current;
    if (!ctrl || !animating.current) return;

    camera.position.lerp(desiredPos.current, 0.09);
    ctrl.target.lerp(desiredTarget.current, 0.09);
    ctrl.update();

    if (camera.position.distanceTo(desiredPos.current) < 0.04) {
      camera.position.copy(desiredPos.current);
      ctrl.update();
      animating.current = false;
    }
  });

  return (
      <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      minDistance={2.8}
      maxDistance={16}
      maxPolarAngle={Math.PI / 2.15}
      target={[0, 0.2, 0]}
      onStart={() => {
        animating.current = false;
      }}
    />
  );
}

function StudioEnvironment() {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#07111A');

    const panels: Array<{
      pos: [number, number, number];
      rot: [number, number, number];
      scale: [number, number, number];
      color: string;
    }> = [
      { pos: [0, 12, 0], rot: [Math.PI / 2, 0, 0], scale: [20, 20, 1], color: '#F8FAFC' },
      { pos: [-12, 7, 10], rot: [0, Math.PI / 4, 0], scale: [16, 10, 1], color: '#67E8F9' },
      { pos: [12, 8, -8], rot: [0, -Math.PI / 3, 0], scale: [14, 9, 1], color: '#93C5FD' },
      { pos: [0, 5, 14], rot: [0, Math.PI, 0], scale: [16, 8, 1], color: '#A5F3FC' },
    ];

    const geom = new THREE.PlaneGeometry(1, 1);
    const mats: THREE.MeshBasicMaterial[] = [];
    for (const p of panels) {
      const mat = new THREE.MeshBasicMaterial({ color: p.color, side: THREE.DoubleSide });
      mats.push(mat);
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(...p.pos);
      mesh.rotation.set(...p.rot);
      mesh.scale.set(...p.scale);
      envScene.add(mesh);
    }

    const rt = pmrem.fromScene(envScene, 0.04);
    scene.environment = rt.texture;

    return () => {
      scene.environment = null;
      rt.dispose();
      geom.dispose();
      for (const m of mats) m.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);

  return null;
}

export function QpuCanvas() {
  const bloom = useAgentStore((s) => s.bloom);
  const setSelectedPhysicalQubit = useAgentStore((s) => s.setSelectedPhysicalQubit);
  const setSelectedEdgeIndex = useAgentStore((s) => s.setSelectedEdgeIndex);

  return (
    <Canvas
      shadows
      camera={{ position: [0, 5.5, 7.0], fov: 38 }}
      dpr={[1, 2]}
      onPointerMissed={() => {
        setSelectedPhysicalQubit(null);
        setSelectedEdgeIndex(null);
      }}
      gl={{
        antialias: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.08,
      }}
    >
      <color attach="background" args={['#040908']} />
      <fog attach="fog" args={['#040908', 18, 42]} />

      <hemisphereLight args={['#A7F3D0', '#040908', 0.85]} />
      <directionalLight
        castShadow
        position={[7, 14, 8]}
        intensity={1.65}
        color="#F8FAFC"
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-8, 6, -6]} intensity={0.85} color="#10B981" />
      <pointLight position={[0, 4.2, 0]} intensity={0.6} color="#22D3EE" />

      <StudioEnvironment />
      <QpuChip />
      <CameraRig />

      {bloom && (
        <EffectComposer multisampling={0}>
          <Bloom intensity={0.62} luminanceThreshold={0.72} mipmapBlur />
          <Vignette eskil={false} offset={0.2} darkness={0.48} />
        </EffectComposer>
      )}
    </Canvas>
  );
}
