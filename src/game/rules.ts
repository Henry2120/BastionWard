import {
  ApproachDirection,
  BUILDING_DEFS,
  BuildingData,
  BuildingKind,
  CASTLE_TIERS,
  CELL_SIZE,
  EnemyData,
  EnemyVariant,
  GRID_MAX,
  GRID_MIN,
  ResourceNodeData,
  ResourcePool,
  ResourceType,
  SAVE_VERSION,
  SaveGameData,
  SoldierData,
  SoldierModelId,
  SoldierOrder,
  STARTING_RESOURCES,
  WorkerData,
} from './types';

export const SOLDIER_MOVE_ARRIVAL_DIST = 0.45;
export const SOLDIER_DEFEND_RETURN_DIST = 0.85;
export const SOLDIER_ATTACK_EXIT_BUFFER = 0.35;

export function createSeededRng(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function gridToWorldCenter(gridX: number, gridZ: number, footprint: 1 | 2): { x: number; z: number } {
  if (footprint === 2) {
    // 2x2 spans [gridX, gridX+1] x [gridZ, gridZ+1]
    return {
      x: (gridX + 1) * CELL_SIZE,
      z: (gridZ + 1) * CELL_SIZE,
    };
  }
  return {
    x: (gridX + 0.5) * CELL_SIZE,
    z: (gridZ + 0.5) * CELL_SIZE,
  };
}

export function worldToGrid(x: number, z: number, footprint: 1 | 2): { gridX: number; gridZ: number } {
  if (footprint === 2) {
    return {
      gridX: Math.round(x / CELL_SIZE) - 1,
      gridZ: Math.round(z / CELL_SIZE) - 1,
    };
  }
  return {
    gridX: Math.floor(x / CELL_SIZE),
    gridZ: Math.floor(z / CELL_SIZE),
  };
}

export function getOccupiedCells(gridX: number, gridZ: number, footprint: 1 | 2): Array<{ gx: number; gz: number }> {
  const cells: Array<{ gx: number; gz: number }> = [];
  for (let dx = 0; dx < footprint; dx++) {
    for (let dz = 0; dz < footprint; dz++) {
      cells.push({ gx: gridX + dx, gz: gridZ + dz });
    }
  }
  return cells;
}

export function isWithinPlayableGrid(gridX: number, gridZ: number, footprint: 1 | 2): boolean {
  const cells = getOccupiedCells(gridX, gridZ, footprint);
  return cells.every(
    (c) => c.gx >= GRID_MIN && c.gx <= GRID_MAX && c.gz >= GRID_MIN && c.gz <= GRID_MAX,
  );
}

export function canPlaceBuilding(
  kind: BuildingKind,
  gridX: number,
  gridZ: number,
  buildings: BuildingData[],
  nodes: ResourceNodeData[],
): boolean {
  const def = BUILDING_DEFS[kind];
  if (!isWithinPlayableGrid(gridX, gridZ, def.footprint)) {
    return false;
  }
  const candidateCells = getOccupiedCells(gridX, gridZ, def.footprint);

  for (const b of buildings) {
    const existingCells = getOccupiedCells(b.gridX, b.gridZ, b.footprint);
    for (const cc of candidateCells) {
      if (existingCells.some((ec) => ec.gx === cc.gx && ec.gz === cc.gz)) {
        return false;
      }
    }
  }

  for (const node of nodes) {
    if (node.remaining <= 0) continue;
    if (candidateCells.some((cc) => cc.gx === node.gridX && cc.gz === node.gridZ)) {
      return false;
    }
  }

  return true;
}

export const INFINITE_RESOURCES_ENABLED = true;

export function canAfford(
  pool: ResourcePool,
  cost: ResourcePool,
  infiniteResources = INFINITE_RESOURCES_ENABLED,
): boolean {
  return infiniteResources ||
    (pool.wood >= cost.wood && pool.iron >= cost.iron && pool.gold >= cost.gold);
}

export function deductCost(
  pool: ResourcePool,
  cost: ResourcePool,
  infiniteResources = INFINITE_RESOURCES_ENABLED,
): ResourcePool {
  if (infiniteResources) return { ...pool };
  return {
    wood: Math.max(0, pool.wood - cost.wood),
    iron: Math.max(0, pool.iron - cost.iron),
    gold: Math.max(0, pool.gold - cost.gold),
  };
}

export function addResources(pool: ResourcePool, type: ResourceType, amount: number): ResourcePool {
  return {
    ...pool,
    [type]: pool[type] + amount,
  };
}

export function canDismantleBuilding(building: BuildingData | undefined): boolean {
  return Boolean(building && building.hp > 0 && building.kind !== 'castle');
}

export function refundBuildingCost(pool: ResourcePool, kind: BuildingKind): ResourcePool {
  const cost = BUILDING_DEFS[kind].cost;
  let next = addResources(pool, 'wood', cost.wood);
  next = addResources(next, 'iron', cost.iron);
  next = addResources(next, 'gold', cost.gold);
  return next;
}

export function dismantleBuildingInState(
  buildings: BuildingData[],
  resources: ResourcePool,
  buildingId: string,
): {
  dismantled: boolean;
  removed: BuildingData | null;
  nextBuildings: BuildingData[];
  nextResources: ResourcePool;
} {
  const target = buildings.find((b) => b.id === buildingId);
  if (!canDismantleBuilding(target) || !target) {
    return {
      dismantled: false,
      removed: null,
      nextBuildings: buildings,
      nextResources: resources,
    };
  }
  return {
    dismantled: true,
    removed: target,
    nextBuildings: buildings.filter((b) => b.id !== buildingId),
    nextResources: refundBuildingCost(resources, target.kind),
  };
}

export function distance2D(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(bx - ax, bz - az);
}

export function createInitialMap(seed: number): {
  buildings: BuildingData[];
  resourceNodes: ResourceNodeData[];
  workers: WorkerData[];
} {
  const rng = createSeededRng(seed);

  // Main Castle at center (-1, -1) with 2x2 footprint -> world (0, 0)
  const castlePos = gridToWorldCenter(-1, -1, 2);
  const castle: BuildingData = {
    id: 'castle_main',
    kind: 'castle',
    gridX: -1,
    gridZ: -1,
    footprint: 2,
    x: castlePos.x,
    z: castlePos.z,
    hp: CASTLE_TIERS[1].maxHp,
    maxHp: CASTLE_TIERS[1].maxHp,
    level: 1,
    attackTimer: 0,
    hitFlash: 0,
  };

  const buildings: BuildingData[] = [castle];
  const resourceNodes: ResourceNodeData[] = [];
  const usedKeys = new Set<string>(['-1,-1', '0,-1', '-1,0', '0,0']);

  const tryPlaceNode = (type: ResourceType, gx: number, gz: number, amount: number, idx: number) => {
    if (gx < GRID_MIN + 1 || gx > GRID_MAX - 1 || gz < GRID_MIN + 1 || gz > GRID_MAX - 1) return false;
    // Keep clear approach corridors near cardinal axes far edges & immediate castle yard
    if (Math.abs(gx) <= 3 && Math.abs(gz) <= 3) return false;
    if ((Math.abs(gx) <= 1 && Math.abs(gz) >= 9) || (Math.abs(gz) <= 1 && Math.abs(gx) >= 9)) {
      return false;
    }
    const key = `${gx},${gz}`;
    if (usedKeys.has(key)) return false;
    usedKeys.add(key);
    const pos = gridToWorldCenter(gx, gz, 1);
    resourceNodes.push({
      id: `node_${type}_${idx}`,
      type,
      gridX: gx,
      gridZ: gz,
      x: pos.x,
      z: pos.z,
      remaining: amount,
      maxRemaining: amount,
    });
    return true;
  };

  // Place 4 wood groves (clusters of 4-5 trees each)
  const groveAnchors = [
    { gx: -8, gz: -7 },
    { gx: 7, gz: -8 },
    { gx: -9, gz: 6 },
    { gx: 8, gz: 7 },
  ];
  let woodIdx = 1;
  for (const anchor of groveAnchors) {
    const ox = Math.round((rng() - 0.5) * 2);
    const oz = Math.round((rng() - 0.5) * 2);
    const cx = anchor.gx + ox;
    const cz = anchor.gz + oz;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (Math.abs(dx) + Math.abs(dz) > 1 && rng() < 0.45) continue;
        if (tryPlaceNode('wood', cx + dx, cz + dz, 180, woodIdx)) {
          woodIdx++;
        }
      }
    }
  }

  // Place 3 iron outcrops
  const ironAnchors = [
    { gx: -6, gz: 8 },
    { gx: 9, gz: -3 },
    { gx: -4, gz: -9 },
  ];
  let ironIdx = 1;
  for (const anchor of ironAnchors) {
    const cx = anchor.gx + Math.round((rng() - 0.5) * 2);
    const cz = anchor.gz + Math.round((rng() - 0.5) * 2);
    const offsets = [
      [0, 0],
      [1, 0],
      [0, 1],
    ];
    for (const [dx, dz] of offsets) {
      if (tryPlaceNode('iron', cx + dx, cz + dz, 220, ironIdx)) {
        ironIdx++;
      }
    }
  }

  // Place 3 gold deposits (slightly farther out to reward expansion/outposts)
  const goldAnchors = [
    { gx: 5, gz: 9 },
    { gx: -10, gz: -3 },
    { gx: 3, gz: -10 },
  ];
  let goldIdx = 1;
  for (const anchor of goldAnchors) {
    const cx = anchor.gx + Math.round((rng() - 0.5) * 2);
    const cz = anchor.gz + Math.round((rng() - 0.5) * 2);
    const offsets = [
      [0, 0],
      [1, 0],
    ];
    for (const [dx, dz] of offsets) {
      if (tryPlaceNode('gold', cx + dx, cz + dz, 200, goldIdx)) {
        goldIdx++;
      }
    }
  }

  // One starting worker per resource, around the castle courtyard.
  const workerOffsets: Array<{ x: number; z: number; name: string; resourceType: ResourceType }> = [
    { x: -3.4, z: 2.8, name: 'Alden', resourceType: 'wood' },
    { x: 3.4, z: 2.8, name: 'Bram', resourceType: 'iron' },
    { x: -3.4, z: -2.8, name: 'Cora', resourceType: 'gold' },
  ];
  const workers: WorkerData[] = workerOffsets.map((w, i) => ({
    id: `worker_${i + 1}`,
    name: w.name,
    x: w.x,
    z: w.z,
    vx: 0,
    vz: 0,
    facing: 0,
    hp: 90,
    maxHp: 90,
    speed: 4.4,
    task: 'idle',
    targetResourceType: null,
    targetNodeId: null,
    targetDropoffId: null,
    moveTarget: null,
    gatherTimer: 0,
    carryType: null,
    carryAmount: 0,
    hitFlash: 0,
  }));

  workers.forEach((worker, index) => {
    const node = findNearestNode(worker.x, worker.z, resourceNodes, workerOffsets[index]!.resourceType);
    if (node) assignWorkerToResourceNode(worker, node);
  });

  return { buildings, resourceNodes, workers };
}

