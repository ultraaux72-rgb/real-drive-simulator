/**
 * ui.js — Manages all 7 game screens, HUD updates, garage bindings, and orientation prompt
 */

import { GameState } from './game.js';

export class UIManager {
  constructor({ game, garage, storage, audio }) {
    this.game = game;
    this.garage = garage;
    this.storage = storage;
    this.audio = audio;

    this.els = {
      // Screens
      menuScreen: document.getElementById('screen-menu'),
      garageScreen: document.getElementById('screen-garage'),
      countdownScreen: document.getElementById('screen-countdown'),
      hudScreen: document.getElementById('screen-hud'),
      pauseScreen: document.getElementById('screen-pause'),
      gameoverScreen: document.getElementById('screen-gameover'),
      settingsScreen: document.getElementById('screen-settings'),
      orientationOverlay: document.getElementById('orientation-overlay'),

      // Menu
      menuBestScore: document.getElementById('menu-best-score'),
      menuTotalDist: document.getElementById('menu-total-dist'),
      menuSelectedCar: document.getElementById('menu-selected-car'),
      btnPlay: document.getElementById('btn-play'),
      btnGarage: document.getElementById('btn-garage'),
      btnSettings: document.getElementById('btn-settings'),
      btnMuteMenu: document.getElementById('btn-mute-menu'),

      // Garage
      garageCarName: document.getElementById('garage-car-name'),
      garageCarClass: document.getElementById('garage-car-class'),
      garageCarDesc: document.getElementById('garage-car-desc'),
      garagePaintDot: document.getElementById('garage-paint-dot'),
      garageUnlockStatus: document.getElementById('garage-unlock-status'),
      statSpeed: document.getElementById('stat-speed'),
      statAccel: document.getElementById('stat-accel'),
      statHandling: document.getElementById('stat-handling'),
      statNitro: document.getElementById('stat-nitro'),
      garageDots: document.getElementById('garage-dots'),
      btnGaragePrev: document.getElementById('btn-garage-prev'),
      btnGarageNext: document.getElementById('btn-garage-next'),
      btnGarageSelect: document.getElementById('btn-garage-select'),
      btnGarageBack: document.getElementById('btn-garage-back'),

      // Countdown
      countdownText: document.getElementById('countdown-text'),

      // HUD
      hudSpeed: document.getElementById('hud-speed'),
      hudDistance: document.getElementById('hud-distance'),
      hudScore: document.getElementById('hud-score'),
      hudNitroBar: document.getElementById('hud-nitro-bar'),
      hudNitroPct: document.getElementById('hud-nitro-pct'),
      hudNearMiss: document.getElementById('hud-near-miss'),
      hudNitroGlow: document.getElementById('nitro-screen-glow'),
      btnPause: document.getElementById('btn-pause'),
      btnNitro: document.getElementById('btn-nitro'),
      btnMuteHud: document.getElementById('btn-mute-hud'),

      // Pause
      btnResume: document.getElementById('btn-resume'),
      btnPauseRestart: document.getElementById('btn-pause-restart'),
      btnPauseSettings: document.getElementById('btn-pause-settings'),
      btnPauseMenu: document.getElementById('btn-pause-menu'),

      // Game Over
      goBadge: document.getElementById('go-badge'),
      goScore: document.getElementById('go-score'),
      goBest: document.getElementById('go-best'),
      goDistance: document.getElementById('go-distance'),
      goUnlockToast: document.getElementById('go-unlock-toast'),
      btnRestart: document.getElementById('btn-restart'),
      btnGoGarage: document.getElementById('btn-go-garage'),
      btnGoMenu: document.getElementById('btn-go-menu'),

      // Settings
      toggleSound: document.getElementById('toggle-sound'),
      toggleLowGfx: document.getElementById('toggle-low-gfx'),
      btnResetSave: document.getElementById('btn-reset-save'),
      btnSettingsBack: document.getElementById('btn-settings-back'),
      settingsStatus: document.getElementById('settings-status'),

      // Orientation
      btnContinuePortrait: document.getElementById('btn-continue-portrait'),
    };

    this._lastHudPush = 0;
    this._nearMissTimeout = null;
    this._countdownClearTimeout = null;
    this.portraitDismissed = false;

    this._buildGarageDots();
    this._bindButtons();
    this._checkOrientation();
    window.addEventListener('resize', () => this._checkOrientation());
    this.syncMenuStats();
    this.syncSoundButtons();
    this.syncSettingsUI();
  }

