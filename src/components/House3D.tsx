import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Flame, Lock, Moon, Radio, Utensils, Zap } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  getShortResidentName,
  type SceneBeat,
} from '../simulation/broadcast';
import {
  FURNITURE,
  GRID_HEIGHT,
  GRID_WIDTH,
  HOUSE_GRID,
  ROOMS,
  getRoomAt,
  type FurnitureItem,
} from '../simulation/grid';
import type { DayPhase, HouseState, RoomId } from '../simulation/types';
import {
  ResidentMesh,
  getResidentMiniStatus,
  getResidentMoodWord,
  type ResidentMiniStatusKind,
  type ResidentSceneRole,
} from './ResidentMesh';
import { WebGLErrorBoundary } from './WebGLErrorBoundary';
import { detectSoftwareWebGL } from './webglEnv';

function renderMiniStatusIcon(kind: ResidentMiniStatusKind, className = 'h-3.5 w-3.5') {
  switch (kind) {
    case 'sleep':
      return <Moon className={`${className} text-sky-300`} />;
    case 'eat':
      return <Utensils className={`${className} text-amber-300`} />;
    case 'whisper':
      return <Lock className={`${className} text-violet-300`} />;
    case 'angry':
      return <Flame className={`${className} text-rose-400`} />;
  }
}

export type CameraPreset = 'overview' | RoomId;

interface House3DProps {
  house: HouseState;
  selectedResidentId: string | null;
  cameraPreset: CameraPreset;
  cameraPresetVersion: number;
  directorTvMode: boolean;
  activeBeat: SceneBeat | null;
  showBubbles: boolean;
  rightSafeInset?: number;
  onSelectResident: (id: string) => void;
}

const _projVec = new THREE.Vector3();

/** Subtle room labels positioned along the corner/edge of each room */
const STATIC_ROOM_LABELS: ReadonlyArray<{
  key: string;
  label: string;
  x: number;
  y: number;
  z: number;
  className: string;
}> = [
  {
    key: 'room:quarto_a',
    label: 'Quarto A',
    x: 2.1,
    y: 0.06,
    z: 5.75,
    className: 'text-[#475569]/72 [text-shadow:0_1px_1px_rgba(255,255,255,0.45)]',
  },
  {
    key: 'room:quarto_b',
    label: 'Quarto B',
    x: 8.1,
    y: 0.06,
    z: 5.75,
    className: 'text-[#475569]/72 [text-shadow:0_1px_1px_rgba(255,255,255,0.45)]',
  },
  {
    key: 'room:banheiro',
    label: 'Banheiro',
    x: 14.2,
    y: 0.06,
    z: 5.75,
    className: 'text-[#475569]/75 [text-shadow:0_1px_1px_rgba(255,255,255,0.55)]',
  },
  {
    key: 'room:sala_aviso',
    label: 'Aviso',
    x: 19.3,
    y: 0.06,
    z: 5.75,
    className: 'text-[#e2e8f0]/68 [text-shadow:0_1px_2px_rgba(0,0,0,0.65)]',
  },
  {
    key: 'room:cozinha',
    label: 'Cozinha',
    x: 2.4,
    y: 0.06,
    z: 14.75,
    className: 'text-[#475569]/72 [text-shadow:0_1px_1px_rgba(255,255,255,0.45)]',
  },
  {
    key: 'room:sala_estar',
    label: 'Sala',
    x: 11.4,
    y: 0.06,
    z: 14.75,
    className: 'text-[#475569]/70 [text-shadow:0_1px_1px_rgba(255,255,255,0.45)]',
  },
  {
    key: 'room:quintal',
    label: 'Quintal',
    x: 19.2,
    y: 0.06,
    z: 14.75,
    className: 'text-[#1e3a24]/68 [text-shadow:0_1px_1px_rgba(255,255,255,0.35)]',
  },
];

const ROOM_CENTERS: Record<RoomId, [number, number, number]> = {
  quarto_a: [3.5, 0.4, 3.2],
  quarto_b: [9.5, 0.4, 3.2],
  banheiro: [14.2, 0.4, 3.2],
  sala_aviso: [18.5, 0.4, 3.2],
  corredor: [9.5, 0.4, 7.0],
  cozinha: [4.5, 0.4, 11.2],
  sala_estar: [11.2, 0.4, 11.2],
  quintal: [18.0, 0.4, 11.2],
};

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: { pos: [37.5, 31.2, 37.5], target: [11.4, -0.7, 9.1] },
  cozinha: { pos: [14.5, 15.0, 22.0], target: [4.5, 0.4, 11.0] },
  sala_estar: { pos: [20.5, 15.0, 22.0], target: [11.0, 0.4, 11.0] },
  quarto_a: { pos: [12.0, 14.5, 14.0], target: [3.4, 0.4, 3.2] },
  quarto_b: { pos: [17.5, 14.5, 14.0], target: [9.4, 0.4, 3.2] },
  banheiro: { pos: [21.0, 13.5, 13.0], target: [14.0, 0.4, 3.2] },
  sala_aviso: { pos: [26.0, 13.5, 13.0], target: [18.5, 0.4, 3.2] },
  quintal: { pos: [28.0, 15.0, 21.5], target: [18.0, 0.4, 11.0] },
  corredor: { pos: [21.0, 17.5, 21.0], target: [9.5, 0.4, 7.0] },
};

const PHASE_PALETTES: Record<
  DayPhase,
  {
    bg: string;
    fog: string;
    sunColor: string;
    sunIntensity: number;
    sunPos: [number, number, number];
    hemiSky: string;
    hemiGround: string;
    hemiIntensity: number;
  }
> = {
  manha: {
    bg: '#1c2430',
    fog: '#1c2430',
    sunColor: '#fff3db',
    sunIntensity: 1.85,
    sunPos: [26, 30, 18],
    hemiSky: '#c7dff5',
    hemiGround: '#594b3e',
    hemiIntensity: 0.9,
  },
  tarde: {
    bg: '#231e26',
    fog: '#231e26',
    sunColor: '#ffb570',
    sunIntensity: 1.7,
    sunPos: [30, 18, 22],
    hemiSky: '#f0b892',
    hemiGround: '#4a3a33',
    hemiIntensity: 0.78,
  },
  noite: {
    bg: '#10141f',
    fog: '#10141f',
    sunColor: '#7a9de0',
    sunIntensity: 0.85,
    sunPos: [-12, 24, 20],
    hemiSky: '#3b4e78',
    hemiGround: '#1b1d26',
    hemiIntensity: 0.52,
  },
};

function SceneEnvironment({ phase }: { phase: DayPhase }) {
  const { gl, scene, invalidate } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmrem.dispose();
    return () => {
      envTexture.dispose();
      scene.environment = null;
    };
  }, [gl, scene]);

  useEffect(() => {
    const p = PHASE_PALETTES[phase];
    scene.background = new THREE.Color(p.bg);
    scene.fog = new THREE.Fog(p.fog, 48, 92);
    invalidate();
  }, [phase, scene, invalidate]);

  return null;
}

/**
 * Projects 3D world anchors directly onto sibling 2D DOM elements via transform
 * inside useFrame — zero React re-renders and zero @react-three/drei <Html> roots.
 */
