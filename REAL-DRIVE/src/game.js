/**
 * game.js — Core Three.js engine, procedural dusk highway world, camera & game loop
 * Optimized for Android mobile browsers with adaptive resolution, pooling, and PMREM reflections.
 */

import * as THREE from 'three';
import { PlayerCar } from './player.js';
import { TrafficManager } from './traffic.js';
import { EffectsManager } from './effects.js';

export const GameState = Object.freeze({
  MENU: 'menu',
  GARAGE: 'garage',
  COUNTDOWN: 'countdown',
  PLAYING: 'playing',
  PAUSED: 'paused',
  GAMEOVER: 'gameover',
  SETTINGS: 'settings',
});

const ROAD_WIDTH = 13.6;
const SEG_LEN = 60;
const SEG_COUNT = 6; // 360m continuous highway

function createSkyTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Rich coastal sunset-to-twilight automotive horizon gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#091122');
  grad.addColorStop(0.28, '#14243e');
  grad.addColorStop(0.46, '#2d3f5e');
  grad.addColorStop(0.57, '#7c4c4f');
  grad.addColorStop(0.64, '#d9783e');
  grad.addColorStop(0.69, '#f6b35e');
  grad.addColorStop(0.73, '#4c3b47');
  grad.addColorStop(0.85, '#191d26');
  grad.addColorStop(1.0, '#0b0e14');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle horizontal atmospheric cloud bands near sunset
  ctx.globalAlpha = 0.14;
  for (let i = 0; i < 16; i++) {
    const y = 180 + Math.random() * 145;
    const h = 4 + Math.random() * 10;
    const x = Math.random() * 340;
    const w = 100 + Math.random() * 200;
    ctx.fillStyle = i % 2 === 0 ? '#ffd28e' : '#3a4661';
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1.0;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAsphaltTextures() {
  // Albedo canvas (512x512 tiled per 20m length)
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Deep slate-charcoal asphalt base
  ctx.fillStyle = '#20242c';
  ctx.fillRect(0, 0, 512, 512);

  // Fine aggregate tarmac grain
  for (let i = 0; i < 24000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 24 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Very subtle feathered tire wear tracks along each of the 3 lanes
  const laneFracs = [
    (6.8 - 3.6) / 13.6,
    6.8 / 13.6,
    (6.8 + 3.6) / 13.6,
  ];
  for (const frac of laneFracs) {
    const lx = frac * 512;
    const gL = ctx.createLinearGradient(lx - 38, 0, lx - 6, 0);
    gL.addColorStop(0, 'rgba(10, 12, 16, 0)');
    gL.addColorStop(0.5, 'rgba(10, 12, 16, 0.14)');
    gL.addColorStop(1, 'rgba(10, 12, 16, 0)');
    ctx.fillStyle = gL;
    ctx.fillRect(lx - 38, 0, 32, 512);

    const gR = ctx.createLinearGradient(lx + 6, 0, lx + 38, 0);
    gR.addColorStop(0, 'rgba(10, 12, 16, 0)');
    gR.addColorStop(0.5, 'rgba(10, 12, 16, 0.14)');
    gR.addColorStop(1, 'rgba(10, 12, 16, 0)');
    ctx.fillStyle = gR;
    ctx.fillRect(lx + 6, 0, 32, 512);
  }

  // Shoulder rumble strip accents
  const leftEdge = ((6.8 - 5.5) / 13.6) * 512;
  const rightEdge = ((6.8 + 5.5) / 13.6) * 512;
  for (let y = 0; y < 512; y += 32) {
    ctx.fillStyle = (y / 32) % 2 === 0 ? '#9fa7b2' : '#7a312c';
    ctx.fillRect(leftEdge - 8, y, 6, 22);
    ctx.fillRect(rightEdge + 2, y, 6, 22);
  }

  // Crisp solid white outer lane boundary lines
  ctx.fillStyle = '#dde3ea';
  ctx.fillRect(leftEdge, 0, 6, 512);
  ctx.fillRect(rightEdge - 6, 0, 6, 512);

  // Crisp dashed lane divider lines separating the 3 lanes
  const div1 = ((6.8 - 1.8) / 13.6) * 512;
  const div2 = ((6.8 + 1.8) / 13.6) * 512;
  ctx.fillStyle = '#eaf0f6';
  for (let y = 0; y < 512; y += 128) {
    ctx.fillRect(div1 - 3, y + 18, 6, 72);
    ctx.fillRect(div2 - 3, y + 18, 6, 72);
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 3); // 3 repeats per 60m segment = 20m per repeat
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  // Roughness map (subtle worn tire paths reflect dusk sky naturally)
  const rc = document.createElement('canvas');
  rc.width = 256;
  rc.height = 256;
  const rctx = rc.getContext('2d');
  rctx.fillStyle = '#d4d4d4';
  rctx.fillRect(0, 0, 256, 256);
  for (const frac of laneFracs) {
    const lx = frac * 256;
    const rg = rctx.createLinearGradient(lx - 20, 0, lx + 20, 0);
    rg.addColorStop(0, '#d4d4d4');
    rg.addColorStop(0.25, '#aaaaaa');
    rg.addColorStop(0.5, '#c2c2c2');
    rg.addColorStop(0.75, '#aaaaaa');
    rg.addColorStop(1, '#d4d4d4');
    rctx.fillStyle = rg;
    rctx.fillRect(lx - 20, 0, 40, 256);
  }
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1, 3);

  return { map, roughnessMap };
}

function createBuildingTexture(variant = 0) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');

  const baseColors = ['#18202c', '#1e2530', '#161b24'];
  ctx.fillStyle = baseColors[variant % baseColors.length];
  ctx.fillRect(0, 0, 128, 256);

  // Illuminated dusk office windows
  const rows = 20;
  const cols = 8;
  for (let r = 1; r < rows - 1; r++) {
    for (let col = 1; col < cols - 1; col++) {
      const lit = Math.random();
      if (lit > 0.62) {
        ctx.fillStyle = lit > 0.88 ? '#ffd699' : '#6f9ec4';
        ctx.fillRect(col * 15 + 2, r * 12 + 3, 9, 6);
      } else {
        ctx.fillStyle = '#11161f';
        ctx.fillRect(col * 15 + 2, r * 12 + 3, 9, 6);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSignTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#0d4f3c';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#e8eef2';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('REAL DRIVE  HWY 01', 256, 54);

  ctx.fillStyle = '#7ce8ff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('↓   COASTAL EXPRESS   ↓', 256, 94);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLampPoolTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(255, 224, 175, 0.32)');
  g.addColorStop(0.45, 'rgba(255, 200, 140, 0.12)');
  g.addColorStop(1.0, 'rgba(255, 190, 120, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class RealDriveGame {
  constructor({ canvas, storage, garage, audio, callbacks }) {
    this.canvas = canvas;
    this.storage = storage;
    this.garage = garage;
    this.audio = audio;
    this.callbacks = callbacks || {};

    this.state = GameState.MENU;
    this.lowGraphics = storage.getData().lowGraphics;

    // Gameplay metrics
    this.distance = 0; // meters
    this.score = 0;
    this.nearMissBonus = 0;
    this.nearMissCombo = 0;
    this.comboTimer = 0;
    this.countdownTimer = 0;
    this.lastCountdownInt = 0;
    this.holdNitro = false;
    this.crashSlowMoTimer = 0;
    this.pendingGameOver = false;

    // Timing & adaptive DPR
    this.rafId = null;
    this.lastFrameTime = 0;
    this.menuTime = 0;
    this.garageAngle = 0.68;
    this.smoothedFrameMs = 16.6;
    this.currentDpr = 1;
    this.dprAdjustTimer = 0;

    // Camera state
    this.camPos = new THREE.Vector3(0, 3.2, 8.2);
    this.camLook = new THREE.Vector3(0, 1.0, -20);
    this.camFov = 58;

    this._initRenderer();
    this._initScene();
    this._initEnvironment();
    this._initRoadSegments();

    // Player & systems
    this.player = new PlayerCar(this.garage.getSelectedVehicle(), this.lowGraphics);
    this.scene.add(this.player.mesh);

    this.traffic = new TrafficManager(this.scene, this.lowGraphics ? 14 : 18);
    this.effects = new EffectsManager(this.scene, 36, 30);

    this._bindEvents();
    this._applyGraphicsMode(this.lowGraphics);
    this._startLoop();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !this.lowGraphics,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !this.lowGraphics;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.currentDpr = this._getMaxDpr();
    this.renderer.setPixelRatio(this.currentDpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
  }

  _getMaxDpr() {
    const devDpr = window.devicePixelRatio || 1;
    return this.lowGraphics ? Math.min(devDpr, 1.0) : Math.min(devDpr, 1.65);
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x3a3242, 0.0058);

    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(58, aspect, 0.4, 420);
    this.camera.position.copy(this.camPos);
  }

  _initEnvironment() {
    // Sky dome
    const skyTex = createSkyTexture();
    const skyGeo = new THREE.SphereGeometry(320, 24, 16);
    const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    // Soft radial sunset solar corona glow on the distant horizon (-Z)
    const sunCanvas = document.createElement('canvas');
    sunCanvas.width = 256;
    sunCanvas.height = 256;
    const sctx = sunCanvas.getContext('2d');
    const sg = sctx.createRadialGradient(128, 128, 8, 128, 128, 124);
    sg.addColorStop(0.0, 'rgba(255, 240, 200, 0.95)');
    sg.addColorStop(0.18, 'rgba(255, 198, 118, 0.72)');
    sg.addColorStop(0.42, 'rgba(235, 128, 68, 0.28)');
    sg.addColorStop(0.75, 'rgba(180, 78, 56, 0.08)');
    sg.addColorStop(1.0, 'rgba(120, 48, 48, 0.0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 256, 256);
    const sunTex = new THREE.CanvasTexture(sunCanvas);
    sunTex.colorSpace = THREE.SRGBColorSpace;
    const sunSpriteMat = new THREE.SpriteMaterial({
      map: sunTex,
      fog: false,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sunGlow = new THREE.Sprite(sunSpriteMat);
    sunGlow.scale.set(115, 115, 1);
    sunGlow.position.set(-22, 24, -270);
    this.scene.add(sunGlow);

    // Procedural PMREM environment map so car clearcoat reflects sunset sky realistically!
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      const envSky = new THREE.Mesh(new THREE.SphereGeometry(20, 16, 12), skyMat);
      envScene.add(envSky);
      const envRT = pmrem.fromScene(envScene, 0.04);
      this.scene.environment = envRT.texture;
      pmrem.dispose();
    } catch {
      // Fallback safely on rare constrained WebGL contexts
    }

    // Lighting rig: cool sky hemisphere + warm low-angle dusk sun + crisp rear rim fill
    this.hemiLight = new THREE.HemisphereLight(0x8bb2e0, 0x3b2c2a, 1.12);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffbe82, 2.45);
    this.sunLight.position.set(-22, 28, -32);
    this.sunLight.castShadow = !this.lowGraphics;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 95;
    this.sunLight.shadow.camera.left = -16;
    this.sunLight.shadow.camera.right = 16;
    this.sunLight.shadow.camera.top = 24;
    this.sunLight.shadow.camera.bottom = -16;
    this.sunLight.shadow.bias = -0.0008;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Cool steel rim fill from behind camera so car bodywork & curves gleam
    this.rimLight = new THREE.DirectionalLight(0x80b8f0, 1.15);
    this.rimLight.position.set(14, 11, 22);
    this.scene.add(this.rimLight);

    // Vast dark ground plane flanking highway to horizon
    const groundGeo = new THREE.PlaneGeometry(420, 480);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.96, metalness: 0.05 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.set(0, -0.08, -140);
    this.scene.add(ground);

    // Distant coastal mountain ridge silhouette for horizon depth
    const mountainGeo = new THREE.ConeGeometry(42, 34, 5);
    const mountainMat = new THREE.MeshBasicMaterial({ color: 0x1d202e });
    const ridgeGroup = new THREE.Group();
    const mCoords = [
      [-140, 12, -260, 1.9, 1.2],
      [-70, 10, -275, 1.4, 0.9],
      [85, 14, -270, 1.7, 1.3],
      [155, 16, -255, 2.0, 1.5],
      [10, 8, -285, 1.2, 0.7],
    ];
    for (const [x, y, z, sx, sy] of mCoords) {
      const m = new THREE.Mesh(mountainGeo, mountainMat);
      m.position.set(x, y - 10, z);
      m.scale.set(sx, sy, 1);
      ridgeGroup.add(m);
    }
    this.scene.add(ridgeGroup);
  }

  _initRoadSegments() {
    this.roadSegments = [];
    const { map: roadMap, roughnessMap: roadRough } = createAsphaltTextures();
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadMap,
      roughnessMap: roadRough,
      roughness: 0.78,
      metalness: 0.14,
    });
    const roadGeo = new THREE.PlaneGeometry(ROAD_WIDTH, SEG_LEN);
    roadGeo.rotateX(-Math.PI / 2);

    // Shared prop materials & geometries
    const barrierMat = new THREE.MeshStandardMaterial({ color: 0x676d75, roughness: 0.85, metalness: 0.12 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0xa2abb8, roughness: 0.35, metalness: 0.78 });
    const refRedMat = new THREE.MeshBasicMaterial({ color: 0xff453a });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x363d47, roughness: 0.5, metalness: 0.72 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe8c2 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 0.92 });
    const foliageMat1 = new THREE.MeshStandardMaterial({ color: 0x1e3829, roughness: 0.88 });
    const foliageMat2 = new THREE.MeshStandardMaterial({ color: 0x264430, roughness: 0.88 });
    const lampPoolTex = createLampPoolTexture();
    const lampPoolMat = new THREE.MeshBasicMaterial({
      map: lampPoolTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.75,
    });
    const buildingMats = [
      new THREE.MeshStandardMaterial({ map: createBuildingTexture(0), roughness: 0.6, metalness: 0.28 }),
      new THREE.MeshStandardMaterial({ map: createBuildingTexture(1), roughness: 0.6, metalness: 0.28 }),
      new THREE.MeshStandardMaterial({ map: createBuildingTexture(2), roughness: 0.6, metalness: 0.28 }),
    ];
    const signMat = new THREE.MeshBasicMaterial({ map: createSignTexture() });

    const barrierGeo = new THREE.BoxGeometry(0.55, 0.78, SEG_LEN);
    const railGeo = new THREE.BoxGeometry(0.14, 0.18, SEG_LEN);
    const refGeo = new THREE.BoxGeometry(0.08, 0.14, 0.28);
    const poleShaftGeo = new THREE.CylinderGeometry(0.09, 0.14, 6.8, 6);
    const poleArmGeo = new THREE.BoxGeometry(2.6, 0.1, 0.14);
    const bulbGeo = new THREE.BoxGeometry(0.62, 0.08, 0.26);
    const lampPoolGeo = new THREE.PlaneGeometry(8.5, 11.5);
    lampPoolGeo.rotateX(-Math.PI / 2);

    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.26, 1.8, 5);
    const cone1Geo = new THREE.ConeGeometry(1.75, 4.2, 6);
    const cone2Geo = new THREE.ConeGeometry(1.25, 3.2, 6);
    const buildGeo = new THREE.BoxGeometry(1, 1, 1);

    this.lampPools = [];

    for (let i = 0; i < SEG_COUNT; i++) {
      const seg = new THREE.Group();
      const zCenter = 15 - i * SEG_LEN;
      seg.position.z = zCenter;

      // Asphalt plane
      const road = new THREE.Mesh(roadGeo, roadMat);
      road.receiveShadow = true;
      seg.add(road);

      // Left & right concrete Jersey barriers + metallic top guardrail
      for (const s of [-1, 1]) {
        const bx = s * (ROAD_WIDTH / 2 + 0.28);
        const bar = new THREE.Mesh(barrierGeo, barrierMat);
        bar.position.set(bx, 0.39, 0);
        bar.receiveShadow = true;
        seg.add(bar);

        const rail = new THREE.Mesh(railGeo, railMat);
        rail.position.set(bx - s * 0.14, 0.92, 0);
        seg.add(rail);

        // Reflectors every 12m
        for (let rz = -24; rz <= 24; rz += 12) {
          const rf = new THREE.Mesh(refGeo, refRedMat);
          rf.position.set(bx - s * 0.28, 0.62, rz);
          seg.add(rf);
        }
      }

      // Street lights (2 pairs per 60m segment)
      for (const lz of [-15, 15]) {
        for (const s of [-1, 1]) {
          const px = s * (ROAD_WIDTH / 2 + 0.65);
          const shaft = new THREE.Mesh(poleShaftGeo, poleMat);
          shaft.position.set(px, 3.4, lz);
          seg.add(shaft);

          const arm = new THREE.Mesh(poleArmGeo, poleMat);
          arm.position.set(px - s * 1.15, 6.72, lz);
          seg.add(arm);

          const bulb = new THREE.Mesh(bulbGeo, bulbMat);
          bulb.position.set(px - s * 2.15, 6.64, lz);
          seg.add(bulb);

          const pool = new THREE.Mesh(lampPoolGeo, lampPoolMat);
          pool.position.set(px - s * 2.6, 0.03, lz);
          seg.add(pool);
          this.lampPools.push(pool);
        }
      }

      // Roadside cypress/pine trees flanking both sides
      for (let t = 0; t < 4; t++) {
        for (const s of [-1, 1]) {
          const tz = -26 + t * 15 + (Math.random() - 0.5) * 5;
          const tx = s * (ROAD_WIDTH / 2 + 3.8 + Math.random() * 6.5);
          const scale = 0.8 + Math.random() * 0.55;
          const tree = new THREE.Group();
          const tr = new THREE.Mesh(trunkGeo, trunkMat);
          tr.position.y = 0.9;
          const c1 = new THREE.Mesh(cone1Geo, t % 2 === 0 ? foliageMat1 : foliageMat2);
          c1.position.y = 3.2;
          const c2 = new THREE.Mesh(cone2Geo, t % 2 === 0 ? foliageMat2 : foliageMat1);
          c2.position.y = 5.1;
          tree.add(tr, c1, c2);
          tree.position.set(tx, -0.05, tz);
          tree.scale.setScalar(scale);
          seg.add(tree);
        }
      }

      // Distant city skyline buildings (strong depth & speed parallax)
      for (const s of [-1, 1]) {
        for (let b = 0; b < 2; b++) {
          const w = 10 + Math.random() * 11;
          const d = 10 + Math.random() * 11;
          const h = 18 + Math.random() * 34;
          const bm = buildingMats[(i + b + (s > 0 ? 1 : 0)) % buildingMats.length];
          const bld = new THREE.Mesh(buildGeo, bm);
          bld.scale.set(w, h, d);
          bld.position.set(s * (26 + Math.random() * 18), h / 2 - 0.1, -15 + b * 30 + (Math.random() - 0.5) * 8);
          seg.add(bld);
        }
      }

      // Highway overhead gantry signboard every 3rd segment (180m)
      if (i % 3 === 1) {
        const gantry = new THREE.Group();
        const postGeo = new THREE.BoxGeometry(0.45, 7.6, 0.45);
        const beamGeo = new THREE.BoxGeometry(ROAD_WIDTH + 3.6, 0.48, 0.52);
        const boardGeo = new THREE.BoxGeometry(9.2, 2.25, 0.18);
        const postL = new THREE.Mesh(postGeo, poleMat);
        postL.position.set(-(ROAD_WIDTH / 2 + 1.4), 3.8, 0);
        const postR = postL.clone();
        postR.position.x = -postL.position.x;
        const beam = new THREE.Mesh(beamGeo, poleMat);
        beam.position.set(0, 7.2, 0);
        const board = new THREE.Mesh(boardGeo, signMat);
        board.position.set(0, 7.1, 0.25);
        gantry.add(postL, postR, beam, board);
        gantry.position.z = 5;
        seg.add(gantry);
      }

      this.scene.add(seg);
      this.roadSegments.push(seg);
    }
  }

  _bindEvents() {
    this._onResize = () => {
      const w = window.innerWidth;
      const h = Math.max(1, window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.currentDpr = this._getMaxDpr();
      this.renderer.setPixelRatio(this.currentDpr);
      this.renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', this._onResize);

    // Pause cleanly if player switches apps/tabs on mobile
    this._onVisibility = () => {
      if (document.hidden && (this.state === GameState.PLAYING || this.state === GameState.COUNTDOWN)) {
        this.pause();
      }
      this.lastFrameTime = performance.now();
    };
    document.addEventListener('visibilitychange', this._onVisibility);
  }

  _applyGraphicsMode(low) {
    this.lowGraphics = Boolean(low);
    this.renderer.shadowMap.enabled = !this.lowGraphics;
    this.sunLight.castShadow = !this.lowGraphics;
    this.currentDpr = this._getMaxDpr();
    this.renderer.setPixelRatio(this.currentDpr);
    this.scene.fog.density = this.lowGraphics ? 0.0068 : 0.0056;
    for (const p of this.lampPools) {
      p.visible = !this.lowGraphics;
    }
    if (this.player) {
      this.player.setVehicle(this.garage.getSelectedVehicle(), this.lowGraphics);
    }
  }

  setLowGraphics(low) {
    this.storage.setLowGraphics(low);
    this._applyGraphicsMode(low);
  }

  setState(newState) {
    this.state = newState;
    if (this.callbacks.onStateChange) {
      this.callbacks.onStateChange(newState);
    }
  }

  openMenu() {
    this.player.setVehicle(this.garage.getSelectedVehicle(), this.lowGraphics);
    this.player.reset();
    this.traffic.reset();
    this.effects.reset();
    this.holdNitro = false;
    this.audio.updateEngine(0, false, false, false);
    this.setState(GameState.MENU);
  }

  openGarage() {
    this.garage.setPreviewById(this.garage.getSelectedVehicle().id);
    this.player.setVehicle(this.garage.getPreviewVehicle(), this.lowGraphics);
    this.player.reset();
    this.traffic.reset();
    this.effects.reset();
    this.garageAngle = 0.65;
    this.audio.updateEngine(0, false, false, false);
    this.setState(GameState.GARAGE);
  }

  previewGarageVehicle(vehicleConfig) {
    this.player.setVehicle(vehicleConfig, this.lowGraphics);
    this.player.reset();
  }

  openSettings(returnState = GameState.MENU) {
    this.settingsReturnState = returnState;
    this.setState(GameState.SETTINGS);
  }

  closeSettings() {
    this.setState(this.settingsReturnState || GameState.MENU);
  }

  startRace() {
    this.audio.unlock();
    const selected = this.garage.getSelectedVehicle();
    this.player.setVehicle(selected, this.lowGraphics);
    this.player.reset();
    this.traffic.reset();
    this.effects.reset();

    this.distance = 0;
    this.score = 0;
    this.nearMissBonus = 0;
    this.nearMissCombo = 0;
    this.comboTimer = 0;
    this.holdNitro = false;
    this.pendingGameOver = false;
    this.crashSlowMoTimer = 0;

    this.countdownTimer = 2.99;
    this.lastCountdownInt = 4;
    if (this.callbacks.onHudUpdate) {
      this.callbacks.onHudUpdate({
        speedKmh: 0,
        distance: 0,
        score: 0,
        nitro: 100,
        nitroActive: false,
        nitroReady: true,
        force: true,
      });
    }
    this.setState(GameState.COUNTDOWN);
  }

  pause() {
    if (this.state === GameState.PLAYING || this.state === GameState.COUNTDOWN) {
      this.prevPlayState = this.state;
      this.holdNitro = false;
      this.player.setBraking(false);
      this.audio.updateEngine(0, false, false, false);
      this.setState(GameState.PAUSED);
    }
  }

  resume() {
    if (this.state === GameState.PAUSED) {
      this.lastFrameTime = performance.now();
      this.setState(this.prevPlayState || GameState.PLAYING);
    }
  }

  togglePause() {
    if (this.state === GameState.PLAYING || this.state === GameState.COUNTDOWN) {
      this.pause();
    } else if (this.state === GameState.PAUSED) {
      this.resume();
    }
  }

  // Player controls API
  steerLeft() {
    if (this.state !== GameState.PLAYING) return;
    if (this.player.moveLeft()) {
      this.audio.playLaneSwitch();
    }
  }

  steerRight() {
    if (this.state !== GameState.PLAYING) return;
    if (this.player.moveRight()) {
      this.audio.playLaneSwitch();
    }
  }

  setBraking(active) {
    if (this.state !== GameState.PLAYING) {
      this.player.setBraking(false);
      return;
    }
    this.player.setBraking(active);
  }

  triggerNitro() {
    if (this.state !== GameState.PLAYING) return;
    if (this.player.tryActivateNitro()) {
      this.audio.playNitroIgnite();
      this.effects.addShake(0.28);
    }
  }

  setHoldNitro(active) {
    this.holdNitro = Boolean(active);
  }

  _scrollRoad(speed, dt) {
    const move = speed * dt;
    for (const seg of this.roadSegments) {
      seg.position.z += move;
      if (seg.position.z > SEG_LEN * 1.15) {
        seg.position.z -= SEG_LEN * SEG_COUNT;
      }
    }
  }

  _adaptResolution(dt) {
    // Only adapt dynamically during active gameplay in High Graphics mode
    if (this.lowGraphics || this.state !== GameState.PLAYING) return;
    const ms = dt * 1000;
    this.smoothedFrameMs = this.smoothedFrameMs * 0.94 + ms * 0.06;
    this.dprAdjustTimer += dt;
    if (this.dprAdjustTimer < 2.0) return;
    this.dprAdjustTimer = 0;

    const maxDpr = this._getMaxDpr();
    if (this.smoothedFrameMs > 26 && this.currentDpr > 0.85) {
      this.currentDpr = Math.max(0.85, this.currentDpr - 0.15);
      this.renderer.setPixelRatio(this.currentDpr);
    } else if (this.smoothedFrameMs < 18.5 && this.currentDpr < maxDpr) {
      this.currentDpr = Math.min(maxDpr, this.currentDpr + 0.1);
      this.renderer.setPixelRatio(this.currentDpr);
    }
  }

  _finalizeGameOver() {
    const finalScore = Math.floor(this.score);
    const isNewBest = this.storage.recordRun({ score: finalScore, distance: this.distance });
    const newlyUnlocked = this.garage.checkUnlocks();
    this.audio.updateEngine(0, false, false, false);
    this.audio.playGameOver();
    if (newlyUnlocked.length > 0) {
      setTimeout(() => this.audio.playUnlock(), 450);
    }
    this.setState(GameState.GAMEOVER);
    if (this.callbacks.onGameOver) {
      this.callbacks.onGameOver({
        score: finalScore,
        distance: this.distance,
        bestScore: this.storage.getData().bestScore,
        isNewBest,
        newlyUnlocked,
      });
    }
  }

  _updateCamera(dt) {
    const isPortrait = window.innerHeight > window.innerWidth * 1.1;
    let targetPos = new THREE.Vector3();
    let targetLook = new THREE.Vector3();
    let targetFov = isPortrait ? 68 : 58;

    if (this.state === GameState.MENU) {
      // Dramatic low hero showcase positioned cleanly in the right-center frame
      this.menuTime += dt;
      const sway = Math.sin(this.menuTime * 0.35) * 0.7;
      targetPos.set(4.1 + sway, 1.85 + Math.sin(this.menuTime * 0.5) * 0.1, 6.2);
      targetLook.set(-1.55, 0.74, -0.9);
      targetFov = isPortrait ? 58 : 44;
    } else if (this.state === GameState.GARAGE) {
      // Smooth 3/4 automotive turntable showcase framed clear of the right-hand panel
      this.garageAngle += dt * 0.36;
      const radius = isPortrait ? 7.6 : 6.8;
      const camX = Math.sin(this.garageAngle) * radius;
      const camZ = Math.cos(this.garageAngle) * radius;
      targetPos.set(camX, 1.82, camZ);
      // Offset look target to camera's right vector so car renders comfortably in left open zone
      if (isPortrait) {
        targetLook.set(0, 0.35, 0);
      } else {
        const rightX = Math.cos(this.garageAngle) * 1.15;
        const rightZ = -Math.sin(this.garageAngle) * 1.15;
        targetLook.set(rightX, 0.72, rightZ);
      }
      targetFov = isPortrait ? 54 : 43;
    } else if (this.state === GameState.COUNTDOWN) {
      const frac = 1 - this.countdownTimer / 3.0;
      targetPos.set(this.player.x * 0.5, 2.5 + frac * 0.55, 6.2 + frac * 1.4);
      targetLook.set(this.player.x * 0.5, 1.0, -18);
      targetFov = isPortrait ? 68 : 56;
    } else {
      // Dynamic chase camera with lateral follow lag, speed zoom, and nitro FOV punch
      const speedNorm = Math.max(0, Math.min(1, (this.player.speed - 28) / 56));
      const shake = this.effects.getShakeOffset(this.player.speed, this.player.nitroActive);

      targetPos.set(
        this.player.x * 0.78 + shake.x,
        2.95 + speedNorm * 0.25 + shake.y,
        7.35 + speedNorm * 0.95 + (this.player.nitroActive ? 0.55 : 0)
      );
      targetLook.set(this.player.x * 0.88, 1.05, -24);
      targetFov = (isPortrait ? 70 : 58) + speedNorm * 10 + (this.player.nitroActive ? 10 : 0);
    }

    const posLerp = this.state === GameState.PLAYING ? Math.min(1, 9.5 * dt) : Math.min(1, 4.5 * dt);
    this.camPos.lerp(targetPos, posLerp);
    this.camLook.lerp(targetLook, Math.min(1, 10 * dt));
    this.camFov += (targetFov - this.camFov) * Math.min(1, 6.5 * dt);

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    if (Math.abs(this.camera.fov - this.camFov) > 0.05) {
      this.camera.fov = this.camFov;
      this.camera.updateProjectionMatrix();
    }
  }

  _startLoop() {
    this.lastFrameTime = performance.now();
    const tick = (now) => {
      this.rafId = requestAnimationFrame(tick);
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      this._update(dt);
      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  _update(dt) {
    if (this.state === GameState.PAUSED) {
      return;
    }

    if (this.state === GameState.MENU) {
      // Gentle living highway ambience behind main menu
      this._scrollRoad(18, dt);
      this.player.update(dt, 0, false, false);
      const wSpin = (18 / 0.34) * dt;
      for (const w of this.player.mesh.userData.wheels) {
        w.userData.spinGroup.rotation.x -= wSpin;
      }
      this._updateCamera(dt);
      return;
    }

    if (this.state === GameState.GARAGE || this.state === GameState.SETTINGS) {
      this.player.update(dt, 0, false, false);
      this._updateCamera(dt);
      return;
    }

    if (this.state === GameState.COUNTDOWN) {
      this.countdownTimer -= dt;
      const currentInt = Math.ceil(this.countdownTimer);
      if (currentInt < this.lastCountdownInt && currentInt >= 1) {
        this.lastCountdownInt = currentInt;
        this.audio.playCountdownBeep(false);
        if (this.callbacks.onCountdownTick) {
          this.callbacks.onCountdownTick(String(currentInt));
        }
      }
      this._scrollRoad(14, dt);
      this.player.update(dt, 0, false, false);
      this._updateCamera(dt);

      if (this.countdownTimer <= 0) {
        this.audio.playCountdownBeep(true);
        if (this.callbacks.onCountdownTick) {
          this.callbacks.onCountdownTick('GO!');
        }
        this.setState(GameState.PLAYING);
      }
      return;
    }

    if (this.state === GameState.PLAYING) {
      // Dramatic brief slow-mo impact moment after crash before Game Over modal
      const simDt = this.pendingGameOver ? dt * 0.32 : dt;

      this.player.update(simDt, this.distance, true, this.holdNitro);
      this._scrollRoad(this.player.speed, simDt);

      const { hitVehicle, nearMissCount } = this.traffic.update(
        simDt,
        this.player.speed,
        this.player.getAABB(),
        this.player.lane,
        this.distance,
        !this.pendingGameOver
      );

      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.nearMissCombo = 0;
      }

      if (!this.pendingGameOver) {
        this.distance += this.player.speed * simDt;
        const speedMult = 1 + (this.player.speed - 28) / 48 + (this.player.nitroActive ? 0.45 : 0);
        this.score += this.player.speed * simDt * 0.9 * speedMult;

        if (nearMissCount > 0) {
          this.nearMissCombo += nearMissCount;
          this.comboTimer = 3.2;
          const pts = 150 * this.nearMissCombo * nearMissCount;
          this.score += pts;
          this.nearMissBonus += pts;
          this.player.addNitro(14 * nearMissCount);
          this.audio.playNearMiss();
          this.effects.addShake(0.14);
          if (this.callbacks.onNearMiss) {
            this.callbacks.onNearMiss(pts, this.nearMissCombo);
          }
        }

        if (hitVehicle) {
          this.pendingGameOver = true;
          this.crashSlowMoTimer = 0.85;
          const impactSide = this.player.x < hitVehicle.x ? -1 : 1;
          this.player.triggerCrash(impactSide);
          this.effects.addShake(1.1);
          this.effects.spawnCollisionSparks(
            (this.player.x + hitVehicle.x) * 0.5,
            0.75,
            -1.4,
            34
          );
          this.audio.playCollision();
        }
      } else {
        this.crashSlowMoTimer -= dt;
        if (this.crashSlowMoTimer <= 0) {
          this._finalizeGameOver();
        }
      }

      this.effects.update(simDt, this.player.speed, this.player.nitroActive, true, this.lowGraphics);

      const speedRatio = this.player.speed / Math.max(1, this.player.config.maxBaseSpeed);
      this.audio.updateEngine(speedRatio, !this.pendingGameOver, this.player.nitroActive, this.player.braking);

      this._updateCamera(dt);
      this._adaptResolution(dt);

      if (this.callbacks.onHudUpdate) {
        this.callbacks.onHudUpdate({
          speedKmh: this.player.getSpeedKmh(),
          distance: this.distance,
          score: Math.floor(this.score),
          nitro: this.player.nitroCharge,
          nitroActive: this.player.nitroActive,
          nitroReady: this.player.nitroCharge >= 25 && this.player.nitroCooldown <= 0,
        });
      }
      return;
    }

    if (this.state === GameState.GAMEOVER) {
      this.effects.update(dt * 0.5, 0, false, false, this.lowGraphics);
      this._updateCamera(dt);
    }
  }
}
