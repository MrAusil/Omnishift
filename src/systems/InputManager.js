import * as THREE from 'three';

export class InputManager {
  constructor(game) {
    this.game = game;
    this.keys = new Set();
    this.lookDelta = new THREE.Vector2();
    this.move = new THREE.Vector2();
    this.attackPressed = false;
    this.abilityPressed = false;
    this.jumpPressed = false;
    this.sprint = false;
    this.pointerLocked = false;
    this.touchState = {
      active: false,
      joystickId: null,
      center: { x: 0, y: 0 },
      vector: new THREE.Vector2(),
    };
    this.setupDesktopInput();
    this.setupTouchInput();
  }

  setupDesktopInput() {
    const canvas = this.game.canvas;

    window.addEventListener('keydown', (event) => {
      this.keys.add(event.code);
      if (event.code === 'Space') this.jumpPressed = true;
      if (event.code === 'KeyP') this.game.togglePause();
      if (event.code === 'F3') this.game.toggleDebug();
      if (event.code === 'KeyQ') {
        event.preventDefault();
        this.game.uiManager.toggleRadialMenu();
      }
      if (event.code === 'KeyE') this.abilityPressed = true;
    });

    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });

    window.addEventListener('mousemove', (event) => {
      if (!this.pointerLocked || this.game.paused || !this.game.running) return;
      this.lookDelta.x += event.movementX;
      this.lookDelta.y += event.movementY;
    });

    window.addEventListener('mousedown', (event) => {
      if (event.button === 0) {
        if (!this.pointerLocked && this.game.running && !this.game.isMobile) {
          canvas.requestPointerLock();
        }
        this.attackPressed = true;
      }
    });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === canvas;
    });

    canvas.addEventListener('click', () => {
      if (this.game.running && !this.game.isMobile && !this.pointerLocked) canvas.requestPointerLock();
    });
  }

  setupTouchInput() {
    const joystickZone = document.getElementById('joystick-zone');
    const thumb = document.getElementById('joystick-thumb');
    const bindAction = (id, callback) => {
      const element = document.getElementById(id);
      element.addEventListener('touchstart', (event) => {
        event.preventDefault();
        callback();
      }, { passive: false });
      element.addEventListener('mousedown', (event) => {
        event.preventDefault();
        callback();
      });
    };

    bindAction('touch-attack', () => { this.attackPressed = true; });
    bindAction('touch-ability', () => { this.abilityPressed = true; });
    bindAction('touch-jump', () => { this.jumpPressed = true; });
    bindAction('touch-transform', () => { this.game.uiManager.toggleRadialMenu(); });

    joystickZone.addEventListener('touchstart', (event) => {
      const touch = event.changedTouches[0];
      const rect = joystickZone.getBoundingClientRect();
      this.touchState.active = true;
      this.touchState.joystickId = touch.identifier;
      this.touchState.center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      this.updateJoystick(touch.clientX, touch.clientY, thumb);
    }, { passive: true });

    joystickZone.addEventListener('touchmove', (event) => {
      for (const touch of event.changedTouches) {
        if (touch.identifier === this.touchState.joystickId) {
          this.updateJoystick(touch.clientX, touch.clientY, thumb);
        }
      }
    }, { passive: true });

    const stopJoystick = () => {
      this.touchState.active = false;
      this.touchState.vector.set(0, 0);
      thumb.style.transform = 'translate(-50%, -50%)';
    };

    joystickZone.addEventListener('touchend', stopJoystick, { passive: true });
    joystickZone.addEventListener('touchcancel', stopJoystick, { passive: true });
  }

  updateJoystick(clientX, clientY, thumb) {
    const dx = clientX - this.touchState.center.x;
    const dy = clientY - this.touchState.center.y;
    const maxDistance = 44;
    const length = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(maxDistance, length);
    const nx = (dx / length) * clamped;
    const ny = (dy / length) * clamped;
    thumb.style.transform = `translate(calc(-50% + ${nx}px), calc(-50% + ${ny}px))`;
    this.touchState.vector.set(nx / maxDistance, -ny / maxDistance);
  }

  getState() {
    this.move.set(
      (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0),
      (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0)
    );

    if (this.touchState.active) {
      this.move.copy(this.touchState.vector);
    }

    this.sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    const state = {
      move: this.move.clone(),
      lookDelta: this.lookDelta.clone(),
      attackPressed: this.attackPressed,
      abilityPressed: this.abilityPressed,
      jumpPressed: this.jumpPressed,
      sprint: this.sprint,
    };

    this.lookDelta.set(0, 0);
    this.attackPressed = false;
    this.abilityPressed = false;
    this.jumpPressed = false;
    return state;
  }
}