export function findNearestNode(
  x: number,
  z: number,
  nodes: ResourceNodeData[],
  type: ResourceType,
): ResourceNodeData | null {
  let best: ResourceNodeData | null = null;
  let bestDist = Infinity;
  for (const n of nodes) {
    if (n.type !== type || n.remaining <= 0) continue;
    const d = distance2D(x, z, n.x, n.z);
    if (d < bestDist) {
      bestDist = d;
      best = n;
    }
  }
  return best;
}

export function assignWorkerToResourceNode(worker: WorkerData, node: ResourceNodeData): void {
  worker.targetResourceType = node.type;
  worker.targetNodeId = node.id;
  worker.moveTarget = null;
  worker.task = worker.carryAmount > 0 ? 'returning' : 'moving_to_node';
}

export function findNearestDropoff(
  x: number,
  z: number,
  buildings: BuildingData[],
): BuildingData | null {
  let best: BuildingData | null = null;
  let bestDist = Infinity;
  for (const b of buildings) {
    if (b.hp <= 0) continue;
    const def = BUILDING_DEFS[b.kind];
    if (!def.isDropoff) continue;
    const d = distance2D(x, z, b.x, b.z);
    if (d < bestDist) {
      bestDist = d;
      best = b;
    }
  }
  return best;
}

