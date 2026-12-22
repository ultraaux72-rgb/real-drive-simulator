/**
 * storage.js — Safe LocalStorage persistence for REAL DRIVE
 * Handles missing, disabled, or corrupted saved data gracefully.
 */

const STORAGE_KEY = 'real_drive_save_v1';

const DEFAULT_SAVE = Object.freeze({
  bestScore: 0,
  bestDistance: 0,
  totalDistance: 0,
  totalRuns: 0,
  unlockedVehicles: ['apex_gt'],
  selectedVehicle: 'apex_gt',
  soundMuted: false,
  lowGraphics: false,
});

function sanitizeNumber(val, fallback = 0, min = 0) {
  const num = Number(val);
  if (!Number.isFinite(num) || num < min) return fallback;
  return num;
}

function sanitizeSave(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_SAVE, unlockedVehicles: [...DEFAULT_SAVE.unlockedVehicles] };
  }

  const unlocked = Array.isArray(raw.unlockedVehicles)
    ? [...new Set(raw.unlockedVehicles.filter((id) => typeof id === 'string' && id.length > 0))]
    : [...DEFAULT_SAVE.unlockedVehicles];

  if (!unlocked.includes('apex_gt')) {
    unlocked.unshift('apex_gt');
  }

  const selectedVehicle =
    typeof raw.selectedVehicle === 'string' && unlocked.includes(raw.selectedVehicle)
      ? raw.selectedVehicle
      : 'apex_gt';

  return {
    bestScore: Math.floor(sanitizeNumber(raw.bestScore, 0)),
    bestDistance: sanitizeNumber(raw.bestDistance, 0),
    totalDistance: sanitizeNumber(raw.totalDistance, 0),
    totalRuns: Math.floor(sanitizeNumber(raw.totalRuns, 0)),
    unlockedVehicles: unlocked,
    selectedVehicle,
    soundMuted: Boolean(raw.soundMuted),
    lowGraphics: Boolean(raw.lowGraphics),
  };
}

export class StorageManager {
  constructor() {
    this.available = this._checkAvailable();
    this.data = this.load();
  }

  _checkAvailable() {
    try {
      const testKey = '__rd_test__';
      window.localStorage.setItem(testKey, '1');
      window.localStorage.removeItem(testKey);
      return true;
    } catch {
      return false;
    }
  }

  load() {
    if (!this.available) {
      return { ...DEFAULT_SAVE, unlockedVehicles: [...DEFAULT_SAVE.unlockedVehicles] };
    }
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return { ...DEFAULT_SAVE, unlockedVehicles: [...DEFAULT_SAVE.unlockedVehicles] };
      }
      const parsed = JSON.parse(raw);
      return sanitizeSave(parsed);
    } catch {
      // Corrupted JSON — safely reset to defaults
      return { ...DEFAULT_SAVE, unlockedVehicles: [...DEFAULT_SAVE.unlockedVehicles] };
    }
  }

  save() {
    if (!this.available) return false;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      return true;
    } catch {
      return false;
    }
  }

  getData() {
    return this.data;
  }

  recordRun({ score, distance }) {
    const cleanScore = Math.floor(sanitizeNumber(score, 0));
    const cleanDistance = sanitizeNumber(distance, 0);

    const isNewBest = cleanScore > this.data.bestScore;
    if (isNewBest) {
      this.data.bestScore = cleanScore;
    }
    if (cleanDistance > this.data.bestDistance) {
      this.data.bestDistance = cleanDistance;
    }
    this.data.totalDistance += cleanDistance;
    this.data.totalRuns += 1;

    this.save();
    return isNewBest;
  }

  unlockVehicle(vehicleId) {
    if (!this.data.unlockedVehicles.includes(vehicleId)) {
      this.data.unlockedVehicles.push(vehicleId);
      this.save();
      return true;
    }
    return false;
  }

  selectVehicle(vehicleId) {
    if (this.data.unlockedVehicles.includes(vehicleId)) {
      this.data.selectedVehicle = vehicleId;
      this.save();
      return true;
    }
    return false;
  }

  setMuted(muted) {
    this.data.soundMuted = Boolean(muted);
    this.save();
  }

  setLowGraphics(low) {
    this.data.lowGraphics = Boolean(low);
    this.save();
  }

  resetProgress() {
    const keepMuted = this.data.soundMuted;
    const keepLow = this.data.lowGraphics;
    this.data = {
      ...DEFAULT_SAVE,
      unlockedVehicles: [...DEFAULT_SAVE.unlockedVehicles],
      soundMuted: keepMuted,
      lowGraphics: keepLow,
    };
    this.save();
    return this.data;
  }
}