function OverlayProjector({
  anchorsRef,
  overlayElsRef,
  featuredPairKeys,
  rightSafeInset,
}: {
  anchorsRef: MutableRefObject<Map<string, THREE.Vector3>>;
  overlayElsRef: MutableRefObject<Map<string, HTMLDivElement>>;
  featuredPairKeys: [string, string] | null;
  rightSafeInset: number;
}) {
  const { invalidate } = useThree();
  const rightInsetRef = useRef(rightSafeInset);
  rightInsetRef.current = rightSafeInset;

  useEffect(() => {
    invalidate();
  }, [rightSafeInset, invalidate]);

  useFrame(({ camera, size }) => {
    if (size.width === 0 || size.height === 0) return;

    const screenCoords = new Map<string, { x: number; y: number; visible: boolean }>();

    for (const [key] of overlayElsRef.current.entries()) {
      const anchor = anchorsRef.current.get(key);
      if (!anchor) {
        screenCoords.set(key, { x: 0, y: 0, visible: false });
        continue;
      }

      _projVec.copy(anchor).project(camera);
      const visible =
        _projVec.z >= -1 &&
        _projVec.z <= 1 &&
        _projVec.x >= -1.25 &&
        _projVec.x <= 1.25 &&
        _projVec.y >= -1.25 &&
        _projVec.y <= 1.25;

      const x = (_projVec.x * 0.5 + 0.5) * size.width;
      const y = (-_projVec.y * 0.5 + 0.5) * size.height;
      screenCoords.set(key, { x, y, visible });
    }

    // Prevent overlap between the 2 featured scene pills (speaker + listener) when close in small rooms
    if (featuredPairKeys) {
      const [keyA, keyB] = featuredPairKeys;
      const a = screenCoords.get(keyA);
      const b = screenCoords.get(keyB);
      if (a?.visible && b?.visible) {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 104) {
          const dirX = dx >= 0 ? 1 : -1;
          a.x -= dirX * 34;
          a.y -= 8;
          b.x += dirX * 34;
          b.y += 12;
        }
      }
    }

    // Lightweight screen-space pill separation for nearby residents in small rooms
    const featuredSet = new Set(featuredPairKeys ?? []);
    const pillKeys: string[] = [];
    for (const [key, pos] of screenCoords.entries()) {
      if (key.startsWith('resident:') && pos.visible) {
        pillKeys.push(key);
      }
    }
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < pillKeys.length; i++) {
        const keyA = pillKeys[i];
        const a = screenCoords.get(keyA)!;
        for (let j = i + 1; j < pillKeys.length; j++) {
          const keyB = pillKeys[j];
          if (featuredSet.has(keyA) && featuredSet.has(keyB)) continue;
          const b = screenCoords.get(keyB)!;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          if (Math.abs(dx) < 76 && Math.abs(dy) < 28) {
            const pushY = (28 - Math.abs(dy)) * 0.56;
            const pushX = (76 - Math.abs(dx)) * 0.28;
            const signY = dy >= 0 ? 1 : -1;
            const signX = dx >= 0 ? 1 : -1;
            a.y -= signY * pushY;
            b.y += signY * pushY;
            a.x -= signX * pushX;
            b.x += signX * pushX;
          }
        }
      }
    }

    const effectiveRightInset = size.width >= 1024 ? rightInsetRef.current : 16;

    for (const [key, el] of overlayElsRef.current.entries()) {
      const pos = screenCoords.get(key);
      if (!pos || !pos.visible) {
        el.style.visibility = 'hidden';
        continue;
      }

      let renderX = pos.x;
      let renderY = pos.y;

      // Clamp Sala do Aviso loudspeaker/leak & fridge badges inside safe viewport (never clipped behind right inspector!)
      if (key === 'speaker' || key === 'fridge') {
        const ow = el.offsetWidth;
        const oh = el.offsetHeight;
        if (ow > 0 && oh > 0) {
          const minCenterX = 16 + ow / 2;
          const maxCenterX = Math.max(
            minCenterX,
            size.width - effectiveRightInset - ow / 2,
          );
          const minBottomY = 68 + oh;
          const maxBottomY = Math.max(minBottomY, size.height - 138);
          renderX = Math.min(maxCenterX, Math.max(minCenterX, renderX));
          renderY = Math.min(maxBottomY, Math.max(minBottomY, renderY));
        }
      }

      el.style.transform = `translate3d(${renderX.toFixed(1)}px, ${renderY.toFixed(1)}px, 0) translate(-50%, -100%)`;
      el.style.visibility = 'visible';

      // Clamp 2D speech bubbles strictly inside the visible viewport & outside floating HUD islands
      if (key.startsWith('resident:')) {
        const bubbleWrap = el.querySelector<HTMLElement>('[data-speech-bubble-clamp]');
        if (bubbleWrap) {
          const bubbleEl = bubbleWrap.firstElementChild as HTMLElement | null;
          if (bubbleEl && bubbleEl.offsetWidth > 0) {
            const bw = bubbleEl.offsetWidth;
            const bh = bubbleEl.offsetHeight;
            const ch = el.offsetHeight;

            const minLeft = 16;
            const maxRight = Math.max(minLeft + bw, size.width - effectiveRightInset);
            const naturalLeft = pos.x - bw / 2;
            const naturalRight = pos.x + bw / 2;

            let shiftX = 0;
            if (naturalLeft < minLeft) {
              shiftX = minLeft - naturalLeft;
            } else if (naturalRight > maxRight) {
              shiftX = maxRight - naturalRight;
            }

            const minTop = 68;
            const maxBottom = Math.max(minTop + bh, size.height - 138);
            const naturalTop = pos.y - ch;
            const naturalBottom = naturalTop + bh;

            let shiftY = 0;
            if (naturalTop < minTop) {
              shiftY = minTop - naturalTop;
            } else if (naturalBottom > maxBottom) {
              shiftY = maxBottom - naturalBottom;
            }

            bubbleWrap.style.transform = `translate3d(${shiftX.toFixed(1)}px, ${shiftY.toFixed(1)}px, 0)`;
          } else if (bubbleWrap.style.transform) {
            bubbleWrap.style.transform = '';
          }
        }
      }
    }
  });

  return null;
}

/**
 * Software-WebGL frame pacer using fenceSync + pause so SwiftShader never
 * starves Chromium during animations or screenshots.
 */
function SoftwareGlPacer({ active }: { active: boolean }) {
  const { gl, invalidate } = useThree();

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let timerId = 0;

    const scheduleNext = () => {
      if (cancelled) return;
      const ctx = gl.getContext() as WebGL2RenderingContext;
      if (ctx && typeof ctx.fenceSync === 'function') {
        const sync = ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0);
        ctx.flush();
        const poll = () => {
          if (cancelled) {
            if (sync) ctx.deleteSync(sync);
            return;
          }
          const status = sync
            ? ctx.getSyncParameter(sync, ctx.SYNC_STATUS)
            : ctx.SIGNALED;
          if (status === ctx.UNSIGNALED) {
            timerId = window.setTimeout(poll, 10);
          } else {
            if (sync) ctx.deleteSync(sync);
            timerId = window.setTimeout(() => {
              if (!cancelled) {
                invalidate();
                scheduleNext();
              }
            }, 140);
          }
        };
        timerId = window.setTimeout(poll, 10);
      } else {
        timerId = window.setTimeout(() => {
          if (!cancelled) {
            invalidate();
            scheduleNext();
          }
        }, 160);
      }
    };

    invalidate();
    scheduleNext();
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [active, gl, invalidate]);

  return null;
}

function LightingRig({
  phase,
  powerOutage,
  isSoftwareGl,
}: {
  phase: DayPhase;
  powerOutage: boolean;
  isSoftwareGl: boolean;
}) {
  const palette = PHASE_PALETTES[phase];
  const dimFactor = powerOutage ? 0.48 : 1;
  const indoorLampIntensity = powerOutage
    ? 0
    : phase === 'noite'
      ? 2.6
      : phase === 'tarde'
        ? 0.9
        : 0.2;

  return (
    <>
      <hemisphereLight
        args={[
          palette.hemiSky,
          palette.hemiGround,
          palette.hemiIntensity * dimFactor,
        ]}
      />
      <directionalLight
        position={palette.sunPos}
        intensity={palette.sunIntensity * dimFactor}
        color={powerOutage ? '#8fa7cc' : palette.sunColor}
        castShadow={!isSoftwareGl}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-camera-near={4}
        shadow-camera-far={65}
        shadow-bias={-0.0005}
        shadow-normalBias={0.025}
      />
      <directionalLight
        position={[-16, 14, -14]}
        intensity={powerOutage ? 0.28 : 0.45}
        color="#a9c2e8"
      />
      {powerOutage && (
        <pointLight
          position={[18.5, 2.2, 2.5]}
          intensity={1.6}
          distance={14}
          color="#f59e0b"
        />
      )}
      {indoorLampIntensity > 0 && (
        <>
          <pointLight
            position={[4.5, 2.5, 11]}
            intensity={indoorLampIntensity}
            distance={12}
            color="#ffcf8c"
          />
          <pointLight
            position={[11, 2.5, 11]}
            intensity={indoorLampIntensity}
            distance={12}
            color="#ffcf8c"
          />
          <pointLight
            position={[6.5, 2.3, 3.2]}
            intensity={indoorLampIntensity * 0.85}
            distance={12}
            color="#ffdba8"
          />
        </>
      )}
    </>
  );
}

