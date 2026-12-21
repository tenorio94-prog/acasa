import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { BEDS } from '../simulation/grid';
import type { ResidentState } from '../simulation/types';

export type ResidentSceneRole = 'speaker' | 'listener' | 'none';

interface ResidentMeshProps {
  resident: ResidentState;
  isSelected: boolean;
  sceneRole: ResidentSceneRole;
  isSoftwareGl: boolean;
  anchorsRef: MutableRefObject<Map<string, THREE.Vector3>>;
  onSelect: (id: string) => void;
  onHoverChange: (id: string | null) => void;
}

/**
 * Returns a discrete mini icon ONLY when a notable status is active
 * (sleeping, eating, whispering, or irritated/conflict).
 */
export type ResidentMiniStatusKind = 'sleep' | 'eat' | 'whisper' | 'angry';

export function getResidentMiniStatus(resident: ResidentState): {
  kind: ResidentMiniStatusKind;
  label: string;
} | null {
  if (resident.occupyingBedId || resident.currentAction === 'dormir') {
    return { kind: 'sleep', label: 'Dormindo' };
  }
  if (resident.currentAction === 'comer') {
    return { kind: 'eat', label: 'Comendo' };
  }
  if (resident.currentAction === 'sussurrar') {
    return { kind: 'whisper', label: 'Sussurrando' };
  }
  if (resident.mood <= 38) {
    return { kind: 'angry', label: 'Irritado' };
  }
  return null;
}

export function getResidentMoodWord(mood: number): string {
  if (mood <= 35) return 'Irritado';
  if (mood <= 52) return 'Tenso';
  if (mood >= 78) return 'Animado';
  return 'Tranquilo';
}

