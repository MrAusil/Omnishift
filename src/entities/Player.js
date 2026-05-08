import * as THREE from 'three';
import { ALIEN_FORMS, GAME_CONFIG, UPGRADE_TABLE } from '../utils/constants.js';
import { angleLerp, clamp, damp, distXZ } from '../utils/math.js';

export class Player {
  constructor(game) {
    this.game = game;
    this.form = ALIEN_FORMS.human;
    this.mesh = this.createMesh();
    this.velocity = new THREE.Vector3();
    this.desiredMove = new THREE.Vector3();
    this.grounded = true;
    this.verticalVelocity = 0;
    this.health = this.form.maxHealth;
    this.maxHealth = this.form.maxHealth;
    this.energy = 100;
    this.combo = 0;
    this.comboTimer = 0;
    this.level = 1;
    this.xp = 0;
    this.score = 0;
    this.attackCooldown = 0;
    this.attackIndex = 0;
    this.attackTimer = 0;
    this.transformTimer = 0;
    this.transformCooldown = 0;
    this.abilityCooldown = 0;
    this.invulnerability = 0;
    this.isInvisible = false;
    this.dashTimer = 0;
    this.slamQueued = false;
    this.progression = {
      transformCooldownBonus: 0,
      durationBonus: 0,
      damageBonus: 0,
      energyRegenBonus: 0,
    };
  }

