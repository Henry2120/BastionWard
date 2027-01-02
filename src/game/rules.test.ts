import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addResources,
  canAfford,
  canDismantleBuilding,
  canPlaceBuilding,
  computeAttackApproachPoint,
  createInitialMap,
  createEnemyUnit,
  createSoldierUnit,
  deductCost,
  deserializeGameState,
  dismantleBuildingInState,
  distance2D,
  distanceToBuildingEdge,
  findBlockingBuilding,
  findFriendlyPath,
  gridToWorldCenter,
  hasClearFriendlyLine,
  INFINITE_RESOURCES_ENABLED,
  isCastleBreached,
  isOrdinaryObstacleBuilding,
  refundBuildingCost,
  resolveNonWallBuildingPush,
  selectSoldierTarget,
  serializeGameState,
  shouldReplaceSoldierVisual,
  SOLDIER_ATTACK_EXIT_BUFFER,
  SOLDIER_DEFEND_RETURN_DIST,
  SOLDIER_MOVE_ARRIVAL_DIST,
  upgradeCastleBuilding,
  worldToGrid,
} from './rules';
import {
  CURRENT_RECRUIT_MODEL_ID,
  formatSoldierDisplayName,
  getStudentVariant,
} from './studentRegistry';
import {
  BUILDING_DEFS,
  BuildingData,
  BuildingKind,
  CASTLE_TIERS,
  SOLDIER_RECRUIT_COST,
  STARTING_RESOURCES,
} from './types';

test('seeded map generation is deterministic and varies across seeds', () => {
  const mapA1 = createInitialMap(101);
  const mapA2 = createInitialMap(101);
  const mapB = createInitialMap(202);

  assert.deepEqual(mapA1.resourceNodes, mapA2.resourceNodes);
  assert.notDeepEqual(mapA1.resourceNodes, mapB.resourceNodes);
  assert.equal(mapA1.buildings[0]?.kind, 'castle');
  assert.equal(mapA1.workers.length, 3);
  assert.deepEqual(
    mapA1.workers.map((worker) => worker.targetResourceType).sort(),
    ['gold', 'iron', 'wood'],
  );
  for (const worker of mapA1.workers) {
    assert.equal(worker.task, 'moving_to_node');
    const node = mapA1.resourceNodes.find((resourceNode) => resourceNode.id === worker.targetNodeId);
    assert.ok(node);
    assert.equal(node.type, worker.targetResourceType);
    assert.ok(node.remaining > 0);
  }
  assert.equal(new Set(mapA1.workers.map((worker) => worker.targetNodeId)).size, 3);
  assert.ok(mapA1.resourceNodes.some((n) => n.type === 'wood'));
  assert.ok(mapA1.resourceNodes.some((n) => n.type === 'iron'));
  assert.ok(mapA1.resourceNodes.some((n) => n.type === 'gold'));
});

test('building placement prevents overlaps, resource collisions, and out-of-bounds', () => {
  const map = createInitialMap(42);
  // Castle occupies (-1,-1) to (0,0)
  assert.equal(canPlaceBuilding('wall', 0, 0, map.buildings, map.resourceNodes), false);
  assert.equal(canPlaceBuilding('barracks', -1, -1, map.buildings, map.resourceNodes), false);
  // Out of map bounds
  assert.equal(canPlaceBuilding('wall', -99, 0, map.buildings, map.resourceNodes), false);
  assert.equal(canPlaceBuilding('barracks', 13, 13, map.buildings, map.resourceNodes), false);
  // Resource node overlap
  const node = map.resourceNodes[0]!;
  assert.equal(canPlaceBuilding('wall', node.gridX, node.gridZ, map.buildings, map.resourceNodes), false);
  // Valid open courtyard tile
  assert.equal(canPlaceBuilding('wall', 2, 2, map.buildings, map.resourceNodes), true);
});

