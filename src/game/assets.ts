import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { EnemyVariant, GlbModelStatus, SoldierModelId } from './types';
import { CURRENT_RECRUIT_MODEL_ID, getModelUrl, getStudentVariant } from './studentRegistry';

export interface ProceduralTextures {
  grassMap: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  stoneMap: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  shadowDisc: THREE.CanvasTexture;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  // 1. Meadow grass + subtle mottled turf
  const [gCanvas, gCtx] = makeCanvas(256);
  const [gbCanvas, gbCtx] = makeCanvas(256);
  gCtx.fillStyle = '#4f7a44';
  gCtx.fillRect(0, 0, 256, 256);
  gbCtx.fillStyle = '#808080';
  gbCtx.fillRect(0, 0, 256, 256);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 1600; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 2 + rand() * 7;
    const shade = rand();
    gCtx.fillStyle =
      shade < 0.35 ? 'rgba(65, 102, 54, 0.35)' : shade < 0.7 ? 'rgba(95, 140, 74, 0.28)' : 'rgba(122, 152, 82, 0.18)';
    gCtx.beginPath();
    gCtx.arc(x, y, r, 0, Math.PI * 2);
    gCtx.fill();

    const gVal = Math.floor(110 + shade * 45);
    gbCtx.fillStyle = `rgb(${gVal},${gVal},${gVal})`;
    gbCtx.fillRect(x, y, 2, 3);
  }

  const grassMap = new THREE.CanvasTexture(gCanvas);
  grassMap.colorSpace = THREE.SRGBColorSpace;
  grassMap.wrapS = grassMap.wrapT = THREE.RepeatWrapping;
  grassMap.repeat.set(16, 16);
  grassMap.anisotropy = maxAnisotropy;

  const grassBump = new THREE.CanvasTexture(gbCanvas);
  grassBump.wrapS = grassBump.wrapT = THREE.RepeatWrapping;
  grassBump.repeat.set(16, 16);

  // 2. Ashlar stone masonry
  const [sCanvas, sCtx] = makeCanvas(256);
  const [sbCanvas, sbCtx] = makeCanvas(256);
  sCtx.fillStyle = '#7e8389';
  sCtx.fillRect(0, 0, 256, 256);
  sbCtx.fillStyle = '#404040';
  sbCtx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 4;
  const rowH = 256 / rows;
  const colW = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset;
      const by = r * rowH;
      const tone = 115 + Math.floor(rand() * 32);
      sCtx.fillStyle = `rgb(${tone},${tone + 2},${tone + 6})`;
      sCtx.fillRect(bx + 2, by + 2, colW - 4, rowH - 4);
      const bTone = 175 + Math.floor(rand() * 55);
      sbCtx.fillStyle = `rgb(${bTone},${bTone},${bTone})`;
      sbCtx.fillRect(bx + 3, by + 3, colW - 6, rowH - 6);
    }
  }

  const stoneMap = new THREE.CanvasTexture(sCanvas);
  stoneMap.colorSpace = THREE.SRGBColorSpace;
  stoneMap.wrapS = stoneMap.wrapT = THREE.RepeatWrapping;
  stoneMap.anisotropy = maxAnisotropy;

  const stoneBump = new THREE.CanvasTexture(sbCanvas);
  stoneBump.wrapS = stoneBump.wrapT = THREE.RepeatWrapping;

  // 3. Timber planks
  const [wCanvas, wCtx] = makeCanvas(256);
  const [wbCanvas, wbCtx] = makeCanvas(256);
  wCtx.fillStyle = '#7b5333';
  wCtx.fillRect(0, 0, 256, 256);
  wbCtx.fillStyle = '#707070';
  wbCtx.fillRect(0, 0, 256, 256);
  for (let p = 0; p < 8; p++) {
    const y = p * 32;
    const tone = Math.floor(rand() * 18);
    wCtx.fillStyle = `rgb(${116 + tone},${78 + tone},${47 + Math.floor(tone * 0.6)})`;
    wCtx.fillRect(0, y + 1, 256, 30);
    wCtx.fillStyle = 'rgba(40, 24, 12, 0.35)';
    wCtx.fillRect(0, y, 256, 2);

    wbCtx.fillStyle = '#c8c8c8';
    wbCtx.fillRect(0, y + 2, 256, 28);
    for (let g = 0; g < 6; g++) {
      const gy = y + 4 + rand() * 22;
      wCtx.fillStyle = 'rgba(56, 32, 16, 0.16)';
      wCtx.fillRect(0, gy, 256, 1.5);
    }
  }

  const woodMap = new THREE.CanvasTexture(wCanvas);
  woodMap.colorSpace = THREE.SRGBColorSpace;
  woodMap.wrapS = woodMap.wrapT = THREE.RepeatWrapping;
  woodMap.anisotropy = maxAnisotropy;

  const woodBump = new THREE.CanvasTexture(wbCanvas);
  woodBump.wrapS = woodBump.wrapT = THREE.RepeatWrapping;

  // 4. Radial contact shadow disc
  const [shCanvas, shCtx] = makeCanvas(128);
  const grad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(10, 16, 12, 0.55)');
  grad.addColorStop(0.65, 'rgba(10, 16, 12, 0.22)');
  grad.addColorStop(1, 'rgba(10, 16, 12, 0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const shadowDisc = new THREE.CanvasTexture(shCanvas);

  return { grassMap, grassBump, stoneMap, stoneBump, woodMap, woodBump, shadowDisc };
}