function FloorAndWalls({ isSoftwareGl }: { isSoftwareGl: boolean }) {
  const { floorTiles, tallWalls, lowWalls, poolTiles } = useMemo(() => {
    const floors: { x: number; z: number; color: string; roughness: number }[] = [];
    const tall: { x: number; z: number; isOutdoor: boolean }[] = [];
    const low: { x: number; z: number; isOutdoor: boolean }[] = [];
    const pool: { x: number; z: number }[] = [];

    for (let z = 0; z < GRID_HEIGHT; z++) {
      for (let x = 0; x < GRID_WIDTH; x++) {
        const kind = HOUSE_GRID[z][x];
        const room = ROOMS[getRoomAt(x, z)];
        const checker = (x + z) % 2 === 0;
        const isOutdoor = x >= 15 && z >= 7;

        if (kind === 'pool') {
          pool.push({ x, z });
          continue;
        }

        floors.push({
          x,
          z,
          color: checker ? room.floorColor : room.floorAltColor,
          roughness:
            room.id === 'banheiro'
              ? 0.26
              : room.id === 'quintal'
                ? 0.9
                : room.id === 'cozinha'
                  ? 0.42
                  : 0.72,
        });

        if (kind === 'wall') {
          tall.push({ x, z, isOutdoor: x >= 16 && z === 0 });
        } else if (kind === 'wall_low') {
          low.push({ x, z, isOutdoor });
        }
      }
    }

    return {
      floorTiles: floors,
      tallWalls: tall,
      lowWalls: low,
      poolTiles: pool,
    };
  }, []);

  const poolWaterRef = useRef<THREE.Mesh>(null);
  const waterPhaseRef = useRef(0);
  useFrame((_, rawDelta) => {
    waterPhaseRef.current += Math.min(rawDelta, 0.1);
    if (poolWaterRef.current) {
      poolWaterRef.current.position.y =
        0.012 + Math.sin(waterPhaseRef.current * 2.1) * 0.005;
    }
  });

  return (
    <group>
      {/* Tabletop architectural maquete plinth (kept strictly below y=-0.085 so pool basin never clips brown) */}
      <mesh
        position={[GRID_WIDTH / 2, -0.47, GRID_HEIGHT / 2]}
        receiveShadow={!isSoftwareGl}
      >
        <boxGeometry args={[GRID_WIDTH + 1.4, 0.72, GRID_HEIGHT + 1.4]} />
        <meshStandardMaterial color="#2a2420" roughness={0.78} />
      </mesh>
      <mesh position={[GRID_WIDTH / 2, -0.1, GRID_HEIGHT / 2]}>
        <boxGeometry args={[GRID_WIDTH + 0.6, 0.03, GRID_HEIGHT + 0.6]} />
        <meshStandardMaterial color="#423830" roughness={0.68} />
      </mesh>

      {/* Floor Tiles */}
      {floorTiles.map((tile) => (
        <mesh
          key={`f-${tile.x}-${tile.z}`}
          position={[tile.x + 0.5, -0.018, tile.z + 0.5]}
          receiveShadow={!isSoftwareGl}
        >
          <boxGeometry args={[0.985, 0.036, 0.985]} />
          <meshStandardMaterial color={tile.color} roughness={tile.roughness} />
        </mesh>
      ))}

      {/* Living room woven area rug */}
      <mesh position={[10.8, 0.022, 11]} receiveShadow={!isSoftwareGl}>
        <boxGeometry args={[4.4, 0.024, 3.6]} />
        <meshStandardMaterial color="#7d4a3a" roughness={0.94} />
      </mesh>
      <mesh position={[10.8, 0.038, 11]}>
        <boxGeometry args={[3.9, 0.014, 3.1]} />
        <meshStandardMaterial color="#b37856" roughness={0.95} />
      </mesh>

      {/* Pool Basin Liner (above plinth at y=-0.045, top -0.02) + Light-Blue Water Surface (y=+0.012) */}
      {poolTiles.map((pt) => (
        <mesh key={`p-${pt.x}-${pt.z}`} position={[pt.x + 0.5, -0.045, pt.z + 0.5]}>
          <boxGeometry args={[0.99, 0.05, 0.99]} />
          <meshStandardMaterial color="#1f8eb0" roughness={0.32} />
        </mesh>
      ))}
      <mesh ref={poolWaterRef} position={[18.5, 0.012, 10.5]}>
        <boxGeometry args={[2.96, 0.028, 2.96]} />
        <meshStandardMaterial
          color="#5ad8ee"
          roughness={0.18}
          metalness={0.06}
          transparent
          opacity={0.78}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[18.5, 0.036, 8.95]}>
        <boxGeometry args={[3.25, 0.06, 0.16]} />
        <meshStandardMaterial color="#e6dfd3" roughness={0.35} />
      </mesh>
      <mesh position={[18.5, 0.036, 12.05]}>
        <boxGeometry args={[3.25, 0.06, 0.16]} />
        <meshStandardMaterial color="#e6dfd3" roughness={0.35} />
      </mesh>
      <mesh position={[16.95, 0.036, 10.5]}>
        <boxGeometry args={[0.16, 0.06, 3.25]} />
        <meshStandardMaterial color="#e6dfd3" roughness={0.35} />
      </mesh>
      <mesh position={[20.05, 0.036, 10.5]}>
        <boxGeometry args={[0.16, 0.06, 3.25]} />
        <meshStandardMaterial color="#e6dfd3" roughness={0.35} />
      </mesh>
      <mesh position={[18.9, 0.052, 10.2]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.26, 0.08, 10, 18]} />
        <meshStandardMaterial color="#eb6b4b" roughness={0.3} />
      </mesh>

      {/* Tall Back & Interior Partition Walls */}
      {tallWalls.map((w) => {
        const isBackPerimeter = w.x === 0 || w.z === 0;
        const height = isBackPerimeter ? 2.35 : 1.75;
        return (
          <group key={`tw-${w.x}-${w.z}`} position={[w.x + 0.5, 0, w.z + 0.5]}>
            <mesh
              position={[0, height / 2, 0]}
              castShadow={!isSoftwareGl}
              receiveShadow={!isSoftwareGl}
            >
              <boxGeometry args={[0.98, height, 0.98]} />
              <meshStandardMaterial
                color={isBackPerimeter ? '#e4ddd0' : '#d8cfc0'}
                roughness={0.82}
              />
            </mesh>
            <mesh position={[0, height + 0.04, 0]}>
              <boxGeometry args={[1.01, 0.08, 1.01]} />
              <meshStandardMaterial color="#3c342e" roughness={0.6} />
            </mesh>
          </group>
        );
      })}

      {/* Stylized recessed windows along North back wall */}
      {[3.5, 9.5, 18.5].map((wx) => (
        <group key={`win-${wx}`} position={[wx, 1.4, 0.995]}>
          <mesh>
            <boxGeometry args={[1.55, 0.88, 0.06]} />
            <meshStandardMaterial color="#4a3c32" roughness={0.65} />
          </mesh>
          <mesh position={[0, 0, 0.02]}>
            <boxGeometry args={[1.38, 0.72, 0.04]} />
            <meshStandardMaterial
              color="#7ea9c9"
              roughness={0.15}
              metalness={0.25}
            />
          </mesh>
        </group>
      ))}

      {/* Low Front & Cutaway Diorama Walls / Garden Fence */}
      {lowWalls.map((w) => (
        <group key={`lw-${w.x}-${w.z}`} position={[w.x + 0.5, 0, w.z + 0.5]}>
          {w.isOutdoor ? (
            <>
              <mesh position={[0, 0.32, 0]} castShadow={!isSoftwareGl}>
                <boxGeometry args={[0.88, 0.64, 0.24]} />
                <meshStandardMaterial color="#6e523a" roughness={0.82} />
              </mesh>
              <mesh position={[0, 0.66, 0]}>
                <boxGeometry args={[0.94, 0.07, 0.3]} />
                <meshStandardMaterial color="#523b29" roughness={0.7} />
              </mesh>
            </>
          ) : (
            <>
              <mesh
                position={[0, 0.24, 0]}
                castShadow={!isSoftwareGl}
                receiveShadow={!isSoftwareGl}
              >
                <boxGeometry args={[0.98, 0.48, 0.98]} />
                <meshStandardMaterial color="#d4cbbd" roughness={0.8} />
              </mesh>
              <mesh position={[0, 0.5, 0]}>
                <boxGeometry args={[1.01, 0.06, 1.01]} />
                <meshStandardMaterial color="#453c35" roughness={0.58} />
              </mesh>
            </>
          )}
        </group>
      ))}
    </group>
  );
}

