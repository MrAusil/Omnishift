import { ALIEN_FORMS } from '../utils/constants.js';
import { clamp } from '../utils/math.js';

export class UIManager {
  constructor(game) {
    this.game = game;
    this.refs = {
      hud: document.getElementById('hud'),
      crosshair: document.getElementById('crosshair'),
      healthFill: document.getElementById('health-fill'),
      healthText: document.getElementById('health-text'),
      energyFill: document.getElementById('energy-fill'),
      energyText: document.getElementById('energy-text'),
      xpFill: document.getElementById('xp-fill'),
      levelText: document.getElementById('level-text'),
      transformFill: document.getElementById('transform-fill'),
      abilityFill: document.getElementById('ability-fill'),
      scoreText: document.getElementById('score-text'),
      comboText: document.getElementById('combo-text'),
      formIcon: document.getElementById('form-icon'),
      formName: document.getElementById('form-name'),
      formSubtext: document.getElementById('form-subtext'),
      missionTitle: document.getElementById('mission-title'),
      missionText: document.getElementById('mission-text'),
      missionReward: document.getElementById('mission-reward'),
      radar: document.getElementById('radar-canvas'),
      radialMenu: document.getElementById('radial-menu'),
      toast: document.getElementById('objective-toast'),
      debugPanel: document.getElementById('debug-panel'),
      debugStats: document.getElementById('debug-stats'),
      damageIndicator: document.getElementById('damage-indicator'),
      touchControls: document.getElementById('touch-controls'),
      startScreen: document.getElementById('start-screen'),
      pauseMenu: document.getElementById('pause-menu'),
      settingsMenu: document.getElementById('settings-menu'),
      gameOver: document.getElementById('game-over'),
      finalSummary: document.getElementById('final-summary'),
    };

    this.enemyBars = new Map();
    this.radialOpen = false;
    this.toastTimeout = null;
    this.buildRadialMenu();
    this.bindMenus();
  }

  bindMenus() {
    document.getElementById('start-btn').addEventListener('click', () => this.game.start());
    document.getElementById('retry-btn').addEventListener('click', () => this.game.restart());
    document.getElementById('restart-btn').addEventListener('click', () => this.game.restart());
    document.getElementById('resume-btn').addEventListener('click', () => this.game.togglePause(false));
    document.getElementById('settings-btn').addEventListener('click', () => this.openSettings());
    document.getElementById('close-settings-btn').addEventListener('click', () => this.closeSettings());
    document.getElementById('how-btn').addEventListener('click', () => this.toast('Q opens forms. E uses form ability.'));

    document.getElementById('spawn-melee-btn').addEventListener('click', () => this.game.enemyManager.spawnSpecific('melee'));
    document.getElementById('spawn-drone-btn').addEventListener('click', () => this.game.enemyManager.spawnSpecific('drone'));
    document.getElementById('spawn-heavy-btn').addEventListener('click', () => this.game.enemyManager.spawnSpecific('heavy'));
    document.getElementById('toggle-collisions-btn').addEventListener('click', () => this.game.sceneManager.toggleCollisionDebug());

    const volumeSlider = document.getElementById('volume-slider');
    const shadowToggle = document.getElementById('shadow-toggle');
    const touchToggle = document.getElementById('touch-toggle');

    volumeSlider.value = this.game.settings.volume;
    shadowToggle.checked = this.game.settings.shadows;
    touchToggle.checked = this.game.settings.showTouchControls;

    volumeSlider.addEventListener('input', () => {
      const volume = Number(volumeSlider.value);
      this.game.audioManager.setVolume(volume);
      this.game.settings.volume = volume;
      this.game.saveManager.saveSettings(this.game.settings);
    });

    shadowToggle.addEventListener('change', () => {
      this.game.settings.shadows = shadowToggle.checked;
      this.game.sceneManager.setShadows(shadowToggle.checked);
      this.game.saveManager.saveSettings(this.game.settings);
    });

    touchToggle.addEventListener('change', () => {
      this.game.settings.showTouchControls = touchToggle.checked;
      this.updateTouchControls();
      this.game.saveManager.saveSettings(this.game.settings);
    });
  }