export function upgradeCastleBuilding(
  castle: BuildingData,
  resources: ResourcePool,
  infiniteResources = INFINITE_RESOURCES_ENABLED,
): { upgraded: boolean; nextResources: ResourcePool; nextCastle: BuildingData } {
  if (castle.kind !== 'castle' || castle.level >= 3) {
    return { upgraded: false, nextResources: resources, nextCastle: castle };
  }
  const spec = CASTLE_TIERS[castle.level];
  if (!spec.upgradeCost || !canAfford(resources, spec.upgradeCost, infiniteResources)) {
    return { upgraded: false, nextResources: resources, nextCastle: castle };
  }
  const nextLevel = (castle.level + 1) as 2 | 3;
  const nextSpec = CASTLE_TIERS[nextLevel];
  const hpBonus = nextSpec.maxHp - spec.maxHp;
  return {
    upgraded: true,
    nextResources: deductCost(resources, spec.upgradeCost, infiniteResources),
    nextCastle: {
      ...castle,
      level: nextLevel,
      maxHp: nextSpec.maxHp,
      hp: Math.min(nextSpec.maxHp, castle.hp + hpBonus),
    },
  };
}

export function getBuildingRadius(building: BuildingData): number {
  return building.footprint === 2 ? 2.0 : 1.0;
}

export interface BuildingBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Friendly units (workers and students) route around ordinary solid buildings
 * but intentionally treat walls separately from ordinary buildings.
 */
export function isOrdinaryObstacleBuilding(building: BuildingData): boolean {
  return (
    building.hp > 0 &&
    building.kind !== 'wall' &&
    Boolean(BUILDING_DEFS[building.kind].blocksMovement)
  );
}

export function getBuildingBounds(building: BuildingData): BuildingBounds {
  return {
    minX: building.gridX * CELL_SIZE,
    maxX: (building.gridX + building.footprint) * CELL_SIZE,
    minZ: building.gridZ * CELL_SIZE,
    maxZ: (building.gridZ + building.footprint) * CELL_SIZE,
  };
}

export function distanceToBuildingEdge(x: number, z: number, building: BuildingData): number {
  const b = getBuildingBounds(building);
  const dx = Math.max(0, b.minX - x, x - b.maxX);
  const dz = Math.max(0, b.minZ - z, z - b.maxZ);
  return Math.hypot(dx, dz);
}

const NAV_GRID_DIM = GRID_MAX - GRID_MIN + 1; // 28
const NAV_CLEARANCE_DEFAULT = 0.32;

function clampGridCoord(v: number): number {
  return Math.max(GRID_MIN, Math.min(GRID_MAX, v));
}

function navCellIndex(gx: number, gz: number): number {
  return (gz - GRID_MIN) * NAV_GRID_DIM + (gx - GRID_MIN);
}

function buildFriendlyBlockedMask(
  buildings: BuildingData[],
  ignoreBuildingId?: string,
): Uint8Array {
  const blocked = new Uint8Array(NAV_GRID_DIM * NAV_GRID_DIM);
  for (const b of buildings) {
    if (!isOrdinaryObstacleBuilding(b)) continue;
    if (ignoreBuildingId && b.id === ignoreBuildingId) continue;
    const cells = getOccupiedCells(b.gridX, b.gridZ, b.footprint);
    for (const c of cells) {
      if (c.gx >= GRID_MIN && c.gx <= GRID_MAX && c.gz >= GRID_MIN && c.gz <= GRID_MAX) {
        blocked[navCellIndex(c.gx, c.gz)] = 1;
      }
    }
  }
  return blocked;
}

export function isCellBlockedForFriendly(
  gx: number,
  gz: number,
  buildings: BuildingData[],
  ignoreBuildingId?: string,
): boolean {
  if (gx < GRID_MIN || gx > GRID_MAX || gz < GRID_MIN || gz > GRID_MAX) return true;
  for (const b of buildings) {
    if (!isOrdinaryObstacleBuilding(b)) continue;
    if (ignoreBuildingId && b.id === ignoreBuildingId) continue;
    if (
      gx >= b.gridX &&
      gx < b.gridX + b.footprint &&
      gz >= b.gridZ &&
      gz < b.gridZ + b.footprint
    ) {
      return true;
    }
  }
  return false;
}