export interface MaterialBank {
  wood: THREE.MeshStandardMaterial;
  woodDark: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  stoneDark: THREE.MeshStandardMaterial;
  roofRed: THREE.MeshStandardMaterial;
  roofBlue: THREE.MeshStandardMaterial;
  roofSlate: THREE.MeshStandardMaterial;
  iron: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  bannerBlue: THREE.MeshStandardMaterial;
  bannerCrimson: THREE.MeshStandardMaterial;
  foliageA: THREE.MeshStandardMaterial;
  foliageB: THREE.MeshStandardMaterial;
  trunk: THREE.MeshStandardMaterial;
  clothBlue: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  shadowDiscMat: THREE.MeshBasicMaterial;
}

export function createMaterialBank(tex: ProceduralTextures): MaterialBank {
  return {
    wood: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.woodMap,
      bumpMap: tex.woodBump,
      bumpScale: 0.04,
      roughness: 0.82,
      metalness: 0.04,
    }),
    woodDark: new THREE.MeshStandardMaterial({
      color: 0x5c3e26,
      bumpMap: tex.woodBump,
      bumpScale: 0.04,
      roughness: 0.88,
      metalness: 0.05,
    }),
    stone: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.stoneMap,
      bumpMap: tex.stoneBump,
      bumpScale: 0.06,
      roughness: 0.85,
      metalness: 0.06,
    }),
    stoneDark: new THREE.MeshStandardMaterial({
      color: 0x565c63,
      bumpMap: tex.stoneBump,
      bumpScale: 0.06,
      roughness: 0.88,
      metalness: 0.1,
    }),
    roofRed: new THREE.MeshStandardMaterial({
      color: 0x9e3b2e,
      roughness: 0.72,
      metalness: 0.05,
    }),
    roofBlue: new THREE.MeshStandardMaterial({
      color: 0x2c4e75,
      roughness: 0.65,
      metalness: 0.08,
    }),
    roofSlate: new THREE.MeshStandardMaterial({
      color: 0x3b4859,
      roughness: 0.6,
      metalness: 0.15,
    }),
    iron: new THREE.MeshStandardMaterial({
      color: 0x8e99a6,
      roughness: 0.34,
      metalness: 0.82,
    }),
    gold: new THREE.MeshStandardMaterial({
      color: 0xe8b931,
      roughness: 0.24,
      metalness: 0.9,
    }),
    bannerBlue: new THREE.MeshStandardMaterial({
      color: 0x2a66b3,
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
    bannerCrimson: new THREE.MeshStandardMaterial({
      color: 0xa62626,
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
    foliageA: new THREE.MeshStandardMaterial({
      color: 0x386634,
      roughness: 0.9,
      metalness: 0.0,
    }),
    foliageB: new THREE.MeshStandardMaterial({
      color: 0x4b7f3e,
      roughness: 0.88,
      metalness: 0.0,
    }),
    trunk: new THREE.MeshStandardMaterial({
      color: 0x5d4129,
      roughness: 0.92,
      metalness: 0.0,
    }),
    clothBlue: new THREE.MeshStandardMaterial({
      color: 0x34679a,
      roughness: 0.8,
      metalness: 0.05,
    }),
    skin: new THREE.MeshStandardMaterial({
      color: 0xe6bfa0,
      roughness: 0.72,
      metalness: 0.0,
    }),
    shadowDiscMat: new THREE.MeshBasicMaterial({
      map: tex.shadowDisc,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    }),
  };
}

function enableShadows(group: THREE.Object3D): void {
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
}

function addContactShadow(group: THREE.Group, mat: THREE.Material, radius: number): void {
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.02;
  disc.castShadow = false;
  disc.receiveShadow = false;
  group.add(disc);
}

/**
 * Castle visual tiers:
 * Level 1: Small wooden castle (palisade base + timber keep + shingle roof + banner)
 * Level 2: Reinforced wooden/stone castle (stone base + reinforced timber walls + twin flank turrets)
 * Level 3: Larger fortified citadel (crenellated stone curtain + 4 corner towers + tall central spire + golden finial)
 */
export function createCastleMesh(level: 1 | 2 | 3, mats: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  g.name = `castle_lv_${level}`;
  addContactShadow(g, mats.shadowDiscMat, 2.7);

  if (level === 1) {
    // Timber foundation plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.35, 3.4), mats.stoneDark);
    plinth.position.y = 0.175;
    g.add(plinth);

    // Timber courtyard walls
    const lowerHall = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 2.6), mats.wood);
    lowerHall.position.y = 1.05;
    g.add(lowerHall);

    // 4 Corner palisade posts
    const corners = [
      [-1.35, -1.35],
      [1.35, -1.35],
      [-1.35, 1.35],
      [1.35, 1.35],
    ];
    for (const [cx, cz] of corners) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 2.1, 8), mats.woodDark);
      post.position.set(cx, 1.2, cz);
      g.add(post);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.4, 8), mats.roofRed);
      cap.position.set(cx, 2.45, cz);
      g.add(cap);
    }

    // Central wooden keep tower
    const keep = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.3, 1.45), mats.wood);
    keep.position.y = 2.3;
    g.add(keep);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.3, 1.1, 4), mats.roofRed);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 3.5;
    g.add(roof);

    // Gatehouse arch
    const gate = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.95, 0.25), mats.woodDark);
    gate.position.set(0, 0.82, 1.35);
    g.add(gate);

    // Banner pole + flag
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 6), mats.iron);
    pole.position.set(0, 4.45, 0);
    g.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 0.36), mats.bannerBlue);
    flag.position.set(0.35, 4.75, 0);
    g.add(flag);
  } else if (level === 2) {
    // Stone masonry base
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.65, 3.6), mats.stone);
    plinth.position.y = 0.325;
    g.add(plinth);

    // Reinforced timber & stone keep body
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.65, 2.8), mats.wood);
    body.position.y = 1.45;
    g.add(body);

    // Corner stone-and-timber bastions
    const corners = [
      [-1.45, -1.45],
      [1.45, -1.45],
      [-1.45, 1.45],
      [1.45, 1.45],
    ];
    for (const [cx, cz] of corners) {
      const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 2.7, 10), mats.stone);
      turret.position.set(cx, 1.35, cz);
      g.add(turret);
      const tRoof = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.72, 10), mats.roofBlue);
      tRoof.position.set(cx, 3.05, cz);
      g.add(tRoof);
    }

    // Upper central keep + iron bracing
    const upperKeep = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.45, 1.75), mats.stone);
    upperKeep.position.y = 2.95;
    g.add(upperKeep);

    const upperRoof = new THREE.Mesh(new THREE.ConeGeometry(1.55, 1.35, 4), mats.roofBlue);
    upperRoof.rotation.y = Math.PI / 4;
    upperRoof.position.y = 4.35;
    g.add(upperRoof);

    // Iron-reinforced gatehouse
    const gateFrame = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.25, 0.35), mats.stoneDark);
    gateFrame.position.set(0, 0.95, 1.48);
    g.add(gateFrame);
    const gateDoor = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.95, 0.4), mats.iron);
    gateDoor.position.set(0, 0.85, 1.49);
    g.add(gateDoor);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 6), mats.iron);
    pole.position.set(0, 5.4, 0);
    g.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.44), mats.bannerBlue);
    flag.position.set(0.45, 5.78, 0);
    g.add(flag);
  } else {
    // Level 3: Fortified Citadel
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.75, 3.85), mats.stoneDark);
    plinth.position.y = 0.375;
    g.add(plinth);

    const curtain = new THREE.Mesh(new THREE.BoxGeometry(3.25, 2.0, 3.25), mats.stone);
    curtain.position.y = 1.65;
    g.add(curtain);

    // 4 heavy fortified corner towers
    const corners = [
      [-1.6, -1.6],
      [1.6, -1.6],
      [-1.6, 1.6],
      [1.6, 1.6],
    ];
    for (const [cx, cz] of corners) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 3.3, 12), mats.stone);
      tower.position.set(cx, 1.65, cz);
      g.add(tower);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.45, 0.25, 12), mats.stoneDark);
      collar.position.set(cx, 3.28, cz);
      g.add(collar);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.95, 12), mats.roofSlate);
      spire.position.set(cx, 3.85, cz);
      g.add(spire);
    }

    // Central citadel spire
    const central = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.9, 2.05), mats.stone);
    central.position.y = 3.5;
    g.add(central);

    const crown = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.26, 2.22), mats.stoneDark);
    crown.position.y = 4.45;
    g.add(crown);

    const grandRoof = new THREE.Mesh(new THREE.ConeGeometry(1.8, 1.7, 4), mats.roofBlue);
    grandRoof.rotation.y = Math.PI / 4;
    grandRoof.position.y = 5.4;
    g.add(grandRoof);

    // Golden finial + royal banners
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), mats.gold);
    finial.position.y = 6.35;
    g.add(finial);

    const gatehouse = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.55, 0.48), mats.stoneDark);
    gatehouse.position.set(0, 1.15, 1.7);
    g.add(gatehouse);
    const portcullis = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.15, 0.52), mats.iron);
    portcullis.position.set(0, 0.98, 1.72);
    g.add(portcullis);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 6), mats.gold);
    pole.position.set(0, 6.8, 0);
    g.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.52), mats.bannerBlue);
    flag.position.set(0.52, 7.12, 0);
    g.add(flag);
  }

  enableShadows(g);
  return g;
}

