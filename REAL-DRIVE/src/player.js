/**
 * player.js — Sculpted procedural 3D sports cars & player vehicle physics
 * Four unique fictional body designs (coupe, widebody, supercar, hypercar).
 * Local car convention: Front = -Z, Rear = +Z, Up = +Y, Left = -X, Right = +X.
 */

import * as THREE from 'three';

export const LANE_WIDTH = 3.6;
export const LANE_POSITIONS = [-LANE_WIDTH, 0, LANE_WIDTH];

// Shared reusable contact shadow texture
let _contactShadowTex = null;
export function getContactShadowTexture() {
  if (_contactShadowTex) return _contactShadowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 128, 12, 64, 128, 118);
  g.addColorStop(0.0, 'rgba(0,0,0,0.82)');
  g.addColorStop(0.45, 'rgba(0,0,0,0.48)');
  g.addColorStop(0.78, 'rgba(0,0,0,0.12)');
  g.addColorStop(1.0, 'rgba(0,0,0,0.0)');
  ctx.fillStyle = g;
  ctx.scale(1, 0.56);
  ctx.beginPath();
  ctx.arc(64, 228, 115, 0, Math.PI * 2);
  ctx.fill();
  // Clean simple oval shadow
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, 128, 256);
  ctx.save();
  ctx.translate(64, 128);
  ctx.scale(0.55, 1.0);
  const g2 = ctx.createRadialGradient(0, 0, 10, 0, 0, 112);
  g2.addColorStop(0.0, 'rgba(0,0,0,0.88)');
  g2.addColorStop(0.52, 'rgba(0,0,0,0.52)');
  g2.addColorStop(0.82, 'rgba(0,0,0,0.14)');
  g2.addColorStop(1.0, 'rgba(0,0,0,0.0)');
  ctx.fillStyle = g2;
  ctx.beginPath();
  ctx.arc(0, 0, 112, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  _contactShadowTex = new THREE.CanvasTexture(c);
  _contactShadowTex.colorSpace = THREE.SRGBColorSpace;
  return _contactShadowTex;
}

// Shared feathered headlight light-pool texture (eliminates sharp rectangular box edge)
let _headlightTex = null;
function getHeadlightTexture() {
  if (_headlightTex) return _headlightTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Twin soft conical headlight beams projecting forward (-Z / top of texture)
  for (const cx of [78, 178]) {
    const grad = ctx.createRadialGradient(cx, 240, 8, cx, 110, 145);
    grad.addColorStop(0.0, 'rgba(230, 246, 255, 0.58)');
    grad.addColorStop(0.35, 'rgba(210, 236, 255, 0.22)');
    grad.addColorStop(0.75, 'rgba(180, 220, 255, 0.05)');
    grad.addColorStop(1.0, 'rgba(160, 210, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx - 24, 248);
    ctx.lineTo(cx - 82, 10);
    ctx.lineTo(cx + 82, 10);
    ctx.lineTo(cx + 24, 248);
    ctx.closePath();
    ctx.fill();
  }

  _headlightTex = new THREE.CanvasTexture(c);
  _headlightTex.colorSpace = THREE.SRGBColorSpace;
  return _headlightTex;
}

/**
 * Builds a smooth extruded 3D profile from curve commands or [x,y] points.
 * Uses quadratic curves for organic automotive bodywork rather than boxy polygons.
 */
function createExtrudedProfile(buildShapeFn, width, bevelSize = 0.12, bevelThickness = 0.12) {
  const shape = new THREE.Shape();
  buildShapeFn(shape);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize,
    bevelThickness,
    curveSegments: 10,
  });
  // Center extrusion depth on local Z, then rotate +90deg around Y so profile +X -> -Z (front)
  geo.translate(0, 0, -width / 2);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

// Shared wheel builder geometries/materials for performance
const _sharedWheelMats = {
  tire: new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.88, metalness: 0.05 }),
  barrel: new THREE.MeshStandardMaterial({ color: 0x242932, roughness: 0.32, metalness: 0.82 }),
  rotor: new THREE.MeshStandardMaterial({ color: 0x5c646d, roughness: 0.42, metalness: 0.8 }),
};