function segmentIntersectsRect(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-8) {
    if (ax < minX || ax > maxX) return false;
  } else {
    let t1 = (minX - ax) / dx;
    let t2 = (maxX - ax) / dx;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  if (Math.abs(dz) < 1e-8) {
    if (az < minZ || az > maxZ) return false;
  } else {
    let t1 = (minZ - az) / dz;
    let t2 = (maxZ - az) / dz;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  return true;
}

export function hasClearFriendlyLine(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  buildings: BuildingData[],
  clearance = NAV_CLEARANCE_DEFAULT,
  ignoreBuildingId?: string,
): boolean {
  for (const b of buildings) {
    if (!isOrdinaryObstacleBuilding(b)) continue;
    if (ignoreBuildingId && b.id === ignoreBuildingId) continue;
    const rect = getBuildingBounds(b);
    const minX = rect.minX - clearance;
    const maxX = rect.maxX + clearance;
    const minZ = rect.minZ - clearance;
    const maxZ = rect.maxZ + clearance;
    if (!segmentIntersectsRect(ax, az, bx, bz, minX, maxX, minZ, maxZ)) continue;

    // Allow a point already inside the padded margin to step outward without deadlocking
    const aInside = ax > minX && ax < maxX && az > minZ && az < maxZ;
    if (aInside) {
      const dStart = distance2D(ax, az, b.x, b.z);
      const dEnd = distance2D(bx, bz, b.x, b.z);
      if (dEnd >= dStart) continue;
    }
    return false;
  }
  return true;
}

export function resolveNonWallBuildingPush(
  x: number,
  z: number,
  radius: number,
  buildings: BuildingData[],
  ignoreBuildingId?: string,
): { x: number; z: number } {
  let px = x;
  let pz = z;

  for (let pass = 0; pass < 2; pass++) {
    let adjusted = false;
    for (const b of buildings) {
      if (!isOrdinaryObstacleBuilding(b)) continue;
      if (ignoreBuildingId && b.id === ignoreBuildingId) continue;
      const rect = getBuildingBounds(b);
      const minX = rect.minX - radius;
      const maxX = rect.maxX + radius;
      const minZ = rect.minZ - radius;
      const maxZ = rect.maxZ + radius;
      if (px > minX && px < maxX && pz > minZ && pz < maxZ) {
        const pushLeft = px - minX;
        const pushRight = maxX - px;
        const pushTop = pz - minZ;
        const pushBottom = maxZ - pz;
        const minPush = Math.min(pushLeft, pushRight, pushTop, pushBottom);
        if (minPush === pushLeft) px = minX;
        else if (minPush === pushRight) px = maxX;
        else if (minPush === pushTop) pz = minZ;
        else pz = maxZ;
        adjusted = true;
      }
    }
    if (!adjusted) break;
  }

  return {
    x: Math.max(-27.2, Math.min(27.2, px)),
    z: Math.max(-27.2, Math.min(27.2, pz)),
  };
}

function findNearestWalkableCell(
  gx: number,
  gz: number,
  blocked: Uint8Array,
  tieRefX: number,
  tieRefZ: number,
): { gx: number; gz: number } | null {
  if (
    gx >= GRID_MIN &&
    gx <= GRID_MAX &&
    gz >= GRID_MIN &&
    gz <= GRID_MAX &&
    blocked[navCellIndex(gx, gz)] === 0
  ) {
    return { gx, gz };
  }

  const originCenter = gridToWorldCenter(gx, gz, 1);
  let best: { gx: number; gz: number } | null = null;
  let bestScore = Infinity;

  for (let radius = 1; radius <= 8; radius++) {
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dz = -radius; dz <= radius; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== radius) continue;
        const cx = gx + dx;
        const cz = gz + dz;
        if (cx < GRID_MIN || cx > GRID_MAX || cz < GRID_MIN || cz > GRID_MAX) continue;
        if (blocked[navCellIndex(cx, cz)] !== 0) continue;
        const pos = gridToWorldCenter(cx, cz, 1);
        const score =
          distance2D(pos.x, pos.z, originCenter.x, originCenter.z) +
          distance2D(pos.x, pos.z, tieRefX, tieRefZ) * 0.15;
        if (score < bestScore) {
          bestScore = score;
          best = { gx: cx, gz: cz };
        }
      }
    }
    if (best) return best;
  }
  return null;
}

