import type { GridPoint, RoomId } from './types';

export const GRID_WIDTH = 22;
export const GRID_HEIGHT = 16;

export type TileKind = 'floor' | 'wall' | 'wall_low' | 'furniture' | 'pool';

export interface FurnitureItem {
  id: string;
  kind:
    | 'bed'
    | 'fridge'
    | 'stove'
    | 'counter'
    | 'table'
    | 'sofa'
    | 'coffee_table'
    | 'tv'
    | 'shower'
    | 'toilet'
    | 'sink'
    | 'speaker_pedestal'
    | 'lounger'
    | 'wardrobe'
    | 'tree';
  label: string;
  roomId: RoomId;
  tiles: GridPoint[];
  interactTile: GridPoint;
  facing: number;
  color?: string;
}

export interface RoomMetadata {
  id: RoomId;
  name: string;
  shortName: string;
  isPrivate: boolean; // Closed-door rooms isolate conversations
  floorColor: string;
  floorAltColor: string;
  center: GridPoint;
}

export const ROOMS: Record<RoomId, RoomMetadata> = {
  quarto_a: {
    id: 'quarto_a',
    name: 'Quarto A',
    shortName: 'Quarto A',
    isPrivate: true,
    floorColor: '#c9a67d',
    floorAltColor: '#be9a71',
    center: { x: 3, z: 3 },
  },
  quarto_b: {
    id: 'quarto_b',
    name: 'Quarto B',
    shortName: 'Quarto B',
    isPrivate: true,
    floorColor: '#b3bfa8',
    floorAltColor: '#a6b39b',
    center: { x: 9, z: 3 },
  },
  banheiro: {
    id: 'banheiro',
    name: 'Banheiro',
    shortName: 'Banheiro',
    isPrivate: true,
    floorColor: '#dbe3e8',
    floorAltColor: '#c2cfd7',
    center: { x: 14, z: 3 },
  },
  sala_aviso: {
    id: 'sala_aviso',
    name: 'Sala do Aviso',
    shortName: 'Aviso',
    isPrivate: true,
    floorColor: '#3a4254',
    floorAltColor: '#333b4b',
    center: { x: 18, z: 3 },
  },
  corredor: {
    id: 'corredor',
    name: 'Corredor',
    shortName: 'Corredor',
    isPrivate: false,
    floorColor: '#d4c8b8',
    floorAltColor: '#cabeae',
    center: { x: 8, z: 7 },
  },
  cozinha: {
    id: 'cozinha',
    name: 'Cozinha e Copa',
    shortName: 'Cozinha',
    isPrivate: false,
    floorColor: '#e9dec8',
    floorAltColor: '#d9c6a3',
    center: { x: 4, z: 11 },
  },
  sala_estar: {
    id: 'sala_estar',
    name: 'Sala de Estar',
    shortName: 'Sala',
    isPrivate: false,
    floorColor: '#b8946e',
    floorAltColor: '#ad8862',
    center: { x: 11, z: 11 },
  },
  quintal: {
    id: 'quintal',
    name: 'Quintal e Piscina',
    shortName: 'Quintal',
    isPrivate: false,
    floorColor: '#6f9c58',
    floorAltColor: '#648f4e',
    center: { x: 17, z: 11 },
  },
};

