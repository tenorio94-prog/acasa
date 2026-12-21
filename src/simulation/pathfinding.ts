import {
  GRID_HEIGHT,
  GRID_WIDTH,
  HOUSE_GRID,
  isInBounds,
  isWalkable,
  type TileKind,
} from './grid';
import type { GridPoint } from './types';

function keyOf(x: number, z: number): string {
  return `${x},${z}`;
}

export function manhattanDistance(a: GridPoint, b: GridPoint): number {
  return Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
}

export function euclideanDistance(a: GridPoint, b: GridPoint): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/**
 * Finds the nearest walkable tile to any arbitrary (possibly out-of-bounds or blocked) coordinate.
 */
export function findNearestWalkableTile(
  target: GridPoint,
  blockedKeys?: Set<string>,
  grid: TileKind[][] = HOUSE_GRID,
): GridPoint {
  const startX = Math.max(0, Math.min(GRID_WIDTH - 1, Math.round(target.x)));
  const startZ = Math.max(0, Math.min(GRID_HEIGHT - 1, Math.round(target.z)));

  if (
    isWalkable(startX, startZ, grid) &&
    (!blockedKeys || !blockedKeys.has(keyOf(startX, startZ)))
  ) {
    return { x: startX, z: startZ };
  }

  const visited = new Set<string>([keyOf(startX, startZ)]);
  const queue: GridPoint[] = [{ x: startX, z: startZ }];
  const dirs = [
    { x: 1, z: 0 },
    { x: -1, z: 0 },
    { x: 0, z: 1 },
    { x: 0, z: -1 },
  ];

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const d of dirs) {
      const nx = current.x + d.x;
      const nz = current.z + d.z;
      if (!isInBounds(nx, nz)) continue;
      const k = keyOf(nx, nz);
      if (visited.has(k)) continue;
      visited.add(k);

      if (isWalkable(nx, nz, grid) && (!blockedKeys || !blockedKeys.has(k))) {
        return { x: nx, z: nz };
      }
      queue.push({ x: nx, z: nz });
    }
  }

  // Fallback to guaranteed open corridor tile
  return { x: 8, z: 7 };
}

/**
 * Simple A* pathfinding on the 22x16 grid (4-directional so residents never clip wall corners).
 * Returns an array of tiles from the step after `start` to `goal` (inclusive).
 */
export function findPathAStar(
  start: GridPoint,
  rawGoal: GridPoint,
  grid: TileKind[][] = HOUSE_GRID,
  softAvoidKeys?: Set<string>,
): GridPoint[] {
  const sx = Math.max(0, Math.min(GRID_WIDTH - 1, Math.round(start.x)));
  const sz = Math.max(0, Math.min(GRID_HEIGHT - 1, Math.round(start.z)));

  const safeStart = isWalkable(sx, sz, grid)
    ? { x: sx, z: sz }
    : findNearestWalkableTile({ x: sx, z: sz }, undefined, grid);

  const goal = findNearestWalkableTile(rawGoal, undefined, grid);

  if (safeStart.x === goal.x && safeStart.z === goal.z) {
    return [];
  }

  const startKey = keyOf(safeStart.x, safeStart.z);
  const goalKey = keyOf(goal.x, goal.z);

  const openSet = new Set<string>([startKey]);
  const cameFrom = new Map<string, GridPoint>();
  const gScore = new Map<string, number>([[startKey, 0]]);
  const fScore = new Map<string, number>([
    [startKey, manhattanDistance(safeStart, goal)],
  ]);

  const coordsMap = new Map<string, GridPoint>([[startKey, safeStart]]);

  const dirs = [
    { x: 1, z: 0 },
    { x: -1, z: 0 },
    { x: 0, z: 1 },
    { x: 0, z: -1 },
  ];

  while (openSet.size > 0) {
    let currentKey = '';
    let bestF = Infinity;
    for (const k of openSet) {
      const f = fScore.get(k) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        currentKey = k;
      }
    }

    if (currentKey === goalKey) {
      const path: GridPoint[] = [];
      let cur = currentKey;
      while (cur !== startKey) {
        const pt = coordsMap.get(cur)!;
        path.push(pt);
        const prev = cameFrom.get(cur);
        if (!prev) break;
        cur = keyOf(prev.x, prev.z);
      }
      path.reverse();
      return path;
    }

    openSet.delete(currentKey);
    const current = coordsMap.get(currentKey)!;
    const currentG = gScore.get(currentKey) ?? Infinity;

    for (const d of dirs) {
      const nx = current.x + d.x;
      const nz = current.z + d.z;
      if (!isWalkable(nx, nz, grid)) continue;

      const nk = keyOf(nx, nz);
      // Slight penalty for passing through another resident's tile unless it's the goal
      const stepCost =
        softAvoidKeys && softAvoidKeys.has(nk) && nk !== goalKey ? 2.5 : 1;
      const tentativeG = currentG + stepCost;

      if (tentativeG < (gScore.get(nk) ?? Infinity)) {
        cameFrom.set(nk, current);
        coordsMap.set(nk, { x: nx, z: nz });
        gScore.set(nk, tentativeG);
        fScore.set(nk, tentativeG + manhattanDistance({ x: nx, z: nz }, goal));
        openSet.add(nk);
      }
    }
  }

  return [];
}