const ASTAR_DIRS: ReadonlyArray<[number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

/**
 * Lightweight 8-directional grid A* for friendly workers and students.
 * Routes around ordinary solid buildings (castle, tower, barracks, storage, outpost)
 * while treating walls as non-blocking for friendly navigation.
 */
export function findFriendlyPath(
  startX: number,
  startZ: number,
  goalX: number,
  goalZ: number,
  buildings: BuildingData[],
  options?: { clearance?: number; ignoreGoalBuildingId?: string },
): Array<{ x: number; z: number }> {
  const clearance = options?.clearance ?? NAV_CLEARANCE_DEFAULT;
  const ignoreGoalBuildingId = options?.ignoreGoalBuildingId;

  if (hasClearFriendlyLine(startX, startZ, goalX, goalZ, buildings, clearance, ignoreGoalBuildingId)) {
    return [{ x: goalX, z: goalZ }];
  }

  const blocked = buildFriendlyBlockedMask(buildings);
  const rawStart = worldToGrid(startX, startZ, 1);
  const rawGoal = worldToGrid(goalX, goalZ, 1);
  const startCell = findNearestWalkableCell(
    clampGridCoord(rawStart.gridX),
    clampGridCoord(rawStart.gridZ),
    blocked,
    goalX,
    goalZ,
  );
  const goalCell = findNearestWalkableCell(
    clampGridCoord(rawGoal.gridX),
    clampGridCoord(rawGoal.gridZ),
    blocked,
    startX,
    startZ,
  );

  if (!startCell || !goalCell) {
    return [{ x: goalX, z: goalZ }];
  }

  const totalCells = NAV_GRID_DIM * NAV_GRID_DIM;
  const startIdx = navCellIndex(startCell.gx, startCell.gz);
  const goalIdx = navCellIndex(goalCell.gx, goalCell.gz);
  const goalWasBlocked =
    rawGoal.gridX < GRID_MIN ||
    rawGoal.gridX > GRID_MAX ||
    rawGoal.gridZ < GRID_MIN ||
    rawGoal.gridZ > GRID_MAX ||
    blocked[navCellIndex(rawGoal.gridX, rawGoal.gridZ)] === 1;

  if (startIdx === goalIdx) {
    if (!goalWasBlocked) return [{ x: goalX, z: goalZ }];
    return [gridToWorldCenter(goalCell.gx, goalCell.gz, 1)];
  }

  const gScore = new Float64Array(totalCells);
  gScore.fill(Infinity);
  const fScore = new Float64Array(totalCells);
  fScore.fill(Infinity);
  const cameFrom = new Int32Array(totalCells);
  cameFrom.fill(-1);
  const closed = new Uint8Array(totalCells);
  const inOpen = new Uint8Array(totalCells);

  const octile = (ax: number, az: number, bx: number, bz: number): number => {
    const dx = Math.abs(bx - ax);
    const dz = Math.abs(bz - az);
    return dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz);
  };

  gScore[startIdx] = 0;
  fScore[startIdx] = octile(startCell.gx, startCell.gz, goalCell.gx, goalCell.gz);
  const open: number[] = [startIdx];
  inOpen[startIdx] = 1;

  let bestPartialIdx = startIdx;
  let bestPartialH = fScore[startIdx];

  while (open.length > 0) {
    let bestPos = 0;
    let current = open[0]!;
    let lowestF = fScore[current]!;
    for (let i = 1; i < open.length; i++) {
      const candidate = open[i]!;
      const cf = fScore[candidate]!;
      if (cf < lowestF) {
        lowestF = cf;
        current = candidate;
        bestPos = i;
      }
    }

    if (current === goalIdx) {
      bestPartialIdx = current;
      break;
    }

    // Pop selected node
    const last = open.pop()!;
    if (bestPos < open.length) {
      open[bestPos] = last;
    }
    inOpen[current] = 0;
    closed[current] = 1;

    const cgx = (current % NAV_GRID_DIM) + GRID_MIN;
    const cgz = Math.floor(current / NAV_GRID_DIM) + GRID_MIN;
    const hNow = octile(cgx, cgz, goalCell.gx, goalCell.gz);
    if (hNow < bestPartialH) {
      bestPartialH = hNow;
      bestPartialIdx = current;
    }

    for (const [dx, dz, stepCost] of ASTAR_DIRS) {
      const ngx = cgx + dx;
      const ngz = cgz + dz;
      if (ngx < GRID_MIN || ngx > GRID_MAX || ngz < GRID_MIN || ngz > GRID_MAX) continue;
      const nIdx = navCellIndex(ngx, ngz);
      if (closed[nIdx] === 1 || blocked[nIdx] === 1) continue;

      // Prevent clipping diagonally across ordinary building corners
      if (dx !== 0 && dz !== 0) {
        if (blocked[navCellIndex(cgx + dx, cgz)] === 1 || blocked[navCellIndex(cgx, cgz + dz)] === 1) {
          continue;
        }
      }

      const tentativeG = gScore[current]! + stepCost;
      if (tentativeG < gScore[nIdx]!) {
        cameFrom[nIdx] = current;
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + octile(ngx, ngz, goalCell.gx, goalCell.gz);
        if (inOpen[nIdx] === 0) {
          open.push(nIdx);
          inOpen[nIdx] = 1;
        }
      }
    }
  }

  // Reconstruct raw path from start to goal (or closest reachable node)
  const rawPoints: Array<{ x: number; z: number }> = [];
  let trace = closed[goalIdx] === 1 || bestPartialIdx === goalIdx ? goalIdx : bestPartialIdx;
  while (trace !== -1 && trace !== startIdx) {
    const gx = (trace % NAV_GRID_DIM) + GRID_MIN;
    const gz = Math.floor(trace / NAV_GRID_DIM) + GRID_MIN;
    rawPoints.push(gridToWorldCenter(gx, gz, 1));
    trace = cameFrom[trace]!;
  }
  rawPoints.reverse();

  if (rawPoints.length === 0) {
    const startCenter = gridToWorldCenter(startCell.gx, startCell.gz, 1);
    return !goalWasBlocked ? [{ x: goalX, z: goalZ }] : [startCenter];
  }

  if (!goalWasBlocked && bestPartialIdx === goalIdx) {
    rawPoints[rawPoints.length - 1] = { x: goalX, z: goalZ };
  }

  // String-pull smoothing using exact line-of-sight against ordinary buildings
  const smoothed: Array<{ x: number; z: number }> = [];
  let anchorX = startX;
  let anchorZ = startZ;
  let idx = 0;

  while (idx < rawPoints.length) {
    let farthest = idx;
    for (let j = rawPoints.length - 1; j > idx; j--) {
      const pt = rawPoints[j]!;
      if (hasClearFriendlyLine(anchorX, anchorZ, pt.x, pt.z, buildings, clearance, ignoreGoalBuildingId)) {
        farthest = j;
        break;
      }
    }
    const chosen = rawPoints[farthest]!;
    smoothed.push(chosen);
    anchorX = chosen.x;
    anchorZ = chosen.z;
    idx = farthest + 1;
  }

  return smoothed;
}

/**
 * Finds whether a blocking structure (especially walls, towers, or other buildings)
 * obstructs an enemy stepping along (x, z) -> (nextX, nextZ), or sits directly
 * within attack reach along the path to the castle.
 */
export function findBlockingBuilding(
  enemyX: number,
  enemyZ: number,
  nextX: number,
  nextZ: number,
  enemyRadius: number,
  buildings: BuildingData[],
): BuildingData | null {
  let closest: BuildingData | null = null;
  let closestDist = Infinity;
  for (const b of buildings) {
    if (b.hp <= 0) continue;
    const def = BUILDING_DEFS[b.kind];
    if (!def.blocksMovement) continue;
    const bRadius = getBuildingRadius(b);
    const hitDist = bRadius + enemyRadius;
    const dNext = distance2D(nextX, nextZ, b.x, b.z);
    const dNow = distance2D(enemyX, enemyZ, b.x, b.z);
    if (dNext < hitDist || dNow < hitDist + 0.35) {
      if (dNow < closestDist) {
        closestDist = dNow;
        closest = b;
      }
    }
  }
  return closest;
}

