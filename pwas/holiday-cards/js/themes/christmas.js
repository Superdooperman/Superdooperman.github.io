/**
 * Christmas v1 Holiday Theme Pack
 * Magical portrait-first 3D winter night scene:
 * flocked pine tree, reflective shiny ornaments, glowing full moon,
 * teal/emerald aurora, cozy lit cabin, wrapped gifts ("From: [Name]"),
 * 3-beat interactive reveal, Photo Ornaments medallions, 3D Guest Characters.
 * © 2026 Superdooperman
 */
import * as THREE from "../../vendor/three.module.min.js";
import { createGuestCast } from "../characters.js";

function makeRadialGlowTexture(inner, mid, outer) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, inner);
  g.addColorStop(0.35, mid);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSkyGradientTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 512;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, "#050b1d");
  g.addColorStop(0.32, "#0a1938");
  g.addColorStop(0.58, "#123456");
  g.addColorStop(0.76, "#194d66");
  g.addColorStop(1.0, "#102842");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeAuroraTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, 512, 256);

  for (let i = 0; i < 42; i++) {
    const x = (i / 42) * 512 + Math.sin(i * 1.7) * 8;
    const w = 14 + (i % 5) * 6;
    const h = 150 + Math.sin(i * 0.9) * 60;
    const g = ctx.createLinearGradient(x, 256, x, 256 - h);
    g.addColorStop(0, "rgba(25, 224, 178, 0)");
    g.addColorStop(0.22, "rgba(42, 240, 190, 0.34)");
    g.addColorStop(0.58, "rgba(68, 220, 215, 0.22)");
    g.addColorStop(1, "rgba(95, 170, 255, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - w / 2, 256 - h, w, h);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function makeFlockedPineTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "#1c5a37");
  g.addColorStop(0.7, "#114026");
  g.addColorStop(1, "#0b2c1a");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Pine needle texture strokes
  for (let i = 0; i < 450; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.strokeStyle = Math.random() > 0.4 ? "rgba(45, 130, 74, 0.45)" : "rgba(10, 40, 22, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 14, y + 8 + Math.random() * 10);
    ctx.stroke();
  }

  // Snow flocking along branch tips (bottom edge of cone UVs)
  for (let i = 0; i < 220; i++) {
    const x = Math.random() * 256;
    const y = 185 + Math.random() * 70;
    const r = 2 + Math.random() * 6;
    ctx.fillStyle = "rgba(235, 246, 255, " + (0.35 + Math.random() * 0.45) + ")";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeGiftTagTexture(senderName) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext("2d");

  // Festive crimson gift wrap background
  const bg = ctx.createLinearGradient(0, 0, 0, 384);
  bg.addColorStop(0, "#d41e2e");
  bg.addColorStop(1, "#9a1120");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 384);

  // Subtle gold stars pattern
  ctx.fillStyle = "rgba(255, 224, 130, 0.35)";
  for (let i = 0; i < 18; i++) {
    const sx = ((i * 89) % 480) + 16;
    const sy = ((i * 67) % 350) + 16;
    ctx.beginPath();
    ctx.arc(sx, sy, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gold vertical & horizontal satin ribbon
  ctx.fillStyle = "#f5ca5c";
  ctx.fillRect(232, 0, 48, 384);
  ctx.fillRect(0, 168, 512, 48);

  // Warm parchment gift tag card in center
  ctx.save();
  ctx.fillStyle = "#f8ecd0";
  ctx.strokeStyle = "#c89d45";
  ctx.lineWidth = 8;
  const rx = 86, ry = 84, rw = 340, rh = 216, rad = 22;
  ctx.beginPath();
  ctx.moveTo(rx + rad, ry);
  ctx.lineTo(rx + rw - rad, ry);
  ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rad);
  ctx.lineTo(rx + rw, ry + rh - rad);
  ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rad, ry + rh);
  ctx.lineTo(rx + rad, ry + rh);
  ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rad);
  ctx.lineTo(rx, ry + rad);
  ctx.quadraticCurveTo(rx, ry, rx + rad, ry);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#5c3317";
  ctx.textAlign = "center";
  ctx.font = "italic 600 44px Georgia, serif";
  ctx.fillText("From:", 256, 152);

  // Fit sender name cleanly
  const safeName = (senderName || "Mike").trim();
  let fontSize = 72;
  ctx.font = "italic 700 " + fontSize + "px Georgia, serif";
  while (ctx.measureText(safeName).width > 300 && fontSize > 30) {
    fontSize -= 4;
    ctx.font = "italic 700 " + fontSize + "px Georgia, serif";
  }
  ctx.fillStyle = "#7a141e";
  ctx.fillText(safeName, 256, 238);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStarMesh() {
  const shape = new THREE.Shape();
  const outerR = 0.44;
  const innerR = 0.20;
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = -Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2
  });
  geo.center();

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffdf5e,
    emissive: 0xffb300,
    emissiveIntensity: 0.9,
    metalness: 0.65,
    roughness: 0.2
  });
  const mesh = new THREE.Mesh(geo, mat);

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeRadialGlowTexture("rgba(255, 245, 190, 0.95)", "rgba(255, 200, 70, 0.45)", "rgba(255, 180, 0, 0)"),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  glow.scale.set(1.75, 1.75, 1);
  mesh.add(glow);

  const starLight = new THREE.PointLight(0xffd25a, 2.2, 6.5);
  mesh.add(starLight);

  return mesh;
}

