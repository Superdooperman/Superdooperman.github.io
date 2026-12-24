/**
 * Stylized low-poly / toy-aesthetic 3D Guest Characters:
 * - Radioactive Rooster (man in costume: Earthworm Jim-style muscular upper torso + thin legs)
 * - Santa Claus (jolly low-poly toy Santa)
 * © 2026 Superdooperman
 */
import * as THREE from "../vendor/three.module.min.js";

function makeRadioactiveBuckleTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#f7d51d";
  ctx.fillRect(0, 0, 128, 128);

  // Border
  ctx.strokeStyle = "#181818";
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 116, 116);

  // Classic trefoil radioactive hazard symbol
  ctx.save();
  ctx.translate(64, 64);
  ctx.fillStyle = "#181818";
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    const a0 = (i * Math.PI * 2) / 3 - Math.PI / 2 - 0.5;
    const a1 = a0 + 1.0;
    ctx.arc(0, 0, 44, a0, a1);
    ctx.arc(0, 0, 16, a1, a0, true);
    ctx.closePath();
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGrinMouthTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  // Skin tone chin/jaw inside beak
  ctx.fillStyle = "#f0be96";
  ctx.fillRect(0, 0, 128, 128);

  // Open laughing mouth cavity
  ctx.fillStyle = "#220a0a";
  ctx.beginPath();
  ctx.ellipse(64, 56, 46, 30, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tongue
  ctx.fillStyle = "#d96b78";
  ctx.beginPath();
  ctx.ellipse(64, 72, 26, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Big grinning white teeth row
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(24, 34, 80, 20);
  ctx.strokeStyle = "#333333";
  ctx.lineWidth = 3;
  for (let x = 36; x <= 92; x += 14) {
    ctx.beginPath();
    ctx.moveTo(x, 34);
    ctx.lineTo(x, 54);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGlowSpriteTexture(colorHex = "#39ff14") {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, colorHex);
  g.addColorStop(0.45, "rgba(57, 255, 20, 0.25)");
  g.addColorStop(1, "rgba(57, 255, 20, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRadioactiveRooster(options = {}) {
  const root = new THREE.Group();
  root.name = "RadioactiveRooster";

  const matBlackSuit = new THREE.MeshStandardMaterial({
    color: 0x191b22,
    roughness: 0.45,
    metalness: 0.15,
    emissive: 0x0b2a10,
    emissiveIntensity: 0.35
  });
  const matGreenHood = new THREE.MeshStandardMaterial({
    color: 0x1d7a3a,
    roughness: 0.55,
    metalness: 0.05,
    emissive: 0x0f4d1e,
    emissiveIntensity: 0.35
  });
  const matRedComb = new THREE.MeshStandardMaterial({
    color: 0xb82924,
    roughness: 0.45
  });
  const matSantaRed = new THREE.MeshStandardMaterial({
    color: 0xd91e2b,
    roughness: 0.5
  });
  const matWhite = new THREE.MeshStandardMaterial({
    color: 0xf6f8fa,
    roughness: 0.4
  });
  const matBeak = new THREE.MeshStandardMaterial({
    color: 0xf2a52c,
    roughness: 0.35
  });
  const matSkin = new THREE.MeshStandardMaterial({
    color: 0xf0be96,
    roughness: 0.6
  });
  const matBoot = new THREE.MeshStandardMaterial({
    color: 0xf59e1d,
    roughness: 0.4
  });
  const matBlackPupil = new THREE.MeshStandardMaterial({
    color: 0x0c0c0c,
    roughness: 0.2
  });

  // Subtle radioactive green rim aura behind torso
  const auraTex = makeGlowSpriteTexture("#4dff5e");
  const auraSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: auraTex,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  auraSprite.position.set(0, 1.08, -0.15);
  auraSprite.scale.set(1.75, 2.05, 1);
  root.add(auraSprite);

  // Subtle emerald rim point light
  const rimLight = new THREE.PointLight(0x4dff5e, 1.1, 3.2);
  rimLight.position.set(0, 1.15, 0.35);
  root.add(rimLight);

  const bodyRig = new THREE.Group();
  root.add(bodyRig);

  // === THIN LEGS (Earthworm Jim-style proportions) ===
  [-0.14, 0.14].forEach((x) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.58, 8), matBlackSuit);
    leg.position.set(x, 0.36, 0);
    bodyRig.add(leg);

    // Segmented yellow-orange chicken-feet boots
    const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.12, 8), matBoot);
    ankle.position.set(x, 0.12, 0.02);
    bodyRig.add(ankle);

    const footBase = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.16), matBoot);
    footBase.position.set(x, 0.04, 0.05);
    bodyRig.add(footBase);

    // 3 splayed chicken toes forward
    [-0.055, 0, 0.055].forEach((tx, idx) => {
      const toe = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.16, 6), matBoot);
      toe.rotation.x = Math.PI / 2;
      toe.rotation.z = -tx * 3.5;
      toe.position.set(x + tx * 1.4, 0.035, 0.17 + (idx === 1 ? 0.03 : 0));
      bodyRig.add(toe);
    });
  });

  // === MUSCULAR UPPER TORSO (Heroic V-taper black bodysuit) ===
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.18, 10), matBlackSuit);
  pelvis.position.set(0, 0.68, 0);
  bodyRig.add(pelvis);

  // White belt + radioactive hazard buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.19, 0.095, 12), matWhite);
  belt.position.set(0, 0.78, 0);
  bodyRig.add(belt);

  const buckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.11, 0.05),
    new THREE.MeshStandardMaterial({ map: makeRadioactiveBuckleTexture(), roughness: 0.3 })
  );
  buckle.position.set(0, 0.78, 0.185);
  bodyRig.add(buckle);

  // Broad muscular chest
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.18, 0.46, 10), matBlackSuit);
  chest.position.set(0, 1.05, 0);
  chest.scale.set(1.12, 1, 0.78);
  bodyRig.add(chest);

  // Muscular pec accents
  [-0.13, 0.13].forEach((px) => {
    const pec = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), matBlackSuit);
    pec.position.set(px, 1.12, 0.14);
    pec.scale.set(1.05, 0.85, 0.7);
    bodyRig.add(pec);
  });

  // === GREEN JAGGED FEATHER COLLAR OVER SHOULDERS ===
  const collarRing = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.38, 0.14, 8), matGreenHood);
  collarRing.position.set(0, 1.29, 0);
  bodyRig.add(collarRing);

  // Jagged collar feather spikes (front, sides, back)
  const collarSpikes = [
    { pos: [0, 1.16, 0.28], rot: [0.35, 0, 0], scale: [0.14, 0.26, 0.08] },
    { pos: [-0.26, 1.21, 0.16], rot: [0.25, 0, 0.55], scale: [0.12, 0.24, 0.08] },
    { pos: [0.26, 1.21, 0.16], rot: [0.25, 0, -0.55], scale: [0.12, 0.24, 0.08] },
    { pos: [-0.36, 1.26, -0.02], rot: [0, 0, 0.9], scale: [0.11, 0.24, 0.08] },
    { pos: [0.36, 1.26, -0.02], rot: [0, 0, -0.9], scale: [0.11, 0.24, 0.08] }
  ];
  for (const sp of collarSpikes) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(1, 1.4, 5), matGreenHood);
    spike.position.set(...sp.pos);
    spike.rotation.set(...sp.rot);
    spike.scale.set(...sp.scale);
    spike.rotation.x += Math.PI; // point downward/outward
    bodyRig.add(spike);
  }

  // === ARMS WITH RED WING FEATHERS & WHITE GLOVES ===
  const buildArm = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.37, 1.22, 0);

    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), matBlackSuit);
    pivot.add(shoulder);

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.28, 8), matBlackSuit);
    upperArm.position.set(side * 0.06, -0.14, 0.02);
    upperArm.rotation.z = side * 0.25;
    pivot.add(upperArm);

    const foreArm = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.26, 8), matBlackSuit);
    foreArm.position.set(side * 0.12, -0.34, 0.06);
    foreArm.rotation.z = side * 0.15;
    pivot.add(foreArm);

    // Red wing feathers along outer arm
    for (let f = 0; f < 3; f++) {
      const feather = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 5), matRedComb);
      feather.position.set(side * (0.16 + f * 0.02), -0.18 - f * 0.08, -0.02);
      feather.rotation.z = side * (1.2 + f * 0.18);
      pivot.add(feather);
    }

    // White cartoon glove cuff + puffy hand
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.078, 0.07, 8), matWhite);
    cuff.position.set(side * 0.14, -0.46, 0.08);
    pivot.add(cuff);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), matWhite);
    hand.position.set(side * 0.15, -0.54, 0.1);
    pivot.add(hand);

    return pivot;
  };

  const leftArm = buildArm(-1);
  leftArm.rotation.z = -0.15;
  bodyRig.add(leftArm);

  const rightArm = buildArm(1);
  // Raise right arm to wave cheerfully!
  rightArm.rotation.z = 2.35;
  rightArm.rotation.x = -0.25;
  bodyRig.add(rightArm);

  // === HEAD: GREEN HOOD + BIG PUFFY GOOGLY EYES + BEAK WITH HUMAN GRIN + RED COMB UNDER SANTA HAT ===
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.54, 0.02);
  bodyRig.add(headGroup);

  // Green hood dome & neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.22, 10), matGreenHood);
  neck.position.set(0, -0.12, 0);
  headGroup.add(neck);

  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10), matGreenHood);
  hood.scale.set(0.95, 1.12, 1.0);
  headGroup.add(hood);

  // Oversized puffy white sewn-plush googly eyes with tiny black dot pupils!
  [-0.14, 0.14].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), matWhite);
    eye.position.set(ex, 0.07, 0.17);
    eye.scale.set(1.0, 1.08, 0.85);
    headGroup.add(eye);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), matBlackPupil);
    pupil.position.set(ex * 1.02, 0.075, 0.265);
    headGroup.add(pupil);
  });

  // Curved yellow upper beak
  const upperBeak = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 8), matBeak);
  upperBeak.rotation.x = Math.PI / 2 + 0.18;
  upperBeak.scale.set(1.05, 1.0, 0.65);
  upperBeak.position.set(0, 0.01, 0.28);
  headGroup.add(upperBeak);

  // Human chin & grinning teeth visible inside the open beak!
  const faceOpening = new THREE.Mesh(
    new THREE.PlaneGeometry(0.18, 0.16),
    new THREE.MeshBasicMaterial({ map: makeGrinMouthTexture() })
  );
  faceOpening.position.set(0, -0.075, 0.228);
  headGroup.add(faceOpening);

  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), matSkin);
  chin.position.set(0, -0.11, 0.175);
  chin.scale.set(1.05, 0.75, 0.75);
  headGroup.add(chin);

  // Lower yellow beak rim + red wattle
  const lowerBeak = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.04, 0.13), matBeak);
  lowerBeak.position.set(0, -0.155, 0.22);
  headGroup.add(lowerBeak);

  const wattle = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), matRedComb);
  wattle.position.set(0, -0.21, 0.19);
  wattle.scale.set(0.85, 1.2, 0.8);
  headGroup.add(wattle);

  // Red rooster comb peeking out from under the Santa hat!
  const combLobes = [
    { pos: [0, 0.25, 0.13], r: 0.085 },
    { pos: [0, 0.30, 0.04], r: 0.095 },
    { pos: [0, 0.23, -0.14], r: 0.085 },
    { pos: [0, 0.12, -0.21], r: 0.075 }
  ];
  for (const lobe of combLobes) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(lobe.r, 8, 8), matRedComb);
    m.position.set(...lobe.pos);
    m.scale.set(0.5, 1.0, 1.0);
    headGroup.add(m);
  }

  // Festive Santa Hat perched jauntily so the red comb peeks out front & back!
  const hatGroup = new THREE.Group();
  hatGroup.position.set(-0.04, 0.24, -0.02);
  hatGroup.rotation.z = 0.22;
  hatGroup.rotation.x = -0.12;
  headGroup.add(hatGroup);

  if (options.hatStyle === "newyear") {
    // Festive gold & midnight-navy New Year's mini top hat (replaces the Santa hat)
    const matNavy = new THREE.MeshStandardMaterial({ color: 0x141d45, roughness: 0.35, metalness: 0.2 });
    const matHatGold = new THREE.MeshStandardMaterial({
      color: 0xf7c948,
      roughness: 0.22,
      metalness: 0.85,
      emissive: 0x8a5a00,
      emissiveIntensity: 0.3
    });

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.025, 18), matNavy);
    brim.position.y = 0.0;
    hatGroup.add(brim);

    const brimEdge = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.012, 6, 22), matHatGold);
    brimEdge.rotation.x = Math.PI / 2;
    brimEdge.position.y = 0.0;
    hatGroup.add(brimEdge);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.135, 0.34, 16), matNavy);
    crown.position.y = 0.18;
    hatGroup.add(crown);

    const crownTop = new THREE.Mesh(new THREE.CylinderGeometry(0.147, 0.147, 0.012, 16), matNavy);
    crownTop.position.y = 0.352;
    hatGroup.add(crownTop);

    const goldBand = new THREE.Mesh(new THREE.CylinderGeometry(0.147, 0.143, 0.06, 16), matHatGold);
    goldBand.position.y = 0.045;
    hatGroup.add(goldBand);

    const goldPom = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.055, 0),
      new THREE.MeshStandardMaterial({
        color: 0xffe38a,
        roughness: 0.15,
        metalness: 0.9,
        emissive: 0xffb800,
        emissiveIntensity: 0.85
      })
    );
    goldPom.position.set(-0.02, 0.405, 0);
    hatGroup.add(goldPom);

    const sparkle = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeGlowSpriteTexture("#ffe08a"),
        color: 0xffe08a,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    sparkle.position.copy(goldPom.position);
    sparkle.scale.set(0.26, 0.26, 1);
    hatGroup.add(sparkle);
  } else {
    // Festive Santa hat (Christmas default)
    const hatBrim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.055, 8, 16), matWhite);
    hatBrim.rotation.x = Math.PI / 2;
    hatGroup.add(hatBrim);
  
    const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.36, 10), matSantaRed);
    hatCone.position.set(0, 0.18, 0);
    hatGroup.add(hatCone);
  
    const hatPom = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), matWhite);
    hatPom.position.set(-0.04, 0.37, -0.02);
    hatGroup.add(hatPom);
  }

  root.userData.update = (t) => {
    bodyRig.position.y = Math.abs(Math.sin(t * 2.6)) * 0.06;
    rightArm.rotation.z = 2.35 + Math.sin(t * 5.2) * 0.28;
    headGroup.rotation.y = Math.sin(t * 1.4) * 0.14;
    headGroup.rotation.z = Math.sin(t * 2.6) * 0.05;
    auraSprite.material.opacity = 0.48 + Math.sin(t * 3.0) * 0.12;
  };

  return root;
}