test('resource deduction and castle upgrade progression Lv1 -> Lv2 -> Lv3', () => {
  const map = createInitialMap(7);
  const castle = map.buildings[0]!;
  let pool = { wood: 500, iron: 500, gold: 500 };

  assert.equal(canAfford(pool, BUILDING_DEFS.wall.cost, false), true);
  pool = deductCost(pool, BUILDING_DEFS.wall.cost, false);
  assert.equal(pool.wood, 500 - BUILDING_DEFS.wall.cost.wood);

  const up2 = upgradeCastleBuilding(castle, pool, false);
  assert.equal(up2.upgraded, true);
  assert.equal(up2.nextCastle.level, 2);
  assert.equal(up2.nextCastle.maxHp, CASTLE_TIERS[2].maxHp);

  const up3 = upgradeCastleBuilding(up2.nextCastle, up2.nextResources, false);
  assert.equal(up3.upgraded, true);
  assert.equal(up3.nextCastle.level, 3);
  assert.equal(up3.nextCastle.maxHp, CASTLE_TIERS[3].maxHp);

  const upMax = upgradeCastleBuilding(up3.nextCastle, up3.nextResources, false);
  assert.equal(upMax.upgraded, false);
});

test('infinite-resource policy permits costs without spending and can be disabled', () => {
  assert.equal(INFINITE_RESOURCES_ENABLED, true);
  const empty = { wood: 0, iron: 0, gold: 0 };
  const costs = [BUILDING_DEFS.wall.cost, SOLDIER_RECRUIT_COST, CASTLE_TIERS[1].upgradeCost!];

  for (const cost of costs) {
    assert.equal(canAfford(empty, cost), true);
    assert.deepEqual(deductCost(empty, cost), empty);
    assert.equal(canAfford(empty, cost, false), false);
  }

  const castle = createInitialMap(8).buildings[0]!;
  const freeUpgrade = upgradeCastleBuilding(castle, empty);
  assert.equal(freeUpgrade.upgraded, true);
  assert.deepEqual(freeUpgrade.nextResources, empty);

  const deniedUpgrade = upgradeCastleBuilding(castle, empty, false);
  assert.equal(deniedUpgrade.upgraded, false);
  assert.deepEqual(deniedUpgrade.nextResources, empty);
  assert.deepEqual(deductCost(empty, BUILDING_DEFS.wall.cost, false), empty);

  assert.deepEqual(addResources(empty, 'wood', 10), { wood: 10, iron: 0, gold: 0 });
});

test('walls block enemy advance toward castle until destroyed', () => {
  const map = createInitialMap(11);
  const wallPos = gridToWorldCenter(0, 3, 1);
  const wall = {
    id: 'wall_1',
    kind: 'wall' as const,
    gridX: 0,
    gridZ: 3,
    footprint: 1 as const,
    x: wallPos.x,
    z: wallPos.z,
    hp: 340,
    maxHp: 340,
    level: 1 as const,
    attackTimer: 0,
    hitFlash: 0,
  };
  const buildings = [...map.buildings, wall];
  const enemy = createEnemyUnit('e1', 'raider', 'south', wallPos.x);
  // Place enemy directly approaching wall from south
  enemy.x = wallPos.x;
  enemy.z = wallPos.z + 1.2;

  const blocker = findBlockingBuilding(enemy.x, enemy.z, wallPos.x, wallPos.z + 0.8, 0.55, buildings);
  assert.equal(blocker?.id, 'wall_1');

  // Once wall is destroyed, enemy is no longer blocked at that position
  wall.hp = 0;
  const afterDestroy = findBlockingBuilding(enemy.x, enemy.z, wallPos.x, wallPos.z + 0.8, 0.55, buildings);
  assert.equal(afterDestroy, null);
});

test('soldier assisted vs manual combat behavior and defend-position return', () => {
  const soldier = createSoldierUnit('s1', 'Serika #1', 'serika', 0, 6);
  const farEnemy = createEnemyUnit('e1', 'raider', 'south', 0);
  farEnemy.x = 0;
  farEnemy.z = 13; // 7 units away: inside assisted detection (11.5), outside attack range (3.4)

  // Assisted detects and moves toward enemy
  soldier.behaviorMode = 'assisted';
  const assistedDecision = selectSoldierTarget(soldier, [farEnemy]);
  assert.equal(assistedDecision.targetEnemy?.id, 'e1');
  assert.ok(assistedDecision.moveTo);
  assert.equal(assistedDecision.shouldAttack, false);

  // Manual defend holds position and does not chase out-of-range enemy
  soldier.behaviorMode = 'manual';
  soldier.order = 'defend';
  const manualDecision = selectSoldierTarget(soldier, [farEnemy]);
  assert.equal(manualDecision.targetEnemy, null);
  assert.equal(manualDecision.shouldAttack, false);

  // Assisted returns to defendPos once enemy is dead
  soldier.behaviorMode = 'assisted';
  soldier.x = 2;
  soldier.z = 11;
  farEnemy.hp = 0;
  const returnDecision = selectSoldierTarget(soldier, [farEnemy]);
  assert.deepEqual(returnDecision.moveTo, { x: 0, z: 6 });
});

