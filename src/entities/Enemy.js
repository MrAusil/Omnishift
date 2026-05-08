import * as THREE from 'three';
import { ENEMY_ARCHETYPES } from '../utils/constants.js';
import { angleLerp, choice, distXZ, rand } from '../utils/math.js';

export class Enemy {
  constructor(game, type, spawnPoint) {
    this.game = game;
    this.type = ENEMY_ARCHETYPES[type];
    this.id = `${type}_${Math.random().toString(36).slice(2, 8)}`;
    this.mesh = this.createMesh();
    this.mesh.position.copy(spawnPoint);
    this.mesh.userData.enemy = this;
    this.velocity = new THREE.Vector3();
    this.spawn = spawnPoint.clone();
    this.patrolTarget = spawnPoint.clone();
    this.searchTarget = spawnPoint.clone();
    this.state = 'patrol';
    this.stateTimer = rand(1.8, 4.5);
    this.attackCooldown = rand(0.5, 1.1);
    this.health = this.type.health;
    this.maxHealth = this.type.health;
    this.alive = true;
    this.staggerTimer = 0;
    this.flashTimer = 0;
    this.lastSeenPlayer = spawnPoint.clone();
    this.hoverOffset = rand(0, Math.PI * 2);
  }

  createMesh() {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: this.type.color,
      emissive: this.type.emissive,
      emissiveIntensity: 0.55,
      roughness: 0.55,
      metalness: 0.3,
    });

    if (this.type.id === 'drone') {
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 10), bodyMat);
      core.castShadow = true;
      group.add(core);

      for (let i = 0; i < 4; i += 1) {
        const arm = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.14, 1.2),
          new THREE.MeshStandardMaterial({ color: 0xeff3ff, roughness: 0.3, metalness: 0.5 })
        );
        arm.rotation.y = i * (Math.PI / 2);
        group.add(arm);
      }
    } else {
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.6, 0.9), bodyMat);
      body.position.y = 1.4;
      body.castShadow = true;
      group.add(body);

      const head = new THREE.Mesh(
        new THREE.BoxGeometry(0.8, 0.55, 0.65),
        new THREE.MeshStandardMaterial({ color: 0xf1f4ff, emissive: 0x33445a, emissiveIntensity: 0.4 })
      );
      head.position.y = 2.45;
      group.add(head);

      const armGeo = new THREE.BoxGeometry(0.28, 1.1, 0.28);
      const leftArm = new THREE.Mesh(armGeo, bodyMat);
      leftArm.position.set(-0.8, 1.4, 0);
      const rightArm = leftArm.clone();
      rightArm.position.x *= -1;
      group.add(leftArm, rightArm);
      this.leftArm = leftArm;
      this.rightArm = rightArm;

      if (this.type.id === 'heavy') {
        const shoulders = new THREE.Mesh(
          new THREE.BoxGeometry(1.75, 0.45, 1.2),
          new THREE.MeshStandardMaterial({ color: 0xc8d0df, roughness: 0.45, metalness: 0.65 })
        );
        shoulders.position.y = 2.05;
        group.add(shoulders);
      }
    }

    group.scale.setScalar(this.type.scale);
    return group;
  }

  update(dt, player) {
    if (!this.alive) return;

    const toPlayerDistance = distXZ(this.mesh.position, player.mesh.position);
    const canSeePlayer = !player.isInvisible && toPlayerDistance < this.type.detectionRange;

    this.flashTimer = Math.max(0, this.flashTimer - dt);
    this.mesh.traverse((child) => {
      if (child.isMesh && child.material?.emissive) {
        child.material.emissiveIntensity = this.flashTimer > 0 ? 1.4 : 0.55;
      }
    });

    if (this.staggerTimer > 0) {
      this.staggerTimer -= dt;
      return;
    }

    this.stateTimer -= dt;
    this.attackCooldown -= dt;

    if (canSeePlayer) {
      this.lastSeenPlayer.copy(player.mesh.position);
      if (this.state !== 'attack') this.alertNearby();
    }

    switch (this.state) {
      case 'patrol':
        if (canSeePlayer) {
          this.state = 'chase';
          break;
        }
        this.moveToward(this.patrolTarget, this.type.speed * 0.55, dt);
        if (distXZ(this.mesh.position, this.patrolTarget) < 1.5 || this.stateTimer <= 0) {
          this.patrolTarget = this.game.sceneManager.getPatrolPointNear(this.spawn, 16);
          this.stateTimer = rand(2.4, 4.6);
        }
        break;
      case 'search':
        if (canSeePlayer) {
          this.state = 'chase';
          break;
        }
        this.moveToward(this.searchTarget, this.type.speed * 0.7, dt);
        if (distXZ(this.mesh.position, this.searchTarget) < 1.5 || this.stateTimer <= 0) {
          this.state = 'return';
          this.stateTimer = 4;
        }
        break;
      case 'chase':
        if (!canSeePlayer && this.stateTimer <= 0) {
          this.state = 'search';
          this.searchTarget.copy(this.lastSeenPlayer);
          this.stateTimer = 4;
          break;
        }
        this.stateTimer = 2.5;
        if (toPlayerDistance <= this.type.attackRange + 0.4) {
          this.state = 'attack';
          break;
        }
        this.moveToward(player.mesh.position, this.type.speed, dt);
        break;
      case 'attack':
        this.face(player.mesh.position, dt);
        if (toPlayerDistance > this.type.attackRange + 1.2) {
          this.state = canSeePlayer ? 'chase' : 'search';
          break;
        }
        if (this.attackCooldown <= 0) {
          this.attackCooldown = this.type.id === 'drone' ? 1 : this.type.id === 'heavy' ? 1.45 : 1.2;
          player.takeDamage(this.type.damage, this.mesh.position);
          this.game.fxManager.spawnBurst(player.mesh.position, this.type.color, 5, 4);
          this.game.audioManager.playHit();
        }
        break;
      case 'return':
      default:
        this.moveToward(this.spawn, this.type.speed * 0.65, dt);
        if (distXZ(this.mesh.position, this.spawn) < 1.5 || this.stateTimer <= 0) {
          this.state = 'patrol';
          this.patrolTarget = this.game.sceneManager.getPatrolPointNear(this.spawn, 16);
          this.stateTimer = rand(2, 5);
        }
        break;
    }

    if (this.type.airborne) {
      this.mesh.position.y = 4 + Math.sin(this.game.elapsed * 2 + this.hoverOffset) * 0.65;
    } else {
      this.mesh.position.y = 0;
    }
  }

  moveToward(target, speed, dt) {
    const dir = new THREE.Vector3(target.x - this.mesh.position.x, 0, target.z - this.mesh.position.z);
    const distance = dir.length();
    if (distance < 0.001) return;
    dir.normalize();
    this.mesh.position.addScaledVector(dir, speed * dt);
    this.face(target, dt);
    this.game.sceneManager.resolveActorCollision(this.mesh.position, 0.8 * this.type.scale);
  }

  face(target, dt) {
    const angle = Math.atan2(target.x - this.mesh.position.x, target.z - this.mesh.position.z);
    this.mesh.rotation.y = angleLerp(this.mesh.rotation.y, angle, 1 - Math.exp(-12 * dt));
  }

  alertNearby() {
    const allies = this.game.enemyManager.enemies;
    for (const ally of allies) {
      if (ally === this || !ally.alive) continue;
      if (distXZ(ally.mesh.position, this.mesh.position) < this.type.alertRadius) {
        ally.state = 'chase';
        ally.stateTimer = 2.2;
        ally.searchTarget.copy(this.lastSeenPlayer);
      }
    }
  }

  applyDamage(amount, source, knockback = 0.35, critical = false) {
    if (!this.alive) return false;
    this.health -= amount;
    this.flashTimer = 0.14;
    this.staggerTimer = this.type.id === 'heavy' ? 0.08 : 0.18;
    const away = new THREE.Vector3().subVectors(this.mesh.position, source).setY(0).normalize();
    this.mesh.position.addScaledVector(away, knockback);
    this.game.fxManager.spawnBurst(this.mesh.position, critical ? 0xffffff : this.type.color, critical ? 12 : 8, 6);

    if (this.health <= 0) {
      this.die();
      return true;
    }
    return false;
  }

  die() {
    this.alive = false;
    this.state = 'dead';
    this.game.sceneManager.scene.remove(this.mesh);
    this.game.fxManager.spawnShockwave(this.mesh.position, this.type.color);
  }

  getHealthRatio() {
    return Math.max(0, this.health / this.maxHealth);
  }

  getUiPosition(camera) {
    const projected = this.mesh.position.clone();
    projected.y += this.type.airborne ? 1.2 : 3.2;
    projected.project(camera);
    return projected;
  }
}