  createMesh() {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: this.form.color,
      emissive: this.form.emissive,
      emissiveIntensity: 0.7,
      roughness: 0.45,
      metalness: 0.12,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x131a28, roughness: 0.8 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.7, 0.7), bodyMat);
    torso.position.y = 1.6;
    torso.castShadow = true;
    group.add(torso);

    const chestCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.12, 18),
      new THREE.MeshStandardMaterial({ color: 0xd8fff2, emissive: 0x1ef7b7, emissiveIntensity: 1.5 })
    );
    chestCore.rotation.x = Math.PI / 2;
    chestCore.position.set(0, 1.75, 0.41);
    group.add(chestCore);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), new THREE.MeshStandardMaterial({ color: 0xffcfb4 }));
    head.position.y = 2.78;
    group.add(head);

    const armGeo = new THREE.BoxGeometry(0.26, 1.15, 0.26);
    const legGeo = new THREE.BoxGeometry(0.34, 1.15, 0.34);
    this.leftArm = new THREE.Mesh(armGeo, bodyMat);
    this.rightArm = new THREE.Mesh(armGeo, bodyMat);
    this.leftLeg = new THREE.Mesh(legGeo, darkMat);
    this.rightLeg = new THREE.Mesh(legGeo, darkMat);
    this.leftArm.position.set(-0.72, 1.65, 0);
    this.rightArm.position.set(0.72, 1.65, 0);
    this.leftLeg.position.set(-0.24, 0.58, 0);
    this.rightLeg.position.set(0.24, 0.58, 0);
    group.add(this.leftArm, this.rightArm, this.leftLeg, this.rightLeg);

    this.materialTargets = [torso.material, this.leftArm.material, this.rightArm.material];
    this.chestCore = chestCore;
    return group;
  }

  reset(spawnPoint) {
    this.mesh.position.copy(spawnPoint);
    this.velocity.set(0, 0, 0);
    this.verticalVelocity = 0;
    this.grounded = true;
    this.level = 1;
    this.xp = 0;
    this.score = 0;
    this.health = this.maxHealth;
    this.energy = 100;
    this.combo = 0;
    this.comboTimer = 0;
    this.attackIndex = 0;
    this.attackCooldown = 0;
    this.attackTimer = 0;
    this.transformTimer = 0;
    this.transformCooldown = 0;
    this.abilityCooldown = 0;
    this.invulnerability = 0;
    this.isInvisible = false;
    this.dashTimer = 0;
    this.slamQueued = false;
    this.progression = {
      transformCooldownBonus: 0,
      durationBonus: 0,
      damageBonus: 0,
      energyRegenBonus: 0,
    };
    this.setForm('human', true);
  }

  update(dt, input) {
    this.invulnerability = Math.max(0, this.invulnerability - dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.attackTimer = Math.max(0, this.attackTimer - dt);
    this.transformCooldown = Math.max(0, this.transformCooldown - dt);
    this.abilityCooldown = Math.max(0, this.abilityCooldown - dt);
    this.comboTimer = Math.max(0, this.comboTimer - dt);
    this.energy = clamp(
      this.energy + (10 + this.progression.energyRegenBonus + (this.form.id === 'human' ? 5 : 0)) * dt,
      0,
      100
    );

    if (this.comboTimer <= 0) this.combo = 0;

    if (this.form.id !== 'human') {
      this.transformTimer -= dt;
      if (this.transformTimer <= 0) this.revertToHuman();
    }

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
    }

    this.handleMovement(dt, input);
    this.handleActions(input);
    this.animate(dt);
  }

  handleMovement(dt, input) {
    const cameraYaw = this.game.sceneManager.cameraRig.rotation.y;
    const forward = new THREE.Vector3(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
    const right = new THREE.Vector3(forward.z, 0, -forward.x);
    this.desiredMove.set(0, 0, 0);

    if (input.move.y > 0.05) this.desiredMove.add(forward);
    if (input.move.y < -0.05) this.desiredMove.sub(forward);
    if (input.move.x < -0.05) this.desiredMove.sub(right);
    if (input.move.x > 0.05) this.desiredMove.add(right);

    const moveMagnitude = Math.min(1, this.desiredMove.length());
    if (moveMagnitude > 0) this.desiredMove.normalize();

    const targetSpeed = this.form.speed * (input.sprint ? this.form.sprintMultiplier : 1) * moveMagnitude;
    const acceleration = this.grounded ? this.form.acceleration : this.form.acceleration * this.form.airControl;
    const targetVelocity = this.desiredMove.multiplyScalar(targetSpeed);
    this.velocity.x = damp(this.velocity.x, targetVelocity.x, acceleration, dt);
    this.velocity.z = damp(this.velocity.z, targetVelocity.z, acceleration, dt);

    if (this.dashTimer > 0) {
      const dashDir = new THREE.Vector3(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
      this.velocity.x = dashDir.x * 24;
      this.velocity.z = dashDir.z * 24;
      this.game.fxManager.spawnBurst(this.mesh.position, this.form.color, 2, 1.8);
    }

    if (input.jumpPressed && this.grounded) {
      this.verticalVelocity = this.form.jumpForce;
      this.grounded = false;
      this.game.audioManager.playUi();
    }

    this.verticalVelocity -= GAME_CONFIG.gravity * dt;
    this.mesh.position.addScaledVector(this.velocity, dt);
    this.mesh.position.y += this.verticalVelocity * dt;

    if (this.mesh.position.y <= 0) {
      this.mesh.position.y = 0;
      if (!this.grounded && this.slamQueued && this.form.id === 'power') {
        this.performGroundSlam();
      }
      this.verticalVelocity = 0;
      this.grounded = true;
      this.slamQueued = false;
    }

    this.game.sceneManager.resolveActorCollision(this.mesh.position, 0.95, true);

    if (moveMagnitude > 0.08) {
      const targetAngle = Math.atan2(this.velocity.x, this.velocity.z);
      this.mesh.rotation.y = angleLerp(this.mesh.rotation.y, targetAngle, 1 - Math.exp(-18 * dt));
    }
  }

  handleActions(input) {
    if (input.attackPressed) this.attack();
    if (input.abilityPressed) this.useAbility();
  }

  attack() {
    if (this.attackCooldown > 0) return;
    this.attackIndex = (this.attackIndex + 1) % 3;
    this.attackTimer = 0.24;
    this.attackCooldown = this.form.attackCooldown;
    this.combo += 1;
    this.comboTimer = GAME_CONFIG.comboDecay;
    this.game.audioManager.playAttack(this.form.id);

    const range = this.form.attackRange + (this.attackIndex === 2 ? 0.55 : 0);
    const arc = this.form.id === 'power' ? 1.5 : this.form.id === 'speed' ? 1.15 : 1.25;
    const baseDamage = this.form.damage + this.progression.damageBonus + this.combo * 0.15;
    const targets = this.game.enemyManager.getEnemiesInArc(this.mesh.position, this.mesh.rotation.y, range, arc);

    let hitAny = false;
    for (const enemy of targets) {
      const critical = this.form.id === 'stealth' && this.isInvisible;
      const damage = critical ? baseDamage * 1.9 : baseDamage;
      const killed = enemy.applyDamage(damage, this.mesh.position, this.form.id === 'power' ? 0.65 : 0.34, critical);
      hitAny = true;
      this.energy = clamp(this.energy + 6, 0, 100);
      this.gainScore(killed ? enemy.type.score : Math.round(enemy.type.score * 0.2));
      this.game.fxManager.addHitStop(this.form.id === 'power' ? 0.07 : 0.035);
      this.game.fxManager.addShake(this.form.id === 'power' ? 0.36 : 0.18);
      if (critical) this.isInvisible = false;
      if (killed) this.game.missionManager.onEnemyDefeated(enemy);
    }

    if (hitAny) {
      this.game.audioManager.playHit();
    }

    this.game.sceneManager.damageWorldObject(this.mesh.position, this.form.id === 'power' ? range + 0.8 : range * 0.9);
  }

  useAbility() {
    if (this.abilityCooldown > 0) return;

    if (this.form.id === 'speed') {
      this.abilityCooldown = this.form.abilityCooldown;
      this.dashTimer = 0.18;
      this.game.fxManager.spawnShockwave(this.mesh.position, this.form.color);
    } else if (this.form.id === 'power') {
      this.abilityCooldown = this.form.abilityCooldown;
      if (this.grounded) {
        this.performGroundSlam();
      } else {
        this.slamQueued = true;
      }
    } else if (this.form.id === 'stealth') {
      this.abilityCooldown = this.form.abilityCooldown;
      this.isInvisible = true;
      window.setTimeout(() => {
        this.isInvisible = false;
      }, 3500);
    } else {
      return;
    }

    this.game.audioManager.playAbility(this.form.id);
  }

  performGroundSlam() {
    this.game.fxManager.spawnShockwave(this.mesh.position, this.form.color);
    this.game.fxManager.addShake(0.65);
    for (const enemy of this.game.enemyManager.enemies) {
      if (!enemy.alive) continue;
      if (distXZ(enemy.mesh.position, this.mesh.position) < 5.8) {
        const killed = enemy.applyDamage(this.form.damage * 1.8, this.mesh.position, 1.2);
        if (killed) this.game.missionManager.onEnemyDefeated(enemy);
      }
    }
    this.game.sceneManager.damageWorldObject(this.mesh.position, 6.2);
  }

  canTransform(formId) {
    const form = ALIEN_FORMS[formId];
    return form && this.transformCooldown <= 0 && this.energy >= form.transformCost;
  }

  setForm(formId, silent = false) {
    this.form = ALIEN_FORMS[formId];
    this.maxHealth = this.form.maxHealth;
    this.health = clamp(this.health, 1, this.maxHealth);
    this.game.sceneManager.setTargetFov(this.form.fov);
    this.mesh.scale.setScalar(formId === 'power' ? 1.22 : formId === 'speed' ? 0.92 : formId === 'stealth' ? 0.88 : 1);
    for (const material of this.materialTargets) {
      material.color.setHex(this.form.color);
      material.emissive.setHex(this.form.emissive);
    }
    this.chestCore.material.color.setHex(this.form.color);
    this.chestCore.material.emissive.setHex(this.form.color);
    this.mesh.traverse((child) => {
      if (child.isMesh && child.material?.opacity !== undefined) {
        child.material.transparent = this.form.id === 'stealth';
        child.material.opacity = this.isInvisible ? 0.22 : 1;
      }
    });
    if (!silent) {
      this.game.fxManager.triggerOverlay('rgba(89,255,196,0.32)', 170);
      this.game.fxManager.spawnBurst(this.mesh.position, this.form.color, 16, 7.5);
      this.game.audioManager.playTransform(formId);
    }
  }

  transform(formId) {
    if (formId === 'human') {
      this.revertToHuman();
      return true;
    }
    if (!this.canTransform(formId)) return false;
    const form = ALIEN_FORMS[formId];
    this.energy -= form.transformCost;
    this.transformTimer = form.transformDuration + this.progression.durationBonus;
    this.abilityCooldown = 0.2;
    this.transformCooldown = Math.max(2.5, 8.2 + this.progression.transformCooldownBonus);
    this.setForm(formId);
    return true;
  }

  revertToHuman() {
    this.transformTimer = 0;
    this.isInvisible = false;
    this.setForm('human');
  }

  takeDamage(amount, sourcePosition) {
    if (this.invulnerability > 0) return;
    this.invulnerability = 0.5;
    this.health = clamp(this.health - amount, 0, this.maxHealth);
    this.game.fxManager.triggerOverlay('rgba(255,84,84,0.26)', 130);
    this.game.fxManager.addShake(0.42);
    this.game.audioManager.playDamage();
    this.game.uiManager.showDamageIndicator(sourcePosition, this.mesh.position);
    if (this.health <= 0) this.game.endRun();
  }

  gainScore(value) {
    this.score += value;
    this.xp += value;
    const nextLevelThreshold = this.level * GAME_CONFIG.scorePerLevel;
    if (this.xp >= nextLevelThreshold) {
      this.level += 1;
      this.xp = this.xp - nextLevelThreshold;
      this.applyLevelUpgrade();
      this.game.uiManager.toast(`Upgrade online: ${UPGRADE_TABLE.find((entry) => entry.level === this.level)?.label || 'Power surge'}`);
      this.game.audioManager.playMission();
    }
  }

  applyLevelUpgrade() {
    const upgrade = UPGRADE_TABLE.find((entry) => entry.level === this.level);
    if (!upgrade) return;
    this.progression.transformCooldownBonus += upgrade.transformCooldown || 0;
    this.progression.durationBonus += upgrade.durationBonus || 0;
    this.progression.damageBonus += upgrade.damageBonus || 0;
    this.progression.energyRegenBonus += upgrade.energyRegen || 0;
  }

  animate() {
    const running = Math.hypot(this.velocity.x, this.velocity.z);
    const stride = this.game.elapsed * (this.form.id === 'speed' ? 16 : 10);
    const swing = running > 0.18 ? Math.sin(stride) * 0.55 : 0;
    const armAttackOffset = this.attackTimer > 0 ? -1.45 + this.attackIndex * 0.15 : 0;

    this.leftLeg.rotation.x = swing;
    this.rightLeg.rotation.x = -swing;
    this.leftArm.rotation.x = -swing * 0.85;
    this.rightArm.rotation.x = swing * 0.85 + armAttackOffset;

    if (!this.grounded) {
      this.leftLeg.rotation.x = -0.2;
      this.rightLeg.rotation.x = 0.6;
    }

    if (this.form.id === 'stealth') {
      const opacity = this.isInvisible ? 0.18 + Math.sin(this.game.elapsed * 10) * 0.05 : 0.82;
      for (const child of this.mesh.children) {
        if (child.material?.opacity !== undefined) child.material.opacity = opacity;
      }
    } else {
      for (const child of this.mesh.children) {
        if (child.material?.opacity !== undefined) child.material.opacity = 1;
      }
    }
  }
}