test('breaching the main castle triggers castle breach state', () => {
  const map = createInitialMap(5);
  assert.equal(isCastleBreached(map.buildings), false);
  map.buildings[0]!.hp = 0;
  assert.equal(isCastleBreached(map.buildings), true);
});

test('versioned save/load round-trip preserves state and rejects mismatched version', () => {
  const map = createInitialMap(99);
  const raw = serializeGameState({
    seed: 99,
    resources: { ...STARTING_RESOURCES, wood: 333 },
    stats: {
      elapsedSeconds: 45,
      enemiesDefeated: 4,
      buildingsConstructed: 3,
      resourcesGathered: 120,
      raidsTriggered: 1,
      castleLevel: 2,
    },
    resourceNodes: map.resourceNodes,
    buildings: map.buildings,
    workers: map.workers,
    soldiers: [createSoldierUnit('s1', 'Serika', 'serika', 2, 4)],
    enemies: [],
    nextIdCounter: 25,
  });

  const loaded = deserializeGameState(raw);
  assert.ok(loaded);
  assert.equal(loaded.seed, 99);
  assert.equal(loaded.resources.wood, 333);
  assert.equal(loaded.soldiers.length, 1);
  assert.deepEqual(loaded.workers, map.workers);

  const badVersion = raw.replace('"version":1', '"version":999');
  assert.equal(deserializeGameState(badVersion), null);
});

function makeTestBuilding(
  id: string,
  kind: BuildingKind,
  gridX: number,
  gridZ: number,
): BuildingData {
  const def = BUILDING_DEFS[kind];
  const pos = gridToWorldCenter(gridX, gridZ, def.footprint);
  return {
    id,
    kind,
    gridX,
    gridZ,
    footprint: def.footprint,
    x: pos.x,
    z: pos.z,
    hp: def.maxHp,
    maxHp: def.maxHp,
    level: 1,
    attackTimer: 0,
    hitFlash: 0,
  };
}

test('dismantling refunds 100% cost once for every non-castle structure and protects the castle', () => {
  const map = createInitialMap(17);
  const castle = map.buildings[0]!;
  const kinds: BuildingKind[] = ['wall', 'tower', 'barracks', 'storage', 'outpost'];

  // Main Castle can never be dismantled
  assert.equal(canDismantleBuilding(castle), false);
  const castleAttempt = dismantleBuildingInState(map.buildings, STARTING_RESOURCES, castle.id);
  assert.equal(castleAttempt.dismantled, false);
  assert.equal(castleAttempt.removed, null);
  assert.equal(castleAttempt.nextBuildings.length, map.buildings.length);
  assert.deepEqual(castleAttempt.nextResources, STARTING_RESOURCES);

  for (const kind of kinds) {
    const b = makeTestBuilding(`b_${kind}`, kind, 4, 4);
    assert.equal(canDismantleBuilding(b), true);

    const startPool = { wood: 100, iron: 50, gold: 25 };
    const expectedRefund = refundBuildingCost(startPool, kind);
    const cost = BUILDING_DEFS[kind].cost;
    assert.deepEqual(expectedRefund, {
      wood: startPool.wood + cost.wood,
      iron: startPool.iron + cost.iron,
      gold: startPool.gold + cost.gold,
    });

    const first = dismantleBuildingInState([castle, b], startPool, b.id);
    assert.equal(first.dismantled, true);
    assert.equal(first.removed?.id, b.id);
    assert.equal(first.nextBuildings.length, 1);
    assert.equal(first.nextBuildings[0]?.id, castle.id);
    assert.deepEqual(first.nextResources, expectedRefund);

    // Repeating dismantle on same id refunds nothing extra
    const second = dismantleBuildingInState(first.nextBuildings, first.nextResources, b.id);
    assert.equal(second.dismantled, false);
    assert.equal(second.removed, null);
    assert.deepEqual(second.nextResources, expectedRefund);

    // Destroyed buildings (hp <= 0) cannot be dismantled for refunds
    const wrecked = { ...b, hp: 0 };
    assert.equal(canDismantleBuilding(wrecked), false);
    const wreckedAttempt = dismantleBuildingInState([castle, wrecked], startPool, wrecked.id);
    assert.equal(wreckedAttempt.dismantled, false);
    assert.deepEqual(wreckedAttempt.nextResources, startPool);
  }
});

