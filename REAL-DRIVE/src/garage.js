/**
 * garage.js — Fictional vehicle catalog, unlock progression, and stat definitions
 */

export const VEHICLES = [
  {
    id: 'apex_gt',
    name: 'APEX GT',
    classLabel: 'GRAND TOURER',
    style: 'coupe',
    description: 'Balanced twin-turbo GT coupe engineered for poised high-speed lane transitions.',
    paint: 0xdbe3ec,
    paintHex: '#dbe3ec',
    accent: 0x16202a,
    caliper: 0x00d4ff,
    rimColor: 0xc2ccd6,
    metalness: 0.72,
    roughness: 0.24,
    // Performance tuning (used directly in gameplay physics)
    cruiseSpeed: 31,      // m/s (~112 km/h base)
    maxBaseSpeed: 68,     // m/s (~245 km/h max natural speed)
    accelRate: 1.0,       // speed ramp multiplier
    laneSwitchSpeed: 10.5,// lateral responsiveness
    nitroBoost: 18,       // extra m/s during nitro
    nitroDuration: 2.8,   // seconds of full nitro burn
    nitroChargeRate: 12.5,// % per second passive recharge
    // Display ratings (0-100)
    stats: {
      speed: 74,
      acceleration: 76,
      handling: 82,
      nitro: 75,
    },
    unlock: {
      type: 'default',
      label: 'STANDARD ISSUE',
    },
  },
  {
    id: 'vortex_rs',
    name: 'VORTEX RS',
    classLabel: 'TRACK WIDEBODY',
    style: 'widebody',
    description: 'Aerodynamic widebody track special with carbon GT wing and razor-sharp turn-in.',
    paint: 0x1453a8,
    paintHex: '#1453a8',
    accent: 0x0f1620,
    caliper: 0xffb300,
    rimColor: 0xd4b06a,
    metalness: 0.78,
    roughness: 0.2,
    cruiseSpeed: 34,
    maxBaseSpeed: 74,
    accelRate: 1.15,
    laneSwitchSpeed: 12.4,
    nitroBoost: 20,
    nitroDuration: 3.1,
    nitroChargeRate: 14,
    stats: {
      speed: 84,
      acceleration: 86,
      handling: 90,
      nitro: 82,
    },
    unlock: {
      type: 'score_or_distance',
      score: 1800,
      distance: 1500, // meters (1.5 km)
      label: '1,800 SCORE OR 1.5 KM TOTAL',
    },
  },
  {
    id: 'solaris_v10',
    name: 'SOLARIS V10',
    classLabel: 'MID-ENGINE SUPERCAR',
    style: 'supercar',
    description: 'Low-slung naturally aspirated V10 wedge built to carve dusk highways at extreme velocity.',
    paint: 0xd45217,
    paintHex: '#d45217',
    accent: 0x12151a,
    caliper: 0xffe0b2,
    rimColor: 0x3b424d,
    metalness: 0.82,
    roughness: 0.18,
    cruiseSpeed: 37,
    maxBaseSpeed: 80,
    accelRate: 1.28,
    laneSwitchSpeed: 13.4,
    nitroBoost: 23,
    nitroDuration: 3.4,
    nitroChargeRate: 15.5,
    stats: {
      speed: 93,
      acceleration: 92,
      handling: 89,
      nitro: 91,
    },
    unlock: {
      type: 'score_or_distance',
      score: 4500,
      distance: 5000,
      label: '4,500 SCORE OR 5.0 KM TOTAL',
    },
  },
  {
    id: 'spectre_x',
    name: 'SPECTRE X',
    classLabel: 'HYPER PROTOTYPE',
    style: 'hypercar',
    description: 'Carbon-monocoque hypercar prototype with active aero fins and relentless boost output.',
    paint: 0x1d2633,
    paintHex: '#1d2633',
    accent: 0x0a0d12,
    caliper: 0x00e5ff,
    rimColor: 0x8ea0b5,
    metalness: 0.88,
    roughness: 0.16,
    cruiseSpeed: 40,
    maxBaseSpeed: 86,
    accelRate: 1.4,
    laneSwitchSpeed: 14.5,
    nitroBoost: 26,
    nitroDuration: 3.8,
    nitroChargeRate: 17,
    stats: {
      speed: 100,
      acceleration: 98,
      handling: 96,
      nitro: 99,
    },
    unlock: {
      type: 'score_or_distance',
      score: 9000,
      distance: 10000,
      label: '9,000 SCORE OR 10.0 KM TOTAL',
    },
  },
];

export class GarageManager {
  constructor(storage) {
    this.storage = storage;
    this.previewIndex = this.getIndexById(storage.getData().selectedVehicle);
  }

  getAll() {
    return VEHICLES;
  }

  getIndexById(id) {
    const idx = VEHICLES.findIndex((v) => v.id === id);
    return idx >= 0 ? idx : 0;
  }

  getVehicleById(id) {
    return VEHICLES.find((v) => v.id === id) || VEHICLES[0];
  }

  getSelectedVehicle() {
    return this.getVehicleById(this.storage.getData().selectedVehicle);
  }

  getPreviewVehicle() {
    return VEHICLES[this.previewIndex] || VEHICLES[0];
  }

  stepPreview(delta) {
    const len = VEHICLES.length;
    this.previewIndex = (this.previewIndex + delta + len) % len;
    return this.getPreviewVehicle();
  }

  setPreviewById(id) {
    this.previewIndex = this.getIndexById(id);
    return this.getPreviewVehicle();
  }

  isUnlocked(vehicleId) {
    return this.storage.getData().unlockedVehicles.includes(vehicleId);
  }

  isSelected(vehicleId) {
    return this.storage.getData().selectedVehicle === vehicleId;
  }

  select(vehicleId) {
    if (!this.isUnlocked(vehicleId)) return false;
    const ok = this.storage.selectVehicle(vehicleId);
    if (ok) {
      this.previewIndex = this.getIndexById(vehicleId);
    }
    return ok;
  }

  /**
   * Checks progression rules and unlocks any newly earned cars.
   * Returns array of newly unlocked vehicle objects.
   */
  checkUnlocks() {
    const data = this.storage.getData();
    const newlyUnlocked = [];

    for (const v of VEHICLES) {
      if (this.isUnlocked(v.id)) continue;
      if (v.unlock.type === 'default') {
        if (this.storage.unlockVehicle(v.id)) newlyUnlocked.push(v);
      } else if (v.unlock.type === 'score_or_distance') {
        if (data.bestScore >= v.unlock.score || data.totalDistance >= v.unlock.distance) {
          if (this.storage.unlockVehicle(v.id)) newlyUnlocked.push(v);
        }
      }
    }
    return newlyUnlocked;
  }

  getUnlockProgressText(vehicle) {
    if (this.isUnlocked(vehicle.id)) return 'UNLOCKED';
    const data = this.storage.getData();
    if (vehicle.unlock.type === 'score_or_distance') {
      const distKm = (data.totalDistance / 1000).toFixed(1);
      const targetKm = (vehicle.unlock.distance / 1000).toFixed(1);
      return `SCORE ${data.bestScore.toLocaleString()}/${vehicle.unlock.score.toLocaleString()} · DIST ${distKm}/${targetKm} KM`;
    }
    return vehicle.unlock.label;
  }
}
