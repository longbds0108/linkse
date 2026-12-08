/* ==========================================================================
   Eddy — interactions & motion
   ========================================================================== */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- Header: scrolled state ---------- */
  var header = $('[data-header]');
  function onScrollHeader() { header.classList.toggle('is-scrolled', window.scrollY > 8); }
  window.addEventListener('scroll', onScrollHeader, { passive: true });
  onScrollHeader();

  /* ---------- Mobile menu ---------- */
  var toggle = $('[data-menu-toggle]');
  var menu = $('[data-mobile-menu]');
  var toggleLabel = toggle.querySelector('.visually-hidden');

  function setMenu(open) {
    toggle.setAttribute('aria-expanded', String(open));
    toggleLabel.textContent = open ? 'Close menu' : 'Open menu';
    header.classList.toggle('is-open', open);
    if (open) {
      menu.hidden = false;
      requestAnimationFrame(function () { requestAnimationFrame(function () { menu.classList.add('is-open'); }); });
    } else {
      menu.classList.remove('is-open');
      var done = function () { if (!menu.classList.contains('is-open')) menu.hidden = true; };
      if (reduceMotion.matches) done(); else setTimeout(done, 500);
    }
  }
  toggle.addEventListener('click', function () { setMenu(toggle.getAttribute('aria-expanded') !== 'true'); });
  $$('[data-menu-link]').forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') { setMenu(false); toggle.focus(); }
  });
  window.matchMedia('(min-width: 861px)').addEventListener('change', function (m) { if (m.matches) setMenu(false); });

  /* ---------- Split headlines into masked lines (keeps two-tone spans) ---------- */
  function readTokens(el) {
    var tokens = [];
    el.childNodes.forEach(function (node) {
      var cls = node.nodeType === 1 ? node.className : '';
      node.textContent.split(/\s+/).forEach(function (w) { if (w) tokens.push({ w: w, cls: cls }); });
    });
    return tokens;
  }
  function splitLines(el) {
    if (!el._tokens) el._tokens = readTokens(el);
    var tokens = el._tokens;
    el.textContent = '';
    var spans = tokens.map(function (t, i) {
      var s = document.createElement('span');
      s.textContent = t.w;
      el.appendChild(s);
      if (i < tokens.length - 1) el.appendChild(document.createTextNode(' '));
      return s;
    });
    var lines = [];
    var top = null;
    spans.forEach(function (s, i) {
      var t = s.offsetTop;
      if (top === null || Math.abs(t - top) > 4) { lines.push([]); top = t; }
      lines[lines.length - 1].push(tokens[i]);
    });
    el.textContent = '';
    lines.forEach(function (ws, li) {
      var line = document.createElement('span');
      line.className = 'line';
      var inner = document.createElement('span');
      inner.className = 'line-inner';
      inner.style.setProperty('--li', li);
      var run = null;
      ws.forEach(function (t) {
        if (!run || run.cls !== t.cls) {
          if (run) inner.appendChild(document.createTextNode(' '));
          run = { cls: t.cls, node: t.cls ? document.createElement('span') : document.createTextNode('') };
          if (t.cls) run.node.className = t.cls;
          inner.appendChild(run.node);
          run.node.textContent = t.w;
        } else {
          run.node.textContent += ' ' + t.w;
        }
      });
      line.appendChild(inner);
      el.appendChild(line);
      if (li < lines.length - 1) el.appendChild(document.createTextNode(' '));
    });
  }
  var splitEls = $$('[data-split]');
  function runSplit() { splitEls.forEach(splitLines); }

  /* ---------- Editorial scrub (word-by-word ink) ---------- */
  var scrub = $('[data-scrub]');
  var scrubWords = [];
  if (scrub) {
    var words = scrub.textContent.trim().split(/\s+/);
    scrub.textContent = '';
    words.forEach(function (w, i) {
      var s = document.createElement('span');
      s.className = 'w';
      s.textContent = w;
      scrub.appendChild(s);
      if (i < words.length - 1) scrub.appendChild(document.createTextNode(' '));
      scrubWords.push(s);
    });
  }
  function updateScrub() {
    if (!scrub) return;
    if (reduceMotion.matches) { scrubWords.forEach(function (s) { s.style.setProperty('--a', 1); }); return; }
    var r = scrub.getBoundingClientRect();
    var vh = window.innerHeight;
    // progress 0 → 1 as the headline travels from 85% to 35% of the viewport
    var p = (vh * 0.85 - r.top) / (vh * 0.5 + r.height * 0.4);
    p = Math.max(0, Math.min(1, p));
    var n = scrubWords.length;
    scrubWords.forEach(function (s, i) {
      var local = Math.max(0, Math.min(1, p * (n + 4) - i));
      s.style.setProperty('--a', (0.18 + 0.82 * local).toFixed(3));
    });
  }

  /* ---------- Reveal on scroll ---------- */
  var revealIO = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      var el = e.target;
      el.classList.add('is-in');
      revealIO.unobserve(el);
      if (el.classList.contains('card')) setTimeout(function () { el.classList.add('is-settled'); }, 1400);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });

  function observeReveals() {
    $$('[data-reveal], [data-split]').forEach(function (el) { revealIO.observe(el); });
  }

  /* ---------- Metrics: measured live, never invented ---------- */
  var metricValues = {};
  var metricShown = {};
  var fmt = new Intl.NumberFormat('en-US');

  function setNote(key, text) {
    var n = $('[data-note="' + key + '"]');
    if (n) n.textContent = text;
  }
  function setEmpty(key, note) {
    var el = $('[data-metric="' + key + '"]');
    if (!el) return;
    el.textContent = '—';
    el.closest('.metric').classList.add('is-empty');
    setNote(key, note);
  }
  function countUp(el, to, decimals) {
    if (reduceMotion.matches) { el.textContent = fmt.format(+to.toFixed(decimals)); return; }
    var start = performance.now();
    var dur = 1400;
    (function step(now) {
      var t = Math.min(1, (now - start) / dur);
      var e = 1 - Math.pow(1 - t, 4);
      el.textContent = fmt.format(+(to * e).toFixed(decimals));
      if (t < 1) requestAnimationFrame(step);
    })(start);
  }
  function showMetric(key) {
    var el = $('[data-metric="' + key + '"]');
    if (!el || metricShown[key] || metricValues[key] == null) return;
    if (!el.closest('.metric').classList.contains('is-in')) return;
    metricShown[key] = true;
    countUp(el, metricValues[key].value, metricValues[key].decimals || 0);
  }
  function provide(key, value, note, decimals) {
    metricValues[key] = { value: value, decimals: decimals };
    setNote(key, note);
    showMetric(key);
  }

  var metricIO = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      var key = e.target.querySelector('[data-metric]').getAttribute('data-metric');
      // reveal class is applied by the other observer; wait one tick for it
      setTimeout(function () { showMetric(key); }, 60);
    });
  }, { threshold: 0.4 });
  $$('.metric').forEach(function (m) { metricIO.observe(m); });

  function measure() {
    var perf = window.performance;
    if (!perf || !perf.getEntriesByType) {
      ['load', 'fcp', 'weight'].forEach(function (k) { setEmpty(k, 'Your browser doesn’t support this measurement'); });
    } else {
      var nav = perf.getEntriesByType('navigation')[0];
      if (nav && nav.loadEventEnd > 0) provide('load', Math.round(nav.loadEventEnd), 'Measured with your browser’s Navigation Timing API');
      else setEmpty('load', 'Your browser didn’t report this value');

      var fcp = perf.getEntriesByName('first-contentful-paint')[0];
      if (fcp) provide('fcp', Math.round(fcp.startTime), 'Measured with your browser’s Paint Timing API');
      else setEmpty('fcp', 'Your browser didn’t report this value');

      var entries = [nav].concat(perf.getEntriesByType('resource')).filter(Boolean);
      var bytes = 0, counted = 0;
      entries.forEach(function (e) {
        if (e.encodedBodySize > 0) { bytes += e.encodedBodySize; counted++; }
      });
      if (counted > 0) {
        provide('weight', bytes / 1024, counted + ' measurable files, compressed size', bytes / 1024 < 100 ? 1 : 0);
      } else {
        setEmpty('weight', 'Can’t be measured from a local file; serve the page over HTTP');
      }
    }

    var external = $$('script[src]').filter(function (s) {
      try { return new URL(s.src, location.href).origin !== location.origin; } catch (e) { return true; }
    }).length;
    provide('libs', external, external === 0 ? 'Counted from this page’s source: all code is hand-written' : 'Counted from this page’s source');
  }
  if (document.readyState === 'complete') setTimeout(measure, 0);
  else window.addEventListener('load', function () { setTimeout(measure, 0); });

  /* ---------- Dial: live frame rate + pointer tilt ---------- */
  var dial = $('[data-dial]');
  var fpsEl = $('[data-fps]');
  var ring = $('[data-fps-ring]');
  var CIRC = 2 * Math.PI * 92;
  var fpsRaf = 0, fpsFrames = 0, fpsStart = 0;

  function fpsLoop(now) {
    if (!fpsStart) fpsStart = now;
    fpsFrames++;
    var elapsed = now - fpsStart;
    if (elapsed >= 1000) {
      var fps = Math.round((fpsFrames * 1000) / elapsed);
      fpsEl.textContent = fps;
      ring.style.strokeDashoffset = (CIRC * (1 - Math.min(1, fps / 60))).toFixed(1);
      fpsFrames = 0;
      fpsStart = now;
    }
    fpsRaf = requestAnimationFrame(fpsLoop);
  }
  new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting && !fpsRaf) { fpsStart = 0; fpsFrames = 0; fpsRaf = requestAnimationFrame(fpsLoop); }
      else if (!e.isIntersecting && fpsRaf) { cancelAnimationFrame(fpsRaf); fpsRaf = 0; }
    });
  }).observe(dial);

  if (finePointer.matches) {
    var dialWrap = dial.parentElement;
    dialWrap.addEventListener('pointermove', function (e) {
      if (reduceMotion.matches) return;
      var r = dial.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width - 0.5;
      var y = (e.clientY - r.top) / r.height - 0.5;
      dial.style.setProperty('--ry', (x * 10).toFixed(2) + 'deg');
      dial.style.setProperty('--rx', (-y * 10).toFixed(2) + 'deg');
      dial.style.setProperty('--lx', (x * 18).toFixed(1) + 'px');
      dial.style.setProperty('--ly', (y * 18).toFixed(1) + 'px');
    });
    dialWrap.addEventListener('pointerleave', function () {
      ['--rx', '--ry', '--lx', '--ly'].forEach(function (p) { dial.style.removeProperty(p); });
    });
  }

  /* ---------- Card tilt (2–4°) ---------- */
  if (finePointer.matches) {
    $$('[data-tilt]').forEach(function (card) {
      card.addEventListener('pointermove', function (e) {
        if (reduceMotion.matches) return;
        var r = card.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width - 0.5;
        var y = (e.clientY - r.top) / r.height - 0.5;
        card.style.setProperty('--ry', (x * 4).toFixed(2) + 'deg');
        card.style.setProperty('--rx', (-y * 3).toFixed(2) + 'deg');
        card.style.setProperty('--mx', x.toFixed(3));
        card.style.setProperty('--my', y.toFixed(3));
      });
      card.addEventListener('pointerleave', function () {
        ['--rx', '--ry', '--mx', '--my'].forEach(function (p) { card.style.removeProperty(p); });
      });
    });
  }

  /* ---------- Magnetic buttons ---------- */
  if (finePointer.matches) {
    $$('[data-magnetic]').forEach(function (btn) {
      btn.addEventListener('pointermove', function (e) {
        if (reduceMotion.matches) return;
        var r = btn.getBoundingClientRect();
        var dx = e.clientX - (r.left + r.width / 2);
        var dy = e.clientY - (r.top + r.height / 2);
        btn.style.setProperty('--mx', Math.max(-6, Math.min(6, dx * 0.18)).toFixed(1) + 'px');
        btn.style.setProperty('--my', Math.max(-4, Math.min(4, dy * 0.25)).toFixed(1) + 'px');
      });
      btn.addEventListener('pointerleave', function () {
        btn.style.removeProperty('--mx');
        btn.style.removeProperty('--my');
      });
    });
  }

  /* ---------- Hold switch (card 04) ---------- */
  var sw = $('[data-switch]');
  if (sw) {
    var swState = $('[data-switch-state]');
    sw.addEventListener('click', function () {
      var on = sw.getAttribute('aria-checked') !== 'true';
      sw.setAttribute('aria-checked', String(on));
      swState.textContent = on ? swState.dataset.textOn : swState.dataset.textOff;
    });
  }

  /* ---------- "Drop" button sends a new ring across the hero surface ---------- */
  var dropBtn = $('[data-drop]');
  if (dropBtn) {
    dropBtn.addEventListener('click', function () {
      var hero = (window.__ripples || []).find(function (r) { return r.name === 'hero'; });
      if (hero) hero.drop();
      dropBtn.classList.remove('is-dropping');
      void dropBtn.offsetWidth;
      dropBtn.classList.add('is-dropping');
    });
  }

  /* ---------- Local clock (real time on the visitor's device) ---------- */
  var clockEls = $$('[data-clock]');
  var two = function (n) { return String(n).padStart(2, '0'); };
  function tick() {
    var d = new Date();
    clockEls.forEach(function (el) { el.textContent = two(d.getHours()) + ':' + two(d.getMinutes()); });
  }
  tick();
  setInterval(tick, 15000);
  var opened = new Date();
  $$('[data-opened]').forEach(function (el) {
    el.textContent = two(opened.getHours()) + ':' + two(opened.getMinutes()) + ':' + two(opened.getSeconds());
  });
  $$('[data-year]').forEach(function (el) { el.textContent = opened.getFullYear(); });

  /* ---------- Marquee ---------- */
  var marquee = $('[data-marquee]');
  if (marquee) {
    var track = marquee.querySelector('.marquee-track');
    var originals = $$('.tech-item', track);
    originals.forEach(function (li) {
      var c = li.cloneNode(true);
      c.setAttribute('aria-hidden', 'true');
      track.appendChild(c);
    });
    var setMarquee = function () {
      marquee.classList.toggle('is-running', !reduceMotion.matches);
      marquee.style.setProperty('--marquee-duration', Math.round(track.scrollWidth / 2 / 38) + 's');
    };
    setMarquee();
    if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', setMarquee);
  }

  /* ---------- CTA form (template: no backend is connected) ---------- */
  var form = $('[data-cta-form]');
  if (form) {
    var status = $('[data-form-status]');
    var email = form.querySelector('input[type="email"]');
    var submit = form.querySelector('button[type="submit"]');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      status.classList.remove('is-error');
      if (!email.value.trim() || !email.checkValidity()) {
        status.classList.add('is-error');
        status.textContent = 'Please enter a valid email address.';
        email.setAttribute('aria-invalid', 'true');
        email.focus();
        return;
      }
      email.removeAttribute('aria-invalid');
      submit.classList.add('is-loading');
      submit.setAttribute('aria-busy', 'true');
      status.textContent = 'Sending…';
      setTimeout(function () {
        submit.classList.remove('is-loading');
        submit.removeAttribute('aria-busy');
        status.textContent = 'This is a template, so nothing was sent. Connect this form to your own backend.';
      }, 900);
    });
  }

  /* ---------- Active nav link ---------- */
  var navLinks = $$('.nav-link');
  var navIO = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      navLinks.forEach(function (a) {
        if (a.getAttribute('href') === '#' + e.target.id) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  navLinks.forEach(function (a) { var t = $(a.getAttribute('href')); if (t) navIO.observe(t); });

  /* ---------- Scroll-linked updates ---------- */
  var ticking = false;
  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { updateScrub(); ticking = false; });
  }, { passive: true });

  /* ---------- Boot (after fonts so line breaks are final) ---------- */
  function boot() {
    runSplit();
    observeReveals();
    updateScrub();
  }
  var booted = false;
  var once = function () { if (!booted) { booted = true; boot(); } };
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(once);
    setTimeout(once, 1200); // never block on a slow font
  } else {
    once();
  }

  var lastW = window.innerWidth;
  var resizeTimer;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (window.innerWidth === lastW) return;
      lastW = window.innerWidth;
      splitEls.forEach(function (el) {
        var wasIn = el.classList.contains('is-in');
        splitLines(el);
        if (wasIn) el.classList.add('is-in');
      });
      updateScrub();
    }, 200);
  });
})();