function FurnitureProp({
  item,
  powerOutage,
  hasActiveAlert,
  isSoftwareGl,
  onHoverFridge,
  onToggleFridgePin,
}: {
  item: FurnitureItem;
  powerOutage: boolean;
  hasActiveAlert: boolean;
  isSoftwareGl: boolean;
  onHoverFridge: (hovered: boolean) => void;
  onToggleFridgePin: () => void;
}) {
  const avgX =
    item.tiles.reduce((acc, t) => acc + t.x, 0) / item.tiles.length + 0.5;
  const avgZ =
    item.tiles.reduce((acc, t) => acc + t.z, 0) / item.tiles.length + 0.5;

  const isHorizontal =
    item.tiles.length > 1 && item.tiles[0].z === item.tiles[1].z;

  if (item.kind === 'bed') {
    const rotY = isHorizontal ? Math.PI / 2 : 0;
    return (
      <group position={[avgX, 0, avgZ]} rotation={[0, rotY, 0]}>
        <mesh position={[0, 0.16, 0]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
          <boxGeometry args={[0.88, 0.24, 1.86]} />
          <meshStandardMaterial color="#6e4b32" roughness={0.78} />
        </mesh>
        <mesh position={[0, 0.44, -0.88]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[0.92, 0.72, 0.12]} />
          <meshStandardMaterial color="#593b26" roughness={0.72} />
        </mesh>
        <mesh position={[0, 0.34, 0.02]}>
          <boxGeometry args={[0.8, 0.18, 1.72]} />
          <meshStandardMaterial color="#f2ede4" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.38, 0.28]}>
          <boxGeometry args={[0.83, 0.16, 1.15]} />
          <meshStandardMaterial color={item.color ?? '#4e7ea6'} roughness={0.86} />
        </mesh>
        <mesh position={[0, 0.47, -0.58]}>
          <boxGeometry args={[0.62, 0.13, 0.34]} />
          <meshStandardMaterial color="#fbf9f5" roughness={0.92} />
        </mesh>
      </group>
    );
  }

  if (item.kind === 'fridge') {
    return (
      <group
        position={[avgX, 0, avgZ]}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
          onHoverFridge(true);
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'default';
          onHoverFridge(false);
        }}
        onClick={(e) => {
          e.stopPropagation();
          onToggleFridgePin();
        }}
      >
        <mesh position={[0, 0.86, 0]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[0.82, 1.72, 0.82]} />
          <meshStandardMaterial color="#cad7d6" roughness={0.28} metalness={0.45} />
        </mesh>
        <mesh position={[0.42, 1.24, 0]}>
          <boxGeometry args={[0.03, 0.03, 0.78]} />
          <meshStandardMaterial color="#637075" roughness={0.4} />
        </mesh>
        <mesh position={[0.44, 1.44, 0.24]}>
          <boxGeometry args={[0.05, 0.24, 0.05]} />
          <meshStandardMaterial color="#3c444a" metalness={0.8} roughness={0.2} />
        </mesh>
        <mesh position={[0.44, 0.88, 0.24]}>
          <boxGeometry args={[0.05, 0.38, 0.05]} />
          <meshStandardMaterial color="#3c444a" metalness={0.8} roughness={0.2} />
        </mesh>
      </group>
    );
  }

  if (item.kind === 'stove') {
    return (
      <group position={[avgX, 0, avgZ]}>
        <mesh position={[0, 0.45, 0]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[0.84, 0.9, 0.84]} />
          <meshStandardMaterial color="#e3e0d8" roughness={0.35} metalness={0.25} />
        </mesh>
        <mesh position={[0.43, 0.38, 0]}>
          <boxGeometry args={[0.03, 0.44, 0.62]} />
          <meshStandardMaterial color="#1f252e" roughness={0.18} metalness={0.4} />
        </mesh>
        {[
          [-0.18, -0.18],
          [0.18, -0.18],
          [-0.18, 0.18],
          [0.18, 0.18],
        ].map(([bx, bz], i) => (
          <mesh key={i} position={[bx, 0.92, bz]}>
            <cylinderGeometry args={[0.12, 0.12, 0.04, 12]} />
            <meshStandardMaterial color="#20232a" roughness={0.4} metalness={0.6} />
          </mesh>
        ))}
      </group>
    );
  }

  if (item.kind === 'counter') {
    return (
      <group position={[avgX, 0, avgZ]}>
        <mesh position={[0, 0.42, 0]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[0.82, 0.84, 1.92]} />
          <meshStandardMaterial color="#b38862" roughness={0.75} />
        </mesh>
        <mesh position={[0, 0.86, 0]}>
          <boxGeometry args={[0.88, 0.08, 1.96]} />
          <meshStandardMaterial color="#dbd6cc" roughness={0.28} />
        </mesh>
        <mesh position={[0.04, 0.905, 0.32]}>
          <boxGeometry args={[0.46, 0.03, 0.6]} />
          <meshStandardMaterial color="#7d8a91" metalness={0.75} roughness={0.2} />
        </mesh>
      </group>
    );
  }

  if (item.kind === 'table') {
    const chairs: [number, number][] = [
      [-0.55, -1.08],
      [0.55, -1.08],
      [-0.55, 1.08],
      [0.55, 1.08],
      [-1.12, 0],
      [1.12, 0],
    ];
    return (
      <group position={[avgX, 0, avgZ]}>
        <mesh position={[0, 0.72, 0]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
          <boxGeometry args={[1.92, 0.1, 1.72]} />
          <meshStandardMaterial color="#875a38" roughness={0.62} />
        </mesh>
        {[
          [-0.8, -0.7],
          [0.8, -0.7],
          [-0.8, 0.7],
          [0.8, 0.7],
        ].map(([lx, lz], i) => (
          <mesh key={i} position={[lx, 0.35, lz]}>
            <boxGeometry args={[0.1, 0.7, 0.1]} />
            <meshStandardMaterial color="#613e24" roughness={0.75} />
          </mesh>
        ))}
        <mesh position={[0, 0.82, 0]}>
          <cylinderGeometry args={[0.22, 0.14, 0.1, 12]} />
          <meshStandardMaterial color="#d4893b" roughness={0.45} />
        </mesh>
        {chairs.map(([cx, cz], i) => (
          <group key={i} position={[cx, 0, cz]}>
            <mesh position={[0, 0.42, 0]}>
              <boxGeometry args={[0.42, 0.08, 0.42]} />
              <meshStandardMaterial color="#c49d72" roughness={0.72} />
            </mesh>
            <mesh position={[0, 0.21, 0]}>
              <boxGeometry args={[0.1, 0.42, 0.1]} />
              <meshStandardMaterial color="#4a392c" roughness={0.78} />
            </mesh>
          </group>
        ))}
      </group>
    );
  }

  if (item.kind === 'sofa') {
    const isLong = item.tiles.length >= 3;
    const length = isLong ? 2.75 : 0.92;
    return (
      <group position={[avgX, 0, avgZ]}>
        <mesh position={[0, 0.26, 0]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[0.88, 0.36, length]} />
          <meshStandardMaterial color={item.color ?? '#3f5f6b'} roughness={0.88} />
        </mesh>
        <mesh
          position={[isLong ? 0.32 : 0, 0.56, isLong ? 0 : -0.32]}
          castShadow={!isSoftwareGl}
        >
          <boxGeometry args={[isLong ? 0.24 : 0.88, 0.46, isLong ? length : 0.24]} />
          <meshStandardMaterial color={item.color ?? '#3f5f6b'} roughness={0.9} />
        </mesh>
        <mesh position={[isLong ? 0.12 : 0, 0.54, isLong ? -0.8 : -0.1]}>
          <boxGeometry args={[0.2, 0.24, 0.3]} />
          <meshStandardMaterial color="#e3a854" roughness={0.92} />
        </mesh>
      </group>
    );
  }

  if (item.kind === 'coffee_table') {
    return (
      <group position={[avgX, 0, avgZ]}>
        <mesh position={[0, 0.34, 0]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[0.82, 0.08, 0.82]} />
          <meshStandardMaterial color="#593c28" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.17, 0]}>
          <boxGeometry args={[0.66, 0.3, 0.66]} />
          <meshStandardMaterial color="#422c1d" roughness={0.75} />
        </mesh>
        <mesh position={[0.15, 0.44, -0.1]}>
          <cylinderGeometry args={[0.07, 0.06, 0.12, 10]} />
          <meshStandardMaterial color="#f2ece1" roughness={0.25} />
        </mesh>
      </group>
    );
  }

  if (item.kind === 'tv') {
    return (
      <group position={[avgX, 0, avgZ]}>
        <mesh position={[0, 0.26, 0]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[0.56, 0.52, 1.82]} />
          <meshStandardMaterial color="#38322e" roughness={0.62} />
        </mesh>
        <mesh position={[0, 0.92, 0]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[0.12, 0.72, 1.46]} />
          <meshStandardMaterial color="#181b21" roughness={0.35} metalness={0.4} />
        </mesh>
        <mesh position={[0.07, 0.92, 0]}>
          <boxGeometry args={[0.02, 0.62, 1.34]} />
          <meshStandardMaterial
            color={powerOutage ? '#101318' : '#3a78a8'}
            emissive={powerOutage ? '#000000' : '#255c8a'}
            emissiveIntensity={powerOutage ? 0 : 0.75}
            roughness={0.12}
          />
        </mesh>
      </group>
    );
  }

  if (item.kind === 'speaker_pedestal') {
    return (
      <SpeakerPedestalMesh
        avgX={avgX}
        avgZ={avgZ}
        hasActiveAlert={hasActiveAlert}
        isSoftwareGl={isSoftwareGl}
      />
    );
  }

  if (item.kind === 'shower') {
    return (
      <group position={[avgX, 0, avgZ]}>
        <mesh position={[0, 0.06, 0]}>
          <boxGeometry args={[0.92, 0.12, 0.92]} />
          <meshStandardMaterial color="#eef2f5" roughness={0.22} />
        </mesh>
        <mesh position={[0.44, 0.88, 0]}>
          <boxGeometry args={[0.04, 1.64, 0.92]} />
          <meshStandardMaterial
            color="#a9d4e6"
            transparent
            opacity={0.45}
            roughness={0.1}
          />
        </mesh>
        <mesh position={[0, 1.55, -0.35]}>
          <cylinderGeometry args={[0.1, 0.06, 0.08, 10]} />
          <meshStandardMaterial color="#b4bec4" metalness={0.85} roughness={0.2} />
        </mesh>
      </group>
    );
  }

  if (item.kind === 'toilet') {
    return (
      <group position={[avgX, 0, avgZ]}>
        <mesh position={[0, 0.44, -0.24]}>
          <boxGeometry args={[0.46, 0.56, 0.24]} />
          <meshStandardMaterial color="#f2f4f7" roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.24, 0.08]}>
          <cylinderGeometry args={[0.24, 0.18, 0.42, 12]} />
          <meshStandardMaterial color="#f2f4f7" roughness={0.2} />
        </mesh>
      </group>
    );
  }

  if (item.kind === 'sink') {
    return (
      <group position={[avgX, 0, avgZ]}>
        <mesh position={[0, 0.4, 0]}>
          <boxGeometry args={[0.58, 0.78, 0.78]} />
          <meshStandardMaterial color="#c4b5a3" roughness={0.68} />
        </mesh>
        <mesh position={[0, 0.82, 0]}>
          <boxGeometry args={[0.62, 0.08, 0.82]} />
          <meshStandardMaterial color="#f2f4f7" roughness={0.2} />
        </mesh>
      </group>
    );
  }

  if (item.kind === 'wardrobe') {
    return (
      <group position={[avgX, 0, avgZ]}>
        <mesh position={[0, 0.74, 0]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[0.78, 1.48, 0.84]} />
          <meshStandardMaterial color="#75553b" roughness={0.75} />
        </mesh>
        <mesh position={[-0.4, 0.74, 0]}>
          <boxGeometry args={[0.03, 1.34, 0.03]} />
          <meshStandardMaterial color="#422f1f" roughness={0.6} />
        </mesh>
      </group>
    );
  }

  if (item.kind === 'lounger') {
    return (
      <group position={[avgX, 0, avgZ]}>
        <mesh position={[0, 0.2, 0]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[0.74, 0.14, 1.18]} />
          <meshStandardMaterial color="#e8e2d5" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.36, -0.44]} rotation={[0.5, 0, 0]}>
          <boxGeometry args={[0.72, 0.12, 0.46]} />
          <meshStandardMaterial color={item.color ?? '#e59a3c'} roughness={0.82} />
        </mesh>
        <mesh position={[0, 0.29, 0.14]}>
          <boxGeometry args={[0.64, 0.06, 0.72]} />
          <meshStandardMaterial color={item.color ?? '#e59a3c'} roughness={0.86} />
        </mesh>
      </group>
    );
  }

  return (
    <group position={[avgX, 0, avgZ]}>
      <mesh position={[0, 0.42, 0]} castShadow={!isSoftwareGl}>
        <boxGeometry args={[0.24, 0.84, 0.24]} />
        <meshStandardMaterial color="#5e4028" roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.05, 0]} castShadow={!isSoftwareGl}>
        <boxGeometry args={[0.92, 0.68, 0.92]} />
        <meshStandardMaterial color="#3c733d" roughness={0.88} />
      </mesh>
      <mesh position={[0.08, 1.48, -0.05]} castShadow={!isSoftwareGl}>
        <boxGeometry args={[0.62, 0.48, 0.62]} />
        <meshStandardMaterial color="#4e8c4c" roughness={0.86} />
      </mesh>
      <mesh position={[0.3, 1.12, 0.32]}>
        <boxGeometry args={[0.14, 0.14, 0.14]} />
        <meshStandardMaterial color="#eb8c67" roughness={0.7} />
      </mesh>
    </group>
  );
}