export function ResidentMesh({
  resident,
  isSelected,
  sceneRole,
  isSoftwareGl,
  anchorsRef,
  onSelect,
  onHoverChange,
}: ResidentMeshProps) {
  const { invalidate } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const bodyPivotRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Mesh>(null);
  const rightLegRef = useRef<THREE.Mesh>(null);
  const leftArmRef = useRef<THREE.Mesh>(null);
  const rightArmRef = useRef<THREE.Mesh>(null);
  const speakerRingRef = useRef<THREE.Mesh>(null);
  const speakerHaloRef = useRef<THREE.Mesh>(null);

  const currentPosRef = useRef(
    new THREE.Vector3(resident.position.x + 0.5, 0, resident.position.z + 0.5),
  );
  const waypointsRef = useRef<THREE.Vector3[]>([]);
  const walkCycleRef = useRef(0);
  const elapsedRef = useRef(0);
  const lastPathSignatureRef = useRef('');
  const anchorKey = `resident:${resident.id}`;

  const bedTransform = useMemo(() => {
    if (!resident.occupyingBedId) return null;
    const bed = BEDS.find((b) => b.id === resident.occupyingBedId);
    if (!bed) return null;
    const avgX =
      bed.tiles.reduce((acc, t) => acc + t.x, 0) / bed.tiles.length + 0.5;
    const avgZ =
      bed.tiles.reduce((acc, t) => acc + t.z, 0) / bed.tiles.length + 0.5;
    return { x: avgX, z: avgZ, facing: bed.facing };
  }, [resident.occupyingBedId]);

  // Register initial anchor immediately so 2D overlay positions correctly on Frame 1
  useEffect(() => {
    const anchor =
      anchorsRef.current.get(anchorKey) ?? new THREE.Vector3();
    anchor.set(
      currentPosRef.current.x,
      bedTransform ? 1.15 : 1.72,
      currentPosRef.current.z,
    );
    anchorsRef.current.set(anchorKey, anchor);
    return () => {
      anchorsRef.current.delete(anchorKey);
    };
  }, [anchorKey, anchorsRef, bedTransform]);

  useEffect(() => {
    const sig = `${resident.position.x},${resident.position.z}|${resident.path
      .map((p) => `${p.x},${p.z}`)
      .join(';')}|${resident.occupyingBedId ?? ''}`;
    if (sig === lastPathSignatureRef.current) return;
    lastPathSignatureRef.current = sig;

    const pts = resident.path.map(
      (p) => new THREE.Vector3(p.x + 0.5, 0, p.z + 0.5),
    );
    if (pts.length === 0) {
      pts.push(
        new THREE.Vector3(
          resident.position.x + 0.5,
          0,
          resident.position.z + 0.5,
        ),
      );
    }
    if (bedTransform) {
      pts.push(new THREE.Vector3(bedTransform.x, 0, bedTransform.z));
    }
    waypointsRef.current = pts;
    if (isSoftwareGl) invalidate();
  }, [
    resident.position,
    resident.path,
    resident.occupyingBedId,
    bedTransform,
    isSoftwareGl,
    invalidate,
  ]);

  useFrame((_, rawDelta) => {
    const group = groupRef.current;
    if (!group) return;

    const dt = Math.min(rawDelta, 0.12);
    elapsedRef.current += dt;
    const speed = 4.2;
    let isMoving = false;

    if (waypointsRef.current.length > 0) {
      const target = waypointsRef.current[0];
      const cur = currentPosRef.current;
      const dx = target.x - cur.x;
      const dz = target.z - cur.z;
      const dist = Math.hypot(dx, dz);

      if (dist <= speed * dt + 0.02) {
        cur.set(target.x, 0, target.z);
        waypointsRef.current.shift();
        if (waypointsRef.current.length > 0) {
          isMoving = true;
        }
      } else {
        const step = (speed * dt) / dist;
        cur.x += dx * step;
        cur.z += dz * step;
        isMoving = true;

        const targetAngle = Math.atan2(dx, dz);
        let angleDiff = targetAngle - group.rotation.y;
        while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
        while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
        group.rotation.y += angleDiff * Math.min(1, dt * 10);
      }
    }

    const sleepingNow = Boolean(bedTransform) && waypointsRef.current.length === 0;

    group.position.x = currentPosRef.current.x;
    group.position.z = currentPosRef.current.z;
    group.position.y = sleepingNow ? 0.42 : 0;

    // Sync 2D projected overlay anchor with character's real-time 3D head
    let anchor = anchorsRef.current.get(anchorKey);
    if (!anchor) {
      anchor = new THREE.Vector3();
      anchorsRef.current.set(anchorKey, anchor);
    }
    anchor.set(
      currentPosRef.current.x,
      sleepingNow ? 1.18 : 1.72,
      currentPosRef.current.z,
    );

    // Animate pulsing luminous floor spotlight ring when actively speaking in scene
    if (speakerRingRef.current && speakerHaloRef.current) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedRef.current * 4.4);
      const innerScale = 1 + pulse * 0.08;
      const haloScale = 1 + pulse * 0.22;
      speakerRingRef.current.scale.set(innerScale, innerScale, 1);
      speakerHaloRef.current.scale.set(haloScale, haloScale, 1);
      const haloMat = speakerHaloRef.current.material as THREE.MeshBasicMaterial;
      haloMat.opacity = 0.42 - pulse * 0.22;
    }

    if (bodyPivotRef.current) {
      if (sleepingNow && bedTransform) {
        bodyPivotRef.current.rotation.x = THREE.MathUtils.damp(
          bodyPivotRef.current.rotation.x,
          -Math.PI / 2,
          8,
          dt,
        );
        bodyPivotRef.current.position.y = 0.16;
        group.rotation.y = bedTransform.facing;
      } else {
        const isSpotlightSpeaker = !isMoving && sceneRole === 'speaker';
        const targetPitch = isSpotlightSpeaker
          ? Math.sin(elapsedRef.current * 4.6) * 0.065
          : 0;
        bodyPivotRef.current.rotation.x = THREE.MathUtils.damp(
          bodyPivotRef.current.rotation.x,
          targetPitch,
          10,
          dt,
        );
        const bob = isMoving
          ? Math.abs(Math.sin(walkCycleRef.current * 2)) * 0.06
          : isSpotlightSpeaker
            ? Math.abs(Math.sin(elapsedRef.current * 4.8)) * 0.052
            : Math.sin(elapsedRef.current * 2.2 + resident.age) * 0.014;
        bodyPivotRef.current.position.y = bob;
      }
    }

    if (isMoving) {
      walkCycleRef.current += dt * 7.5;
      const swing = Math.sin(walkCycleRef.current) * 0.55;
      if (leftLegRef.current) leftLegRef.current.rotation.x = swing;
      if (rightLegRef.current) rightLegRef.current.rotation.x = -swing;
      if (leftArmRef.current) leftArmRef.current.rotation.x = -swing * 0.7;
      if (rightArmRef.current) rightArmRef.current.rotation.x = swing * 0.7;
    } else {
      const talking =
        !sleepingNow &&
        (sceneRole === 'speaker' ||
          resident.currentAction === 'falar' ||
          resident.currentAction === 'sussurrar' ||
          resident.currentAction === 'comer');
      const gesture = talking
        ? Math.sin(elapsedRef.current * 5.2 + resident.age) * 0.25 - 0.35
        : 0;
      if (leftLegRef.current) leftLegRef.current.rotation.x *= 0.85;
      if (rightLegRef.current) rightLegRef.current.rotation.x *= 0.85;
      if (leftArmRef.current) leftArmRef.current.rotation.x = gesture * 0.5;
      if (rightArmRef.current) rightArmRef.current.rotation.x = gesture;
    }
  });

  const { shirtColor, pantsColor, skinColor, hairColor, accessory } =
    resident.appearance;

  return (
    <group
      ref={groupRef}
      position={[resident.position.x + 0.5, 0, resident.position.z + 0.5]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(resident.id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
        onHoverChange(resident.id);
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'default';
        onHoverChange(null);
      }}
    >
      {/* Ground contact shadow */}
      {!bedTransform && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.018, 0]}>
          <circleGeometry args={[0.32, 16]} />
          <meshBasicMaterial
            color="#0b0d12"
            transparent
            opacity={0.34}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Pulsing luminous floor ring for current Scene Beat speaker */}
      {sceneRole === 'speaker' && (
        <group position={[0, 0.032, 0]}>
          <mesh ref={speakerRingRef} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.42, 0.56, 28]} />
            <meshBasicMaterial
              color="#f5b342"
              transparent
              opacity={0.95}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
          <mesh ref={speakerHaloRef} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.58, 0.78, 28]} />
            <meshBasicMaterial
              color="#ffd685"
              transparent
              opacity={0.38}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}

      {/* Subtle floor ring for current Scene Beat listener/target */}
      {sceneRole === 'listener' && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.029, 0]}>
          <ringGeometry args={[0.4, 0.51, 24]} />
          <meshBasicMaterial
            color="#6cc7eb"
            transparent
            opacity={0.68}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Manual selection ring when clicked (if not already spotlight speaker) */}
      {isSelected && sceneRole !== 'speaker' && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.027, 0]}>
          <ringGeometry args={[0.36, 0.45, 24]} />
          <meshBasicMaterial
            color="#e59a3c"
            transparent
            opacity={0.85}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Composite Voxel / Low-Poly Character Group */}
      <group ref={bodyPivotRef}>
        <mesh
          ref={leftLegRef}
          position={[-0.1, 0.22, 0]}
          castShadow={!isSoftwareGl}
        >
          <boxGeometry args={[0.14, 0.36, 0.16]} />
          <meshStandardMaterial color={pantsColor} roughness={0.82} />
        </mesh>
        <mesh
          ref={rightLegRef}
          position={[0.1, 0.22, 0]}
          castShadow={!isSoftwareGl}
        >
          <boxGeometry args={[0.14, 0.36, 0.16]} />
          <meshStandardMaterial color={pantsColor} roughness={0.82} />
        </mesh>

        <mesh position={[0, 0.62, 0]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[0.42, 0.48, 0.24]} />
          <meshStandardMaterial color={shirtColor} roughness={0.68} />
        </mesh>

        {accessory === 'apron' && (
          <mesh position={[0, 0.54, 0.13]}>
            <boxGeometry args={[0.32, 0.46, 0.03]} />
            <meshStandardMaterial color="#f5f1e8" roughness={0.85} />
          </mesh>
        )}

        <mesh position={[0, 0.41, 0]}>
          <boxGeometry args={[0.43, 0.06, 0.25]} />
          <meshStandardMaterial color="#1f1e24" roughness={0.45} metalness={0.2} />
        </mesh>

        <mesh
          ref={leftArmRef}
          position={[-0.28, 0.61, 0]}
          castShadow={!isSoftwareGl}
        >
          <boxGeometry args={[0.12, 0.42, 0.14]} />
          <meshStandardMaterial color={shirtColor} roughness={0.72} />
        </mesh>
        <mesh
          ref={rightArmRef}
          position={[0.28, 0.61, 0]}
          castShadow={!isSoftwareGl}
        >
          <boxGeometry args={[0.12, 0.42, 0.14]} />
          <meshStandardMaterial color={shirtColor} roughness={0.72} />
        </mesh>

        <mesh position={[0, 1.07, 0]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[0.38, 0.38, 0.38]} />
          <meshStandardMaterial color={skinColor} roughness={0.76} />
        </mesh>

        <mesh position={[-0.085, 1.09, 0.195]}>
          <boxGeometry args={[0.05, 0.06, 0.02]} />
          <meshStandardMaterial color="#16181e" roughness={0.2} />
        </mesh>
        <mesh position={[0.085, 1.09, 0.195]}>
          <boxGeometry args={[0.05, 0.06, 0.02]} />
          <meshStandardMaterial color="#16181e" roughness={0.2} />
        </mesh>

        <mesh position={[0, 1.24, -0.02]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[0.41, 0.12, 0.41]} />
          <meshStandardMaterial color={hairColor} roughness={0.85} />
        </mesh>

        {accessory === 'glasses' && (
          <group position={[0, 1.09, 0.205]}>
            <mesh position={[-0.085, 0, 0]}>
              <boxGeometry args={[0.11, 0.08, 0.02]} />
              <meshStandardMaterial color="#1a1d24" metalness={0.6} roughness={0.25} />
            </mesh>
            <mesh position={[0.085, 0, 0]}>
              <boxGeometry args={[0.11, 0.08, 0.02]} />
              <meshStandardMaterial color="#1a1d24" metalness={0.6} roughness={0.25} />
            </mesh>
            <mesh position={[0, 0.01, 0]}>
              <boxGeometry args={[0.06, 0.02, 0.02]} />
              <meshStandardMaterial color="#1a1d24" metalness={0.6} roughness={0.25} />
            </mesh>
          </group>
        )}

        {accessory === 'beanie' && (
          <mesh position={[0, 1.32, 0]}>
            <boxGeometry args={[0.42, 0.14, 0.42]} />
            <meshStandardMaterial color="#b84a32" roughness={0.9} />
          </mesh>
        )}

        {accessory === 'cap' && (
          <group>
            <mesh position={[0, 1.3, 0]}>
              <boxGeometry args={[0.42, 0.1, 0.42]} />
              <meshStandardMaterial color="#2f4f73" roughness={0.75} />
            </mesh>
            <mesh position={[0, 1.25, 0.22]}>
              <boxGeometry args={[0.34, 0.04, 0.16]} />
              <meshStandardMaterial color="#243c57" roughness={0.75} />
            </mesh>
          </group>
        )}

        {accessory === 'bun' && (
          <mesh position={[0, 1.35, -0.14]}>
            <boxGeometry args={[0.18, 0.16, 0.18]} />
            <meshStandardMaterial color={hairColor} roughness={0.85} />
          </mesh>
        )}

        {accessory === 'afro' && (
          <mesh position={[0, 1.28, -0.02]}>
            <boxGeometry args={[0.52, 0.28, 0.48]} />
            <meshStandardMaterial color={hairColor} roughness={0.92} />
          </mesh>
        )}

        {accessory === 'bob' && (
          <>
            <mesh position={[-0.2, 1.08, -0.02]}>
              <boxGeometry args={[0.06, 0.34, 0.38]} />
              <meshStandardMaterial color={hairColor} roughness={0.8} />
            </mesh>
            <mesh position={[0.2, 1.08, -0.02]}>
              <boxGeometry args={[0.06, 0.34, 0.38]} />
              <meshStandardMaterial color={hairColor} roughness={0.8} />
            </mesh>
          </>
        )}

        {accessory === 'spiky' && (
          <group position={[0, 1.33, 0.02]}>
            <mesh position={[-0.08, 0, 0.04]}>
              <boxGeometry args={[0.08, 0.12, 0.1]} />
              <meshStandardMaterial color={hairColor} roughness={0.8} />
            </mesh>
            <mesh position={[0.05, 0.02, -0.02]}>
              <boxGeometry args={[0.1, 0.14, 0.1]} />
              <meshStandardMaterial color={hairColor} roughness={0.8} />
            </mesh>
          </group>
        )}

        {accessory === 'headband' && (
          <mesh position={[0, 1.2, 0]}>
            <boxGeometry args={[0.42, 0.06, 0.42]} />
            <meshStandardMaterial color="#e5533c" roughness={0.7} />
          </mesh>
        )}

        {accessory === 'headphones' && (
          <group>
            <mesh position={[0, 1.33, 0]}>
              <boxGeometry args={[0.45, 0.05, 0.08]} />
              <meshStandardMaterial color="#2a2d36" metalness={0.5} roughness={0.35} />
            </mesh>
            <mesh position={[-0.23, 1.1, 0]}>
              <boxGeometry args={[0.07, 0.16, 0.14]} />
              <meshStandardMaterial color="#e59a3c" metalness={0.3} roughness={0.4} />
            </mesh>
            <mesh position={[0.23, 1.1, 0]}>
              <boxGeometry args={[0.07, 0.16, 0.14]} />
              <meshStandardMaterial color="#e59a3c" metalness={0.3} roughness={0.4} />
            </mesh>
          </group>
        )}
      </group>
    </group>
  );
}