export function createWallMesh(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, mats.shadowDiscMat, 1.1);

  const footing = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.42, 1.94), mats.stone);
  footing.position.y = 0.21;
  g.add(footing);

  const wallBody = new THREE.Mesh(new THREE.BoxGeometry(1.84, 1.25, 1.1), mats.wood);
  wallBody.position.y = 1.02;
  g.add(wallBody);

  // Rampart walkway
  const walkway = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 1.28), mats.woodDark);
  walkway.position.y = 1.7;
  g.add(walkway);

  // Palisade stakes / crenellations along top
  for (let i = -2; i <= 2; i++) {
    const stake = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 0.26), mats.stoneDark);
    stake.position.set(i * 0.36, 1.95, 0.42);
    g.add(stake);
  }

  // Iron reinforcing band
  const band = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.14, 1.14), mats.iron);
  band.position.y = 0.95;
  g.add(band);

  enableShadows(g);
  return g;
}

export function createTowerMesh(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, mats.shadowDiscMat, 1.15);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.92, 0.65, 8), mats.stone);
  base.position.y = 0.325;
  g.add(base);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 2.1, 8), mats.stone);
  shaft.position.y = 1.7;
  g.add(shaft);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.25, 1.55), mats.woodDark);
  deck.position.y = 2.82;
  g.add(deck);

  // 4 corner roof posts
  for (const [px, pz] of [
    [-0.58, -0.58],
    [0.58, -0.58],
    [-0.58, 0.58],
    [0.58, 0.58],
  ]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.85, 6), mats.wood);
    post.position.set(px, 3.35, pz);
    g.add(post);
  }

  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.18, 0.95, 4), mats.roofBlue);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 4.22;
  g.add(roof);

  enableShadows(g);
  return g;
}