function buildWheel(radius, width, rimColor, caliperColor, highDetail = true) {
  const group = new THREE.Group();
  const spinGroup = new THREE.Group();
  group.add(spinGroup);

  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, highDetail ? 20 : 12);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, _sharedWheelMats.tire);
  tire.castShadow = highDetail;
  spinGroup.add(tire);

  const rimR = radius * 0.69;
  const barrelGeo = new THREE.CylinderGeometry(rimR, rimR, width + 0.015, highDetail ? 16 : 10);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, _sharedWheelMats.barrel);
  spinGroup.add(barrel);

  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    roughness: 0.22,
    metalness: 0.92,
  });

  // Hub + 5 sculpted spokes on both visible sides
  const hubGeo = new THREE.CylinderGeometry(rimR * 0.25, rimR * 0.25, width + 0.055, 10);
  hubGeo.rotateZ(Math.PI / 2);
  spinGroup.add(new THREE.Mesh(hubGeo, rimMat));

  const spokeGeo = new THREE.BoxGeometry(width + 0.045, rimR * 1.84, 0.05);
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spoke.rotation.x = (i * Math.PI * 2) / 5;
    spinGroup.add(spoke);
  }

  // Rim outer lip
  const lipGeo = new THREE.TorusGeometry(rimR * 0.97, 0.025, 6, highDetail ? 20 : 12);
  lipGeo.rotateY(Math.PI / 2);
  const outerLipL = new THREE.Mesh(lipGeo, rimMat);
  outerLipL.position.x = -width / 2 - 0.006;
  const outerLipR = new THREE.Mesh(lipGeo, rimMat);
  outerLipR.position.x = width / 2 + 0.006;
  spinGroup.add(outerLipL, outerLipR);

  // Brake caliper (static, doesn't spin!)
  const calMat = new THREE.MeshStandardMaterial({
    color: caliperColor,
    roughness: 0.3,
    metalness: 0.45,
  });
  const calGeo = new THREE.BoxGeometry(width * 0.56, radius * 0.36, radius * 0.24);
  const cal = new THREE.Mesh(calGeo, calMat);
  cal.position.set(0, radius * 0.24, -radius * 0.28);
  group.add(cal);

  group.userData.spinGroup = spinGroup;
  return group;
}

/**
 * Builds a complete sculpted 3D sports car from a vehicle config object.
 */
