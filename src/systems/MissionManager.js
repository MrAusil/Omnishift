import * as THREE from 'three';
import { choice, rand } from '../utils/math.js';
import { MISSION_TYPES } from '../utils/constants.js';

export class MissionManager {
  constructor(game) {
    this.game = game;
    this.currentMission = null;
    this.delayTimer = 4;
    this.marker = null;
  }

  reset() {
    this.currentMission = null;
    this.delayTimer = 4;
    this.removeMarker();
    this.game.uiManager.setMission({
      title: 'Patrol the district',
      description: 'Wait for the next city event.',
      reward: 'Reward: Warm-up bonus',
    });
  }

  update(dt) {
    if (!this.currentMission) {
      this.delayTimer -= dt;
      if (this.delayTimer <= 0) this.startMission();
      return;
    }

    const mission = this.currentMission;
    if (mission.type === 'defeat') {
      const alive = mission.targets.filter((enemy) => enemy.alive).length;
      mission.remaining = alive;
      this.game.uiManager.setMission({
        title: 'Enemy Sweep',
        description: `Take out the remaining units: ${alive}`,
        reward: `Reward: +${mission.reward} score`,
      });
      if (alive <= 0) this.completeMission();
    }

    if (mission.type === 'reach') {
      mission.timeLeft -= dt;
      const distance = mission.position.distanceTo(this.game.player.mesh.position);
      this.game.uiManager.setMission({
        title: 'Rapid Response',
        description: `Reach the hot zone in ${Math.ceil(mission.timeLeft)}s. Distance ${Math.round(distance)}m`,
        reward: `Reward: +${mission.reward} score`,
      });
      if (distance < 5) this.completeMission();
      if (mission.timeLeft <= 0) this.failMission('The emergency window closed.');
    }

    if (mission.type === 'destroy') {
      mission.remaining = mission.targets.filter((node) => node.userData.active).length;
      this.game.uiManager.setMission({
        title: 'Sabotage Nodes',
        description: `Destroy reactor cores: ${mission.remaining} left`,
        reward: `Reward: +${mission.reward} score`,
      });
      if (mission.remaining <= 0) this.completeMission();
    }

    if (mission.type === 'protect') {
      mission.timeLeft -= dt;
      mission.civilianHealth = Math.max(0, mission.civilianHealth - mission.pressure * dt);
      this.game.uiManager.setMission({
        title: 'Protect Civilians',
        description: `Hold the line for ${Math.ceil(mission.timeLeft)}s. Safety ${Math.ceil(mission.civilianHealth)}%`,
        reward: `Reward: +${mission.reward} score`,
      });
      if (mission.timeLeft <= 0) this.completeMission();
      if (mission.civilianHealth <= 0) this.failMission('Civilians were overrun.');
    }

    this.updateMarker();
  }

  startMission() {
    const type = choice(MISSION_TYPES);
    const reward = Math.round(rand(120, 220));
    if (type === 'defeat') {
      const center = this.game.sceneManager.getSpawnPointAwayFrom(this.game.player.mesh.position, 20);
      this.game.enemyManager.spawnWave(4, center);
      const targets = this.game.enemyManager.enemies.slice(-4);
      this.currentMission = { type, reward, targets, remaining: targets.length, position: center };
      this.createMarker(center, 0xff655c);
    } else if (type === 'reach') {
      const position = this.game.sceneManager.getPatrolPointNear(this.game.player.mesh.position, 34);
      this.currentMission = { type, reward, position, timeLeft: 35 };
      this.createMarker(position, 0x61e8ff);
    } else if (type === 'destroy') {
      const targets = this.game.sceneManager.activateReactorNodes(3);
      this.currentMission = { type, reward, targets, remaining: targets.length, position: targets[0].position };
      this.createMarker(targets[0].position, 0xffd85f);
    } else {
      const position = this.game.sceneManager.activateCivilianSite();
      this.currentMission = { type, reward, position, timeLeft: 30, civilianHealth: 100, pressure: 1.4 };
      this.game.enemyManager.spawnWave(5, position);
      this.createMarker(position, 0x68ffa1);
    }

    this.game.uiManager.toast('City event detected');
    this.game.audioManager.playMission();
  }

  onEnemyDefeated(enemy) {
    if (this.currentMission?.type === 'protect') {
      this.currentMission.civilianHealth = Math.min(100, this.currentMission.civilianHealth + 6);
    }
    if (this.currentMission?.type === 'defeat') {
      this.currentMission.remaining = this.currentMission.targets.filter((target) => target.alive).length;
    }
  }

  onObjectDestroyed(object) {
    if (this.currentMission?.type !== 'destroy') return;
    object.userData.active = false;
  }

  completeMission() {
    this.game.player.gainScore(this.currentMission.reward);
    this.game.player.energy = Math.min(100, this.game.player.energy + 24);
    this.game.uiManager.toast('Mission complete');
    this.game.fxManager.triggerOverlay('rgba(91, 255, 168, 0.28)', 180);
    this.game.audioManager.playMission();
    this.currentMission = null;
    this.delayTimer = 8;
    this.removeMarker();
  }

  failMission(reason) {
    this.game.uiManager.toast(reason);
    this.currentMission = null;
    this.delayTimer = 10;
    this.removeMarker();
  }

  createMarker(position, color) {
    this.removeMarker();
    const geometry = new THREE.OctahedronGeometry(1.2);
    const material = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.7,
      transparent: true,
      opacity: 0.9,
    });
    this.marker = new THREE.Mesh(geometry, material);
    this.marker.position.copy(position);
    this.marker.position.y = 3.5;
    this.game.sceneManager.scene.add(this.marker);
  }

  updateMarker() {
    if (!this.marker) return;
    this.marker.rotation.y += 0.02;
    this.marker.position.y = 3.5 + Math.sin(this.game.elapsed * 3.5) * 0.4;
  }

  removeMarker() {
    if (!this.marker) return;
    this.game.sceneManager.scene.remove(this.marker);
    this.marker.geometry.dispose();
    this.marker.material.dispose();
    this.marker = null;
  }
}