export function createBarracksMesh(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, mats.shadowDiscMat, 2.25);

  const slab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.3, 3.2), mats.stone);
  slab.position.y = 0.15;
  g.add(slab);

  const hall = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.5, 2.4), mats.wood);
  hall.position.y = 1.05;
  g.add(hall);

  // Pitched prism roof built with scaled 4-sided cylinder/extrude look
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.35, 1.2, 4), mats.roofRed);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.05, 1, 0.88);
  roof.position.y = 2.4;
  g.add(roof);

  // Front double doors + iron shield emblem
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.1, 0.2), mats.woodDark);
  door.position.set(0, 0.85, 1.24);
  g.add(door);

  const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.1, 10), mats.iron);
  shield.rotation.x = Math.PI / 2;
  shield.position.set(0, 1.52, 1.28);
  g.add(shield);

  // Yard banner
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 6), mats.woodDark);
  pole.position.set(1.32, 1.2, 1.32);
  g.add(pole);
  const pennant = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.35), mats.bannerBlue);
  pennant.position.set(1.62, 2.05, 1.32);
  g.add(pennant);

  enableShadows(g);
  return g;
}

export function createStorageMesh(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, mats.shadowDiscMat, 1.1);

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.22, 1.72), mats.stoneDark);
  base.position.y = 0.11;
  g.add(base);

  const shed = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.05, 1.26), mats.wood);
  shed.position.set(0, 0.74, -0.1);
  g.add(shed);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.18, 0.72, 4), mats.roofSlate);
  roof.rotation.y = Math.PI / 4;
  roof.position.set(0, 1.62, -0.1);
  g.add(roof);

  // Stacked crates & barrel outside
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.44), mats.woodDark);
  crate.position.set(-0.4, 0.44, 0.62);
  g.add(crate);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.48, 10), mats.wood);
  barrel.position.set(0.32, 0.46, 0.62);
  g.add(barrel);

  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.08, 10), mats.iron);
  band.position.set(0.32, 0.5, 0.62);
  g.add(band);

  enableShadows(g);
  return g;
}