export function buildSportsCarMesh(config, castShadow = true) {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const style = config.style || 'coupe';
  const isWide = style === 'widebody' || style === 'hypercar';
  const isMid = style === 'supercar' || style === 'hypercar';

  const bodyW = isWide ? 1.88 : 1.76;
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: config.paint,
    metalness: config.metalness ?? 0.82,
    roughness: config.roughness ?? 0.19,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    reflectivity: 1.0,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: config.accent ?? 0x11151b,
    metalness: 0.42,
    roughness: 0.44,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x09111c,
    metalness: 0.72,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
  });
  const drlMat = new THREE.MeshBasicMaterial({ color: 0xf0f9ff });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff1a1a });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce4ee, metalness: 0.96, roughness: 0.14 });
  const grilleMat = new THREE.MeshStandardMaterial({ color: 0x0a0d12, roughness: 0.72, metalness: 0.25 });

  // Ground contact shadow (always crisp, even in Low Graphics mode)
  const shadowGeo = new THREE.PlaneGeometry(bodyW + 1.05, 5.25);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.84,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.025;
  root.add(contactShadow);

  // Smooth curved side silhouette profile (X = forward nose, Y = height from ground)
  let carLen;
  let buildLower;
  let buildCabin;

  if (style === 'hypercar') {
    carLen = 4.62;
    buildLower = (s) => {
      s.moveTo(-2.18, 0.24);
      s.quadraticCurveTo(-2.34, 0.44, -2.18, 0.64);
      s.quadraticCurveTo(-1.7, 0.82, -0.95, 0.78);
      s.quadraticCurveTo(0.2, 0.74, 1.05, 0.70);
      s.quadraticCurveTo(1.88, 0.64, 2.26, 0.42);
      s.quadraticCurveTo(2.34, 0.28, 2.1, 0.22);
      s.lineTo(-2.18, 0.24);
    };
    buildCabin = (s) => {
      s.moveTo(-1.26, 0.68);
      s.quadraticCurveTo(-0.78, 1.04, -0.15, 1.08);
      s.quadraticCurveTo(0.55, 1.08, 1.1, 0.66);
      s.lineTo(-1.26, 0.68);
    };
  } else if (style === 'supercar') {
    carLen = 4.52;
    buildLower = (s) => {
      s.moveTo(-2.14, 0.24);
      s.quadraticCurveTo(-2.28, 0.50, -2.1, 0.72);
      s.quadraticCurveTo(-1.62, 0.84, -0.82, 0.78);
      s.quadraticCurveTo(0.28, 0.74, 1.08, 0.68);
      s.quadraticCurveTo(1.86, 0.60, 2.22, 0.36);
      s.quadraticCurveTo(2.26, 0.24, 2.04, 0.21);
      s.lineTo(-2.14, 0.24);
    };
    buildCabin = (s) => {
      s.moveTo(-1.24, 0.70);
      s.quadraticCurveTo(-0.62, 1.12, 0.08, 1.13);
      s.quadraticCurveTo(0.75, 1.1, 1.18, 0.66);
      s.lineTo(-1.24, 0.70);
    };
  } else if (style === 'widebody') {
    carLen = 4.54;
    buildLower = (s) => {
      s.moveTo(-2.15, 0.25);
      s.quadraticCurveTo(-2.28, 0.56, -2.12, 0.78);
      s.quadraticCurveTo(-1.55, 0.89, -0.6, 0.85);
      s.quadraticCurveTo(0.45, 0.83, 1.1, 0.78);
      s.quadraticCurveTo(1.9, 0.68, 2.22, 0.44);
      s.quadraticCurveTo(2.25, 0.26, 2.02, 0.22);
      s.lineTo(-2.15, 0.25);
    };
    buildCabin = (s) => {
      s.moveTo(-1.32, 0.76);
      s.quadraticCurveTo(-0.68, 1.24, 0.02, 1.25);
      s.quadraticCurveTo(0.68, 1.22, 1.12, 0.75);
      s.lineTo(-1.32, 0.76);
    };
  } else {
    // Sleek GT Coupe
    carLen = 4.48;
    buildLower = (s) => {
      s.moveTo(-2.12, 0.26);
      s.quadraticCurveTo(-2.25, 0.58, -2.06, 0.78);
      s.quadraticCurveTo(-1.52, 0.89, -0.62, 0.85);
      s.quadraticCurveTo(0.38, 0.83, 1.05, 0.78);
      s.quadraticCurveTo(1.86, 0.68, 2.18, 0.44);
      s.quadraticCurveTo(2.22, 0.26, 1.98, 0.22);
      s.lineTo(-2.12, 0.26);
    };
    buildCabin = (s) => {
      s.moveTo(-1.3, 0.76);
      s.quadraticCurveTo(-0.65, 1.24, 0.04, 1.26);
      s.quadraticCurveTo(0.66, 1.23, 1.08, 0.76);
      s.lineTo(-1.3, 0.76);
    };
  }

  // Main sculpted lower chassis with smooth bevels
  const chassisGeo = createExtrudedProfile(buildLower, bodyW - 0.16, 0.12, 0.11);
  const chassis = new THREE.Mesh(chassisGeo, bodyMat);
  chassis.castShadow = castShadow;
  chassis.receiveShadow = true;
  bodyGroup.add(chassis);

  // Tapered upper cabin greenhouse
  const cabinW = bodyW * (isMid ? 0.72 : 0.76) - 0.08;
  const cabinGeo = createExtrudedProfile(buildCabin, cabinW, 0.08, 0.08);
  const cabin = new THREE.Mesh(cabinGeo, glassMat);
  cabin.castShadow = castShadow;
  bodyGroup.add(cabin);

  // Painted/carbon roof cap strip for realistic A/C pillar framing
  const roofH = style === 'hypercar' ? 1.13 : style === 'supercar' ? 1.16 : 1.29;
  const roofGeo = new THREE.BoxGeometry(cabinW * 0.92, 0.055, isMid ? 0.95 : 1.02);
  const roof = new THREE.Mesh(roofGeo, isWide ? carbonMat : bodyMat);
  roof.position.set(0, roofH, isMid ? 0.14 : 0.18);
  bodyGroup.add(roof);

  // Front fenders / widebody haunches (sculpted shoulder flares above wheel wells)
  const flareW = isWide ? 0.24 : 0.13;
  const flareGeo = new THREE.BoxGeometry(flareW, 0.26, 1.18);
  const fL = new THREE.Mesh(flareGeo, bodyMat);
  fL.position.set(-bodyW / 2 - flareW * 0.18, 0.62, -1.32);
  const fR = fL.clone();
  fR.position.x = -fL.position.x;
  const rFlareGeo = new THREE.BoxGeometry(flareW + 0.04, 0.28, 1.28);
  const rL = new THREE.Mesh(rFlareGeo, bodyMat);
  rL.position.set(-bodyW / 2 - flareW * 0.22, 0.65, 1.3);
  const rR = rL.clone();
  rR.position.x = -rL.position.x;
  bodyGroup.add(fL, fR, rL, rR);

  // Lower carbon splitter, side skirts & aggressive rear diffuser
  const splitterGeo = new THREE.BoxGeometry(bodyW + (isWide ? 0.22 : 0.1), 0.055, 0.52);
  const splitter = new THREE.Mesh(splitterGeo, carbonMat);
  splitter.position.set(0, 0.21, -carLen / 2 + 0.1);
  bodyGroup.add(splitter);

  const skirtGeo = new THREE.BoxGeometry(0.14, 0.06, 2.02);
  const skirtL = new THREE.Mesh(skirtGeo, carbonMat);
  skirtL.position.set(-bodyW / 2 - 0.06, 0.21, 0);
  const skirtR = skirtL.clone();
  skirtR.position.x = -skirtL.position.x;
  bodyGroup.add(skirtL, skirtR);

  const diffuserGeo = new THREE.BoxGeometry(bodyW * 0.88, 0.22, 0.28);
  const diffuser = new THREE.Mesh(diffuserGeo, carbonMat);
  diffuser.position.set(0, 0.30, carLen / 2 - 0.06);
  bodyGroup.add(diffuser);

  // Diffuser vertical fins
  const finGeo = new THREE.BoxGeometry(0.035, 0.18, 0.22);
  for (let i = -2; i <= 2; i++) {
    const fin = new THREE.Mesh(finGeo, carbonMat);
    fin.position.set(i * 0.26, 0.29, carLen / 2 + 0.04);
    bodyGroup.add(fin);
  }

  // Front grille / intake recess
  const grilleGeo = new THREE.BoxGeometry(bodyW * 0.62, 0.22, 0.12);
  const grille = new THREE.Mesh(grilleGeo, grilleMat);
  grille.position.set(0, 0.37, -carLen / 2 + 0.03);
  bodyGroup.add(grille);

  // Racing hood vents / center intake stripe
  const ventGeo = new THREE.BoxGeometry(isMid ? 0.56 : 0.44, 0.035, 0.72);
  const vent = new THREE.Mesh(ventGeo, carbonMat);
  vent.position.set(0, isMid ? 0.64 : 0.74, -1.28);
  vent.rotation.x = 0.16;
  bodyGroup.add(vent);

  // Side mirrors
  const mirrorArmGeo = new THREE.BoxGeometry(0.24, 0.04, 0.06);
  const mirrorCapGeo = new THREE.BoxGeometry(0.18, 0.08, 0.14);
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(mirrorArmGeo, carbonMat);
    arm.position.set(s * (bodyW / 2 + 0.05), 0.87, -0.58);
    const cap = new THREE.Mesh(mirrorCapGeo, bodyMat);
    cap.position.set(s * (bodyW / 2 + 0.16), 0.90, -0.56);
    bodyGroup.add(arm, cap);
  }

  // Rear wing / spoiler tailored per vehicle
  if (style === 'widebody' || style === 'supercar' || style === 'hypercar') {
    const wingW = style === 'hypercar' ? bodyW + 0.16 : bodyW + 0.08;
    const wingY = style === 'widebody' ? 1.13 : style === 'supercar' ? 1.07 : 1.04;
    const wingZ = carLen / 2 - 0.34;
    const bladeGeo = new THREE.BoxGeometry(wingW, 0.055, 0.34);
    const blade = new THREE.Mesh(bladeGeo, carbonMat);
    blade.position.set(0, wingY, wingZ);
    blade.rotation.x = 0.14;
    blade.castShadow = castShadow;
    bodyGroup.add(blade);

    const endplateGeo = new THREE.BoxGeometry(0.045, 0.22, 0.42);
    const epL = new THREE.Mesh(endplateGeo, bodyMat);
    epL.position.set(-wingW / 2, wingY - 0.02, wingZ + 0.01);
    const epR = epL.clone();
    epR.position.x = -epL.position.x;
    bodyGroup.add(epL, epR);

    const strutH = wingY - 0.72;
    const strutGeo = new THREE.BoxGeometry(0.05, strutH, 0.18);
    for (const s of [-0.46, 0.46]) {
      const strut = new THREE.Mesh(strutGeo, carbonMat);
      strut.position.set(s, 0.72 + strutH / 2, wingZ - 0.04);
      bodyGroup.add(strut);
    }

    if (style === 'hypercar') {
      // Dorsal LMP-style aero shark fin
      const sharkGeo = new THREE.BoxGeometry(0.04, 0.22, 1.05);
      const shark = new THREE.Mesh(sharkGeo, carbonMat);
      shark.position.set(0, 0.96, 1.2);
      bodyGroup.add(shark);
    }
  } else {
    // Sleek integrated lip spoiler for GT Coupe
    const lipGeo = new THREE.BoxGeometry(bodyW * 0.88, 0.06, 0.2);
    const lip = new THREE.Mesh(lipGeo, carbonMat);
    lip.position.set(0, 0.82, carLen / 2 - 0.22);
    lip.rotation.x = 0.22;
    bodyGroup.add(lip);
  }

  // Headlights + LED DRL signature
  const hlGeo = new THREE.BoxGeometry(0.36, 0.075, 0.14);
  const hlL = new THREE.Mesh(hlGeo, drlMat);
  hlL.position.set(-bodyW * 0.34, 0.56, -carLen / 2 + 0.14);
  hlL.rotation.y = 0.2;
  const hlR = new THREE.Mesh(hlGeo, drlMat);
  hlR.position.set(bodyW * 0.34, 0.56, -carLen / 2 + 0.14);
  hlR.rotation.y = -0.2;
  bodyGroup.add(hlL, hlR);

  // Full-width / dual LED taillight bar (brightens on braking!)
  const tailY = style === 'hypercar' ? 0.64 : style === 'supercar' ? 0.68 : 0.72;
  const tailZ = carLen / 2 - 0.04;
  const tailGroup = new THREE.Group();
  const tailBarGeo = new THREE.BoxGeometry(bodyW * 0.82, 0.065, 0.08);
  const tailBar = new THREE.Mesh(tailBarGeo, tailMat);
  tailBar.position.set(0, tailY, tailZ);
  tailGroup.add(tailBar);

  // Side accent light pods
  const podGeo = new THREE.BoxGeometry(0.28, 0.11, 0.09);
  const podL = new THREE.Mesh(podGeo, tailMat);
  podL.position.set(-bodyW * 0.36, tailY, tailZ + 0.01);
  const podR = podL.clone();
  podR.position.x = -podL.position.x;
  tailGroup.add(podL, podR);
  bodyGroup.add(tailGroup);

  // Dual or quad exhaust tips
  const exGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.2, 10);
  exGeo.rotateX(Math.PI / 2);
  const exhaustOffsets = style === 'supercar' ? [-0.14, 0.14] : [-0.48, -0.34, 0.34, 0.48];
  const exhaustPositions = [];
  for (const ox of exhaustOffsets) {
    const tip = new THREE.Mesh(exGeo, chromeMat);
    const ey = style === 'supercar' ? 0.42 : 0.27;
    const ez = carLen / 2 + 0.06;
    tip.position.set(ox, ey, ez);
    bodyGroup.add(tip);
    exhaustPositions.push(new THREE.Vector3(ox, ey, ez + 0.08));
  }

  // Nitro flame cones (hidden until nitro activates)
  const nitroFlames = new THREE.Group();
  const flameOuterGeo = new THREE.ConeGeometry(0.09, 1.35, 8);
  flameOuterGeo.rotateX(Math.PI / 2);
  flameOuterGeo.translate(0, 0, 0.65);
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: 0x00d8ff,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameCoreGeo = new THREE.ConeGeometry(0.045, 0.8, 6);
  flameCoreGeo.rotateX(Math.PI / 2);
  flameCoreGeo.translate(0, 0, 0.38);
  const flameCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const flamePairs = exhaustPositions.length === 2 ? exhaustPositions : [exhaustPositions[0], exhaustPositions[exhaustPositions.length - 1]];
  for (const pos of flamePairs) {
    const outer = new THREE.Mesh(flameOuterGeo, flameOuterMat);
    outer.position.copy(pos);
    const core = new THREE.Mesh(flameCoreGeo, flameCoreMat);
    core.position.copy(pos);
    nitroFlames.add(outer, core);
  }
  nitroFlames.visible = false;
  bodyGroup.add(nitroFlames);

  // Subtle cyan rear license plate / brand badge glow
  const plateGeo = new THREE.BoxGeometry(0.42, 0.11, 0.03);
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xe6edf5, roughness: 0.4 });
  const plate = new THREE.Mesh(plateGeo, plateMat);
  plate.position.set(0, 0.48, carLen / 2 + 0.01);
  bodyGroup.add(plate);

  // Four wheels
  const wheelR = 0.34;
  const wheelW = isWide ? 0.31 : 0.27;
  const trackX = bodyW / 2 - 0.02 + (isWide ? 0.08 : 0.02);
  const wheelCoords = [
    [-trackX, wheelR, -1.34],
    [trackX, wheelR, -1.34],
    [-trackX, wheelR, 1.32],
    [trackX, wheelR, 1.32],
  ];
  const wheels = [];
  for (const [wx, wy, wz] of wheelCoords) {
    const w = buildWheel(wheelR, wheelW, config.rimColor ?? 0xc8d0d8, config.caliper ?? 0x00d4ff, castShadow);
    w.position.set(wx, wy, wz);
    root.add(w);
    wheels.push(w);
  }

  // Feathered twin headlight glow cones projected onto asphalt
  const beamGeo = new THREE.PlaneGeometry(4.8, 12.5);
  beamGeo.rotateX(-Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    map: getHeadlightTexture(),
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const headlightBeam = new THREE.Mesh(beamGeo, beamMat);
  headlightBeam.position.set(0, 0.036, -carLen / 2 - 5.9);
  root.add(headlightBeam);

  // Store refs for fast animation updates
  root.userData = {
    bodyGroup,
    wheels,
    tailMat,
    nitroFlames,
    headlightBeam,
    wheelRadius: wheelR,
    hitWidth: 1.62,
    hitLength: 4.1,
  };

  return root;
}