export const christmasTheme = {
  id: "christmas",
  name: "Christmas",
  guestSecondLabel: "🎅 Santa",
  badge: "🎄 Christmas",
  headline: "Merry Christmas!",
  defaultMessage: "May your life always be filled with light, peace, and love!",
  signoff: "with love,",
  introSubtitle: "left you a Christmas surprise 🎄",
  photoLabel: "Photo Ornaments",
  photoHint: "Tap any photo ornament on the tree to zoom 📸",
  particleMode: "snow",
  beats: [
    { id: "start", prompt: "Tap the star ✨", target: "star" },
    { id: "gift", prompt: "Tap the gift 🎁", target: "gift" },
    { id: "reveal", prompt: "", target: null }
  ],

  buildScene(ctx) {
    const group = new THREE.Group();
    const interactables = [];
    const fairyLights = [];
    const auroraRibbons = [];
    let photoGroup = new THREE.Group();
    let guestGroup = null;
    let currentBeat = "start";
    let starProgress = 0; // 0 = on snow, 1 = on treetop
    let giftOpenProgress = 0;

    // === LIGHTING ===
    const ambient = new THREE.AmbientLight(0x8bb6e8, 0.85);
    group.add(ambient);

    const hemi = new THREE.HemisphereLight(0x9be2ff, 0x1c2c4a, 0.85);
    group.add(hemi);

    const moonLight = new THREE.DirectionalLight(0xdff2ff, 1.35);
    moonLight.position.set(-7, 11, 6);
    group.add(moonLight);

    const warmFrontLight = new THREE.PointLight(0xffe1a8, 1.6, 14);
    warmFrontLight.position.set(1.5, 2.6, 4.8);
    group.add(warmFrontLight);

    // === SKY DOME ===
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(48, 24, 18),
      new THREE.MeshBasicMaterial({ map: makeSkyGradientTexture(), side: THREE.BackSide, depthWrite: false })
    );
    group.add(sky);

    // === FULL MOON (upper left, matching reference) ===
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0xf7fbff })
    );
    moon.position.set(-4.3, 8.8, -16);
    group.add(moon);

    const moonHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeRadialGlowTexture("rgba(235, 248, 255, 0.9)", "rgba(170, 220, 255, 0.35)", "rgba(120, 190, 255, 0)"),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    moonHalo.position.copy(moon.position);
    moonHalo.scale.set(6.8, 6.8, 1);
    group.add(moonHalo);

    // === TEAL / EMERALD AURORA RIBBONS ===
    const auroraTex = makeAuroraTexture();
    for (let i = 0; i < 3; i++) {
      const geo = new THREE.CylinderGeometry(18 + i * 2.5, 18 + i * 2.5, 7.5 + i * 1.2, 32, 1, true, Math.PI * 0.72, Math.PI * 0.56);
      const mat = new THREE.MeshBasicMaterial({
        map: auroraTex,
        transparent: true,
        opacity: 0.48 - i * 0.08,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const ribbon = new THREE.Mesh(geo, mat);
      ribbon.position.set(0, 6.8 + i * 0.9, -3);
      ribbon.rotation.y = (i - 1) * 0.16;
      group.add(ribbon);
      auroraRibbons.push(ribbon);
    }

    // === TWINKLING STARFIELD ===
    const starPositions = new Float32Array(240 * 3);
    for (let i = 0; i < 240; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      const r = 36 + Math.random() * 6;
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = Math.abs(r * Math.cos(phi)) + 3;
      starPositions[i * 3 + 2] = -Math.abs(r * Math.sin(phi) * Math.sin(theta)) - 4;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const starField = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xeaf6ff, size: 0.22, transparent: true, opacity: 0.85 })
    );
    group.add(starField);

    // === SNOWY GROUND ===
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(34, 48),
      new THREE.MeshStandardMaterial({ color: 0xdbe9f8, roughness: 0.82, metalness: 0.05 })
    );
    ground.rotation.x = -Math.PI / 2;
    group.add(ground);

    // Rolling snow hills in background
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x9bb8d8, roughness: 0.9 });
    [[-10, -0.6, -12, 9], [10, -0.8, -14, 11], [0, -1.2, -17, 13]].forEach(([x, y, z, r]) => {
      const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), hillMat);
      hill.position.set(x, y, z);
      hill.scale.set(1.4, 0.35, 0.9);
      group.add(hill);
    });

    // === BACKGROUND PINE SILHOUETTES ===
    const bgTreeMat = new THREE.MeshStandardMaterial({ color: 0x0b1f33, roughness: 0.95 });
    const bgTreeSpecs = [
      [-6.8, -8.5, 4.8], [-4.6, -10.2, 6.2], [-2.5, -11.5, 5.2],
      [2.8, -9.8, 5.8], [5.4, -8.4, 4.6], [7.8, -10.5, 6.4], [-8.8, -6.5, 4.2], [8.5, -6.8, 4.5]
    ];
    for (const [x, z, h] of bgTreeSpecs) {
      const tGroup = new THREE.Group();
      for (let tier = 0; tier < 3; tier++) {
        const c = new THREE.Mesh(new THREE.ConeGeometry((1.4 - tier * 0.32) * (h / 5), h * 0.48, 7), bgTreeMat);
        c.position.y = tier * (h * 0.25) + h * 0.22;
        tGroup.add(c);
      }
      tGroup.position.set(x, 0, z);
      group.add(tGroup);
    }

    // === COZY LIT WINTER CABIN (Left background, matching reference) ===
    const cabin = new THREE.Group();
    cabin.position.set(-4.8, 0, -5.8);
    cabin.rotation.y = 0.28;

    const cabinWall = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 1.35, 1.7),
      new THREE.MeshStandardMaterial({ color: 0x2a1d17, roughness: 0.9 })
    );
    cabinWall.position.y = 0.68;
    cabin.add(cabinWall);

    const cabinRoof = new THREE.Mesh(
      new THREE.ConeGeometry(1.88, 1.05, 4),
      new THREE.MeshStandardMaterial({ color: 0x238a7c, roughness: 0.65 })
    );
    cabinRoof.rotation.y = Math.PI / 4;
    cabinRoof.position.y = 1.82;
    cabin.add(cabinRoof);

    const winMat = new THREE.MeshBasicMaterial({ color: 0xffdf80 });
    [-0.52, 0.52].forEach((wx) => {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.44), winMat);
      win.position.set(wx, 0.68, 0.86);
      cabin.add(win);
    });

    const cabinGlow = new THREE.PointLight(0xffbe55, 1.5, 6);
    cabinGlow.position.set(0, 0.8, 1.4);
    cabin.add(cabinGlow);
    group.add(cabin);

    // === HERO FLOCKED MULTI-TIER 3D PINE TREE ===
    const treeGroup = new THREE.Group();
    group.add(treeGroup);

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.34, 0.9, 8),
      new THREE.MeshStandardMaterial({ color: 0x4b2e1a, roughness: 0.9 })
    );
    trunk.position.y = 0.45;
    treeGroup.add(trunk);

    const pineTex = makeFlockedPineTexture();
    const pineMat = new THREE.MeshStandardMaterial({
      map: pineTex,
      roughness: 0.72,
      metalness: 0.05
    });

    const tiers = [
      { r: 1.62, h: 1.45, y: 1.25 },
      { r: 1.38, h: 1.35, y: 1.98 },
      { r: 1.14, h: 1.25, y: 2.66 },
      { r: 0.90, h: 1.15, y: 3.30 },
      { r: 0.66, h: 1.00, y: 3.88 },
      { r: 0.42, h: 0.82, y: 4.38 }
    ];
    tiers.forEach((tier, idx) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 11), pineMat);
      cone.position.y = tier.y;
      cone.rotation.y = idx * 0.42;
      treeGroup.add(cone);
    });

    // Reflective shiny ornaments on the tree
    const ornamentPalette = [0xe62b38, 0xffc83d, 0x2667ff, 0xe8f1fa, 0x28b865, 0xd83bff];
    const ornamentMaterials = ornamentPalette.map((col) =>
      new THREE.MeshStandardMaterial({
        color: col,
        metalness: 0.82,
        roughness: 0.14,
        emissive: col,
        emissiveIntensity: 0.16
      })
    );

    const ornamentGeo = new THREE.SphereGeometry(0.115, 14, 12);
    for (let i = 0; i < 30; i++) {
      const frac = i / 30;
      const y = 0.92 + frac * 3.25;
      const radiusAtY = (1 - (y - 0.7) / 4.2) * 1.42 + 0.08;
      const angle = i * 2.39996; // golden angle spiral
      const mesh = new THREE.Mesh(ornamentGeo, ornamentMaterials[i % ornamentMaterials.length]);
      mesh.position.set(Math.cos(angle) * radiusAtY, y, Math.sin(angle) * radiusAtY);
      treeGroup.add(mesh);
    }

    // Twinkling fairy lights spiraled around the tree
    const lightColors = [0xffe066, 0xff5c7a, 0x5ce1ff, 0x7dff8a, 0xffaa44];
    const bulbGeo = new THREE.SphereGeometry(0.048, 8, 6);
    for (let i = 0; i < 64; i++) {
      const frac = i / 64;
      const y = 0.82 + frac * 3.65;
      const radiusAtY = (1 - (y - 0.7) / 4.2) * 1.52 + 0.06;
      const angle = frac * Math.PI * 12;
      const col = lightColors[i % lightColors.length];
      const mat = new THREE.MeshBasicMaterial({ color: col });
      const bulb = new THREE.Mesh(bulbGeo, mat);
      bulb.position.set(Math.cos(angle) * radiusAtY, y, Math.sin(angle) * radiusAtY);
      bulb.userData.phase = i * 0.55;
      treeGroup.add(bulb);
      fairyLights.push(bulb);
    }

    // === GOLDEN STAR (Beat 1 target: starts on snow, arcs to treetop in Beat 2) ===
    const starMesh = createStarMesh();
    const starStartPos = new THREE.Vector3(-0.35, 0.42, 2.25);
    const starTopPos = new THREE.Vector3(0, 4.92, 0);
    starMesh.position.copy(starStartPos);
    group.add(starMesh);

    // Generous invisible tap hitbox for star
    const starHit = new THREE.Mesh(
      new THREE.SphereGeometry(0.75, 10, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    starHit.position.copy(starStartPos);
    starHit.userData = { interactType: "star" };
    group.add(starHit);
    interactables.push(starHit);

    // === HERO WRAPPED GIFT ("From: [Name]") + SUPPORTING GIFTS ===
    const heroGiftGroup = new THREE.Group();
    heroGiftGroup.position.set(0.85, 0, 2.05);
    heroGiftGroup.rotation.y = -0.22;
    group.add(heroGiftGroup);

    const giftSideMat = new THREE.MeshStandardMaterial({ color: 0xc81a28, roughness: 0.4 });
    let giftFrontTex = makeGiftTagTexture(ctx.from);
    const giftFrontMat = new THREE.MeshStandardMaterial({ map: giftFrontTex, roughness: 0.35 });

    const giftBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.72, 0.82),
      [giftSideMat, giftSideMat, giftSideMat, giftSideMat, giftFrontMat, giftSideMat]
    );
    giftBox.position.y = 0.36;
    heroGiftGroup.add(giftBox);

    const giftLidGroup = new THREE.Group();
    giftLidGroup.position.y = 0.74;
    heroGiftGroup.add(giftLidGroup);

    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(0.98, 0.14, 0.88),
      new THREE.MeshStandardMaterial({ color: 0xd92030, roughness: 0.35 })
    );
    giftLidGroup.add(lid);

    const bowMat = new THREE.MeshStandardMaterial({ color: 0xffd152, metalness: 0.7, roughness: 0.22 });
    [-0.14, 0.14].forEach((bx) => {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.036, 8, 16), bowMat);
      loop.position.set(bx, 0.16, 0);
      loop.rotation.z = bx < 0 ? 0.35 : -0.35;
      giftLidGroup.add(loop);
    });

    const giftHit = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 1.25, 1.25),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    giftHit.position.set(0, 0.5, 0);
    giftHit.userData = { interactType: "gift" };
    heroGiftGroup.add(giftHit);
    interactables.push(giftHit);

    // Supporting wrapped gifts around the tree
    const sideGifts = [
      { pos: [-1.15, 0.26, 1.55], size: [0.62, 0.52, 0.56], color: 0x1d4088, ribbon: 0xffcf54, ry: 0.3 },
      { pos: [-0.25, 0.22, 1.45], size: [0.54, 0.44, 0.52], color: 0xf4e3b8, ribbon: 0xd62432, ry: -0.15 },
      { pos: [1.35, 0.24, 1.12], size: [0.58, 0.48, 0.54], color: 0x1e8a4c, ribbon: 0xffd152, ry: 0.45 }
    ];
    for (const g of sideGifts) {
      const gb = new THREE.Mesh(
        new THREE.BoxGeometry(...g.size),
        new THREE.MeshStandardMaterial({ color: g.color, roughness: 0.45 })
      );
      gb.position.set(...g.pos);
      gb.rotation.y = g.ry;
      group.add(gb);
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(g.size[0] + 0.03, g.size[1] + 0.03, 0.1),
        new THREE.MeshStandardMaterial({ color: g.ribbon, metalness: 0.5, roughness: 0.3 })
      );
      gb.add(rib);
    }

    // === PHOTO ORNAMENTS CONTAINER ===
    group.add(photoGroup);

    function rebuildPhotoOrnaments(photos, enabled) {
      // Remove previous photo meshes & interactables
      for (let i = interactables.length - 1; i >= 0; i--) {
        if (interactables[i].userData && interactables[i].userData.interactType === "photo") {
          interactables.splice(i, 1);
        }
      }
      group.remove(photoGroup);
      photoGroup = new THREE.Group();
      group.add(photoGroup);

      if (!enabled || !photos || photos.length === 0) return;

      // Carefully placed front-facing slots on the tree so all 1-6 medallions shine visibly!
      const slots = [
        { pos: [-0.72, 1.55, 1.18], ry: -0.35 },
        { pos: [0.70, 1.62, 1.16], ry: 0.35 },
        { pos: [0.0, 2.28, 1.12], ry: 0.0 },
        { pos: [-0.58, 2.75, 0.88], ry: -0.3 },
        { pos: [0.58, 2.78, 0.86], ry: 0.3 },
        { pos: [0.0, 3.45, 0.68], ry: 0.0 }
      ];

      const goldRimMat = new THREE.MeshStandardMaterial({
        color: 0xffd55a,
        metalness: 0.88,
        roughness: 0.18,
        emissive: 0x8a5b00,
        emissiveIntensity: 0.35
      });

      photos.slice(0, 6).forEach((photo, idx) => {
        const slot = slots[idx];
        const med = new THREE.Group();
        med.position.set(...slot.pos);
        med.rotation.y = slot.ry;
        med.userData.baseY = slot.pos[1];
        med.userData.phase = idx * 1.1;

        // Gold circular medallion rim
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.036, 10, 24), goldRimMat);
        med.add(rim);

        // Backing disc
        const back = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.04, 24), goldRimMat);
        back.rotation.x = Math.PI / 2;
        back.position.z = -0.02;
        med.add(back);

        // Glossy circular photo disc
        const tex = new THREE.CanvasTexture(photo.canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        const photoDisc = new THREE.Mesh(
          new THREE.CircleGeometry(0.26, 24),
          new THREE.MeshBasicMaterial({ map: tex })
        );
        photoDisc.position.z = 0.015;
        med.add(photoDisc);

        // Top hanger cap
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.08, 8), goldRimMat);
        cap.position.y = 0.30;
        med.add(cap);

        // Generous tap hitbox
        const hit = new THREE.Mesh(
          new THREE.SphereGeometry(0.38, 10, 10),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hit.userData = { interactType: "photo", photoIndex: idx, medallion: med };
        med.add(hit);
        interactables.push(hit);

        photoGroup.add(med);
      });
    }

    // === 3D GUEST CHARACTERS (Rooster / Santa / Both / None) ===
    function setCast(castMode) {
      if (guestGroup) group.remove(guestGroup);
      guestGroup = createGuestCast(castMode, {
        style: "christmas",
        left: [-1.85, 0, 1.35],
        right: [1.85, 0, 1.35],
        scale: 0.92
      });
      group.add(guestGroup);
    }
    setCast(ctx.cast);

    // === CAMERA FRAMING FOR PORTRAIT MOBILE & WIDE DESKTOP ===
    function getCameraForBeat(beatId, isPortrait) {
      if (beatId === "start") {
        return isPortrait
          ? { pos: [0.15, 1.95, 6.2], lookAt: [0.05, 1.55, 0.8] }
          : { pos: [0.15, 2.0, 5.8], lookAt: [0.05, 1.5, 0.8] };
      }
      if (beatId === "gift") {
        return isPortrait
          ? { pos: [0.95, 1.45, 4.65], lookAt: [0.65, 0.65, 1.85] }
          : { pos: [0.95, 1.5, 4.35], lookAt: [0.65, 0.65, 1.85] };
      }
      // Beat 3: wide snowy panorama with room at top for gold greeting & bottom for send bar
      return isPortrait
        ? { pos: [0, 3.35, 14.2], lookAt: [0, 3.35, 0] }
        : { pos: [0, 3.15, 13.8], lookAt: [0, 3.25, 0] };
    }

    function getPromptAnchor(beatId) {
      if (beatId === "start") return starStartPos.clone().add(new THREE.Vector3(0, -0.35, 0));
      if (beatId === "gift") return heroGiftGroup.position.clone().add(new THREE.Vector3(0, 0.35, 0.45));
      return null;
    }

    return {
      group,
      interactables,
      getCameraForBeat,
      getPromptAnchor,
      setBeat(beatId) {
        currentBeat = beatId;
        if (beatId === "start") {
          starProgress = 0;
          giftOpenProgress = 0;
          starMesh.position.copy(starStartPos);
          giftLidGroup.position.y = 0.74;
          giftLidGroup.rotation.z = 0;
        }
      },
      setFrom(newFrom) {
        const nextTex = makeGiftTagTexture(newFrom);
        giftFrontMat.map = nextTex;
        giftFrontMat.needsUpdate = true;
        if (giftFrontTex) giftFrontTex.dispose();
        giftFrontTex = nextTex;
      },
      setCast,
      setPhotos: rebuildPhotoOrnaments,
      update(t, dt) {
        // Animate aurora ribbons gently
        auroraTex.offset.x = (t * 0.018) % 1;
        auroraRibbons.forEach((r, idx) => {
          r.rotation.y = (idx - 1) * 0.16 + Math.sin(t * 0.35 + idx) * 0.05;
        });

        // Animate fairy lights twinkle (brighter in beat 2 & 3)
        const twinkleBoost = currentBeat === "start" ? 0.55 : 1.0;
        for (const bulb of fairyLights) {
          const s = 0.65 + 0.55 * twinkleBoost * (0.5 + 0.5 * Math.sin(t * 4.2 + bulb.userData.phase));
          bulb.scale.setScalar(s);
        }

        // Animate Star rising from snow to treetop once Beat 2 or 3 begins
        const targetStar = currentBeat === "start" ? 0 : 1;
        starProgress += (targetStar - starProgress) * Math.min(1, dt * 2.6);
        if (starProgress < 0.995 && starProgress > 0.005) {
          const arcAngle = starProgress * Math.PI * 2;
          const arcR = (1 - starProgress) * 1.1;
          starMesh.position.lerpVectors(starStartPos, starTopPos, starProgress);
          starMesh.position.x += Math.sin(arcAngle) * arcR;
          starMesh.position.z += Math.cos(arcAngle) * arcR * 0.5;
        } else {
          starMesh.position.lerpVectors(starStartPos, starTopPos, targetStar);
        }
        starMesh.rotation.y = t * 1.4;
        if (currentBeat === "start") {
          starMesh.position.y = starStartPos.y + Math.sin(t * 3.0) * 0.08;
        }

        // Animate hero gift lid popping slightly open on Reveal
        const targetLid = currentBeat === "reveal" ? 1 : 0;
        giftOpenProgress += (targetLid - giftOpenProgress) * Math.min(1, dt * 3.5);
        giftLidGroup.position.y = 0.74 + giftOpenProgress * 0.16;
        giftLidGroup.rotation.z = -giftOpenProgress * 0.24;

        // Gentle sway on photo ornaments
        for (const med of photoGroup.children) {
          med.position.y = med.userData.baseY + Math.sin(t * 2.0 + med.userData.phase) * 0.03;
          med.rotation.z = Math.sin(t * 1.5 + med.userData.phase) * 0.04;
        }

        // Animate guest characters
        if (guestGroup && guestGroup.userData.update) {
          guestGroup.userData.update(t);
        }
      }
    };
  }
};