export const FURNITURE: FurnitureItem[] = [
  // Quarto A — 4 camas
  {
    id: 'bed_a1',
    kind: 'bed',
    label: 'Cama A1',
    roomId: 'quarto_a',
    tiles: [
      { x: 1, z: 1 },
      { x: 1, z: 2 },
    ],
    interactTile: { x: 2, z: 2 },
    facing: 0,
    color: '#c95b48',
  },
  {
    id: 'bed_a2',
    kind: 'bed',
    label: 'Cama A2',
    roomId: 'quarto_a',
    tiles: [
      { x: 3, z: 1 },
      { x: 3, z: 2 },
    ],
    interactTile: { x: 4, z: 2 },
    facing: 0,
    color: '#4e7ea6',
  },
  {
    id: 'bed_a3',
    kind: 'bed',
    label: 'Cama A3',
    roomId: 'quarto_a',
    tiles: [
      { x: 5, z: 1 },
      { x: 5, z: 2 },
    ],
    interactTile: { x: 4, z: 2 },
    facing: 0,
    color: '#d49a47',
  },
  {
    id: 'bed_a4',
    kind: 'bed',
    label: 'Cama A4',
    roomId: 'quarto_a',
    tiles: [
      { x: 1, z: 4 },
      { x: 2, z: 4 },
    ],
    interactTile: { x: 2, z: 5 },
    facing: Math.PI / 2,
    color: '#6b8e6b',
  },
  {
    id: 'wardrobe_a',
    kind: 'wardrobe',
    label: 'Armário A',
    roomId: 'quarto_a',
    tiles: [{ x: 5, z: 4 }],
    interactTile: { x: 4, z: 4 },
    facing: -Math.PI / 2,
  },

  // Quarto B — 4 camas (Total = 8 camas para 10 moradores!)
  {
    id: 'bed_b1',
    kind: 'bed',
    label: 'Cama B1',
    roomId: 'quarto_b',
    tiles: [
      { x: 7, z: 1 },
      { x: 7, z: 2 },
    ],
    interactTile: { x: 8, z: 2 },
    facing: 0,
    color: '#7d689e',
  },
  {
    id: 'bed_b2',
    kind: 'bed',
    label: 'Cama B2',
    roomId: 'quarto_b',
    tiles: [
      { x: 9, z: 1 },
      { x: 9, z: 2 },
    ],
    interactTile: { x: 10, z: 2 },
    facing: 0,
    color: '#4f918d',
  },
  {
    id: 'bed_b3',
    kind: 'bed',
    label: 'Cama B3',
    roomId: 'quarto_b',
    tiles: [
      { x: 11, z: 1 },
      { x: 11, z: 2 },
    ],
    interactTile: { x: 10, z: 2 },
    facing: 0,
    color: '#c46c7a',
  },
  {
    id: 'bed_b4',
    kind: 'bed',
    label: 'Cama B4',
    roomId: 'quarto_b',
    tiles: [
      { x: 7, z: 4 },
      { x: 8, z: 4 },
    ],
    interactTile: { x: 8, z: 5 },
    facing: Math.PI / 2,
    color: '#5c7c99',
  },
  {
    id: 'wardrobe_b',
    kind: 'wardrobe',
    label: 'Armário B',
    roomId: 'quarto_b',
    tiles: [{ x: 11, z: 4 }],
    interactTile: { x: 10, z: 4 },
    facing: -Math.PI / 2,
  },

  // Banheiro
  {
    id: 'shower',
    kind: 'shower',
    label: 'Chuveiro',
    roomId: 'banheiro',
    tiles: [{ x: 13, z: 1 }],
    interactTile: { x: 13, z: 2 },
    facing: 0,
  },
  {
    id: 'toilet',
    kind: 'toilet',
    label: 'Vaso Sanitário',
    roomId: 'banheiro',
    tiles: [{ x: 15, z: 1 }],
    interactTile: { x: 14, z: 2 },
    facing: 0,
  },
  {
    id: 'sink_bath',
    kind: 'sink',
    label: 'Pia do Banheiro',
    roomId: 'banheiro',
    tiles: [{ x: 15, z: 3 }],
    interactTile: { x: 14, z: 3 },
    facing: -Math.PI / 2,
  },

  // Sala do Aviso
  {
    id: 'speaker_pedestal',
    kind: 'speaker_pedestal',
    label: 'Telefone e Alto-Falante Central',
    roomId: 'sala_aviso',
    tiles: [{ x: 19, z: 2 }],
    interactTile: { x: 18, z: 2 },
    facing: -Math.PI / 4,
  },

  // Cozinha / Copa
  {
    id: 'fridge',
    kind: 'fridge',
    label: 'Geladeira',
    roomId: 'cozinha',
    tiles: [{ x: 1, z: 9 }],
    interactTile: { x: 2, z: 9 },
    facing: Math.PI / 2,
  },
  {
    id: 'kitchen_counter_1',
    kind: 'counter',
    label: 'Bancada da Pia',
    roomId: 'cozinha',
    tiles: [
      { x: 1, z: 10 },
      { x: 1, z: 11 },
    ],
    interactTile: { x: 2, z: 10 },
    facing: Math.PI / 2,
  },
  {
    id: 'stove',
    kind: 'stove',
    label: 'Fogão',
    roomId: 'cozinha',
    tiles: [{ x: 1, z: 12 }],
    interactTile: { x: 2, z: 12 },
    facing: Math.PI / 2,
  },
  {
    id: 'dining_table',
    kind: 'table',
    label: 'Mesa de Jantar (6 lugares)',
    roomId: 'cozinha',
    tiles: [
      { x: 4, z: 11 },
      { x: 5, z: 11 },
      { x: 4, z: 12 },
      { x: 5, z: 12 },
    ],
    interactTile: { x: 4, z: 10 },
    facing: 0,
  },

  // Sala de Estar
  {
    id: 'tv_console',
    kind: 'tv',
    label: 'TV da Sala',
    roomId: 'sala_estar',
    tiles: [
      { x: 8, z: 11 },
      { x: 8, z: 12 },
    ],
    interactTile: { x: 9, z: 11 },
    facing: Math.PI / 2,
  },
  {
    id: 'coffee_table',
    kind: 'coffee_table',
    label: 'Mesa de Centro',
    roomId: 'sala_estar',
    tiles: [{ x: 10, z: 11 }],
    interactTile: { x: 10, z: 10 },
    facing: 0,
  },
  {
    id: 'sofa_main',
    kind: 'sofa',
    label: 'Sofá Grande',
    roomId: 'sala_estar',
    tiles: [
      { x: 12, z: 10 },
      { x: 12, z: 11 },
      { x: 12, z: 12 },
    ],
    interactTile: { x: 11, z: 11 },
    facing: -Math.PI / 2,
    color: '#3f5f6b',
  },
  {
    id: 'sofa_side',
    kind: 'sofa',
    label: 'Poltrona',
    roomId: 'sala_estar',
    tiles: [{ x: 10, z: 9 }],
    interactTile: { x: 10, z: 10 },
    facing: 0,
    color: '#b86843',
  },

  // Quintal / Área Externa
  {
    id: 'lounger_1',
    kind: 'lounger',
    label: 'Espreguiçadeira 1',
    roomId: 'quintal',
    tiles: [{ x: 16, z: 13 }],
    interactTile: { x: 16, z: 12 },
    facing: 0,
    color: '#e59a3c',
  },
  {
    id: 'lounger_2',
    kind: 'lounger',
    label: 'Espreguiçadeira 2',
    roomId: 'quintal',
    tiles: [{ x: 18, z: 13 }],
    interactTile: { x: 17, z: 13 },
    facing: 0,
    color: '#3d9996',
  },
  {
    id: 'tree_1',
    kind: 'tree',
    label: 'Árvore do Jardim',
    roomId: 'quintal',
    tiles: [{ x: 20, z: 7 }],
    interactTile: { x: 19, z: 7 },
    facing: 0,
  },
  {
    id: 'tree_2',
    kind: 'tree',
    label: 'Arbusto Florido',
    roomId: 'quintal',
    tiles: [{ x: 20, z: 14 }],
    interactTile: { x: 19, z: 14 },
    facing: 0,
  },
];