test('friendly navigation routes around ordinary buildings and reaches the opposite side', () => {
  const barracks = makeTestBuilding('barracks_1', 'barracks', 0, 3);
  const start = { x: barracks.x, z: barracks.z - 4 };
  const goal = { x: barracks.x, z: barracks.z + 4 };

  assert.equal(isOrdinaryObstacleBuilding(barracks), true);
  assert.equal(hasClearFriendlyLine(start.x, start.z, goal.x, goal.z, [barracks]), false);

  const path = findFriendlyPath(start.x, start.z, goal.x, goal.z, [barracks]);
  assert.ok(path.length >= 2);
  assert.deepEqual(path[path.length - 1], goal);

  let prev = start;
  for (const pt of path) {
    assert.equal(
      hasClearFriendlyLine(prev.x, prev.z, pt.x, pt.z, [barracks]),
      true,
      `segment (${prev.x},${prev.z}) -> (${pt.x},${pt.z}) should stay clear of barracks`,
    );
    prev = pt;
  }

  // Goal inside a drop-off building center resolves to a walkable exterior cell
  const storage = makeTestBuilding('storage_1', 'storage', 4, 2);
  const dropPath = findFriendlyPath(0, 0, storage.x, storage.z, [storage]);
  assert.ok(dropPath.length >= 1);
  const dropEnd = dropPath[dropPath.length - 1]!;
  const endGrid = worldToGrid(dropEnd.x, dropEnd.z, 1);
  assert.ok(
    endGrid.gridX < storage.gridX ||
      endGrid.gridX >= storage.gridX + storage.footprint ||
      endGrid.gridZ < storage.gridZ ||
      endGrid.gridZ >= storage.gridZ + storage.footprint,
  );
});

test('walls are excluded from friendly detouring while still blocking enemies', () => {
  const wall = makeTestBuilding('wall_nav', 'wall', 0, 3);
  const start = { x: wall.x, z: wall.z - 3 };
  const goal = { x: wall.x, z: wall.z + 3 };

  assert.equal(isOrdinaryObstacleBuilding(wall), false);
  assert.equal(hasClearFriendlyLine(start.x, start.z, goal.x, goal.z, [wall]), true);
  assert.deepEqual(findFriendlyPath(start.x, start.z, goal.x, goal.z, [wall]), [goal]);

  // Friendly push-out ignores walls, yet ejects points inside ordinary buildings
  const pushedWall = resolveNonWallBuildingPush(wall.x, wall.z, 0.35, [wall]);
  assert.deepEqual(pushedWall, { x: wall.x, z: wall.z });

  const tower = makeTestBuilding('tower_nav', 'tower', 3, 3);
  const pushedTower = resolveNonWallBuildingPush(tower.x, tower.z, 0.35, [tower]);
  assert.ok(distanceToBuildingEdge(pushedTower.x, pushedTower.z, tower) >= 0.34);

  // Enemy wall blocking remains intact
  const enemy = createEnemyUnit('e_wall', 'raider', 'south', wall.x);
  enemy.x = wall.x;
  enemy.z = wall.z + 1.2;
  assert.equal(findBlockingBuilding(enemy.x, enemy.z, wall.x, wall.z + 0.8, 0.55, [wall])?.id, wall.id);
});