  buildRadialMenu() {
    const entries = ['speed', 'power', 'stealth'];
    const radius = 108;
    entries.forEach((formId, index) => {
      const form = ALIEN_FORMS[formId];
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'radial-option';
      button.style.left = `${Math.cos((-Math.PI / 2) + index * ((Math.PI * 2) / entries.length)) * radius}px`;
      button.style.top = `${Math.sin((-Math.PI / 2) + index * ((Math.PI * 2) / entries.length)) * radius}px`;
      button.innerHTML = `<strong>${form.icon}</strong><span>${form.name}</span>`;
      button.addEventListener('click', () => {
        this.game.player.transform(formId);
        this.toggleRadialMenu(false);
      });
      this.refs.radialMenu.appendChild(button);
    });
  }

  showHud() {
    this.refs.startScreen.classList.add('hidden');
    this.refs.gameOver.classList.add('hidden');
    this.refs.hud.classList.remove('hidden');
    this.refs.crosshair.classList.remove('hidden');
    this.updateTouchControls();
  }

  showGameOver() {
    this.refs.finalSummary.textContent = `Score ${this.game.player.score} | Level ${this.game.player.level}`;
    this.refs.gameOver.classList.remove('hidden');
    this.refs.hud.classList.add('hidden');
    this.refs.crosshair.classList.add('hidden');
  }

  updateTouchControls() {
    const shouldShow = this.game.isMobile && this.game.settings.showTouchControls;
    this.refs.touchControls.classList.toggle('hidden', !shouldShow);
  }

  update(deltaInfo) {
    const player = this.game.player;
    const transformRatio = player.form.id === 'human'
      ? clamp(1 - player.transformCooldown / Math.max(2.5, 8.2 + player.progression.transformCooldownBonus), 0, 1)
      : clamp(player.transformTimer / Math.max(0.01, player.form.transformDuration + player.progression.durationBonus), 0, 1);
    const abilityRatio = player.form.abilityCooldown
      ? clamp(1 - player.abilityCooldown / player.form.abilityCooldown, 0, 1)
      : 1;
    this.refs.healthFill.style.width = `${(player.health / player.maxHealth) * 100}%`;
    this.refs.healthText.textContent = `${Math.ceil(player.health)} / ${player.maxHealth}`;
    this.refs.energyFill.style.width = `${player.energy}%`;
    this.refs.energyText.textContent = `${Math.ceil(player.energy)}%`;
    this.refs.levelText.textContent = `Lv. ${player.level}`;
    this.refs.xpFill.style.width = `${clamp((player.xp / (player.level * 300)) * 100, 0, 100)}%`;
    this.refs.scoreText.textContent = `Score ${player.score}`;
    this.refs.comboText.textContent = `Combo x${player.combo}`;
    this.refs.formIcon.textContent = player.form.icon;
    this.refs.formName.textContent = player.form.name;
    this.refs.formSubtext.textContent = player.form.subtitle;
    this.refs.transformFill.style.width = `${transformRatio * 100}%`;
    this.refs.abilityFill.style.width = `${abilityRatio * 100}%`;
    this.refs.debugStats.textContent = `FPS: ${Math.round(deltaInfo.fps)} | Enemies: ${this.game.enemyManager.enemies.length} | Draws: ${deltaInfo.drawCalls}`;

    this.drawRadar();
    this.updateEnemyBars();
  }

  setMission({ title, description, reward }) {
    this.refs.missionTitle.textContent = title;
    this.refs.missionText.textContent = description;
    this.refs.missionReward.textContent = reward;
  }

