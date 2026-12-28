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
  STARTING_RESOURCES,
  WorkerData,
} from './types';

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

export function selectSoldierTarget(
  soldier: SoldierData,
  enemies: EnemyData[],
): { targetEnemy: EnemyData | null; moveTo: { x: number; z: number } | null; shouldAttack: boolean } {
  const living = enemies.filter((e) => e.hp > 0);

  if (soldier.behaviorMode === 'manual') {
    if (soldier.order === 'attack_enemy' && soldier.targetEnemyId) {
      const target = living.find((e) => e.id === soldier.targetEnemyId) ?? null;
      if (target) {
        const d = distance2D(soldier.x, soldier.z, target.x, target.z);
        return {
          targetEnemy: target,
          moveTo: d > soldier.attackRange ? { x: target.x, z: target.z } : null,
          shouldAttack: d <= soldier.attackRange,
        };
      }
    }

    if (soldier.order === 'attack_location' && soldier.moveTarget) {
      const near = findClosestEnemyInRange(soldier.x, soldier.z, living, soldier.attackRange + 1.5);
      if (near) {
        const d = distance2D(soldier.x, soldier.z, near.x, near.z);
        return {
          targetEnemy: near,
          moveTo: d > soldier.attackRange ? { x: near.x, z: near.z } : null,
          shouldAttack: d <= soldier.attackRange,
        };
      }
      return { targetEnemy: null, moveTo: soldier.moveTarget, shouldAttack: false };
    }

    if (soldier.order === 'move' && soldier.moveTarget) {
      return { targetEnemy: null, moveTo: soldier.moveTarget, shouldAttack: false };
    }

    // Manual defend or idle: only strike enemies inside immediate attack range without chasing
    const immediate = findClosestEnemyInRange(soldier.x, soldier.z, living, soldier.attackRange);
    if (immediate) {
      return { targetEnemy: immediate, moveTo: null, shouldAttack: true };
    }
    const distToDefend = distance2D(soldier.x, soldier.z, soldier.defendPos.x, soldier.defendPos.z);
    if (soldier.order === 'defend' && distToDefend > 0.6) {
      return { targetEnemy: null, moveTo: soldier.defendPos, shouldAttack: false };
    }
    return { targetEnemy: null, moveTo: null, shouldAttack: false };
  }

  // Assisted mode: detect enemies within detectionRange, engage, or return to defendPos
  if (soldier.order === 'move' && soldier.moveTarget) {
    const distMove = distance2D(soldier.x, soldier.z, soldier.moveTarget.x, soldier.moveTarget.z);
    if (distMove > 0.5) {
      return { targetEnemy: null, moveTo: soldier.moveTarget, shouldAttack: false };
    }
  }

  const detected = findClosestEnemyInRange(soldier.x, soldier.z, living, soldier.detectionRange);
  if (detected) {
    const d = distance2D(soldier.x, soldier.z, detected.x, detected.z);
    return {
      targetEnemy: detected,
      moveTo: d > soldier.attackRange ? { x: detected.x, z: detected.z } : null,
      shouldAttack: d <= soldier.attackRange,
    };
  }

  // Return to defendPos when no enemies are nearby
  const distHome = distance2D(soldier.x, soldier.z, soldier.defendPos.x, soldier.defendPos.z);
  if (distHome > 0.7) {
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

export function serializeGameState(state: Omit<SaveGameData, 'version' | 'savedAt'>): string {
  const payload: SaveGameData = {
    version: SAVE_VERSION,
    savedAt: new Date().toISOString(),
    ...state,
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
      soldiers: Array.isArray(parsed.soldiers) ? parsed.soldiers : [],
      enemies: Array.isArray(parsed.enemies) ? parsed.enemies : [],
      nextIdCounter: typeof parsed.nextIdCounter === 'number' ? parsed.nextIdCounter : 100,
    };
  } catch {
    return null;
  }
}