export function createOutpostMesh(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, mats.shadowDiscMat, 1.15);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.4, 1.75), mats.stone);
  plinth.position.y = 0.2;
  g.add(plinth);

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.35, 1.36), mats.wood);
  body.position.y = 1.07;
  g.add(body);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.75, 4), mats.roofRed);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 2.12;
  g.add(roof);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 6), mats.iron);
  pole.position.set(0, 2.85, 0);
  g.add(pole);

  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.3), mats.bannerBlue);
  flag.position.set(0.28, 3.1, 0);
  g.add(flag);

  enableShadows(g);
  return g;
}

export function createBuildingMesh(kind: string, level: 1 | 2 | 3, mats: MaterialBank): THREE.Group {
  switch (kind) {
    case 'castle':
      return createCastleMesh(level, mats);
    case 'wall':
      return createWallMesh(mats);
    case 'tower':
      return createTowerMesh(mats);
    case 'barracks':
      return createBarracksMesh(mats);
    case 'storage':
      return createStorageMesh(mats);
    case 'outpost':
      return createOutpostMesh(mats);
    default:
      return createWallMesh(mats);
  }
}

export function createResourceNodeMesh(type: 'wood' | 'iron' | 'gold', mats: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, mats.shadowDiscMat, 0.95);

  if (type === 'wood') {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.25, 7), mats.trunk);
    trunk.position.y = 0.625;
    g.add(trunk);

    const crown1 = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.25, 7), mats.foliageA);
    crown1.position.y = 1.5;
    g.add(crown1);

    const crown2 = new THREE.Mesh(new THREE.ConeGeometry(0.68, 1.05, 7), mats.foliageB);
    crown2.position.y = 2.15;
    g.add(crown2);

    const crown3 = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.78, 7), mats.foliageA);
    crown3.position.y = 2.68;
    g.add(crown3);
  } else {
    const rockBase = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), mats.stoneDark);
    rockBase.scale.set(1.15, 0.72, 1.05);
    rockBase.position.y = 0.42;
    g.add(rockBase);

    const rockSide = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 0), mats.stone);
    rockSide.position.set(0.45, 0.34, 0.22);
    g.add(rockSide);

    const oreMat = type === 'gold' ? mats.gold : mats.iron;
    const offsets = [
      [-0.22, 0.72, 0.16],
      [0.24, 0.64, -0.2],
      [0.0, 0.85, -0.05],
    ];
    for (const [ox, oy, oz] of offsets) {
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), oreMat);
      crystal.position.set(ox, oy, oz);
      crystal.rotation.set(ox * 1.4, oy, oz * 1.8);
      g.add(crystal);
    }
  }

  enableShadows(g);
  return g;
}

