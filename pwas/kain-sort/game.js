/* Kain Sort - Filipino food sorting game. © 2026 Superdooperman */
(function () {
  'use strict';

  // ---------- Dishes ----------
  var DISHES = {
    adobo:      { name: 'Adobo',            ico: '🍗' },
    sinigang:   { name: 'Sinigang',         ico: '🍲' },
    lumpia:     { name: 'Lumpia',           ico: '🥟' },
    halohalo:   { name: 'Halo-halo',        ico: '🍨' },
    pancit:     { name: 'Pancit',           ico: '🍜' },
    lechon:     { name: 'Lechon',           ico: '🐖' },
    karekare:   { name: 'Kare-kare',        ico: '🥘' },
    bibingka:   { name: 'Bibingka',         ico: '🫓' },
    turon:      { name: 'Turon',            ico: '🍌' },
    lecheflan:  { name: 'Leche Flan',       ico: '🍮' },
    puto:       { name: 'Puto',             ico: '🧁' },
    kutsinta:   { name: 'Kutsinta',         ico: '🟤' },
    bicol:      { name: 'Bicol Express',    ico: '🌶️' },
    liempo:     { name: 'Inihaw na Liempo', ico: '🥓' },
    inasal:     { name: 'Chicken Inasal',   ico: '🍗' },
    bistek:     { name: 'Bistek',           ico: '🥩' },
    dinuguan:   { name: 'Dinuguan',         ico: '🥣' },
    tinola:     { name: 'Tinola',           ico: '🍲' },
    majablanca: { name: 'Maja Blanca',      ico: '🥥' },
    ubehalaya:  { name: 'Ube Halaya',       ico: '🍠' },
    bananacue:  { name: 'Banana Cue',       ico: '🍢' },
    kwekkwek:   { name: 'Kwek-kwek',        ico: '🥚' },
    ensaymada:  { name: 'Ensaymada',        ico: '🥐' },
    sisig:      { name: 'Sisig',            ico: '🍳' },
    pritongbangus: { name: 'Pritong Bangus', ico: '🐟' },
    inihawbangus:  { name: 'Inihaw na Bangus', ico: '🐟' },
    kinilaw:    { name: 'Kinilaw',          ico: '🐟' },
    lumpiafresh:{ name: 'Lumpiang Sariwa',  ico: '🥬' },
    champorado: { name: 'Champorado',       ico: '🍫' },
    ginataangbilo: { name: 'Ginataang Bilo-bilo', ico: '🍧' }
  };

  // ---------- Rounds ----------
  // Each round lists baskets and the dishes that clearly belong in each.
  var ROUNDS = [
    {
      title: 'Sort by type',
      baskets: [
        { id: 'ulam', name: 'Ulam', sub: 'viands, with rice', ico: '🍚' },
        { id: 'merienda', name: 'Merienda', sub: 'snacks', ico: '☕' },
        { id: 'panghimagas', name: 'Panghimagas', sub: 'desserts', ico: '🍨' }
      ],
      items: {
        ulam: ['adobo', 'sinigang', 'karekare', 'bicol', 'liempo', 'bistek', 'tinola', 'dinuguan', 'sisig'],
        merienda: ['lumpia', 'turon', 'bananacue', 'kwekkwek', 'puto', 'kutsinta', 'bibingka', 'ensaymada'],
        panghimagas: ['halohalo', 'lecheflan', 'majablanca', 'ubehalaya']
      },
      hints: {
        adobo: 'Adobo is a classic ulam, served with rice.',
        sinigang: 'Sinigang is a sour soup ulam.',
        karekare: 'Kare-kare is an ulam with peanut sauce.',
        bicol: 'Bicol Express is a spicy ulam.',
        liempo: 'Inihaw na liempo is grilled pork belly, an ulam.',
        bistek: 'Bistek is a beef ulam.',
        tinola: 'Tinola is a chicken ginger soup, an ulam.',
        dinuguan: 'Dinuguan is a savory pork blood stew, an ulam.',
        sisig: 'Sisig is a sizzling ulam.',
        lumpia: 'Lumpia is a favorite merienda snack.',
        turon: 'Turon is a sweet merienda.',
        bananacue: 'Banana cue is a sweet street merienda.',
        kwekkwek: 'Kwek-kwek is a fried street merienda.',
        puto: 'Puto is a steamed rice cake for merienda.',
        kutsinta: 'Kutsinta is a chewy rice cake for merienda.',
        bibingka: 'Bibingka is a rice cake often enjoyed for merienda.',
        ensaymada: 'Ensaymada is a sweet bread for merienda.',
        halohalo: 'Halo-halo is a cold, sweet panghimagas.',
        lecheflan: 'Leche flan is a creamy caramel panghimagas.',
        majablanca: 'Maja blanca is a coconut pudding panghimagas.',
        ubehalaya: 'Ube halaya is a purple yam jam, a panghimagas.'
      }
    },
    {
      title: 'Sort by how it is cooked',
      baskets: [
        { id: 'prito', name: 'Prito', sub: 'fried', ico: '🍳' },
        { id: 'nilaga', name: 'Nilaga / Ginisa', sub: 'stewed or simmered', ico: '🍲' },
        { id: 'inihaw', name: 'Inihaw / Lechon', sub: 'grilled or roasted', ico: '🔥' }
      ],
      items: {
        prito: ['lumpia', 'turon', 'bananacue', 'kwekkwek', 'pritongbangus'],
        nilaga: ['sinigang', 'tinola', 'karekare', 'dinuguan', 'adobo', 'bicol'],
        inihaw: ['lechon', 'liempo', 'inasal', 'inihawbangus']
      },
      hints: {
        lumpia: 'Lumpia is fried crisp, so it is prito.',
        turon: 'Turon is a fried banana roll, so it is prito.',
        bananacue: 'Banana cue is fried in brown sugar, so it is prito.',
        kwekkwek: 'Kwek-kwek is battered and fried, so it is prito.',
        pritongbangus: 'Pritong bangus is fried milkfish, so it is prito.',
        sinigang: 'Sinigang is simmered in sour broth, so it is nilaga.',
        tinola: 'Tinola is simmered in ginger broth, so it is nilaga.',
        karekare: 'Kare-kare is stewed in peanut sauce.',
        dinuguan: 'Dinuguan is a simmered stew.',
        adobo: 'Adobo is simmered in vinegar and soy sauce.',
        bicol: 'Bicol Express is simmered in coconut milk.',
        lechon: 'Lechon is roasted whole, so it is inihaw / lechon.',
        liempo: 'Inihaw na liempo is grilled pork belly.',
        inasal: 'Chicken inasal is grilled chicken.',
        inihawbangus: 'Inihaw na bangus is grilled milkfish.'
      }
    },
    {
      title: 'Sweet or savory?',
      baskets: [
        { id: 'sweet', name: 'Matamis', sub: 'sweet', ico: '🍯' },
        { id: 'savory', name: 'Malinamnam', sub: 'savory', ico: '🧂' }
      ],
      items: {
        sweet: ['halohalo', 'lecheflan', 'turon', 'bananacue', 'majablanca', 'ubehalaya', 'ensaymada', 'champorado'],
        savory: ['adobo', 'sinigang', 'lumpia', 'pancit', 'lechon', 'sisig', 'kwekkwek', 'kinilaw']
      },
      hints: {
        halohalo: 'Halo-halo is sweet, with sugar and leche flan.',
        lecheflan: 'Leche flan is a sweet caramel custard.',
        turon: 'Turon is sweet, with banana and brown sugar.',
        bananacue: 'Banana cue is sweet, coated in brown sugar.',
        majablanca: 'Maja blanca is a sweet coconut pudding.',
        ubehalaya: 'Ube halaya is a sweet purple yam jam.',
        ensaymada: 'Ensaymada is a sweet, buttery bread.',
        champorado: 'Champorado is sweet chocolate rice porridge.',
        adobo: 'Adobo is savory, with soy sauce and vinegar.',
        sinigang: 'Sinigang is savory and sour.',
        lumpia: 'Lumpia is a savory snack.',
        pancit: 'Pancit is a savory noodle dish.',
        lechon: 'Lechon is savory roasted pork.',
        sisig: 'Sisig is a savory sizzling dish.',
        kwekkwek: 'Kwek-kwek is a savory fried snack.',
        kinilaw: 'Kinilaw is savory, with vinegar and chili.'
      }
    }
  ];

  var PER_ROUND = 9; // dishes shown per round (3 baskets x 3, or spread for 2 baskets)

  // ---------- Storage ----------
  var KEY_NAME = 'kainsort.name', KEY_BEST = 'kainsort.best', KEY_SOUND = 'kainsort.sound';
  function load(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) {} }

  var state = {
    name: load(KEY_NAME, 'Mom') || 'Mom',
    best: parseInt(load(KEY_BEST, '0'), 10) || 0,
    sound: load(KEY_SOUND, '1') !== '0',
    score: 0,          // points this game
    round: 0,
    queue: [],         // dish ids left in tray
    total: 0,
    done: 0,
    mistakes: 0,
    selected: null,
    playing: false
  };

  // ---------- Leaderboard ----------
  // Playful fake rivals. Each gets a fixed share of her leaderboard score,
  // always strictly below it, so she is always #1 (even at 0).
  var RIVALS = [
    { name: 'Tita Baby', share: 0.82 },
    { name: 'Lola Nena', share: 0.68 },
    { name: 'Kuya Jun',  share: 0.55 },
    { name: 'Ate Joy',   share: 0.40 },
    { name: 'Tito Boy',  share: 0.25 }
  ];
  var QUIPS = [
    'The kitchen crown stays with you! 👑',
    'Tita Baby is asking for your recipe.',
    'Lola Nena says you must be cheating... with talent!',
    'Kuya Jun is still looking for the lumpia.',
    'Nobody sorts like you. Reyna ng Kusina!'
  ];
  function myBoardScore() {
    // Her leaderboard score: best of saved best and this game's score.
    return Math.max(state.best, state.score);
  }
  function rivalScores(mine) {
    var out = [], prev = mine;
    RIVALS.forEach(function (r) {
      var s = Math.floor(mine * r.share / 5) * 5; // round down to a multiple of 5
      if (s >= prev) s = prev - 1;                 // keep strictly descending and below her
      if (s < 0) s = 0;
      // If everyone is at 0 (start), ties are fine; she still ranks first.
      out.push(s);
      prev = s > 0 ? s : prev;
    });
    return out;
  }
  function boardHTML(editable) {
    var mine = myBoardScore();
    var rs = rivalScores(mine);
    var rows = '<li class="me" data-row="me"><span class="rk">1</span><span class="who">👑 ' +
      (editable
        ? '<button class="name-btn" type="button" aria-label="Change your name">' + esc(state.name) + '<small>✏️ tap to edit</small></button>'
        : esc(state.name)) +
      '<span class="badge">Reyna ng Kusina!</span></span><span class="pts">' + mine + '</span></li>';
    RIVALS.forEach(function (r, i) {
      rows += '<li><span class="rk">' + (i + 2) + '</span><span class="who">' + r.name + '</span><span class="pts">' + rs[i] + '</span></li>';
    });
    var quip = QUIPS[(state.round + state.done) % QUIPS.length];
    return '<div class="board"><h3>🏆 Kusina Leaderboard</h3><ol>' + rows + '</ol><p class="quip">' + quip + '</p></div>';
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function renderBoards() {
    $('introBoard').innerHTML = boardHTML(true);
    if (!$('end').classList.contains('hidden')) $('endBoard').innerHTML = boardHTML(true);
    $('miniRank').textContent = '👑 #1 · ' + myBoardScore();
    bindNameButtons();
  }
  function bindNameButtons() {
    Array.prototype.forEach.call(document.querySelectorAll('.name-btn'), function (btn) {
      btn.addEventListener('click', function () { startNameEdit(btn); });
    });
  }
  function startNameEdit(btn) {
    var input = document.createElement('input');
    input.type = 'text'; input.className = 'name-edit'; input.maxLength = 16;
    input.value = state.name; input.setAttribute('aria-label', 'Your name');
    input.autocomplete = 'off';
    btn.replaceWith(input);
    input.focus(); input.select();
    var finished = false;
    function finish(keep) {
      if (finished) return; finished = true;
      if (keep) {
        var v = input.value.trim().slice(0, 16);
        if (v) { state.name = v; save(KEY_NAME, v); }
      }
      renderBoards();
    }
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      if (e.key === 'Escape') finish(false);
    });
    input.addEventListener('blur', function () { finish(true); });
  }

  // ---------- Sound (WebAudio synth) ----------
  var actx = null;
  function unlockAudio() {
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
    } catch (e) { actx = null; }
  }
  function tone(freq, start, dur, type, vol) {
    if (!actx || !state.sound) return;
    var o = actx.createOscillator(), g = actx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    var t = actx.currentTime + start;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.18, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(actx.destination);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function chime() { tone(659, 0, 0.25, 'sine', 0.16); tone(880, 0.12, 0.35, 'sine', 0.16); tone(1319, 0.24, 0.4, 'triangle', 0.08); }
  function softLow() { tone(262, 0, 0.3, 'sine', 0.14); tone(220, 0.16, 0.35, 'sine', 0.12); }
  function fanfare() { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, i * 0.14, 0.4, 'triangle', 0.14); }); }
  document.addEventListener('pointerdown', unlockAudio, { passive: true });
  document.addEventListener('touchend', unlockAudio, { passive: true });

  // ---------- Helpers ----------
  function $(id) { return document.getElementById(id); }
  function show(id) { ['intro', 'play', 'end'].forEach(function (s) { $(s).classList.toggle('hidden', s !== id); }); window.scrollTo(0, 0); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function setHint(text, kind) { var h = $('hint'); h.textContent = text; h.className = 'hint' + (kind ? ' ' + kind : ''); }

  function sparkle(x, y) {
    var chars = ['✨', '⭐', '🌟', '💛'];
    for (var i = 0; i < 6; i++) {
      var s = document.createElement('span');
      s.className = 'spark'; s.textContent = chars[i % chars.length];
      s.style.left = x + 'px'; s.style.top = y + 'px';
      var ang = (Math.PI * 2 * i) / 6 + Math.random() * 0.5, dist = 40 + Math.random() * 40;
      s.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
      s.style.setProperty('--dy', Math.sin(ang) * dist + 'px');
      $('fx').appendChild(s);
      (function (el) { setTimeout(function () { el.remove(); }, 850); })(s);
    }
  }

  // ---------- Game flow ----------
  function newGame() {
    state.score = 0; state.round = 0;
    startRound(0);
  }
  function startRound(n) {
    state.round = n; state.done = 0; state.mistakes = 0; state.selected = null;
    var R = ROUNDS[n];
    // pick dishes: spread across baskets
    var picks = [], ids = Object.keys(R.items);
    var pools = ids.map(function (b) { return shuffle(R.items[b]).map(function (d) { return { d: d, b: b }; }); });
    var i = 0;
    while (picks.length < PER_ROUND && pools.some(function (p) { return p.length; })) {
      var p = pools[i % pools.length];
      if (p.length) picks.push(p.pop());
      i++;
    }
    state.queue = shuffle(picks);
    state.total = state.queue.length;
    state.basketOf = {};
    picks.forEach(function (p) { state.basketOf[p.d] = p.b; });
    state.playing = true;

    $('roundLabel').textContent = 'Round ' + (n + 1) + ' of ' + ROUNDS.length;
    $('roundTitle').textContent = R.title;
    renderBaskets(R);
    renderTray();
    updateProgress();
    setHint('Drag a dish into a basket, or tap a dish then tap a basket.');
    renderBoards();
    show('play');
  }

  function renderBaskets(R) {
    var wrap = $('baskets');
    wrap.innerHTML = '';
    wrap.classList.toggle('two', R.baskets.length === 2);
    R.baskets.forEach(function (b, i) {
      var el = document.createElement('button');
      el.type = 'button';
      el.className = 'basket c' + i;
      el.dataset.basket = b.id;
      el.setAttribute('aria-label', b.name + ', ' + b.sub);
      el.innerHTML = '<span class="b-ico" aria-hidden="true">' + b.ico + '</span><span class="b-name">' + b.name + '</span><span class="b-sub">' + b.sub + '</span><span class="b-items" aria-hidden="true"></span>';
      el.addEventListener('click', function () {
        if (state.selected) { attempt(state.selected, b.id, el); }
        else { setHint('First tap a dish above, then tap its basket.'); }
      });
      wrap.appendChild(el);
    });
  }

  function renderTray() {
    var tray = $('tray');
    tray.innerHTML = '';
    state.queue.forEach(function (p) {
      var d = DISHES[p.d];
      var t = document.createElement('div');
      t.className = 'tile'; t.dataset.dish = p.d;
      t.setAttribute('role', 'button'); t.tabIndex = 0;
      t.setAttribute('aria-label', d.name);
      t.innerHTML = '<span class="ico" aria-hidden="true">' + d.ico + '</span><span class="nm">' + d.name + '</span>';
      tray.appendChild(t);
    });
  }

  function updateProgress() {
    var pct = state.total ? Math.round(100 * state.done / state.total) : 0;
    $('progressFill').style.width = pct + '%';
    $('progress').setAttribute('aria-valuenow', pct);
    $('scoreLabel').textContent = '⭐ ' + state.score;
  }

  function tileFor(dish) { return $('tray').querySelector('.tile[data-dish="' + dish + '"]'); }
  function basketEl(id) { return $('baskets').querySelector('.basket[data-basket="' + id + '"]'); }

  function select(dish) {
    state.selected = dish;
    Array.prototype.forEach.call($('tray').querySelectorAll('.tile'), function (t) { t.classList.toggle('selected', t.dataset.dish === dish); });
    if (dish) setHint(DISHES[dish].name + ' picked! Now tap its basket.');
  }

  function attempt(dish, basketId, target) {
    if (!state.playing) return;
    var tile = tileFor(dish);
    if (!tile) return;
    var correct = state.basketOf[dish] === basketId;
    var R = ROUNDS[state.round];
    if (correct) {
      var r = target.getBoundingClientRect();
      state.score += 10; state.done++;
      if (state.score > state.best) { state.best = state.score; save(KEY_BEST, state.best); }
      tile.remove();
      state.queue = state.queue.filter(function (p) { return p.d !== dish; });
      state.selected = null;
      target.querySelector('.b-items').appendChild(document.createTextNode(DISHES[dish].ico));
      target.classList.remove('ok'); void target.offsetWidth; target.classList.add('ok');
      sparkle(r.left + r.width / 2, r.top + r.height / 3);
      chime();
      var praise = ['Tama! ', 'Nice! ', 'Yes! ', 'Ang galing! '][state.done % 4];
      setHint(praise + DISHES[dish].name + ' goes in ' + basketName(basketId) + '.', 'good');
      updateProgress(); renderBoards();
      if (state.queue.length === 0) setTimeout(endRound, 700);
    } else {
      state.mistakes++;
      tile.classList.remove('wiggle'); void tile.offsetWidth; tile.classList.add('wiggle');
      softLow();
      var hint = (R.hints && R.hints[dish]) || (DISHES[dish].name + ' belongs in ' + basketName(state.basketOf[dish]) + '.');
      setHint('Almost! ' + hint + ' Try again.', 'bad');
      // keep it selected so she can tap the right basket next
      select(dish);
      setTimeout(function () { setHint('Almost! ' + hint + ' Try again.', 'bad'); }, 0);
    }
  }
  function basketName(id) {
    var b = ROUNDS[state.round].baskets.filter(function (x) { return x.id === id; })[0];
    return b ? b.name : id;
  }

  function endRound() {
    state.playing = false;
    var last = state.round === ROUNDS.length - 1;
    var stars = state.mistakes === 0 ? 3 : state.mistakes <= 2 ? 2 : 1;
    $('endStars').textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
    $('endTitle').textContent = last ? 'Salamat, ' + state.name + '!' : 'Ang galing, ' + state.name + '!';
    $('endMsg').textContent = (state.mistakes === 0 ? 'Perfect round! Every dish found its basket.' :
      'Round ' + (state.round + 1) + ' done! Every dish is sorted.') + (last ? ' You finished all the rounds!' : '');
    $('endScore').textContent = 'Score: ' + state.score + '  ·  Best: ' + state.best;
    $('nextBtn').classList.toggle('hidden', last);
    $('againBtn').textContent = last ? 'Play again ↻' : 'Start over ↻';
    $('endBoard').innerHTML = '';
    show('end');
    renderBoards();
    fanfare();
  }

  // ---------- Pointer drag + tap ----------
  var drag = null;
  var tray = $('tray');
  tray.addEventListener('pointerdown', function (e) {
    var tile = e.target.closest('.tile');
    if (!tile || !state.playing) return;
    if (e.button !== undefined && e.button !== 0) return;
    drag = { tile: tile, dish: tile.dataset.dish, id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false, hover: null };
    try { tile.setPointerCapture(e.pointerId); } catch (err) {}
  });
  function basketAt(x, y) {
    var el = document.elementFromPoint(x, y);
    return el ? el.closest('.basket') : null;
  }
  function clearHover() {
    Array.prototype.forEach.call(document.querySelectorAll('.basket.hover'), function (b) { b.classList.remove('hover'); });
  }
  tray.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.moved && Math.hypot(dx, dy) > 8) {
      drag.moved = true;
      drag.tile.classList.add('dragging');
      var g = $('ghost');
      g.innerHTML = drag.tile.innerHTML; g.classList.remove('hidden');
    }
    if (drag.moved) {
      e.preventDefault();
      var g2 = $('ghost');
      g2.style.left = e.clientX + 'px'; g2.style.top = e.clientY + 'px';
      var b = basketAt(e.clientX, e.clientY);
      clearHover();
      if (b) b.classList.add('hover');
    }
  });
  function endDrag(e, cancelled) {
    if (!drag || e.pointerId !== drag.id) return;
    var d = drag; drag = null;
    $('ghost').classList.add('hidden');
    clearHover();
    d.tile.classList.remove('dragging');
    if (cancelled) return;
    if (!d.moved) {
      // tap: toggle selection
      select(d.dish);
      if (!state.selected) setHint('Drag a dish into a basket, or tap a dish then tap a basket.');
      return;
    }
    var b = basketAt(e.clientX, e.clientY);
    if (b) attempt(d.dish, b.dataset.basket, b);
    else setHint('Drop ' + DISHES[d.dish].name + ' onto a basket below.');
  }
  tray.addEventListener('pointerup', function (e) { endDrag(e, false); });
  tray.addEventListener('pointercancel', function (e) { endDrag(e, true); });
  tray.addEventListener('keydown', function (e) {
    var tile = e.target.closest('.tile');
    if (tile && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); select(tile.dataset.dish); }
  });

  // ---------- Buttons ----------
  $('startBtn').addEventListener('click', function () { unlockAudio(); newGame(); });
  $('nextBtn').addEventListener('click', function () { startRound(state.round + 1); });
  $('againBtn').addEventListener('click', function () { newGame(); });
  $('miniRank').addEventListener('click', function () {
    // jump back to intro board view without losing progress? just show a friendly note
    setHint('You are #1, ' + state.name + '! Reyna ng Kusina! 👑', 'good');
  });
  function updateSoundBtn() {
    var b = $('soundBtn');
    b.textContent = state.sound ? '🔊' : '🔇';
    b.setAttribute('aria-pressed', state.sound ? 'true' : 'false');
    b.setAttribute('aria-label', state.sound ? 'Sound on' : 'Sound off');
  }
  $('soundBtn').addEventListener('click', function () { state.sound = !state.sound; save(KEY_SOUND, state.sound ? '1' : '0'); updateSoundBtn(); if (state.sound) chime(); });

  // expose for tests
  window.KainSort = { state: state, ROUNDS: ROUNDS, DISHES: DISHES, rivalScores: rivalScores, myBoardScore: myBoardScore };

  updateSoundBtn();
  renderBoards();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () {});
    });
  }
})();
