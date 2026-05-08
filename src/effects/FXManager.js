import * as THREE from 'three';
import { ObjectPool } from '../utils/ObjectPool.js';
import { clamp, lerp } from '../utils/math.js';

export class FXManager {
  constructor(scene) {
    this.scene = scene;
    this.timeScale = 1;
    this.hitStop = 0;
    this.cameraShake = 0;
    this.overlay = document.getElementById('screen-overlay');
    this.particles = [];
    this.particlePool = new ObjectPool(
      () => {
        const mesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 6, 6),
          new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 })
        );
        mesh.visible = false;
        this.scene.add(mesh);
        return { mesh, velocity: new THREE.Vector3(), life: 0, maxLife: 1, active: false };
      },
      (particle) => {
        particle.mesh.visible = false;
        particle.mesh.material.opacity = 0;
      }
    );
  }

  update(dt) {
    if (this.hitStop > 0) {
      this.hitStop -= dt;
      this.timeScale = 0.08;
    } else {
      this.timeScale = lerp(this.timeScale, 1, 0.25);
    }

    this.cameraShake = Math.max(0, this.cameraShake - dt * 3.4);

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const particle = this.particles[i];
      particle.life -= dt;
      if (particle.life <= 0) {
        this.particlePool.release(particle);
        this.particles.splice(i, 1);
        continue;
      }
      particle.mesh.visible = true;
      particle.mesh.position.addScaledVector(particle.velocity, dt);
      particle.velocity.y -= 8 * dt;
      const alpha = particle.life / particle.maxLife;
      particle.mesh.material.opacity = alpha;
      particle.mesh.scale.setScalar(lerp(0.3, 1.2, 1 - alpha));
    }
  }

  triggerOverlay(color, duration = 140) {
    this.overlay.style.background = color;
    this.overlay.style.opacity = '1';
    window.setTimeout(() => {
      this.overlay.style.opacity = '0';
    }, duration);
  }

  spawnBurst(position, color, count = 10, speed = 8) {
    for (let i = 0; i < count; i += 1) {
      const particle = this.particlePool.acquire();
      particle.mesh.visible = true;
      particle.mesh.position.copy(position);
      particle.mesh.position.y += 1.2;
      particle.mesh.material.color.setHex(color);
      particle.mesh.material.opacity = 1;
      particle.velocity.set(
        (Math.random() - 0.5) * speed,
        Math.random() * speed,
        (Math.random() - 0.5) * speed
      );
      particle.life = 0.45 + Math.random() * 0.4;
      particle.maxLife = particle.life;
      this.particles.push(particle);
    }
  }

  spawnShockwave(position, color) {
    const geometry = new THREE.RingGeometry(0.8, 1.1, 20);
    const material = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(geometry, material);
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(position);
    ring.position.y = 0.08;
    this.scene.add(ring);

    let time = 0;
    const step = () => {
      time += 0.016;
      ring.scale.setScalar(1 + time * 8);
      ring.material.opacity = clamp(0.6 - time * 1.1, 0, 0.6);
      if (time >= 0.55) {
        this.scene.remove(ring);
        geometry.dispose();
        material.dispose();
      } else {
        requestAnimationFrame(step);
      }
    };
    step();
  }

  addShake(amount) {
    this.cameraShake = Math.max(this.cameraShake, amount);
  }

  addHitStop(duration = 0.045) {
    this.hitStop = Math.max(this.hitStop, duration);
  }
}
