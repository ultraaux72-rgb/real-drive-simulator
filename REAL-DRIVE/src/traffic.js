/**
 * traffic.js — Object-pooled sculpted traffic vehicles & fair 3-lane spawner
 * Guarantees at least one escapable lane at every Z slice.
 */

import * as THREE from 'three';
import { LANE_POSITIONS, getContactShadowTexture } from './player.js';

const TRAFFIC_COLORS = [
  0xc8cfd8, // Metallic silver
  0x2c3f54, // Slate navy
  0x6b222a, // Deep burgundy
  0x2d4a43, // Dark teal
  0x595e66, // Graphite
  0x8a7d6b, // Warm champagne
  0xdad7cf, // Pearl cream
  0x36495c, // Steel blue
  0x9a4b25, // Burnt copper
  0x3e4738, // Matte olive
];

// Shared materials across all pooled traffic vehicles to minimize draw calls / shader compiles
const _tMats = {
  glass: new THREE.MeshStandardMaterial({ color: 0x0c1420, roughness: 0.14, metalness: 0.7 }),
  darkTrim: new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.72, metalness: 0.25 }),
  tire: new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.9 }),
  rim: new THREE.MeshStandardMaterial({ color: 0x9aa4b0, roughness: 0.35, metalness: 0.8 }),
  headlight: new THREE.MeshBasicMaterial({ color: 0xf4f2dd }),
  taillight: new THREE.MeshStandardMaterial({
    color: 0xe62020,
    emissive: 0xcc1111,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  }),
  shadow: null,
};

function getTrafficShadowMat() {
  if (!_tMats.shadow) {
    _tMats.shadow = new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    });
  }
  return _tMats.shadow;
}

// Shared wheel geometry for traffic
const _trafficWheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10);
_trafficWheelGeo.rotateZ(Math.PI / 2);
const _trafficRimGeo = new THREE.CylinderGeometry(0.20, 0.20, 0.23, 8);
_trafficRimGeo.rotateZ(Math.PI / 2);

function makeTrafficWheel(x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.add(new THREE.Mesh(_trafficWheelGeo, _tMats.tire));
  g.add(new THREE.Mesh(_trafficRimGeo, _tMats.rim));
  return g;
}

/**
 * Builds sculpted traffic vehicle geometry (sedan, suv, hatchback, van) — no plain placeholder boxes.
 */