function SpeakerPedestalMesh({
  avgX,
  avgZ,
  hasActiveAlert,
  isSoftwareGl,
}: {
  avgX: number;
  avgZ: number;
  hasActiveAlert: boolean;
  isSoftwareGl: boolean;
}) {
  const waveInnerRef = useRef<THREE.Mesh>(null);
  const waveOuterRef = useRef<THREE.Mesh>(null);
  const phaseRef = useRef(0);

  useFrame((_, rawDelta) => {
    if (!hasActiveAlert) return;
    phaseRef.current += Math.min(rawDelta, 0.1);
    const t1 = (phaseRef.current * 0.95) % 1;
    const t2 = (phaseRef.current * 0.95 + 0.5) % 1;

    if (waveInnerRef.current) {
      const s = 0.7 + t1 * 1.9;
      waveInnerRef.current.scale.set(s, s, 1);
      (waveInnerRef.current.material as THREE.MeshBasicMaterial).opacity =
        (1 - t1) * 0.68;
    }
    if (waveOuterRef.current) {
      const s = 0.7 + t2 * 1.9;
      waveOuterRef.current.scale.set(s, s, 1);
      (waveOuterRef.current.material as THREE.MeshBasicMaterial).opacity =
        (1 - t2) * 0.68;
    }
  });

  return (
    <group position={[avgX, 0, avgZ]}>
      <mesh position={[0, 0.48, 0]} castShadow={!isSoftwareGl}>
        <boxGeometry args={[0.78, 0.96, 0.78]} />
        <meshStandardMaterial color="#252b38" roughness={0.5} metalness={0.3} />
      </mesh>
      <mesh position={[0, 0.98, 0]}>
        <boxGeometry args={[0.82, 0.06, 0.82]} />
        <meshStandardMaterial color="#c99846" roughness={0.28} metalness={0.75} />
      </mesh>
      <mesh position={[0.06, 1.1, 0.14]}>
        <boxGeometry args={[0.32, 0.16, 0.26]} />
        <meshStandardMaterial color="#c43838" roughness={0.3} />
      </mesh>
      <mesh position={[-0.14, 1.48, -0.14]}>
        <cylinderGeometry args={[0.05, 0.06, 0.95, 10]} />
        <meshStandardMaterial color="#3c4352" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[-0.02, 1.9, -0.02]} rotation={[0.2, 0.6, -Math.PI / 2]}>
        <coneGeometry args={[0.26, 0.44, 12]} />
        <meshStandardMaterial color="#d8dde6" metalness={0.5} roughness={0.28} />
      </mesh>
      <mesh position={[-0.14, 2.02, -0.14]}>
        <sphereGeometry args={[0.11, 12, 12]} />
        <meshStandardMaterial
          color={hasActiveAlert ? '#ff7b3b' : '#b88235'}
          emissive={hasActiveAlert ? '#f59e0b' : '#5e3c11'}
          emissiveIntensity={hasActiveAlert ? 2.1 : 0.4}
          roughness={0.2}
        />
      </mesh>

      {/* Pulsing 3D amber sound wave rings during active announcements & leaks */}
      {hasActiveAlert && (
        <group position={[0, 0.04, 0]}>
          <mesh ref={waveInnerRef} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.58, 0.72, 32]} />
            <meshBasicMaterial
              color="#f59e0b"
              transparent
              opacity={0.65}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
          <mesh ref={waveOuterRef} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.58, 0.72, 32]} />
            <meshBasicMaterial
              color="#fbbf24"
              transparent
              opacity={0.45}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}
    </group>
  );
}

/**
 * Ground-level 3D connection beam between active Scene Beat speaker and listener:
 * solid warm amber for public speech, dashed violet segments for SEGREDO whispers.
 */
