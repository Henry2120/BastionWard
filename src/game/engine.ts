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
  computeAttackApproachPoint,
  createEnemyUnit,
  createInitialMap,
  createSeededRng,
  createSoldierUnit,
  deductCost,
  dismantleBuildingInState,
  distance2D,
  distanceToBuildingEdge,
  findBlockingBuilding,
  findClosestEnemyInRange,
  findFriendlyPath,
  findNearestDropoff,
  findNearestNode,
  gridToWorldCenter,
  hasClearFriendlyLine,
  isCastleBreached,
  isOrdinaryObstacleBuilding,
  resolveNonWallBuildingPush,
  selectSoldierTarget,
  shouldReplaceSoldierVisual,
  SOLDIER_MOVE_ARRIVAL_DIST,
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
    { inst: InstantiatedGlbSoldier; hpBar: HealthBarVisual; phase: number; modelId: SoldierModelId }
  >();
  private enemyMeshes = new Map<string, { group: THREE.Group; hpBar: HealthBarVisual; phase: number }>();
  private warnedModelLoads = new Set<SoldierModelId>();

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
  private navVersion = 1;
  private unitNavPaths = new Map<
    string,
    {
      goalX: number;
      goalZ: number;
      navVersion: number;
      waypoints: Array<{ x: number; z: number }>;
      lastGoalDist: number;
      stallTime: number;
      targetEnemyId: string | null;
      anchorEnemyX: number;
      anchorEnemyZ: number;
    }
  >();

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
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0xc3d6e5);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.Fog(skyColor, 68, 162);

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
    const hemi = new THREE.HemisphereLight(0xb8dbf7, 0x3b4f30, 0.9);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffeed0, 2.1);
    sun.position.set(34, 48, 28);
    if (!this.isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.width = 2048;
      sun.shadow.mapSize.height = 2048;
      sun.shadow.camera.near = 6;
      sun.shadow.camera.far = 128;
      const d = 35;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.035;
    }
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0xbdd7f2, 0.45);
    rim.position.set(-30, 24, -32);
    this.scene.add(rim);
  }

  private setupEnvironment(): void {
    const rng = createSeededRng(777);

    // 1. Sculpted terrain: flat y=0 inside playable 56x56 grid, rolling foothills outside
    const groundGeo = new THREE.PlaneGeometry(230, 230, 64, 64);
    groundGeo.rotateX(-Math.PI / 2);
    const posAttr = groundGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(posAttr.count * 3);
    const colTmp = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const edgeDist = Math.max(Math.abs(x), Math.abs(z));
      const inApproachLane = Math.abs(x) < 6.5 || Math.abs(z) < 6.5;

      let y = 0;
      if (edgeDist > 30) {
        const t = THREE.MathUtils.smoothstep(edgeDist, 30, 74);
        const ridge =
          Math.sin(x * 0.065) * Math.cos(z * 0.062) * 3.8 +
          Math.sin((x + z) * 0.04) * 2.4 +
          Math.cos(x * 0.13 - z * 0.11) * 1.1;
        const laneDamp = inApproachLane ? THREE.MathUtils.smoothstep(Math.min(Math.abs(x), Math.abs(z)), 2.5, 9.5) * 0.8 + 0.2 : 1.0;
        y = Math.max(0, (2.2 + ridge) * t * laneDamp);
        posAttr.setY(i, y);
      }

      // Natural vertex color blending: sunlit meadow -> forest edge -> hillside turf/slate
      const patch = Math.sin(x * 0.14) * Math.cos(z * 0.14) * 0.5 + 0.5;
      if (y > 2.8) {
        colTmp.setRGB(0.66, 0.7, 0.62);
      } else if (edgeDist > 30) {
        colTmp.setRGB(0.76 - patch * 0.08, 0.84 - patch * 0.05, 0.74 - patch * 0.06);
      } else {
        // Subtle organic variation across the flat playable basin
        const meadowShift = patch * 0.08;
        colTmp.setRGB(0.95 - meadowShift * 0.5, 0.99 - meadowShift * 0.15, 0.92 - meadowShift * 0.45);
      }
      colors[i * 3] = colTmp.r;
      colors[i * 3 + 1] = colTmp.g;
      colors[i * 3 + 2] = colTmp.b;
    }
    groundGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    groundGeo.computeVertexNormals();

    const outerGround = new THREE.Mesh(
      groundGeo,
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        map: this.textures.grassMap,
        bumpMap: this.textures.grassBump,
        bumpScale: 0.09,
        roughnessMap: this.textures.grassRough,
        roughness: 0.96,
        metalness: 0.0,
      }),
    );
    outerGround.receiveShadow = true;
    this.worldGroup.add(outerGround);

    // 2. Layered packed-earth apron + cardinal approach roads (guides sightlines without blocking play)
    const dirtMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.dirtMap,
      bumpMap: this.textures.dirtBump,
      bumpScale: 0.05,
      roughness: 0.95,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });

    const outerPlaza = new THREE.Mesh(new THREE.CircleGeometry(7.2, 32), dirtMat);
    outerPlaza.rotation.x = -Math.PI / 2;
    outerPlaza.position.y = 0.008;
    outerPlaza.receiveShadow = true;
    this.worldGroup.add(outerPlaza);

    const roadLen = 40;
    const roadWidth = 3.2;
    const roadGeo = new THREE.PlaneGeometry(roadWidth, roadLen);
    for (const [rx, rz, rot] of [
      [0, -(roadLen / 2 + 5.6), 0],
      [0, roadLen / 2 + 5.6, 0],
      [roadLen / 2 + 5.6, 0, Math.PI / 2],
      [-(roadLen / 2 + 5.6), 0, Math.PI / 2],
    ] as const) {
      const road = new THREE.Mesh(roadGeo, dirtMat);
      road.rotation.x = -Math.PI / 2;
      road.rotation.z = rot;
      road.position.set(rx, 0.007, rz);
      road.receiveShadow = true;
      this.worldGroup.add(road);
    }

    // Inner cobblestone castle courtyard + stone curb ring
    const cobblePlaza = new THREE.Mesh(
      new THREE.CircleGeometry(4.5, 28),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.textures.cobbleMap,
        bumpMap: this.textures.cobbleBump,
        bumpScale: 0.06,
        roughness: 0.88,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    );
    cobblePlaza.rotation.x = -Math.PI / 2;
    cobblePlaza.position.y = 0.015;
    cobblePlaza.receiveShadow = true;
    this.worldGroup.add(cobblePlaza);

    const curbGeo = new THREE.BoxGeometry(0.65, 0.09, 0.28);
    const curbCount = 24;
    const curbInst = new THREE.InstancedMesh(curbGeo, this.mats.stone, curbCount);
    curbInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    let curbIdx = 0;
    for (let i = 0; i < curbCount; i++) {
      const angle = (i / curbCount) * Math.PI * 2;
      // Leave clean breaks at the 4 cardinal paths
      if (Math.abs(Math.cos(angle)) > 0.92 || Math.abs(Math.sin(angle)) > 0.92) {
        dummy.position.set(0, -5, 0);
        dummy.scale.setScalar(0.001);
      } else {
        dummy.position.set(Math.cos(angle) * 4.5, 0.04, Math.sin(angle) * 4.5);
        dummy.rotation.set(0, -angle + Math.PI / 2, 0);
        dummy.scale.setScalar(1);
      }
      dummy.updateMatrix();
      curbInst.setMatrixAt(curbIdx++, dummy.matrix);
    }
    curbInst.computeBoundingSphere();
    this.worldGroup.add(curbInst);

    // 3. Subtle playable grid overlay (refined opacity so world reads naturally)
    const gridHelper = new THREE.GridHelper(56, 28, 0x263829, 0x263829);
    gridHelper.position.y = 0.022;
    const gridMat = gridHelper.material as THREE.Material;
    gridMat.transparent = true;
    gridMat.opacity = 0.09;
    gridMat.depthWrite = false;
    this.worldGroup.add(gridHelper);

    // 4. Instanced grass tufts across playable meadow & outer verge (low draw call cost)
    const tuftGeo = new THREE.ConeGeometry(0.11, 0.34, 4);
    tuftGeo.translate(0, 0.17, 0);
    const tuftMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
    });
    const tuftCount = 340;
    const tuftInst = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
    tuftInst.receiveShadow = true;
    const tuftCol = new THREE.Color();
    for (let i = 0; i < tuftCount; i++) {
      let x = (rng() - 0.5) * 62;
      let z = (rng() - 0.5) * 62;
      // Keep plaza and cardinal approach roads clear
      if (Math.hypot(x, z) < 7.6 || Math.abs(x) < 2.4 || Math.abs(z) < 2.4) {
        const angle = rng() * Math.PI * 2;
        const r = 10 + rng() * 20;
        x = Math.cos(angle) * r;
        z = Math.sin(angle) * r;
      }
      const s = 0.7 + rng() * 0.75;
      dummy.position.set(x, 0, z);
      dummy.rotation.set((rng() - 0.5) * 0.2, rng() * Math.PI * 2, (rng() - 0.5) * 0.2);
      dummy.scale.set(s, s * (0.75 + rng() * 0.65), s);
      dummy.updateMatrix();
      tuftInst.setMatrixAt(i, dummy.matrix);
      tuftCol.setHSL(0.26 + (rng() - 0.5) * 0.04, 0.34 + rng() * 0.12, 0.28 + rng() * 0.12);
      tuftInst.setColorAt(i, tuftCol);
    }
    tuftInst.instanceColor!.needsUpdate = true;
    tuftInst.computeBoundingSphere();
    this.worldGroup.add(tuftInst);

    // 5. Subtle wildflower clusters
    const flowerGeo = new THREE.DodecahedronGeometry(0.065, 0);
    const flowerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0 });
    const flowerCount = 110;
    const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
    const fColors = [0xf2e7c3, 0xe8c468, 0xc3d9ef, 0xe8b8be];
    for (let i = 0; i < flowerCount; i++) {
      const a = rng() * Math.PI * 2;
      const r = 8.5 + rng() * 20;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      dummy.position.set(x, 0.09, z);
      dummy.rotation.set(0, rng() * Math.PI, 0);
      dummy.scale.setScalar(0.75 + rng() * 0.65);
      dummy.updateMatrix();
      flowerInst.setMatrixAt(i, dummy.matrix);
      flowerInst.setColorAt(i, colTmp.setHex(fColors[i % fColors.length]!));
    }
    flowerInst.instanceColor!.needsUpdate = true;
    flowerInst.computeBoundingSphere();
    this.worldGroup.add(flowerInst);

    // 6. Instanced perimeter boulders & mossy stones
    const rockGeo = new THREE.DodecahedronGeometry(0.55, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.stoneDarkMap,
      bumpMap: this.textures.stoneBump,
      bumpScale: 0.07,
      roughness: 0.9,
      metalness: 0.04,
    });
    const rockCount = 72;
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    rockInst.castShadow = !this.isSoftwareGl;
    rockInst.receiveShadow = true;
    for (let i = 0; i < rockCount; i++) {
      const a = (i / rockCount) * Math.PI * 2 + (rng() - 0.5) * 0.25;
      const inLane = Math.abs(Math.cos(a)) > 0.94 || Math.abs(Math.sin(a)) > 0.94;
      const dist = inLane ? 36 + rng() * 14 : 29.5 + rng() * 16;
      const s = 0.55 + rng() * 1.15;
      dummy.position.set(Math.cos(a) * dist, s * 0.24, Math.sin(a) * dist);
      dummy.rotation.set(rng() * 0.5, rng() * Math.PI * 2, rng() * 0.4);
      dummy.scale.set(s * (0.9 + rng() * 0.4), s * 0.68, s * (0.85 + rng() * 0.35));
      dummy.updateMatrix();
      rockInst.setMatrixAt(i, dummy.matrix);
      const tone = 0.72 + rng() * 0.28;
      rockInst.setColorAt(i, colTmp.setRGB(tone, tone * 0.99, tone * 0.96));
    }
    rockInst.instanceColor!.needsUpdate = true;
    rockInst.computeBoundingSphere();
    this.worldGroup.add(rockInst);

    // 7. Instanced perimeter shrubs / undergrowth
    const bushGeo = new THREE.DodecahedronGeometry(0.62, 1);
    const bushMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
    });
    const bushCount = 84;
    const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);
    bushInst.castShadow = !this.isSoftwareGl;
    bushInst.receiveShadow = true;
    for (let i = 0; i < bushCount; i++) {
      const a = (i / bushCount) * Math.PI * 2 + (rng() - 0.5) * 0.2;
      const inLane = Math.abs(Math.cos(a)) > 0.93 || Math.abs(Math.sin(a)) > 0.93;
      const dist = inLane ? 38 + rng() * 12 : 29.8 + rng() * 13;
      const s = 0.7 + rng() * 0.75;
      dummy.position.set(Math.cos(a) * dist, s * 0.32, Math.sin(a) * dist);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(s * 1.15, s * 0.72, s);
      dummy.updateMatrix();
      bushInst.setMatrixAt(i, dummy.matrix);
      colTmp.setHSL(0.27 + (rng() - 0.5) * 0.05, 0.32 + rng() * 0.1, 0.22 + rng() * 0.09);
      bushInst.setColorAt(i, colTmp);
    }
    bushInst.instanceColor!.needsUpdate = true;
    bushInst.computeBoundingSphere();
    this.worldGroup.add(bushInst);

    // 8. Rich multi-tiered perimeter conifer forest leaving cardinal lanes open
    const borderTreeCount = 108;
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 1.8, 7);
    const crown1Geo = new THREE.ConeGeometry(1.38, 2.0, 8);
    const crown2Geo = new THREE.ConeGeometry(1.06, 1.75, 8);
    const crown3Geo = new THREE.ConeGeometry(0.68, 1.35, 8);
    const foliageMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.91,
      metalness: 0.0,
    });
    const trunkInst = new THREE.InstancedMesh(trunkGeo, this.mats.trunk, borderTreeCount);
    const crown1Inst = new THREE.InstancedMesh(crown1Geo, foliageMat, borderTreeCount);
    const crown2Inst = new THREE.InstancedMesh(crown2Geo, foliageMat, borderTreeCount);
    const crown3Inst = new THREE.InstancedMesh(crown3Geo, foliageMat, borderTreeCount);
    trunkInst.castShadow = !this.isSoftwareGl;
    crown1Inst.castShadow = !this.isSoftwareGl;
    crown1Inst.receiveShadow = true;
    crown2Inst.castShadow = !this.isSoftwareGl;
    crown3Inst.castShadow = !this.isSoftwareGl;

    for (let i = 0; i < borderTreeCount; i++) {
      const angle = (i / borderTreeCount) * Math.PI * 2 + (rng() - 0.5) * 0.08;
      const inLane = Math.abs(Math.cos(angle)) > 0.93 || Math.abs(Math.sin(angle)) > 0.93;
      const dist = inLane ? 43 + rng() * 14 : 31.5 + rng() * 20;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      const s = 0.82 + rng() * 0.68;
      const ry = rng() * Math.PI * 2;
      const hHue = 0.28 + (rng() - 0.5) * 0.05;
      const hSat = 0.26 + rng() * 0.14;
      const hLight = 0.2 + rng() * 0.09;

      dummy.position.set(x, 0.9 * s, z);
      dummy.scale.set(s, s, s);
      dummy.rotation.set(0, ry, 0);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, 2.05 * s, z);
      dummy.rotation.set(0, ry + 0.2, 0);
      dummy.updateMatrix();
      crown1Inst.setMatrixAt(i, dummy.matrix);
      crown1Inst.setColorAt(i, colTmp.setHSL(hHue, hSat, hLight * 0.92));

      dummy.position.set(x, 3.05 * s, z);
      dummy.rotation.set(0, ry + 1.1, 0);
      dummy.updateMatrix();
      crown2Inst.setMatrixAt(i, dummy.matrix);
      crown2Inst.setColorAt(i, colTmp.setHSL(hHue, hSat, hLight * 1.05));

      dummy.position.set(x, 3.92 * s, z);
      dummy.rotation.set(0, ry + 2.0, 0);
      dummy.updateMatrix();
      crown3Inst.setMatrixAt(i, dummy.matrix);
      crown3Inst.setColorAt(i, colTmp.setHSL(hHue, hSat, hLight * 1.16));
    }
    crown1Inst.instanceColor!.needsUpdate = true;
    crown2Inst.instanceColor!.needsUpdate = true;
    crown3Inst.instanceColor!.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    crown1Inst.computeBoundingSphere();
    crown2Inst.computeBoundingSphere();
    crown3Inst.computeBoundingSphere();
    this.worldGroup.add(trunkInst, crown1Inst, crown2Inst, crown3Inst);

    // 9. Low stone waymarkers framing the 4 cardinal approach lanes outside playable border
    const markerGeo = new THREE.BoxGeometry(0.62, 1.05, 0.62);
    const capGeo = new THREE.BoxGeometry(0.76, 0.16, 0.76);
    const markerPositions: Array<[number, number]> = [
      [-3.1, -29.2],
      [3.1, -29.2],
      [-3.1, 29.2],
      [3.1, 29.2],
      [-29.2, -3.1],
      [-29.2, 3.1],
      [29.2, -3.1],
      [29.2, 3.1],
    ];
    for (const [mx, mz] of markerPositions) {
      const pillar = new THREE.Mesh(markerGeo, this.mats.stone);
      pillar.position.set(mx, 0.525, mz);
      pillar.castShadow = !this.isSoftwareGl;
      pillar.receiveShadow = true;
      const cap = new THREE.Mesh(capGeo, this.mats.stoneDark);
      cap.position.set(mx, 1.12, mz);
      cap.castShadow = !this.isSoftwareGl;
      this.worldGroup.add(pillar, cap);
    }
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
      const projected = resolveNonWallBuildingPush(
        THREE.MathUtils.clamp(groundPt.x, -26, 26),
        THREE.MathUtils.clamp(groundPt.z, -26, 26),
        0.48,
        this.buildings,
      );
      worker.task = 'moving';
      worker.targetResourceType = null;
      worker.targetNodeId = null;
      worker.targetDropoffId = null;
      worker.gatherTimer = 0;
      worker.moveTarget = projected;
      this.unitNavPaths.delete(worker.id);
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
        this.unitNavPaths.delete(soldier.id);
        this.pushNotification(`${soldier.name} engaging ${enemy.variant}.`, 'info');
        this.hudDirty = true;
        return;
      }
      const projected = resolveNonWallBuildingPush(
        THREE.MathUtils.clamp(groundPt.x, -26, 26),
        THREE.MathUtils.clamp(groundPt.z, -26, 26),
        0.48,
        this.buildings,
      );
      if (shiftKey) {
        soldier.order = 'defend';
        soldier.defendPos = projected;
        soldier.moveTarget = null;
        soldier.targetEnemyId = null;
      } else {
        soldier.order = 'move';
        soldier.moveTarget = { ...projected };
        soldier.defendPos = { ...projected };
        soldier.targetEnemyId = null;
      }
      this.unitNavPaths.delete(soldier.id);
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
      const projected = resolveNonWallBuildingPush(
        THREE.MathUtils.clamp(groundPt.x, -26, 26),
        THREE.MathUtils.clamp(groundPt.z, -26, 26),
        0.48,
        this.buildings,
      );

      if (mode === 'attack') {
        const enemy = this.pickEnemyAtPointer();
        if (enemy) {
          soldier.order = 'attack_enemy';
          soldier.targetEnemyId = enemy.id;
          soldier.moveTarget = null;
        } else {
          soldier.order = 'attack_location';
          soldier.moveTarget = { ...projected };
          soldier.defendPos = { ...projected };
          soldier.targetEnemyId = null;
        }
      } else if (mode === 'defend') {
        soldier.order = 'defend';
        soldier.defendPos = projected;
        soldier.moveTarget = null;
        soldier.targetEnemyId = null;
      } else if (mode === 'move') {
        soldier.order = 'move';
        soldier.moveTarget = { ...projected };
        soldier.defendPos = { ...projected };
        soldier.targetEnemyId = null;
      }
      this.unitNavPaths.delete(soldier.id);
      soundSynth.playSelect();
      this.emitHud();
    }
  }

  private clearSceneEntities(): void {
    for (const [, v] of this.buildingMeshes) this.entitiesGroup.remove(v.group);
    for (const [, g] of this.nodeMeshes) this.entitiesGroup.remove(g);
    for (const [, v] of this.workerMeshes) this.entitiesGroup.remove(v.group);
    for (const [, v] of this.soldierMeshes) {
      this.disposeSoldierVisual(v.inst);
    }
    for (const [, v] of this.enemyMeshes) this.entitiesGroup.remove(v.group);
    for (const p of this.projectiles) this.effectsGroup.remove(p.mesh);
    for (const p of this.particles) this.effectsGroup.remove(p.mesh);

    this.buildingMeshes.clear();
    this.nodeMeshes.clear();
    this.workerMeshes.clear();
    this.soldierMeshes.clear();
    this.enemyMeshes.clear();
    this.unitNavPaths.clear();
    this.navVersion++;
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
    this.warnedModelLoads.clear();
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
    this.warnedModelLoads.clear();
    this.rebuildAllMeshes(true);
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
    worker.gatherTimer = 0;
    this.unitNavPaths.delete(worker.id);
    if (worker.task === 'returning') {
      const dropoff = findNearestDropoff(worker.x, worker.z, this.buildings);
      worker.targetDropoffId = dropoff?.id ?? null;
    } else {
      worker.targetDropoffId = null;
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
    if (mode === 'manual' && soldier.order !== 'attack_enemy') {
      soldier.targetEnemyId = null;
    }
    if (mode === 'assisted' && soldier.order === 'idle') {
      soldier.order = 'defend';
      soldier.defendPos = { x: soldier.x, z: soldier.z };
    }
    this.unitNavPaths.delete(soldier.id);
    soundSynth.playSelect();
    this.pushNotification(`${soldier.name} switched to ${mode.toUpperCase()} mode.`, 'info');
    this.emitHud();
  }

  public dismantleBuilding(buildingId: string): boolean {
    const existing = this.buildings.find((b) => b.id === buildingId);
    if (!existing) return false;
    if (existing.kind === 'castle') {
      this.pushNotification('The Main Castle cannot be dismantled.', 'warning');
      this.emitHud();
      return false;
    }

    const res = dismantleBuildingInState(this.buildings, this.resources, buildingId);
    if (!res.dismantled || !res.removed) return false;

    const removed = res.removed;
    const def = BUILDING_DEFS[removed.kind];
    this.buildings = res.nextBuildings;
    this.resources = res.nextResources;
    this.invalidateNavigation();

    // Remove visual mesh and dispose per-building geometries and health bar materials
    const vm = this.buildingMeshes.get(removed.id);
    if (vm) {
      this.entitiesGroup.remove(vm.group);
      vm.group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).geometry.dispose();
        }
      });
      for (const child of vm.hpBar.group.children) {
        if ((child as THREE.Mesh).isMesh) {
          const mat = (child as THREE.Mesh).material;
          if (!Array.isArray(mat)) mat.dispose();
        }
      }
      this.buildingMeshes.delete(removed.id);
    }

    // Redirect or safely idle workers targeting the removed drop-off
    this.redirectWorkersAfterDropoffRemoved(removed.id);
    for (const e of this.enemies) {
      if (e.targetBuildingId === removed.id) {
        e.targetBuildingId = null;
      }
    }

    if (this.selected?.kind === 'building' && this.selected.id === removed.id) {
      this.selected = null;
      this.selectionRing.visible = false;
    }
    if (this.buildMode) {
      this.refreshBuildPreview();
    }

    this.spawnBurst(removed.x, 0.9, removed.z, 0xd6c7a9, 14);
    soundSynth.playBuild();

    const refundParts: string[] = [];
    if (def.cost.wood > 0) refundParts.push(`${def.cost.wood}W`);
    if (def.cost.iron > 0) refundParts.push(`${def.cost.iron}I`);
    if (def.cost.gold > 0) refundParts.push(`${def.cost.gold}G`);
    const refundNote = refundParts.length > 0 ? ` (+${refundParts.join(' ')} refunded)` : '';
    this.pushNotification(`Dismantled ${def.name}${refundNote}.`, 'info');
    this.emitHud();
    return true;
  }

  private invalidateNavigation(): void {
    this.navVersion++;
    this.unitNavPaths.clear();
  }

  private redirectWorkersAfterDropoffRemoved(buildingId: string): void {
    for (const w of this.workers) {
      if (w.targetDropoffId !== buildingId) continue;
      w.targetDropoffId = null;
      this.unitNavPaths.delete(w.id);
      if (w.task === 'returning') {
        const nextDrop = findNearestDropoff(w.x, w.z, this.buildings);
        if (nextDrop) {
          w.targetDropoffId = nextDrop.id;
        } else {
          w.task = 'idle';
          w.vx = 0;
          w.vz = 0;
        }
      }
    }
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
    this.invalidateNavigation();
    if (isOrdinaryObstacleBuilding(building)) {
      for (const w of this.workers) {
        const pushed = resolveNonWallBuildingPush(w.x, w.z, 0.42, [building]);
        w.x = pushed.x;
        w.z = pushed.z;
      }
      for (const s of this.soldiers) {
        if (s.hp <= 0) continue;
        const pushed = resolveNonWallBuildingPush(s.x, s.z, 0.42, [building]);
        s.x = pushed.x;
        s.z = pushed.z;
      }
    }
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

  private rebuildAllMeshes(retryFailedModels = false): void {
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
      this.createSoldierVisual(s, retryFailedModels);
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

  private disposeSoldierVisual(inst: InstantiatedGlbSoldier): void {
    if (inst.mixer) {
      inst.mixer.stopAllAction();
      inst.mixer.uncacheRoot(inst.mixer.getRoot());
    }
    this.entitiesGroup.remove(inst.root);
  }

  private createSoldierVisual(s: SoldierData, retryFailed = false): void {
    const existing = this.soldierMeshes.get(s.id);
    if (existing) {
      this.disposeSoldierVisual(existing.inst);
      this.soldierMeshes.delete(s.id);
    }
    const inst = this.glbLib.instantiateSoldier(s.modelId, this.mats);
    inst.root.position.set(s.x, 0, s.z);
    inst.root.rotation.y = s.facing;
    inst.root.userData = { entityKind: 'soldier', entityId: s.id };
    const hpBar = this.createHealthBar(1.0, 2.0, 0x60a5fa);
    inst.root.add(hpBar.group);
    this.entitiesGroup.add(inst.root);
    this.soldierMeshes.set(s.id, {
      inst,
      hpBar,
      phase: Math.random() * Math.PI * 2,
      modelId: s.modelId,
    });
    this.switchSoldierClip(inst, s.animState);
    if (inst.isFallback) {
      this.ensureSoldierModelLoaded(s.modelId, retryFailed);
    }
  }

  private ensureSoldierModelLoaded(modelId: SoldierModelId, retryFailed = false): void {
    if (this.glbLib.isLoaded(modelId)) return;
    const resolved = getStudentVariant(modelId);
    if (!resolved || resolved.variant.id !== modelId) {
      if (!this.warnedModelLoads.has(modelId)) {
        this.warnedModelLoads.add(modelId);
        this.pushNotification(
          `Saved student model "${modelId}" is unavailable; keeping its identity with a temporary fallback.`,
          'warning',
        );
      }
      return;
    }
    if (this.glbLib.hasFailed(modelId) && !retryFailed) {
      if (!this.warnedModelLoads.has(modelId)) {
        this.warnedModelLoads.add(modelId);
        this.pushNotification(
          `Model for ${formatSoldierDisplayName(modelId)} failed to load; keeping its identity with a temporary fallback.`,
          'warning',
        );
      }
      return;
    }
    this.glbLib.loadModel(modelId, { retryFailed }).then((asset) => {
      if (this.disposed) return;
      if (asset && asset.modelId === modelId) {
        this.warnedModelLoads.delete(modelId);
        this.refreshFallbackSoldiersWithGlb(modelId);
      } else if (!this.warnedModelLoads.has(modelId)) {
        this.warnedModelLoads.add(modelId);
        this.pushNotification(
          `Model for ${formatSoldierDisplayName(modelId)} failed to load; keeping its identity with a temporary fallback.`,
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
      const isLoaded = this.glbLib.isLoaded(s.modelId);
      if (
        shouldReplaceSoldierVisual(
          visual ? { modelId: visual.modelId, isFallback: visual.inst.isFallback } : undefined,
          s.modelId,
          isLoaded,
        )
      ) {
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

      if (w.task === 'moving') {
        if (!w.moveTarget) {
          w.task = 'idle';
          w.vx = 0;
          w.vz = 0;
          this.unitNavPaths.delete(w.id);
          this.hudDirty = true;
        } else {
          const d = distance2D(w.x, w.z, w.moveTarget.x, w.moveTarget.z);
          if (d < 0.35) {
            w.task = 'idle';
            w.moveTarget = null;
            w.vx = 0;
            w.vz = 0;
            this.unitNavPaths.delete(w.id);
            this.hudDirty = true;
          } else {
            moving = true;
            this.moveFriendlyUnit(w, w.id, w.moveTarget.x, w.moveTarget.z, w.speed, dt, 'worker');
            const nav = this.unitNavPaths.get(w.id);
            if (nav && nav.stallTime > 1.25) {
              w.task = 'idle';
              w.moveTarget = null;
              w.vx = 0;
              w.vz = 0;
              moving = false;
              this.unitNavPaths.delete(w.id);
              this.hudDirty = true;
            }
          }
        }
      } else if (w.task === 'moving_to_node') {
        let node = this.resourceNodes.find((n) => n.id === w.targetNodeId && n.remaining > 0) ?? null;
        if (!node && w.targetResourceType) {
          node = findNearestNode(w.x, w.z, this.resourceNodes, w.targetResourceType);
          w.targetNodeId = node?.id ?? null;
          this.unitNavPaths.delete(w.id);
        }
        if (!node) {
          w.task = 'idle';
          w.targetNodeId = null;
          w.vx = 0;
          w.vz = 0;
          this.unitNavPaths.delete(w.id);
          this.hudDirty = true;
        } else {
          const d = distance2D(w.x, w.z, node.x, node.z);
          if (d <= 1.45) {
            w.task = 'gathering';
            w.gatherTimer = 0;
            w.vx = 0;
            w.vz = 0;
            w.facing = Math.atan2(node.x - w.x, node.z - w.z);
            this.unitNavPaths.delete(w.id);
          } else {
            moving = true;
            this.moveFriendlyUnit(w, w.id, node.x, node.z, w.speed, dt, 'worker');
          }
        }
      } else if (w.task === 'gathering') {
        const node = this.resourceNodes.find((n) => n.id === w.targetNodeId && n.remaining > 0) ?? null;
        w.vx = 0;
        w.vz = 0;
        if (!node) {
          w.gatherTimer = 0;
          w.targetNodeId = null;
          w.task = w.targetResourceType ? 'moving_to_node' : 'idle';
          this.unitNavPaths.delete(w.id);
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
              w.targetNodeId = null;
            }
            const drop = findNearestDropoff(w.x, w.z, this.buildings);
            w.targetDropoffId = drop?.id ?? null;
            w.task = drop ? 'returning' : 'idle';
            this.unitNavPaths.delete(w.id);
            this.hudDirty = true;
          }
        }
      } else if (w.task === 'returning') {
        if (!w.carryType || w.carryAmount <= 0) {
          w.carryType = null;
          w.carryAmount = 0;
          w.vx = 0;
          w.vz = 0;
          w.task = w.targetResourceType ? 'moving_to_node' : 'idle';
          this.unitNavPaths.delete(w.id);
          this.hudDirty = true;
        } else {
          let drop = this.buildings.find((b) => b.id === w.targetDropoffId && b.hp > 0 && BUILDING_DEFS[b.kind].isDropoff) ?? null;
          if (!drop) {
            drop = findNearestDropoff(w.x, w.z, this.buildings);
            w.targetDropoffId = drop?.id ?? null;
            this.unitNavPaths.delete(w.id);
          }
          if (!drop) {
            w.task = 'idle';
            w.vx = 0;
            w.vz = 0;
          } else {
            const arrivalDist = drop.footprint === 2 ? 2.55 : 1.65;
            const d = distance2D(w.x, w.z, drop.x, drop.z);
            const edgeDist = distanceToBuildingEdge(w.x, w.z, drop);
            if (d <= arrivalDist || edgeDist <= 0.85) {
              this.resources = addResources(this.resources, w.carryType, w.carryAmount);
              this.stats.resourcesGathered += w.carryAmount;
              soundSynth.playGather();
              w.carryType = null;
              w.carryAmount = 0;
              w.vx = 0;
              w.vz = 0;
              w.task = w.targetResourceType ? 'moving_to_node' : 'idle';
              this.unitNavPaths.delete(w.id);
              this.hudDirty = true;
            } else {
              moving = true;
              this.moveFriendlyUnit(w, w.id, drop.x, drop.z, w.speed * 0.92, dt, 'worker', drop.id);
            }
          }
        }
      } else {
        w.vx = 0;
        w.vz = 0;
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

  /**
   * Obstacle-aware movement for friendly workers and students using cached grid A*.
   * Routes around ordinary solid buildings (castle, tower, barracks, storage, outpost)
   * while intentionally treating walls as non-blocking for friendly units.
   */
  private moveFriendlyUnit(
    actor: { x: number; z: number; vx: number; vz: number; facing: number },
    unitId: string,
    goalX: number,
    goalZ: number,
    speed: number,
    dt: number,
    kind: 'worker' | 'soldier',
    ignoreGoalBuildingId?: string,
    options?: { targetEnemyId?: string | null; anchorEnemyX?: number; anchorEnemyZ?: number },
  ): void {
    const unitRadius = 0.36;
    const goalDist = distance2D(actor.x, actor.z, goalX, goalZ);
    if (goalDist < 0.01) {
      actor.vx = 0;
      actor.vz = 0;
      return;
    }

    const targetEnemyId = options?.targetEnemyId ?? null;
    const anchorEnemyX = options?.anchorEnemyX ?? goalX;
    const anchorEnemyZ = options?.anchorEnemyZ ?? goalZ;

    let nav = this.unitNavPaths.get(unitId);
    const goalMoved =
      !nav ||
      nav.targetEnemyId !== targetEnemyId ||
      distance2D(nav.goalX, nav.goalZ, goalX, goalZ) > 0.65;
    if (!nav || nav.navVersion !== this.navVersion || goalMoved) {
      const waypoints = findFriendlyPath(actor.x, actor.z, goalX, goalZ, this.buildings, {
        clearance: 0.34,
        ignoreGoalBuildingId,
      });
      nav = {
        goalX,
        goalZ,
        navVersion: this.navVersion,
        waypoints,
        lastGoalDist: goalDist,
        stallTime: 0,
        targetEnemyId,
        anchorEnemyX,
        anchorEnemyZ,
      };
      this.unitNavPaths.set(unitId, nav);
    } else {
      nav.anchorEnemyX = anchorEnemyX;
      nav.anchorEnemyZ = anchorEnemyZ;
    }

    // Drop reached intermediate waypoints
    while (nav.waypoints.length > 1) {
      const wp = nav.waypoints[0]!;
      if (distance2D(actor.x, actor.z, wp.x, wp.z) <= 0.42) {
        nav.waypoints.shift();
      } else {
        break;
      }
    }

    // Collapse directly onto goal only with extra clearance strictly above unitRadius
    if (
      nav.waypoints.length > 1 &&
      hasClearFriendlyLine(actor.x, actor.z, goalX, goalZ, this.buildings, 0.42, ignoreGoalBuildingId)
    ) {
      nav.waypoints = [{ x: goalX, z: goalZ }];
    }

    const activeTarget = nav.waypoints[0] ?? { x: goalX, z: goalZ };
    const dx = activeTarget.x - actor.x;
    const dz = activeTarget.z - actor.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.01) {
      actor.vx = 0;
      actor.vz = 0;
      return;
    }

    const headingX = dx / dist;
    const headingZ = dz / dist;
    let dirX = headingX;
    let dirZ = headingZ;

    // Sidestepping separation prevents stacking without reversing a unit away from its destination
    let sepX = 0;
    let sepZ = 0;
    const sepRange = 0.72;
    const sepScale = kind === 'soldier' && !targetEnemyId ? Math.min(1, goalDist / 0.85) : 1;
    if (sepScale > 0.05) {
      const addSeparation = (otherId: string, ox: number, oz: number) => {
        const sx = actor.x - ox;
        const sz = actor.z - oz;
        const sd = Math.hypot(sx, sz);
        if (sd > 0.001 && sd < sepRange) {
          const push = ((sepRange - sd) / sepRange) * 0.42 * sepScale;
          const nx = sx / sd;
          const nz = sz / sd;
          const dot = nx * headingX + nz * headingZ;
          if (dot < -0.55) {
            // Nearly head-on blocker: steer laterally using a deterministic tie-breaker instead of reversing
            const side = unitId < otherId ? 1 : -1;
            sepX += -headingZ * side * push;
            sepZ += headingX * side * push;
          } else {
            sepX += nx * push;
            sepZ += nz * push;
          }
        }
      };

      for (const w2 of this.workers) {
        if (kind === 'worker' && w2.id === unitId) continue;
        if (w2.task === 'gathering') continue;
        addSeparation(w2.id, w2.x, w2.z);
      }
      for (const s2 of this.soldiers) {
        if (s2.hp <= 0 || (kind === 'soldier' && s2.id === unitId)) continue;
        addSeparation(s2.id, s2.x, s2.z);
      }
    }

    if (sepX !== 0 || sepZ !== 0) {
      // Remove excessive backward component so separation never stalls or reverses a unit
      const sepDot = sepX * headingX + sepZ * headingZ;
      if (sepDot < -0.15) {
        const excess = sepDot + 0.15;
        sepX -= headingX * excess;
        sepZ -= headingZ * excess;
      }
      const sepLen = Math.hypot(sepX, sepZ);
      if (sepLen > 0.55) {
        sepX = (sepX / sepLen) * 0.55;
        sepZ = (sepZ / sepLen) * 0.55;
      }
      dirX += sepX;
      dirZ += sepZ;
      const len = Math.hypot(dirX, dirZ) || 1;
      dirX /= len;
      dirZ /= len;
    }

    const step = Math.min(dist, speed * dt);
    const rawNx = THREE.MathUtils.clamp(actor.x + dirX * step, -26.8, 26.8);
    const rawNz = THREE.MathUtils.clamp(actor.z + dirZ * step, -26.8, 26.8);
    const resolved = resolveNonWallBuildingPush(rawNx, rawNz, unitRadius, this.buildings, ignoreGoalBuildingId);

    const movedX = resolved.x - actor.x;
    const movedZ = resolved.z - actor.z;
    const movedDist = Math.hypot(movedX, movedZ);
    actor.x = resolved.x;
    actor.z = resolved.z;
    if (dt > 0) {
      actor.vx = movedX / dt;
      actor.vz = movedZ / dt;
    }
    if (movedDist > 0.012) {
      actor.facing = Math.atan2(movedX, movedZ);
    }

    const newGoalDist = distance2D(actor.x, actor.z, goalX, goalZ);
    if (newGoalDist < nav.lastGoalDist - 0.02) {
      nav.lastGoalDist = newGoalDist;
      nav.stallTime = 0;
    } else {
      nav.stallTime += dt;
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
            this.disposeSoldierVisual(visual.inst);
            this.soldierMeshes.delete(s.id);
          }
          if (this.selected?.kind === 'soldier' && this.selected.id === s.id) {
            this.selected = null;
          }
          this.unitNavPaths.delete(s.id);
          this.soldiers.splice(i, 1);
          this.hudDirty = true;
        }
        continue;
      }

      s.attackTimer = Math.max(0, s.attackTimer - dt);

      // Clear stale explicit attack target if that enemy has died
      if (s.order === 'attack_enemy' && s.targetEnemyId) {
        const stillAlive = this.enemies.some((e) => e.id === s.targetEnemyId && e.hp > 0);
        if (!stillAlive) {
          s.targetEnemyId = null;
          s.order = 'defend';
          this.unitNavPaths.delete(s.id);
        }
      }

      // Commit move order arrival BEFORE selectSoldierTarget runs so assisted detection
      // cannot oscillate across the arrival radius against an active moveTarget
      if (s.order === 'move' && s.moveTarget) {
        const distToMove = distance2D(s.x, s.z, s.moveTarget.x, s.moveTarget.z);
        const existingNav = this.unitNavPaths.get(s.id);
        const crowdedArrival =
          existingNav &&
          !existingNav.targetEnemyId &&
          existingNav.stallTime >= 0.45 &&
          distToMove <= 1.05;
        if (distToMove <= SOLDIER_MOVE_ARRIVAL_DIST || crowdedArrival) {
          if (crowdedArrival) {
            s.defendPos = { x: s.x, z: s.z };
          }
          s.order = 'defend';
          s.moveTarget = null;
          s.vx = 0;
          s.vz = 0;
          this.unitNavPaths.delete(s.id);
        }
      }

      const wasAttacking = s.animState === 'attack';
      const decision = selectSoldierTarget(s, this.enemies, { isAttacking: wasAttacking });
      if (s.behaviorMode === 'assisted' && s.order !== 'attack_enemy') {
        s.targetEnemyId = decision.targetEnemy?.id ?? null;
      }

      let nextAnim: SoldierData['animState'] = 'idle';

      if (decision.moveTo) {
        if (decision.targetEnemy) {
          // Approach a cached standoff firing position inside attackRange rather than
          // chasing a moving enemy's exact center coordinates every frame
          const enemy = decision.targetEnemy;
          const existingNav = this.unitNavPaths.get(s.id);
          const canReuseStandPos =
            existingNav &&
            existingNav.navVersion === this.navVersion &&
            existingNav.targetEnemyId === enemy.id &&
            (distance2D(existingNav.goalX, existingNav.goalZ, enemy.x, enemy.z) <=
              s.attackRange - 0.15 ||
              distance2D(existingNav.anchorEnemyX, existingNav.anchorEnemyZ, enemy.x, enemy.z) <
                0.65);
          const moveGoal = canReuseStandPos
            ? { x: existingNav.goalX, z: existingNav.goalZ }
            : computeAttackApproachPoint(s.x, s.z, enemy.x, enemy.z, s.attackRange, this.buildings);

          nextAnim = 'move';
          this.moveFriendlyUnit(s, s.id, moveGoal.x, moveGoal.z, s.speed, dt, 'soldier', undefined, {
            targetEnemyId: enemy.id,
            anchorEnemyX: enemy.x,
            anchorEnemyZ: enemy.z,
          });
        } else {
          const d = distance2D(s.x, s.z, decision.moveTo.x, decision.moveTo.z);
          if (d > SOLDIER_MOVE_ARRIVAL_DIST) {
            nextAnim = 'move';
            this.moveFriendlyUnit(
              s,
              s.id,
              decision.moveTo.x,
              decision.moveTo.z,
              s.speed,
              dt,
              'soldier',
            );
          } else {
            if (s.order === 'move' || s.order === 'attack_location') {
              s.order = 'defend';
              s.moveTarget = null;
            }
            s.vx = 0;
            s.vz = 0;
            this.unitNavPaths.delete(s.id);
          }
        }
      } else if (decision.shouldAttack && decision.targetEnemy) {
        nextAnim = 'attack';
        s.vx = 0;
        s.vz = 0;
        this.unitNavPaths.delete(s.id);
        s.facing = Math.atan2(decision.targetEnemy.x - s.x, decision.targetEnemy.z - s.z);
        if (s.attackTimer <= 0) {
          s.attackTimer = s.attackCooldown;
          this.damageEnemy(decision.targetEnemy, s.attackDamage);
          soundSynth.playAttack();
        }
      } else {
        if (s.order === 'attack_location' && s.moveTarget) {
          s.order = 'defend';
          s.moveTarget = null;
        }
        s.vx = 0;
        s.vz = 0;
        this.unitNavPaths.delete(s.id);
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
      this.invalidateNavigation();
      this.redirectWorkersAfterDropoffRemoved(building.id);
      if (this.selected?.kind === 'building' && this.selected.id === building.id) {
        this.selected = null;
        this.selectionRing.visible = false;
      }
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