function buildTrafficMesh(type, colorHex) {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.34,
    metalness: type === 'van' ? 0.25 : 0.62,
  });

  let len = 4.3;
  let wid = 1.78;
  let bodyH = 0.62;
  let cabH = 0.54;
  let cabL = 2.0;
  let cabZ = 0.1;

  if (type === 'suv') {
    len = 4.65; wid = 1.92; bodyH = 0.78; cabH = 0.64; cabL = 2.75; cabZ = 0.38;
  } else if (type === 'van') {
    len = 5.35; wid = 2.02; bodyH = 1.48; cabH = 0.42; cabL = 1.4; cabZ = -1.45;
  } else if (type === 'hatch') {
    len = 3.85; wid = 1.72; bodyH = 0.58; cabH = 0.54; cabL = 2.15; cabZ = 0.32;
  }

  // Ground contact shadow
  const shGeo = new THREE.PlaneGeometry(wid + 0.75, len + 0.85);
  shGeo.rotateX(-Math.PI / 2);
  const sh = new THREE.Mesh(shGeo, getTrafficShadowMat());
  sh.position.y = 0.02;
  group.add(sh);

  if (type === 'van') {
    // Sculpted delivery van: rear cargo box + sloped front cab
    const cargoGeo = new THREE.BoxGeometry(wid, 1.85, 3.65);
    const cargo = new THREE.Mesh(cargoGeo, bodyMat);
    cargo.position.set(0, 0.35 + 0.925, 0.68);
    group.add(cargo);

    // Side accent stripe on cargo bay
    const stripeGeo = new THREE.BoxGeometry(wid + 0.02, 0.16, 3.55);
    const stripe = new THREE.Mesh(stripeGeo, _tMats.darkTrim);
    stripe.position.set(0, 1.05, 0.68);
    group.add(stripe);

    const hoodGeo = new THREE.BoxGeometry(wid * 0.94, 0.72, 1.45);
    const hood = new THREE.Mesh(hoodGeo, bodyMat);
    hood.position.set(0, 0.64, -1.8);
    group.add(hood);

    const windGeo = new THREE.BoxGeometry(wid * 0.88, 0.64, 0.78);
    const wind = new THREE.Mesh(windGeo, _tMats.glass);
    wind.position.set(0, 1.24, -1.55);
    wind.rotation.x = 0.38;
    group.add(wind);

    const roofCabGeo = new THREE.BoxGeometry(wid * 0.92, 0.25, 0.95);
    const roofCab = new THREE.Mesh(roofCabGeo, bodyMat);
    roofCab.position.set(0, 1.65, -1.18);
    group.add(roofCab);
  } else {
    // Lower body chassis
    const lowerGeo = new THREE.BoxGeometry(wid, bodyH, len);
    const lower = new THREE.Mesh(lowerGeo, bodyMat);
    lower.position.set(0, 0.30 + bodyH / 2, 0);
    group.add(lower);

    // Slightly sloped hood cap for realism
    const hoodSlopeGeo = new THREE.BoxGeometry(wid * 0.9, 0.12, len * 0.3);
    const hoodSlope = new THREE.Mesh(hoodSlopeGeo, bodyMat);
    hoodSlope.position.set(0, 0.30 + bodyH + 0.02, -len * 0.3);
    hoodSlope.rotation.x = -0.1;
    group.add(hoodSlope);

    // Upper greenhouse cabin
    const cabGeo = new THREE.BoxGeometry(wid * 0.84, cabH, cabL);
    const cab = new THREE.Mesh(cabGeo, _tMats.glass);
    cab.position.set(0, 0.30 + bodyH + cabH / 2 - 0.05, cabZ);
    group.add(cab);

    // Painted roof panel
    const roofGeo = new THREE.BoxGeometry(wid * 0.80, 0.07, cabL * 0.76);
    const roof = new THREE.Mesh(roofGeo, bodyMat);
    roof.position.set(0, 0.30 + bodyH + cabH - 0.04, cabZ + (type === 'suv' ? 0.08 : 0.04));
    group.add(roof);

    // Bumpers
    const fBumperGeo = new THREE.BoxGeometry(wid + 0.04, 0.20, 0.18);
    const fBumper = new THREE.Mesh(fBumperGeo, _tMats.darkTrim);
    fBumper.position.set(0, 0.34, -len / 2 + 0.02);
    const rBumper = new THREE.Mesh(fBumperGeo, _tMats.darkTrim);
    rBumper.position.set(0, 0.36, len / 2 - 0.02);
    group.add(fBumper, rBumper);

    // Roof rails for SUV
    if (type === 'suv') {
      const railGeo = new THREE.BoxGeometry(0.05, 0.06, cabL * 0.72);
      const rl = new THREE.Mesh(railGeo, _tMats.rim);
      rl.position.set(-wid * 0.34, 0.30 + bodyH + cabH + 0.02, cabZ + 0.08);
      const rr = rl.clone();
      rr.position.x = -rl.position.x;
      group.add(rl, rr);
    }
  }

  // Headlights (-Z front)
  const hlGeo = new THREE.BoxGeometry(0.32, 0.10, 0.08);
  const hlY = type === 'van' ? 0.68 : 0.62;
  const hlL = new THREE.Mesh(hlGeo, _tMats.headlight);
  hlL.position.set(-wid * 0.34, hlY, -len / 2 - 0.01);
  const hlR = hlL.clone();
  hlR.position.x = -hlL.position.x;
  group.add(hlL, hlR);

  // Taillights (+Z rear — highly readable against dusk highway!)
  const tlGeo = new THREE.BoxGeometry(type === 'van' ? 0.22 : 0.36, type === 'van' ? 0.32 : 0.12, 0.08);
  const tlY = type === 'van' ? 0.85 : 0.68;
  const tlL = new THREE.Mesh(tlGeo, _tMats.taillight);
  tlL.position.set(-wid * 0.36, tlY, len / 2 + 0.01);
  const tlR = tlL.clone();
  tlR.position.x = -tlL.position.x;
  group.add(tlL, tlR);

  // Subtle wheels
  const wheelZ = len * 0.31;
  const wheelX = wid / 2 - 0.05;
  const wheels = [
    makeTrafficWheel(-wheelX, 0.32, -wheelZ),
    makeTrafficWheel(wheelX, 0.32, -wheelZ),
    makeTrafficWheel(-wheelX, 0.32, wheelZ),
    makeTrafficWheel(wheelX, 0.32, wheelZ),
  ];
  wheels.forEach((w) => group.add(w));

  return {
    mesh: group,
    wheels,
    bodyMat,
    hitWidth: wid * 0.88,
    hitLength: len * 0.90,
    type,
  };
}