export function computeAttackApproachPoint(
  soldierX: number,
  soldierZ: number,
  targetX: number,
  targetZ: number,
  attackRange: number,
  buildings: BuildingData[] = [],
): { x: number; z: number } {
  const dx = soldierX - targetX;
  const dz = soldierZ - targetZ;
  const d = Math.hypot(dx, dz);
  const standDist = Math.max(1.2, attackRange - 0.55);
  const baseAngle = d > 0.001 ? Math.atan2(dz, dx) : 0;

  const angleOffsets = [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35, Math.PI];
  let bestCandidate: { x: number; z: number } | null = null;
  let bestScore = Infinity;

  for (const offset of angleOffsets) {
    const angle = baseAngle + offset;
    const rawX = Math.max(-26.2, Math.min(26.2, targetX + Math.cos(angle) * standDist));
    const rawZ = Math.max(-26.2, Math.min(26.2, targetZ + Math.sin(angle) * standDist));
    const pushed =
      buildings.length > 0
        ? resolveNonWallBuildingPush(rawX, rawZ, 0.42, buildings)
        : { x: rawX, z: rawZ };
    const distToTarget = distance2D(pushed.x, pushed.z, targetX, targetZ);
    if (distToTarget <= attackRange - 0.1) {
      const score = distance2D(soldierX, soldierZ, pushed.x, pushed.z) + Math.abs(offset) * 1.4;
      if (score < bestScore) {
        bestScore = score;
        bestCandidate = pushed;
      }
    }
  }

  if (bestCandidate) {
    return bestCandidate;
  }

  return buildings.length > 0
    ? resolveNonWallBuildingPush(targetX, targetZ, 0.42, buildings)
    : { x: targetX, z: targetZ };
}

export function selectSoldierTarget(
  soldier: SoldierData,
  enemies: EnemyData[],
  options?: { isAttacking?: boolean },
): { targetEnemy: EnemyData | null; moveTo: { x: number; z: number } | null; shouldAttack: boolean } {
  const living = enemies.filter((e) => e.hp > 0);
  const engageRange = options?.isAttacking
    ? soldier.attackRange + SOLDIER_ATTACK_EXIT_BUFFER
    : soldier.attackRange;

  if (soldier.behaviorMode === 'manual') {
    if (soldier.order === 'attack_enemy' && soldier.targetEnemyId) {
      const target = living.find((e) => e.id === soldier.targetEnemyId) ?? null;
      if (target) {
        const d = distance2D(soldier.x, soldier.z, target.x, target.z);
        return {
          targetEnemy: target,
          moveTo: d > engageRange ? { x: target.x, z: target.z } : null,
          shouldAttack: d <= engageRange,
        };
      }
    }

    if (soldier.order === 'attack_location' && soldier.moveTarget) {
      const near = findClosestEnemyInRange(soldier.x, soldier.z, living, soldier.attackRange + 1.5);
      if (near) {
        const d = distance2D(soldier.x, soldier.z, near.x, near.z);
        return {
          targetEnemy: near,
          moveTo: d > engageRange ? { x: near.x, z: near.z } : null,
          shouldAttack: d <= engageRange,
        };
      }
      const distMove = distance2D(soldier.x, soldier.z, soldier.moveTarget.x, soldier.moveTarget.z);
      if (distMove > SOLDIER_MOVE_ARRIVAL_DIST) {
        return { targetEnemy: null, moveTo: soldier.moveTarget, shouldAttack: false };
      }
      return { targetEnemy: null, moveTo: null, shouldAttack: false };
    }

    if (soldier.order === 'move' && soldier.moveTarget) {
      const distMove = distance2D(soldier.x, soldier.z, soldier.moveTarget.x, soldier.moveTarget.z);
      if (distMove > SOLDIER_MOVE_ARRIVAL_DIST) {
        return { targetEnemy: null, moveTo: soldier.moveTarget, shouldAttack: false };
      }
      return { targetEnemy: null, moveTo: null, shouldAttack: false };
    }

    // Manual defend or idle: only strike enemies inside immediate attack range without chasing
    const immediate = findClosestEnemyInRange(soldier.x, soldier.z, living, engageRange);
    if (immediate) {
      return { targetEnemy: immediate, moveTo: null, shouldAttack: true };
    }
    const distToDefend = distance2D(soldier.x, soldier.z, soldier.defendPos.x, soldier.defendPos.z);
    if (soldier.order === 'defend' && distToDefend > SOLDIER_DEFEND_RETURN_DIST) {
      return { targetEnemy: null, moveTo: soldier.defendPos, shouldAttack: false };
    }
    return { targetEnemy: null, moveTo: null, shouldAttack: false };
  }

  // Assisted mode: complete explicit move orders before auto-acquiring enemies
  if (soldier.order === 'move' && soldier.moveTarget) {
    const distMove = distance2D(soldier.x, soldier.z, soldier.moveTarget.x, soldier.moveTarget.z);
    if (distMove > SOLDIER_MOVE_ARRIVAL_DIST) {
      return { targetEnemy: null, moveTo: soldier.moveTarget, shouldAttack: false };
    }
  }

  // Slight target stickiness prevents flip-flopping between nearly equidistant moving enemies
  const closest = findClosestEnemyInRange(soldier.x, soldier.z, living, soldier.detectionRange);
  let detected = closest;
  if (soldier.targetEnemyId) {
    const current = living.find((e) => e.id === soldier.targetEnemyId) ?? null;
    if (current) {
      const currentDist = distance2D(soldier.x, soldier.z, current.x, current.z);
      const maxStickyRange = options?.isAttacking
        ? Math.max(soldier.detectionRange, engageRange)
        : soldier.detectionRange;
      if (currentDist <= maxStickyRange) {
        const closestDist = closest ? distance2D(soldier.x, soldier.z, closest.x, closest.z) : Infinity;
        if (currentDist <= closestDist + 0.8) {
          detected = current;
        }
      }
    }
  }

  if (detected) {
    const d = distance2D(soldier.x, soldier.z, detected.x, detected.z);
    return {
      targetEnemy: detected,
      moveTo: d > engageRange ? { x: detected.x, z: detected.z } : null,
      shouldAttack: d <= engageRange,
    };
  }

  // Return to defendPos when no enemies are nearby
  const distHome = distance2D(soldier.x, soldier.z, soldier.defendPos.x, soldier.defendPos.z);
  if (distHome > SOLDIER_DEFEND_RETURN_DIST) {
    return { targetEnemy: null, moveTo: soldier.defendPos, shouldAttack: false };
  }
  return { targetEnemy: null, moveTo: null, shouldAttack: false };
}