export function createWorkerMesh(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, mats.shadowDiscMat, 0.55);

  const bodyRoot = new THREE.Group();
  bodyRoot.name = 'bodyRoot';
  g.add(bodyRoot);

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.14), mats.woodDark);
  leftLeg.position.set(-0.1, 0.21, 0);
  leftLeg.name = 'leftLeg';
  bodyRoot.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.14), mats.woodDark);
  rightLeg.position.set(0.1, 0.21, 0);
  rightLeg.name = 'rightLeg';
  bodyRoot.add(rightLeg);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.5, 0.26), mats.clothBlue);
  torso.position.y = 0.68;
  bodyRoot.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), mats.skin);
  head.position.y = 1.1;
  bodyRoot.add(head);

  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.18, 8), mats.wood);
  hat.position.y = 1.26;
  bodyRoot.add(hat);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.24, 0.84, 0);
  rightArm.name = 'rightArm';
  const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.36, 0.12), mats.skin);
  armMesh.position.y = -0.14;
  rightArm.add(armMesh);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 6), mats.woodDark);
  handle.rotation.x = Math.PI / 2;
  handle.position.set(0, -0.28, 0.2);
  rightArm.add(handle);
  const pickHead = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.08), mats.iron);
  pickHead.position.set(0, -0.28, 0.44);
  rightArm.add(pickHead);
  bodyRoot.add(rightArm);

  // Carry bundle on back (shown only while carrying resources)
  const carryBundle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.2), mats.wood);
  carryBundle.position.set(0, 0.72, -0.22);
  carryBundle.name = 'carryBundle';
  carryBundle.visible = false;
  bodyRoot.add(carryBundle);

  enableShadows(g);
  return g;
}

export function createEnemyMesh(variant: EnemyVariant, mats: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  const scale = variant === 'breacher' ? 1.25 : variant === 'berserker' ? 0.96 : 1.05;
  addContactShadow(g, mats.shadowDiscMat, 0.62 * scale);

  const bodyRoot = new THREE.Group();
  bodyRoot.name = 'bodyRoot';
  bodyRoot.scale.setScalar(scale);
  g.add(bodyRoot);

  const armorMat = variant === 'breacher' ? mats.stoneDark : mats.bannerCrimson;

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.44, 0.16), mats.woodDark);
  leftLeg.position.set(-0.12, 0.22, 0);
  leftLeg.name = 'leftLeg';
  bodyRoot.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.44, 0.16), mats.woodDark);
  rightLeg.position.set(0.12, 0.22, 0);
  rightLeg.name = 'rightLeg';
  bodyRoot.add(rightLeg);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.56, 0.3), armorMat);
  torso.position.y = 0.72;
  bodyRoot.add(torso);

  const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.34, 8), mats.iron);
  helm.position.y = 1.18;
  bodyRoot.add(helm);

  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.32), mats.bannerCrimson);
  crest.position.y = 1.38;
  bodyRoot.add(crest);

  const weaponArm = new THREE.Group();
  weaponArm.position.set(0.28, 0.88, 0);
  weaponArm.name = 'weaponArm';
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 6), mats.woodDark);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.set(0, -0.1, 0.28);
  weaponArm.add(shaft);
  const blade = new THREE.Mesh(
    variant === 'breacher' ? new THREE.BoxGeometry(0.26, 0.26, 0.26) : new THREE.BoxGeometry(0.08, 0.28, 0.22),
    mats.iron,
  );
  blade.position.set(0, -0.05, 0.58);
  weaponArm.add(blade);
  bodyRoot.add(weaponArm);

  if (variant !== 'berserker') {
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.38), mats.stoneDark);
    shield.position.set(-0.28, 0.72, 0.14);
    bodyRoot.add(shield);
  }

  enableShadows(g);
  return g;
}