export class PlayerCar {
  constructor(vehicleConfig, lowGraphics = false) {
    this.config = vehicleConfig;
    this.lowGraphics = lowGraphics;
    this.mesh = buildSportsCarMesh(vehicleConfig, !lowGraphics);
    this.lane = 1; // 0 = Left, 1 = Center, 2 = Right
    this.x = LANE_POSITIONS[1];
    this.vx = 0;
    this.speed = vehicleConfig.cruiseSpeed;
    this.roll = 0;
    this.yaw = 0;
    this.pitch = 0;

    // Nitro system
    this.nitroCharge = 100; // 0..100
    this.nitroActive = false;
    this.nitroCooldown = 0;

    // Braking state
    this.braking = false;
    this.crashed = false;
    this.crashTimer = 0;
    this.crashSpinVel = 0;
    this.crashSlideVel = 0;
    this.elapsedTime = 0;
  }

  setVehicle(vehicleConfig, lowGraphics = this.lowGraphics) {
    this.config = vehicleConfig;
    this.lowGraphics = lowGraphics;
    const parent = this.mesh.parent;
    const pos = this.mesh.position.clone();
    const rot = this.mesh.rotation.clone();
    if (parent) parent.remove(this.mesh);
    this.mesh = buildSportsCarMesh(vehicleConfig, !lowGraphics);
    this.mesh.position.copy(pos);
    this.mesh.rotation.copy(rot);
    if (parent) parent.add(this.mesh);
  }