test('student manual chase, attack-location, and assisted engage remain intact', () => {
  const student = createSoldierUnit('s_combat', 'Hina (Dress)', 'hina__dress', 0, 6);
  const enemy = createEnemyUnit('e_combat', 'raider', 'south', 0);
  enemy.x = 0;
  enemy.z = 12;

  // Manual explicit attack chases out-of-range target and engages once inside attackRange
  student.behaviorMode = 'manual';
  student.order = 'attack_enemy';
  student.targetEnemyId = enemy.id;
  const chase = selectSoldierTarget(student, [enemy]);
  assert.equal(chase.targetEnemy?.id, enemy.id);
  assert.deepEqual(chase.moveTo, { x: enemy.x, z: enemy.z });
  assert.equal(chase.shouldAttack, false);

  enemy.z = 6 + student.attackRange - 0.5;
  const strike = selectSoldierTarget(student, [enemy]);
  assert.equal(strike.targetEnemy?.id, enemy.id);
  assert.equal(strike.shouldAttack, true);

  // Manual attack-location intercepts nearby enemy slightly beyond attack range
  enemy.z = 6 + student.attackRange + 1.0;
  student.order = 'attack_location';
  student.targetEnemyId = null;
  student.moveTarget = { x: 0, z: 18 };
  const intercept = selectSoldierTarget(student, [enemy]);
  assert.equal(intercept.targetEnemy?.id, enemy.id);
  assert.deepEqual(intercept.moveTo, { x: enemy.x, z: enemy.z });
  assert.equal(intercept.shouldAttack, false);

  // Assisted mode engages within attackRange
  student.behaviorMode = 'assisted';
  student.order = 'defend';
  enemy.z = 6 + student.attackRange - 0.2;
  const assistedStrike = selectSoldierTarget(student, [enemy]);
  assert.equal(assistedStrike.targetEnemy?.id, enemy.id);
  assert.equal(assistedStrike.shouldAttack, true);
  assert.equal(assistedStrike.moveTo, null);
});

test('Bug 1: assisted move near an enemy arrives cleanly without oscillating at the moveTarget boundary', () => {
  const student = createSoldierUnit('s_osc', 'Hina (Dress) #1', CURRENT_RECRUIT_MODEL_ID, 0, 0);
  student.behaviorMode = 'assisted';
  student.order = 'move';
  student.moveTarget = { x: 0, z: 6 };
  student.defendPos = { x: 0, z: 6 };

  // Enemy is inside detectionRange (11.5) but outside attackRange (3.4) from moveTarget
  const enemy = createEnemyUnit('e_near', 'raider', 'south', 0);
  enemy.x = 0;
  enemy.z = 13;

  // Simulate fixed-timestep ticks mirroring updateSoldiers(): commit arrival before selectSoldierTarget
  const dt = 1 / 60;
  let directionFlips = 0;
  let prevDirZ = 0;
  let moveClearedAtTick = -1;
  let reachedAttackTick = -1;
  let prevStandPos: { x: number; z: number } | null = null;
  let standRecomputes = 0;

  for (let tick = 0; tick < 240; tick++) {
    if (student.order === 'move' && student.moveTarget) {
      if (distance2D(student.x, student.z, student.moveTarget.x, student.moveTarget.z) <= SOLDIER_MOVE_ARRIVAL_DIST) {
        student.order = 'defend';
        student.moveTarget = null;
        moveClearedAtTick = tick;
      }
    }

    const decision = selectSoldierTarget(student, [enemy], {
      isAttacking: student.animState === 'attack',
    });
    if (student.behaviorMode === 'assisted' && student.order !== 'attack_enemy') {
      student.targetEnemyId = decision.targetEnemy?.id ?? null;
    }

    if (decision.moveTo) {
      let goal = decision.moveTo;
      if (decision.targetEnemy) {
        const canReuse =
          prevStandPos !== null &&
          distance2D(prevStandPos.x, prevStandPos.z, enemy.x, enemy.z) <= student.attackRange - 0.15;
        if (!canReuse) {
          prevStandPos = computeAttackApproachPoint(
            student.x,
            student.z,
            enemy.x,
            enemy.z,
            student.attackRange,
          );
          standRecomputes++;
        }
        goal = prevStandPos!;
      }

      const dz = goal.z - student.z;
      const dist = distance2D(student.x, student.z, goal.x, goal.z);
      if (dist > 0.01) {
        const step = Math.min(dist, student.speed * dt);
        const dirZ = dz / dist;
        if (prevDirZ !== 0 && Math.sign(dirZ) !== Math.sign(prevDirZ)) {
          directionFlips++;
        }
        prevDirZ = dirZ;
        student.x += ((goal.x - student.x) / dist) * step;
        student.z += dirZ * step;
      }
      student.animState = 'move';
    } else if (decision.shouldAttack) {
      student.animState = 'attack';
      reachedAttackTick = tick;
      break;
    }
  }

  assert.ok(moveClearedAtTick >= 0, 'move order should clear cleanly upon arrival');
  assert.ok(reachedAttackTick > moveClearedAtTick, 'student should smoothly engage enemy after arriving');
  assert.equal(directionFlips, 0, 'student should never reverse direction while moving and engaging');
  assert.equal(standRecomputes, 1, 'stationary enemy standoff spot should be computed once');
  assert.ok(distance2D(student.x, student.z, enemy.x, enemy.z) <= student.attackRange);
});