export const BEDS = FURNITURE.filter((item) => item.kind === 'bed');

export function getRoomAt(x: number, z: number): RoomId {
  const cx = Math.max(0, Math.min(GRID_WIDTH - 1, Math.round(x)));
  const cz = Math.max(0, Math.min(GRID_HEIGHT - 1, Math.round(z)));

  if (cz <= 5) {
    if (cx <= 5) return 'quarto_a';
    if (cx <= 11) return 'quarto_b';
    if (cx <= 15) return 'banheiro';
    return 'sala_aviso';
  }
  if (cz === 6) {
    if (cx <= 5) return 'quarto_a';
    if (cx <= 11) return 'quarto_b';
    if (cx <= 15) return 'banheiro';
    return 'sala_aviso';
  }
  if (cz === 7) {
    if (cx >= 16) return 'quintal';
    return 'corredor';
  }
  // cz >= 8
  if (cx <= 7) return 'cozinha';
  if (cx <= 14) return 'sala_estar';
  return 'quintal';
}

export function createHouseGrid(): TileKind[][] {
  const grid: TileKind[][] = Array.from({ length: GRID_HEIGHT }, () =>
    Array.from({ length: GRID_WIDTH }, () => 'floor' as TileKind),
  );

  // Outer perimeter walls
  for (let x = 0; x < GRID_WIDTH; x++) {
    grid[0][x] = 'wall';
    grid[GRID_HEIGHT - 1][x] = 'wall_low';
  }
  for (let z = 0; z < GRID_HEIGHT; z++) {
    grid[z][0] = 'wall';
    grid[z][GRID_WIDTH - 1] = 'wall_low';
  }

  // Upper room dividers (north-south vertical walls)
  for (let z = 1; z <= 6; z++) {
    grid[z][6] = 'wall'; // Between Quarto A and Quarto B
    grid[z][12] = 'wall'; // Between Quarto B and Banheiro
    grid[z][16] = 'wall'; // Between Banheiro and Sala do Aviso
  }

  // South walls of upper rooms along z = 6 (cutaway low walls with 2-tile wide doorways!)
  for (let x = 1; x <= 20; x++) {
    if (x === 6 || x === 12 || x === 16) continue;
    // Doorways:
    // Quarto A: x = 3, 4
    // Quarto B: x = 9, 10
    // Banheiro: x = 13, 14
    // Sala do Aviso: x = 17, 18
    const isDoorway =
      x === 3 ||
      x === 4 ||
      x === 9 ||
      x === 10 ||
      x === 13 ||
      x === 14 ||
      x === 17 ||
      x === 18;
    if (!isDoorway) {
      grid[6][x] = 'wall_low';
    }
  }

  // Partial low divider between Cozinha and Sala de Estar (x = 8, z = 13..14)
  // Leaves wide archway at z = 8..10, TV sits at (8,11) and (8,12)
  grid[13][8] = 'wall_low';
  grid[14][8] = 'wall_low';

  // Partial glass/low patio wall between Sala de Estar and Quintal (x = 15, z = 8, 13..14)
  // Leaves wide 4-tile glass patio opening at z = 9..12!
  grid[8][15] = 'wall_low';
  grid[13][15] = 'wall_low';
  grid[14][15] = 'wall_low';

  // Swimming pool in Quintal: x = 17..19, z = 9..11 (3x3 sunken pool with wide walkways all around)
  for (let z = 9; z <= 11; z++) {
    for (let x = 17; x <= 19; x++) {
      grid[z][x] = 'pool';
    }
  }

  // Place furniture footprints
  for (const item of FURNITURE) {
    for (const tile of item.tiles) {
      if (
        tile.z >= 0 &&
        tile.z < GRID_HEIGHT &&
        tile.x >= 0 &&
        tile.x < GRID_WIDTH
      ) {
        grid[tile.z][tile.x] = 'furniture';
      }
    }
  }

  return grid;
}

export const HOUSE_GRID = createHouseGrid();

export function isInBounds(x: number, z: number): boolean {
  return x >= 0 && x < GRID_WIDTH && z >= 0 && z < GRID_HEIGHT;
}

export function isWalkable(x: number, z: number, grid = HOUSE_GRID): boolean {
  if (!isInBounds(x, z)) return false;
  return grid[z][x] === 'floor';
}

export function getRoomWalkableTiles(roomId: RoomId): GridPoint[] {
  const result: GridPoint[] = [];
  for (let z = 1; z < GRID_HEIGHT - 1; z++) {
    for (let x = 1; x < GRID_WIDTH - 1; x++) {
      if (isWalkable(x, z) && getRoomAt(x, z) === roomId) {
        result.push({ x, z });
      }
    }
  }
  return result;
}