  reset() {
    this.lane = 1;
    this.x = LANE_POSITIONS[1];
    this.vx = 0;
    this.speed = this.config.cruiseSpeed;
    this.roll = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.nitroCharge = 100;
    this.nitroActive = false;
    this.nitroCooldown = 0;
    this.braking = false;
    this.crashed = false;
    this.crashTimer = 0;
    this.crashSpinVel = 0;
    this.crashSlideVel = 0;
    this.mesh.position.set(this.x, 0, 0);
    this.mesh.rotation.set(0, 0, 0);
    this.mesh.userData.bodyGroup.rotation.set(0, 0, 0);
    this.mesh.userData.bodyGroup.position.set(0, 0, 0);
    this.mesh.userData.nitroFlames.visible = false;
    this.mesh.userData.tailMat.color.setHex(0xe01616);
  }

  moveLeft() {
    if (this.crashed) return false;
    if (this.lane > 0) {
      this.lane -= 1;
      return true;
    }
    return false;
  }

  moveRight() {
    if (this.crashed) return false;
    if (this.lane < 2) {
      this.lane += 1;
      return true;
    }
    return false;
  }

  setBraking(active) {
    this.braking = Boolean(active);
  }

  tryActivateNitro() {
    if (this.crashed) return false;
    if (this.nitroActive) return false;
    if (this.nitroCooldown > 0) return false;
    if (this.nitroCharge < 25) return false;
    this.nitroActive = true;
    return true;
  }