test('Bug 1: attack-range hysteresis, standoff avoidance, and target stickiness stay stable', () => {
  const student = createSoldierUnit('s_hyst', 'Hina (Dress) #1', CURRENT_RECRUIT_MODEL_ID, 0, 0);
  const enemy = createEnemyUnit('e_hyst', 'raider', 'south', 0);
  enemy.x = 0;
  enemy.z = student.attackRange + 0.15; // Just past attackRange (3.4), inside exit buffer (3.75)

  // Not yet attacking -> keeps approaching
  const approaching = selectSoldierTarget(student, [enemy], { isAttacking: false });
  assert.equal(approaching.shouldAttack, false);
  assert.ok(approaching.moveTo);

  // Already attacking -> holds attack stance inside hysteresis buffer
  const holding = selectSoldierTarget(student, [enemy], { isAttacking: true });
  assert.equal(holding.shouldAttack, true);
  assert.equal(holding.moveTo, null);

  // Beyond exit buffer -> resumes approach cleanly
  enemy.z = student.attackRange + SOLDIER_ATTACK_EXIT_BUFFER + 0.25;
  const resumeChase = selectSoldierTarget(student, [enemy], { isAttacking: true });
  assert.equal(resumeChase.shouldAttack, false);
  assert.ok(resumeChase.moveTo);

  // Standoff approach point sits inside attackRange, outside enemy center, and clear of solid buildings
  const tower = makeTestBuilding('tower_stand', 'tower', 0, 2); // occupies x:[0,2], z:[4,6]
  const stand = computeAttackApproachPoint(1, 0, 1, 7.2, student.attackRange, [tower]);
  const distToEnemy = distance2D(stand.x, stand.z, 1, 7.2);
  assert.ok(distToEnemy > 1.0, 'student should not aim directly at enemy center');
  assert.ok(distToEnemy <= student.attackRange - 0.1, 'standoff point must lie inside attackRange');
  assert.ok(distanceToBuildingEdge(stand.x, stand.z, tower) >= 0.41, 'standoff point must stay outside solid building');

  // Target stickiness keeps current target when another enemy is nearly equidistant
  const e1 = createEnemyUnit('e_sticky_1', 'raider', 'south', 0);
  e1.x = 0;
  e1.z = 8.0;
  const e2 = createEnemyUnit('e_sticky_2', 'raider', 'south', 0);
  e2.x = 0;
  e2.z = 7.6; // only 0.4 closer (< 0.8 stickiness window)
  student.behaviorMode = 'assisted';
  student.order = 'defend';
  student.targetEnemyId = e1.id;
  assert.equal(selectSoldierTarget(student, [e1, e2]).targetEnemy?.id, e1.id);

  // Defend return threshold exceeds move arrival threshold to avoid jitter
  assert.ok(SOLDIER_DEFEND_RETURN_DIST > SOLDIER_MOVE_ARRIVAL_DIST + 0.25);
});