export function createFallbackSoldierMesh(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, mats.shadowDiscMat, 0.6);

  const bodyRoot = new THREE.Group();
  bodyRoot.name = 'bodyRoot';
  g.add(bodyRoot);

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.44, 0.15), mats.stoneDark);
  leftLeg.position.set(-0.11, 0.22, 0);
  leftLeg.name = 'leftLeg';
  bodyRoot.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.44, 0.15), mats.stoneDark);
  rightLeg.position.set(0.11, 0.22, 0);
  rightLeg.name = 'rightLeg';
  bodyRoot.add(rightLeg);

  const breastplate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.54, 0.28), mats.iron);
  breastplate.position.y = 0.72;
  bodyRoot.add(breastplate);

  const tabard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.3), mats.bannerBlue);
  tabard.position.y = 0.55;
  bodyRoot.add(tabard);

  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), mats.iron);
  helm.position.y = 1.18;
  bodyRoot.add(helm);

  const plume = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.28), mats.bannerBlue);
  plume.position.y = 1.38;
  bodyRoot.add(plume);

  const weaponArm = new THREE.Group();
  weaponArm.position.set(0.28, 0.85, 0);
  weaponArm.name = 'weaponArm';
  const spear = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.15, 6), mats.woodDark);
  spear.rotation.x = Math.PI / 2;
  spear.position.set(0, -0.05, 0.32);
  weaponArm.add(spear);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.26, 6), mats.iron);
  tip.rotation.x = Math.PI / 2;
  tip.position.set(0, -0.05, 0.92);
  weaponArm.add(tip);
  bodyRoot.add(weaponArm);

  enableShadows(g);
  return g;
}

export interface InstantiatedGlbSoldier {
  root: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  actions: {
    idle: THREE.AnimationAction | null;
    move: THREE.AnimationAction | null;
    attack: THREE.AnimationAction | null;
    death: THREE.AnimationAction | null;
  };
  currentAction: THREE.AnimationAction | null;
  isFallback: boolean;
}

interface CachedGlbAsset {
  modelId: SoldierModelId;
  fileName: string;
  gltf: GLTF;
  clipMap: {
    idle: THREE.AnimationClip | null;
    move: THREE.AnimationClip | null;
    attack: THREE.AnimationClip | null;
    death: THREE.AnimationClip | null;
  };
  availableClips: string[];
  targetScale: number;
}

const DEFAULT_PRELOAD_IDS: SoldierModelId[] = [CURRENT_RECRUIT_MODEL_ID, 'serika', 'airi'];

function findMatchingClip(clips: THREE.AnimationClip[], candidates: string[]): THREE.AnimationClip | null {
  for (const name of candidates) {
    const exact = clips.find((c) => c.name === name);
    if (exact) return exact;
  }
  for (const name of candidates) {
    const lower = name.toLowerCase();
    const partial = clips.find((c) => c.name.toLowerCase().includes(lower));
    if (partial) return partial;
  }
  return null;
}

export class GlbCharacterLibrary {
  private loader = new GLTFLoader();
  private cache = new Map<SoldierModelId, CachedGlbAsset>();
  private loadingPromises = new Map<SoldierModelId, Promise<CachedGlbAsset | null>>();
  private failed = new Set<SoldierModelId>();

  public async preloadAll(): Promise<void> {
    await Promise.all(DEFAULT_PRELOAD_IDS.map((id) => this.loadModel(id)));
  }

  public isLoaded(modelId: SoldierModelId): boolean {
    return this.cache.has(modelId);
  }

  public isLoading(modelId: SoldierModelId): boolean {
    return this.loadingPromises.has(modelId) && !this.cache.has(modelId) && !this.failed.has(modelId);
  }

  public hasFailed(modelId: SoldierModelId): boolean {
    return this.failed.has(modelId);
  }