  addNitro(amount) {
    this.nitroCharge = Math.min(100, this.nitroCharge + amount);
  }

  triggerCrash(impactSide = 1) {
    if (this.crashed) return;
    this.crashed = true;
    this.nitroActive = false;
    this.mesh.userData.nitroFlames.visible = false;
    this.crashTimer = 0;
    this.crashSpinVel = impactSide * (1.8 + Math.random() * 1.4);
    this.crashSlideVel = impactSide * 2.5;
  }

  getSpeedKmh() {
    // Scale physical m/s slightly so supercar feels exhilarating (110–350 km/h)
    return Math.round(this.speed * 3.6);
  }

  getAABB() {
    const hw = this.mesh.userData.hitWidth * 0.5;
    const hl = this.mesh.userData.hitLength * 0.5;
    return {
      minX: this.x - hw,
      maxX: this.x + hw,
      minZ: this.mesh.position.z - hl,
      maxZ: this.mesh.position.z + hl,
    };
  }

  update(dt, distanceMeters, isPlaying, holdNitro = false) {
    this.elapsedTime += dt;
    const ud = this.mesh.userData;

    if (this.crashed) {
      this.crashTimer += dt;
      this.speed = Math.max(0, this.speed - 45 * dt);
      this.mesh.rotation.y += this.crashSpinVel * dt;
      this.crashSpinVel *= Math.pow(0.25, dt);
      this.x += this.crashSlideVel * dt;
      this.x = Math.max(-5.1, Math.min(5.1, this.x));
      this.crashSlideVel *= Math.pow(0.2, dt);
      this.mesh.position.x = this.x;
      ud.bodyGroup.rotation.z = Math.sin(this.crashTimer * 18) * 0.08 * Math.max(0, 1 - this.crashTimer * 2);
      ud.tailMat.color.setHex(0xff4a3d);
      return;
    }

    if (!isPlaying) {
      // Idle gentle engine breathing in menu / garage
      ud.bodyGroup.position.y = Math.sin(this.elapsedTime * 5.0) * 0.004;
      ud.nitroFlames.visible = false;
      ud.tailMat.color.setHex(0xe01616);
      return;
    }

    // Smooth difficulty progression target speed based on distance
    const distFactor = Math.min(1.0, distanceMeters / 2600);
    const naturalTarget =
      this.config.cruiseSpeed +
      (this.config.maxBaseSpeed - this.config.cruiseSpeed) * Math.pow(distFactor, 0.78);

    // Handle nitro hold / duration
    if (this.nitroCooldown > 0) {
      this.nitroCooldown = Math.max(0, this.nitroCooldown - dt);
    }

    if (this.nitroActive) {
      const drainPerSec = 100 / this.config.nitroDuration;
      this.nitroCharge -= drainPerSec * dt;
      if (this.nitroCharge <= 0) {
        this.nitroCharge = 0;
        this.nitroActive = false;
        this.nitroCooldown = 1.1;
      } else if (!holdNitro && this.nitroCharge < 82) {
        // One-tap nitro burns nicely through the full burst so mobile users don't have to hold!
      }
    } else if (holdNitro && this.nitroCooldown <= 0 && this.nitroCharge >= 25) {
      this.nitroActive = true;
    } else {
      this.nitroCharge = Math.min(100, this.nitroCharge + this.config.nitroChargeRate * dt);
    }

    // Compute desired speed
    let targetSpeed = naturalTarget;
    if (this.nitroActive) {
      targetSpeed += this.config.nitroBoost;
    } else if (this.braking) {
      targetSpeed = Math.max(19, this.speed - 28 * dt);
    }

    const accelLerp = this.braking ? 7.5 : this.nitroActive ? 5.2 : 1.65 * this.config.accelRate;
    this.speed += (targetSpeed - this.speed) * Math.min(1, accelLerp * dt);

    // Smooth lane switching with spring feel
    const targetX = LANE_POSITIONS[this.lane];
    const dx = targetX - this.x;
    const prevX = this.x;
    const switchFactor = Math.min(1, this.config.laneSwitchSpeed * dt);
    this.x += dx * switchFactor;
    this.vx = dt > 0.0001 ? (this.x - prevX) / dt : 0;

    // Realistic chassis body roll, yaw into lane change, and accel/brake pitch
    const targetRoll = THREE.MathUtils.clamp(-this.vx * 0.011, -0.14, 0.14);
    const targetYaw = THREE.MathUtils.clamp(-this.vx * 0.016, -0.18, 0.18);
    const targetPitch = this.braking ? 0.038 : this.nitroActive ? -0.042 : -0.008;

    this.roll += (targetRoll - this.roll) * Math.min(1, 14 * dt);
    this.yaw += (targetYaw - this.yaw) * Math.min(1, 15 * dt);
    this.pitch += (targetPitch - this.pitch) * Math.min(1, 10 * dt);

    this.mesh.position.x = this.x;
    this.mesh.rotation.y = this.yaw;
    ud.bodyGroup.rotation.z = this.roll;
    ud.bodyGroup.rotation.x = this.pitch;
    // Slight chassis heave at high speed
    const buzzAmp = this.speed > 55 ? 0.008 : 0.004;
    ud.bodyGroup.position.y = Math.sin(this.elapsedTime * 22.0) * buzzAmp;

    // Spin wheels proportionally to speed
    const spinDelta = (this.speed / ud.wheelRadius) * dt;
    for (const w of ud.wheels) {
      w.userData.spinGroup.rotation.x -= spinDelta;
    }

    // Visual lighting cues
    ud.tailMat.color.setHex(this.braking ? 0xff4433 : this.nitroActive ? 0xff2244 : 0xe01616);

    // Nitro exhaust flames animation
    if (this.nitroActive) {
      ud.nitroFlames.visible = true;
      const flicker = 0.85 + Math.random() * 0.48;
      ud.nitroFlames.scale.set(1, 1, flicker);
    } else {
      ud.nitroFlames.visible = false;
    }
  }
}
