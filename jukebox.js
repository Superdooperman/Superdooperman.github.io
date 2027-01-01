(() => {
  'use strict';
  const root = document.getElementById('jukebox');
  if (!root) return;

  const icon = (body) => '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + body + '</svg>';
  const icons = {
    play: icon('<path d="M8 5.2v13.6L19 12z" fill="currentColor"/>'),
    pause: icon('<path d="M7 5h3.6v14H7zm6.4 0H17v14h-3.6z" fill="currentColor"/>'),
    prev: icon('<path d="M6 5h2.4v14H6zm12 0v14L9.5 12z" fill="currentColor"/>'),
    next: icon('<path d="M15.6 5H18v14h-2.4zM6 5v14l8.5-7z" fill="currentColor"/>'),
    shuffle: icon('<path d="M3 7h3.5c4.5 0 6.5 10 11 10H21M3 17h3.5c1.7 0 3-1.4 4.2-3.2m3-4.6C14.9 7.8 16 7 17.5 7H21m-3-3 3 3-3 3m0 4 3 3-3 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'),
    volume: icon('<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7m2.8-9.8a9 9 0 0 1 0 12.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
    note: icon('<path d="M9 18V6l11-2v12M9 9l11-2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><ellipse cx="6.5" cy="18" rx="2.7" ry="2.3" fill="currentColor"/><ellipse cx="17.5" cy="16" rx="2.7" ry="2.3" fill="currentColor"/>')
  };
  const fmt = (s) => {
    s = Number.isFinite(s) && s > 0 ? Math.floor(s) : 0;
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  };

  fetch('/jukebox.json', { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error('Jukebox list unavailable'); return r.json(); })
    .then(init)
    .catch(() => { root.hidden = true; });

  function init(data) {
    const only = root.dataset.game;
    const tracks = (data.tracks || []).filter((t) => data.games && data.games[t.game] && (!only || t.game === only));
    if (!tracks.length) return;

    root.className = 'jb';
    root.setAttribute('role', 'region');
    root.setAttribute('aria-label', only ? data.games[only].name + ' soundtrack' : 'Game music jukebox');
    root.innerHTML =
      '<div class="jb-info"><span class="jb-art" aria-hidden="true">' + icons.note + '</span>' +
      '<div class="jb-text"><div class="jb-title"></div><div class="jb-meta"><a class="jb-game"></a><span class="jb-credit"></span></div></div></div>' +
      '<div class="jb-controls">' +
      '<button type="button" class="jb-btn jb-shuffle" aria-label="Shuffle" aria-pressed="false" title="Shuffle">' + icons.shuffle + '</button>' +
      '<button type="button" class="jb-btn jb-prev" aria-label="Previous track" title="Previous track">' + icons.prev + '</button>' +
      '<button type="button" class="jb-btn jb-play" aria-label="Play" title="Play">' + icons.play + '</button>' +
      '<button type="button" class="jb-btn jb-next" aria-label="Next track" title="Next track">' + icons.next + '</button>' +
      '<span class="jb-count"></span></div>' +
      '<label class="jb-volume" title="Volume"><span class="jb-vol-icon" aria-hidden="true">' + icons.volume + '</span><span class="jb-sr">Volume</span><input type="range" class="jb-vol" min="0" max="1" step="0.05" value="0.7"></label>' +
      '<div class="jb-progress"><span class="jb-current">0:00</span><input type="range" class="jb-seek" min="0" max="100" step="0.1" value="0" aria-label="Track position"><span class="jb-duration">0:00</span></div>' +
      '<div class="jb-sr jb-live" aria-live="polite"></div>';

    const $ = (s) => root.querySelector(s);
    const audio = new Audio();
    audio.preload = 'none';
    audio.autoplay = false;
    const playBtn = $('.jb-play'), seek = $('.jb-seek'), vol = $('.jb-vol');
    let index = 0, shuffled = false, loaded = false, wantPlay = false, pendingSeek = null;
    const history = [];

    let volume = 0.7;
    try {
      const saved = localStorage.getItem('jukebox-volume');
      if (saved !== null && Number.isFinite(Number(saved))) volume = Math.min(1, Math.max(0, Number(saved)));
    } catch (_) {}
    audio.volume = volume;
    vol.value = String(volume);

    const duration = () => Number.isFinite(audio.duration) && audio.duration > 0 && loaded ? audio.duration : (tracks[index].duration || 0);
    const fill = (el) => {
      const max = Number(el.max) || 1;
      el.style.setProperty('--jb-fill', (Number(el.value) / max * 100) + '%');
    };

    function paintTime() {
      const d = duration();
      const t = pendingSeek !== null ? pendingSeek : (loaded ? audio.currentTime : 0);
      seek.max = String(d || 1);
      seek.value = String(Math.min(t || 0, d || 1));
      $('.jb-current').textContent = fmt(t);
      $('.jb-duration').textContent = fmt(d);
      seek.setAttribute('aria-valuetext', fmt(t) + ' of ' + fmt(d));
      fill(seek);
    }
    function paintState() {
      const playing = wantPlay;
      root.classList.toggle('is-playing', playing);
      playBtn.innerHTML = playing ? icons.pause : icons.play;
      playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
      playBtn.title = playing ? 'Pause' : 'Play';
    }
    function show(announce) {
      const t = tracks[index], g = data.games[t.game];
      $('.jb-title').textContent = t.title;
      $('.jb-title').title = t.title;
      const link = $('.jb-game');
      link.textContent = g.name;
      link.href = g.url;
      const credit = t.credit || g.credit || '';
      $('.jb-credit').textContent = credit ? ' · ' + credit : '';
      $('.jb-count').textContent = (index + 1) + ' / ' + tracks.length;
      if (announce) $('.jb-live').textContent = t.title + ', ' + g.name;
      if ('mediaSession' in navigator && window.MediaMetadata && loaded) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: t.title, artist: g.name, album: 'Superdooper Software'
        });
      }
      paintTime();
    }
    function load() {
      if (loaded) return;
      audio.src = tracks[index].src;
      loaded = true;
    }
    function play() {
      load();
      wantPlay = true;
      paintState();
      const p = audio.play();
      if (p && p.catch) p.catch((err) => {
        if (err && err.name === 'AbortError') return;
        wantPlay = false;
        paintState();
        $('.jb-live').textContent = 'Unable to play this track. Try again or choose another track.';
      });
      if ('mediaSession' in navigator && window.MediaMetadata) {
        const t = tracks[index];
        navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: data.games[t.game].name, album: 'Superdooper Software' });
      }
    }
    function pause() {
      wantPlay = false;
      audio.pause();
      paintState();
    }
    function stop() {
      pause();
      if (loaded) {
        audio.removeAttribute('src');
        audio.load();
        loaded = false;
      }
      pendingSeek = null;
      paintTime();
    }
    function select(i, autoplay) {
      audio.pause();
      index = (i + tracks.length) % tracks.length;
      pendingSeek = null;
      loaded = false;
      wantPlay = false;
      if (autoplay) {
        show(true);
        play();
      } else {
        audio.removeAttribute('src');
        audio.load();
        show(true);
        paintState();
      }
    }
    function next(forcePlay) {
      const resume = forcePlay || wantPlay;
      history.push(index);
      let i = (index + 1) % tracks.length;
      if (shuffled && tracks.length > 1) {
        i = Math.floor(Math.random() * (tracks.length - 1));
        if (i >= index) i++;
      }
      select(i, resume);
    }
    function prev() {
      const resume = wantPlay;
      if (loaded && audio.currentTime > 3) {
        audio.currentTime = 0;
        paintTime();
        return;
      }
      const i = shuffled && history.length ? history.pop() : (index - 1 + tracks.length) % tracks.length;
      select(i, resume);
    }

    if (tracks.length < 2) {
      root.querySelectorAll('.jb-shuffle, .jb-prev, .jb-next').forEach((b) => { b.disabled = true; });
      $('.jb-count').textContent = '';
    } else {
      $('.jb-next').addEventListener('click', () => next(false));
      $('.jb-prev').addEventListener('click', prev);
      $('.jb-shuffle').addEventListener('click', (e) => {
        shuffled = !shuffled;
        history.length = 0;
        e.currentTarget.setAttribute('aria-pressed', String(shuffled));
      });
    }
    playBtn.addEventListener('click', () => { if (wantPlay) pause(); else play(); });

    seek.addEventListener('input', () => {
      const value = Number(seek.value);
      pendingSeek = value;
      if (loaded && audio.readyState >= 1) {
        audio.currentTime = value;
        pendingSeek = null;
      }
      paintTime();
    });
    audio.addEventListener('loadedmetadata', () => {
      if (pendingSeek !== null) {
        audio.currentTime = Math.min(pendingSeek, audio.duration || pendingSeek);
        pendingSeek = null;
      }
      paintTime();
    });
    ['timeupdate', 'durationchange', 'seeked'].forEach((ev) => audio.addEventListener(ev, paintTime));
    audio.addEventListener('play', () => { wantPlay = true; paintState(); });
    audio.addEventListener('pause', () => {
      // Switching tracks pauses the old audio; only sync a pause of the current track.
      if (!audio.ended && audio.paused && loaded) { wantPlay = false; paintState(); }
    });
    audio.addEventListener('ended', () => {
      if (tracks.length === 1) {
        audio.currentTime = 0;
        pause();
        paintTime();
      } else next(true);
    });
    audio.addEventListener('error', () => {
      if (!loaded) return;
      wantPlay = false;
      paintState();
      $('.jb-live').textContent = 'Unable to load this track. Choose another track.';
    });

    vol.addEventListener('input', () => {
      audio.volume = Number(vol.value);
      fill(vol);
      try { localStorage.setItem('jukebox-volume', String(audio.volume)); } catch (_) {}
    });

    function onLink(e) {
      if (e.type === 'auxclick' && e.button !== 1) return;
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a) return;
      const url = new URL(a.href, location.href);
      if (url.origin === location.origin && url.pathname === location.pathname && url.search === location.search && url.hash) return;
      stop();
    }
    document.addEventListener('click', onLink, true);
    document.addEventListener('auxclick', onLink, true);
    window.addEventListener('pagehide', stop);

    if ('mediaSession' in navigator) {
      const actions = { play, pause, nexttrack: () => { if (tracks.length > 1) next(false); }, previoustrack: () => { if (tracks.length > 1) prev(); } };
      Object.keys(actions).forEach((name) => {
        try { navigator.mediaSession.setActionHandler(name, actions[name]); } catch (_) {}
      });
    }

    show(false);
    fill(vol);
    root.hidden = false;
  }
})();