export class TrafficManager {
  constructor(scene, poolSize = 18) {
    this.scene = scene;
    this.pool = [];
    this.spawnTimer = 0.8;
    this.totalDistance = 0;

    const types = ['sedan', 'sedan', 'suv', 'hatch', 'van', 'sedan', 'hatch', 'suv'];
    for (let i = 0; i < poolSize; i++) {
      const type = types[i % types.length];
      const color = TRAFFIC_COLORS[i % TRAFFIC_COLORS.length];
      const built = buildTrafficMesh(type, color);
      built.mesh.visible = false;
      this.scene.add(built.mesh);

      this.pool.push({
        ...built,
        active: false,
        lane: 0,
        x: 0,
        z: 50,
        speed: 18,
        nearMissAwarded: false,
      });
    }
  }

  reset() {
    for (const v of this.pool) {
      v.active = false;
      v.mesh.visible = false;
      v.nearMissAwarded = false;
    }
    this.spawnTimer = 0.65;
    this.totalDistance = 0;
  }

  _getFreeVehicle() {
    const inactive = this.pool.filter((v) => !v.active);
    if (inactive.length === 0) return null;
    return inactive[Math.floor(Math.random() * inactive.length)];
  }

  _isLaneClearAtZ(lane, targetZ, minGap) {
    for (const v of this.pool) {
      if (!v.active) continue;
      if (v.lane !== lane) continue;
      if (Math.abs(v.z - targetZ) < minGap) return false;
    }
    return true;
  }

  /**
   * Ensures at least 1 of the 3 lanes stays open inside the spawn Z band.
   */
  _occupiedLanesNear(targetZ, band = 26) {
    const occ = new Set();
    for (const v of this.pool) {
      if (!v.active) continue;
      if (Math.abs(v.z - targetZ) < band) occ.add(v.lane);
    }
    return occ;
  }

