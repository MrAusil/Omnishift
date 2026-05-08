import * as THREE from 'three';
import { GAME_CONFIG } from '../utils/constants.js';
import { clamp, rand } from '../utils/math.js';

export class SceneManager {
  constructor(canvas, settings) {
    this.canvas = canvas;
    this.settings = settings;
    this.worldSize = GAME_CONFIG.worldSize;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x071019, 0.009);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 220);
    this.cameraRig = new THREE.Object3D();
    this.cameraPivot = new THREE.Object3D();
    this.cameraRig.add(this.cameraPivot);
    this.cameraPivot.add(this.camera);
    this.scene.add(this.cameraRig);
    this.targetFov = 60;
    this.collisionBoxes = [];
    this.reactorNodes = [];
    this.civilianSites = [];
    this.debugHelpers = [];
    this.showCollisionDebug = false;

    this.setupLights();
    this.buildWorld();
    this.handleResize();
    window.addEventListener('resize', () => this.handleResize());
  }

  setupLights() {
    this.scene.add(new THREE.HemisphereLight(0x7dc8ff, 0x152034, 1.0));
    this.sun = new THREE.DirectionalLight(0xffebb3, 1.2);
    this.sun.position.set(38, 56, 18);
    this.sun.castShadow = this.settings.shadows;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.left = -70;
    this.sun.shadow.camera.right = 70;
    this.sun.shadow.camera.top = 70;
    this.sun.shadow.camera.bottom = -70;
    this.scene.add(this.sun);

    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(170, 32, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          topColor: { value: new THREE.Color(0x15304c) },
          bottomColor: { value: new THREE.Color(0x04080f) },
        },
        vertexShader: `
          varying vec3 vWorldPosition;
          void main() {
            vec4 worldPosition = modelMatrix * vec4(position, 1.0);
            vWorldPosition = worldPosition.xyz;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 topColor;
          uniform vec3 bottomColor;
          varying vec3 vWorldPosition;
          void main() {
            float h = normalize(vWorldPosition + vec3(0.0, 20.0, 0.0)).y * 0.5 + 0.5;
            gl_FragColor = vec4(mix(bottomColor, topColor, h), 1.0);
          }
        `,
      })
    );
    this.scene.add(sky);
  }

  buildWorld() {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(this.worldSize * 2, this.worldSize * 2),
      new THREE.MeshStandardMaterial({ color: 0x111c26, roughness: 0.96 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const roadMat = new THREE.MeshStandardMaterial({ color: 0x202a35, roughness: 0.92 });
    const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x4d5b66, roughness: 1 });
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xe5f17a });

    const addStrip = (x, z, w, d, material, y = 0.02) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), material);
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      return mesh;
    };

    addStrip(0, 0, 18, this.worldSize * 2, roadMat);
    addStrip(0, 0, this.worldSize * 2, 18, roadMat);
    addStrip(-13, 0, 8, this.worldSize * 2, sidewalkMat);
    addStrip(13, 0, 8, this.worldSize * 2, sidewalkMat);
    addStrip(0, -13, this.worldSize * 2, 8, sidewalkMat);
    addStrip(0, 13, this.worldSize * 2, 8, sidewalkMat);

    for (let i = -70; i <= 70; i += 10) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.11, 4), lineMat);
      line.position.set(0, 0.08, i);
      this.scene.add(line);
      const line2 = line.clone();
      line2.geometry = line.geometry.clone();
      line2.position.set(i, 0.08, 0);
      line2.rotation.y = Math.PI / 2;
      this.scene.add(line2);
    }

    this.buildDistrict();
    this.buildPark();
    this.placeStreetLights();
    this.placeProps();
  }

  buildDistrict() {
    const footprints = [
      [-40, -42, 16, 12, 16],
      [-40, -24, 18, 16, 14],
      [-42, 22, 16, 28, 14],
      [-18, 38, 14, 18, 14],
      [23, -40, 14, 14, 16],
      [42, -28, 18, 22, 16],
      [38, 20, 16, 26, 18],
      [22, 42, 18, 16, 14],
      [-18, -42, 12, 14, 12],
      [0, 42, 16, 14, 16],
    ];

    for (const [x, z, w, h, d] of footprints) {
      this.addBuilding(x, z, w, h, d);
    }
  }

  addBuilding(x, z, width, height, depth) {
    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color().setHSL(rand(0.54, 0.66), 0.24, rand(0.22, 0.36)),
      roughness: 0.76,
      metalness: 0.18,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, height / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.collisionBoxes.push(new THREE.Box3().setFromObject(mesh).expandByScalar(0.7));

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(width - 1.2, 0.6, depth - 1.2),
      new THREE.MeshStandardMaterial({ color: 0x273649, roughness: 0.8 })
    );
    roof.position.set(x, height + 0.35, z);
    roof.receiveShadow = true;
    this.scene.add(roof);

    const windowMat = new THREE.MeshStandardMaterial({
      color: 0x96e7ff,
      emissive: 0x2fa3ff,
      emissiveIntensity: 0.55,
      roughness: 0.2,
      metalness: 0.15,
    });
    for (let row = 1.5; row < height - 2; row += 3.2) {
      for (let col = -width / 2 + 1.5; col <= width / 2 - 1.5; col += 3) {
        const windowMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.6), windowMat);
        windowMesh.position.set(x + col, row, z + depth / 2 + 0.03);
        this.scene.add(windowMesh);
        const back = windowMesh.clone();
        back.position.z = z - depth / 2 - 0.03;
        back.rotation.y = Math.PI;
        this.scene.add(back);
      }
    }
  }

  buildPark() {
    const park = new THREE.Mesh(
      new THREE.BoxGeometry(26, 0.12, 22),
      new THREE.MeshStandardMaterial({ color: 0x255b3a, roughness: 0.92 })
    );
    park.position.set(33, 0.04, 31);
    park.receiveShadow = true;
    this.scene.add(park);

    const path = new THREE.Mesh(
      new THREE.BoxGeometry(4, 0.15, 18),
      new THREE.MeshStandardMaterial({ color: 0x85745e, roughness: 0.88 })
    );
    path.position.set(33, 0.08, 31);
    this.scene.add(path);

    for (let i = 0; i < 6; i += 1) {
      this.addTree(23 + (i % 3) * 9, 23 + Math.floor(i / 3) * 12);
    }
  }

  addTree(x, z) {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.45, 3.6, 7),
      new THREE.MeshStandardMaterial({ color: 0x6b4932, roughness: 1 })
    );
    trunk.position.set(x, 1.8, z);
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(2.4, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x54b96e, roughness: 0.95 })
    );
    crown.position.set(x, 4.8, z);
    trunk.castShadow = crown.castShadow = true;
    this.scene.add(trunk, crown);
  }

  placeStreetLights() {
    const positions = [
      [-10, -45], [10, -45], [-10, -20], [10, -20], [-10, 20], [10, 20], [-10, 45], [10, 45],
      [-45, -10], [-45, 10], [45, -10], [45, 10],
    ];
    for (const [x, z] of positions) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.18, 5.6, 7),
        new THREE.MeshStandardMaterial({ color: 0x78889c, roughness: 0.7 })
      );
      pole.position.set(x, 2.8, z);
      this.scene.add(pole);

      const glow = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xffdfa5, emissive: 0xffa84a, emissiveIntensity: 1.2 })
      );
      glow.position.set(x, 5.8, z);
      this.scene.add(glow);

      const light = new THREE.PointLight(0xffaf63, 0.5, 18);
      light.position.set(x, 5.7, z);
      this.scene.add(light);
    }
  }

  placeProps() {
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x965d35, roughness: 0.95 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x9aa6b5, roughness: 0.55, metalness: 0.4 });

    const addBench = (x, z) => {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.2, 0.5), benchMat);
      seat.position.set(x, 0.85, z);
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 0.2), benchMat);
      back.position.set(x, 1.35, z - 0.2);
      const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.8, 0.18), metalMat);
      leg1.position.set(x - 0.85, 0.4, z);
      const leg2 = leg1.clone();
      leg2.position.x = x + 0.85;
      this.scene.add(seat, back, leg1, leg2);
    };

    const addBin = (x, z) => {
      const bin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.55, 1.1, 8),
        new THREE.MeshStandardMaterial({ color: 0x3e556c, roughness: 0.72, metalness: 0.35 })
      );
      bin.position.set(x, 0.55, z);
      this.scene.add(bin);
    };

    const addCar = (x, z, color) => {
      const body = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.1, 1.9), new THREE.MeshStandardMaterial({ color, roughness: 0.42 }));
      body.position.set(x, 0.7, z);
      body.castShadow = true;
      this.scene.add(body);
      this.collisionBoxes.push(new THREE.Box3().setFromObject(body).expandByScalar(0.2));
    };

    addBench(26, 24);
    addBench(40, 38);
    addBin(-24, 18);
    addBin(17, -12);
    addCar(-28, -8, 0x29d3a2);
    addCar(30, -6, 0xff7b64);
    addCar(-7, 28, 0x5ba2ff);

    const reactorPositions = [[-34, 33], [32, -33], [40, 10], [-18, -34]];
    for (const [x, z] of reactorPositions) {
      const node = new THREE.Mesh(
        new THREE.CylinderGeometry(0.75, 0.95, 2.6, 10),
        new THREE.MeshStandardMaterial({ color: 0xffca5d, emissive: 0xff8f2d, emissiveIntensity: 0.7 })
      );
      node.position.set(x, 1.3, z);
      node.visible = false;
      node.userData = { type: 'reactor', active: false, health: 3 };
      this.reactorNodes.push(node);
      this.scene.add(node);
    }

    this.civilianSites = [
      new THREE.Vector3(29, 0, 32),
      new THREE.Vector3(-32, 0, 27),
      new THREE.Vector3(20, 0, -29),
    ];
  }

  activateReactorNodes(count) {
    const active = [];
    const candidates = [...this.reactorNodes].sort(() => Math.random() - 0.5).slice(0, count);
    for (const node of candidates) {
      node.visible = true;
      node.userData.active = true;
      node.userData.health = 3;
      active.push(node);
    }
    return active;
  }

  activateCivilianSite() {
    return this.civilianSites[Math.floor(Math.random() * this.civilianSites.length)].clone();
  }

  damageWorldObject(position, radius = 3.4) {
    for (const node of this.reactorNodes) {
      if (!node.userData.active) continue;
      if (node.position.distanceTo(position) <= radius) {
        node.userData.health -= 1;
        if (node.userData.health <= 0) {
          node.visible = false;
          this.game?.missionManager?.onObjectDestroyed(node);
        }
      }
    }
  }

  resolveActorCollision(position, radius = 0.8, clampToBounds = false) {
    for (const box of this.collisionBoxes) {
      const closest = new THREE.Vector3(
        clamp(position.x, box.min.x, box.max.x),
        clamp(position.y, box.min.y, box.max.y),
        clamp(position.z, box.min.z, box.max.z)
      );
      const dx = position.x - closest.x;
      const dz = position.z - closest.z;
      const dist = Math.hypot(dx, dz);
      if (dist < radius && dist > 0) {
        const push = (radius - dist) / dist;
        position.x += dx * push;
        position.z += dz * push;
      }
    }

    if (clampToBounds) {
      position.x = clamp(position.x, -this.worldSize + 3, this.worldSize - 3);
      position.z = clamp(position.z, -this.worldSize + 3, this.worldSize - 3);
    }
  }

  updateCamera(player, input, dt, shakeAmount) {
    this.cameraRig.rotation.y -= input.lookDelta.x * 0.0024;
    this.cameraPivot.rotation.x = clamp(this.cameraPivot.rotation.x - input.lookDelta.y * 0.0019, -0.5, 0.95);

    const distance = player.form.id === 'power' ? 9.8 : player.form.id === 'speed' ? 8.4 : 9.2;
    const offset = new THREE.Vector3(0, 4.8, distance);
    this.camera.position.set(0, 0, 0);
    this.camera.position.copy(offset);
    this.camera.position.x += (Math.random() - 0.5) * shakeAmount;
    this.camera.position.y += (Math.random() - 0.5) * shakeAmount;
    this.camera.position.z += (Math.random() - 0.5) * shakeAmount;
    this.camera.lookAt(0, 2.1, -4.2);

    this.cameraRig.position.lerp(new THREE.Vector3(player.mesh.position.x, player.mesh.position.y + 1.2, player.mesh.position.z), 1 - Math.exp(-8 * dt));
    this.camera.fov += (this.targetFov - this.camera.fov) * (1 - Math.exp(-6 * dt));
    this.camera.updateProjectionMatrix();
  }

  setTargetFov(fov) {
    this.targetFov = fov;
  }

  getSpawnPointAwayFrom(reference, minDistance = 18) {
    for (let i = 0; i < 20; i += 1) {
      const point = new THREE.Vector3(rand(-this.worldSize + 8, this.worldSize - 8), 0, rand(-this.worldSize + 8, this.worldSize - 8));
      if (point.distanceTo(reference) > minDistance) return point;
    }
    return new THREE.Vector3(0, 0, 0);
  }

  getPatrolPointNear(center, radius) {
    return new THREE.Vector3(center.x + rand(-radius, radius), 0, center.z + rand(-radius, radius));
  }

  setShadows(enabled) {
    this.renderer.shadowMap.enabled = enabled;
    this.sun.castShadow = enabled;
  }

  toggleCollisionDebug() {
    this.showCollisionDebug = !this.showCollisionDebug;
    for (const helper of this.debugHelpers) this.scene.remove(helper);
    this.debugHelpers.length = 0;
    if (!this.showCollisionDebug) return;
    for (const box of this.collisionBoxes) {
      const helper = new THREE.Box3Helper(box, 0x00ffaa);
      this.debugHelpers.push(helper);
      this.scene.add(helper);
    }
  }

  updateEnvironment(timeSeconds) {
    const tint = 0.5 + Math.sin(timeSeconds * 0.04) * 0.12;
    this.sun.intensity = 0.9 + tint * 0.4;
    this.scene.fog.color.setHSL(0.58, 0.42, 0.06 + tint * 0.04);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  handleResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }
}
