/**
 * main.js — Bootstraps REAL DRIVE, connects Game, Garage, Storage, Audio, Input, and UI
 */

import { StorageManager } from './storage.js';
import { GarageManager } from './garage.js';
import { AudioEngine } from './audio.js';
import { InputController } from './controls.js';
import { RealDriveGame, GameState } from './game.js';
import { UIManager } from './ui.js';

function bootstrap() {
  const canvas = document.getElementById('game-canvas');
  if (!canvas) {
    throw new Error('REAL DRIVE: missing #game-canvas element');
  }

  const storage = new StorageManager();
  const garage = new GarageManager(storage);
  // Ensure any unlocks earned from persisted stats are synced
  garage.checkUnlocks();

  const audio = new AudioEngine(storage.getData().soundMuted);

  let ui = null;
  const game = new RealDriveGame({
    canvas,
    storage,
    garage,
    audio,
    callbacks: {
      onStateChange: (state) => {
        input.setEnabled(state === GameState.PLAYING);
        if (ui) ui.onStateChange(state);
      },
      onCountdownTick: (label) => ui && ui.onCountdownTick(label),
      onHudUpdate: (stats) => ui && ui.onHudUpdate(stats),
      onNearMiss: (pts, combo) => ui && ui.onNearMiss(pts, combo),
      onGameOver: (result) => ui && ui.onGameOver(result),
    },
  });

  const input = new InputController({
    onLeft: () => game.steerLeft(),
    onRight: () => game.steerRight(),
    onBrakeChange: (active) => game.setBraking(active),
    onNitroStart: () => game.triggerNitro(),
    onNitroHoldChange: (active) => game.setHoldNitro(active),
    onPauseToggle: () => game.togglePause(),
    onFirstGesture: () => audio.unlock(),
  });

  input.bindTouchButtons({
    btnLeft: document.getElementById('btn-left'),
    btnRight: document.getElementById('btn-right'),
    btnBrake: document.getElementById('btn-brake'),
    btnNitro: document.getElementById('btn-nitro'),
    canvas,
  });

  ui = new UIManager({ game, garage, storage, audio });
  ui.onStateChange(GameState.MENU);
}

// Safely launch after DOM ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