export function findClosestEnemyInRange(
  x: number,
  z: number,
  enemies: EnemyData[],
  range: number,
): EnemyData | null {
  let best: EnemyData | null = null;
  let bestDist = range;
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    const d = distance2D(x, z, e.x, e.z);
    if (d <= bestDist) {
      bestDist = d;
      best = e;
    }
  }
  return best;
}

export function isCastleBreached(buildings: BuildingData[]): boolean {
  const castle = buildings.find((b) => b.kind === 'castle');
  return !castle || castle.hp <= 0;
}

export function createSoldierUnit(
  id: string,
  name: string,
  modelId: SoldierModelId,
  x: number,
  z: number,
): SoldierData {
  return {
    id,
    name,
    archetype: 'infantry',
    modelId,
    x,
    z,
    vx: 0,
    vz: 0,
    facing: 0,
    hp: 140,
    maxHp: 140,
    speed: 4.9,
    attackDamage: 22,
    attackRange: 3.4,
    detectionRange: 11.5,
    attackCooldown: 0.9,
    attackTimer: 0,
    behaviorMode: 'assisted',
    order: 'defend',
    moveTarget: null,
    defendPos: { x, z },
    targetEnemyId: null,
    animState: 'idle',
    deathTimer: 0,
    hitFlash: 0,
  };
}

export function getSpawnCoordinatesForDirection(
  direction: ApproachDirection,
  spreadOffset: number,
): { x: number; z: number } {
  const edge = 25.5;
  switch (direction) {
    case 'north':
      return { x: spreadOffset, z: -edge };
    case 'south':
      return { x: spreadOffset, z: edge };
    case 'east':
      return { x: edge, z: spreadOffset };
    case 'west':
      return { x: -edge, z: spreadOffset };
  }
}

export function createEnemyUnit(
  id: string,
  variant: EnemyVariant,
  direction: ApproachDirection,
  spreadOffset: number,
): EnemyData {
  const pos = getSpawnCoordinatesForDirection(direction, spreadOffset);
  const specs: Record<EnemyVariant, { hp: number; speed: number; dmg: number; cd: number }> = {
    raider: { hp: 100, speed: 2.9, dmg: 16, cd: 1.1 },
    berserker: { hp: 75, speed: 3.8, dmg: 20, cd: 0.85 },
    breacher: { hp: 175, speed: 2.2, dmg: 32, cd: 1.4 },
  };
  const spec = specs[variant];
  return {
    id,
    variant,
    direction,
    x: pos.x,
    z: pos.z,
    vx: 0,
    vz: 0,
    facing: Math.atan2(-pos.x, -pos.z),
    hp: spec.hp,
    maxHp: spec.hp,
    speed: spec.speed,
    attackDamage: spec.dmg,
    attackRange: 1.8,
    attackCooldown: spec.cd,
    attackTimer: 0,
    targetBuildingId: null,
    targetSoldierId: null,
    deathTimer: 0,
    hitFlash: 0,
  };
}

export function shouldReplaceSoldierVisual(
  currentVisual: { modelId: SoldierModelId; isFallback: boolean } | undefined,
  soldierModelId: SoldierModelId,
  isTargetModelLoaded: boolean,
): boolean {
  if (!currentVisual) return true;
  if (currentVisual.modelId !== soldierModelId) return true;
  if (currentVisual.isFallback && isTargetModelLoaded) return true;
  return false;
}

const VALID_SOLDIER_ORDERS = new Set<SoldierOrder>([
  'idle',
  'move',
  'attack_enemy',
  'attack_location',
  'defend',
]);
const VALID_ANIM_STATES = new Set<SoldierData['animState']>(['idle', 'move', 'attack', 'death']);

function isFinitePoint(value: unknown): value is { x: number; z: number } {
  if (!value || typeof value !== 'object') return false;
  const pt = value as { x?: unknown; z?: unknown };
  return typeof pt.x === 'number' && Number.isFinite(pt.x) && typeof pt.z === 'number' && Number.isFinite(pt.z);
}

