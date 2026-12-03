// Page preview loops on the game/app detail pages (pattern from crew/demos/README.md).
// Plays a muted loop only while it is near the screen; with reduced motion, only the poster shows.
// The markup has no autoplay attribute on purpose: autoplay starts the mp4 download and playback at parse time,
// before this deferred script can stop it (breaks preload="none" and reduced motion). Without JS, the poster shows.
(function () {
  var vids = document.querySelectorAll('video.preview-loop');
  if (!vids.length) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  vids.forEach(function (v) {
    v.removeAttribute('autoplay');            // in case markup still has it; the observer starts playback
    if (reduce) {                             // poster only: no autoplay, no mp4 download
      v.pause();
      v.querySelectorAll('source').forEach(function (s) { s.removeAttribute('src'); });
      v.load();                               // keeps showing the poster
    }
  });
  if (reduce) return;
  if (!('IntersectionObserver' in window)) { vids.forEach(function (v) { v.play().catch(function () {}); }); return; }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      var v = e.target;
      if (e.isIntersecting) { v.play().catch(function () {}); } else { v.pause(); }
    });
  }, { rootMargin: '200px' });
  vids.forEach(function (v) { io.observe(v); });
})();