  _spawnWave(difficulty, playerSpeed) {
    const spawnZ = -195;
    const occ = this._occupiedLanesNear(spawnZ, 30);
    const availableLanes = [0, 1, 2].filter((l) => !occ.has(l));
    if (availableLanes.length === 0) return;

    // Decide 1 or 2 cars per wave depending on difficulty, NEVER blocking all 3 lanes!
    const maxAllowed = Math.min(2 - occ.size, availableLanes.length);
    if (maxAllowed <= 0) return;

    const wantDouble = difficulty > 0.2 && Math.random() < (0.28 + difficulty * 0.42);
    const count = wantDouble ? Math.min(2, maxAllowed) : 1;

    // Shuffle available lanes
    for (let i = availableLanes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [availableLanes[i], availableLanes[j]] = [availableLanes[j], availableLanes[i]];
    }

    const baseTrafficSpeed = 16 + difficulty * 10;

    for (let c = 0; c < count; c++) {
      const lane = availableLanes[c];
      const v = this._getFreeVehicle();
      if (!v) break;

      const zOffset = c === 1 ? -(Math.random() * 12) : 0;
      const z = spawnZ + zOffset;
      if (!this._isLaneClearAtZ(lane, z, 28)) continue;

      v.active = true;
      v.lane = lane;
      v.x = LANE_POSITIONS[lane];
      v.z = z;
      v.nearMissAwarded = false;
      // Vary traffic speeds per vehicle type so overtaking feels natural
      const typeMod = v.type === 'van' ? 0.86 : v.type === 'suv' ? 0.96 : 1.06;
      v.speed = Math.min(playerSpeed * 0.72, (baseTrafficSpeed + Math.random() * 7) * typeMod);

      // Randomize paint color cleanly for variety
      const col = TRAFFIC_COLORS[Math.floor(Math.random() * TRAFFIC_COLORS.length)];
      v.bodyMat.color.setHex(col);

      v.mesh.position.set(v.x, 0, v.z);
      v.mesh.visible = true;
    }
  }

  /**
   * Advances traffic relative to the player moving forward (-Z).
   * Returns { hitVehicle, nearMissCount }
   */
  update(dt, playerSpeed, playerAABB, playerLane, distanceMeters, isPlaying) {
    this.totalDistance = distanceMeters;
    const difficulty = Math.min(1.0, distanceMeters / 2800);
    let hitVehicle = null;
    let nearMissCount = 0;

    if (isPlaying) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this._spawnWave(difficulty, playerSpeed);
        // Spawn cadence scales smoothly with difficulty & player speed
        const speedScale = Math.max(0.55, 36 / Math.max(25, playerSpeed));
        const baseInterval = 1.55 - difficulty * 0.72;
        this.spawnTimer = Math.max(0.48, (baseInterval + Math.random() * 0.35) * speedScale);
      }
    }

    for (const v of this.pool) {
      if (!v.active) continue;

      // Traffic moves in same direction (-Z) slower than player, so relative motion pushes it toward +Z
      const relSpeed = playerSpeed - v.speed;
      v.z += relSpeed * dt;
      v.mesh.position.z = v.z;

      // Spin traffic wheels proportionally to their actual forward speed
      const spin = (v.speed / 0.32) * dt;
      for (const w of v.wheels) {
        w.rotation.x -= spin;
      }

      // Recycle behind camera
      if (v.z > 24 || v.z < -240) {
        v.active = false;
        v.mesh.visible = false;
        continue;
      }

      if (!isPlaying) continue;

      // Tight, fair collision AABB check
      const hw = v.hitWidth * 0.5;
      const hl = v.hitLength * 0.5;
      const vMinX = v.x - hw;
      const vMaxX = v.x + hw;
      const vMinZ = v.z - hl;
      const vMaxZ = v.z + hl;

      const overlapX = playerAABB.maxX > vMinX && playerAABB.minX < vMaxX;
      const overlapZ = playerAABB.maxZ > vMinZ && playerAABB.minZ < vMaxZ;

      if (overlapX && overlapZ) {
        hitVehicle = v;
      } else if (!v.nearMissAwarded && v.z > 1.8 && v.z < 6.0) {
        // Check if player just buzzed past this car in an adjacent lane or ultra-close!
        const playerCenterX = (playerAABB.minX + playerAABB.maxX) * 0.5;
        const lateralDist = Math.abs(playerCenterX - v.x);
        if (lateralDist < 4.1 && lateralDist > 1.2 && playerSpeed > 32) {
          v.nearMissAwarded = true;
          nearMissCount += 1;
        }
      }
    }

    return { hitVehicle, nearMissCount };
  }
}
