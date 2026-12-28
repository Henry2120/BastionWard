import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  GlbCharacterLibrary,
  InstantiatedGlbSoldier,
  MaterialBank,
  ProceduralTextures,
  createBuildingMesh,
  createEnemyMesh,
  createMaterialBank,
  createProceduralTextures,
  createResourceNodeMesh,
  createWorkerMesh,
} from './assets';
import { soundSynth } from './audio';
import {
  addResources,
  assignWorkerToResourceNode,
  canAfford,
  canPlaceBuilding,
  createEnemyUnit,
  createInitialMap,
  createSeededRng,
  createSoldierUnit,
  deductCost,
  distance2D,
  findBlockingBuilding,
  findClosestEnemyInRange,
  findNearestDropoff,
  findNearestNode,
  gridToWorldCenter,
  isCastleBreached,
  selectSoldierTarget,
  upgradeCastleBuilding,
  worldToGrid,
} from './rules';
import { hasLocalSave, loadGameLocally, saveGameLocally } from './storage';
import {
  CURRENT_RECRUIT_MODEL_ID,
  formatSoldierDisplayName,
  getStudentVariant,
} from './studentRegistry';
import {
  ApproachDirection,
  BUILDING_DEFS,
  BuildingData,
  BuildingKind,
  CASTLE_TIERS,
  CELL_SIZE,
  CombatBehaviorMode,
  EnemyData,
  EnemyVariant,
  GamePhase,
  HudSnapshot,
  NotificationItem,
  ResourceNodeData,
  ResourcePool,
  ResourceType,
  RunStats,
  SOLDIER_RECRUIT_COST,
  STARTING_RESOURCES,
  SelectionTarget,
  SoldierData,
  SoldierModelId,
  WorkerData,
} from './types';

interface Projectile {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  targetEnemyId: string;
  damage: number;
  speed: number;
}

interface DustParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface HealthBarVisual {
  group: THREE.Group;
  fill: THREE.Mesh;
  width: number;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _isoRight = new THREE.Vector3(1, 0, -1).normalize();
const _isoForward = new THREE.Vector3(-1, 0, -1).normalize();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class FortressEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private textures: ProceduralTextures;
  private mats: MaterialBank;
  private glbLib = new GlbCharacterLibrary();

  private worldGroup = new THREE.Group();
  private entitiesGroup = new THREE.Group();
  private effectsGroup = new THREE.Group();
  private previewGroup = new THREE.Group();
  private selectionRing: THREE.Mesh;

  private buildingMeshes = new Map<string, { group: THREE.Group; hpBar: HealthBarVisual; level: number }>();
  private nodeMeshes = new Map<string, THREE.Group>();
  private workerMeshes = new Map<string, { group: THREE.Group; hpBar: HealthBarVisual; phase: number }>();
  private soldierMeshes = new Map<
    string,
    { inst: InstantiatedGlbSoldier; hpBar: HealthBarVisual; phase: number }
  >();
  private enemyMeshes = new Map<string, { group: THREE.Group; hpBar: HealthBarVisual; phase: number }>();

  private projectiles: Projectile[] = [];
  private particles: DustParticle[] = [];

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  // Camera state
  private camTarget = new THREE.Vector3(0, 0, 0);
  private camDesiredTarget = new THREE.Vector3(0, 0, 0);
  private frustumSize = 36;
  private desiredFrustumSize = 36;
  private titleOrbitAngle = 0.6;
  private keysHeld = new Set<string>();

  // Simulation state
  private phase: GamePhase = 'title';
  private seed = 4201;
  private speed: 1 | 2 = 1;
  private resources: ResourcePool = { ...STARTING_RESOURCES };
  private stats: RunStats = {
    elapsedSeconds: 0,
    enemiesDefeated: 0,
    buildingsConstructed: 0,
    resourcesGathered: 0,
    raidsTriggered: 0,
    castleLevel: 1,
  };
  private resourceNodes: ResourceNodeData[] = [];
  private buildings: BuildingData[] = [];
  private workers: WorkerData[] = [];
  private soldiers: SoldierData[] = [];
  private enemies: EnemyData[] = [];
  private nextIdCounter = 100;
  private scriptedRaidTimer = 75;

  private selected: SelectionTarget = null;
  private buildMode: BuildingKind | null = null;
  private commandMode: 'none' | 'move' | 'attack' | 'defend' | 'gather' = 'none';
  private hoverGrid: { gridX: number; gridZ: number } | null = null;
  private notifications: NotificationItem[] = [];

  // Loop & timing
  private disposed = false;
  private frameId = 0;
  private lastFrameMs = 0;
  private lastHudEmitMs = 0;
  private hudDirty = true;
  private resizeObserver: ResizeObserver;

