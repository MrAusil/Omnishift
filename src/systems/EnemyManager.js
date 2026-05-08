import * as THREE from 'three';
import { choice, distXZ, rand } from '../utils/math.js';
import { Enemy } from '../entities/Enemy.js';

export class EnemyManager {
  constructor(game) {
    this.game = game;
    this.enemies = [];
    this.spawnWaveTimer = 12;
    this.maxAmbient = 8;
  }

  reset() {
    for (const enemy of this.enemies) {
      if (enemy.mesh.parent) this.game.sceneManager.scene.remove(enemy.mesh);
    }
    this.enemies.length = 0;
    this.spawnWaveTimer = 8;
    this.spawnWave(4);
  }

  update(dt) {
    let activeCombat = false;
    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const enemy = this.enemies[i];
      if (!enemy.alive) {
        this.enemies.splice(i, 1);
        continue;
      }
      enemy.update(dt, this.game.player);
      if (distXZ(enemy.mesh.position, this.game.player.mesh.position) < 18) activeCombat = true;
    }

    this.game.audioManager.setCombat(activeCombat);

    this.spawnWaveTimer -= dt;
    if (this.spawnWaveTimer <= 0 && this.enemies.length < this.maxAmbient) {
      this.spawnWave(rand(2, 4));
      this.spawnWaveTimer = rand(14, 22);
    }
  }

  spawnWave(count = 3, center = null) {
    const actualCount = Math.round(count);
    const types = ['melee', 'melee', 'drone', 'heavy'];
    for (let i = 0; i < actualCount; i += 1) {
      const spawn = center
        ? center.clone().add(new THREE.Vector3(rand(-7, 7), 0, rand(-7, 7)))
        : this.game.sceneManager.getSpawnPointAwayFrom(this.game.player?.mesh.position || new THREE.Vector3(), 18);
      const type = choice(types);
      const enemy = new Enemy(this.game, type, spawn);
      this.enemies.push(enemy);
      this.game.sceneManager.scene.add(enemy.mesh);
    }
  }

  spawnSpecific(type, count = 1) {
    for (let i = 0; i < count; i += 1) {
      const spawn = this.game.sceneManager.getSpawnPointAwayFrom(this.game.player.mesh.position, 10);
      const enemy = new Enemy(this.game, type, spawn);
      this.enemies.push(enemy);
      this.game.sceneManager.scene.add(enemy.mesh);
    }
  }

  getEnemiesInArc(origin, facingAngle, range, arc = 1.2) {
    const hits = [];
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const distance = distXZ(origin, enemy.mesh.position);
      if (distance > range) continue;
      const angleToEnemy = Math.atan2(enemy.mesh.position.x - origin.x, enemy.mesh.position.z - origin.z);
      let delta = angleToEnemy - facingAngle;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      if (Math.abs(delta) <= arc) hits.push(enemy);
    }
    return hits;
  }
}