  _buildGarageDots() {
    if (!this.els.garageDots) return;
    this.els.garageDots.innerHTML = '';
    const cars = this.garage.getAll();
    cars.forEach((car) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'garage-dot';
      dot.setAttribute('aria-label', car.name);
      dot.addEventListener('click', () => {
        this._clickSound();
        const v = this.garage.setPreviewById(car.id);
        this.game.previewGarageVehicle(v);
        this.syncGarageUI();
      });
      this.els.garageDots.appendChild(dot);
    });
  }

  _clickSound() {
    this.audio.unlock();
    this.audio.playClick();
  }

  _bindButtons() {
    const on = (el, fn) => {
      if (!el) return;
      el.addEventListener('click', () => {
        this._clickSound();
        fn();
      });
    };

    // Menu
    on(this.els.btnPlay, () => this.game.startRace());
    on(this.els.btnGarage, () => {
      this.game.openGarage();
      this.syncGarageUI();
    });
    on(this.els.btnSettings, () => {
      this.syncSettingsUI();
      this.game.openSettings(GameState.MENU);
    });
    on(this.els.btnMuteMenu, () => this.toggleMute());
    on(this.els.btnMuteHud, () => this.toggleMute());

    // Garage
    on(this.els.btnGaragePrev, () => {
      const v = this.garage.stepPreview(-1);
      this.game.previewGarageVehicle(v);
      this.syncGarageUI();
    });
    on(this.els.btnGarageNext, () => {
      const v = this.garage.stepPreview(1);
      this.game.previewGarageVehicle(v);
      this.syncGarageUI();
    });
    on(this.els.btnGarageSelect, () => {
      const v = this.garage.getPreviewVehicle();
      if (this.garage.isUnlocked(v.id)) {
        this.garage.select(v.id);
        this.syncGarageUI();
        this.syncMenuStats();
      }
    });
    on(this.els.btnGarageBack, () => {
      this.game.openMenu();
      this.syncMenuStats();
    });

    // HUD Pause
    on(this.els.btnPause, () => this.game.pause());

    // Pause menu
    on(this.els.btnResume, () => this.game.resume());
    on(this.els.btnPauseRestart, () => this.game.startRace());
    on(this.els.btnPauseSettings, () => {
      this.syncSettingsUI();
      this.game.openSettings(GameState.PAUSED);
    });
    on(this.els.btnPauseMenu, () => {
      this.game.openMenu();
      this.syncMenuStats();
    });

    // Game Over
    on(this.els.btnRestart, () => this.game.startRace());
    on(this.els.btnGoGarage, () => {
      this.game.openGarage();
      this.syncGarageUI();
    });
    on(this.els.btnGoMenu, () => {
      this.game.openMenu();
      this.syncMenuStats();
    });

    // Settings
    if (this.els.toggleSound) {
      this.els.toggleSound.addEventListener('change', (e) => {
        this._clickSound();
        const muted = !e.target.checked;
        this.audio.setMuted(muted);
        this.storage.setMuted(muted);
        this.syncSoundButtons();
      });
    }
    if (this.els.toggleLowGfx) {
      this.els.toggleLowGfx.addEventListener('change', (e) => {
        this._clickSound();
        this.game.setLowGraphics(Boolean(e.target.checked));
        this._flashSettingsStatus(e.target.checked ? 'Low graphics enabled' : 'High graphics enabled');
      });
    }
    on(this.els.btnResetSave, () => {
      this.storage.resetProgress();
      this.garage.setPreviewById('apex_gt');
      this.game.previewGarageVehicle(this.garage.getSelectedVehicle());
      this.syncMenuStats();
      this.syncGarageUI();
      this._flashSettingsStatus('Progress reset to defaults');
    });
    on(this.els.btnSettingsBack, () => {
      this.game.closeSettings();
    });

    // Portrait continue
    on(this.els.btnContinuePortrait, () => {
      this.portraitDismissed = true;
      this.els.orientationOverlay.classList.add('is-hidden');
    });
  }

  _flashSettingsStatus(msg) {
    if (!this.els.settingsStatus) return;
    this.els.settingsStatus.textContent = msg;
    this.els.settingsStatus.classList.add('is-visible');
    clearTimeout(this._settingsMsgTimer);
    this._settingsMsgTimer = setTimeout(() => {
      this.els.settingsStatus.classList.remove('is-visible');
    }, 2200);
  }

  toggleMute() {
    const nextMuted = !this.audio.isMuted();
    this.audio.setMuted(nextMuted);
    this.storage.setMuted(nextMuted);
    this.syncSoundButtons();
    this.syncSettingsUI();
  }

  syncSoundButtons() {
    const muted = this.audio.isMuted();
    const label = muted ? 'AUDIO OFF' : 'AUDIO ON';
    if (this.els.btnMuteMenu) {
      this.els.btnMuteMenu.textContent = label;
      this.els.btnMuteMenu.classList.toggle('is-muted', muted);
    }
    if (this.els.btnMuteHud) {
      this.els.btnMuteHud.textContent = muted ? 'MUTE' : 'SFX';
      this.els.btnMuteHud.classList.toggle('is-muted', muted);
    }
  }

  syncSettingsUI() {
    if (this.els.toggleSound) {
      this.els.toggleSound.checked = !this.storage.getData().soundMuted;
    }
    if (this.els.toggleLowGfx) {
      this.els.toggleLowGfx.checked = this.storage.getData().lowGraphics;
    }
  }

  syncMenuStats() {
    const data = this.storage.getData();
    const selected = this.garage.getSelectedVehicle();
    if (this.els.menuBestScore) this.els.menuBestScore.textContent = data.bestScore.toLocaleString();
    if (this.els.menuTotalDist) this.els.menuTotalDist.textContent = `${(data.totalDistance / 1000).toFixed(1)} KM`;
    if (this.els.menuSelectedCar) this.els.menuSelectedCar.textContent = selected.name;
  }

  syncGarageUI() {
    const car = this.garage.getPreviewVehicle();
    const unlocked = this.garage.isUnlocked(car.id);
    const selected = this.garage.isSelected(car.id);

    this.els.garageCarName.textContent = car.name;
    this.els.garageCarClass.textContent = car.classLabel;
    this.els.garageCarDesc.textContent = car.description;
    if (this.els.garagePaintDot) {
      this.els.garagePaintDot.style.backgroundColor = car.paintHex;
    }

    this.els.statSpeed.style.width = `${car.stats.speed}%`;
    this.els.statAccel.style.width = `${car.stats.acceleration}%`;
    this.els.statHandling.style.width = `${car.stats.handling}%`;
    this.els.statNitro.style.width = `${car.stats.nitro}%`;

    if (unlocked) {
      this.els.garageUnlockStatus.textContent = selected ? 'CURRENTLY EQUIPPED' : 'UNLOCKED & READY';
      this.els.garageUnlockStatus.classList.remove('is-locked');
      this.els.btnGarageSelect.disabled = selected;
      this.els.btnGarageSelect.textContent = selected ? 'EQUIPPED' : 'SELECT CAR';
      this.els.btnGarageSelect.classList.toggle('is-equipped', selected);
    } else {
      this.els.garageUnlockStatus.textContent = this.garage.getUnlockProgressText(car);
      this.els.garageUnlockStatus.classList.add('is-locked');
      this.els.btnGarageSelect.disabled = true;
      this.els.btnGarageSelect.textContent = 'LOCKED';
      this.els.btnGarageSelect.classList.remove('is-equipped');
    }

    const dots = this.els.garageDots.querySelectorAll('.garage-dot');
    const all = this.garage.getAll();
    dots.forEach((dot, idx) => {
      dot.classList.toggle('is-active', all[idx].id === car.id);
      dot.classList.toggle('is-locked', !this.garage.isUnlocked(all[idx].id));
    });
  }

  onStateChange(state) {
    const map = {
      [GameState.MENU]: this.els.menuScreen,
      [GameState.GARAGE]: this.els.garageScreen,
      [GameState.COUNTDOWN]: this.els.countdownScreen,
      [GameState.PLAYING]: this.els.hudScreen,
      [GameState.PAUSED]: this.els.pauseScreen,
      [GameState.GAMEOVER]: this.els.gameoverScreen,
      [GameState.SETTINGS]: this.els.settingsScreen,
    };

    Object.values(map).forEach((el) => {
      if (el) el.classList.remove('is-active');
    });
    if (map[state]) {
      map[state].classList.add('is-active');
    }

    // Keep HUD faintly visible behind pause screen & countdown
    if (state === GameState.COUNTDOWN || state === GameState.PAUSED) {
      this.els.hudScreen.classList.add('is-active');
    }

    if (state === GameState.MENU) {
      this.syncMenuStats();
      this.els.hudNitroGlow.classList.remove('is-active');
    }

    if (state === GameState.GARAGE) {
      this.syncGarageUI();
    }

    if (state === GameState.PLAYING) {
      this.els.countdownText.classList.remove('is-visible');
    }
  }

  onCountdownTick(label) {
    if (!this.els.countdownText) return;
    this.els.countdownText.textContent = label;
    this.els.countdownText.classList.remove('is-pop');
    void this.els.countdownText.offsetWidth; // restart crisp keyframe animation
    this.els.countdownText.classList.add('is-visible', 'is-pop');

    clearTimeout(this._countdownClearTimeout);
    if (label === 'GO!') {
      this._countdownClearTimeout = setTimeout(() => {
        this.els.countdownText.classList.remove('is-visible', 'is-pop');
      }, 650);
    }
  }

  onHudUpdate({ speedKmh, distance, score, nitro, nitroActive, nitroReady, force = false }) {
    const now = performance.now();
    // Throttle DOM updates slightly (~30 Hz) to keep mobile frame pacing rock solid
    if (!force && now - this._lastHudPush < 32) return;
    this._lastHudPush = now;

    this.els.hudSpeed.textContent = String(speedKmh);
    this.els.hudDistance.textContent = distance >= 1000
      ? `${(distance / 1000).toFixed(2)} KM`
      : `${Math.floor(distance)} M`;
    this.els.hudScore.textContent = score.toLocaleString();

    const nClamped = Math.round(nitro);
    this.els.hudNitroBar.style.width = `${nClamped}%`;
    this.els.hudNitroPct.textContent = `${nClamped}%`;
    this.els.hudNitroBar.classList.toggle('is-burning', nitroActive);
    this.els.hudNitroGlow.classList.toggle('is-active', nitroActive);

    if (this.els.btnNitro) {
      this.els.btnNitro.classList.toggle('is-ready', nitroReady);
      this.els.btnNitro.classList.toggle('is-active', nitroActive);
    }
  }

  onNearMiss(pts, combo) {
    if (!this.els.hudNearMiss) return;
    this.els.hudNearMiss.textContent = combo > 1 ? `NEAR MISS ×${combo}  +${pts}` : `NEAR MISS  +${pts}`;
    this.els.hudNearMiss.classList.remove('is-pop');
    void this.els.hudNearMiss.offsetWidth;
    this.els.hudNearMiss.classList.add('is-pop');
    clearTimeout(this._nearMissTimeout);
    this._nearMissTimeout = setTimeout(() => {
      this.els.hudNearMiss.classList.remove('is-pop');
    }, 950);
  }

  onGameOver({ score, distance, bestScore, isNewBest, newlyUnlocked }) {
    this.els.hudNitroGlow.classList.remove('is-active');
    this.els.goScore.textContent = score.toLocaleString();
    this.els.goBest.textContent = bestScore.toLocaleString();
    this.els.goDistance.textContent = distance >= 1000
      ? `${(distance / 1000).toFixed(2)} KM`
      : `${Math.floor(distance)} M`;

    this.els.goBadge.classList.toggle('is-visible', isNewBest);

    if (newlyUnlocked && newlyUnlocked.length > 0) {
      this.els.goUnlockToast.textContent = `NEW CAR UNLOCKED: ${newlyUnlocked.map((c) => c.name).join(', ')}`;
      this.els.goUnlockToast.classList.add('is-visible');
    } else {
      this.els.goUnlockToast.classList.remove('is-visible');
    }
  }

  _checkOrientation() {
    const isNarrowPortrait = window.innerHeight > window.innerWidth * 1.15 && window.innerWidth < 760;
    if (isNarrowPortrait && !this.portraitDismissed) {
      this.els.orientationOverlay.classList.remove('is-hidden');
    } else {
      this.els.orientationOverlay.classList.add('is-hidden');
    }
  }
}