test('Bug 2: Hina (Dress), multiple variants, and unavailable saved model IDs survive repeated save/load cycles', () => {
  const map = createInitialMap(2027);
  const hinaDress = createSoldierUnit('soldier_100', 'Hina (Dress) #1', 'hina__dress', 2, 4);
  hinaDress.hp = 92;
  hinaDress.behaviorMode = 'manual';
  hinaDress.order = 'attack_location';
  hinaDress.moveTarget = { x: 8, z: 10 };
  hinaDress.defendPos = { x: 4, z: 5 };
  hinaDress.targetEnemyId = 'enemy_7';

  const hinaOriginal = createSoldierUnit('soldier_101', 'Hina #2', 'hina', -2, 3);
  const serikaSwimsuit = createSoldierUnit('soldier_102', 'Serika (Swimsuit) #3', 'serika__swimsuit', 5, -1);
  const airiBand = createSoldierUnit('soldier_103', 'Airi (Band) #4', 'airi__band', -4, -2);
  const unavailable = createSoldierUnit('soldier_104', 'Legacy Custom #5', 'retired_student__alt', 1, -6);

  const initialSoldiers = [hinaDress, hinaOriginal, serikaSwimsuit, airiBand, unavailable];
  let current = {
    seed: 2027,
    resources: { ...STARTING_RESOURCES },
    stats: {
      elapsedSeconds: 120,
      enemiesDefeated: 9,
      buildingsConstructed: 4,
      resourcesGathered: 300,
      raidsTriggered: 2,
      castleLevel: 1 as const,
    },
    resourceNodes: map.resourceNodes,
    buildings: map.buildings,
    workers: map.workers,
    soldiers: initialSoldiers,
    enemies: [],
    nextIdCounter: 50, // intentionally stale to verify collision-safe recovery
  };

  // Repeated save/load cycles (3 round trips)
  for (let cycle = 0; cycle < 3; cycle++) {
    const raw = serializeGameState(current);
    const loaded = deserializeGameState(raw);
    assert.ok(loaded, `cycle ${cycle + 1} should deserialize cleanly`);
    assert.equal(loaded.soldiers.length, initialSoldiers.length);
    assert.ok(loaded.nextIdCounter >= 105, 'nextIdCounter must exceed loaded soldier ID suffixes');

    const loadedHinaDress = loaded.soldiers.find((s) => s.id === 'soldier_100');
    assert.ok(loadedHinaDress);
    assert.equal(loadedHinaDress.modelId, 'hina__dress');
    assert.equal(loadedHinaDress.name, 'Hina (Dress) #1');
    assert.equal(loadedHinaDress.hp, 92);
    assert.equal(loadedHinaDress.behaviorMode, 'manual');
    assert.equal(loadedHinaDress.order, 'attack_location');
    assert.deepEqual(loadedHinaDress.moveTarget, { x: 8, z: 10 });
    assert.deepEqual(loadedHinaDress.defendPos, { x: 4, z: 5 });
    assert.equal(loadedHinaDress.targetEnemyId, 'enemy_7');

    // Multiple distinct students & costumes remain distinct
    assert.deepEqual(
      loaded.soldiers.map((s) => ({ id: s.id, modelId: s.modelId, name: s.name })),
      initialSoldiers.map((s) => ({ id: s.id, modelId: s.modelId, name: s.name })),
    );

    // Registry lookup resolves exact saved variants and preserves unavailable model ID verbatim
    assert.equal(getStudentVariant(loadedHinaDress.modelId)?.variant.fileName, 'Hina (Dress).glb');
    const loadedUnavailable = loaded.soldiers.find((s) => s.id === 'soldier_104')!;
    assert.equal(loadedUnavailable.modelId, 'retired_student__alt');
    assert.equal(getStudentVariant(loadedUnavailable.modelId), undefined);
    assert.equal(formatSoldierDisplayName(loadedUnavailable.modelId), 'retired_student__alt');

    // Visual rebuild binding keeps each saved student's exact modelId and upgrades only when THAT model loads
    assert.equal(
      shouldReplaceSoldierVisual({ modelId: 'hina__dress', isFallback: true }, loadedHinaDress.modelId, true),
      true,
    );
    assert.equal(
      shouldReplaceSoldierVisual({ modelId: 'hina', isFallback: false }, loadedHinaDress.modelId, true),
      true,
    );
    assert.equal(
      shouldReplaceSoldierVisual({ modelId: 'hina__dress', isFallback: false }, loadedHinaDress.modelId, true),
      false,
    );
    assert.equal(
      shouldReplaceSoldierVisual(
        { modelId: 'retired_student__alt', isFallback: true },
        loadedUnavailable.modelId,
        false,
      ),
      false,
    );

    current = {
      seed: loaded.seed,
      resources: loaded.resources,
      stats: loaded.stats,
      resourceNodes: loaded.resourceNodes,
      buildings: loaded.buildings,
      workers: loaded.workers,
      soldiers: loaded.soldiers,
      enemies: loaded.enemies,
      nextIdCounter: loaded.nextIdCounter,
    };
  }
});