export function createSanta() {
  const root = new THREE.Group();
  root.name = "Santa";

  const matRed = new THREE.MeshStandardMaterial({ color: 0xd41926, roughness: 0.5 });
  const matWhite = new THREE.MeshStandardMaterial({ color: 0xf8f9fb, roughness: 0.45 });
  const matBlack = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35 });
  const matGold = new THREE.MeshStandardMaterial({ color: 0xf7c948, roughness: 0.25, metalness: 0.8 });
  const matSkin = new THREE.MeshStandardMaterial({ color: 0xf7c6a3, roughness: 0.55 });
  const matCheek = new THREE.MeshStandardMaterial({ color: 0xf08080, roughness: 0.6 });

  const bodyRig = new THREE.Group();
  root.add(bodyRig);

  // Boots
  [-0.14, 0.14].forEach((x) => {
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.10, 0.24, 10), matBlack);
    boot.position.set(x, 0.12, 0.02);
    bodyRig.add(boot);
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), matBlack);
    toe.position.set(x, 0.07, 0.09);
    toe.scale.set(1, 0.7, 1.2);
    bodyRig.add(toe);
  });

  // Coat hem (white fur)
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.07, 8, 16), matWhite);
  hem.rotation.x = Math.PI / 2;
  hem.position.set(0, 0.28, 0);
  bodyRig.add(hem);

  // Plump red coat belly
  const coat = new THREE.Mesh(new THREE.SphereGeometry(0.41, 14, 12), matRed);
  coat.position.set(0, 0.66, 0);
  coat.scale.set(1.0, 1.12, 0.96);
  bodyRig.add(coat);

  // Vertical white coat trim
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.68, 0.08), matWhite);
  trim.position.set(0, 0.66, 0.37);
  bodyRig.add(trim);

  // Black belt + gold buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.415, 0.415, 0.10, 16), matBlack);
  belt.position.set(0, 0.62, 0);
  bodyRig.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.13, 0.06), matGold);
  buckle.position.set(0, 0.62, 0.40);
  bodyRig.add(buckle);

  // Arms
  const buildArm = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.39, 0.94, 0);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.10, 0.34, 8), matRed);
    sleeve.position.set(side * 0.06, -0.15, 0.03);
    sleeve.rotation.z = side * 0.35;
    pivot.add(sleeve);

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.04, 8, 12), matWhite);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(side * 0.13, -0.32, 0.05);
    pivot.add(cuff);

    const mitten = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), matRed);
    mitten.position.set(side * 0.15, -0.39, 0.06);
    pivot.add(mitten);

    return pivot;
  };

  const leftArm = buildArm(-1);
  // Waving left arm!
  leftArm.rotation.z = -2.25;
  leftArm.rotation.x = -0.2;
  bodyRig.add(leftArm);

  const rightArm = buildArm(1);
  rightArm.rotation.z = 0.15;
  bodyRig.add(rightArm);

  // Head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.24, 0.02);
  bodyRig.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), matSkin);
  headGroup.add(head);

  // Eyes & rosy cheeks
  [-0.085, 0.085].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), matBlack);
    eye.position.set(ex, 0.05, 0.215);
    headGroup.add(eye);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), matCheek);
    cheek.position.set(ex * 1.45, -0.02, 0.19);
    cheek.scale.set(1, 0.7, 0.5);
    headGroup.add(cheek);
  });

  // Button nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), matCheek);
  nose.position.set(0, 0.005, 0.245);
  headGroup.add(nose);

  // Fuller, fluffier classic Santa beard: layered warm bright-white rounded puffs
  // (#fffdf8) with a soft warm emissive so it never reads bluish-grey at night.
  const matBeard = new THREE.MeshStandardMaterial({
    color: 0xfffdf8,
    roughness: 0.92,
    metalness: 0,
    emissive: 0xfff4de,
    emissiveIntensity: 0.42
  });
  const beardPuffs = [
    // base mass under the chin
    { pos: [0, -0.12, 0.155], r: 0.17, s: [1.25, 0.9, 0.8] },
    { pos: [-0.15, -0.15, 0.11], r: 0.12, s: [1, 1.05, 0.85] },
    { pos: [0.15, -0.15, 0.11], r: 0.12, s: [1, 1.05, 0.85] },
    // middle beard
    { pos: [-0.1, -0.25, 0.14], r: 0.125, s: [1, 1.05, 0.85] },
    { pos: [0.1, -0.25, 0.14], r: 0.125, s: [1, 1.05, 0.85] },
    { pos: [0, -0.26, 0.17], r: 0.13, s: [1.05, 1.05, 0.85] },
    // lower beard
    { pos: [-0.065, -0.36, 0.125], r: 0.105, s: [1, 1.1, 0.85] },
    { pos: [0.065, -0.36, 0.125], r: 0.105, s: [1, 1.1, 0.85] },
    { pos: [0, -0.42, 0.12], r: 0.09, s: [1, 1.15, 0.85] },
    // outer fluffy curls
    { pos: [-0.2, -0.24, 0.06], r: 0.085, s: [1, 1.1, 0.85] },
    { pos: [0.2, -0.24, 0.06], r: 0.085, s: [1, 1.1, 0.85] }
  ];
  for (const p of beardPuffs) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(p.r, 12, 10), matBeard);
    puff.position.set(...p.pos);
    puff.scale.set(...p.s);
    headGroup.add(puff);
  }

  // Sideburns framing the rosy cheeks
  [-0.205, 0.205].forEach((sx) => {
    const sideburn = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), matBeard);
    sideburn.position.set(sx, -0.02, 0.075);
    sideburn.scale.set(0.7, 1.55, 0.85);
    headGroup.add(sideburn);
  });

  // Sculpted fluffy mustache (two curled lobes meeting under the nose)
  [-0.07, 0.07].forEach((mx) => {
    const stache = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), matBeard);
    stache.position.set(mx, -0.062, 0.222);
    stache.scale.set(1.35, 0.68, 0.62);
    stache.rotation.z = mx < 0 ? 0.22 : -0.22;
    headGroup.add(stache);
  });

  // Warm front fill so the beard stays bright warm white under the cool night sky
  const beardFill = new THREE.PointLight(0xfff1d6, 0.9, 1.8, 1.4);
  beardFill.position.set(0, 0.05, 0.55);
  headGroup.add(beardFill);

  // Santa Hat
  const hatBrim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.065, 8, 16), matWhite);
  hatBrim.rotation.x = Math.PI / 2;
  hatBrim.position.set(0, 0.15, 0);
  headGroup.add(hatBrim);

  const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.44, 10), matRed);
  hatCone.position.set(0.05, 0.35, -0.02);
  hatCone.rotation.z = -0.25;
  headGroup.add(hatCone);

  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), matWhite);
  pom.position.set(0.14, 0.54, -0.04);
  headGroup.add(pom);

  root.userData.update = (t) => {
    bodyRig.position.y = Math.abs(Math.sin(t * 2.1 + 1.0)) * 0.04;
    leftArm.rotation.z = -2.25 + Math.sin(t * 4.4) * 0.24;
    headGroup.rotation.y = Math.sin(t * 1.2 + 0.8) * 0.12;
  };

  return root;
}


