// Flight HUD. A 2D canvas carries everything pinned to the 3D world; DOM panels carry the instruments.
import * as THREE from 'three';
import input from '../input.js';

const $ = (id) => document.getElementById(id);
const v = new THREE.Vector3();
const w = new THREE.Vector3();
const WHITE = '244,247,250';
const AMBER = '255,182,72';
const RED = '255,84,66';
const CYAN = '112,214,255';
const FONT = '"Barlow Condensed", "Arial Narrow", sans-serif';
const TONES = new Set(['amber', 'red', 'cyan']);

export function createHud(camera) {
  const root = $('hud');
  const cv = $('hud-canvas');
  const c = cv.getContext('2d');
  const el = {};
  for (const id of ['speed', 'boost', 'boost-box', 'vitals', 'hull', 'hull-lag', 'hull-n', 'shield', 'shield-n', 'pips', 'lives', 'alt', 'alt-box', 'title', 'objective', 'progress', 'progress-label', 'progress-bar', 'score', 'banner', 'warn', 'feed', 'boss', 'boss-name', 'boss-bar', 'boss-state', 'radio', 'radio-img', 'radio-name', 'radio-unit', 'radio-text', 'vignette', 'flash']) el[id] = $(`h-${id}`);

  let W = 0;
  let H = 0;
  let D = 1;
  let shown = false;
  let bannerLeft = 0;
  let hitT = 0;
  let hitSoft = false;
  let hurtT = 0;
  let hurtHull = false;
  let hurtFrom = null;
  let time = 0;
  const cache = {};

  function resize() {
    D = Math.min(2, window.devicePixelRatio || 1);
    W = innerWidth;
    H = innerHeight;
    cv.width = Math.round(W * D);
    cv.height = Math.round(H * D);
  }
  addEventListener('resize', resize);
  resize();

  // Write to the DOM only when a value really changes.
  function text(id, s) {
    if (cache[id] === s) return;
    cache[id] = s;
    el[id].textContent = s;
  }
  function bar(id, k) {
    const s = `scaleX(${Math.max(0, Math.min(1, k)).toFixed(3)})`;
    if (cache[id] === s) return;
    cache[id] = s;
    el[id].style.transform = s;
  }
  function cls(id, name, on) {
    const k = `${id}.${name}`;
    if (cache[k] === !!on) return;
    cache[k] = !!on;
    el[id].classList.toggle(name, !!on);
  }

  /** World to screen. Returns depth; negative when behind the lens. */
  function project(p, out) {
    w.copy(p).applyMatrix4(camera.matrixWorldInverse);
    const z = -w.z;
    out.dx = w.x;
    out.dy = -w.y;
    v.copy(p).project(camera);
    out.x = (v.x * 0.5 + 0.5) * W;
    out.y = (0.5 - v.y * 0.5) * H;
    out.z = z;
    return z;
  }

  const s = {};
  const s2 = {};

  function corners(x, y, r, k) {
    c.beginPath();
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      c.moveTo(x + a * r, y + b * r - b * r * k);
      c.lineTo(x + a * r, y + b * r);
      c.lineTo(x + a * r - a * r * k, y + b * r);
    }
    c.stroke();
  }

  function label(t, x, y, size, col, align = 'left', weight = 600) {
    c.font = `${weight} ${size}px ${FONT}`;
    c.textAlign = align;
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(4,8,14,.55)';
    c.strokeText(t, x, y);
    c.fillStyle = col;
    c.fillText(t, x, y);
  }

  function health(x, y, wd, k, col) {
    c.fillStyle = 'rgba(4,8,14,.6)';
    c.fillRect(x - 1, y - 1, wd + 2, 5);
    c.fillStyle = 'rgba(255,255,255,.2)';
    c.fillRect(x, y, wd, 3);
    c.fillStyle = col;
    c.fillRect(x, y, wd * Math.max(0, k), 3);
  }

  function arrow(dx, dy, col, size, tag) {
    const a = Math.atan2(dy, dx);
    const small = W < 700;
    const rx = W / 2 - (small ? 26 : 64);
    const ry = H / 2 - (small ? 220 : 120);
    const x = W / 2 + Math.cos(a) * rx;
    const y = H / 2 + Math.sin(a) * ry;
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.beginPath();
    c.moveTo(size, 0);
    c.lineTo(-size * 0.6, -size * 0.72);
    c.lineTo(-size * 0.22, 0);
    c.lineTo(-size * 0.6, size * 0.72);
    c.closePath();
    c.fillStyle = col;
    c.strokeStyle = 'rgba(4,8,14,.6)';
    c.lineWidth = 2;
    c.stroke();
    c.fill();
    c.restore();
    if (tag) label(tag, x - Math.cos(a) * 24, y - Math.sin(a) * 20 + 4, 13, col, 'center');
  }

  function world(game) {
    const { S, P } = game;
    const small = W < 700;
    const items = [];
    for (const e of S.enemies) {
      if (e.dead) continue;
      const wounded = e.ally && S.peel?.fork === e;
      if (e.ally && !wounded && e.kind !== 'starfork') continue;
      items.push([e, e.pos.distanceTo(P.pos), wounded]);
    }
    items.sort((a, b) => b[1] - a[1]);
    let off = 0;
    let named = 0;
    const maxNamed = small ? 1 : 3;
    for (let i = items.length - 1; i >= 0; i--) {
      const [e, d, wounded] = items[i];
      game.hitPos(e, v);
      const z = project(v.clone(), s);
      const on = z > 0 && s.x > 8 && s.x < W - 8 && s.y > 8 && s.y < H - 8;
      const rgb = e.ally ? CYAN : e.shielded || e.armour > 0 ? CYAN : e === S.boss || e.prey ? RED : AMBER;
      if (!on) {
        if ((!e.ally || wounded) && e.kind !== 'debris' && off < 5 && (d < 2600 || e.kind === 'doors')) {
          off++;
          const near = Math.max(0.35, 1 - d / 1400);
          arrow(s.dx, s.dy || 0.001, `rgba(${rgb},${near.toFixed(2)})`, wounded || e === S.target ? 15 : 11, wounded ? 'FORK' : d < 900 ? `${Math.round(d)}` : '');
        }
        continue;
      }
      const f = H / 2 / Math.tan((camera.fov * Math.PI) / 360);
      const r = Math.max(9, Math.min(H * 0.3, (e.r * 1.25 * f) / z));
      if (e.ally && !wounded) {
        if (d < 700) label(e.name, s.x, s.y - r - 6, 12, `rgba(${CYAN},.75)`, 'center');
        continue;
      }
      if (e.kind === 'debris') {
        if (d < 260) {
          c.strokeStyle = `rgba(${AMBER},.5)`;
          c.lineWidth = 1;
          corners(s.x, s.y, r, 0.2);
        }
        continue;
      }
      const focus = e === S.target || wounded;
      // Far-off guns stay unmarked until they matter; names go to the few that matter most.
      if (!focus && d > (e.fixed ? 620 : 1300)) continue;
      const tagged = focus || (!e.shielded && d < 700 && named < maxNamed && ++named);
      const a = focus ? 1 : Math.max(0.4, 0.85 - d / 2600);
      c.strokeStyle = `rgba(4,8,14,${a * 0.5})`;
      c.lineWidth = focus ? 4 : 3;
      corners(s.x, s.y, r, 0.34);
      c.strokeStyle = `rgba(${rgb},${a})`;
      c.lineWidth = focus ? 2 : 1.25;
      corners(s.x, s.y, r, 0.34);
      if (tagged && e !== S.boss) {
        const bw = focus ? 74 : 52;
        const y = s.y - r - 11;
        label(e.name, s.x - bw / 2, y - 4, focus ? 15 : 12, `rgba(${WHITE},${a})`);
        health(s.x - bw / 2, y, bw, e.hp / e.max, `rgb(${rgb})`);
      }
      if (tagged) label(`${Math.round(d)} m`, s.x, s.y + r + (focus ? 16 : 13), focus ? 14 : 11.5, `rgba(${WHITE},${a * 0.9})`, 'center', 500);
      if (e.shielded && focus) label('SHIELDED', s.x, s.y + r + 31, 12, `rgba(${CYAN},1)`, 'center');

      // Lead indicator: put the guns here.
      if (e === S.target && d < 880 && !e.shielded) {
        game.leadPoint(e, v);
        if (project(v.clone(), s2) > 0) {
          const far = Math.hypot(s2.x - s.x, s2.y - s.y);
          if (far > 14) {
            c.setLineDash([3, 5]);
            c.lineWidth = 1;
            c.strokeStyle = `rgba(${RED},.6)`;
            c.beginPath();
            c.moveTo(s.x, s.y);
            c.lineTo(s2.x, s2.y);
            c.stroke();
            c.setLineDash([]);
          }
          c.lineWidth = 3.5;
          c.strokeStyle = 'rgba(4,8,14,.5)';
          c.beginPath();
          c.arc(s2.x, s2.y, 8, 0, 7);
          c.stroke();
          c.lineWidth = 1.75;
          c.strokeStyle = `rgb(${RED})`;
          c.stroke();
          c.fillStyle = `rgb(${RED})`;
          c.beginPath();
          c.arc(s2.x, s2.y, 2.2, 0, 7);
          c.fill();
        }
      }
    }
  }

  function reticle(game) {
    const { P } = game;
    v.copy(P.pos).addScaledVector(P.fwd, 420);
    if (project(v.clone(), s) <= 0) return;
    const { x, y } = s;
    for (const [col, lw] of [['rgba(4,8,14,.45)', 4], [`rgba(${WHITE},.95)`, 1.5]]) {
      c.strokeStyle = col;
      c.lineWidth = lw;
      c.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI * 0.5;
        c.moveTo(x + Math.cos(a) * 11, y + Math.sin(a) * 11);
        c.lineTo(x + Math.cos(a) * 20, y + Math.sin(a) * 20);
      }
      c.stroke();
    }
    c.fillStyle = `rgb(${WHITE})`;
    c.fillRect(x - 1, y - 1, 2, 2);
    if (hitT > 0) {
      const k = hitT / 0.16;
      c.strokeStyle = `rgba(${hitSoft ? CYAN : RED},${k})`;
      c.lineWidth = 2.2;
      c.beginPath();
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        c.moveTo(x + a * 6, y + b * 6);
        c.lineTo(x + a * (11 + k * 4), y + b * (11 + k * 4));
      }
      c.stroke();
    }
    if (input.mouse.active) {
      const r = Math.min(W, H) * 0.42;
      const mx = W / 2 + input.mouse.x * r;
      const my = H / 2 - input.mouse.y * r;
      c.strokeStyle = `rgba(${WHITE},.45)`;
      c.lineWidth = 1.2;
      c.beginPath();
      c.arc(mx, my, 6, 0, 7);
      c.stroke();
    }
  }

  function wound(game) {
    if (hurtT <= 0 || !hurtFrom) return;
    project(hurtFrom, s);
    const a = Math.atan2(s.dy, s.dx);
    const r = Math.min(W, H) * 0.24;
    c.strokeStyle = `rgba(${hurtHull ? RED : CYAN},${Math.min(1, hurtT * 1.6)})`;
    c.lineWidth = 5;
    c.beginPath();
    c.arc(W / 2, H / 2, r, a - 0.24, a + 0.24);
    c.stroke();
  }

  function panels(game, dt) {
    const { S, P } = game;
    root.classList.toggle('cine', !!S.cine);
    text('speed', String(Math.round(P.speed)));
    bar('boost', P.energy);
    cls('boost-box', 'hot', P.boosting);
    bar('hull', S.hull / 100);
    bar('hull-lag', S.hull / 100); // same value, slower transition: shows the bite just taken
    bar('shield', S.shield / 100);
    text('hull-n', String(Math.ceil(S.hull)));
    text('shield-n', String(Math.ceil(S.shield)));
    const low = S.hull < 35;
    cls('vitals', 'warn', !low && S.hull <= 65);
    cls('vitals', 'low', low);
    cls('vitals', 'bare', S.shield <= 0);
    const ch = `${P.charges}:${Math.round(P.recharge * 20)}`;
    if (cache.pips !== ch) {
      cache.pips = ch;
      [...el.pips.children].forEach((n, i) => {
        n.firstElementChild.style.transform = `scaleX(${i < P.charges ? 1 : i === P.charges ? P.recharge : 0})`;
        n.classList.toggle('full', i < P.charges);
      });
    }
    text('lives', '✦'.repeat(Math.max(0, S.lives)));
    const showAlt = !!game.env?.heightAt;
    cls('alt-box', 'gone', !showAlt);
    if (showAlt) {
      text('alt', String(Math.max(0, Math.round(P.agl))));
      cls('alt-box', 'hot', S.flakK > 0.03);
    }

    text('title', `${S.sortie + 1}  ${game.sortie.name}`);
    text('objective', S.objective);
    let lab = S.waveMax ? `WAVE ${Math.max(1, S.wave)} / ${S.waveMax}` : '';
    let k = S.waveMax ? S.wave / S.waveMax : 0;
    if (S.track) {
      const n = S.enemies.filter((e) => !e.dead && e.kind === S.track.kind).length;
      if (n) {
        lab = `${S.track.label} ${S.track.total - n} / ${S.track.total}`;
        k = 1 - n / S.track.total;
      }
    }
    if (S.peel) {
      lab = `FORK ${Math.ceil(S.peel.fork.hp)}%`;
      k = S.peel.fork.hp / 100;
    }
    text('progress-label', lab);
    bar('progress-bar', k);
    text('score', S.score.toLocaleString('en-US'));

    const b = S.boss;
    cls('boss', 'on', b && !b.dead);
    if (b) {
      text('boss-name', b.name);
      bar('boss-bar', b.hp / b.max);
      text('boss-state', b.shielded ? 'SHIELDED' : b.armour > 0 ? 'ARMOURED' : b.phase ? `PHASE ${b.phase}` : '');
      cls('boss', 'locked', b.shielded || b.armour > 0);
    }

    bannerLeft -= dt;
    if (bannerLeft <= 0) cls('banner', 'on', false);
    const warn = S.warn || '';
    cls('warn', 'on', !!warn && bannerLeft <= 0);
    if (warn) text('warn', warn);
    hitT = Math.max(0, hitT - dt);
    hurtT = Math.max(0, hurtT - dt);
    const alarm = low && !S.over && !S.cine;
    cls('vignette', 'hull', hurtT > 0 && !alarm ? hurtHull : low);
    const vg = Math.max(hurtT * 0.9, alarm ? 0.52 - S.hull * 0.006 + Math.sin(time * 5) * 0.1 : 0).toFixed(2);
    if (cache.vg !== vg) {
      cache.vg = vg;
      el.vignette.style.opacity = vg;
    }
  }

  return {
    show(on) {
      shown = on;
      root.classList.toggle('on', on);
      if (!on) c.clearRect(0, 0, cv.width, cv.height);
    },
    clear() {
      bannerLeft = hitT = hurtT = 0;
      cls('banner', 'on', false);
      cls('warn', 'on', false);
      el.feed.replaceChildren();
    },
    banner(t, tone = 'amber', dur = 2.4) {
      text('banner', t);
      for (const x of TONES) cls('banner', x, x === tone);
      cache['banner.on'] = true;
      el.banner.classList.remove('on');
      void el.banner.offsetWidth;
      el.banner.classList.add('on');
      bannerLeft = dur;
    },
    hurt(hull, from) {
      hurtT = 0.6;
      hurtHull = hull;
      hurtFrom = from ? from.clone() : null;
    },
    hitmark(real) {
      hitT = 0.16;
      hitSoft = !real;
    },
    kill(name, score) {
      const n = document.createElement('div');
      n.innerHTML = '<b></b><span></span>';
      n.firstChild.textContent = name;
      n.lastChild.textContent = `+${score}`;
      el.feed.append(n);
      while (el.feed.children.length > 4) el.feed.firstChild.remove();
      setTimeout(() => n.remove(), 2600);
    },
    flash() {
      el.flash.classList.remove('on');
      void el.flash.offsetWidth;
      el.flash.classList.add('on');
    },
    /** Radio box, shared with the briefing screen. */
    radio(d) {
      cls('radio', 'on', !!d);
      if (!d) return;
      cls('radio', 'axis', d.side === 'axis');
      cls('radio', 'nopic', !d.portrait);
      if (d.portrait) {
        el['radio-img'].onerror = () => {
          el['radio-img'].onerror = null;
          el['radio-img'].src = d.fallback;
        };
        if (!el['radio-img'].src.endsWith(d.portrait.slice(1))) el['radio-img'].src = d.portrait;
      }
      text('radio-name', d.name);
      text('radio-unit', d.unit);
      text('radio-text', d.text);
    },
    update(dt, game) {
      if (!shown) return;
      time += dt;
      c.setTransform(D, 0, 0, D, 0, 0);
      c.clearRect(0, 0, W, H);
      panels(game, dt);
      if (!game.S.cine && !(game.S.over && !game.S.won)) {
        camera.updateMatrixWorld();
        world(game);
        if (!game.S.over) reticle(game);
        wound(game);
      }
    },
  };
}