function SceneConnectionBeam({
  speakerId,
  listenerId,
  isWhisper,
  anchorsRef,
}: {
  speakerId: string;
  listenerId: string;
  isWhisper: boolean;
  anchorsRef: MutableRefObject<Map<string, THREE.Vector3>>;
}) {
  const { invalidate } = useThree();
  const solidRef = useRef<THREE.Mesh>(null);
  const dashRefs = useRef<Array<THREE.Mesh | null>>([]);
  const phaseRef = useRef(0);

  useEffect(() => {
    invalidate();
  }, [speakerId, listenerId, isWhisper, invalidate]);

  useFrame((_, rawDelta) => {
    phaseRef.current += Math.min(rawDelta, 0.1);
    const a = anchorsRef.current.get(`resident:${speakerId}`);
    const b = anchorsRef.current.get(`resident:${listenerId}`);
    if (!a || !b) {
      if (solidRef.current) solidRef.current.visible = false;
      for (const d of dashRefs.current) {
        if (d) d.visible = false;
      }
      return;
    }

    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.45) {
      if (solidRef.current) solidRef.current.visible = false;
      for (const d of dashRefs.current) {
        if (d) d.visible = false;
      }
      return;
    }

    const angle = Math.atan2(dx, dz);
    const pad = 0.36;
    const usable = Math.max(0.2, dist - pad * 2);

    if (!isWhisper && solidRef.current) {
      solidRef.current.visible = true;
      // Raised to y=0.095 so the beam always sits cleanly above floor tiles & living room rug
      solidRef.current.position.set((a.x + b.x) / 2, 0.095, (a.z + b.z) / 2);
      solidRef.current.rotation.set(0, angle, 0);
      solidRef.current.scale.set(1, 1, usable);
      const pulse = 0.74 + 0.18 * Math.sin(phaseRef.current * 4.0);
      (solidRef.current.material as THREE.MeshBasicMaterial).opacity = pulse;
    } else if (isWhisper) {
      const dashCount = 6;
      const segLen = Math.min(0.48, (usable / dashCount) * 0.62);
      for (let i = 0; i < dashCount; i++) {
        const mesh = dashRefs.current[i];
        if (!mesh) continue;
        const frac = (i + 0.5) / dashCount;
        const t = (pad + usable * frac) / dist;
        mesh.visible = true;
        mesh.position.set(a.x + dx * t, 0.1, a.z + dz * t);
        mesh.rotation.set(0, angle, 0);
        mesh.scale.set(1, 1, segLen);
        const wave = 0.72 + 0.24 * Math.sin(phaseRef.current * 4.8 - i * 0.75);
        (mesh.material as THREE.MeshBasicMaterial).opacity = wave;
      }
    }
  });

  if (!isWhisper) {
    return (
      <mesh ref={solidRef} visible={false} renderOrder={4}>
        <boxGeometry args={[0.15, 0.024, 1]} />
        <meshBasicMaterial
          color="#f59e0b"
          transparent
          opacity={0.85}
          depthWrite={false}
        />
      </mesh>
    );
  }

  return (
    <group>
      {[0, 1, 2, 3, 4, 5].map((idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            dashRefs.current[idx] = el;
          }}
          visible={false}
          renderOrder={4}
        >
          <boxGeometry args={[0.14, 0.024, 1]} />
          <meshBasicMaterial
            color="#c084fc"
            transparent
            opacity={0.88}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}

function CameraController({
  preset,
  presetVersion,
  selectedResidentPos,
  directorTvMode,
  activeBeat,
  isSoftwareGl,
}: {
  preset: CameraPreset;
  presetVersion: number;
  selectedResidentPos: { x: number; z: number } | null;
  directorTvMode: boolean;
  activeBeat: SceneBeat | null;
  isSoftwareGl: boolean;
}) {
  const { camera, invalidate } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const desiredPosRef = useRef<THREE.Vector3 | null>(null);
  const desiredTargetRef = useRef<THREE.Vector3 | null>(null);
  const lastPresetRef = useRef('');
  const lastFocusRef = useRef('');
  const lastBeatIdRef = useRef('');

  // Manual resident click focus (runs before explicit preset override so Confessionário -> Sala do Aviso always wins)
  useEffect(() => {
    if (!selectedResidentPos) return;
    const sig = `${selectedResidentPos.x},${selectedResidentPos.z}`;
    if (sig === lastFocusRef.current) return;
    lastFocusRef.current = sig;

    const tx = selectedResidentPos.x + 0.5;
    const tz = selectedResidentPos.z + 0.5;
    desiredTargetRef.current = new THREE.Vector3(tx, 0.7, tz);
    desiredPosRef.current = new THREE.Vector3(tx + 10.5, 12.2, tz + 10.5);
    if (isSoftwareGl) invalidate();
  }, [selectedResidentPos, isSoftwareGl, invalidate]);

  // Manual camera preset buttons & explicit Confessionário room focus
  useEffect(() => {
    const sig = `${preset}:${presetVersion}`;
    if (sig === lastPresetRef.current) return;
    lastPresetRef.current = sig;
    const cfg = CAMERA_PRESETS[preset] ?? CAMERA_PRESETS.overview;
    desiredPosRef.current = new THREE.Vector3(...cfg.pos);
    desiredTargetRef.current = new THREE.Vector3(...cfg.target);
    if (isSoftwareGl) invalidate();
  }, [preset, presetVersion, isSoftwareGl, invalidate]);

  // Director (TV) cinematic pan toward the active scene beat's room with generous framing margin
  useEffect(() => {
    if (!directorTvMode || !activeBeat) return;
    if (activeBeat.turn <= 1 && !activeBeat.primaryResidentId) return;
    if (activeBeat.id === lastBeatIdRef.current) return;
    lastBeatIdRef.current = activeBeat.id;

    const overview = CAMERA_PRESETS.overview;
    const roomCenter = ROOM_CENTERS[activeBeat.roomId] ?? overview.target;

    // Gentle 32% pan + wide broadcast distance so walls and yard edge stay cleanly inside the frame
    const tx = THREE.MathUtils.lerp(overview.target[0], roomCenter[0], 0.32);
    const tz = THREE.MathUtils.lerp(overview.target[2], roomCenter[2], 0.32);

    desiredTargetRef.current = new THREE.Vector3(tx, -0.25, tz);
    desiredPosRef.current = new THREE.Vector3(tx + 24.8, 24.8, tz + 24.8);
    if (isSoftwareGl) invalidate();
  }, [directorTvMode, activeBeat, isSoftwareGl, invalidate]);

  useFrame((_, rawDelta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const dt = Math.min(rawDelta, 0.1);

    if (desiredPosRef.current && desiredTargetRef.current) {
      const alpha = 1 - Math.exp(-4.2 * dt);
      camera.position.lerp(desiredPosRef.current, alpha);
      controls.target.lerp(desiredTargetRef.current, alpha);
      controls.update();

      if (
        camera.position.distanceTo(desiredPosRef.current) < 0.08 &&
        controls.target.distanceTo(desiredTargetRef.current) < 0.05
      ) {
        desiredPosRef.current = null;
        desiredTargetRef.current = null;
      } else if (isSoftwareGl) {
        invalidate();
      }
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      target={CAMERA_PRESETS.overview.target}
      enableDamping={!isSoftwareGl}
      dampingFactor={0.08}
      minDistance={9}
      maxDistance={52}
      minPolarAngle={0.35}
      maxPolarAngle={Math.PI / 2.25}
      minAzimuthAngle={-0.35}
      maxAzimuthAngle={Math.PI / 2 + 0.35}
      onStart={() => {
        desiredPosRef.current = null;
        desiredTargetRef.current = null;
      }}
      onChange={() => {
        if (isSoftwareGl) invalidate();
      }}
    />
  );
}

export function House3D({
  house,
  selectedResidentId,
  cameraPreset,
  cameraPresetVersion,
  directorTvMode,
  activeBeat,
  showBubbles,
  rightSafeInset = 16,
  onSelectResident,
}: House3DProps) {
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const [contextLost, setContextLost] = useState(false);
  const [hoveredResidentId, setHoveredResidentId] = useState<string | null>(null);
  const [hoveredFridge, setHoveredFridge] = useState(false);
  const [pinnedFridge, setPinnedFridge] = useState(false);

  // Shared 3D world anchors + 2D overlay DOM element refs (zero drei <Html> roots!)
  const anchorsRef = useRef<Map<string, THREE.Vector3>>(new Map());
  const overlayElsRef = useRef<Map<string, HTMLDivElement>>(new Map());

  // Populate static anchors (room labels + fridge tooltip + Sala do Aviso loudspeaker anchor) once
  useEffect(() => {
    for (const room of STATIC_ROOM_LABELS) {
      anchorsRef.current.set(room.key, new THREE.Vector3(room.x, room.y, room.z));
    }
    anchorsRef.current.set('fridge', new THREE.Vector3(1.5, 2.02, 9.5));
    anchorsRef.current.set('speaker', new THREE.Vector3(18.5, 2.38, 2.5));
  }, []);

  const bindOverlayEl = (key: string) => (el: HTMLDivElement | null) => {
    if (el) {
      overlayElsRef.current.set(key, el);
    } else {
      overlayElsRef.current.delete(key);
    }
  };

  const activeResidents = useMemo(
    () => house.residents.filter((r) => !r.eliminated),
    [house.residents],
  );

  const selectedResident = useMemo(
    () => activeResidents.find((r) => r.id === selectedResidentId) ?? null,
    [activeResidents, selectedResidentId],
  );

  const isGlobalAnnouncementScene = Boolean(
    directorTvMode &&
      activeBeat &&
      !activeBeat.primaryResidentId &&
      (activeBeat.kind === 'director' ||
        (activeBeat.kind === 'house' && activeBeat.turn > 1)),
  );

  const hasActiveAlert = Boolean(
    isGlobalAnnouncementScene ||
      (house.activeAnnouncement &&
        house.activeAnnouncement.turn >= house.turn - 1),
  );

  // Director TV: STRICTLY 1 active speech bubble per scene (zero overlap!)
  // Visão Livre: at most 2 bubbles prioritized by selected resident + active beat
  const visibleBubbles = useMemo(() => {
    const map = new Map<
      string,
      { text: string; isWhisper: boolean; isPrimary: boolean }
    >();
    if (!showBubbles) return map;

    if (directorTvMode && activeBeat) {
      if (
        activeBeat.primaryResidentId &&
        activeBeat.speech &&
        activeBeat.kind !== 'action' &&
        activeResidents.some((r) => r.id === activeBeat.primaryResidentId)
      ) {
        map.set(activeBeat.primaryResidentId, {
          text: activeBeat.speech,
          isWhisper: activeBeat.kind === 'whisper',
          isPrimary: true,
        });
      }
      return map;
    }

    const priorityIds = [
      selectedResidentId,
      activeBeat?.primaryResidentId ?? null,
      activeBeat?.secondaryResidentId ?? null,
      ...activeResidents.map((r) => r.id),
    ].filter((id): id is string => Boolean(id));

    for (const id of priorityIds) {
      if (map.size >= 2) break;
      if (map.has(id)) continue;
      const resident = activeResidents.find((r) => r.id === id);
      if (resident && resident.currentSpeech) {
        map.set(id, {
          text: resident.currentSpeech,
          isWhisper: resident.currentAction === 'sussurrar',
          isPrimary: map.size === 0,
        });
      }
    }

    return map;
  }, [showBubbles, directorTvMode, activeBeat, selectedResidentId, activeResidents]);

  // Keep residents collapsed to tiny dots during BOTH spotlight dialogues AND global Alto-Falante scenes!
  const hasSpotlightScene = Boolean(
    directorTvMode &&
      activeBeat &&
      (activeBeat.primaryResidentId || isGlobalAnnouncementScene),
  );
  const showFridgeTooltip = hoveredFridge || pinnedFridge;

  const showConnectionBeam = Boolean(
    directorTvMode &&
      activeBeat?.primaryResidentId &&
      activeBeat?.secondaryResidentId &&
      activeBeat.primaryResidentId !== activeBeat.secondaryResidentId &&
      activeResidents.some((r) => r.id === activeBeat.primaryResidentId) &&
      activeResidents.some((r) => r.id === activeBeat.secondaryResidentId),
  );

  if (contextLost) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#09090B] p-6 text-center">
        <div className="max-w-sm space-y-2 rounded-xl border border-white/[0.08] bg-[#111113] p-5">
          <p className="text-sm font-semibold text-[#FAFAFA]">
            Contexto 3D reiniciando
          </p>
          <p className="text-xs text-[#A1A1AA]">
            A placa gráfica pausou a visualização da maquete. Clique abaixo para
            recarregar.
          </p>
          <button
            type="button"
            onClick={() => setContextLost(false)}
            className="mt-2 rounded-lg bg-[#F59E0B] px-3.5 py-2 text-xs font-semibold text-[#09090B] transition-colors hover:bg-[#FBBF24]"
          >
            Restaurar maquete 3D
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-[#09090B]"
      data-testid="house-3d-viewport"
    >
      <WebGLErrorBoundary onReset={() => setContextLost(false)}>
        <Canvas
          frameloop={isSoftwareGl ? 'demand' : 'always'}
          dpr={isSoftwareGl ? 1 : [1, 2]}
          shadows={isSoftwareGl ? false : 'percentage'}
          camera={{
            position: CAMERA_PRESETS.overview.pos,
            fov: 30,
            near: 1.0,
            far: 150,
          }}
          gl={{
            antialias: !isSoftwareGl,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.08,
          }}
          onCreated={({ gl }) => {
            gl.outputColorSpace = THREE.SRGBColorSpace;
            if (!isSoftwareGl) {
              gl.shadowMap.type = THREE.PCFShadowMap;
            }
            const dom = gl.domElement;
            dom.addEventListener('webglcontextlost', (e) => {
              e.preventDefault();
              setContextLost(true);
            });
            dom.addEventListener('webglcontextrestored', () => {
              setContextLost(false);
            });
          }}
          onPointerMissed={() => setPinnedFridge(false)}
        >
          <SceneEnvironment phase={house.phase} />
          <SoftwareGlPacer active={isSoftwareGl} />
          <LightingRig
            phase={house.phase}
            powerOutage={house.powerOutageTurns > 0}
            isSoftwareGl={isSoftwareGl}
          />

          <FloorAndWalls isSoftwareGl={isSoftwareGl} />

          {FURNITURE.map((item) => (
            <FurnitureProp
              key={item.id}
              item={item}
              powerOutage={house.powerOutageTurns > 0}
              hasActiveAlert={hasActiveAlert}
              isSoftwareGl={isSoftwareGl}
              onHoverFridge={setHoveredFridge}
              onToggleFridgePin={() => setPinnedFridge((p) => !p)}
            />
          ))}

          {activeResidents.map((resident) => {
            let sceneRole: ResidentSceneRole = 'none';
            if (directorTvMode && activeBeat) {
              if (activeBeat.primaryResidentId === resident.id) {
                sceneRole = 'speaker';
              } else if (activeBeat.secondaryResidentId === resident.id) {
                sceneRole = 'listener';
              }
            }
            return (
              <ResidentMesh
                key={resident.id}
                resident={resident}
                isSelected={resident.id === selectedResidentId}
                sceneRole={sceneRole}
                isSoftwareGl={isSoftwareGl}
                anchorsRef={anchorsRef}
                onSelect={onSelectResident}
                onHoverChange={setHoveredResidentId}
              />
            );
          })}

          {showConnectionBeam &&
            activeBeat?.primaryResidentId &&
            activeBeat?.secondaryResidentId && (
              <SceneConnectionBeam
                speakerId={activeBeat.primaryResidentId}
                listenerId={activeBeat.secondaryResidentId}
                isWhisper={activeBeat.kind === 'whisper'}
                anchorsRef={anchorsRef}
              />
            )}

          <CameraController
            preset={cameraPreset}
            presetVersion={cameraPresetVersion}
            selectedResidentPos={selectedResident ? selectedResident.position : null}
            directorTvMode={directorTvMode}
            activeBeat={activeBeat}
            isSoftwareGl={isSoftwareGl}
          />
          <OverlayProjector
            anchorsRef={anchorsRef}
            overlayElsRef={overlayElsRef}
            rightSafeInset={rightSafeInset}
            featuredPairKeys={
              directorTvMode &&
              activeBeat?.primaryResidentId &&
              activeBeat?.secondaryResidentId &&
              activeBeat.primaryResidentId !== activeBeat.secondaryResidentId
                ? [
                    `resident:${activeBeat.primaryResidentId}`,
                    `resident:${activeBeat.secondaryResidentId}`,
                  ]
                : null
            }
          />
        </Canvas>
      </WebGLErrorBoundary>

      {/* Sibling 2D Screen-Projected Overlay Layer (zero drei <Html> roots) */}
      <div
        aria-label="Etiquetas e balões da casa"
        className="pointer-events-none absolute inset-0 z-10 overflow-hidden select-none"
      >
        {/* Subtle room labels with floor-matched contrast (no heavy box!) */}
        {STATIC_ROOM_LABELS.map((room) => (
          <div
            key={room.key}
            ref={bindOverlayEl(room.key)}
            style={{ visibility: 'hidden' }}
            className="absolute top-0 left-0 will-change-transform"
          >
            <span
              className={`text-xs font-semibold tracking-[0.12em] uppercase whitespace-nowrap ${room.className}`}
            >
              {room.label}
            </span>
          </div>
        ))}

        {/* Fridge tooltip — ONLY visible on hover or click */}
        <div
          ref={bindOverlayEl('fridge')}
          style={{ visibility: 'hidden' }}
          className="absolute top-0 left-0 z-20 will-change-transform"
        >
          {showFridgeTooltip && (
            <div className="flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#111114]/88 px-2.5 py-1.5 font-mono text-xs font-medium text-[#FAFAFA] tabular-nums whitespace-nowrap shadow-[0_12px_32px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-xl">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  house.foodStock <= 4 ? 'bg-[#F43F5E]' : 'bg-[#10B981]'
                }`}
              />
              <span className="text-[#B4B4BE]">Geladeira</span>
              <span
                className={
                  house.foodStock <= 4 ? 'text-[#F43F5E]' : 'text-[#FAFAFA]'
                }
              >
                {house.foodStock}
              </span>
            </div>
          )}
        </div>

        {/* Pulsing Amber Indicator over Sala do Aviso during Global Announcements & Leaks */}
        <div
          ref={bindOverlayEl('speaker')}
          style={{ visibility: 'hidden' }}
          className="absolute top-0 left-0 z-30 will-change-transform"
        >
          {isGlobalAnnouncementScene && activeBeat && (
            <div
              data-testid="speaker-broadcast-wave"
              className="relative flex flex-col items-center"
            >
              <span
                aria-hidden="true"
                className="animate-speaker-wave pointer-events-none absolute -inset-2 rounded-full border border-[#F59E0B]/60"
              />
              <div className="relative flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-[#111114]/88 px-3 py-1 text-xs font-medium text-[#FAFAFA] shadow-[0_12px_32px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-xl whitespace-nowrap">
                <Radio className="h-3.5 w-3.5 text-[#F59E0B]" />
                <span>{activeBeat.speakerName}</span>
                <span className="h-1.5 w-1.5 rounded-full bg-[#F59E0B]" />
              </div>
            </div>
          )}
        </div>

        {/* Active Resident Overlays: Studio Dark dark-glass speech bubbles & compact 6px-dot name capsules */}
        {activeResidents.map((resident) => {
          const shortName = getShortResidentName(resident.nickname);
          const miniStatus = getResidentMiniStatus(resident);
          const bubble = visibleBubbles.get(resident.id);
          const isSelected = resident.id === selectedResidentId;
          const isSpeaker =
            directorTvMode && activeBeat?.primaryResidentId === resident.id;
          const isListener =
            directorTvMode && activeBeat?.secondaryResidentId === resident.id;
          const isHovered = hoveredResidentId === resident.id;
          const isFeatured =
            isSpeaker || isListener || isSelected || isHovered || Boolean(bubble);
          const collapseToDot = hasSpotlightScene && !isFeatured;
          const showFloatingDelta = Boolean(
            directorTvMode &&
              activeBeat &&
              activeBeat.deltaAffinity !== 0 &&
              activeBeat.secondaryResidentId === resident.id,
          );

          return (
            <div
              key={resident.id}
              ref={bindOverlayEl(`resident:${resident.id}`)}
              style={{ visibility: 'hidden' }}
              className={`absolute top-0 left-0 flex flex-col items-center will-change-transform ${
                isSpeaker || isHovered
                  ? 'z-30'
                  : isListener || isSelected || bubble
                    ? 'z-20'
                    : 'z-10'
              }`}
            >
              {/* Floating Affinity Delta (+8 / -10) rising above affected resident */}
              {showFloatingDelta && activeBeat && (
                <span
                  key={`delta-${activeBeat.id}`}
                  data-testid="floating-affinity-delta"
                  className={`animate-float-delta pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 rounded-full border border-white/[0.11] bg-[#111114]/90 px-2 py-0.5 font-mono text-[11px] font-semibold shadow-lg backdrop-blur-xl tabular-nums ${
                    activeBeat.deltaAffinity > 0
                      ? 'text-[#10B981]'
                      : 'text-[#F43F5E]'
                  }`}
                >
                  {activeBeat.deltaAffinity > 0
                    ? `+${activeBeat.deltaAffinity}`
                    : activeBeat.deltaAffinity}
                </span>
              )}

              {/* Clamped Animated Studio Speech Bubble (never overflows viewport edges or HUD islands) */}
              <div
                data-speech-bubble-clamp
                className="pointer-events-none flex justify-center will-change-transform"
              >
                <AnimatePresence mode="wait">
                  {bubble && (
                    <motion.button
                      key={`${resident.id}-${bubble.text.slice(0, 24)}`}
                      type="button"
                      data-testid="resident-speech-bubble"
                      initial={{ opacity: 0, y: 6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 3, scale: 0.96 }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      onClick={() => onSelectResident(resident.id)}
                      className={`pointer-events-auto relative mb-2 min-w-[172px] max-w-[300px] rounded-xl border bg-[#111114]/88 px-3.5 py-2.5 text-left text-[13px] leading-snug text-[#FAFAFA] shadow-[0_16px_42px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-xl transition-colors hover:bg-[#18181D]/92 ${
                        bubble.isWhisper
                          ? 'border-[#A855F7]/30 italic'
                          : 'border-white/[0.11]'
                      }`}
                    >
                      {bubble.isWhisper && (
                        <span className="mb-1.5 flex items-center gap-1.5 border-b border-dashed border-[#A855F7]/35 pb-1 font-mono text-[10px] font-medium not-italic tracking-wider text-[#C084FC] uppercase">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#A855F7]" />
                          <Lock className="h-3 w-3" />
                          Segredo
                        </span>
                      )}
                      <span className="block whitespace-normal break-words text-[#FAFAFA]">
                        {bubble.text}
                      </span>
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>

              {/* Hover-only stats tooltip (full name, mood, energy, hunger) */}
              {isHovered && !bubble && (
                <div className="mb-1.5 flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#111114]/88 px-2.5 py-1 text-xs text-[#B4B4BE] whitespace-nowrap shadow-[0_12px_32px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-xl tabular-nums">
                  <span className="font-medium text-[#FAFAFA]">
                    {resident.nickname}
                  </span>
                  <span className="text-white/20">·</span>
                  <span>{getResidentMoodWord(resident.mood)}</span>
                  <span className="text-white/20">·</span>
                  <span className="inline-flex items-center gap-1 font-mono text-[#FAFAFA]">
                    <Zap className="h-3 w-3 text-[#B4B4BE]" />
                    {resident.energy}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[#FAFAFA]">
                    <Utensils className="h-3 w-3 text-[#B4B4BE]" />
                    {resident.hunger}
                  </span>
                </div>
              )}

              {/* Off-scene resident in Director TV -> tiny discrete dot to eliminate tag piling */}
              {collapseToDot ? (
                <button
                  type="button"
                  data-resident-overlay={resident.id}
                  aria-label={resident.nickname}
                  onClick={() => onSelectResident(resident.id)}
                  onMouseEnter={() => setHoveredResidentId(resident.id)}
                  onMouseLeave={() => setHoveredResidentId(null)}
                  title={`${resident.nickname} — ${getResidentMoodWord(resident.mood)} | Energia ${resident.energy} | Fome ${resident.hunger}`}
                  className="pointer-events-auto flex items-center justify-center rounded-full border border-white/15 bg-[#18181B]/85 p-1 opacity-75 shadow backdrop-blur-sm transition-all hover:scale-125 hover:opacity-100"
                >
                  <span
                    className="block h-2 w-2 rounded-full"
                    style={{ backgroundColor: resident.appearance.shirtColor }}
                  />
                </button>
              ) : (
                /* Compact Studio Dark Name Tag: #18181B/90 + 6px dot + hairline border */
                <button
                  type="button"
                  data-resident-overlay={resident.id}
                  onClick={() => onSelectResident(resident.id)}
                  onMouseEnter={() => setHoveredResidentId(resident.id)}
                  onMouseLeave={() => setHoveredResidentId(null)}
                  title={`${resident.nickname} — ${getResidentMoodWord(resident.mood)} | Energia ${resident.energy} | Fome ${resident.hunger}`}
                  className={`pointer-events-auto flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium tracking-tight whitespace-nowrap backdrop-blur-md transition-colors ${
                    isSpeaker
                      ? 'border-white/25 bg-[#18181B]/95 text-[#FAFAFA] shadow-lg'
                      : isSelected
                        ? 'border-white/20 bg-[#18181B]/95 text-[#FAFAFA] shadow-md'
                        : isListener
                          ? 'border-white/15 bg-[#18181B]/90 text-[#E4E4E7]'
                          : 'border-white/[0.08] bg-[#18181B]/88 text-[#E4E4E7] hover:border-white/20 hover:bg-[#222226]/95 hover:text-[#FAFAFA]'
                  }`}
                >
                  <span
                    className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: resident.appearance.shirtColor }}
                  />
                  <span>{shortName}</span>
                  {showFloatingDelta && activeBeat && (
                    <span
                      data-testid="persistent-affinity-delta"
                      className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] font-semibold tabular-nums ${
                        activeBeat.deltaAffinity > 0
                          ? 'bg-emerald-500/20 text-[#10B981]'
                          : 'bg-rose-500/20 text-[#F43F5E]'
                      }`}
                    >
                      {activeBeat.deltaAffinity > 0
                        ? `+${activeBeat.deltaAffinity}`
                        : activeBeat.deltaAffinity}
                    </span>
                  )}
                  {miniStatus && (
                    <span
                      className="inline-flex items-center opacity-85"
                      aria-label={miniStatus.label}
                    >
                      {renderMiniStatusIcon(miniStatus.kind, 'h-3 w-3')}
                    </span>
                  )}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