  public async loadModel(modelId: SoldierModelId): Promise<CachedGlbAsset | null> {
    if (this.cache.has(modelId)) return this.cache.get(modelId)!;
    if (this.failed.has(modelId)) return null;
    if (this.loadingPromises.has(modelId)) return this.loadingPromises.get(modelId)!;

    const resolved = getStudentVariant(modelId);
    if (!resolved) {
      this.failed.add(modelId);
      return null;
    }

    const fileName = getModelUrl(resolved.variant.fileName);
    const promise = new Promise<CachedGlbAsset | null>((resolve) => {
      this.loader.load(
        fileName,
        (gltf) => {
          const clips = gltf.animations ?? [];
          const clipMap = {
            idle: findMatchingClip(clips, [
              'Normal_Idle',
              'Normal01_Idle',
              'Stand_Idle',
              'Idle',
              'Cafe_Idle',
              'Formation_Idle',
            ]),
            move: findMatchingClip(clips, ['Move_Ing', 'Walk', 'Cafe_Walk', 'Run']),
            attack: findMatchingClip(clips, [
              'Normal_Attack_Ing',
              'Normal01_Attack_Ing',
              'Stand_Attack_Ing',
              'Normal_Attack_Start',
              'Normal01_Attack_Start',
              'Exs',
              'Attack',
              'Cafe_Reaction',
            ]),
            death: findMatchingClip(clips, ['Vital_Death', 'Vital_Dying_Ing', 'Death']),
          };

          // Normalize material settings so Blue Archive models read crisply in outdoor lighting
          gltf.scene.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              mesh.castShadow = true;
              mesh.receiveShadow = true;
              mesh.frustumCulled = false;
              const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              for (const m of mats) {
                if (m && 'envMapIntensity' in m) {
                  (m as THREE.MeshStandardMaterial).envMapIntensity = 0.45;
                }
              }
            }
          });

          const asset: CachedGlbAsset = {
            modelId,
            fileName,
            gltf,
            clipMap,
            availableClips: clips.map((c) => c.name),
            targetScale: 1.45,
          };
          this.cache.set(modelId, asset);
          resolve(asset);
        },
        undefined,
        () => {
          this.failed.add(modelId);
          resolve(null);
        },
      );
    });

    this.loadingPromises.set(modelId, promise);
    return promise;
  }

  public instantiateSoldier(modelId: SoldierModelId, mats: MaterialBank): InstantiatedGlbSoldier {
    const cached = this.cache.get(modelId);
    if (!cached) {
      return {
        root: createFallbackSoldierMesh(mats),
        mixer: null,
        actions: { idle: null, move: null, attack: null, death: null },
        currentAction: null,
        isFallback: true,
      };
    }

    const root = new THREE.Group();
    addContactShadow(root, mats.shadowDiscMat, 0.62);

    const cloned = SkeletonUtils.clone(cached.gltf.scene);
    cloned.scale.setScalar(cached.targetScale);
    cloned.position.y = 0;

    // Blue Archive models face +Z by default when bone_root rotates -90 on X; keep consistent facing +Z
    root.add(cloned);

    const mixer = new THREE.AnimationMixer(cloned);
    const idleAction = cached.clipMap.idle ? mixer.clipAction(cached.clipMap.idle) : null;
    const moveAction = cached.clipMap.move ? mixer.clipAction(cached.clipMap.move) : null;
    const attackAction = cached.clipMap.attack ? mixer.clipAction(cached.clipMap.attack) : null;
    const deathAction = cached.clipMap.death ? mixer.clipAction(cached.clipMap.death) : null;

    if (deathAction) {
      deathAction.loop = THREE.LoopOnce;
      deathAction.clampWhenFinished = true;
    }

    if (idleAction) {
      idleAction.play();
    }

    return {
      root,
      mixer,
      actions: {
        idle: idleAction,
        move: moveAction,
        attack: attackAction,
        death: deathAction,
      },
      currentAction: idleAction,
      isFallback: false,
    };
  }

  public getStatuses(): GlbModelStatus[] {
    const trackedIds = new Set<SoldierModelId>([
      ...DEFAULT_PRELOAD_IDS,
      ...this.cache.keys(),
      ...this.failed.values(),
      ...this.loadingPromises.keys(),
    ]);
    return Array.from(trackedIds).map((id) => {
      const cached = this.cache.get(id);
      const resolved = getStudentVariant(id);
      if (!cached) {
        return {
          modelId: id,
          fileName: resolved ? getModelUrl(resolved.variant.fileName) : id,
          loaded: false,
          fallbackUsed: this.failed.has(id),
          availableClips: [],
          mappedClips: { idle: null, move: null, attack: null, death: null },
        };
      }
      return {
        modelId: id,
        fileName: cached.fileName,
        loaded: true,
        fallbackUsed: false,
        availableClips: cached.availableClips,
        mappedClips: {
          idle: cached.clipMap.idle?.name ?? null,
          move: cached.clipMap.move?.name ?? null,
          attack: cached.clipMap.attack?.name ?? null,
          death: cached.clipMap.death?.name ?? null,
        },
      };
    });
  }
}
