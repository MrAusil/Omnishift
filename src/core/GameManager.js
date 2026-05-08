import * as THREE from 'three';
import { GAME_CONFIG } from '../utils/constants.js';
import { SaveManager } from '../systems/SaveManager.js';
import { SceneManager } from './SceneManager.js';
import { InputManager } from '../systems/InputManager.js';
import { EnemyManager } from '../systems/EnemyManager.js';
import { MissionManager } from '../systems/MissionManager.js';
import { UIManager } from '../ui/UIManager.js';
import { AudioManager } from '../audio/AudioManager.js';
import { FXManager } from '../effects/FXManager.js';
import { Player } from '../entities/Player.js';

export class GameManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.running = false;
    this.paused = false;
    this.debug = false;
    this.isMobile = window.innerWidth <= GAME_CONFIG.mobileBreakpoint || 'ontouchstart' in window;
    this.saveManager = new SaveManager();
    this.settings = this.saveManager.loadSettings();
    this.progress = this.saveManager.loadProgress();
    this.sceneManager = new SceneManager(canvas, this.settings);
    this.sceneManager.game = this;
    this.audioManager = new AudioManager(this.settings);
    this.fxManager = new FXManager(this.sceneManager.scene);
    this.inputManager = new InputManager(this);
    this.player = new Player(this);
    this.enemyManager = new EnemyManager(this);
    this.missionManager = new MissionManager(this);
    this.uiManager = new UIManager(this);
    this.sceneManager.scene.add(this.player.mesh);
    this.lastFrameInfo = { fps: 0, drawCalls: 0 };
    this.sceneManager.setShadows(this.settings.shadows);
    this.restart(false);
  }

  async start() {
    await this.audioManager.unlock();
    this.running = true;
    this.paused = false;
    this.uiManager.showHud();
    if (!this.isMobile) this.canvas.requestPointerLock();
  }

  restart(showHud = true) {
    this.running = showHud;
    this.paused = false;
    this.player.reset(new THREE.Vector3(0, 0, 10));
    this.enemyManager.reset();
    this.missionManager.reset();
    if (showHud) this.uiManager.showHud();
  }

  endRun() {
    this.running = false;
    this.paused = false;
    document.exitPointerLock?.();
    this.progress.highScore = Math.max(this.progress.highScore, this.player.score);
    this.progress.highestLevel = Math.max(this.progress.highestLevel, this.player.level);
    this.saveManager.saveProgress(this.progress);
    this.saveManager.pushScore({ score: this.player.score, level: this.player.level, date: new Date().toISOString() });
    this.uiManager.showGameOver();
  }

  togglePause(forceValue) {
    if (!this.running) return;
    this.paused = forceValue ?? !this.paused;
    this.uiManager.setPaused(this.paused);
    if (this.paused) {
      document.exitPointerLock?.();
    } else if (!this.isMobile) {
      this.canvas.requestPointerLock();
    }
  }

  toggleDebug() {
    this.debug = !this.debug;
    this.uiManager.setDebugVisible(this.debug);
  }

  update() {
    requestAnimationFrame(() => this.update());
    let dt = Math.min(this.clock.getDelta(), GAME_CONFIG.maxDelta);
    this.elapsed += dt;
    const rawDt = dt;

    this.fxManager.update(dt);
    dt *= this.fxManager.timeScale;
    this.audioManager.update(dt);

    if (this.running && !this.paused) {
      const input = this.inputManager.getState();
      this.player.update(dt, input);
      this.enemyManager.update(dt);
      this.missionManager.update(dt);
      this.sceneManager.updateEnvironment(this.elapsed);
      this.sceneManager.updateCamera(this.player, input, dt, this.fxManager.cameraShake);
      this.uiManager.update({ fps: 1 / Math.max(rawDt, 0.0001), drawCalls: this.sceneManager.renderer.info.render.calls });
    }

    this.sceneManager.render();
  }
}
