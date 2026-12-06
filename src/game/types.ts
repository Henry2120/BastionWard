export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type ResourceType = 'wood' | 'iron' | 'gold';

export interface ResourcePool {
  wood: number;
  iron: number;
  gold: number;
}

export type BuildingKind =
  | 'castle'
  | 'wall'
  | 'tower'
  | 'barracks'
  | 'storage'
  | 'outpost';

export type SoldierArchetype = 'infantry';
export type SoldierModelId = 'serika' | 'airi';
export type CombatBehaviorMode = 'assisted' | 'manual';

export type WorkerTask =
  | 'idle'
  | 'moving_to_node'
  | 'gathering'
  | 'returning'
  | 'moving';

export type SoldierOrder =
  | 'idle'
  | 'move'
  | 'attack_enemy'
  | 'attack_location'
  | 'defend';

export type EnemyVariant = 'raider' | 'berserker' | 'breacher';
export type ApproachDirection = 'north' | 'east' | 'south' | 'west';

export interface BuildingDefinition {
  kind: BuildingKind;
  name: string;
  description: string;
  cost: ResourcePool;
  maxHp: number;
  footprint: 1 | 2; // 1x1 or 2x2 grid cells
  hotkey: string;
  attackRange?: number;
  attackDamage?: number;
  attackCooldown?: number;
  isDropoff?: boolean;
  blocksMovement?: boolean;
}

export interface CastleTierSpec {
  level: 1 | 2 | 3;
  name: string;
  maxHp: number;
  upgradeCost: ResourcePool | null;
}

export interface ResourceNodeData {
  id: string;
  type: ResourceType;
  x: number;
  z: number;
  gridX: number;
  gridZ: number;
  remaining: number;
  maxRemaining: number;
}

export interface BuildingData {
  id: string;
  kind: BuildingKind;
  gridX: number;
  gridZ: number;
  footprint: 1 | 2;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  level: 1 | 2 | 3;
  attackTimer: number;
  hitFlash: number;
}

export interface WorkerData {
  id: string;
  name: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  facing: number;
  hp: number;
  maxHp: number;
  speed: number;
  task: WorkerTask;
  targetResourceType: ResourceType | null;
  targetNodeId: string | null;
  targetDropoffId: string | null;
  moveTarget: { x: number; z: number } | null;
  gatherTimer: number;
  carryType: ResourceType | null;
  carryAmount: number;
  hitFlash: number;
}

export interface SoldierData {
  id: string;
  name: string;
  archetype: SoldierArchetype;
  modelId: SoldierModelId;
  x: number;
  z: number;
  vx: number;
  vz: number;
  facing: number;
  hp: number;
  maxHp: number;
  speed: number;
  attackDamage: number;
  attackRange: number;
  detectionRange: number;
  attackCooldown: number;
  attackTimer: number;
  behaviorMode: CombatBehaviorMode;
  order: SoldierOrder;
  moveTarget: { x: number; z: number } | null;
  defendPos: { x: number; z: number };
  targetEnemyId: string | null;
  animState: 'idle' | 'move' | 'attack' | 'death';
  deathTimer: number;
  hitFlash: number;
}

export interface EnemyData {
  id: string;
  variant: EnemyVariant;
  direction: ApproachDirection;
  x: number;
  z: number;
  vx: number;
  vz: number;
  facing: number;
  hp: number;
  maxHp: number;
  speed: number;
  attackDamage: number;
  attackRange: number;
  attackCooldown: number;
  attackTimer: number;
  targetBuildingId: string | null;
  targetSoldierId: string | null;
  deathTimer: number;
  hitFlash: number;
}

export type SelectionTarget =
  | { kind: 'worker'; id: string }
  | { kind: 'soldier'; id: string }
  | { kind: 'building'; id: string }
  | { kind: 'node'; id: string }
  | null;

export interface NotificationItem {
  id: string;
  text: string;
  tone: 'info' | 'warning' | 'danger' | 'success';
  timestamp: number;
}

export interface RunStats {
  elapsedSeconds: number;
  enemiesDefeated: number;
  buildingsConstructed: number;
  resourcesGathered: number;
  raidsTriggered: number;
  castleLevel: 1 | 2 | 3;
}

export interface GlbModelStatus {
  modelId: SoldierModelId;
  fileName: string;
  loaded: boolean;
  fallbackUsed: boolean;
  availableClips: string[];
  mappedClips: {
    idle: string | null;
    move: string | null;
    attack: string | null;
    death: string | null;
  };
}

