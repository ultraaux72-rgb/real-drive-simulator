/**
 * controls.js — Responsive mobile touch/pointer controls + keyboard + canvas swipe
 * Prevents accidental page scrolling, double-tap zoom, and text selection.
 */

export class InputController {
  constructor({ onLeft, onRight, onBrakeChange, onNitroStart, onNitroHoldChange, onPauseToggle, onFirstGesture }) {
    this.onLeft = onLeft;
    this.onRight = onRight;
    this.onBrakeChange = onBrakeChange;
    this.onNitroStart = onNitroStart;
    this.onNitroHoldChange = onNitroHoldChange;
    this.onPauseToggle = onPauseToggle;
    this.onFirstGesture = onFirstGesture;

    this.brakePointers = new Set();
    this.nitroPointers = new Set();
    this.keys = new Set();
    this.swipeStartX = null;
    this.swipeStartY = null;
    this.swipeActive = false;
    this.enabled = false;
    this._gestureFired = false;

    this._bindGlobal();
  }

  _notifyGesture() {
    if (!this._gestureFired && this.onFirstGesture) {
      this._gestureFired = true;
      this.onFirstGesture();
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled) {
      this.brakePointers.clear();
      this.nitroPointers.clear();
      this.onBrakeChange(false);
      this.onNitroHoldChange(false);
    }
  }

  bindTouchButtons({ btnLeft, btnRight, btnBrake, btnNitro, canvas }) {
    // Lane buttons: instant trigger on pointerdown for ultra-low mobile latency
    const bindTap = (el, handler) => {
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this._notifyGesture();
        el.classList.add('is-pressed');
        if (this.enabled) handler();
      }, { passive: false });

      const clearPress = () => el.classList.remove('is-pressed');
      el.addEventListener('pointerup', clearPress);
      el.addEventListener('pointercancel', clearPress);
      el.addEventListener('pointerleave', clearPress);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    };

    bindTap(btnLeft, () => this.onLeft());
    bindTap(btnRight, () => this.onRight());

    // Brake hold button
    if (btnBrake) {
      btnBrake.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this._notifyGesture();
        btnBrake.setPointerCapture?.(e.pointerId);
        this.brakePointers.add(e.pointerId);
        btnBrake.classList.add('is-pressed');
        if (this.enabled) this.onBrakeChange(true);
      }, { passive: false });

      const releaseBrake = (e) => {
        this.brakePointers.delete(e.pointerId);
        if (this.brakePointers.size === 0) {
          btnBrake.classList.remove('is-pressed');
          if (!this.keys.has('ArrowDown') && !this.keys.has('KeyS')) {
            this.onBrakeChange(false);
          }
        }
      };
      btnBrake.addEventListener('pointerup', releaseBrake);
      btnBrake.addEventListener('pointercancel', releaseBrake);
      btnBrake.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    // Nitro button (tap triggers full burst, hold also keeps chaining)
    if (btnNitro) {
      btnNitro.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this._notifyGesture();
        btnNitro.setPointerCapture?.(e.pointerId);
        this.nitroPointers.add(e.pointerId);
        btnNitro.classList.add('is-pressed');
        if (this.enabled) {
          this.onNitroStart();
          this.onNitroHoldChange(true);
        }
      }, { passive: false });

      const releaseNitro = (e) => {
        this.nitroPointers.delete(e.pointerId);
        if (this.nitroPointers.size === 0) {
          btnNitro.classList.remove('is-pressed');
          if (!this._isNitroKeyHeld()) {
            this.onNitroHoldChange(false);
          }
        }
      };
      btnNitro.addEventListener('pointerup', releaseNitro);
      btnNitro.addEventListener('pointercancel', releaseNitro);
      btnNitro.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    // Optional canvas horizontal swipe gesture for effortless one-hand play
    if (canvas) {
      canvas.addEventListener('pointerdown', (e) => {
        this._notifyGesture();
        if (!this.enabled) return;
        this.swipeStartX = e.clientX;
        this.swipeStartY = e.clientY;
        this.swipeActive = true;
      }, { passive: true });

      canvas.addEventListener('pointermove', (e) => {
        if (!this.enabled || !this.swipeActive || this.swipeStartX === null) return;
        const dx = e.clientX - this.swipeStartX;
        const dy = e.clientY - this.swipeStartY;
        if (Math.abs(dx) > 38 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          if (dx < 0) this.onLeft();
          else this.onRight();
          this.swipeStartX = e.clientX;
          this.swipeStartY = e.clientY;
        }
      }, { passive: true });

      const endSwipe = () => {
        this.swipeActive = false;
        this.swipeStartX = null;
        this.swipeStartY = null;
      };
      canvas.addEventListener('pointerup', endSwipe);
      canvas.addEventListener('pointercancel', endSwipe);
    }
  }

  _isNitroKeyHeld() {
    return (
      this.keys.has('Space') ||
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.keys.has('ArrowUp') ||
      this.keys.has('KeyW')
    );
  }

  _bindGlobal() {
    window.addEventListener('keydown', (e) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this._notifyGesture();
      if (e.repeat) return;
      this.keys.add(e.code);

      if (e.code === 'KeyP' || e.code === 'Escape') {
        this.onPauseToggle();
        return;
      }

      if (!this.enabled) return;

      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        this.onLeft();
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        this.onRight();
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        this.onBrakeChange(true);
      } else if (this._isNitroKeyHeld()) {
        this.onNitroStart();
        this.onNitroHoldChange(true);
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        if (this.brakePointers.size === 0 && !this.keys.has('ArrowDown') && !this.keys.has('KeyS')) {
          this.onBrakeChange(false);
        }
      }
      if (!this._isNitroKeyHeld() && this.nitroPointers.size === 0) {
        this.onNitroHoldChange(false);
      }
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.brakePointers.clear();
      this.nitroPointers.clear();
      this.onBrakeChange(false);
      this.onNitroHoldChange(false);
    });

    // Prevent rubber-band scroll on touch devices during gameplay
    document.addEventListener('touchmove', (e) => {
      if (this.enabled) e.preventDefault();
    }, { passive: false });
  }
}