function normalizeSavedSoldier(raw: unknown): SoldierData | null {
  if (!raw || typeof raw !== 'object') return null;
  const entry = raw as Partial<SoldierData>;
  if (typeof entry.id !== 'string' || entry.id.trim().length === 0) return null;
  if (typeof entry.modelId !== 'string' || entry.modelId.trim().length === 0) return null;

  const modelId = entry.modelId === entry.modelId.trim() ? entry.modelId : entry.modelId.trim();
  const x = typeof entry.x === 'number' && Number.isFinite(entry.x) ? entry.x : 0;
  const z = typeof entry.z === 'number' && Number.isFinite(entry.z) ? entry.z : 0;
  const base = createSoldierUnit(
    entry.id,
    typeof entry.name === 'string' && entry.name.length > 0 ? entry.name : modelId,
    modelId,
    x,
    z,
  );

  const maxHp =
    typeof entry.maxHp === 'number' && Number.isFinite(entry.maxHp) && entry.maxHp > 0
      ? entry.maxHp
      : base.maxHp;
  const hp =
    typeof entry.hp === 'number' && Number.isFinite(entry.hp)
      ? Math.max(0, Math.min(maxHp, entry.hp))
      : maxHp;

  return {
    ...base,
    id: entry.id,
    name: typeof entry.name === 'string' && entry.name.length > 0 ? entry.name : modelId,
    archetype: 'infantry',
    modelId,
    x,
    z,
    vx: typeof entry.vx === 'number' && Number.isFinite(entry.vx) ? entry.vx : 0,
    vz: typeof entry.vz === 'number' && Number.isFinite(entry.vz) ? entry.vz : 0,
    facing: typeof entry.facing === 'number' && Number.isFinite(entry.facing) ? entry.facing : 0,
    hp,
    maxHp,
    speed: typeof entry.speed === 'number' && Number.isFinite(entry.speed) && entry.speed > 0 ? entry.speed : base.speed,
    attackDamage:
      typeof entry.attackDamage === 'number' && Number.isFinite(entry.attackDamage)
        ? entry.attackDamage
        : base.attackDamage,
    attackRange:
      typeof entry.attackRange === 'number' && Number.isFinite(entry.attackRange) && entry.attackRange > 0
        ? entry.attackRange
        : base.attackRange,
    detectionRange:
      typeof entry.detectionRange === 'number' && Number.isFinite(entry.detectionRange) && entry.detectionRange > 0
        ? entry.detectionRange
        : base.detectionRange,
    attackCooldown:
      typeof entry.attackCooldown === 'number' && Number.isFinite(entry.attackCooldown) && entry.attackCooldown > 0
        ? entry.attackCooldown
        : base.attackCooldown,
    attackTimer:
      typeof entry.attackTimer === 'number' && Number.isFinite(entry.attackTimer)
        ? Math.max(0, entry.attackTimer)
        : 0,
    behaviorMode: entry.behaviorMode === 'manual' ? 'manual' : 'assisted',
    order: entry.order && VALID_SOLDIER_ORDERS.has(entry.order) ? entry.order : 'defend',
    moveTarget: isFinitePoint(entry.moveTarget) ? { x: entry.moveTarget.x, z: entry.moveTarget.z } : null,
    defendPos: isFinitePoint(entry.defendPos) ? { x: entry.defendPos.x, z: entry.defendPos.z } : { x, z },
    targetEnemyId:
      typeof entry.targetEnemyId === 'string' && entry.targetEnemyId.length > 0
        ? entry.targetEnemyId
        : null,
    animState:
      entry.animState && VALID_ANIM_STATES.has(entry.animState) ? entry.animState : 'idle',
    deathTimer:
      typeof entry.deathTimer === 'number' && Number.isFinite(entry.deathTimer)
        ? Math.max(0, entry.deathTimer)
        : 0,
    hitFlash:
      typeof entry.hitFlash === 'number' && Number.isFinite(entry.hitFlash)
        ? Math.max(0, entry.hitFlash)
        : 0,
  };
}

function getMinimumNextIdCounter(entities: Array<{ id?: unknown }>): number {
  let minNext = 100;
  for (const item of entities) {
    if (!item || typeof item.id !== 'string') continue;
    const match = item.id.match(/_(\d+)$/);
    if (!match) continue;
    const num = Number(match[1]);
    if (Number.isFinite(num) && num + 1 > minNext) {
      minNext = num + 1;
    }
  }
  return minNext;
}

export function serializeGameState(state: Omit<SaveGameData, 'version' | 'savedAt'>): string {
  const payload: SaveGameData = {
    version: SAVE_VERSION,
    savedAt: new Date().toISOString(),
    ...state,
    soldiers: state.soldiers.map((s) => ({
      ...s,
      moveTarget: s.moveTarget ? { x: s.moveTarget.x, z: s.moveTarget.z } : null,
      defendPos: { x: s.defendPos.x, z: s.defendPos.z },
    })),
  };
  return JSON.stringify(payload);
}

export function deserializeGameState(raw: string): SaveGameData | null {
  try {
    const parsed = JSON.parse(raw) as Partial<SaveGameData>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.version !== SAVE_VERSION) return null;
    if (!parsed.resources || !Array.isArray(parsed.buildings) || !Array.isArray(parsed.workers)) {
      return null;
    }
    if (typeof parsed.seed !== 'number' || !parsed.stats) return null;
    const soldiers = Array.isArray(parsed.soldiers)
      ? parsed.soldiers
          .map((entry) => normalizeSavedSoldier(entry))
          .filter((s): s is SoldierData => s !== null)
      : [];
    const enemies = Array.isArray(parsed.enemies) ? parsed.enemies : [];
    const parsedNextId =
      typeof parsed.nextIdCounter === 'number' && Number.isFinite(parsed.nextIdCounter)
        ? parsed.nextIdCounter
        : 100;
    const minNextId = getMinimumNextIdCounter([
      ...parsed.buildings,
      ...parsed.workers,
      ...soldiers,
      ...enemies,
    ]);
    return {
      version: SAVE_VERSION,
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
      seed: parsed.seed,
      resources: {
        wood: Number(parsed.resources.wood ?? STARTING_RESOURCES.wood),
        iron: Number(parsed.resources.iron ?? STARTING_RESOURCES.iron),
        gold: Number(parsed.resources.gold ?? STARTING_RESOURCES.gold),
      },
      stats: parsed.stats,
      resourceNodes: Array.isArray(parsed.resourceNodes) ? parsed.resourceNodes : [],
      buildings: parsed.buildings,
      workers: parsed.workers,
      soldiers,
      enemies,
      nextIdCounter: Math.max(parsedNextId, minNextId),
    };
  } catch {
    return null;
  }
}
