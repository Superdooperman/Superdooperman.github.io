/**
 * New Year's Theme Pack
 * Midnight winter skyline & reflective harbor water, glowing "2027" centerpiece,
 * gold/violet midnight aurora, confetti & fireworks, Photo Lanterns, 3D Guest Characters.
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
  g.addColorStop(0.38, mid);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMidnightSkyTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 512;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, "#050414");
  g.addColorStop(0.35, "#110d32");
  g.addColorStop(0.65, "#23194f");
  g.addColorStop(0.84, "#31245e");
  g.addColorStop(1.0, "#121738");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGoldVioletAuroraTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext("2d");
  for (let i = 0; i < 40; i++) {
    const x = (i / 40) * 512 + Math.sin(i * 1.4) * 9;
    const w = 16 + (i % 4) * 7;
    const h = 155 + Math.cos(i * 0.8) * 55;
    const g = ctx.createLinearGradient(x, 256, x, 256 - h);
    g.addColorStop(0, "rgba(255, 200, 90, 0)");
    g.addColorStop(0.28, i % 2 === 0 ? "rgba(255, 198, 92, 0.30)" : "rgba(182, 110, 255, 0.32)");
    g.addColorStop(0.68, "rgba(110, 195, 255, 0.18)");
    g.addColorStop(1, "rgba(140, 90, 255, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - w / 2, 256 - h, w, h);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function make2027MarqueeTexture(senderName) {
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 320;
  const ctx = c.getContext("2d");

  const bg = ctx.createLinearGradient(0, 0, 0, 320);
  bg.addColorStop(0, "#19123a");
  bg.addColorStop(1, "#0d0921");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 640, 320);

  // Gold art-deco double border
  ctx.strokeStyle = "#ffd66b";
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, 616, 296);
  ctx.strokeStyle = "rgba(255, 214, 107, 0.45)";
  ctx.lineWidth = 3;
  ctx.strokeRect(26, 26, 588, 268);

  // Glowing 2027 headline
  ctx.save();
  ctx.textAlign = "center";
  ctx.shadowColor = "#ffb700";
  ctx.shadowBlur = 26;
  ctx.fillStyle = "#ffe896";
  ctx.font = "italic 700 154px Georgia, serif";
  ctx.fillText("2027", 320, 186);
  ctx.restore();

  // Sender sub-banner
  ctx.fillStyle = "#d9c8ff";
  ctx.textAlign = "center";
  ctx.font = "italic 600 34px Georgia, serif";
  ctx.fillText("Cheers from " + (senderName || "Mike") + "!", 320, 258);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBuildingTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#0b1026";
  ctx.fillRect(0, 0, 128, 256);

  for (let y = 14; y < 240; y += 20) {
    for (let x = 12; x < 114; x += 18) {
      if (Math.random() > 0.42) {
        ctx.fillStyle = Math.random() > 0.35 ? "#ffe296" : "#8fdcff";
        ctx.fillRect(x, y, 10, 12);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const newyearTheme = {
  id: "newyear",
  name: "New Year's",
  guestSecondLabel: "🥂 Party Host",
  badge: "🎆 New Year's",
  headline: "Happy New Year!",
  defaultMessage: "Wishing you bright skies, bold adventures, and joy all year long!",
  signoff: "cheers,",
  introSubtitle: "sent you a 2027 celebration ✨",
  photoLabel: "Photo Lanterns",
  photoHint: "Tap any floating photo lantern to zoom 📸",
  particleMode: "confetti",
  beats: [
    { id: "start", prompt: "Tap the spark ✨", target: "star" },
    { id: "gift", prompt: "Tap 2027 🎆", target: "gift" },
    { id: "reveal", prompt: "", target: null }
  ],

  buildScene(ctx) {
    const group = new THREE.Group();
    const interactables = [];
    const marqueeBulbs = [];
    const auroraRibbons = [];
    let photoGroup = new THREE.Group();
    let guestGroup = null;
    let currentBeat = "start";
    let sparkProgress = 0;

    // === LIGHTING ===
    group.add(new THREE.AmbientLight(0x9a8ee8, 0.85));
    group.add(new THREE.HemisphereLight(0xffdca3, 0x161233, 0.85));

    const keyLight = new THREE.DirectionalLight(0xffe6b3, 1.3);
    keyLight.position.set(5, 10, 6);
    group.add(keyLight);

    const marqueeGlow = new THREE.PointLight(0xffc952, 2.2, 12);
    marqueeGlow.position.set(0, 2.5, 2.5);
    group.add(marqueeGlow);

    // === MIDNIGHT SKY DOME ===
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(48, 24, 18),
      new THREE.MeshBasicMaterial({ map: makeMidnightSkyTexture(), side: THREE.BackSide, depthWrite: false })
    );
    group.add(sky);

    // === GLOWING MOON ===
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(1.05, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff8e2 })
    );
    moon.position.set(6.2, 9.4, -16);
    group.add(moon);

    const moonHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeRadialGlowTexture("rgba(255, 245, 210, 0.9)", "rgba(255, 205, 120, 0.3)", "rgba(255, 180, 90, 0)"),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    moonHalo.position.copy(moon.position);
    moonHalo.scale.set(6.5, 6.5, 1);
    group.add(moonHalo);

    // === GOLD & VIOLET AURORA RIBBONS ===
    const auroraTex = makeGoldVioletAuroraTexture();
    for (let i = 0; i < 3; i++) {
      const geo = new THREE.CylinderGeometry(18 + i * 2.2, 18 + i * 2.2, 7.2 + i, 32, 1, true, Math.PI * 0.7, Math.PI * 0.6);
      const ribbon = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          map: auroraTex,
          transparent: true,
          opacity: 0.45 - i * 0.08,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      ribbon.position.set(0, 6.8 + i * 0.8, -3);
      group.add(ribbon);
      auroraRibbons.push(ribbon);
    }

    // === REFLECTIVE HARBOR WATER ===
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(54, 34),
      new THREE.MeshStandardMaterial({
        color: 0x0b1736,
        roughness: 0.14,
        metalness: 0.85
      })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, -0.05, -10);
    group.add(water);

    // === WATERFRONT PROMENADE DECK ===
    const promenade = new THREE.Mesh(
      new THREE.BoxGeometry(11, 0.4, 5.2),
      new THREE.MeshStandardMaterial({ color: 0x202746, roughness: 0.65, metalness: 0.2 })
    );
    promenade.position.set(0, -0.2, 1.4);
    group.add(promenade);

    // Gold promenade railing posts
    const railMat = new THREE.MeshStandardMaterial({ color: 0xf0c254, metalness: 0.8, roughness: 0.25 });
    const railBar = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.07, 0.07), railMat);
    railBar.position.set(0, 0.58, -1.1);
    group.add(railBar);
    for (let x = -5; x <= 5; x += 2) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.62, 8), railMat);
      post.position.set(x, 0.31, -1.1);
      group.add(post);
    }

    // === MIDNIGHT CITY SKYLINE ACROSS HARBOR ===
    const bTex = makeBuildingTexture();
    const bMat = new THREE.MeshStandardMaterial({ map: bTex, roughness: 0.8 });
    const skyline = [
      [-11, 4.8, 2.2], [-8.4, 6.4, 2.0], [-6.0, 5.0, 1.8], [-3.8, 7.6, 2.1],
      [-1.4, 5.6, 1.8], [1.6, 6.8, 2.0], [4.0, 8.2, 2.1], [6.5, 5.8, 1.9], [9.2, 6.6, 2.2], [11.6, 4.6, 2.0]
    ];
    for (const [x, h, w] of skyline) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 1.8), bMat);
      b.position.set(x, h / 2 - 0.1, -14.5 + (Math.abs(x) % 2));
      group.add(b);
    }

    // === GLOWING "2027" CENTERPIECE MARQUEE (Beat 2 target) ===
    const marqueeGroup = new THREE.Group();
    marqueeGroup.position.set(0, 0, 0.25);
    group.add(marqueeGroup);

    const pedestal = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.55, 1.0),
      new THREE.MeshStandardMaterial({ color: 0x1b1d3d, roughness: 0.4, metalness: 0.4 })
    );
    pedestal.position.y = 0.275;
    marqueeGroup.add(pedestal);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(3.65, 1.85, 0.28),
      new THREE.MeshStandardMaterial({ color: 0xf7c948, metalness: 0.82, roughness: 0.2 })
    );
    frame.position.y = 1.65;
    marqueeGroup.add(frame);

    let marqueeTex = make2027MarqueeTexture(ctx.from);
    const signFaceMat = new THREE.MeshBasicMaterial({ map: marqueeTex });
    const signFace = new THREE.Mesh(new THREE.PlaneGeometry(3.45, 1.65), signFaceMat);
    signFace.position.set(0, 1.65, 0.155);
    marqueeGroup.add(signFace);

    // Twinkling marquee perimeter bulbs
    const bulbGeo = new THREE.SphereGeometry(0.055, 8, 6);
    for (let i = 0; i < 14; i++) {
      const x = -1.72 + (i / 13) * 3.44;
      [0.78, 2.52].forEach((y, row) => {
        const b = new THREE.Mesh(bulbGeo, new THREE.MeshBasicMaterial({ color: (i + row) % 2 === 0 ? 0xfff0a0 : 0x72e5ff }));
        b.position.set(x, y, 0.17);
        b.userData.phase = i * 0.6 + row;
        marqueeGroup.add(b);
        marqueeBulbs.push(b);
      });
    }

    const marqueeHit = new THREE.Mesh(
      new THREE.BoxGeometry(3.9, 2.3, 1.1),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    marqueeHit.position.set(0, 1.6, 0.15);
    marqueeHit.userData = { interactType: "gift" };
    marqueeGroup.add(marqueeHit);
    interactables.push(marqueeHit);

    // === FLOATING GOLDEN SPARK ORB (Beat 1 target) ===
    const sparkGroup = new THREE.Group();
    const sparkStart = new THREE.Vector3(0, 0.72, 2.15);
    const sparkTop = new THREE.Vector3(0, 3.05, 0.35);
    sparkGroup.position.copy(sparkStart);

    const sparkCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfff0a6,
        emissive: 0xffb700,
        emissiveIntensity: 1.0,
        metalness: 0.7,
        roughness: 0.15
      })
    );
    sparkGroup.add(sparkCore);

    const sparkHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeRadialGlowTexture("rgba(255, 252, 215, 1)", "rgba(255, 200, 75, 0.55)", "rgba(255, 150, 0, 0)"),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    sparkHalo.scale.set(1.9, 1.9, 1);
    sparkGroup.add(sparkHalo);
    group.add(sparkGroup);

    const sparkHit = new THREE.Mesh(
      new THREE.SphereGeometry(0.75, 10, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    sparkHit.position.copy(sparkStart);
    sparkHit.userData = { interactType: "star" };
    group.add(sparkHit);
    interactables.push(sparkHit);

    // === PHOTO LANTERNS CONTAINER ===
    group.add(photoGroup);

    function rebuildPhotoLanterns(photos, enabled) {
      for (let i = interactables.length - 1; i >= 0; i--) {
        if (interactables[i].userData && interactables[i].userData.interactType === "photo") {
          interactables.splice(i, 1);
        }
      }
      group.remove(photoGroup);
      photoGroup = new THREE.Group();
      group.add(photoGroup);

      if (!enabled || !photos || photos.length === 0) return;

      const slots = [
        [-2.35, 3.25, -0.4], [2.35, 3.25, -0.4],
        [-1.35, 3.95, -0.8], [1.35, 3.95, -0.8],
        [-2.85, 2.35, 0.2], [2.85, 2.35, 0.2]
      ];
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xffd15c, metalness: 0.85, roughness: 0.2 });

      photos.slice(0, 6).forEach((photo, idx) => {
        const [x, y, z] = slots[idx];
        const lantern = new THREE.Group();
        lantern.position.set(x, y, z);
        lantern.userData.baseY = y;
        lantern.userData.phase = idx * 1.2;

        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.04, 10, 24), goldMat);
        lantern.add(rim);

        const tex = new THREE.CanvasTexture(photo.canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        const disc = new THREE.Mesh(
          new THREE.CircleGeometry(0.34, 24),
          new THREE.MeshBasicMaterial({ map: tex })
        );
        disc.position.z = 0.015;
        lantern.add(disc);

        const glow = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: makeRadialGlowTexture("rgba(255, 235, 160, 0.55)", "rgba(255, 185, 80, 0.2)", "rgba(255, 160, 40, 0)"),
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          })
        );
        glow.scale.set(1.25, 1.25, 1);
        glow.position.z = -0.05;
        lantern.add(glow);

        const hit = new THREE.Mesh(
          new THREE.SphereGeometry(0.45, 10, 10),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hit.userData = { interactType: "photo", photoIndex: idx, medallion: lantern };
        lantern.add(hit);
        interactables.push(hit);

        photoGroup.add(lantern);
      });
    }

    // === 3D GUEST CHARACTERS ===
    function setCast(castMode) {
      if (guestGroup) group.remove(guestGroup);
      guestGroup = createGuestCast(castMode, {
        style: "newyear",
        left: [-2.15, 0, 1.55],
        right: [2.15, 0, 1.55],
        scale: 0.92
      });
      group.add(guestGroup);
    }
    setCast(ctx.cast);

    function getCameraForBeat(beatId, isPortrait) {
      if (beatId === "start") {
        return isPortrait
          ? { pos: [0, 1.7, 6.2], lookAt: [0, 1.35, 0.5] }
          : { pos: [0, 1.75, 5.6], lookAt: [0, 1.35, 0.5] };
      }
      if (beatId === "gift") {
        return isPortrait
          ? { pos: [0, 1.85, 5.2], lookAt: [0, 1.55, 0.25] }
          : { pos: [0, 1.85, 4.6], lookAt: [0, 1.55, 0.25] };
      }
      return isPortrait
        ? { pos: [0, 3.25, 14.5], lookAt: [0, 3.15, 0] }
        : { pos: [0, 3.05, 13.2], lookAt: [0, 3.0, 0] };
    }

    function getPromptAnchor(beatId) {
      if (beatId === "start") return sparkStart.clone().add(new THREE.Vector3(0, -0.45, 0));
      if (beatId === "gift") return new THREE.Vector3(0, 1.45, 0.55);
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
          sparkProgress = 0;
          sparkGroup.position.copy(sparkStart);
        }
      },
      setFrom(newFrom) {
        const nextTex = make2027MarqueeTexture(newFrom);
        signFaceMat.map = nextTex;
        signFaceMat.needsUpdate = true;
        if (marqueeTex) marqueeTex.dispose();
        marqueeTex = nextTex;
      },
      setCast,
      setPhotos: rebuildPhotoLanterns,
      update(t, dt) {
        auroraTex.offset.x = (t * 0.022) % 1;
        auroraRibbons.forEach((r, idx) => {
          r.rotation.y = Math.sin(t * 0.3 + idx) * 0.06;
        });

        for (const b of marqueeBulbs) {
          const s = 0.7 + 0.5 * (0.5 + 0.5 * Math.sin(t * 5.0 + b.userData.phase));
          b.scale.setScalar(s);
        }

        const targetSpark = currentBeat === "start" ? 0 : 1;
        sparkProgress += (targetSpark - sparkProgress) * Math.min(1, dt * 2.8);
        sparkGroup.position.lerpVectors(sparkStart, sparkTop, sparkProgress);
        if (currentBeat === "start") {
          sparkGroup.position.y = sparkStart.y + Math.sin(t * 3.2) * 0.1;
        }
        sparkCore.rotation.y = t * 2.2;
        sparkCore.rotation.x = t * 1.1;

        for (const lantern of photoGroup.children) {
          lantern.position.y = lantern.userData.baseY + Math.sin(t * 1.6 + lantern.userData.phase) * 0.12;
        }

        if (guestGroup && guestGroup.userData.update) {
          guestGroup.userData.update(t);
        }
      }
    };
  }
};