export function createPartyHost() {
  const root = new THREE.Group();
  root.name = "NewYearPartyHost";

  const matTux = new THREE.MeshStandardMaterial({ color: 0x14141c, roughness: 0.38, metalness: 0.15 });
  const matShirt = new THREE.MeshStandardMaterial({ color: 0xfffdf8, roughness: 0.6, emissive: 0x2a2620, emissiveIntensity: 0.3 });
  const matGold = new THREE.MeshStandardMaterial({ color: 0xf7c948, roughness: 0.22, metalness: 0.85, emissive: 0x8a5a00, emissiveIntensity: 0.3 });
  const matNavy = new THREE.MeshStandardMaterial({ color: 0x121a40, roughness: 0.35, metalness: 0.2 });
  const matSkin = new THREE.MeshStandardMaterial({ color: 0xf3bd96, roughness: 0.55 });
  const matCheek = new THREE.MeshStandardMaterial({ color: 0xf08080, roughness: 0.6 });
  const matHair = new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.7 });
  const matDark = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.3 });

  const bodyRig = new THREE.Group();
  root.add(bodyRig);

  // Dress shoes + slim tuxedo trousers
  [-0.12, 0.12].forEach((x) => {
    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), matDark);
    shoe.position.set(x, 0.05, 0.05);
    shoe.scale.set(1, 0.6, 1.45);
    bodyRig.add(shoe);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.5, 10), matTux);
    leg.position.set(x, 0.32, 0);
    bodyRig.add(leg);
  });

  // Sleek tuxedo jacket torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.29, 0.62, 14), matTux);
  torso.position.set(0, 0.86, 0);
  torso.scale.set(1.05, 1, 0.8);
  bodyRig.add(torso);

  // Crisp white shirt front (V)
  const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.04), matShirt);
  shirt.position.set(0, 0.98, 0.2);
  bodyRig.add(shirt);

  // Gold bow tie
  [-0.055, 0.055].forEach((bx) => {
    const wing = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.075, 4), matGold);
    wing.rotation.z = bx < 0 ? Math.PI / 2 : -Math.PI / 2;
    wing.position.set(bx, 1.16, 0.225);
    bodyRig.add(wing);
  });
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), matGold);
  knot.position.set(0, 1.16, 0.235);
  bodyRig.add(knot);

  // Lapels
  [-0.075, 0.075].forEach((lx) => {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.025), new THREE.MeshStandardMaterial({ color: 0x22222e, roughness: 0.25, metalness: 0.25 }));
    lapel.position.set(lx, 1.0, 0.205);
    lapel.rotation.z = lx < 0 ? -0.22 : 0.22;
    bodyRig.add(lapel);
  });

  // Gold buttons
  [0.86, 0.78].forEach((by) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), matGold);
    b.position.set(0, by, 0.232);
    bodyRig.add(b);
  });

  // Gold cummerbund
  const cummerbund = new THREE.Mesh(new THREE.CylinderGeometry(0.292, 0.295, 0.07, 14), matGold);
  cummerbund.position.set(0, 0.57, 0);
  cummerbund.scale.set(1.05, 1, 0.82);
  bodyRig.add(cummerbund);

  // Arms
  const buildArm = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.29, 1.1, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.058, 0.42, 10), matTux);
    sleeve.position.set(0, -0.2, 0);
    pivot.add(sleeve);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.04, 10), matShirt);
    cuff.position.set(0, -0.41, 0);
    pivot.add(cuff);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), matSkin);
    hand.position.set(0, -0.47, 0);
    pivot.add(hand);
    return pivot;
  };

  // Inner (left) arm raised in a festive toast, holding the sparkler toward the center of the scene
  const leftArm = buildArm(-1);
  leftArm.rotation.z = -2.35;
  leftArm.rotation.x = -0.3;
  bodyRig.add(leftArm);

  const rightArm = buildArm(1);
  rightArm.rotation.z = 0.22;
  bodyRig.add(rightArm);

  const sparkler = new THREE.Group();
  sparkler.position.set(0, -0.5, 0);
  leftArm.add(sparkler);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 6), new THREE.MeshStandardMaterial({ color: 0xb8a070, metalness: 0.6, roughness: 0.4 }));
  stick.position.y = -0.15;
  sparkler.add(stick);
  const sparkCore = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfff6c8 }));
  sparkCore.position.y = -0.34;
  sparkler.add(sparkCore);
  const sparkGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeGlowSpriteTexture("#ffd76a"),
      color: 0xffd76a,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  sparkGlow.position.y = -0.34;
  sparkGlow.scale.set(0.34, 0.34, 1);
  sparkler.add(sparkGlow);
  const sparkCount = 16;
  const sparkPos = new Float32Array(sparkCount * 3);
  for (let i = 0; i < sparkCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 0.04 + Math.random() * 0.09;
    sparkPos[i * 3] = Math.cos(a) * r;
    sparkPos[i * 3 + 1] = -0.34 + Math.sin(a) * r;
    sparkPos[i * 3 + 2] = (Math.random() - 0.5) * 0.08;
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ color: 0xffe28a, size: 0.03, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
  sparkler.add(sparks);
  const sparkLight = new THREE.PointLight(0xffd76a, 0.8, 1.6);
  sparkLight.position.y = -0.34;
  sparkler.add(sparkLight);

  // Head: warm friendly face
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.38, 0.02);
  bodyRig.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.1, 10), matSkin);
  neck.position.y = -0.2;
  headGroup.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), matSkin);
  headGroup.add(head);

  [-0.08, 0.08].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), matDark);
    eye.position.set(ex, 0.04, 0.2);
    headGroup.add(eye);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), matCheek);
    cheek.position.set(ex * 1.55, -0.03, 0.17);
    cheek.scale.set(1, 0.7, 0.5);
    headGroup.add(cheek);
  });
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), matSkin);
  nose.position.set(0, 0.0, 0.215);
  headGroup.add(nose);
  // Friendly smile
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.011, 6, 12, Math.PI), matDark);
  smile.position.set(0, -0.06, 0.2);
  smile.rotation.z = Math.PI;
  headGroup.add(smile);

  // Hair at the sides under the top hat
  [-0.19, 0.19].forEach((hx) => {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), matHair);
    hair.position.set(hx, 0.04, -0.02);
    hair.scale.set(0.6, 1.1, 1);
    headGroup.add(hair);
  });

  // Black top hat with gold band
  const hat = new THREE.Group();
  hat.position.set(0, 0.18, -0.01);
  hat.rotation.z = -0.06;
  headGroup.add(hat);
  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.022, 20), matNavy);
  hat.add(hatBrim);
  const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.18, 0.32, 18), matNavy);
  hatCrown.position.y = 0.17;
  hat.add(hatCrown);
  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.186, 0.183, 0.06, 18), matGold);
  hatBand.position.y = 0.045;
  hat.add(hatBand);

  root.userData.update = (t) => {
    bodyRig.position.y = Math.abs(Math.sin(t * 2.3 + 0.6)) * 0.04;
    leftArm.rotation.z = -2.35 + Math.sin(t * 4.0) * 0.14;
    headGroup.rotation.y = Math.sin(t * 1.3 + 0.4) * 0.12;
    sparkGlow.scale.setScalar(0.3 + 0.08 * Math.abs(Math.sin(t * 9)));
    sparks.rotation.z = t * 2.5;
  };

  return root;
}

