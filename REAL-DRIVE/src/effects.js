/**
 * effects.js — Speed lines, collision spark bursts, and camera shake dynamics
 */

import * as THREE from 'three';

export class EffectsManager {
  constructor(scene, maxSparks = 36, maxStreaks = 32) {
    this.scene = scene;
    this.shakeIntensity = 0;

    // Pooled 3D sparks for dramatic collision impacts
    this.sparks = [];
    const sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.36);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffd060,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const cyanSparkMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    for (let i = 0; i < maxSparks; i++) {
      const m = new THREE.Mesh(sparkGeo, i % 4 === 0 ? cyanSparkMat : sparkMat);
      m.visible = false;
      this.scene.add(m);
      this.sparks.push({
        mesh: m,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.6,
      });
    }

    // Peripheral 3D wind/speed streaks visible at high speed & during Nitro
    this.streaks = [];
    const streakGeo = new THREE.BoxGeometry(0.035, 0.035, 5.2);
    const streakMat = new THREE.MeshBasicMaterial({
      color: 0xdff6ff,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.streakMat = streakMat;
    this.streakGroup = new THREE.Group();
    this.scene.add(this.streakGroup);

    for (let i = 0; i < maxStreaks; i++) {
      const m = new THREE.Mesh(streakGeo, streakMat);
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (4.8 + Math.random() * 6.5);
      const y = 0.8 + Math.random() * 5.2;
      const z = -Math.random() * 80;
      m.position.set(x, y, z);
      this.streakGroup.add(m);
      this.streaks.push({ mesh: m, baseSide: side });
    }
  }

  addShake(amount) {
    this.shakeIntensity = Math.min(1.2, Math.max(this.shakeIntensity, amount));
  }

  spawnCollisionSparks(x, y, z, count = 28) {
    let spawned = 0;
    for (const s of this.sparks) {
      if (s.active) continue;
      s.active = true;
      s.life = 0;
      s.maxLife = 0.35 + Math.random() * 0.45;
      s.mesh.position.set(x + (Math.random() - 0.5) * 1.2, y + Math.random() * 0.5, z + (Math.random() - 0.5) * 1.2);
      s.vx = (Math.random() - 0.5) * 16;
      s.vy = 4 + Math.random() * 9;
      s.vz = 4 + Math.random() * 14;
      s.mesh.visible = true;
      spawned++;
      if (spawned >= count) break;
    }
  }

  reset() {
    this.shakeIntensity = 0;
    for (const s of this.sparks) {
      s.active = false;
      s.mesh.visible = false;
    }
    this.streakMat.opacity = 0;
    this.streakGroup.visible = false;
  }

  update(dt, speed, isNitro, isPlaying, lowGraphics = false) {
    // Decay camera shake smoothly
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.4);

    // Update collision spark pool
    for (const s of this.sparks) {
      if (!s.active) continue;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      s.vy -= 22 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y = Math.max(0.05, s.mesh.position.y + s.vy * dt);
      s.mesh.position.z += s.vz * dt;
      s.mesh.rotation.x += 12 * dt;
      s.mesh.rotation.y += 9 * dt;
      const scale = Math.max(0.05, 1 - s.life / s.maxLife);
      s.mesh.scale.set(scale, scale, scale);
    }

    // Update high-speed motion streaks
    const speedFactor = isPlaying ? Math.max(0, (speed - 42) / 36) : 0;
    const targetOpacity = lowGraphics ? 0 : Math.min(0.45, speedFactor * 0.25 + (isNitro ? 0.28 : 0));

    if (targetOpacity > 0.01) {
      this.streakGroup.visible = true;
      this.streakMat.opacity += (targetOpacity - this.streakMat.opacity) * Math.min(1, 8 * dt);
      const streakSpeed = speed * (isNitro ? 1.85 : 1.35);
      for (const st of this.streaks) {
        st.mesh.position.z += streakSpeed * dt;
        if (st.mesh.position.z > 14) {
          st.mesh.position.z = -65 - Math.random() * 25;
          st.mesh.position.y = 0.6 + Math.random() * 5.0;
          st.mesh.position.x = st.baseSide * (4.6 + Math.random() * 6.5);
        }
      }
    } else {
      this.streakMat.opacity = 0;
      this.streakGroup.visible = false;
    }
  }

  getShakeOffset(speed, isNitro) {
    let sx = 0;
    let sy = 0;
    if (this.shakeIntensity > 0.005) {
      sx += (Math.random() - 0.5) * this.shakeIntensity * 0.85;
      sy += (Math.random() - 0.5) * this.shakeIntensity * 0.65;
    }
    // Subtle high-speed tarmac vibration
    if (speed > 48 || isNitro) {
      const vib = isNitro ? 0.04 : Math.min(0.024, (speed - 48) * 0.0008);
      sx += (Math.random() - 0.5) * vib;
      sy += (Math.random() - 0.5) * vib;
    }
    return { x: sx, y: sy };
  }
}