  private projectileGeo = new THREE.SphereGeometry(0.11, 6, 6);
  private projectileMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  private particleGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareGl();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0xb8cde0);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.Fog(skyColor, 85, 165);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const aspect = width / height;
    this.camera = new THREE.OrthographicCamera(
      (-this.frustumSize * aspect) / 2,
      (this.frustumSize * aspect) / 2,
      this.frustumSize / 2,
      -this.frustumSize / 2,
      0.5,
      240,
    );
    this.updateCameraTransform();

    const maxAniso = Math.min(this.renderer.capabilities.getMaxAnisotropy(), 8);
    this.textures = createProceduralTextures(maxAniso);
    this.mats = createMaterialBank(this.textures);

    this.setupLighting();
    this.setupEnvironment();

    this.scene.add(this.worldGroup);
    this.scene.add(this.entitiesGroup);
    this.scene.add(this.effectsGroup);
    this.scene.add(this.previewGroup);

    const ringGeo = new THREE.RingGeometry(0.68, 0.85, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.selectionRing = new THREE.Mesh(ringGeo, ringMat);
    this.selectionRing.position.y = 0.04;
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);

    this.initNewRun(4201, 'title');

    // Preload Blue Archive GLB character models (non-blocking; hot-swaps or uses fallback if unavailable)
    this.glbLib.preloadAll().then(() => {
      if (this.disposed) return;
      this.refreshFallbackSoldiersWithGlb();
      this.hudDirty = true;
    });

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.lastFrameMs = performance.now();
    this.scheduleNextTick();
    this.emitHud();
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xaad2f5, 0x3b4d32, 0.85);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff0d4, 1.85);
    sun.position.set(32, 46, 26);
    if (!this.isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.width = 1024;
      sun.shadow.mapSize.height = 1024;
      sun.shadow.camera.near = 5;
      sun.shadow.camera.far = 120;
      const d = 34;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.02;
    }
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0xc2dcff, 0.48);
    rim.position.set(-28, 22, -30);
    this.scene.add(rim);
  }

  private setupEnvironment(): void {
    // Extended meadow ground beyond playable area so the world never sits in a void
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(220, 220),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.textures.grassMap,
        bumpMap: this.textures.grassBump,
        bumpScale: 0.08,
        roughness: 0.94,
        metalness: 0.0,
      }),
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.receiveShadow = true;
    this.worldGroup.add(outerGround);

    // Central courtyard dirt plaza
    const plaza = new THREE.Mesh(
      new THREE.CircleGeometry(6.2, 24),
      new THREE.MeshStandardMaterial({
        color: 0x8b7355,
        roughness: 0.95,
        metalness: 0.0,
      }),
    );
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.y = 0.015;
    plaza.receiveShadow = true;
    this.worldGroup.add(plaza);

    // Subtle playable grid overlay (56x56 world units = 28x28 cells)
    const gridHelper = new THREE.GridHelper(56, 28, 0x263829, 0x263829);
    gridHelper.position.y = 0.025;
    const gridMat = gridHelper.material as THREE.Material;
    gridMat.transparent = true;
    gridMat.opacity = 0.16;
    gridMat.depthWrite = false;
    this.worldGroup.add(gridHelper);

    // Playable perimeter boundary markers (low stone corner cairns, leaving approach lanes open)
    const borderMat = new THREE.MeshStandardMaterial({
      color: 0x3b5835,
      roughness: 0.92,
      metalness: 0.0,
    });
    const borderTreeCount = 72;
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.3, 1.4, 6);
    const crownGeo = new THREE.ConeGeometry(1.15, 2.8, 7);
    const trunkInst = new THREE.InstancedMesh(trunkGeo, this.mats.trunk, borderTreeCount);
    const crownInst = new THREE.InstancedMesh(crownGeo, borderMat, borderTreeCount);
    const dummy = new THREE.Object3D();
    const rng = createSeededRng(777);
    let idx = 0;

    for (let i = 0; i < borderTreeCount; i++) {
      const angle = (i / borderTreeCount) * Math.PI * 2;
      // Leave wide natural clearings along the 4 cardinal enemy approach lanes
      const cos = Math.abs(Math.cos(angle));
      const sin = Math.abs(Math.sin(angle));
      const inLane = cos > 0.94 || sin > 0.94;
      const dist = inLane ? 42 + rng() * 14 : 33 + rng() * 18;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      const s = 0.85 + rng() * 0.55;

      dummy.position.set(x, 0.7 * s, z);
      dummy.scale.set(s, s, s);
      dummy.rotation.y = rng() * Math.PI * 2;
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(x, 2.2 * s, z);
      dummy.updateMatrix();
      crownInst.setMatrixAt(idx, dummy.matrix);
      idx++;
    }
    trunkInst.computeBoundingSphere();
    crownInst.computeBoundingSphere();
    this.worldGroup.add(trunkInst, crownInst);
  }

  private bindEvents(): void {
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('contextmenu', this.onContextMenu);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
  }

  private unbindEvents(): void {
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('contextmenu', this.onContextMenu);
    canvas.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
  }

  private onWindowBlur = (): void => {
    this.keysHeld.clear();
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const code = e.code;

    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.startNewGame(this.seed);
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      e.preventDefault();
      if (code === 'Escape' && (this.buildMode || this.commandMode !== 'none')) {
        this.setBuildMode(null);
        this.setCommandMode('none');
        return;
      }
      if (this.phase === 'playing') {
        this.setPhase('paused');
      } else if (this.phase === 'paused') {
        this.setPhase('playing');
      }
      return;
    }

    if (this.phase !== 'playing') return;

    this.keysHeld.add(code);

    // Hotkeys 1-5 for quick construction selection
    if (code === 'Digit1') this.setBuildMode('wall');
    if (code === 'Digit2') this.setBuildMode('tower');
    if (code === 'Digit3') this.setBuildMode('barracks');
    if (code === 'Digit4') this.setBuildMode('storage');
    if (code === 'Digit5') this.setBuildMode('outpost');
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.phase !== 'playing') return;
    e.preventDefault();
    this.desiredFrustumSize = THREE.MathUtils.clamp(this.desiredFrustumSize + e.deltaY * 0.025, 16, 56);
  };

  private updatePointerNdc(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  private getGroundIntersection(): THREE.Vector3 | null {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const out = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.groundPlane, out);
  }

  private onPointerMove = (e: PointerEvent): void => {
    if (this.phase !== 'playing') return;
    this.updatePointerNdc(e.clientX, e.clientY);
    if (!this.buildMode) {
      if (this.previewGroup.visible) this.previewGroup.visible = false;
      return;
    }
    const pt = this.getGroundIntersection();
    if (!pt) return;
    const def = BUILDING_DEFS[this.buildMode];
    const grid = worldToGrid(pt.x, pt.z, def.footprint);
    if (!this.hoverGrid || this.hoverGrid.gridX !== grid.gridX || this.hoverGrid.gridZ !== grid.gridZ) {
      this.hoverGrid = grid;
      this.refreshBuildPreview();
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'playing') return;
    this.updatePointerNdc(e.clientX, e.clientY);
    const groundPt = this.getGroundIntersection();

    // Right click: cancel build mode, or issue contextual command for selected unit
    if (e.button === 2) {
      if (this.buildMode) {
        this.setBuildMode(null);
        return;
      }
      if (this.commandMode !== 'none') {
        this.setCommandMode('none');
        return;
      }
      if (groundPt) {
        this.handleContextCommand(groundPt, e.shiftKey);
      }
      return;
    }

    if (e.button !== 0) return;

    // Left click in build mode -> place building
    if (this.buildMode && groundPt) {
      const def = BUILDING_DEFS[this.buildMode];
      const grid = worldToGrid(groundPt.x, groundPt.z, def.footprint);
      this.tryConstructBuilding(this.buildMode, grid.gridX, grid.gridZ);
      return;
    }

    // Left click in explicit command mode -> execute command
    if (this.commandMode !== 'none' && groundPt) {
      this.executeExplicitCommand(groundPt);
      return;
    }

    // Otherwise -> raycast entities for selection
    const hit = this.pickEntityAtPointer();
    if (hit) {
      this.selected = hit;
      soundSynth.playSelect();
      this.emitHud();
    } else if (this.selected) {
      this.selected = null;
      this.emitHud();
    }
  };

  private pickEntityAtPointer(): SelectionTarget {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const targets: THREE.Object3D[] = [];
    for (const [, v] of this.workerMeshes) targets.push(v.group);
    for (const [, v] of this.soldierMeshes) targets.push(v.inst.root);
    for (const [, v] of this.buildingMeshes) targets.push(v.group);
    for (const [, g] of this.nodeMeshes) targets.push(g);

    const hits = this.raycaster.intersectObjects(targets, true);
    if (hits.length === 0) return null;

    let obj: THREE.Object3D | null = hits[0]!.object;
    while (obj) {
      const ud = obj.userData as { entityKind?: NonNullable<SelectionTarget>['kind']; entityId?: string };
      if (ud && ud.entityKind && ud.entityId) {
        return { kind: ud.entityKind, id: ud.entityId } as SelectionTarget;
      }
      obj = obj.parent;
    }
    return null;
  }

  private pickEnemyAtPointer(): EnemyData | null {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const targets: THREE.Object3D[] = [];
    for (const [, v] of this.enemyMeshes) targets.push(v.group);
    const hits = this.raycaster.intersectObjects(targets, true);
    if (hits.length === 0) return null;
    let obj: THREE.Object3D | null = hits[0]!.object;
    while (obj) {
      const ud = obj.userData as { enemyId?: string };
      if (ud && ud.enemyId) {
        return this.enemies.find((en) => en.id === ud.enemyId && en.hp > 0) ?? null;
      }
      obj = obj.parent;
    }
    return null;
  }

  private pickNodeAtPointer(): ResourceNodeData | null {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const targets: THREE.Object3D[] = [];
    for (const [, g] of this.nodeMeshes) targets.push(g);
    const hits = this.raycaster.intersectObjects(targets, true);
    if (hits.length === 0) return null;
    let obj: THREE.Object3D | null = hits[0]!.object;
    while (obj) {
      const ud = obj.userData as { entityKind?: string; entityId?: string };
      if (ud && ud.entityKind === 'node' && ud.entityId) {
        return this.resourceNodes.find((n) => n.id === ud.entityId && n.remaining > 0) ?? null;
      }
      obj = obj.parent;
    }
    return null;
  }

  private handleContextCommand(groundPt: THREE.Vector3, shiftKey: boolean): void {
    if (!this.selected) return;

    if (this.selected.kind === 'worker') {
      const worker = this.workers.find((w) => w.id === this.selected?.id);
      if (!worker) return;
      const node = this.pickNodeAtPointer();
      if (node) {
        this.assignWorkerToNode(worker, node);
        return;
      }
      worker.task = 'moving';
      worker.targetResourceType = null;
      worker.targetNodeId = null;
      worker.moveTarget = {
        x: THREE.MathUtils.clamp(groundPt.x, -26, 26),
        z: THREE.MathUtils.clamp(groundPt.z, -26, 26),
      };
      this.hudDirty = true;
      return;
    }

    if (this.selected.kind === 'soldier') {
      const soldier = this.soldiers.find((s) => s.id === this.selected?.id);
      if (!soldier) return;
      const enemy = this.pickEnemyAtPointer();
      if (enemy) {
        soldier.order = 'attack_enemy';
        soldier.targetEnemyId = enemy.id;
        soldier.moveTarget = null;
        this.pushNotification(`${soldier.name} engaging ${enemy.variant}.`, 'info');
        this.hudDirty = true;
        return;
      }
      const clampedX = THREE.MathUtils.clamp(groundPt.x, -26, 26);
      const clampedZ = THREE.MathUtils.clamp(groundPt.z, -26, 26);
      if (shiftKey) {
        soldier.order = 'defend';
        soldier.defendPos = { x: clampedX, z: clampedZ };
        soldier.moveTarget = null;
        soldier.targetEnemyId = null;
      } else {
        soldier.order = 'move';
        soldier.moveTarget = { x: clampedX, z: clampedZ };
        soldier.defendPos = { x: clampedX, z: clampedZ };
        soldier.targetEnemyId = null;
      }
      soundSynth.playSelect();
      this.hudDirty = true;
    }
  }

  private executeExplicitCommand(groundPt: THREE.Vector3): void {
    const mode = this.commandMode;
    this.commandMode = 'none';

    if (this.selected?.kind === 'worker' && mode === 'gather') {
      const worker = this.workers.find((w) => w.id === this.selected?.id);
      const node = this.pickNodeAtPointer();
      if (worker && node) {
        this.assignWorkerToNode(worker, node);
      } else {
        this.pushNotification('Click a tree, iron deposit, or gold vein to assign gather.', 'warning');
      }
      this.hudDirty = true;
      return;
    }

    if (this.selected?.kind === 'soldier') {
      const soldier = this.soldiers.find((s) => s.id === this.selected?.id);
      if (!soldier) return;
      const clampedX = THREE.MathUtils.clamp(groundPt.x, -26, 26);
      const clampedZ = THREE.MathUtils.clamp(groundPt.z, -26, 26);

      if (mode === 'attack') {
        const enemy = this.pickEnemyAtPointer();
        if (enemy) {
          soldier.order = 'attack_enemy';
          soldier.targetEnemyId = enemy.id;
          soldier.moveTarget = null;
        } else {
          soldier.order = 'attack_location';
          soldier.moveTarget = { x: clampedX, z: clampedZ };
          soldier.defendPos = { x: clampedX, z: clampedZ };
          soldier.targetEnemyId = null;
        }
      } else if (mode === 'defend') {
        soldier.order = 'defend';
        soldier.defendPos = { x: clampedX, z: clampedZ };
        soldier.moveTarget = null;
        soldier.targetEnemyId = null;
      } else if (mode === 'move') {
        soldier.order = 'move';
        soldier.moveTarget = { x: clampedX, z: clampedZ };
        soldier.defendPos = { x: clampedX, z: clampedZ };
        soldier.targetEnemyId = null;
      }
      soundSynth.playSelect();
      this.emitHud();
    }
  }

  private clearSceneEntities(): void {
    for (const [, v] of this.buildingMeshes) this.entitiesGroup.remove(v.group);
    for (const [, g] of this.nodeMeshes) this.entitiesGroup.remove(g);
    for (const [, v] of this.workerMeshes) this.entitiesGroup.remove(v.group);
    for (const [, v] of this.soldierMeshes) {
      v.inst.mixer?.stopAllAction();
      this.entitiesGroup.remove(v.inst.root);
    }
    for (const [, v] of this.enemyMeshes) this.entitiesGroup.remove(v.group);
    for (const p of this.projectiles) this.effectsGroup.remove(p.mesh);
    for (const p of this.particles) this.effectsGroup.remove(p.mesh);

    this.buildingMeshes.clear();
    this.nodeMeshes.clear();
    this.workerMeshes.clear();
    this.soldierMeshes.clear();
    this.enemyMeshes.clear();
    this.projectiles = [];
    this.particles = [];
    this.selectionRing.visible = false;
  }

  public initNewRun(seed: number, targetPhase: GamePhase): void {
    this.clearSceneEntities();
    this.seed = seed;
    const map = createInitialMap(seed);
    this.resources = { ...STARTING_RESOURCES };
    this.resourceNodes = map.resourceNodes;
    this.buildings = map.buildings;
    this.workers = map.workers;
    this.soldiers = [];
    this.enemies = [];
    this.nextIdCounter = 100;
    this.scriptedRaidTimer = 75;
    this.stats = {
      elapsedSeconds: 0,
      enemiesDefeated: 0,
      buildingsConstructed: 0,
      resourcesGathered: 0,
      raidsTriggered: 0,
      castleLevel: 1,
    };
    this.selected = null;
    this.buildMode = null;
    this.commandMode = 'none';
    this.notifications = [];
    this.camDesiredTarget.set(0, 0, 0);
    this.camTarget.set(0, 0, 0);
    this.desiredFrustumSize = 36;
    this.frustumSize = 36;

    this.rebuildAllMeshes();
    this.setPhase(targetPhase);
    if (targetPhase === 'playing') {
      const resourceTypes: ResourceType[] = ['wood', 'iron', 'gold'];
      const assignedTypes = resourceTypes.filter((type) =>
        this.workers.some((worker) => worker.targetResourceType === type && worker.targetNodeId),
      );
      const missingTypes = resourceTypes.filter((type) => !assignedTypes.includes(type));
      const assignmentMessage = missingTypes.length === 0
        ? 'Three workers are gathering Wood, Iron, and Gold.'
        : `Workers assigned to ${assignedTypes.join(', ') || 'no resources'}; no ${missingTypes.join(', ')} deposit was available, so those workers are idle.`;
      this.pushNotification(`${assignmentMessage} Build walls to guard the Keep.`, 'info');
    }
    this.hudDirty = true;
  }

  public startNewGame(seed: number): void {
    this.initNewRun(seed, 'playing');
  }

  public resumeSavedGame(): boolean {
    const saved = loadGameLocally();
    if (!saved) return false;
    this.clearSceneEntities();
    this.seed = saved.seed;
    this.resources = { ...saved.resources };
    this.stats = { ...saved.stats };
    this.resourceNodes = saved.resourceNodes;
    this.buildings = saved.buildings;
    this.workers = saved.workers;
    this.soldiers = saved.soldiers;
    this.enemies = saved.enemies;
    this.nextIdCounter = saved.nextIdCounter;
    this.selected = null;
    this.buildMode = null;
    this.commandMode = 'none';
    this.notifications = [];
    this.rebuildAllMeshes();
    for (const s of this.soldiers) {
      if (s.hp > 0) {
        this.ensureSoldierModelLoaded(s.modelId);
      }
    }
    this.setPhase('playing');
    this.pushNotification('Resumed saved settlement.', 'success');
    this.hudDirty = true;
    return true;
  }

  public saveCurrentGame(): boolean {
    const ok = saveGameLocally({
      seed: this.seed,
      resources: this.resources,
      stats: this.stats,
      resourceNodes: this.resourceNodes,
      buildings: this.buildings,
      workers: this.workers,
      soldiers: this.soldiers,
      enemies: this.enemies,
      nextIdCounter: this.nextIdCounter,
    });
    this.pushNotification(
      ok ? 'Settlement saved locally.' : 'Unable to write local save.',
      ok ? 'success' : 'warning',
    );
    this.emitHud();
    return ok;
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    document.body.dataset.state = phase;
    if (phase === 'playing') {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      this.keysHeld.clear();
    } else {
      this.keysHeld.clear();
      this.buildMode = null;
      this.commandMode = 'none';
      this.previewGroup.visible = false;
    }
    this.emitHud();
  }

  public setSpeed(speed: 1 | 2): void {
    this.speed = speed;
    this.emitHud();
  }

  public setBuildMode(kind: BuildingKind | null): void {
    this.buildMode = kind;
    this.commandMode = 'none';
    if (!kind) {
      this.previewGroup.visible = false;
      this.hoverGrid = null;
    } else {
      this.refreshBuildPreview();
    }
    this.emitHud();
  }

  public setCommandMode(mode: 'none' | 'move' | 'attack' | 'defend' | 'gather'): void {
    this.commandMode = mode;
    if (mode !== 'none') this.buildMode = null;
    this.previewGroup.visible = false;
    this.emitHud();
  }

  public selectWorkerById(id: string): void {
    if (this.workers.some((w) => w.id === id)) {
      this.selected = { kind: 'worker', id };
      soundSynth.playSelect();
      this.emitHud();
    }
  }

  public selectSoldierById(id: string): void {
    const s = this.soldiers.find((u) => u.id === id && u.hp > 0);
    if (s) {
      this.selected = { kind: 'soldier', id };
      soundSynth.playSelect();
      this.emitHud();
    }
  }

  public selectCastle(): void {
    const castle = this.buildings.find((b) => b.kind === 'castle');
    if (castle) {
      this.selected = { kind: 'building', id: castle.id };
      soundSynth.playSelect();
      this.emitHud();
    }
  }

  public assignWorkerResource(workerId: string, resourceType: ResourceType): void {
    const worker = this.workers.find((w) => w.id === workerId);
    if (!worker) return;
    const node = findNearestNode(worker.x, worker.z, this.resourceNodes, resourceType);
    if (!node) {
      this.pushNotification(`No remaining ${resourceType} deposits on map.`, 'warning');
      return;
    }
    this.assignWorkerToNode(worker, node);
  }

  private assignWorkerToNode(worker: WorkerData, node: ResourceNodeData): void {
    assignWorkerToResourceNode(worker, node);
    if (worker.task === 'returning') {
      const dropoff = findNearestDropoff(worker.x, worker.z, this.buildings);
      worker.targetDropoffId = dropoff?.id ?? null;
    }
    soundSynth.playSelect();
    this.pushNotification(`${worker.name} assigned to gather ${node.type}.`, 'info');
    this.emitHud();
  }

  public upgradeCastle(): void {
    const idx = this.buildings.findIndex((b) => b.kind === 'castle');
    if (idx === -1) return;
    const castle = this.buildings[idx]!;
    if (castle.level >= 3) {
      this.pushNotification('Main Castle is already at maximum prototype tier.', 'info');
      this.emitHud();
      return;
    }
    const spec = CASTLE_TIERS[castle.level];
    if (spec.upgradeCost && !canAfford(this.resources, spec.upgradeCost)) {
      this.pushNotification(
        `Need ${spec.upgradeCost.wood} Wood, ${spec.upgradeCost.iron} Iron, ${spec.upgradeCost.gold} Gold to upgrade.`,
        'warning',
      );
      this.emitHud();
      return;
    }

    const res = upgradeCastleBuilding(castle, this.resources);
    if (!res.upgraded) return;
    this.resources = res.nextResources;
    this.buildings[idx] = res.nextCastle;
    this.stats.castleLevel = res.nextCastle.level;
    this.syncBuildingVisual(res.nextCastle);
    this.spawnBurst(res.nextCastle.x, 1.5, res.nextCastle.z, 0xfacc15, 16);
    soundSynth.playUpgrade();
    this.pushNotification(
      `Castle upgraded to Level ${res.nextCastle.level}: ${CASTLE_TIERS[res.nextCastle.level].name}!`,
      'success',
    );
    this.emitHud();
  }

  public recruitSoldier(modelId: SoldierModelId = CURRENT_RECRUIT_MODEL_ID): void {
    if (modelId !== CURRENT_RECRUIT_MODEL_ID) {
      this.pushNotification('Only Hina (Dress) is currently available for recruitment.', 'warning');
      this.emitHud();
      return;
    }
    const barracks = this.buildings.find((b) => b.kind === 'barracks' && b.hp > 0);
    if (!barracks) {
      this.pushNotification('Construct a Barracks before recruiting soldiers.', 'warning');
      this.emitHud();
      return;
    }
    const resolved = getStudentVariant(modelId);
    if (!resolved) {
      this.pushNotification(`Selected student model "${modelId}" is unavailable.`, 'warning');
      this.emitHud();
      return;
    }
    if (!canAfford(this.resources, SOLDIER_RECRUIT_COST)) {
      this.pushNotification(
        `Need ${SOLDIER_RECRUIT_COST.wood} Wood, ${SOLDIER_RECRUIT_COST.iron} Iron, ${SOLDIER_RECRUIT_COST.gold} Gold.`,
        'warning',
      );
      this.emitHud();
      return;
    }
    this.resources = deductCost(this.resources, SOLDIER_RECRUIT_COST);
    const id = `soldier_${this.nextIdCounter++}`;
    const displayName = formatSoldierDisplayName(modelId);
    const spawnAngle = (this.soldiers.length % 6) * 0.7;
    const sx = THREE.MathUtils.clamp(barracks.x + Math.cos(spawnAngle) * 2.8, -24, 24);
    const sz = THREE.MathUtils.clamp(barracks.z + Math.sin(spawnAngle) * 2.8, -24, 24);

    const soldier = createSoldierUnit(id, `${displayName} #${this.soldiers.length + 1}`, modelId, sx, sz);
    this.soldiers.push(soldier);
    this.createSoldierVisual(soldier);
    this.spawnBurst(sx, 0.8, sz, 0x60a5fa, 10);
    soundSynth.playBuild();
    this.selected = { kind: 'soldier', id: soldier.id };
    this.pushNotification(`Recruited ${soldier.name}.`, 'success');
    this.emitHud();
  }

  public changeSoldierVariant(soldierId: string, modelId: SoldierModelId): void {
    const soldier = this.soldiers.find((s) => s.id === soldierId && s.hp > 0);
    if (!soldier || soldier.modelId === modelId) return;
    if (modelId !== CURRENT_RECRUIT_MODEL_ID) {
      this.pushNotification('Only Hina (Dress) is currently available.', 'warning');
      this.emitHud();
      return;
    }
    const resolved = getStudentVariant(modelId);
    if (!resolved) {
      this.pushNotification(`Costume variant "${modelId}" is unavailable.`, 'warning');
      this.emitHud();
      return;
    }
    soldier.modelId = modelId;
    const numMatch = soldier.name.match(/#\d+$/);
    soldier.name = `${formatSoldierDisplayName(modelId)}${numMatch ? ` ${numMatch[0]}` : ''}`;
    this.createSoldierVisual(soldier);
    soundSynth.playSelect();
    this.pushNotification(`${soldier.name} switched to ${resolved.variant.label}.`, 'info');
    this.emitHud();
  }

  public setSoldierBehavior(soldierId: string, mode: CombatBehaviorMode): void {
    const soldier = this.soldiers.find((s) => s.id === soldierId);
    if (!soldier) return;
    soldier.behaviorMode = mode;
    if (mode === 'assisted' && soldier.order === 'idle') {
      soldier.order = 'defend';
      soldier.defendPos = { x: soldier.x, z: soldier.z };
    }
    soundSynth.playSelect();
    this.pushNotification(`${soldier.name} switched to ${mode.toUpperCase()} mode.`, 'info');
    this.emitHud();
  }

  public triggerTestRaid(): void {
    const dirs: ApproachDirection[] = ['north', 'east', 'south', 'west'];
    const raidIndex = ++this.stats.raidsTriggered;
    const countPerDir = Math.min(3, 1 + Math.floor((raidIndex - 1) / 2));

    for (const dir of dirs) {
      for (let i = 0; i < countPerDir; i++) {
        const variant: EnemyVariant =
          i === 2 ? 'breacher' : (i + raidIndex) % 3 === 0 ? 'berserker' : 'raider';
        const spread = (i - (countPerDir - 1) / 2) * 3.0;
        const enemy = createEnemyUnit(`enemy_${this.nextIdCounter++}`, variant, dir, spread);
        this.enemies.push(enemy);
        this.createEnemyVisual(enemy);
      }
    }

    soundSynth.playRaidHorn();
    this.pushNotification(
      `Test Raid #${raidIndex}: Raiders approaching from North, East, South, and West!`,
      'danger',
    );
    this.emitHud();
  }

  private tryConstructBuilding(kind: BuildingKind, gridX: number, gridZ: number): void {
    const def = BUILDING_DEFS[kind];
    if (!canPlaceBuilding(kind, gridX, gridZ, this.buildings, this.resourceNodes)) {
      this.pushNotification('Cannot build here: space occupied or out of bounds.', 'warning');
      return;
    }
    if (!canAfford(this.resources, def.cost)) {
      this.pushNotification(
        `Insufficient resources for ${def.name} (${def.cost.wood}W / ${def.cost.iron}I / ${def.cost.gold}G).`,
        'warning',
      );
      return;
    }

    this.resources = deductCost(this.resources, def.cost);
    const pos = gridToWorldCenter(gridX, gridZ, def.footprint);
    const building: BuildingData = {
      id: `${kind}_${this.nextIdCounter++}`,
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
    this.buildings.push(building);
    this.stats.buildingsConstructed++;
    this.syncBuildingVisual(building);
    this.spawnBurst(pos.x, 0.7, pos.z, 0xd6c7a9, 12);
    soundSynth.playBuild();
    this.pushNotification(`Constructed ${def.name}.`, 'success');

    // Keep Wall build mode active for convenient wall line placement; exit for single structures
    if (kind !== 'wall') {
      this.setBuildMode(null);
    } else {
      this.refreshBuildPreview();
    }
    this.hudDirty = true;
  }

  private refreshBuildPreview(): void {
    while (this.previewGroup.children.length > 0) {
      this.previewGroup.remove(this.previewGroup.children[0]!);
    }
    if (!this.buildMode || !this.hoverGrid) {
      this.previewGroup.visible = false;
      return;
    }
    const def = BUILDING_DEFS[this.buildMode];
    const valid =
      canPlaceBuilding(this.buildMode, this.hoverGrid.gridX, this.hoverGrid.gridZ, this.buildings, this.resourceNodes) &&
      canAfford(this.resources, def.cost);

    const mesh = createBuildingMesh(this.buildMode, 1, this.mats);
    const ghostColor = valid ? 0x22c55e : 0xef4444;
    const ghostMat = new THREE.MeshBasicMaterial({
      color: ghostColor,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    mesh.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        (o as THREE.Mesh).material = ghostMat;
        o.castShadow = false;
        o.receiveShadow = false;
      }
    });

    const footprintSize = def.footprint * CELL_SIZE;
    const tile = new THREE.Mesh(
      new THREE.PlaneGeometry(footprintSize * 0.96, footprintSize * 0.96),
      new THREE.MeshBasicMaterial({
        color: ghostColor,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    tile.rotation.x = -Math.PI / 2;
    tile.position.y = 0.04;

    const worldPos = gridToWorldCenter(this.hoverGrid.gridX, this.hoverGrid.gridZ, def.footprint);
    this.previewGroup.position.set(worldPos.x, 0, worldPos.z);
    this.previewGroup.add(tile, mesh);
    this.previewGroup.visible = true;
  }

  private createHealthBar(width: number, yOffset: number, color: number): HealthBarVisual {
    const group = new THREE.Group();
    group.position.y = yOffset;

    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(width + 0.08, 0.16),
      new THREE.MeshBasicMaterial({ color: 0x141716, side: THREE.DoubleSide }),
    );
    const fill = new THREE.Mesh(
      new THREE.PlaneGeometry(width, 0.1),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
    );
    fill.position.z = 0.01;
    group.add(bg, fill);
    group.visible = false;
    return { group, fill, width };
  }

  private updateHealthBar(bar: HealthBarVisual, hp: number, maxHp: number, alwaysShow: boolean): void {
    const ratio = THREE.MathUtils.clamp(hp / Math.max(1, maxHp), 0, 1);
    const visible = alwaysShow || ratio < 0.999;
    bar.group.visible = visible;
    if (!visible) return;
    bar.fill.scale.x = Math.max(0.01, ratio);
    bar.fill.position.x = -(bar.width * (1 - ratio)) / 2;
    bar.group.quaternion.copy(this.camera.quaternion);
  }

  private rebuildAllMeshes(): void {
    for (const n of this.resourceNodes) {
      if (n.remaining <= 0) continue;
      const mesh = createResourceNodeMesh(n.type, this.mats);
      mesh.position.set(n.x, 0, n.z);
      mesh.userData = { entityKind: 'node', entityId: n.id };
      this.entitiesGroup.add(mesh);
      this.nodeMeshes.set(n.id, mesh);
    }

    for (const b of this.buildings) {
      if (b.hp <= 0) continue;
      this.syncBuildingVisual(b);
    }

    for (const w of this.workers) {
      const group = createWorkerMesh(this.mats);
      group.position.set(w.x, 0, w.z);
      group.userData = { entityKind: 'worker', entityId: w.id };
      const hpBar = this.createHealthBar(0.95, 1.65, 0x38bdf8);
      group.add(hpBar.group);
      this.entitiesGroup.add(group);
      this.workerMeshes.set(w.id, { group, hpBar, phase: Math.random() * Math.PI * 2 });
    }

    for (const s of this.soldiers) {
      if (s.hp <= 0) continue;
      this.createSoldierVisual(s);
    }

    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      this.createEnemyVisual(e);
    }
  }

  private syncBuildingVisual(b: BuildingData): void {
    const existing = this.buildingMeshes.get(b.id);
    if (existing) {
      this.entitiesGroup.remove(existing.group);
    }
    const group = createBuildingMesh(b.kind, b.level, this.mats);
    group.position.set(b.x, 0, b.z);
    group.userData = { entityKind: 'building', entityId: b.id };
    const barY = b.kind === 'castle' ? 4.4 + b.level * 1.1 : b.kind === 'tower' ? 4.8 : 2.5;
    const barW = b.footprint === 2 ? 2.6 : 1.5;
    const hpBar = this.createHealthBar(barW, barY, 0x4ade80);
    group.add(hpBar.group);
    this.entitiesGroup.add(group);
    this.buildingMeshes.set(b.id, { group, hpBar, level: b.level });
  }

  private createSoldierVisual(s: SoldierData): void {
    const existing = this.soldierMeshes.get(s.id);
    if (existing) {
      existing.inst.mixer?.stopAllAction();
      this.entitiesGroup.remove(existing.inst.root);
      this.soldierMeshes.delete(s.id);
    }
    const inst = this.glbLib.instantiateSoldier(s.modelId, this.mats);
    inst.root.position.set(s.x, 0, s.z);
    inst.root.rotation.y = s.facing;
    inst.root.userData = { entityKind: 'soldier', entityId: s.id };
    const hpBar = this.createHealthBar(1.0, 2.0, 0x60a5fa);
    inst.root.add(hpBar.group);
    this.entitiesGroup.add(inst.root);
    this.soldierMeshes.set(s.id, { inst, hpBar, phase: Math.random() * Math.PI * 2 });
    this.switchSoldierClip(inst, s.animState);
    if (inst.isFallback) {
      this.ensureSoldierModelLoaded(s.modelId);
    }
  }

  private ensureSoldierModelLoaded(modelId: SoldierModelId): void {
    if (this.glbLib.isLoaded(modelId) || this.glbLib.hasFailed(modelId)) return;
    const wasLoading = this.glbLib.isLoading(modelId);
    this.glbLib.loadModel(modelId).then((asset) => {
      if (this.disposed) return;
      if (asset) {
        this.refreshFallbackSoldiersWithGlb(modelId);
      } else if (!wasLoading) {
        this.pushNotification(
          `Model for ${formatSoldierDisplayName(modelId)} failed to load; using fallback guard.`,
          'warning',
        );
      }
      this.hudDirty = true;
    });
  }

  private refreshFallbackSoldiersWithGlb(targetModelId?: SoldierModelId): void {
    for (const s of this.soldiers) {
      if (s.hp <= 0) continue;
      if (targetModelId && s.modelId !== targetModelId) continue;
      const visual = this.soldierMeshes.get(s.id);
      if (visual && visual.inst.isFallback) {
        this.createSoldierVisual(s);
      }
    }
  }

  private createEnemyVisual(e: EnemyData): void {
    const group = createEnemyMesh(e.variant, this.mats);
    group.position.set(e.x, 0, e.z);
    group.rotation.y = e.facing;
    group.userData = { enemyId: e.id };
    const hpBar = this.createHealthBar(1.0, 1.9, 0xef4444);
    group.add(hpBar.group);
    this.entitiesGroup.add(group);
    this.enemyMeshes.set(e.id, { group, hpBar, phase: Math.random() * Math.PI * 2 });
  }

  private spawnBurst(x: number, y: number, z: number, color: number, count: number): void {
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 90) break;
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(x, y, z);
      const a = Math.random() * Math.PI * 2;
      const spd = 1.5 + Math.random() * 3.5;
      this.effectsGroup.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: 2.2 + Math.random() * 3.0,
        vz: Math.sin(a) * spd,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.65,
      });
    }
  }

  private pushNotification(text: string, tone: NotificationItem['tone']): void {
    const item: NotificationItem = {
      id: `notif_${Date.now()}_${Math.random()}`,
      text,
      tone,
      timestamp: Date.now(),
    };
    this.notifications = [item, ...this.notifications].slice(0, 4);
    this.hudDirty = true;
  }

  private updateCameraTransform(): void {
    this.camera.position.set(
      this.camTarget.x + 34,
      this.camTarget.y + 34,
      this.camTarget.z + 34,
    );
    this.camera.lookAt(this.camTarget);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(this.container.clientWidth, 320);
    const h = Math.max(this.container.clientHeight, 240);
    const aspect = w / h;
    this.camera.left = (-this.frustumSize * aspect) / 2;
    this.camera.right = (this.frustumSize * aspect) / 2;
    this.camera.top = this.frustumSize / 2;
    this.camera.bottom = -this.frustumSize / 2;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.disposed) this.tick();
      });
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastFrameMs) / 1000;
    this.lastFrameMs = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.updateCamera(dt);

    if (this.phase === 'playing') {
      const simDt = dt * this.speed;
      this.updateSimulation(simDt, dt);
    }

    this.updateSelectionRing(now * 0.001);
    this.renderer.render(this.scene, this.camera);

    if (this.hudDirty && now - this.lastHudEmitMs > 120) {
      this.emitHud();
    }

    this.scheduleNextTick();
  }

  private updateCamera(dt: number): void {
    if (this.phase === 'title') {
      this.titleOrbitAngle += dt * 0.16;
      this.camDesiredTarget.set(
        Math.cos(this.titleOrbitAngle) * 5.5,
        0,
        Math.sin(this.titleOrbitAngle) * 5.5,
      );
      this.desiredFrustumSize = 30;
    } else if (this.phase === 'playing') {
      const panSpeed = this.frustumSize * 0.65;
      _vec3A.set(0, 0, 0);
      if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) _vec3A.addScaledVector(_isoRight, -1);
      if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) _vec3A.addScaledVector(_isoRight, 1);
      if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) _vec3A.addScaledVector(_isoForward, 1);
      if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) _vec3A.addScaledVector(_isoForward, -1);
      if (_vec3A.lengthSq() > 0) {
        _vec3A.normalize().multiplyScalar(panSpeed * dt);
        this.camDesiredTarget.add(_vec3A);
        this.camDesiredTarget.x = THREE.MathUtils.clamp(this.camDesiredTarget.x, -26, 26);
        this.camDesiredTarget.z = THREE.MathUtils.clamp(this.camDesiredTarget.z, -26, 26);
      }
    }

    const alpha = 1 - Math.exp(-10 * dt);
    this.camTarget.lerp(this.camDesiredTarget, alpha);

    if (Math.abs(this.frustumSize - this.desiredFrustumSize) > 0.01) {
      this.frustumSize = THREE.MathUtils.damp(this.frustumSize, this.desiredFrustumSize, 10, dt);
      const w = Math.max(this.container.clientWidth, 320);
      const h = Math.max(this.container.clientHeight, 240);
      const aspect = w / h;
      this.camera.left = (-this.frustumSize * aspect) / 2;
      this.camera.right = (this.frustumSize * aspect) / 2;
      this.camera.top = this.frustumSize / 2;
      this.camera.bottom = -this.frustumSize / 2;
      this.camera.updateProjectionMatrix();
    }

    this.updateCameraTransform();
  }

  private updateSimulation(simDt: number, realDt: number): void {
    this.stats.elapsedSeconds += simDt;

    // Gentle scripted scout encounter after 75s if no raid has been triggered yet
    if (this.stats.raidsTriggered === 0) {
      this.scriptedRaidTimer -= simDt;
      if (this.scriptedRaidTimer <= 0) {
        this.triggerTestRaid();
      }
    }

    this.updateWorkers(simDt);
    this.updateTowersAndOutposts(simDt);
    this.updateSoldiers(simDt);
    this.updateEnemies(simDt);
    this.updateProjectiles(simDt);
    this.updateParticles(realDt);
    this.updateBuildingVisuals(simDt);

    if (isCastleBreached(this.buildings)) {
      soundSynth.playDefeat();
      this.pushNotification('The Main Castle has fallen!', 'danger');
      this.setPhase('gameover');
    }

    // Expire old notifications after 6s
    const now = Date.now();
    if (this.notifications.some((n) => now - n.timestamp > 6000)) {
      this.notifications = this.notifications.filter((n) => now - n.timestamp <= 6000);
      this.hudDirty = true;
    }
  }

  private updateWorkers(dt: number): void {
    for (const w of this.workers) {
      const visual = this.workerMeshes.get(w.id);
      let moving = false;
      let chopping = false;

      if (w.task === 'moving' && w.moveTarget) {
        const d = distance2D(w.x, w.z, w.moveTarget.x, w.moveTarget.z);
        if (d < 0.3) {
          w.task = 'idle';
          w.moveTarget = null;
          this.hudDirty = true;
        } else {
          moving = true;
          this.stepToward(w, w.moveTarget.x, w.moveTarget.z, w.speed, dt);
        }
      } else if (w.task === 'moving_to_node') {
        let node = this.resourceNodes.find((n) => n.id === w.targetNodeId && n.remaining > 0) ?? null;
        if (!node && w.targetResourceType) {
          node = findNearestNode(w.x, w.z, this.resourceNodes, w.targetResourceType);
          w.targetNodeId = node?.id ?? null;
        }
        if (!node) {
          w.task = 'idle';
          w.targetNodeId = null;
          this.hudDirty = true;
        } else {
          const d = distance2D(w.x, w.z, node.x, node.z);
          if (d <= 1.35) {
            w.task = 'gathering';
            w.gatherTimer = 0;
            w.facing = Math.atan2(node.x - w.x, node.z - w.z);
          } else {
            moving = true;
            this.stepToward(w, node.x, node.z, w.speed, dt);
          }
        }
      } else if (w.task === 'gathering') {
        const node = this.resourceNodes.find((n) => n.id === w.targetNodeId && n.remaining > 0) ?? null;
        if (!node) {
          w.task = 'moving_to_node';
        } else {
          chopping = true;
          w.gatherTimer += dt;
          if (w.gatherTimer >= 1.8) {
            const amount = Math.min(10, node.remaining);
            node.remaining -= amount;
            w.carryType = node.type;
            w.carryAmount = amount;
            w.gatherTimer = 0;
            if (node.remaining <= 0) {
              const nm = this.nodeMeshes.get(node.id);
              if (nm) {
                this.entitiesGroup.remove(nm);
                this.nodeMeshes.delete(node.id);
              }
            }
            const drop = findNearestDropoff(w.x, w.z, this.buildings);
            w.targetDropoffId = drop?.id ?? null;
            w.task = 'returning';
            this.hudDirty = true;
          }
        }
      } else if (w.task === 'returning') {
        let drop = this.buildings.find((b) => b.id === w.targetDropoffId && b.hp > 0) ?? null;
        if (!drop) {
          drop = findNearestDropoff(w.x, w.z, this.buildings);
          w.targetDropoffId = drop?.id ?? null;
        }
        if (!drop) {
          w.task = 'idle';
        } else {
          const arrivalDist = drop.footprint === 2 ? 2.45 : 1.55;
          const d = distance2D(w.x, w.z, drop.x, drop.z);
          if (d <= arrivalDist) {
            if (w.carryType && w.carryAmount > 0) {
              this.resources = addResources(this.resources, w.carryType, w.carryAmount);
              this.stats.resourcesGathered += w.carryAmount;
              soundSynth.playGather();
            }
            w.carryType = null;
            w.carryAmount = 0;
            w.task = w.targetResourceType ? 'moving_to_node' : 'idle';
            this.hudDirty = true;
          } else {
            moving = true;
            this.stepToward(w, drop.x, drop.z, w.speed * 0.92, dt);
          }
        }
      }

      if (visual) {
        visual.group.position.set(w.x, 0, w.z);
        visual.group.rotation.y = w.facing;
        visual.phase += dt * (moving ? 10 : chopping ? 12 : 2);

        const body = visual.group.getObjectByName('bodyRoot');
        const leftLeg = visual.group.getObjectByName('leftLeg');
        const rightLeg = visual.group.getObjectByName('rightLeg');
        const rightArm = visual.group.getObjectByName('rightArm');
        const bundle = visual.group.getObjectByName('carryBundle');

        if (bundle) bundle.visible = w.carryAmount > 0;
        if (leftLeg && rightLeg) {
          leftLeg.rotation.x = moving ? Math.sin(visual.phase) * 0.65 : 0;
          rightLeg.rotation.x = moving ? -Math.sin(visual.phase) * 0.65 : 0;
        }
        if (rightArm) {
          rightArm.rotation.x = chopping ? -0.6 + Math.sin(visual.phase) * 0.9 : moving ? -Math.sin(visual.phase) * 0.35 : 0;
        }
        if (body) {
          body.position.y = moving ? Math.abs(Math.sin(visual.phase)) * 0.06 : 0;
        }

        this.updateHealthBar(visual.hpBar, w.hp, w.maxHp, false);
      }
    }
  }

  private updateTowersAndOutposts(dt: number): void {
    for (const b of this.buildings) {
      if (b.hp <= 0) continue;
      const def = BUILDING_DEFS[b.kind];
      if (!def.attackRange || !def.attackDamage || !def.attackCooldown) continue;
      b.attackTimer = Math.max(0, b.attackTimer - dt);
      if (b.attackTimer <= 0) {
        const target = findClosestEnemyInRange(b.x, b.z, this.enemies, def.attackRange);
        if (target) {
          b.attackTimer = def.attackCooldown;
          const projMesh = new THREE.Mesh(this.projectileGeo, this.projectileMat);
          const launchY = b.kind === 'tower' ? 3.5 : 2.1;
          projMesh.position.set(b.x, launchY, b.z);
          this.effectsGroup.add(projMesh);
          this.projectiles.push({
            mesh: projMesh,
            x: b.x,
            y: launchY,
            z: b.z,
            targetEnemyId: target.id,
            damage: def.attackDamage,
            speed: 18,
          });
          soundSynth.playTowerShot();
        }
      }
    }
  }

  private updateSoldiers(dt: number): void {
    for (let i = this.soldiers.length - 1; i >= 0; i--) {
      const s = this.soldiers[i]!;
      const visual = this.soldierMeshes.get(s.id);

      if (s.hp <= 0) {
        s.deathTimer += dt;
        if (s.animState !== 'death') {
          s.animState = 'death';
          this.switchSoldierClip(visual?.inst, 'death');
        }
        visual?.inst.mixer?.update(dt);
        if (s.deathTimer > 1.0) {
          if (visual) {
            this.entitiesGroup.remove(visual.inst.root);
            this.soldierMeshes.delete(s.id);
          }
          if (this.selected?.kind === 'soldier' && this.selected.id === s.id) {
            this.selected = null;
          }
          this.soldiers.splice(i, 1);
          this.hudDirty = true;
        }
        continue;
      }

      s.attackTimer = Math.max(0, s.attackTimer - dt);
      const decision = selectSoldierTarget(s, this.enemies);
      let nextAnim: SoldierData['animState'] = 'idle';

      if (decision.moveTo) {
        const d = distance2D(s.x, s.z, decision.moveTo.x, decision.moveTo.z);
        if (d > 0.28) {
          nextAnim = 'move';
          this.stepToward(s, decision.moveTo.x, decision.moveTo.z, s.speed, dt);
        } else if (s.order === 'move') {
          s.order = 'defend';
          s.moveTarget = null;
        }
      } else if (decision.shouldAttack && decision.targetEnemy) {
        nextAnim = 'attack';
        s.facing = Math.atan2(decision.targetEnemy.x - s.x, decision.targetEnemy.z - s.z);
        if (s.attackTimer <= 0) {
          s.attackTimer = s.attackCooldown;
          this.damageEnemy(decision.targetEnemy, s.attackDamage);
          soundSynth.playAttack();
        }
      }

      if (s.animState !== nextAnim) {
        s.animState = nextAnim;
        this.switchSoldierClip(visual?.inst, nextAnim);
      }

      if (visual) {
        visual.inst.root.position.set(s.x, 0, s.z);
        visual.inst.root.rotation.y = s.facing;

        if (visual.inst.mixer) {
          visual.inst.mixer.update(dt);
        } else {
          // Procedural fallback soldier animation
          visual.phase += dt * (nextAnim === 'move' ? 10 : nextAnim === 'attack' ? 12 : 2);
          const leftLeg = visual.inst.root.getObjectByName('leftLeg');
          const rightLeg = visual.inst.root.getObjectByName('rightLeg');
          const weaponArm = visual.inst.root.getObjectByName('weaponArm');
          if (leftLeg && rightLeg) {
            leftLeg.rotation.x = nextAnim === 'move' ? Math.sin(visual.phase) * 0.65 : 0;
            rightLeg.rotation.x = nextAnim === 'move' ? -Math.sin(visual.phase) * 0.65 : 0;
          }
          if (weaponArm) {
            weaponArm.rotation.x = nextAnim === 'attack' ? -0.4 + Math.sin(visual.phase) * 0.85 : 0;
          }
        }

        const isSel = this.selected?.kind === 'soldier' && this.selected.id === s.id;
        this.updateHealthBar(visual.hpBar, s.hp, s.maxHp, isSel || s.hp < s.maxHp);
      }
    }
  }

  private switchSoldierClip(inst: InstantiatedGlbSoldier | undefined, state: SoldierData['animState']): void {
    if (!inst) return;
    const nextAction =
      state === 'death'
        ? inst.actions.death ?? inst.actions.idle
        : state === 'attack'
          ? inst.actions.attack ?? inst.actions.idle
          : state === 'move'
            ? inst.actions.move ?? inst.actions.idle
            : inst.actions.idle;

    if (!nextAction || nextAction === inst.currentAction) return;
    nextAction.reset().fadeIn(0.16).play();
    if (inst.currentAction) {
      inst.currentAction.fadeOut(0.16);
    }
    inst.currentAction = nextAction;
  }

  private updateEnemies(dt: number): void {
    const castle = this.buildings.find((b) => b.kind === 'castle' && b.hp > 0) ?? null;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]!;
      const visual = this.enemyMeshes.get(e.id);

      if (e.hp <= 0) {
        e.deathTimer += dt;
        if (visual) {
          visual.group.rotation.x = Math.min(Math.PI / 2, e.deathTimer * 4.2);
          visual.group.position.y = Math.max(-0.2, -e.deathTimer * 0.35);
          visual.hpBar.group.visible = false;
        }
        if (e.deathTimer > 0.45) {
          if (visual) {
            this.entitiesGroup.remove(visual.group);
            this.enemyMeshes.delete(e.id);
          }
          this.enemies.splice(i, 1);
          this.hudDirty = true;
        }
        continue;
      }

      e.attackTimer = Math.max(0, e.attackTimer - dt);
      e.hitFlash = Math.max(0, e.hitFlash - dt);

      let moving = false;
      let attacking = false;

      // 1. Check nearby soldier within short melee aggro
      let nearestSoldier: SoldierData | null = null;
      let nearestSDist = 4.2;
      for (const s of this.soldiers) {
        if (s.hp <= 0) continue;
        const d = distance2D(e.x, e.z, s.x, s.z);
        if (d < nearestSDist) {
          nearestSDist = d;
          nearestSoldier = s;
        }
      }

      if (nearestSoldier) {
        if (nearestSDist > e.attackRange) {
          const dx = nearestSoldier.x - e.x;
          const dz = nearestSoldier.z - e.z;
          const len = Math.hypot(dx, dz) || 1;
          const nx = e.x + (dx / len) * e.speed * dt;
          const nz = e.z + (dz / len) * e.speed * dt;
          const blocker = findBlockingBuilding(e.x, e.z, nx, nz, 0.52, this.buildings);
          if (blocker) {
            attacking = true;
            e.facing = Math.atan2(blocker.x - e.x, blocker.z - e.z);
            this.strikeBuilding(e, blocker);
          } else {
            moving = true;
            e.x = nx;
            e.z = nz;
            e.facing = Math.atan2(dx, dz);
          }
        } else {
          attacking = true;
          e.facing = Math.atan2(nearestSoldier.x - e.x, nearestSoldier.z - e.z);
          if (e.attackTimer <= 0) {
            e.attackTimer = e.attackCooldown;
            nearestSoldier.hp = Math.max(0, nearestSoldier.hp - e.attackDamage);
            this.spawnBurst(nearestSoldier.x, 0.9, nearestSoldier.z, 0xef4444, 5);
            soundSynth.playAttack();
            this.hudDirty = true;
          }
        }
      } else if (castle) {
        // 2. Advance toward Main Castle, stopping to attack blocking walls/structures!
        const dx = castle.x - e.x;
        const dz = castle.z - e.z;
        const len = Math.hypot(dx, dz) || 1;
        const nx = e.x + (dx / len) * e.speed * dt;
        const nz = e.z + (dz / len) * e.speed * dt;
        const blocker = findBlockingBuilding(e.x, e.z, nx, nz, 0.55, this.buildings);
        if (blocker) {
          attacking = true;
          e.facing = Math.atan2(blocker.x - e.x, blocker.z - e.z);
          this.strikeBuilding(e, blocker);
        } else {
          moving = true;
          e.x = nx;
          e.z = nz;
          e.facing = Math.atan2(dx, dz);
        }
      }

      if (visual) {
        visual.group.position.set(e.x, 0, e.z);
        visual.group.rotation.y = e.facing;
        visual.phase += dt * (moving ? 9 : attacking ? 11 : 2);
        const leftLeg = visual.group.getObjectByName('leftLeg');
        const rightLeg = visual.group.getObjectByName('rightLeg');
        const weaponArm = visual.group.getObjectByName('weaponArm');
        if (leftLeg && rightLeg) {
          leftLeg.rotation.x = moving ? Math.sin(visual.phase) * 0.65 : 0;
          rightLeg.rotation.x = moving ? -Math.sin(visual.phase) * 0.65 : 0;
        }
        if (weaponArm) {
          weaponArm.rotation.x = attacking ? -0.5 + Math.sin(visual.phase) * 0.9 : 0;
        }
        this.updateHealthBar(visual.hpBar, e.hp, e.maxHp, true);
      }
    }
  }

  private strikeBuilding(enemy: EnemyData, building: BuildingData): void {
    if (enemy.attackTimer > 0) return;
    enemy.attackTimer = enemy.attackCooldown;
    building.hp = Math.max(0, building.hp - enemy.attackDamage);
    building.hitFlash = 0.14;
    this.spawnBurst(building.x, 0.9, building.z, 0xf87171, 5);
    soundSynth.playAttack();

    if (building.hp <= 0 && building.kind !== 'castle') {
      const bm = this.buildingMeshes.get(building.id);
      if (bm) {
        this.entitiesGroup.remove(bm.group);
        this.buildingMeshes.delete(building.id);
      }
      this.buildings = this.buildings.filter((b) => b.id !== building.id);
      this.spawnBurst(building.x, 1.0, building.z, 0xa8a29e, 16);
      this.pushNotification(`${BUILDING_DEFS[building.kind].name} was destroyed!`, 'danger');
    }
    this.hudDirty = true;
  }

  private damageEnemy(enemy: EnemyData, damage: number): void {
    if (enemy.hp <= 0) return;
    enemy.hp = Math.max(0, enemy.hp - damage);
    enemy.hitFlash = 0.12;
    this.spawnBurst(enemy.x, 0.9, enemy.z, 0xfbbf24, 6);
    if (enemy.hp <= 0) {
      this.stats.enemiesDefeated++;
      this.spawnBurst(enemy.x, 0.9, enemy.z, 0xef4444, 12);
    }
    this.hudDirty = true;
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]!;
      const target = this.enemies.find((e) => e.id === p.targetEnemyId && e.hp > 0);
      if (!target) {
        this.effectsGroup.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }
      _vec3A.set(target.x - p.x, 1.0 - p.y, target.z - p.z);
      const dist = _vec3A.length();
      if (dist < 0.45) {
        this.damageEnemy(target, p.damage);
        this.effectsGroup.remove(p.mesh);
        this.projectiles.splice(i, 1);
      } else {
        _vec3A.normalize().multiplyScalar(p.speed * dt);
        p.x += _vec3A.x;
        p.y += _vec3A.y;
        p.z += _vec3A.z;
        p.mesh.position.set(p.x, p.y, p.z);
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.life -= dt;
      if (p.life <= 0) {
        this.effectsGroup.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 9.5 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.05, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      const scale = Math.max(0.1, p.life / p.maxLife);
      p.mesh.scale.setScalar(scale);
    }
  }

  private updateBuildingVisuals(dt: number): void {
    for (const b of this.buildings) {
      b.hitFlash = Math.max(0, b.hitFlash - dt);
      const vm = this.buildingMeshes.get(b.id);
      if (vm) {
        const isSel = this.selected?.kind === 'building' && this.selected.id === b.id;
        this.updateHealthBar(vm.hpBar, b.hp, b.maxHp, isSel || b.hp < b.maxHp);
      }
    }
  }

  private stepToward(
    actor: { x: number; z: number; facing: number },
    tx: number,
    tz: number,
    speed: number,
    dt: number,
  ): void {
    const dx = tx - actor.x;
    const dz = tz - actor.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.001) return;
    const step = Math.min(dist, speed * dt);
    actor.x += (dx / dist) * step;
    actor.z += (dz / dist) * step;
    actor.facing = Math.atan2(dx, dz);
  }

  private updateSelectionRing(timeSec: number): void {
    if (!this.selected || this.phase !== 'playing') {
      this.selectionRing.visible = false;
      return;
    }
    let sx = 0;
    let sz = 0;
    let scale = 1;
    let found = false;

    if (this.selected.kind === 'worker') {
      const w = this.workers.find((u) => u.id === this.selected?.id);
      if (w) {
        sx = w.x;
        sz = w.z;
        scale = 0.9;
        found = true;
      }
    } else if (this.selected.kind === 'soldier') {
      const s = this.soldiers.find((u) => u.id === this.selected?.id && u.hp > 0);
      if (s) {
        sx = s.x;
        sz = s.z;
        scale = 1.05;
        found = true;
      }
    } else if (this.selected.kind === 'building') {
      const b = this.buildings.find((u) => u.id === this.selected?.id && u.hp > 0);
      if (b) {
        sx = b.x;
        sz = b.z;
        scale = b.footprint === 2 ? 2.8 : 1.55;
        found = true;
      }
    } else if (this.selected.kind === 'node') {
      const n = this.resourceNodes.find((u) => u.id === this.selected?.id && u.remaining > 0);
      if (n) {
        sx = n.x;
        sz = n.z;
        scale = 1.35;
        found = true;
      }
    }

    this.selectionRing.visible = found;
    if (found) {
      this.selectionRing.position.set(sx, 0.05, sz);
      const pulse = 1 + Math.sin(timeSec * 4) * 0.04;
      this.selectionRing.scale.setScalar(scale * pulse);
    }
  }

  private emitHud(): void {
    this.hudDirty = false;
    this.lastHudEmitMs = performance.now();
    const castle = this.buildings.find((b) => b.kind === 'castle');

    let selectedSummary: HudSnapshot['selected'] = null;
    if (this.selected?.kind === 'worker') {
      const w = this.workers.find((u) => u.id === this.selected?.id);
      if (w) {
        selectedSummary = {
          kind: 'worker',
          id: w.id,
          title: w.name,
          subtitle: `Worker · ${w.task.replace(/_/g, ' ')}`,
          hp: w.hp,
          maxHp: w.maxHp,
          workerTask: w.task,
          targetResourceType: w.targetResourceType,
          carryType: w.carryType,
          carryAmount: w.carryAmount,
        };
      }
    } else if (this.selected?.kind === 'soldier') {
      const s = this.soldiers.find((u) => u.id === this.selected?.id && u.hp > 0);
      if (s) {
        selectedSummary = {
          kind: 'soldier',
          id: s.id,
          title: s.name,
          subtitle: `Infantry (${formatSoldierDisplayName(s.modelId)}) · ${s.behaviorMode}`,
          hp: s.hp,
          maxHp: s.maxHp,
          soldierMode: s.behaviorMode,
          soldierOrder: s.order,
          soldierModelId: s.modelId,
        };
      }
    } else if (this.selected?.kind === 'building') {
      const b = this.buildings.find((u) => u.id === this.selected?.id && u.hp > 0);
      if (b) {
        const def = BUILDING_DEFS[b.kind];
        selectedSummary = {
          kind: 'building',
          id: b.id,
          title: b.kind === 'castle' ? CASTLE_TIERS[b.level].name : def.name,
          subtitle: b.kind === 'castle' ? `Main Castle · Level ${b.level}` : def.description,
          hp: b.hp,
          maxHp: b.maxHp,
          buildingKind: b.kind,
          buildingLevel: b.level,
        };
      }
    } else if (this.selected?.kind === 'node') {
      const n = this.resourceNodes.find((u) => u.id === this.selected?.id && u.remaining > 0);
      if (n) {
        selectedSummary = {
          kind: 'node',
          id: n.id,
          title: `${n.type.charAt(0).toUpperCase() + n.type.slice(1)} Deposit`,
          subtitle: 'Resource Node · Right-click with Worker to gather',
          nodeType: n.type,
          nodeRemaining: n.remaining,
        };
      }
    }

    this.onHudUpdate({
      phase: this.phase,
      seed: this.seed,
      speed: this.speed,
      resources: { ...this.resources },
      workerCount: this.workers.length,
      soldierCount: this.soldiers.filter((s) => s.hp > 0).length,
      enemyCount: this.enemies.filter((e) => e.hp > 0).length,
      castleHp: castle ? Math.round(castle.hp) : 0,
      castleMaxHp: castle ? castle.maxHp : CASTLE_TIERS[1].maxHp,
      castleLevel: castle ? castle.level : 1,
      buildMode: this.buildMode,
      commandMode: this.commandMode,
      selected: selectedSummary,
      workers: this.workers.map((w) => ({
        id: w.id,
        name: w.name,
        task: w.task,
        targetResourceType: w.targetResourceType,
      })),
      soldiers: this.soldiers
        .filter((s) => s.hp > 0)
        .map((s) => ({
          id: s.id,
          name: s.name,
          modelId: s.modelId,
          hp: Math.round(s.hp),
          maxHp: s.maxHp,
          behaviorMode: s.behaviorMode,
          order: s.order,
        })),
      stats: { ...this.stats },
      notifications: [...this.notifications],
      glbModels: this.glbLib.getStatuses(),
      hasSavedGame: hasLocalSave(),
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.unbindEvents();
    this.clearSceneEntities();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