  drawRadar() {
    const canvas = this.refs.radar;
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    const half = size / 2;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(6, 16, 24, 0.9)';
    ctx.beginPath();
    ctx.arc(half, half, half - 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 210, 255, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(half, half, half - 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(half, 10);
    ctx.lineTo(half, size - 10);
    ctx.moveTo(10, half);
    ctx.lineTo(size - 10, half);
    ctx.stroke();

    const mapScale = size / (this.game.sceneManager.worldSize * 2.4);
    const player = this.game.player.mesh.position;

    for (const enemy of this.game.enemyManager.enemies) {
      if (!enemy.alive) continue;
      const dx = (enemy.mesh.position.x - player.x) * mapScale;
      const dz = (enemy.mesh.position.z - player.z) * mapScale;
      ctx.fillStyle = enemy.type.id === 'heavy' ? '#ffd166' : enemy.type.id === 'drone' ? '#8efcff' : '#ff6d7f';
      ctx.beginPath();
      ctx.arc(half + dx, half + dz, enemy.type.id === 'heavy' ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#73ffb8';
    ctx.beginPath();
    ctx.arc(half, half, 5, 0, Math.PI * 2);
    ctx.fill();

    const angle = this.game.sceneManager.cameraRig.rotation.y;
    ctx.strokeStyle = '#73ffb8';
    ctx.beginPath();
    ctx.moveTo(half, half);
    ctx.lineTo(half - Math.sin(angle) * 14, half - Math.cos(angle) * 14);
    ctx.stroke();
  }

  updateEnemyBars() {
    const camera = this.game.sceneManager.camera;
    const width = window.innerWidth;
    const height = window.innerHeight;

    for (const enemy of this.game.enemyManager.enemies) {
      if (!enemy.alive) {
        this.removeEnemyBar(enemy.id);
        continue;
      }
      const projected = enemy.getUiPosition(camera);
      if (projected.z > 1) {
        this.removeEnemyBar(enemy.id);
        continue;
      }
      let bar = this.enemyBars.get(enemy.id);
      if (!bar) {
        bar = document.createElement('div');
        bar.className = 'enemy-bar';
        bar.innerHTML = '<div class="enemy-bar-fill"></div>';
        document.body.appendChild(bar);
        this.enemyBars.set(enemy.id, bar);
      }
      const x = (projected.x * 0.5 + 0.5) * width;
      const y = (-projected.y * 0.5 + 0.5) * height;
      bar.style.transform = `translate(${x - 26}px, ${y}px)`;
      bar.firstElementChild.style.width = `${enemy.getHealthRatio() * 100}%`;
    }
  }

  removeEnemyBar(enemyId) {
    const element = this.enemyBars.get(enemyId);
    if (!element) return;
    element.remove();
    this.enemyBars.delete(enemyId);
  }

  toggleRadialMenu(forceState) {
    this.radialOpen = forceState ?? !this.radialOpen;
    this.refs.radialMenu.classList.toggle('hidden', !this.radialOpen);
    if (this.radialOpen && document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  openSettings() {
    this.refs.settingsMenu.classList.remove('hidden');
    this.refs.pauseMenu.classList.add('hidden');
  }

  closeSettings() {
    this.refs.settingsMenu.classList.add('hidden');
    if (this.game.paused) this.refs.pauseMenu.classList.remove('hidden');
  }

  setPaused(paused) {
    this.refs.pauseMenu.classList.toggle('hidden', !paused);
  }

  setDebugVisible(visible) {
    this.refs.debugPanel.classList.toggle('hidden', !visible);
  }

  toast(message) {
    this.refs.toast.textContent = message;
    this.refs.toast.classList.remove('hidden');
    clearTimeout(this.toastTimeout);
    this.toastTimeout = window.setTimeout(() => this.refs.toast.classList.add('hidden'), 2200);
  }

  showDamageIndicator(sourcePosition, playerPosition) {
    const dx = sourcePosition.x - playerPosition.x;
    const dz = sourcePosition.z - playerPosition.z;
    const angle = Math.atan2(dx, dz);
    this.refs.damageIndicator.classList.remove('hidden');
    this.refs.damageIndicator.style.transform = `translate(-50%, -50%) rotate(${angle}rad)`;
    window.clearTimeout(this.damageTimer);
    this.damageTimer = window.setTimeout(() => this.refs.damageIndicator.classList.add('hidden'), 280);
  }
}
