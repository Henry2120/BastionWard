import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { EnemyVariant, GlbModelStatus, SoldierModelId } from './types';
import { CURRENT_RECRUIT_MODEL_ID, getModelUrl, getStudentVariant } from './studentRegistry';

export interface ProceduralTextures {
  grassMap: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  grassRough: THREE.CanvasTexture;
  dirtMap: THREE.CanvasTexture;
  dirtBump: THREE.CanvasTexture;
  cobbleMap: THREE.CanvasTexture;
  cobbleBump: THREE.CanvasTexture;
  stoneMap: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  stoneDarkMap: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  woodDarkMap: THREE.CanvasTexture;
  plasterMap: THREE.CanvasTexture;
  plasterBump: THREE.CanvasTexture;
  roofRedMap: THREE.CanvasTexture;
  roofBlueMap: THREE.CanvasTexture;
  roofSlateMap: THREE.CanvasTexture;
  roofBump: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  shadowDisc: THREE.CanvasTexture;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function makeRng(initialSeed: number): () => number {
  let seed = initialSeed >>> 0 || 1;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createShingleTexture(
  baseHex: [number, number, number],
  seed: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size);
  const rand = makeRng(seed);
  ctx.fillStyle = `rgb(${Math.max(0, baseHex[0] - 28)},${Math.max(0, baseHex[1] - 28)},${Math.max(0, baseHex[2] - 28)})`;
  ctx.fillRect(0, 0, size, size);

  const rows = 10;
  const cols = 8;
  const rowH = size / rows;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (colW * 0.5);
    const y = r * rowH;
    for (let col = -1; col <= cols; col++) {
      const x = col * colW + off;
      const v = Math.floor((rand() - 0.5) * 28);
      const cr = Math.min(255, Math.max(0, baseHex[0] + v));
      const cg = Math.min(255, Math.max(0, baseHex[1] + v));
      const cb = Math.min(255, Math.max(0, baseHex[2] + v));
      const grad = ctx.createLinearGradient(0, y, 0, y + rowH);
      grad.addColorStop(0, `rgb(${Math.max(0, cr - 18)},${Math.max(0, cg - 18)},${Math.max(0, cb - 18)})`);
      grad.addColorStop(0.75, `rgb(${cr},${cg},${cb})`);
      grad.addColorStop(1, `rgb(${Math.min(255, cr + 14)},${Math.min(255, cg + 12)},${Math.min(255, cb + 10)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(x + 1, y + 1, colW - 2, rowH - 2);
      // Slight weathering streaks on individual shingles
      ctx.fillStyle = 'rgba(20, 24, 18, 0.14)';
      ctx.fillRect(x + 1, y + rowH - 3, colW - 2, 2);
      if (rand() < 0.18) {
        ctx.fillStyle = 'rgba(72, 92, 54, 0.16)';
        ctx.fillRect(x + 2, y + rowH * 0.55, colW * 0.6, rowH * 0.35);
      }
    }
  }
  return configureTexture(c, true, maxAnisotropy, 2, 2);
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  const rand = makeRng(1337);

  // 1. Rich layered meadow grass (512x512)
  const gSize = 512;
  const [gCanvas, gCtx] = makeCanvas(gSize);
  const [gbCanvas, gbCtx] = makeCanvas(gSize);
  const [grCanvas, grCtx] = makeCanvas(gSize);
  gCtx.fillStyle = '#4e7340';
  gCtx.fillRect(0, 0, gSize, gSize);
  gbCtx.fillStyle = '#7c7c7c';
  gbCtx.fillRect(0, 0, gSize, gSize);
  grCtx.fillStyle = '#e0e0e0';
  grCtx.fillRect(0, 0, gSize, gSize);

  // Broad organic turf patches (wrapped seamlessly around edges)
  for (let i = 0; i < 240; i++) {
    const x = rand() * gSize;
    const y = rand() * gSize;
    const r = 16 + rand() * 44;
    const t = rand();
    const color =
      t < 0.3
        ? 'rgba(60, 92, 48, 0.24)'
        : t < 0.62
          ? 'rgba(92, 126, 66, 0.22)'
          : t < 0.85
            ? 'rgba(118, 136, 74, 0.18)'
            : 'rgba(104, 92, 62, 0.12)';
    for (const ox of [-gSize, 0, gSize]) {
      for (const oy of [-gSize, 0, gSize]) {
        if (x + ox < -r || x + ox > gSize + r || y + oy < -r || y + oy > gSize + r) continue;
        gCtx.fillStyle = color;
        gCtx.beginPath();
        gCtx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        gCtx.fill();
      }
    }
  }
  // Fine individual grass blade flecks and soil micro-grain
  for (let i = 0; i < 7500; i++) {
    const x = rand() * gSize;
    const y = rand() * gSize;
    const h = 3 + rand() * 7;
    const dx = (rand() - 0.5) * 3.5;
    const shade = rand();
    gCtx.strokeStyle =
      shade < 0.35
        ? 'rgba(48, 76, 38, 0.48)'
        : shade < 0.72
          ? 'rgba(98, 138, 72, 0.42)'
          : 'rgba(138, 156, 86, 0.32)';
    gCtx.lineWidth = 1;
    gCtx.beginPath();
    gCtx.moveTo(x, y);
    gCtx.lineTo(x + dx, y - h);
    gCtx.stroke();

    const bv = Math.floor(96 + shade * 80);
    gbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    gbCtx.fillRect(x, y, 2, 3);

    const rv = Math.floor(208 + (1 - shade) * 36);
    grCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    grCtx.fillRect(x, y, 2, 2);
  }
  // Subtle occasional clover/pebble specks
  for (let i = 0; i < 180; i++) {
    const x = rand() * gSize;
    const y = rand() * gSize;
    gCtx.fillStyle = rand() < 0.75 ? 'rgba(66, 98, 52, 0.4)' : 'rgba(196, 190, 154, 0.28)';
    gCtx.fillRect(x, y, 2, 2);
  }

  const grassMap = configureTexture(gCanvas, true, maxAnisotropy, 18, 18);
  const grassBump = configureTexture(gbCanvas, false, maxAnisotropy, 18, 18);
  const grassRough = configureTexture(grCanvas, false, maxAnisotropy, 18, 18);

  // 2. Packed courtyard earth / approach road texture
  const [dCanvas, dCtx] = makeCanvas(256);
  const [dbCanvas, dbCtx] = makeCanvas(256);
  dCtx.fillStyle = '#8a7355';
  dCtx.fillRect(0, 0, 256, 256);
  dbCtx.fillStyle = '#808080';
  dbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 120; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 8 + rand() * 22;
    dCtx.fillStyle = rand() < 0.5 ? 'rgba(108, 88, 62, 0.25)' : 'rgba(154, 132, 98, 0.22)';
    dCtx.beginPath();
    dCtx.arc(x, y, r, 0, Math.PI * 2);
    dCtx.fill();
  }
  for (let i = 0; i < 1800; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const s = 1 + rand() * 2.5;
    const t = rand();
    dCtx.fillStyle =
      t < 0.4 ? 'rgba(72, 58, 42, 0.35)' : t < 0.8 ? 'rgba(164, 148, 122, 0.3)' : 'rgba(122, 126, 120, 0.45)';
    dCtx.fillRect(x, y, s, s);
    const bv = Math.floor(95 + t * 80);
    dbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    dbCtx.fillRect(x, y, s, s);
  }
  const dirtMap = configureTexture(dCanvas, true, maxAnisotropy, 3, 3);
  const dirtBump = configureTexture(dbCanvas, false, maxAnisotropy, 3, 3);

  // 3. Courtyard cobblestone pavement
  const [cbCanvas, cbCtx] = makeCanvas(256);
  const [cbbCanvas, cbbCtx] = makeCanvas(256);
  cbCtx.fillStyle = '#5a564e';
  cbCtx.fillRect(0, 0, 256, 256);
  cbbCtx.fillStyle = '#363636';
  cbbCtx.fillRect(0, 0, 256, 256);
  const cRows = 8;
  const cCols = 8;
  const cRH = 256 / cRows;
  const cCW = 256 / cCols;
  for (let r = 0; r < cRows; r++) {
    const off = (r % 2) * (cCW * 0.5);
    for (let col = -1; col <= cCols; col++) {
      const cx = col * cCW + off + (rand() - 0.5) * 2;
      const cy = r * cRH + (rand() - 0.5) * 2;
      const warm = Math.floor(rand() * 20);
      const base = 112 + Math.floor(rand() * 34);
      cbCtx.fillStyle = `rgb(${base + warm},${base + Math.floor(warm * 0.7)},${base - 4})`;
      cbCtx.beginPath();
      cbCtx.roundRect(cx + 2, cy + 2, cCW - 4, cRH - 4, 4);
      cbCtx.fill();
      if (rand() < 0.16) {
        cbCtx.fillStyle = 'rgba(72, 96, 56, 0.25)';
        cbCtx.fillRect(cx + 2, cy + cRH - 7, cCW * 0.5, 4);
      }
      const bv = Math.floor(165 + rand() * 65);
      cbbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      cbbCtx.beginPath();
      cbbCtx.roundRect(cx + 3, cy + 3, cCW - 6, cRH - 6, 4);
      cbbCtx.fill();
    }
  }
  const cobbleMap = configureTexture(cbCanvas, true, maxAnisotropy, 3, 3);
  const cobbleBump = configureTexture(cbbCanvas, false, maxAnisotropy, 3, 3);

  // 4. Ashlar dressed stone masonry (512x512) + dark granite variant
  const sSize = 512;
  const [sCanvas, sCtx] = makeCanvas(sSize);
  const [sdCanvas, sdCtx] = makeCanvas(sSize);
  const [sbCanvas, sbCtx] = makeCanvas(sSize);
  sCtx.fillStyle = '#5a5e63';
  sCtx.fillRect(0, 0, sSize, sSize);
  sdCtx.fillStyle = '#383c42';
  sdCtx.fillRect(0, 0, sSize, sSize);
  sbCtx.fillStyle = '#2d2d2d';
  sbCtx.fillRect(0, 0, sSize, sSize);

  const sRows = 10;
  const sCols = 5;
  const rowH = sSize / sRows;
  const colW = sSize / sCols;
  for (let r = 0; r < sRows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= sCols; c++) {
      const bx = c * colW + offset;
      const by = r * rowH;
      const tone = 128 + Math.floor(rand() * 40);
      const warm = Math.floor((rand() - 0.35) * 18);
      // Light ashlar block with top highlight and bottom shadow bevel
      sCtx.fillStyle = `rgb(${tone + warm},${tone + Math.floor(warm * 0.6)},${tone - 4})`;
      sCtx.fillRect(bx + 3, by + 3, colW - 6, rowH - 6);
      sCtx.fillStyle = 'rgba(255, 250, 240, 0.14)';
      sCtx.fillRect(bx + 3, by + 3, colW - 6, 4);
      sCtx.fillStyle = 'rgba(20, 22, 26, 0.22)';
      sCtx.fillRect(bx + 3, by + rowH - 7, colW - 6, 4);

      // Dark granite masonry block
      const dTone = 76 + Math.floor(rand() * 28);
      sdCtx.fillStyle = `rgb(${dTone + Math.floor(warm * 0.4)},${dTone + 2},${dTone + 7})`;
      sdCtx.fillRect(bx + 3, by + 3, colW - 6, rowH - 6);
      sdCtx.fillStyle = 'rgba(220, 228, 236, 0.08)';
      sdCtx.fillRect(bx + 3, by + 3, colW - 6, 3);

      // Surface pitting & lichen flecks
      for (let p = 0; p < 18; p++) {
        const px = bx + 5 + rand() * (colW - 10);
        const py = by + 5 + rand() * (rowH - 10);
        const ps = 2 + rand() * 5;
        sCtx.fillStyle = rand() < 0.5 ? 'rgba(52, 56, 58, 0.14)' : 'rgba(218, 212, 198, 0.12)';
        sCtx.fillRect(px, py, ps, ps * 0.7);
        sdCtx.fillStyle = rand() < 0.5 ? 'rgba(24, 26, 30, 0.18)' : 'rgba(130, 134, 140, 0.1)';
        sdCtx.fillRect(px, py, ps, ps * 0.7);
      }
      if (r >= sRows - 2 && rand() < 0.55) {
        sCtx.fillStyle = 'rgba(66, 92, 52, 0.2)';
        sCtx.fillRect(bx + 4, by + rowH - 14, colW * (0.3 + rand() * 0.5), 11);
      }

      const bTone = 175 + Math.floor(rand() * 62);
      sbCtx.fillStyle = `rgb(${bTone},${bTone},${bTone})`;
      sbCtx.fillRect(bx + 4, by + 4, colW - 8, rowH - 8);
    }
  }

  const stoneMap = configureTexture(sCanvas, true, maxAnisotropy, 1.5, 1.5);
  const stoneDarkMap = configureTexture(sdCanvas, true, maxAnisotropy, 1.5, 1.5);
  const stoneBump = configureTexture(sbCanvas, false, maxAnisotropy, 1.5, 1.5);

  // 5. Timber planks (512x512) + dark structural oak
  const wSize = 512;
  const [wCanvas, wCtx] = makeCanvas(wSize);
  const [wdCanvas, wdCtx] = makeCanvas(wSize);
  const [wbCanvas, wbCtx] = makeCanvas(wSize);
  wCtx.fillStyle = '#6b472a';
  wCtx.fillRect(0, 0, wSize, wSize);
  wdCtx.fillStyle = '#3f2a1a';
  wdCtx.fillRect(0, 0, wSize, wSize);
  wbCtx.fillStyle = '#525252';
  wbCtx.fillRect(0, 0, wSize, wSize);

  const planks = 8;
  const pH = wSize / planks;
  for (let p = 0; p < planks; p++) {
    const y = p * pH;
    const tone = Math.floor(rand() * 24) - 10;
    wCtx.fillStyle = `rgb(${122 + tone},${82 + Math.floor(tone * 0.8)},${49 + Math.floor(tone * 0.5)})`;
    wCtx.fillRect(0, y + 2, wSize, pH - 4);
    wdCtx.fillStyle = `rgb(${76 + Math.floor(tone * 0.6)},${51 + Math.floor(tone * 0.4)},${32 + Math.floor(tone * 0.3)})`;
    wdCtx.fillRect(0, y + 2, wSize, pH - 4);
    wbCtx.fillStyle = '#cfcfcf';
    wbCtx.fillRect(0, y + 3, wSize, pH - 6);

    // Fine wood grain fibers
    for (let g = 0; g < 14; g++) {
      const gy = y + 4 + rand() * (pH - 8);
      wCtx.fillStyle = rand() < 0.65 ? 'rgba(54, 30, 14, 0.18)' : 'rgba(176, 128, 82, 0.12)';
      wCtx.fillRect(0, gy, wSize, 1.5);
      wdCtx.fillStyle = 'rgba(26, 15, 8, 0.24)';
      wdCtx.fillRect(0, gy, wSize, 1.5);
      wbCtx.fillStyle = 'rgba(110, 110, 110, 0.25)';
      wbCtx.fillRect(0, gy, wSize, 1.5);
    }
    // Staggered vertical plank joint + iron nailheads
    const jointX = Math.floor(((p * 173 + 90) % (wSize - 40)) + 20);
    wCtx.fillStyle = 'rgba(32, 18, 9, 0.55)';
    wCtx.fillRect(jointX, y, 2, pH);
    wdCtx.fillStyle = 'rgba(16, 10, 5, 0.55)';
    wdCtx.fillRect(jointX, y, 2, pH);
    for (const nx of [jointX - 8, jointX + 8]) {
      wCtx.fillStyle = 'rgba(38, 36, 36, 0.65)';
      wCtx.fillRect(nx, y + 10, 3, 3);
      wCtx.fillRect(nx, y + pH - 13, 3, 3);
    }
    // Plank knot
    if (rand() < 0.45) {
      const kx = 40 + rand() * (wSize - 80);
      const ky = y + 14 + rand() * (pH - 28);
      wCtx.fillStyle = 'rgba(60, 34, 16, 0.35)';
      wCtx.beginPath();
      wCtx.ellipse(kx, ky, 7, 4, 0, 0, Math.PI * 2);
      wCtx.fill();
    }
  }

  const woodMap = configureTexture(wCanvas, true, maxAnisotropy, 1, 1);
  const woodDarkMap = configureTexture(wdCanvas, true, maxAnisotropy, 1, 1);
  const woodBump = configureTexture(wbCanvas, false, maxAnisotropy, 1, 1);

  // 6. Warm lime-plaster stucco for half-timbered upper floors
  const [plCanvas, plCtx] = makeCanvas(256);
  const [plbCanvas, plbCtx] = makeCanvas(256);
  plCtx.fillStyle = '#ddd3be';
  plCtx.fillRect(0, 0, 256, 256);
  plbCtx.fillStyle = '#a0a0a0';
  plbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 4 + rand() * 16;
    plCtx.fillStyle = rand() < 0.5 ? 'rgba(182, 170, 146, 0.14)' : 'rgba(244, 238, 224, 0.14)';
    plCtx.beginPath();
    plCtx.arc(x, y, r, 0, Math.PI * 2);
    plCtx.fill();
    const bv = Math.floor(135 + rand() * 55);
    plbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    plbCtx.fillRect(x, y, 4, 4);
  }
  const plasterMap = configureTexture(plCanvas, true, maxAnisotropy, 1, 1);
  const plasterBump = configureTexture(plbCanvas, false, maxAnisotropy, 1, 1);

  // 7. Shingle / tile roof maps + shared shingle bump
  const roofRedMap = createShingleTexture([148, 58, 44], 4101, maxAnisotropy);
  const roofBlueMap = createShingleTexture([46, 76, 114], 4102, maxAnisotropy);
  const roofSlateMap = createShingleTexture([62, 74, 88], 4103, maxAnisotropy);
  const [rbCanvas, rbCtx] = makeCanvas(256);
  rbCtx.fillStyle = '#505050';
  rbCtx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 10; r++) {
    const y = r * (256 / 10);
    rbCtx.fillStyle = '#dcdcdc';
    rbCtx.fillRect(0, y + 3, 256, 256 / 10 - 5);
    rbCtx.fillStyle = '#2a2a2a';
    rbCtx.fillRect(0, y + 256 / 10 - 3, 256, 3);
  }
  const roofBump = configureTexture(rbCanvas, false, maxAnisotropy, 2, 2);

  // 8. Furrowed tree bark
  const [bkCanvas, bkCtx] = makeCanvas(128);
  const [bkbCanvas, bkbCtx] = makeCanvas(128);
  bkCtx.fillStyle = '#543c28';
  bkCtx.fillRect(0, 0, 128, 128);
  bkbCtx.fillStyle = '#606060';
  bkbCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 64; i++) {
    const x = rand() * 128;
    const w = 2 + rand() * 4;
    bkCtx.fillStyle = rand() < 0.5 ? 'rgba(34, 22, 12, 0.5)' : 'rgba(104, 78, 52, 0.35)';
    bkCtx.fillRect(x, 0, w, 128);
    bkbCtx.fillStyle = rand() < 0.5 ? '#2c2c2c' : '#c4c4c4';
    bkbCtx.fillRect(x, 0, w, 128);
  }
  const barkMap = configureTexture(bkCanvas, true, maxAnisotropy, 1, 1);
  const barkBump = configureTexture(bkbCanvas, false, maxAnisotropy, 1, 1);

  // 9. Radial contact shadow disc (preserved for students, workers, enemies, buildings)
  const [shCanvas, shCtx] = makeCanvas(128);
  const grad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(10, 16, 12, 0.55)');
  grad.addColorStop(0.65, 'rgba(10, 16, 12, 0.22)');
  grad.addColorStop(1, 'rgba(10, 16, 12, 0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const shadowDisc = new THREE.CanvasTexture(shCanvas);

  return {
    grassMap,
    grassBump,
    grassRough,
    dirtMap,
    dirtBump,
    cobbleMap,
    cobbleBump,
    stoneMap,
    stoneBump,
    stoneDarkMap,
    woodMap,
    woodBump,
    woodDarkMap,
    plasterMap,
    plasterBump,
    roofRedMap,
    roofBlueMap,
    roofSlateMap,
    roofBump,
    barkMap,
    barkBump,
    shadowDisc,
  };
}

export interface MaterialBank {
  wood: THREE.MeshStandardMaterial;
  woodDark: THREE.MeshStandardMaterial;
  plaster: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  stoneDark: THREE.MeshStandardMaterial;
  cobble: THREE.MeshStandardMaterial;
  roofRed: THREE.MeshStandardMaterial;
  roofBlue: THREE.MeshStandardMaterial;
  roofSlate: THREE.MeshStandardMaterial;
  iron: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  windowLit: THREE.MeshStandardMaterial;
  windowDark: THREE.MeshStandardMaterial;
  ember: THREE.MeshStandardMaterial;
  bannerBlue: THREE.MeshStandardMaterial;
  bannerCrimson: THREE.MeshStandardMaterial;
  foliageA: THREE.MeshStandardMaterial;
  foliageB: THREE.MeshStandardMaterial;
  foliageDeep: THREE.MeshStandardMaterial;
  moss: THREE.MeshStandardMaterial;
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
      bumpScale: 0.055,
      roughness: 0.84,
      metalness: 0.03,
    }),
    woodDark: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.woodDarkMap,
      bumpMap: tex.woodBump,
      bumpScale: 0.06,
      roughness: 0.88,
      metalness: 0.04,
    }),
    plaster: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.plasterMap,
      bumpMap: tex.plasterBump,
      bumpScale: 0.035,
      roughness: 0.9,
      metalness: 0.0,
    }),
    stone: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.stoneMap,
      bumpMap: tex.stoneBump,
      bumpScale: 0.085,
      roughness: 0.86,
      metalness: 0.05,
    }),
    stoneDark: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.stoneDarkMap,
      bumpMap: tex.stoneBump,
      bumpScale: 0.09,
      roughness: 0.89,
      metalness: 0.08,
    }),
    cobble: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.cobbleMap,
      bumpMap: tex.cobbleBump,
      bumpScale: 0.07,
      roughness: 0.88,
      metalness: 0.04,
    }),
    roofRed: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.roofRedMap,
      bumpMap: tex.roofBump,
      bumpScale: 0.06,
      roughness: 0.74,
      metalness: 0.04,
    }),
    roofBlue: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.roofBlueMap,
      bumpMap: tex.roofBump,
      bumpScale: 0.06,
      roughness: 0.66,
      metalness: 0.08,
    }),
    roofSlate: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.roofSlateMap,
      bumpMap: tex.roofBump,
      bumpScale: 0.06,
      roughness: 0.64,
      metalness: 0.14,
    }),
    iron: new THREE.MeshStandardMaterial({
      color: 0x6f7985,
      roughness: 0.36,
      metalness: 0.84,
    }),
    gold: new THREE.MeshStandardMaterial({
      color: 0xe6b635,
      roughness: 0.24,
      metalness: 0.9,
    }),
    windowLit: new THREE.MeshStandardMaterial({
      color: 0xffd27a,
      emissive: 0xd98a2b,
      emissiveIntensity: 0.55,
      roughness: 0.28,
      metalness: 0.15,
    }),
    windowDark: new THREE.MeshStandardMaterial({
      color: 0x1e2630,
      roughness: 0.25,
      metalness: 0.35,
    }),
    ember: new THREE.MeshStandardMaterial({
      color: 0xffaa33,
      emissive: 0xff6a1a,
      emissiveIntensity: 1.15,
      roughness: 0.4,
      metalness: 0.0,
    }),
    bannerBlue: new THREE.MeshStandardMaterial({
      color: 0x265fa8,
      roughness: 0.82,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
    bannerCrimson: new THREE.MeshStandardMaterial({
      color: 0xa62626,
      roughness: 0.8,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
    foliageA: new THREE.MeshStandardMaterial({
      color: 0x355e31,
      roughness: 0.92,
      metalness: 0.0,
    }),
    foliageB: new THREE.MeshStandardMaterial({
      color: 0x4b773c,
      roughness: 0.9,
      metalness: 0.0,
    }),
    foliageDeep: new THREE.MeshStandardMaterial({
      color: 0x264427,
      roughness: 0.94,
      metalness: 0.0,
    }),
    moss: new THREE.MeshStandardMaterial({
      color: 0x4f6b36,
      roughness: 0.95,
      metalness: 0.0,
    }),
    trunk: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.barkMap,
      bumpMap: tex.barkBump,
      bumpScale: 0.07,
      roughness: 0.94,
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

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
  parent.add(mesh);
  return mesh;
}

function addCyl(
  parent: THREE.Object3D,
  rt: number,
  rb: number,
  h: number,
  seg: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function addGableRoof(
  parent: THREE.Object3D,
  width: number,
  depth: number,
  height: number,
  yBase: number,
  roofMat: THREE.Material,
  trimMat: THREE.Material,
  gableMat: THREE.Material,
): void {
  const hw = width / 2;
  const hd = depth / 2;
  const eave = 0.22;

  // Triangular gable end infill
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-hw + 0.06, 0);
  gableShape.lineTo(hw - 0.06, 0);
  gableShape.lineTo(0, height - 0.08);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, {
    depth: depth - 0.08,
    bevelEnabled: false,
  });
  gableGeo.translate(0, 0, -(depth - 0.08) / 2);
  const gableMesh = new THREE.Mesh(gableGeo, gableMat);
  gableMesh.position.y = yBase;
  parent.add(gableMesh);

  // Two pitched overhanging roof slabs
  const slopeLen = Math.hypot(hw + eave, height) + 0.1;
  const angle = Math.atan2(height, hw + eave);
  const midX = (hw + eave) * 0.5;
  const midY = yBase + height * 0.5 - 0.02;

  addBox(parent, slopeLen, 0.11, depth + eave * 2, roofMat, -midX, midY, 0, 0, 0, angle);
  addBox(parent, slopeLen, 0.11, depth + eave * 2, roofMat, midX, midY, 0, 0, 0, -angle);

  // Ridge beam cap
  addBox(parent, 0.18, 0.16, depth + eave * 2 + 0.08, trimMat, 0, yBase + height + 0.04, 0);

  // Front and back bargeboards
  for (const sz of [-1, 1]) {
    const zPos = sz * (hd + eave * 0.85);
    addBox(parent, slopeLen, 0.14, 0.08, trimMat, -midX, midY - 0.03, zPos, 0, 0, angle);
    addBox(parent, slopeLen, 0.14, 0.08, trimMat, midX, midY - 0.03, zPos, 0, 0, -angle);
  }
}

function addFramedWindow(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  rotY: number,
  w: number,
  h: number,
  mats: MaterialBank,
  lit = true,
): void {
  const win = new THREE.Group();
  win.position.set(x, y, z);
  win.rotation.y = rotY;
  // Recessed pane
  addBox(win, w, h, 0.05, lit ? mats.windowLit : mats.windowDark, 0, 0, 0.01);
  // Timber surround + sill
  addBox(win, w + 0.12, 0.07, 0.09, mats.woodDark, 0, h / 2 + 0.02, 0.02);
  addBox(win, w + 0.16, 0.08, 0.12, mats.stoneDark, 0, -h / 2 - 0.02, 0.035);
  addBox(win, 0.06, h + 0.04, 0.08, mats.woodDark, -w / 2 - 0.03, 0, 0.02);
  addBox(win, 0.06, h + 0.04, 0.08, mats.woodDark, w / 2 + 0.03, 0, 0.02);
  // Cross mullions
  addBox(win, 0.035, h, 0.06, mats.woodDark, 0, 0, 0.03);
  addBox(win, w, 0.035, 0.06, mats.woodDark, 0, 0, 0.03);
  parent.add(win);
}

function addBanner(
  parent: THREE.Object3D,
  x: number,
  yBase: number,
  z: number,
  poleHeight: number,
  flagW: number,
  flagH: number,
  mats: MaterialBank,
  isGoldFinial = false,
): void {
  addCyl(parent, 0.032, 0.042, poleHeight, 8, isGoldFinial ? mats.gold : mats.iron, x, yBase + poleHeight / 2, z);
  const finial = new THREE.Mesh(
    new THREE.OctahedronGeometry(isGoldFinial ? 0.09 : 0.065, 0),
    mats.gold,
  );
  finial.position.set(x, yBase + poleHeight + 0.05, z);
  parent.add(finial);
  const flag = addBox(parent, flagW, flagH, 0.025, mats.bannerBlue, x + flagW / 2 + 0.02, yBase + poleHeight - flagH / 2 - 0.06, z);
  flag.rotation.y = 0.1;
  // Subtle gold trim bar along banner top/bottom
  addBox(parent, flagW, 0.035, 0.03, mats.gold, x + flagW / 2 + 0.02, yBase + poleHeight - 0.075, z, 0, 0.1, 0);
}

function addBrazier(parent: THREE.Object3D, x: number, y: number, z: number, mats: MaterialBank): void {
  addCyl(parent, 0.11, 0.08, 0.3, 8, mats.iron, x, y + 0.15, z);
  addCyl(parent, 0.18, 0.11, 0.14, 8, mats.iron, x, y + 0.34, z);
  const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), mats.ember);
  flame.scale.set(0.9, 1.35, 0.9);
  flame.position.set(x, y + 0.48, z);
  parent.add(flame);
}

function addPerimeterCrenellations(
  parent: THREE.Object3D,
  span: number,
  yBase: number,
  merlonW: number,
  merlonH: number,
  merlonD: number,
  count: number,
  mats: MaterialBank,
): void {
  const half = span / 2;
  const step = count > 1 ? (span - merlonW) / (count - 1) : 0;
  for (let i = 0; i < count; i++) {
    const pos = count > 1 ? -half + merlonW / 2 + i * step : 0;
    // North & South sides
    addBox(parent, merlonW, merlonH, merlonD, mats.stone, pos, yBase + merlonH / 2, half);
    addBox(parent, merlonW + 0.05, 0.07, merlonD + 0.05, mats.stoneDark, pos, yBase + merlonH + 0.03, half);
    addBox(parent, merlonW, merlonH, merlonD, mats.stone, pos, yBase + merlonH / 2, -half);
    addBox(parent, merlonW + 0.05, 0.07, merlonD + 0.05, mats.stoneDark, pos, yBase + merlonH + 0.03, -half);
    // East & West sides (skip duplicate corners)
    if (i > 0 && i < count - 1) {
      addBox(parent, merlonD, merlonH, merlonW, mats.stone, half, yBase + merlonH / 2, pos);
      addBox(parent, merlonD + 0.05, 0.07, merlonW + 0.05, mats.stoneDark, half, yBase + merlonH + 0.03, pos);
      addBox(parent, merlonD, merlonH, merlonW, mats.stone, -half, yBase + merlonH / 2, pos);
      addBox(parent, merlonD + 0.05, 0.07, merlonW + 0.05, mats.stoneDark, -half, yBase + merlonH + 0.03, pos);
    }
  }
}

/**
 * Castle visual tiers (2x2 footprint, world bounds within [-2, +2]):
 * Level 1: Timber motte-and-bailey keep with stone plinth, corner bastions, balcony & gabled roof.
 * Level 2: Reinforced ashlar bastion with buttresses, portcullis gatehouse, half-timber hall & slate turrets.
 * Level 3: Monumental fortified citadel with barbican gate, 4 corbeled towers, central spire & cupola.
 */
export function createCastleMesh(level: 1 | 2 | 3, mats: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  g.name = `castle_lv_${level}`;
  addContactShadow(g, mats.shadowDiscMat, 2.85);

  if (level === 1) {
    // Stepped stone foundation + entry stair apron
    addBox(g, 3.65, 0.24, 3.65, mats.stoneDark, 0, 0.12, 0);
    addBox(g, 3.35, 0.28, 3.35, mats.stone, 0, 0.36, 0);
    addBox(g, 1.35, 0.14, 0.45, mats.cobble, 0, 0.07, 1.9);
    addBox(g, 1.15, 0.26, 0.3, mats.stone, 0, 0.23, 1.72);

    // Lower courtyard timber hall with dark oak framing
    addBox(g, 2.75, 1.32, 2.75, mats.wood, 0, 1.14, 0);
    addBox(g, 2.9, 0.12, 2.9, mats.woodDark, 0, 0.56, 0);
    addBox(g, 2.92, 0.14, 2.92, mats.woodDark, 0, 1.82, 0);
    // Vertical timber ribs along lower faces
    for (const o of [-0.72, 0.72]) {
      for (const s of [-1, 1]) {
        addBox(g, 0.12, 1.3, 0.12, mats.woodDark, o, 1.14, s * 1.38);
        addBox(g, 0.12, 1.3, 0.12, mats.woodDark, s * 1.38, 1.14, o);
      }
    }

    // 4 Corner round palisade bastions with iron bands & shingled caps
    const corners: Array<[number, number]> = [
      [-1.38, -1.38],
      [1.38, -1.38],
      [-1.38, 1.38],
      [1.38, 1.38],
    ];
    for (const [cx, cz] of corners) {
      addCyl(g, 0.29, 0.34, 0.48, 10, mats.stoneDark, cx, 0.24, cz);
      addCyl(g, 0.27, 0.3, 1.85, 10, mats.woodDark, cx, 1.38, cz);
      addCyl(g, 0.305, 0.305, 0.09, 10, mats.iron, cx, 1.1, cz);
      addCyl(g, 0.34, 0.27, 0.22, 10, mats.wood, cx, 2.34, cz);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.62, 10), mats.roofRed);
      cap.position.set(cx, 2.75, cz);
      g.add(cap);
    }

    // Framed gatehouse entrance + double doors + flanking braziers
    addBox(g, 1.24, 1.28, 0.32, mats.woodDark, 0, 1.12, 1.42);
    addBox(g, 0.92, 1.06, 0.16, mats.wood, 0, 1.02, 1.54);
    addBox(g, 0.04, 1.06, 0.18, mats.iron, 0, 1.02, 1.55);
    addBox(g, 0.9, 0.06, 0.2, mats.iron, 0, 0.78, 1.55);
    addBox(g, 0.9, 0.06, 0.2, mats.iron, 0, 1.26, 1.55);
    addBrazier(g, -0.78, 0.48, 1.66, mats);
    addBrazier(g, 0.78, 0.48, 1.66, mats);

    // Timber walkway balustrade around lower roof
    for (const s of [-1, 1]) {
      addBox(g, 2.6, 0.08, 0.08, mats.woodDark, 0, 2.16, s * 1.32);
      addBox(g, 0.08, 0.08, 2.6, mats.woodDark, s * 1.32, 2.16, 0);
      for (let i = -2; i <= 2; i++) {
        addBox(g, 0.09, 0.28, 0.09, mats.woodDark, i * 0.56, 2.02, s * 1.32);
        addBox(g, 0.09, 0.28, 0.09, mats.woodDark, s * 1.32, 2.02, i * 0.56);
      }
    }

    // Half-timbered central keep tower
    addBox(g, 1.68, 1.38, 1.68, mats.plaster, 0, 2.55, 0);
    for (const cx of [-0.84, 0.84]) {
      for (const cz of [-0.84, 0.84]) {
        addBox(g, 0.14, 1.44, 0.14, mats.woodDark, cx, 2.55, cz);
      }
    }
    addBox(g, 1.82, 0.14, 1.82, mats.woodDark, 0, 3.24, 0);
    addBox(g, 1.76, 0.1, 1.76, mats.woodDark, 0, 2.54, 0);
    addFramedWindow(g, 0, 2.86, 0.85, 0, 0.38, 0.42, mats, true);
    addFramedWindow(g, 0.85, 2.86, 0, Math.PI / 2, 0.38, 0.42, mats, true);
    addFramedWindow(g, -0.85, 2.86, 0, -Math.PI / 2, 0.38, 0.42, mats, true);
    addFramedWindow(g, 0, 2.86, -0.85, Math.PI, 0.38, 0.42, mats, true);

    // Pitched shingled gable roof + chimney + banner
    addGableRoof(g, 1.86, 1.76, 1.18, 3.3, mats.roofRed, mats.woodDark, mats.plaster);
    addBox(g, 0.34, 0.85, 0.34, mats.stoneDark, -0.58, 4.02, -0.35);
    addBox(g, 0.42, 0.12, 0.42, mats.stone, -0.58, 4.46, -0.35);
    addBanner(g, 0, 4.45, 0.45, 1.25, 0.72, 0.38, mats, false);
  } else if (level === 2) {
    // Battered ashlar foundation + stone steps
    addBox(g, 3.8, 0.34, 3.8, mats.stoneDark, 0, 0.17, 0);
    addBox(g, 3.5, 0.42, 3.5, mats.stone, 0, 0.52, 0);
    addBox(g, 1.5, 0.16, 0.48, mats.cobble, 0, 0.08, 1.94);
    addBox(g, 1.32, 0.32, 0.34, mats.stone, 0, 0.28, 1.76);

    // Stone lower curtain walls with buttresses
    addBox(g, 3.05, 1.48, 3.05, mats.stone, 0, 1.42, 0);
    addBox(g, 3.2, 0.16, 3.2, mats.stoneDark, 0, 2.18, 0);
    for (const o of [-0.75, 0.75]) {
      addBox(g, 0.24, 1.4, 0.28, mats.stoneDark, o, 1.28, 1.56);
      addBox(g, 0.24, 1.4, 0.28, mats.stoneDark, o, 1.28, -1.56);
      addBox(g, 0.28, 1.4, 0.24, mats.stoneDark, 1.56, 1.28, o);
      addBox(g, 0.28, 1.4, 0.24, mats.stoneDark, -1.56, 1.28, o);
    }

    // Iron-reinforced stone gatehouse + portcullis + braziers
    addBox(g, 1.32, 1.55, 0.42, mats.stoneDark, 0, 1.32, 1.52);
    addBox(g, 0.94, 1.15, 0.28, mats.woodDark, 0, 1.12, 1.62);
    for (let i = -2; i <= 2; i++) {
      addBox(g, 0.045, 1.12, 0.06, mats.iron, i * 0.18, 1.12, 1.75);
    }
    addBox(g, 0.88, 0.05, 0.07, mats.iron, 0, 1.28, 1.75);
    addBox(g, 0.88, 0.05, 0.07, mats.iron, 0, 0.92, 1.75);
    addBrazier(g, -0.92, 0.72, 1.7, mats);
    addBrazier(g, 0.92, 0.72, 1.7, mats);

    // 4 Corner stone turrets with corbel collars, crenellations & blue-slate spires
    const corners: Array<[number, number]> = [
      [-1.52, -1.52],
      [1.52, -1.52],
      [-1.52, 1.52],
      [1.52, 1.52],
    ];
    for (const [cx, cz] of corners) {
      addCyl(g, 0.42, 0.5, 0.65, 12, mats.stoneDark, cx, 0.325, cz);
      addCyl(g, 0.38, 0.42, 2.25, 12, mats.stone, cx, 1.7, cz);
      addCyl(g, 0.48, 0.39, 0.26, 12, mats.stoneDark, cx, 2.9, cz);
      const tRoof = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.9, 12), mats.roofBlue);
      tRoof.position.set(cx, 3.45, cz);
      g.add(tRoof);
      const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), mats.gold);
      tip.position.set(cx, 3.94, cz);
      g.add(tip);
    }

    // Half-timbered upper great hall & stone central donjon
    addPerimeterCrenellations(g, 2.96, 2.26, 0.36, 0.3, 0.2, 5, mats);
    addBox(g, 2.02, 1.38, 2.02, mats.stone, 0, 2.92, 0);
    addBox(g, 2.14, 0.14, 2.14, mats.stoneDark, 0, 3.64, 0);
    addFramedWindow(g, -0.45, 3.05, 1.02, 0, 0.32, 0.44, mats, true);
    addFramedWindow(g, 0.45, 3.05, 1.02, 0, 0.32, 0.44, mats, true);
    addFramedWindow(g, 1.02, 3.05, 0, Math.PI / 2, 0.36, 0.44, mats, true);
    addFramedWindow(g, -1.02, 3.05, 0, -Math.PI / 2, 0.36, 0.44, mats, true);
    addFramedWindow(g, 0, 3.05, -1.02, Math.PI, 0.36, 0.44, mats, true);

    // Timber-braced top watch story + steep hipped blue-slate roof
    addBox(g, 1.66, 0.72, 1.66, mats.plaster, 0, 4.02, 0);
    for (const cx of [-0.83, 0.83]) {
      for (const cz of [-0.83, 0.83]) {
        addBox(g, 0.13, 0.74, 0.13, mats.woodDark, cx, 4.02, cz);
      }
    }
    const upperRoof = new THREE.Mesh(new THREE.ConeGeometry(1.52, 1.38, 4), mats.roofBlue);
    upperRoof.rotation.y = Math.PI / 4;
    upperRoof.position.y = 5.05;
    g.add(upperRoof);
    addBanner(g, 0, 5.66, 0, 1.32, 0.88, 0.44, mats, false);
  } else {
    // Level 3: Monumental Fortified Citadel
    addBox(g, 3.92, 0.4, 3.92, mats.stoneDark, 0, 0.2, 0);
    addBox(g, 3.68, 0.44, 3.68, mats.stone, 0, 0.6, 0);
    addBox(g, 1.7, 0.16, 0.5, mats.cobble, 0, 0.08, 1.98);
    addBox(g, 1.5, 0.32, 0.32, mats.stoneDark, 0, 0.3, 1.82);

    // Heavy battered curtain wall + buttresses + arrow slits
    addBox(g, 3.28, 1.85, 3.28, mats.stone, 0, 1.66, 0);
    addBox(g, 3.44, 0.18, 3.44, mats.stoneDark, 0, 2.6, 0);
    for (const o of [-0.88, 0.88]) {
      addBox(g, 0.28, 1.75, 0.32, mats.stoneDark, o, 1.56, 1.66);
      addBox(g, 0.28, 1.75, 0.32, mats.stoneDark, o, 1.56, -1.66);
      addBox(g, 0.32, 1.75, 0.28, mats.stoneDark, 1.66, 1.56, o);
      addBox(g, 0.32, 1.75, 0.28, mats.stoneDark, -1.66, 1.56, o);
    }
    addPerimeterCrenellations(g, 3.3, 2.69, 0.36, 0.34, 0.22, 6, mats);

    // Barbican gatehouse + golden crest + iron portcullis + oak doors + lit braziers
    addBox(g, 1.56, 2.05, 0.54, mats.stoneDark, 0, 1.52, 1.62);
    addBox(g, 1.72, 0.18, 0.66, mats.stone, 0, 2.58, 1.64);
    addBox(g, 1.0, 1.38, 0.3, mats.woodDark, 0, 1.24, 1.76);
    for (let i = -2; i <= 2; i++) {
      addBox(g, 0.05, 1.34, 0.07, mats.iron, i * 0.2, 1.24, 1.9);
    }
    addBox(g, 0.96, 0.06, 0.08, mats.iron, 0, 1.48, 1.9);
    addBox(g, 0.96, 0.06, 0.08, mats.iron, 0, 1.02, 1.9);
    addBox(g, 0.42, 0.42, 0.08, mats.gold, 0, 2.22, 1.92, 0, 0, Math.PI / 4);
    addBrazier(g, -1.02, 0.78, 1.82, mats);
    addBrazier(g, 1.02, 0.78, 1.82, mats);

    // 4 Monumental corner towers with corbeled battlements & gilded slate spires
    const corners: Array<[number, number]> = [
      [-1.6, -1.6],
      [1.6, -1.6],
      [-1.6, 1.6],
      [1.6, 1.6],
    ];
    for (const [cx, cz] of corners) {
      addCyl(g, 0.48, 0.58, 0.85, 12, mats.stoneDark, cx, 0.425, cz);
      addCyl(g, 0.44, 0.49, 2.65, 12, mats.stone, cx, 2.1, cz);
      addCyl(g, 0.56, 0.46, 0.32, 12, mats.stoneDark, cx, 3.48, cz);
      addCyl(g, 0.59, 0.59, 0.08, 12, mats.gold, cx, 3.66, cz);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.64, 1.15, 12), mats.roofSlate);
      spire.position.set(cx, 4.24, cz);
      g.add(spire);
      const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), mats.gold);
      tip.position.set(cx, 4.86, cz);
      g.add(tip);
    }

    // Soaring central citadel keep with lit lancet windows & upper gallery
    addBox(g, 2.16, 1.95, 2.16, mats.stone, 0, 3.56, 0);
    addBox(g, 2.34, 0.24, 2.34, mats.stoneDark, 0, 4.58, 0);
    addBox(g, 2.38, 0.07, 2.38, mats.gold, 0, 4.72, 0);
    for (const o of [-0.52, 0.52]) {
      addFramedWindow(g, o, 3.68, 1.09, 0, 0.3, 0.62, mats, true);
      addFramedWindow(g, o, 3.68, -1.09, Math.PI, 0.3, 0.62, mats, true);
      addFramedWindow(g, 1.09, 3.68, o, Math.PI / 2, 0.3, 0.62, mats, true);
      addFramedWindow(g, -1.09, 3.68, o, -Math.PI / 2, 0.3, 0.62, mats, true);
    }
    addPerimeterCrenellations(g, 2.24, 4.74, 0.3, 0.28, 0.18, 4, mats);

    // Grand blue-slate pyramidal spire + golden cupola lantern + banners
    const grandRoof = new THREE.Mesh(new THREE.ConeGeometry(1.76, 1.85, 4), mats.roofBlue);
    grandRoof.rotation.y = Math.PI / 4;
    grandRoof.position.y = 5.65;
    g.add(grandRoof);

    addCyl(g, 0.34, 0.38, 0.45, 8, mats.stoneDark, 0, 6.45, 0);
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), mats.gold);
    finial.position.y = 6.82;
    g.add(finial);

    addBanner(g, 0, 6.88, 0, 1.35, 1.05, 0.52, mats, true);
    addBanner(g, -1.6, 4.78, 1.6, 0.72, 0.48, 0.24, mats, false);
    addBanner(g, 1.6, 4.78, 1.6, 0.72, 0.48, 0.24, mats, false);
  }

  enableShadows(g);
  return g;
}

export function createWallMesh(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, mats.shadowDiscMat, 1.15);

  // Seamless wide ashlar stone footing (joins adjacent wall cells cleanly)
  addBox(g, 1.98, 0.38, 1.92, mats.stoneDark, 0, 0.19, 0);
  addBox(g, 1.98, 0.56, 1.24, mats.stone, 0, 0.64, 0);

  // Timber-reinforced upper palisade masonry core
  addBox(g, 1.92, 0.86, 1.06, mats.wood, 0, 1.3, 0);
  // Heavy vertical end pilasters & center brace post
  for (const px of [-0.88, 0, 0.88]) {
    addBox(g, 0.18, 1.48, 1.26, mats.woodDark, px, 1.14, 0);
  }
  // Iron reinforcing strap bands
  addBox(g, 1.98, 0.11, 1.14, mats.iron, 0, 1.02, 0);
  addBox(g, 1.98, 0.08, 1.12, mats.iron, 0, 1.56, 0);

  // Timber hoarding corbels supporting overhanging rampart walkway
  for (const cx of [-0.66, 0, 0.66]) {
    addBox(g, 0.16, 0.18, 1.42, mats.woodDark, cx, 1.68, 0);
  }
  addBox(g, 1.98, 0.14, 1.38, mats.woodDark, 0, 1.82, 0);

  // Stone crenellated merlons with sloped coping caps (front face)
  for (const mx of [-0.66, 0, 0.66]) {
    addBox(g, 0.44, 0.44, 0.28, mats.stone, mx, 2.1, 0.5);
    addBox(g, 0.5, 0.08, 0.34, mats.stoneDark, mx, 2.34, 0.5);
  }
  // Low rear parapet lip
  addBox(g, 1.98, 0.18, 0.16, mats.stoneDark, 0, 1.98, -0.58);

  enableShadows(g);
  return g;
}

export function createTowerMesh(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, mats.shadowDiscMat, 1.25);

  // Flared octagonal ashlar plinth & entry sill
  addCyl(g, 0.88, 1.02, 0.58, 8, mats.stoneDark, 0, 0.29, 0);
  addBox(g, 0.72, 0.18, 0.36, mats.cobble, 0, 0.09, 0.96);

  // Tapered octagonal masonry shaft with stringcourse & recessed door
  addCyl(g, 0.66, 0.78, 2.12, 8, mats.stone, 0, 1.64, 0);
  addCyl(g, 0.74, 0.74, 0.12, 8, mats.stoneDark, 0, 1.45, 0);
  addBox(g, 0.48, 0.82, 0.16, mats.woodDark, 0, 0.95, 0.74);
  addBox(g, 0.42, 0.05, 0.18, mats.iron, 0, 1.12, 0.75);
  addBox(g, 0.42, 0.05, 0.18, mats.iron, 0, 0.78, 0.75);

  // Arrow-slit windows on 4 sides
  addFramedWindow(g, 0, 2.02, 0.68, 0, 0.14, 0.42, mats, true);
  addFramedWindow(g, 0, 2.02, -0.68, Math.PI, 0.14, 0.42, mats, false);
  addFramedWindow(g, 0.68, 2.02, 0, Math.PI / 2, 0.14, 0.42, mats, true);
  addFramedWindow(g, -0.68, 2.02, 0, -Math.PI / 2, 0.14, 0.42, mats, false);

  // Corbeled stone machicolations supporting overhanging watch deck
  addCyl(g, 0.92, 0.68, 0.3, 8, mats.stoneDark, 0, 2.74, 0);
  addBox(g, 1.66, 0.2, 1.66, mats.woodDark, 0, 2.94, 0);

  // Timber deck railing & corner battlements
  for (const s of [-1, 1]) {
    addBox(g, 1.62, 0.34, 0.12, mats.wood, 0, 3.21, s * 0.76);
    addBox(g, 0.12, 0.34, 1.62, mats.wood, s * 0.76, 3.21, 0);
  }
  // 4 Stout corner posts + diagonal roof braces
  for (const [px, pz] of [
    [-0.64, -0.64],
    [0.64, -0.64],
    [-0.64, 0.64],
    [0.64, 0.64],
  ] as const) {
    addBox(g, 0.12, 1.05, 0.12, mats.woodDark, px, 3.55, pz);
    addBox(g, 0.08, 0.34, 0.08, mats.woodDark, px * 0.85, 3.86, pz, 0, 0, px > 0 ? 0.6 : -0.6);
  }
  // Subtle hanging lantern inside watch deck
  const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.14), mats.ember);
  lantern.position.set(0, 3.68, 0);
  g.add(lantern);

  // Shingled blue-slate overhanging pyramidal roof + ridge finial + pennant
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.36, 1.08, 4), mats.roofBlue);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 4.56;
  g.add(roof);
  addBanner(g, 0, 5.05, 0, 0.82, 0.52, 0.26, mats, false);

  enableShadows(g);
  return g;
}

export function createBarracksMesh(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, mats.shadowDiscMat, 2.45);

  // Dressed stone foundation terrace + cobble front training apron
  addBox(g, 3.74, 0.24, 3.54, mats.stoneDark, 0, 0.12, 0);
  addBox(g, 3.56, 0.18, 3.36, mats.cobble, 0, 0.26, 0);

  // Lower stone dado + half-timbered main garrison hall
  addBox(g, 2.94, 0.56, 2.26, mats.stone, -0.18, 0.6, -0.18);
  addBox(g, 2.86, 1.08, 2.18, mats.plaster, -0.18, 1.4, -0.18);

  // Timber frame posts, rails & diagonal braces
  for (const x of [-1.62, -0.62, 0.26, 1.26]) {
    for (const z of [-1.28, 0.92]) {
      addBox(g, 0.13, 1.66, 0.13, mats.woodDark, x, 1.14, z);
    }
  }
  addBox(g, 3.04, 0.12, 2.34, mats.woodDark, -0.18, 0.88, -0.18);
  addBox(g, 3.04, 0.14, 2.34, mats.woodDark, -0.18, 1.94, -0.18);

  // True pitched red-shingled gable roof with overhanging eaves
  const roofGroup = new THREE.Group();
  roofGroup.position.set(-0.18, 0, -0.18);
  addGableRoof(roofGroup, 2.4, 3.05, 1.28, 1.98, mats.roofRed, mats.woodDark, mats.plaster);
  roofGroup.rotation.y = Math.PI / 2;
  g.add(roofGroup);

  // Stone chimney flue
  addBox(g, 0.4, 1.05, 0.4, mats.stoneDark, -1.12, 2.82, -0.82);
  addBox(g, 0.48, 0.12, 0.48, mats.stone, -1.12, 3.36, -0.82);

  // Framed double doors + iron straps + shield emblem + lit sconces
  addBox(g, 1.18, 1.22, 0.2, mats.woodDark, -0.18, 0.92, 0.94);
  addBox(g, 0.92, 1.08, 0.12, mats.wood, -0.18, 0.88, 1.02);
  addBox(g, 0.04, 1.08, 0.14, mats.iron, -0.18, 0.88, 1.03);
  addBox(g, 0.88, 0.055, 0.15, mats.iron, -0.18, 0.65, 1.03);
  addBox(g, 0.88, 0.055, 0.15, mats.iron, -0.18, 1.12, 1.03);
  const shield = addCyl(g, 0.26, 0.26, 0.08, 10, mats.iron, -0.18, 1.66, 1.0);
  shield.rotation.x = Math.PI / 2;
  addBrazier(g, -0.92, 0.34, 1.32, mats);
  addBrazier(g, 0.56, 0.34, 1.32, mats);

  // Shuttered lit windows
  addFramedWindow(g, -1.12, 1.4, 0.92, 0, 0.42, 0.42, mats, true);
  addFramedWindow(g, 0.76, 1.4, 0.92, 0, 0.42, 0.42, mats, true);
  addFramedWindow(g, -0.18, 1.4, -1.28, Math.PI, 0.46, 0.42, mats, false);
  addFramedWindow(g, -1.62, 1.4, -0.18, -Math.PI / 2, 0.46, 0.42, mats, true);

  // Side covered weapon-rack awning & yard props
  addBox(g, 0.76, 0.08, 1.68, mats.roofSlate, 1.44, 1.42, -0.18, 0, 0, -0.28);
  addBox(g, 0.08, 1.06, 0.08, mats.woodDark, 1.72, 0.84, -0.88);
  addBox(g, 0.08, 1.06, 0.08, mats.woodDark, 1.72, 0.84, 0.52);
  addBox(g, 0.42, 0.36, 0.42, mats.wood, 1.48, 0.52, -0.45);
  addCyl(g, 0.16, 0.18, 0.42, 10, mats.woodDark, 1.48, 0.54, 0.18);

  // Training yard banner
  addBanner(g, 1.38, 0.32, 1.34, 2.25, 0.68, 0.36, mats, false);

  enableShadows(g);
  return g;
}

export function createStorageMesh(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, mats.shadowDiscMat, 1.2);

  // Elevated dry-stone platform + wooden front loading step
  addBox(g, 1.84, 0.26, 1.84, mats.stoneDark, 0, 0.13, 0);
  addBox(g, 1.76, 0.08, 1.76, mats.cobble, 0, 0.28, 0);
  addBox(g, 0.78, 0.12, 0.24, mats.woodDark, 0, 0.06, 0.96);

  // Half-timbered storehouse body
  addBox(g, 1.5, 0.38, 1.26, mats.stone, 0, 0.5, -0.14);
  addBox(g, 1.46, 0.78, 1.22, mats.wood, 0, 1.06, -0.14);
  for (const cx of [-0.72, 0.72]) {
    for (const cz of [-0.74, 0.46]) {
      addBox(g, 0.11, 1.2, 0.11, mats.woodDark, cx, 0.88, cz);
    }
  }
  addBox(g, 1.56, 0.09, 1.3, mats.woodDark, 0, 1.44, -0.14);

  // True pitched slate gable roof + cargo hoist beam
  const roofGroup = new THREE.Group();
  roofGroup.position.set(0, 0, -0.14);
  addGableRoof(roofGroup, 1.62, 1.38, 0.76, 1.46, mats.roofSlate, mats.woodDark, mats.plaster);
  g.add(roofGroup);
  addBox(g, 0.09, 0.09, 0.54, mats.woodDark, 0, 1.88, 0.62);
  addCyl(g, 0.015, 0.015, 0.36, 6, mats.wood, 0, 1.68, 0.82);

  // Recessed barn doors with iron straps
  addBox(g, 0.76, 0.88, 0.12, mats.woodDark, 0, 0.76, 0.49);
  addBox(g, 0.035, 0.86, 0.14, mats.iron, 0, 0.76, 0.5);
  addBox(g, 0.72, 0.05, 0.14, mats.iron, 0, 0.56, 0.5);
  addBox(g, 0.72, 0.05, 0.14, mats.iron, 0, 0.96, 0.5);

  // Grounded supply crates, hooped barrels & stacked firewood on apron
  addBox(g, 0.42, 0.4, 0.4, mats.wood, -0.46, 0.52, 0.62);
  addBox(g, 0.44, 0.05, 0.42, mats.woodDark, -0.46, 0.62, 0.62);
  addBox(g, 0.32, 0.3, 0.32, mats.woodDark, -0.46, 0.87, 0.58, 0, 0.28, 0);
  addCyl(g, 0.17, 0.19, 0.44, 10, mats.wood, 0.4, 0.54, 0.64);
  addCyl(g, 0.185, 0.185, 0.055, 10, mats.iron, 0.4, 0.64, 0.64);
  addCyl(g, 0.195, 0.195, 0.055, 10, mats.iron, 0.4, 0.44, 0.64);

  enableShadows(g);
  return g;
}

export function createOutpostMesh(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, mats.shadowDiscMat, 1.25);

  // Battered stone base plinth + step
  addBox(g, 1.88, 0.38, 1.88, mats.stoneDark, 0, 0.19, 0);
  addBox(g, 1.72, 0.14, 1.72, mats.stone, 0, 0.43, 0);
  addBox(g, 0.72, 0.14, 0.26, mats.cobble, 0, 0.07, 0.96);

  // Stone lower guardroom with iron-banded door & slit windows
  addBox(g, 1.44, 0.96, 1.44, mats.stone, 0, 0.96, 0);
  addBox(g, 0.58, 0.82, 0.14, mats.woodDark, 0, 0.88, 0.72);
  addBox(g, 0.52, 0.05, 0.16, mats.iron, 0, 1.08, 0.73);
  addBox(g, 0.52, 0.05, 0.16, mats.iron, 0, 0.72, 0.73);
  addFramedWindow(g, 0.73, 1.04, 0, Math.PI / 2, 0.16, 0.36, mats, true);
  addFramedWindow(g, -0.73, 1.04, 0, -Math.PI / 2, 0.16, 0.36, mats, false);

  // Cantilevered half-timbered upper watch room (joists + plaster + dark oak frame)
  for (const j of [-0.52, 0, 0.52]) {
    addBox(g, 0.1, 0.12, 1.72, mats.woodDark, j, 1.48, 0);
  }
  addBox(g, 1.62, 0.82, 1.62, mats.plaster, 0, 1.94, 0);
  for (const cx of [-0.81, 0.81]) {
    for (const cz of [-0.81, 0.81]) {
      addBox(g, 0.12, 0.86, 0.12, mats.woodDark, cx, 1.94, cz);
    }
  }
  addBox(g, 1.72, 0.11, 1.72, mats.woodDark, 0, 2.38, 0);
  addFramedWindow(g, 0, 1.98, 0.82, 0, 0.36, 0.36, mats, true);
  addFramedWindow(g, 0, 1.98, -0.82, Math.PI, 0.36, 0.36, mats, true);
  addFramedWindow(g, 0.82, 1.98, 0, Math.PI / 2, 0.36, 0.36, mats, true);
  addFramedWindow(g, -0.82, 1.98, 0, -Math.PI / 2, 0.36, 0.36, mats, true);

  // Overhanging red-shingled pyramidal roof + banner
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.42, 0.96, 4), mats.roofRed);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 2.86;
  g.add(roof);
  addBanner(g, 0, 3.28, 0, 0.95, 0.58, 0.3, mats, false);

  // Compact supply drop-off crates/barrel beside doorway
  addBox(g, 0.34, 0.32, 0.34, mats.wood, -0.56, 0.64, 0.72);
  addCyl(g, 0.14, 0.15, 0.36, 8, mats.woodDark, 0.56, 0.66, 0.72);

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
  addContactShadow(g, mats.shadowDiscMat, 1.05);

  if (type === 'wood') {
    // Mossy forest mound at tree base
    const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.88, 0.16, 8), mats.moss);
    mound.position.y = 0.08;
    g.add(mound);

    // Primary conifer with root flare & asymmetric multi-tiered boughs
    addCyl(g, 0.13, 0.25, 1.48, 8, mats.trunk, 0, 0.74, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.35;
      const root = addBox(g, 0.12, 0.14, 0.42, mats.trunk, Math.sin(a) * 0.2, 0.12, Math.cos(a) * 0.2, 0.4, a, 0);
      root.castShadow = true;
    }
    const tiers: Array<[number, number, number, number, THREE.Material, number]> = [
      [0.95, 1.15, 1.42, 0.15, mats.foliageDeep, 0.06],
      [0.82, 1.08, 1.98, 0.72, mats.foliageA, -0.05],
      [0.64, 0.96, 2.52, 1.38, mats.foliageB, 0.04],
      [0.44, 0.8, 3.0, 2.05, mats.foliageA, -0.03],
    ];
    for (const [r, h, y, ry, mat, tilt] of tiers) {
      const crown = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), mat);
      crown.position.y = y;
      crown.rotation.set(tilt * 0.6, ry, tilt);
      g.add(crown);
    }

    // Companion sapling + small mossy stone for natural grove density
    addCyl(g, 0.07, 0.1, 0.72, 6, mats.trunk, 0.48, 0.36, 0.34);
    const sap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.15, 7), mats.foliageB);
    sap.position.set(0.48, 1.02, 0.34);
    g.add(sap);
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), mats.stone);
    stone.scale.set(1.2, 0.65, 1.0);
    stone.position.set(-0.46, 0.14, 0.38);
    g.add(stone);
  } else {
    // Stratified rocky crag bed + scattered gravel chips
    const bed = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 1.02, 0.14, 8), mats.moss);
    bed.position.y = 0.07;
    g.add(bed);

    const rockMain = new THREE.Mesh(new THREE.DodecahedronGeometry(0.76, 1), mats.stoneDark);
    rockMain.scale.set(1.18, 0.76, 1.04);
    rockMain.position.set(-0.08, 0.42, -0.06);
    rockMain.rotation.set(0.22, 0.48, -0.14);
    g.add(rockMain);

    const rockRight = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 0), mats.stone);
    rockRight.scale.set(1.1, 0.85, 0.9);
    rockRight.position.set(0.46, 0.34, 0.24);
    rockRight.rotation.set(-0.3, 1.1, 0.2);
    g.add(rockRight);

    const rockBack = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), mats.stoneDark);
    rockBack.scale.set(0.95, 1.0, 0.85);
    rockBack.position.set(-0.38, 0.28, -0.44);
    g.add(rockBack);

    // Small rubble chips around outcrop skirt
    for (const [cx, cz, s] of [
      [-0.58, 0.42, 0.14],
      [0.24, -0.58, 0.12],
      [0.62, -0.18, 0.15],
    ] as const) {
      const chip = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), mats.stone);
      chip.scale.set(1.2, 0.65, 1.0);
      chip.position.set(cx, s * 0.45, cz);
      g.add(chip);
    }

    const oreMat = type === 'gold' ? mats.gold : mats.iron;
    const veins: Array<[number, number, number, number, number, number]> = [
      [-0.24, 0.68, 0.22, 0.22, 0.26, 0.2],
      [0.26, 0.62, -0.18, 0.2, 0.24, 0.18],
      [-0.02, 0.86, -0.06, 0.24, 0.3, 0.22],
      [0.44, 0.56, 0.26, 0.14, 0.18, 0.14],
    ];
    for (const [ox, oy, oz, sx, sy, sz] of veins) {
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), oreMat);
      crystal.scale.set(sx, sy, sz);
      crystal.position.set(ox, oy, oz);
      crystal.rotation.set(ox * 2.2, oy * 1.3, oz * 2.4);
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
  private missingVariants = new Set<SoldierModelId>();

  public async preloadAll(): Promise<void> {
    await Promise.all(DEFAULT_PRELOAD_IDS.map((id) => this.loadModel(id)));
  }

  public isLoaded(modelId: SoldierModelId): boolean {
    return this.cache.has(modelId);
  }

  public isLoading(modelId: SoldierModelId): boolean {
    return this.loadingPromises.has(modelId);
  }

  public hasFailed(modelId: SoldierModelId): boolean {
    return this.failed.has(modelId) || this.missingVariants.has(modelId);
  }

  public isMissingFromRegistry(modelId: SoldierModelId): boolean {
    return this.missingVariants.has(modelId);
  }

  public async loadModel(
    modelId: SoldierModelId,
    options?: { retryFailed?: boolean },
  ): Promise<CachedGlbAsset | null> {
    if (this.cache.has(modelId)) return this.cache.get(modelId)!;
    if (this.missingVariants.has(modelId)) return null;
    if (this.failed.has(modelId)) {
      if (!options?.retryFailed) return null;
      this.failed.delete(modelId);
    }
    if (this.loadingPromises.has(modelId)) return this.loadingPromises.get(modelId)!;

    const resolved = getStudentVariant(modelId);
    if (!resolved || resolved.variant.id !== modelId) {
      this.missingVariants.add(modelId);
      return null;
    }

    const fileName = getModelUrl(resolved.variant.fileName);
    let promise!: Promise<CachedGlbAsset | null>;
    const clearLoadingPromise = () => {
      if (this.loadingPromises.get(modelId) === promise) {
        this.loadingPromises.delete(modelId);
      }
    };

    promise = new Promise<CachedGlbAsset | null>((resolve) => {
      const handleError = () => {
        clearLoadingPromise();
        this.failed.add(modelId);
        resolve(null);
      };

      try {
        this.loader.load(
          fileName,
          (gltf) => {
            clearLoadingPromise();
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
            this.failed.delete(modelId);
            this.cache.set(modelId, asset);
            resolve(asset);
          },
          undefined,
          handleError,
        );
      } catch {
        handleError();
      }
    });

    this.loadingPromises.set(modelId, promise);
    return promise;
  }

  public instantiateSoldier(modelId: SoldierModelId, mats: MaterialBank): InstantiatedGlbSoldier {
    const cached = this.cache.get(modelId);
    if (!cached || cached.modelId !== modelId) {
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
      ...this.missingVariants.values(),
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
          fallbackUsed: this.hasFailed(id),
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
