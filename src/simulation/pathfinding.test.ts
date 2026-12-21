import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BEDS,
  FURNITURE,
  GRID_HEIGHT,
  GRID_WIDTH,
  HOUSE_GRID,
  ROOMS,
  isWalkable,
} from './grid';
import { findNearestWalkableTile, findPathAStar } from './pathfinding';
import { createInitialResidents } from './defaultCast';
import type { RoomId } from './types';

test('house grid has fixed 22x16 dimensions and exactly 8 beds', () => {
  assert.equal(GRID_WIDTH, 22);
  assert.equal(GRID_HEIGHT, 16);
  assert.equal(HOUSE_GRID.length, 16);
  assert.equal(HOUSE_GRID[0].length, 22);
  assert.equal(BEDS.length, 8);
});

test('all 10 initial residents spawn on valid walkable tiles', () => {
  const residents = createInitialResidents();
  assert.equal(residents.length, 10);
  for (const r of residents) {
    assert.equal(
      isWalkable(r.position.x, r.position.z),
      true,
      `Resident ${r.id} spawned on blocked tile (${r.position.x},${r.position.z})`,
    );
  }
});

test('all furniture interact tiles are walkable', () => {
  for (const f of FURNITURE) {
    assert.equal(
      isWalkable(f.interactTile.x, f.interactTile.z),
      true,
      `Furniture ${f.id} interactTile (${f.interactTile.x},${f.interactTile.z}) is not walkable`,
    );
  }
});

test('A* finds valid wall-free paths between every pair of rooms', () => {
  const roomIds = Object.keys(ROOMS) as RoomId[];
  const anchors = roomIds.map((id) => ({
    id,
    tile: findNearestWalkableTile(ROOMS[id].center),
  }));

  for (let i = 0; i < anchors.length; i++) {
    for (let j = i + 1; j < anchors.length; j++) {
      const a = anchors[i];
      const b = anchors[j];
      const path = findPathAStar(a.tile, b.tile);
      assert.ok(
        path.length > 0,
        `No path found between ${a.id} and ${b.id}`,
      );
      for (const step of path) {
        assert.equal(
          isWalkable(step.x, step.z),
          true,
          `Path stepped on non-walkable tile (${step.x},${step.z})`,
        );
      }
      const end = path[path.length - 1];
      assert.deepEqual(end, b.tile);
    }
  }
});

test('findNearestWalkableTile snaps wall and out-of-bounds targets to valid floor', () => {
  const snappedWall = findNearestWalkableTile({ x: 0, z: 0 });
  assert.equal(isWalkable(snappedWall.x, snappedWall.z), true);

  const snappedOob = findNearestWalkableTile({ x: 99, z: -12 });
  assert.equal(isWalkable(snappedOob.x, snappedOob.z), true);

  const snappedPool = findNearestWalkableTile({ x: 18, z: 10 });
  assert.equal(isWalkable(snappedPool.x, snappedPool.z), true);
});