export interface HudSnapshot {
  phase: GamePhase;
  seed: number;
  speed: 1 | 2;
  resources: ResourcePool;
  workerCount: number;
  soldierCount: number;
  enemyCount: number;
  castleHp: number;
  castleMaxHp: number;
  castleLevel: 1 | 2 | 3;
  buildMode: BuildingKind | null;
  commandMode: 'none' | 'move' | 'attack' | 'defend' | 'gather';
  selected: {
    kind: 'worker' | 'soldier' | 'building' | 'node';
    id: string;
    title: string;
    subtitle: string;
    hp?: number;
    maxHp?: number;
    workerTask?: WorkerTask;
    targetResourceType?: ResourceType | null;
    carryType?: ResourceType | null;
    carryAmount?: number;
    soldierMode?: CombatBehaviorMode;
    soldierOrder?: SoldierOrder;
    soldierModelId?: SoldierModelId;
    buildingKind?: BuildingKind;
    buildingLevel?: 1 | 2 | 3;
    nodeType?: ResourceType;
    nodeRemaining?: number;
  } | null;
  workers: Array<{
    id: string;
    name: string;
    task: WorkerTask;
    targetResourceType: ResourceType | null;
  }>;
  soldiers: Array<{
    id: string;
    name: string;
    modelId: SoldierModelId;
    hp: number;
    maxHp: number;
    behaviorMode: CombatBehaviorMode;
    order: SoldierOrder;
  }>;
  stats: RunStats;
  notifications: NotificationItem[];
  glbModels: GlbModelStatus[];
  hasSavedGame: boolean;
}

export const SAVE_VERSION = 1;

export interface SaveGameData {
  version: number;
  savedAt: string;
  seed: number;
  resources: ResourcePool;
  stats: RunStats;
  resourceNodes: ResourceNodeData[];
  buildings: BuildingData[];
  workers: WorkerData[];
  soldiers: SoldierData[];
  enemies: EnemyData[];
  nextIdCounter: number;
}

export const CELL_SIZE = 2;
export const GRID_MIN = -14;
export const GRID_MAX = 13; // 28 x 28 grid -> world -28..+28

export const STARTING_RESOURCES: ResourcePool = {
  wood: 180,
  iron: 75,
  gold: 50,
};

export const CASTLE_TIERS: Record<1 | 2 | 3, CastleTierSpec> = {
  1: {
    level: 1,
    name: 'Wooden Keep',
    maxHp: 1000,
    upgradeCost: { wood: 160, iron: 80, gold: 50 },
  },
  2: {
    level: 2,
    name: 'Reinforced Bastion',
    maxHp: 1650,
    upgradeCost: { wood: 260, iron: 160, gold: 110 },
  },
  3: {
    level: 3,
    name: 'Fortified Citadel',
    maxHp: 2500,
    upgradeCost: null,
  },
};

export const SOLDIER_RECRUIT_COST: ResourcePool = {
  wood: 35,
  iron: 30,
  gold: 25,
};

export const BUILDING_DEFS: Record<BuildingKind, BuildingDefinition> = {
  castle: {
    kind: 'castle',
    name: 'Main Castle',
    description: 'Heart of the settlement. Protect it at all costs.',
    cost: { wood: 0, iron: 0, gold: 0 },
    maxHp: 1000,
    footprint: 2,
    hotkey: '',
    isDropoff: true,
    blocksMovement: true,
  },
  wall: {
    kind: 'wall',
    name: 'Palisade Wall',
    description: 'Blocks enemy advance and forces raiders to breach it.',
    cost: { wood: 20, iron: 10, gold: 0 },
    maxHp: 340,
    footprint: 1,
    hotkey: '1',
    blocksMovement: true,
  },
  tower: {
    kind: 'tower',
    name: 'Watchtower',
    description: 'Fires bolts automatically at approaching enemies.',
    cost: { wood: 55, iron: 30, gold: 15 },
    maxHp: 380,
    footprint: 1,
    hotkey: '2',
    attackRange: 11.5,
    attackDamage: 20,
    attackCooldown: 1.05,
    blocksMovement: true,
  },
  barracks: {
    kind: 'barracks',
    name: 'Barracks',
    description: 'Trains and deploys garrison soldiers.',
    cost: { wood: 75, iron: 40, gold: 20 },
    maxHp: 560,
    footprint: 2,
    hotkey: '3',
    blocksMovement: true,
  },
  storage: {
    kind: 'storage',
    name: 'Storehouse',
    description: 'Nearby resource drop-off point for workers.',
    cost: { wood: 45, iron: 15, gold: 0 },
    maxHp: 420,
    footprint: 1,
    hotkey: '4',
    isDropoff: true,
    blocksMovement: true,
  },
  outpost: {
    kind: 'outpost',
    name: 'Frontier Outpost',
    description: 'Secondary keep that stores resources and fires short-range bolts.',
    cost: { wood: 90, iron: 55, gold: 35 },
    maxHp: 520,
    footprint: 1,
    hotkey: '5',
    attackRange: 8.5,
    attackDamage: 14,
    attackCooldown: 1.25,
    isDropoff: true,
    blocksMovement: true,
  },
};
