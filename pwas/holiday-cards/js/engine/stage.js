/**
 * Three.js WebGL Stage Engine
 * - preserveDrawingBuffer: true, DPR capped <= 2
 * - Smooth camera lerp beats & responsive portrait/desktop framing
 * - Falling 3D snow / confetti particles
 * - Tap/drag 3D burst fireworks
 * - Raycasting for star, gift, and photo ornaments/lanterns
 * © 2026 Superdooperman
 */
import * as THREE from "../../vendor/three.module.min.js";

function makeSoftParticleTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, "rgba(255, 255, 255, 1)");
  g.addColorStop(0.45, "rgba(255, 255, 255, 0.65)");
  g.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const FIREWORK_PALETTES = [
  [0xffd65c, 0xff8c42, 0xfff5c0],
  [0x4ef0ff, 0x5c8aff, 0xd4fcff],
  [0xff5ea8, 0xc96bff, 0xffd1ea],
  [0x5cff8d, 0x3de8d0, 0xd9ffe5],
  [0xff6252, 0xffcf54, 0xffe4c4]
];

export class HolidayStage {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance"
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x071024);

    this.camera = new THREE.PerspectiveCamera(46, 1, 0.1, 120);
    this.cameraPosTarget = new THREE.Vector3(0, 2, 6);
    this.cameraLookCurrent = new THREE.Vector3(0, 1.5, 0);
    this.cameraLookTarget = new THREE.Vector3(0, 1.5, 0);

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.softTex = makeSoftParticleTexture();

    this.themeInstance = null;
    this.themeDef = null;
    this.currentBeat = "start";

    this.particles = null;
    this.particleVelocities = null;
    this.fireworks = [];

    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.isPortrait = true;
    this.lastDragFirework = 0;
    this.pointerDown = false;
    this.pointerMoved = false;
    this.downX = 0;
    this.downY = 0;
    this.disposed = false;

    this.handleResize = this.handleResize.bind(this);
    this.animate = this.animate.bind(this);
    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);

    window.addEventListener("resize", this.handleResize);
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);

    this.handleResize();
    this.rafId = requestAnimationFrame(this.animate);
  }

  handleResize() {
    const w = window.innerWidth || 390;
    const h = window.innerHeight || 844;
    this.isPortrait = h >= w;
    this.camera.aspect = w / h;
    this.camera.fov = this.isPortrait ? 48 : 42;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.updateCameraForBeat(false);
  }

  loadTheme(themeDef, state, photos, photosEnabled) {
    if (this.themeInstance) {
      this.scene.remove(this.themeInstance.group);
    }
    if (this.particles) {
      this.scene.remove(this.particles);
      this.particles.geometry.dispose();
      this.particles.material.dispose();
      this.particles = null;
    }

    this.themeDef = themeDef;
    this.themeInstance = themeDef.buildScene({
      from: state.from,
      msg: state.msg,
      cast: state.cast
    });
    this.scene.add(this.themeInstance.group);
    this.themeInstance.setPhotos(photos, photosEnabled);

    this.buildAmbientParticles(themeDef.particleMode || "snow");
    this.setBeat("start", true);
  }

  buildAmbientParticles(mode) {
    const count = 240;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const vels = new Float32Array(count * 3);

    const confettiColors = [
      new THREE.Color(0xffd65c),
      new THREE.Color(0xff639a),
      new THREE.Color(0x5ae6ff),
      new THREE.Color(0x9b7cff),
      new THREE.Color(0x7aff9c)
    ];

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 1] = Math.random() * 12;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 16;

      vels[i * 3] = (Math.random() - 0.5) * 0.35;
      vels[i * 3 + 1] = -(0.45 + Math.random() * 0.75);
      vels[i * 3 + 2] = (Math.random() - 0.5) * 0.25;

      const c = mode === "confetti"
        ? confettiColors[i % confettiColors.length]
        : new THREE.Color(0xeef6ff);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: mode === "confetti" ? 0.16 : 0.14,
      map: this.softTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    this.particles = new THREE.Points(geo, mat);
    this.particleVelocities = vels;
    this.scene.add(this.particles);
  }

  setBeat(beatId, instant = false) {
    this.currentBeat = beatId;
    if (this.themeInstance) {
      this.themeInstance.setBeat(beatId);
    }
    this.updateCameraForBeat(instant);
  }

  updateCameraForBeat(instant = false) {
    if (!this.themeInstance) return;
    const cam = this.themeInstance.getCameraForBeat(this.currentBeat, this.isPortrait);
    this.cameraPosTarget.set(...cam.pos);
    this.cameraLookTarget.set(...cam.lookAt);
    if (instant) {
      this.camera.position.copy(this.cameraPosTarget);
      this.cameraLookCurrent.copy(this.cameraLookTarget);
      this.camera.lookAt(this.cameraLookCurrent);
    }
  }

  setFrom(newFrom) {
    if (this.themeInstance && this.themeInstance.setFrom) {
      this.themeInstance.setFrom(newFrom);
    }
  }

  setCast(castMode) {
    if (this.themeInstance && this.themeInstance.setCast) {
      this.themeInstance.setCast(castMode);
    }
  }

  setPhotos(photos, enabled) {
    if (this.themeInstance && this.themeInstance.setPhotos) {
      this.themeInstance.setPhotos(photos, enabled);
    }
  }

  spawnFireworkAtWorld(worldPos) {
    const palette = FIREWORK_PALETTES[Math.floor(Math.random() * FIREWORK_PALETTES.length)];
    const count = 64;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = worldPos.x;
      positions[i * 3 + 1] = worldPos.y;
      positions[i * 3 + 2] = worldPos.z;

      const u = Math.random();
      const v = Math.random();
      const theta = u * 2 * Math.PI;
      const phi = Math.acos(2 * v - 1);
      const speed = 1.6 + Math.random() * 2.8;

      velocities[i * 3] = speed * Math.sin(phi) * Math.cos(theta);
      velocities[i * 3 + 1] = speed * Math.cos(phi) + 0.6;
      velocities[i * 3 + 2] = speed * Math.sin(phi) * Math.sin(theta) * 0.6;

      const c = new THREE.Color(palette[i % palette.length]);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.28,
      map: this.softTex,
      vertexColors: true,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    this.fireworks.push({ pts, velocities, age: 0, life: 1.45 });

    if (this.callbacks.onFirework) {
      this.callbacks.onFirework();
    }
  }

  spawnFireworkAtScreen(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    const vec = new THREE.Vector3(ndcX, ndcY, 0.5).unproject(this.camera);
    const dir = vec.sub(this.camera.position).normalize();
    const targetPos = this.camera.position.clone().add(dir.multiplyScalar(11));
    targetPos.y = Math.max(1.8, targetPos.y);
    this.spawnFireworkAtWorld(targetPos);
  }

  spawnCelebrationVolley() {
    const spots = [
      new THREE.Vector3(-2.4, 5.2, -2.5),
      new THREE.Vector3(2.3, 5.5, -2.8),
      new THREE.Vector3(0.1, 6.2, -3.2)
    ];
    spots.forEach((pos, idx) => {
      setTimeout(() => {
        if (!this.disposed) this.spawnFireworkAtWorld(pos);
      }, idx * 240);
    });
  }

  getPromptScreenPosition() {
    if (!this.themeInstance || !this.themeInstance.getPromptAnchor) return null;
    const anchor = this.themeInstance.getPromptAnchor(this.currentBeat);
    if (!anchor) return null;
    const projected = anchor.clone().project(this.camera);
    if (projected.z > 1) return null;
    const w = window.innerWidth || 390;
    const h = window.innerHeight || 844;
    return {
      x: (projected.x * 0.5 + 0.5) * w,
      y: (-projected.y * 0.5 + 0.5) * h
    };
  }

  onPointerDown(e) {
    this.pointerDown = true;
    this.pointerMoved = false;
    this.downX = e.clientX;
    this.downY = e.clientY;
  }

  onPointerMove(e) {
    if (!this.pointerDown) return;
    const dx = e.clientX - this.downX;
    const dy = e.clientY - this.downY;
    if (Math.hypot(dx, dy) > 10) {
      this.pointerMoved = true;
    }
    if (this.currentBeat === "reveal" && this.pointerMoved) {
      const now = performance.now();
      if (now - this.lastDragFirework > 160) {
        this.lastDragFirework = now;
        this.spawnFireworkAtScreen(e.clientX, e.clientY);
      }
    }
  }

  onPointerUp(e) {
    if (!this.pointerDown) return;
    this.pointerDown = false;
    if (this.pointerMoved) return;

    // Raycast against interactables
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const targets = (this.themeInstance && this.themeInstance.interactables) || [];
    const hits = this.raycaster.intersectObjects(targets, false);

    // Check photo ornament hit first (works in any beat when photos are visible!)
    const photoHit = hits.find((h) => h.object.userData && h.object.userData.interactType === "photo");
    if (photoHit && this.callbacks.onPhotoTap) {
      this.callbacks.onPhotoTap(photoHit.object.userData.photoIndex);
      return;
    }

    if (this.currentBeat === "start") {
      const starHit = hits.find((h) => h.object.userData && h.object.userData.interactType === "star");
      if (starHit && this.callbacks.onBeatAdvance) {
        this.callbacks.onBeatAdvance("gift");
        return;
      }
    } else if (this.currentBeat === "gift") {
      const giftHit = hits.find((h) => h.object.userData && h.object.userData.interactType === "gift");
      if (giftHit && this.callbacks.onBeatAdvance) {
        this.callbacks.onBeatAdvance("reveal");
        return;
      }
    } else if (this.currentBeat === "reveal") {
      this.spawnFireworkAtScreen(e.clientX, e.clientY);
    }
  }

  animate() {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    // Smooth camera lerp
    const lerpAlpha = 1 - Math.exp(-dt * 4.8);
    this.camera.position.lerp(this.cameraPosTarget, lerpAlpha);
    this.cameraLookCurrent.lerp(this.cameraLookTarget, lerpAlpha);
    this.camera.lookAt(this.cameraLookCurrent);

    // Update theme scene
    if (this.themeInstance && this.themeInstance.update) {
      this.themeInstance.update(this.elapsed, dt);
    }

    // Update falling snow / confetti
    if (this.particles && this.particleVelocities) {
      const pos = this.particles.geometry.attributes.position;
      const arr = pos.array;
      const vels = this.particleVelocities;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += (vels[i] + Math.sin(this.elapsed * 0.8 + i) * 0.12) * dt;
        arr[i + 1] += vels[i + 1] * dt;
        arr[i + 2] += vels[i + 2] * dt;
        if (arr[i + 1] < -0.2) {
          arr[i + 1] = 11.5;
          arr[i] = (Math.random() - 0.5) * 18;
        }
      }
      pos.needsUpdate = true;
    }

    // Update 3D burst fireworks
    for (let f = this.fireworks.length - 1; f >= 0; f--) {
      const fw = this.fireworks[f];
      fw.age += dt;
      if (fw.age >= fw.life) {
        this.scene.remove(fw.pts);
        fw.pts.geometry.dispose();
        fw.pts.material.dispose();
        this.fireworks.splice(f, 1);
        continue;
      }
      const pos = fw.pts.geometry.attributes.position;
      const arr = pos.array;
      const v = fw.velocities;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += v[i] * dt;
        arr[i + 1] += v[i + 1] * dt;
        arr[i + 2] += v[i + 2] * dt;
        v[i] *= 0.975;
        v[i + 1] = v[i + 1] * 0.975 - 2.1 * dt;
        v[i + 2] *= 0.975;
      }
      pos.needsUpdate = true;
      fw.pts.material.opacity = Math.max(0, 1 - fw.age / fw.life);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.callbacks.onFrame) {
      this.callbacks.onFrame();
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this.handleResize);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    this.renderer.dispose();
  }
}