export function createGuestCast(castMode = "both", placement = {}) {
  const group = new THREE.Group();
  group.name = "GuestCast";
  const updaters = [];
  const style = placement.style || "christmas";

  const leftPos = placement.left || [-1.65, 0, 1.05];
  const rightPos = placement.right || [1.65, 0, 1.05];
  const scale = placement.scale || 0.85;

  if (castMode === "rooster" || castMode === "both") {
    const rooster = createRadioactiveRooster({ hatStyle: style === "newyear" ? "newyear" : "santa" });
    rooster.scale.setScalar(scale);
    if (castMode === "both") {
      rooster.position.set(...leftPos);
      rooster.rotation.y = 0.32;
    } else {
      rooster.position.set(leftPos[0] * 0.85, leftPos[1], leftPos[2] + 0.1);
      rooster.rotation.y = 0.22;
    }
    group.add(rooster);
    updaters.push(rooster.userData.update);
  }

  if (castMode === "santa" || castMode === "both") {
    // Internal cast key "santa" maps to the theme's 2nd guest (Santa or NYE Party Host)
    const santa = style === "newyear" ? createPartyHost() : createSanta();
    santa.scale.setScalar(scale * 1.04);
    if (castMode === "both") {
      santa.position.set(...rightPos);
      santa.rotation.y = -0.32;
    } else {
      santa.position.set(rightPos[0] * 0.85, rightPos[1], rightPos[2] + 0.1);
      santa.rotation.y = -0.22;
    }
    group.add(santa);
    updaters.push(santa.userData.update);
  }

  group.userData.update = (t) => {
    for (const fn of updaters) fn(t);
  };
  return group;
}
