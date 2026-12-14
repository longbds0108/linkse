/* ==========================================================================
   Likeness — shared runtime for sub pages.
   Shell (sidebar / top bar / bottom nav, or the homepage header on public
   pages), VN/EN, motion copied from main.js, dialogs, toasts, loading /
   empty / error states, and helpers used by every page script.
   ========================================================================== */
(function () {
  'use strict';

  var params = new URLSearchParams(location.search);
  var DEBUG = params.has('debug') || params.has('i18ncheck');
  var errors = [];
  if (DEBUG) {
    window.addEventListener('error', function (e) { errors.push(e.message + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno); });
    window.addEventListener('unhandledrejection', function (e) { errors.push('promise: ' + (e.reason && e.reason.message || e.reason)); });
  }

  var script = document.currentScript;
  var BASE = script.src.replace(/app\.js(\?.*)?$/, '');
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  var LD = window.LD;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function url(path) { return BASE + path; }

  /* ======================================================================
     Language (same storage key as the homepage's i18n.js)
     ====================================================================== */
  var LANG_KEY = 'likeness-lang';
  var lang = (function () {
    var p = params.get('lang');
    if (p === 'vi' || p === 'en') { try { localStorage.setItem(LANG_KEY, p); } catch (e) {} return p; }
    try { var s = localStorage.getItem(LANG_KEY); if (s === 'vi' || s === 'en') return s; } catch (e) {}
    return 'vi';
  })();
  var EN = window.LIKENESS_EN || {};
  var VN_RE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
  var missing = {};
  var has = Object.prototype.hasOwnProperty;
  // proper nouns map to themselves in EN; they are not "untranslated" text
  var NAMES = Object.keys(EN).filter(function (k) { return EN[k] === k && VN_RE.test(k); })
    .sort(function (a, b) { return b.length - a.length; });
  function isVN(s) {
    if (!VN_RE.test(s)) return false;
    for (var i = 0; i < NAMES.length; i++) if (s.indexOf(NAMES[i]) > -1) s = s.split(NAMES[i]).join('');
    return VN_RE.test(s);
  }
  // "Brand — tagline": translate each side when both are known
  function lookup(s) {
    if (has.call(EN, s)) return EN[s];
    if (s.indexOf(' — ') > 0) {
      var parts = s.split(' — ');
      if (parts.every(function (p) { return has.call(EN, p); })) return parts.map(function (p) { return EN[p]; }).join(' — ');
    }
    return null;
  }

  function t(s, vars) {
    var out = s;
    if (lang === 'en') {
      var hit = lookup(s);
      if (hit != null) out = hit;
      else if (isVN(s)) missing[s] = 1;
    }
    if (vars) out = out.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? vars[k] : m; });
    return out;
  }
  var SKIP = { SCRIPT: 1, STYLE: 1, CODE: 1, PRE: 1, TEXTAREA: 1 };
  function noTranslate(el) {
    while (el && el.nodeType === 1) {
      if (SKIP[el.tagName] || el.getAttribute('translate') === 'no') return true;
      el = el.parentElement;
    }
    return false;
  }
  function translateTree(root) {
    if (lang !== 'en' || !root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var node, list = [];
    while ((node = walker.nextNode())) list.push(node);
    list.forEach(function (n) {
      var raw = n.nodeValue;
      var key = raw.replace(/\s+/g, ' ').trim();
      if (!key || noTranslate(n.parentElement)) return;
      var hit = lookup(key);
      if (hit != null) {
        var lead = raw.match(/^\s*/)[0], trail = raw.match(/\s*$/)[0];
        n.nodeValue = (lead ? ' ' : '') + hit + (trail ? ' ' : '');
      } else if (isVN(key)) missing[key] = 1;
    });
    var els = root.querySelectorAll ? $$('[placeholder],[aria-label],[title],[alt],[data-label]', root) : [];
    if (root.nodeType === 1) els.unshift(root);
    els.forEach(function (el) {
      ['placeholder', 'aria-label', 'title', 'alt', 'data-label'].forEach(function (a) {
        var v = el.getAttribute && el.getAttribute(a);
        if (!v || el.getAttribute('translate') === 'no') return;
        var hit = lookup(v);
        if (hit != null) el.setAttribute(a, hit);
        else if (isVN(v)) missing[v] = 1;
      });
    });
  }

  var locale = lang === 'en' ? 'en-US' : 'vi-VN';
  var nf2 = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var nf0 = new Intl.NumberFormat(locale);
  var fmt = {
    usdc: function (n) { return nf2.format(n); },
    money: function (n) { return nf2.format(n) + ' USDC'; },
    int: function (n) { return nf0.format(n); },
    pct: function (n) { return Math.round(n * 100) + '%'; },
    date: function (ts) { return new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric' }).format(ts); },
    dm: function (ts) { return new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit' }).format(ts); },
    time: function (ts) { return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hour12: false }).format(ts); },
    dateTime: function (ts) { return fmt.date(ts) + ' · ' + fmt.time(ts); },
    rel: function (ts) {
      var d = LD.NOW - ts, m = Math.round(d / LD.MIN), h = Math.round(d / LD.H), dd = Math.round(d / LD.D);
      if (m < 1) return t('Vừa xong');
      if (m < 60) return t('{n} phút trước', { n: m });
      if (h < 24) return t('{n} giờ trước', { n: h });
      if (dd < 30) return t('{n} ngày trước', { n: dd });
      return fmt.date(ts);
    },
    left: function (ts) {
      var d = ts - LD.NOW;
      if (d <= 0) return t('Đã hết hạn');
      var h = Math.floor(d / LD.H), m = Math.max(1, Math.round((d % LD.H) / LD.MIN));
      if (h >= 96) return t('Còn {n} ngày', { n: Math.round(h / 24) });
      if (h >= 1) return t('Còn {h} giờ', { h: h });
      return t('Còn {m} phút', { m: m });
    },
    short: function (hash, n) { n = n || 6; return hash ? hash.slice(0, n + 2) + '…' + hash.slice(-4) : ''; }
  };

  /* ======================================================================
     Demo persistence: decisions made in the prototype survive page changes
     ====================================================================== */
  var DEMO_KEY = 'likeness-demo-v1';
  var databaseAccount = Boolean(window.LIKENESS_BOOTSTRAP && window.LIKENESS_BOOTSTRAP.databaseEnabled && window.LIKENESS_BOOTSTRAP.authenticated && window.LIKENESS_BOOTSTRAP.role);
  var demo = databaseAccount ? {} : (function () { try { return JSON.parse(localStorage.getItem(DEMO_KEY)) || {}; } catch (e) { return {}; } })();
  function saveDemo() { if (databaseAccount) return; try { localStorage.setItem(DEMO_KEY, JSON.stringify(demo)); } catch (e) {} }
  function applyDemo() {
    ['licenses', 'ads', 'agents'].forEach(function (kind) {
      var map = demo[kind] || {};
      Object.keys(map).forEach(function (id) {
        var item = LD[kind].filter(function (x) { return x.id === id; })[0];
        if (item) Object.assign(item, map[id]);
      });
    });
    (demo.newAgents || []).forEach(function (a) { if (!LD.agents.some(function (x) { return x.id === a.id; })) LD.agents.unshift(a); });
    (demo.deletedAgents || []).forEach(function (id) { LD.agents = LD.agents.filter(function (x) { return x.id !== id; }); });
    (demo.newLicenses || []).forEach(function (l) { if (!LD.license(l.id)) LD.licenses.push(l); });
    (demo.withdrawals || []).forEach(function (w) { if (!LD.withdrawals.some(function (x) { return x.id === w.id; })) LD.withdrawals.unshift(w); });
    if (demo.terms) Object.assign(LD.creator(LD.me.creator), demo.terms);
    if (demo.brandFree != null) LD.brandWallet.free = demo.brandFree;
    var googleSub = null, accountProfile = null;
    try {
      googleSub = localStorage.getItem('likeness-google-sub');
      if (googleSub && !databaseAccount) accountProfile = JSON.parse(localStorage.getItem('likeness-creator-profile:' + googleSub) || 'null');
    } catch (e) {}
    if (accountProfile) Object.assign(LD.creator(LD.me.creator), accountProfile);
    else if (!googleSub && demo.profile) Object.assign(LD.creator(LD.me.creator), demo.profile);
  }
  function patch(kind, id, obj) {
    demo[kind] = demo[kind] || {};
    demo[kind][id] = Object.assign(demo[kind][id] || {}, obj);
    saveDemo();
    var item = LD[kind].filter(function (x) { return x.id === id; })[0];
    if (item) Object.assign(item, obj);
  }
  function setDemo(key, value) { demo[key] = value; saveDemo(); }
  function pushDemo(key, value) { demo[key] = demo[key] || []; demo[key].push(value); saveDemo(); }
  function resetDemo() { try { localStorage.removeItem(DEMO_KEY); localStorage.removeItem('likeness-notif-read'); localStorage.removeItem('likeness-onboarding'); } catch (e) {} }
  applyDemo();

  /* ======================================================================
     Icons
     ====================================================================== */
  var P = {
    home: '<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z"/>',
    inbox: '<path d="M4 13 6.5 5h11L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><path d="M4 13h4.5l1 2.5h5l1-2.5H20"/>',
    sliders: '<path d="M5 7h9M18 7h1M5 17h3M12 17h7"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><path d="M4 7.5V17a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1H6.5A2.5 2.5 0 0 1 4 7.5Z"/><circle cx="16" cy="13.5" r="1.2" fill="currentColor" stroke="none"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
    user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c1-3.6 3.8-5.5 7-5.5s6 1.9 7 5.5"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>',
    agent: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9.5 16.5h5"/>',
    layers: '<path d="m12 4 8 4.5-8 4.5-8-4.5z"/><path d="m4 13 8 4.5 8-4.5"/>',
    bell: '<path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    x: '<path d="m6.5 6.5 11 11m0-11-11 11"/>',
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4.5l3 2"/>',
    arrow: '<path d="M5 12h13m-5-5 5 5-5 5"/>',
    back: '<path d="M19 12H6m5-5-5 5 5 5"/>',
    upload: '<path d="M12 16V5M7.5 9.5 12 5l4.5 4.5"/><path d="M5 15v3a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3"/>',
    shield: '<path d="M12 3.5 19 6v6c0 4.2-3 7.3-7 8.5-4-1.2-7-4.3-7-8.5V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
    lock: '<rect x="5.5" y="10.5" width="13" height="9" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6A1.5 1.5 0 0 0 14 4.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
    download: '<path d="M12 4.5v11M7.5 11l4.5 4.5 4.5-4.5"/><path d="M5 19.5h14"/>',
    external: '<path d="M14 5h5v5M19 5l-8 8"/><path d="M17 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    image: '<rect x="4" y="5" width="16" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4.5 17 5-4.5 3.5 3 2.5-2 4 3.5"/>',
    alert: '<path d="M12 4.5 20.5 19h-17z"/><path d="M12 10v4M12 16.5h.01"/>',
    info: '<circle cx="12" cy="12" r="8"/><path d="M12 11v5M12 8h.01"/>',
    refresh: '<path d="M19 12a7 7 0 1 1-2.1-5"/><path d="M19 4.5v4h-4"/>',
    eye: '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.5"/>',
    key: '<circle cx="8.5" cy="12" r="3.5"/><path d="M12 12h8M17 12v3M20 12v2"/>',
    trash: '<path d="M5 7h14M10 7V5h4v2M7 7l.8 12h8.4L17 7"/>',
    pause: '<path d="M9 6v12M15 6v12"/>',
    play: '<path d="M8 5.5v13l10-6.5z"/>',
    share: '<circle cx="17" cy="6" r="2.5"/><circle cx="7" cy="12" r="2.5"/><circle cx="17" cy="18" r="2.5"/><path d="m9.2 10.8 5.6-3.4M9.2 13.2l5.6 3.4"/>',
    mail: '<rect x="4" y="6" width="16" height="12" rx="2.5"/><path d="m4.5 7.5 7.5 6 7.5-6"/>',
    google: '<path d="M19 12.2h-7v2.6h4.2a5 5 0 1 1-1.3-5.4"/>',
    logout: '<path d="M14 5H6a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h8"/><path d="M11 12h9m-3.5-3.5L20 12l-3.5 3.5"/>',
    film: '<rect x="4" y="5" width="16" height="14" rx="2.5"/><path d="M8 5v14M16 5v14M4 9.5h4M4 14.5h4M16 9.5h4M16 14.5h4"/>',
    receipt: '<path d="M6 3.5h12v17l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3-2 1.3z"/><path d="M9 8h6M9 11.5h6M9 15h3.5"/>',
    globe: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.2 2.3 3.2 5 3.2 8s-1 5.7-3.2 8c-2.2-2.3-3.2-5-3.2-8s1-5.7 3.2-8z"/>',
    flag: '<path d="M6 21V4.5M6 5h11l-2 4 2 4H6"/>',
    shirt: '<path d="M9 4.5 4.5 7l1.8 3.6L8 10v9.5h8V10l1.7.6L19.5 7 15 4.5a3 3 0 0 1-6 0z"/>',
    drop: '<path d="M12 4s5.5 6 5.5 10a5.5 5.5 0 0 1-11 0C6.5 10 12 4 12 4z"/>',
    cup: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8.5 4.5v2M12 4.5v2"/>',
    chip: '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 4v3M14 4v3M10 17v3M14 17v3M4 10h3M4 14h3M17 10h3M17 14h3"/>',
    plane: '<path d="M3.5 13.5 20 6.5l-4 13-4.5-5.5z"/><path d="m11.5 14 4.5-5"/>',
    ball: '<circle cx="12" cy="12" r="8"/><path d="M4.5 9.5c3 1 5.5 3.5 6.5 10M19.5 9.5c-3.5 0-7 2-9.5-5.5M8 19c2-3 6-5 11.5-3.5"/>',
    book: '<path d="M5 5.5A1.5 1.5 0 0 1 6.5 4H19v14H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19"/>',
    coins: '<ellipse cx="10" cy="8" rx="5.5" ry="2.5"/><path d="M4.5 8v4c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5V8"/><path d="M8.5 16.4c.5 1.2 2.8 2.1 5.5 2.1 3 0 5.5-1.1 5.5-2.5v-4c0-1.1-1.5-2-3.6-2.3"/>',
    bowl: '<path d="M4 11h16a8 8 0 0 1-16 0z"/><path d="M9 7c0-1 1-1.5 1-2.5M13 7c0-1 1-1.5 1-2.5"/>',
    house: '<path d="M4.5 11 12 5l7.5 6v8h-15z"/><path d="M10 19v-5h4v5"/>'
  };
  function icon(name, extra) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"' + (extra || '') + '>' + (P[name] || '') + '</svg>';
  }
  var ARROW = '<svg class="btn-arrow" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9m-4-4 4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  /* ======================================================================
     Small renderers
     ====================================================================== */
  function nt(s) { return '<span translate="no">' + esc(s) + '</span>'; }
  function initials(name) {
    var w = String(name).trim().split(/\s+/);
    var pick = w.length > 1 ? [w[w.length - 2], w[w.length - 1]] : [w[0]];
    return pick.map(function (x) { return x.charAt(0); }).join('').toUpperCase();
  }
  function ava(name, size, dark, photo) {
    var cls = 'ava' + (size ? ' ava--' + size : '') + (dark ? ' ava--dark' : '');
    if (photo) return '<span class="' + cls + ' ava--photo" aria-hidden="true" translate="no"><img src="' + esc(photo) + '" alt=""></span>';
    return '<span class="' + cls + '" aria-hidden="true" translate="no">' + esc(initials(name)) + '</span>';
  }
  var LIC = { pending: 'Chờ duyệt', active: 'Đang hiệu lực', rejected: 'Bị từ chối', revoked: 'Đã thu hồi', expired: 'Hết hạn' };
  var ADS = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rendering: 'Đang render', done: 'Hoàn tất', rejected: 'Bị từ chối', cancelled: 'Đã hủy' };
  function badge(kind, status) {
    var map = kind === 'ad' ? ADS : LIC;
    return '<span class="badge badge--' + status + '">' + esc(t(map[status])) + '</span>';
  }
  function licBadge(l) {
    if (l.status === 'pending' && LD.isOverdue(l)) return badge('license', 'expired');
    return badge('license', l.status);
  }
  // an ad proposal nobody reviewed in 72h is never made: shown as "Đã hủy" (ad badge set has no "expired")
  function adStatus(a) { return a.status === 'pending' && LD.isOverdue(a) ? 'cancelled' : a.status; }
  function adBadge(a) { return badge('ad', adStatus(a)); }
  function catLabel(id) { var c = LD.categories.filter(function (x) { return x.id === id; })[0] || LD.forbidden.filter(function (x) { return x.id === id; })[0]; return c ? t(c.label) : id; }
  function catIcon(id) { var c = LD.categories.filter(function (x) { return x.id === id; })[0]; return c ? c.icon : 'lock'; }
  function chLabel(id) { var c = LD.channels.filter(function (x) { return x.id === id; })[0]; return c ? t(c.label) : id; }
  function chList(ids) { return ids.map(chLabel).join(', '); }
  function country(code) { return t(LD.countries[code] || code); }

  /* ---------- Ad artwork ---------- */
  var artN = 0;
  var PRODUCTS = {
    bottle: '<rect x="262" y="262" width="76" height="168" rx="22" fill="url(#p{i})"/><rect x="284" y="226" width="32" height="44" rx="8" fill="#c9ccd3"/><rect x="274" y="318" width="52" height="56" rx="10" fill="#f6f6f8" opacity=".75"/>',
    jar: '<rect x="246" y="334" width="118" height="92" rx="24" fill="url(#p{i})"/><rect x="240" y="310" width="130" height="32" rx="12" fill="#c9ccd3"/>',
    tote: '<path d="M240 318h120l14 118H226z" fill="url(#p{i})"/><path d="M268 320c0-46 64-46 64 0" fill="none" stroke="#b7bac2" stroke-width="10" stroke-linecap="round"/>',
    suitcase: '<rect x="244" y="276" width="116" height="158" rx="18" fill="url(#p{i})"/><path d="M282 276v-28h40v28" fill="none" stroke="#b7bac2" stroke-width="10"/><path d="M272 300v108M332 300v108" stroke="#d3d5db" stroke-width="6"/>',
    cup: '<path d="M250 300h104l-12 130h-80z" fill="url(#p{i})"/><rect x="242" y="284" width="120" height="22" rx="10" fill="#c9ccd3"/><path d="M296 284v-34" stroke="#b7bac2" stroke-width="8" stroke-linecap="round"/>',
    bowl: '<path d="M226 350h160a80 70 0 0 1-160 0z" fill="url(#p{i})"/><path d="M276 330c0-14 12-18 12-32M306 330c0-14 12-18 12-32" fill="none" stroke="#c9ccd3" stroke-width="6" stroke-linecap="round"/>',
    phone: '<rect x="258" y="248" width="92" height="184" rx="18" fill="#2a2a2f"/><rect x="266" y="262" width="76" height="152" rx="10" fill="url(#p{i})"/>'
  };
  function adArt(scene, opts) {
    opts = opts || {};
    var i = ++artN;
    var ar = { '4:5': '4 / 5', '1:1': '1', '9:16': '9 / 16', '16:9': '16 / 9' }[opts.format || '4:5'];
    var svg = '<svg class="ad-scene" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      '<defs><radialGradient id="s' + i + '" cx=".4" cy=".35"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d6d8de"/></radialGradient>' +
      '<linearGradient id="k' + i + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3f3f5"/><stop offset="1" stop-color="#c3c6ce"/></linearGradient>' +
      '<linearGradient id="p' + i + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbfbfc"/><stop offset="1" stop-color="#cfd2d8"/></linearGradient></defs>' +
      '<circle cx="300" cy="130" r="112" fill="url(#s' + i + ')"/>' +
      '<ellipse cx="200" cy="470" rx="240" ry="40" fill="#d5d7dc" opacity=".6"/>' +
      '<path d="M40 500c10-118 64-168 130-168s120 50 130 168z" fill="url(#k' + i + ')"/>' +
      '<rect x="148" y="262" width="44" height="80" rx="20" fill="#d9dbe0"/>' +
      '<ellipse cx="170" cy="196" rx="60" ry="74" fill="url(#k' + i + ')"/>' +
      '<path d="M108 190c-4-62 36-96 72-92 44 4 64 42 52 96-10-34-34-54-64-56-28 0-52 20-60 52z" fill="#a9adb6"/>' +
      (PRODUCTS[scene] || PRODUCTS.bottle).replace(/\{i\}/g, i) +
      '</svg>';
    var wm = '';
    if (opts.preview) {
      var unit = (t('BẢN XEM TRƯỚC') + ' · LIKENESS    ');
      var line = new Array(6).join(unit);
      wm = new Array(18).join(line + '\n');
    }
    var label = opts.label || t('Ảnh minh họa quảng cáo');
    return '<div class="ad-art' + (opts.preview ? ' is-preview' : '') + (opts.thumb ? ' ad-art--thumb' : '') + '" style="--ar:' + (opts.thumb ? '1' : ar) + '"' +
      (wm ? ' data-wm="' + esc(wm) + '"' : '') + ' role="img" aria-label="' + esc(label) + '">' + svg +
      (opts.caption && !opts.thumb ? '<p class="ad-copy">' + esc(t(opts.caption)) + '</p>' : '') +
      (opts.preview && !opts.thumb ? '<span class="ad-badge">' + esc(t('Bản xem trước')) + '</span>' : '') + '</div>';
  }

  /* ======================================================================
     Shell
     ====================================================================== */
  var body = document.body;
  var shell = body.getAttribute('data-shell');
  var pageId = body.getAttribute('data-page');
  var bootstrap = window.LIKENESS_BOOTSTRAP || {};
  if (bootstrap.databaseEnabled) {
    var requiresAccount = shell === 'creator' || shell === 'brand' || shell === 'settings' || (shell === 'flow' && (pageId === 'onboarding' || pageId === 'brand-onboarding'));
    if (requiresAccount) {
      var nextPath = location.pathname.replace(/^\/+/, '') + location.search + location.hash;
      var accountRole = bootstrap.role;
      var requiredRole = shell === 'creator' || shell === 'brand' ? shell : pageId === 'onboarding' ? 'creator' : pageId === 'brand-onboarding' ? 'brand' : accountRole;
      var accountProfile = accountRole === 'creator' ? bootstrap.creatorProfile : accountRole === 'brand' ? bootstrap.brandProfile : null;
      var destination = '';
      if (!bootstrap.authenticated || !accountRole) {
        destination = 'login.html?next=' + encodeURIComponent(nextPath);
      } else if (requiredRole && accountRole !== requiredRole) {
        destination = accountProfile ? accountRole + '/index.html' : accountRole + '/onboarding.html';
      } else if (requiredRole && !accountProfile && pageId !== 'onboarding' && pageId !== 'brand-onboarding') {
        destination = requiredRole + '/onboarding.html';
      }
      if (destination) {
        location.replace(BASE + destination);
        return;
      }
    }
  }
  var role = shell === 'creator' || shell === 'brand' ? shell : (function () {
    var q = params.get('role');
    if (q === 'creator' || q === 'brand') return q;
    try { return localStorage.getItem('likeness-role') || 'creator'; } catch (e) { return 'creator'; }
  })();
  if (shell === 'creator' || shell === 'brand') { try { localStorage.setItem('likeness-role', shell); } catch (e) {} }

  function creatorPending() {
    var mine = LD.licenses.filter(function (l) { return l.creator === LD.me.creator; });
    var ids = mine.map(function (l) { return l.id; });
    var lic = mine.filter(function (l) { return l.status === 'pending' && !LD.isOverdue(l); }).length;
    var ad = LD.ads.filter(function (a) { return ids.indexOf(a.license) > -1 && a.status === 'pending' && !LD.isOverdue(a); }).length;
    return { licenses: lic, ads: ad, total: lic + ad };
  }

  var NAV = {
    creator: {
      caption: 'Creator',
      main: [
        { id: 'home', href: 'creator/index.html', label: 'Tổng quan', icon: 'home' },
        { id: 'inbox', href: 'creator/inbox.html', label: 'Hộp thư duyệt', short: 'Hộp thư', icon: 'inbox', count: function () { return creatorPending().total; } },
        { id: 'terms', href: 'creator/terms.html', label: 'Điều khoản', icon: 'sliders' },
        { id: 'earnings', href: 'creator/earnings.html', label: 'Thu nhập', icon: 'wallet' }
      ],
      account: [
        { id: 'profile', href: 'c/index.html?h=' + LD.me.creator, label: 'Hồ sơ công khai', icon: 'user' },
        { id: 'settings', href: 'settings.html', label: 'Cài đặt', icon: 'gear' }
      ]
    },
    brand: {
      caption: 'Nhãn hàng',
      main: [
        { id: 'home', href: 'brand/index.html', label: 'Tổng quan', icon: 'home' },
        { id: 'creators', href: 'brand/creators.html', label: 'Tìm creator', short: 'Creator', icon: 'search' },
        { id: 'agents', href: 'brand/agents.html', label: 'Agent và hạn mức', short: 'Agent', icon: 'agent' },
        { id: 'campaigns', href: 'brand/campaigns.html', label: 'Giấy phép và quảng cáo', short: 'Chiến dịch', icon: 'layers' }
      ],
      account: [
        { id: 'settings', href: 'settings.html', label: 'Cài đặt', icon: 'gear' }
      ]
    }
  };

  function langSwitch() {
    return '<div class="lang-switch" role="group" aria-label="Ngôn ngữ">' +
      '<button class="lang-btn" type="button" data-lang="vi" aria-pressed="' + (lang === 'vi') + '">VN</button>' +
      '<button class="lang-btn" type="button" data-lang="en" aria-pressed="' + (lang === 'en') + '">EN</button></div>';
  }
  function brandLink(href) {
    return '<a class="brand" href="' + url(href || 'index.html') + '" aria-label="Likeness — về trang chủ"><span class="brand-orb" aria-hidden="true"></span><span class="brand-word">likeness</span></a>';
  }

  function buildAppShell() {
    var nav = NAV[role];
    var all = nav.main.concat(nav.account);
    var current = all.filter(function (n) { return n.id === pageId; })[0];
    function sideItem(n) {
      var c = n.count ? n.count() : 0;
      return '<li><a class="side-link" href="' + url(n.href) + '"' + (n.id === pageId ? ' aria-current="page"' : '') + '>' + icon(n.icon) +
        '<span>' + esc(n.label) + '</span>' + (c ? '<span class="count" aria-label="' + esc(t('{n} mục chờ', { n: c })) + '">' + c + '</span>' : '') + '</a></li>';
    }
    var who = role === 'creator'
      ? { name: LD.creator(LD.me.creator).name, sub: '@' + LD.me.creator, avatar: LD.creator(LD.me.creator).avatar }
      : { name: LD.brands[LD.me.brand].name, sub: LD.me.brandUser };

    var aside = document.createElement('aside');
    aside.className = 'sidebar';
    aside.setAttribute('aria-label', 'Điều hướng');
    aside.innerHTML = brandLink() +
      '<p class="micro side-caption">' + esc(nav.caption) + '</p><nav aria-label="' + esc(nav.caption) + '"><ul class="side-list">' + nav.main.map(sideItem).join('') + '</ul></nav>' +
      '<p class="micro side-caption">Tài khoản</p><ul class="side-list">' + nav.account.map(sideItem).join('') + '</ul>' +
      '<div class="side-foot"><div class="user-chip">' + ava(who.name, 'sm', role === 'brand', who.avatar) + '<div style="min-width:0"><strong translate="no">' + esc(who.name) + '</strong><small translate="no">' + esc(who.sub) + '</small></div></div>' +
      '<a class="text-link" href="' + url('login.html') + '">' + icon('logout', ' style="width:15px;height:15px"') + '<span>Đăng xuất</span></a></div>';

    var balance = role === 'creator'
      ? { label: 'Số dư', value: LD.creatorBalance(LD.me.creator), href: 'creator/earnings.html' }
      : { label: 'Số dư tự do', value: LD.brandWallet.free, href: 'brand/index.html#wallet' };

    var header = document.createElement('header');
    header.className = 'topbar';
    header.setAttribute('data-header', '');
    header.innerHTML = brandLink(role === 'creator' ? 'creator/index.html' : 'brand/index.html') +
      '<div class="crumbs"><span class="micro">' + esc(nav.caption) + '</span><span class="micro" aria-hidden="true">/</span><span class="micro" style="color:var(--text-primary)">' + esc(current ? current.label : '') + '</span></div>' +
      '<div class="topbar-actions">' +
      '<a class="balance-chip" href="' + url(balance.href) + '"><span class="status-dot" aria-hidden="true"></span><small>' + esc(balance.label) + '</small><strong data-balance>' + fmt.usdc(balance.value) + '</strong><small>USDC</small></a>' +
      langSwitch() +
      '<div class="pop-wrap"><button class="icon-btn" type="button" aria-expanded="false" aria-controls="notif-pop" aria-label="Thông báo" data-notif-btn>' + icon('bell') + '<span class="bell-dot" data-bell-count hidden></span></button>' +
      '<div class="popover" id="notif-pop" role="dialog" aria-label="Thông báo" hidden></div></div>' +
      '</div>';

    var bottom = document.createElement('nav');
    bottom.className = 'bottom-nav';
    bottom.setAttribute('aria-label', 'Điều hướng nhanh');
    var bItems = nav.main.concat(nav.account.filter(function (n) { return n.id === 'settings'; }));
    bottom.style.setProperty('--n', bItems.length);
    bottom.innerHTML = bItems.map(function (n) {
      var c = n.count ? n.count() : 0;
      return '<a class="bn-link" href="' + url(n.href) + '"' + (n.id === pageId ? ' aria-current="page"' : '') + '>' + icon(n.icon) + '<span>' + esc(n.short || n.label) + '</span>' + (c ? '<span class="count">' + c + '</span>' : '') + '</a>';
    }).join('');

    var skip = document.createElement('a');
    skip.className = 'skip-link';
    skip.href = '#content';
    skip.textContent = 'Bỏ qua, đi tới nội dung chính';

    body.classList.add('is-app');
    body.insertBefore(header, body.firstChild);
    body.insertBefore(aside, body.firstChild);
    body.insertBefore(skip, body.firstChild);
    body.appendChild(bottom);
    initNotifications();
  }

  function buildPublicShell() {
    var links = [
      { href: 'index.html#features', label: 'Quy trình' },
      { href: 'verify.html', label: 'Kiểm chứng quảng cáo', id: 'verify' },
      { href: 'index.html#vision', label: 'Về Likeness' },
      { href: 'index.html#start', label: 'Liên hệ' }
    ];
    function navLink(l) { return '<li><a class="nav-link" href="' + url(l.href) + '"' + (l.id === pageId ? ' aria-current="true"' : '') + '>' + esc(l.label) + '</a></li>'; }
    var header = document.createElement('header');
    header.className = 'site-header';
    header.setAttribute('data-header', '');
    header.innerHTML =
      '<div class="container header-inner"><div class="header-left">' + brandLink() +
      '<p class="status-chip"><span class="status-dot" aria-hidden="true"></span><span class="status-text"><span class="status-line"><strong data-clock>--:--</strong> <span class="status-sep">·</span> <span>giờ địa phương</span></span></span></p></div>' +
      '<nav class="nav" aria-label="Chính"><div class="nav-group"><ul class="nav-list">' + navLink(links[0]) + navLink(links[1]) + '</ul><span class="micro nav-caption" aria-hidden="true">Sản phẩm</span></div>' +
      '<div class="nav-group"><ul class="nav-list">' + navLink(links[2]) + navLink(links[3]) + '</ul><span class="micro nav-caption" aria-hidden="true">Công ty</span></div></nav>' +
      '<div class="header-actions">' + langSwitch() +
      '<a class="btn btn-primary btn-sm" href="' + url('login.html') + '" data-magnetic><span>Đăng nhập</span>' + ARROW + '</a>' +
      '<button class="menu-toggle" type="button" aria-expanded="false" aria-controls="mobile-menu" data-menu-toggle><span class="visually-hidden">Mở menu</span><span class="menu-icon" aria-hidden="true"><span></span><span></span></span></button></div></div>' +
      '<div class="mobile-menu" id="mobile-menu" data-mobile-menu hidden><nav class="container" aria-label="Di động"><ul class="mobile-list">' +
      links.concat([{ href: 'login.html', label: 'Đăng nhập' }]).map(function (l, i) { return '<li><a href="' + url(l.href) + '" data-menu-link><span class="mobile-index">0' + (i + 1) + '</span><span>' + esc(l.label) + '</span></a></li>'; }).join('') +
      '</ul></nav></div>';

    var footer = document.createElement('footer');
    footer.className = 'site-footer';
    footer.innerHTML = '<div class="container"><div class="footer-row">' + brandLink() +
      '<p class="status-chip status-chip--flat"><span class="status-dot" aria-hidden="true"></span><span class="status-text"><strong><span>Mở trang lúc</span> <span data-opened>--:--</span></strong><small class="micro">Giờ thiết bị của bạn</small></span></p>' +
      '<nav class="footer-nav" aria-label="Chân trang"><div class="nav-group"><ul class="nav-list">' +
      '<li><a href="' + url('index.html#features') + '">Quy trình</a></li><li><a href="' + url('verify.html') + '">Kiểm chứng quảng cáo</a></li><li><a href="' + url('index.html#vision') + '">Về Likeness</a></li></ul><span class="micro nav-caption" aria-hidden="true">Sản phẩm</span></div>' +
      '<div class="nav-group"><ul class="nav-list"><li><a href="' + url('docs/PLAN.md') + '">Kế hoạch</a></li><li><a href="https://github.com/longbds0108/likeness">GitHub</a></li><li><a href="' + url('index.html#start') + '">Liên hệ</a></li></ul><span class="micro nav-caption" aria-hidden="true">Tài nguyên</span></div></nav>' +
      '<a class="to-top" href="#"><span>Lên đầu trang</span><span class="to-top-orb" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M8 13V3m-4 4 4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span></a></div>' +
      (body.hasAttribute('data-no-wordmark') ? '' : '<p class="wordmark" aria-hidden="true">likeness</p>') +
      '<div class="footer-bottom micro"><p>© 2026 Likeness</p><p>Quyền riêng tư · Bảo mật · Điều khoản</p><p>Cấp phép có kiểm soát</p></div></div>';

    var skip = document.createElement('a');
    skip.className = 'skip-link';
    skip.href = '#content';
    skip.textContent = 'Bỏ qua, đi tới nội dung chính';

    body.insertBefore(header, body.firstChild);
    body.insertBefore(skip, body.firstChild);
    if (!body.hasAttribute('data-no-footer')) body.appendChild(footer);
    initMobileMenu(header);
  }

  // luồng nhiều bước (onboarding): chỉ có logo, ngôn ngữ và nút thoát
  function buildFlowShell() {
    var header = document.createElement('header');
    header.className = 'site-header';
    header.setAttribute('data-header', '');
    header.innerHTML = '<div class="container header-inner">' + brandLink() +
      '<div class="header-actions" style="margin-left:auto">' + langSwitch() +
      '<a class="btn btn-soft btn--plain btn-sm" href="' + url(body.getAttribute('data-exit') || 'index.html') + '" data-flow-exit><span>' + esc(body.getAttribute('data-exit-label') || 'Lưu nháp và thoát') + '</span></a></div></div>';
    var skip = document.createElement('a');
    skip.className = 'skip-link';
    skip.href = '#content';
    skip.textContent = 'Bỏ qua, đi tới nội dung chính';
    body.insertBefore(header, body.firstChild);
    body.insertBefore(skip, body.firstChild);
  }

  function initMobileMenu(header) {
    var toggle = $('[data-menu-toggle]', header);
    var menu = $('[data-mobile-menu]', header);
    if (!toggle || !menu) return;
    var label = toggle.querySelector('.visually-hidden');
    function setMenu(open) {
      toggle.setAttribute('aria-expanded', String(open));
      label.textContent = open ? t('Đóng menu') : t('Mở menu');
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
    $$('[data-menu-link]', menu).forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') { setMenu(false); toggle.focus(); }
    });
    window.matchMedia('(min-width: 861px)').addEventListener('change', function (m) { if (m.matches) setMenu(false); });
  }

  /* ---------- Notification centre ---------- */
  var READ_KEY = 'likeness-notif-read';
  function readSet() { try { return JSON.parse(localStorage.getItem(READ_KEY)) || []; } catch (e) { return []; } }
  function initNotifications() {
    var btn = $('[data-notif-btn]');
    var pop = $('#notif-pop');
    var countEl = $('[data-bell-count]');
    var list = LD.notifications[role] || [];
    function unread() { var r = readSet(); return list.filter(function (n) { return n.unread && r.indexOf(n.id) < 0; }); }
    function paintCount() {
      var n = unread().length;
      countEl.hidden = !n;
      countEl.textContent = n;
      btn.setAttribute('aria-label', n ? t('Thông báo, {n} chưa đọc', { n: n }) : t('Thông báo'));
    }
    function render() {
      var r = readSet();
      var today = list.filter(function (n) { return LD.NOW - n.at < LD.D; });
      var older = list.filter(function (n) { return LD.NOW - n.at >= LD.D; });
      function item(n) {
        var isUnread = n.unread && r.indexOf(n.id) < 0;
        return '<a class="notif' + (isUnread ? ' is-unread' : '') + '" href="' + url(n.href) + '" data-nid="' + n.id + '"><span>' + esc(t(n.text)) + '</span><small>' + fmt.rel(n.at) + '</small></a>';
      }
      pop.innerHTML = '<div class="pop-head"><h2>' + esc(t('Thông báo')) + '</h2>' +
        (unread().length ? '<button class="text-link" type="button" data-read-all style="border:0;background:none;cursor:pointer">' + esc(t('Đánh dấu đã đọc')) + '</button>' : '') + '</div>' +
        (list.length ? '' : emptyState({ title: 'Chưa có thông báo', text: 'Thông báo về đề xuất mới và thanh toán sẽ hiện ở đây.' })) +
        (today.length ? '<p class="micro pop-group">' + esc(t('Hôm nay')) + '</p>' + today.map(item).join('') : '') +
        (older.length ? '<p class="micro pop-group">' + esc(t('Trước đó')) + '</p>' + older.map(item).join('') : '');
    }
    function setOpen(open) {
      btn.setAttribute('aria-expanded', String(open));
      pop.hidden = !open;
      if (open) render();
    }
    btn.addEventListener('click', function (e) { e.stopPropagation(); setOpen(pop.hidden); });
    pop.addEventListener('click', function (e) {
      e.stopPropagation();
      var all = e.target.closest('[data-read-all]');
      var one = e.target.closest('[data-nid]');
      var r = readSet();
      if (all) { list.forEach(function (n) { if (r.indexOf(n.id) < 0) r.push(n.id); }); }
      else if (one && r.indexOf(one.dataset.nid) < 0) r.push(one.dataset.nid);
      try { localStorage.setItem(READ_KEY, JSON.stringify(r)); } catch (err) {}
      if (all) { render(); }
      paintCount();
    });
    document.addEventListener('click', function () { if (!pop.hidden) setOpen(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pop.hidden) { setOpen(false); btn.focus(); } });
    paintCount();
  }

  /* ======================================================================
     States: skeletons, empty, error
     ====================================================================== */
  var STATE = params.get('state'); // loading | empty | error (để xem trước các trạng thái)
  function emptyState(o) {
    o = o || {};
    var cls = 'state' + (o.kind ? ' state--' + o.kind : '');
    return '<div class="' + cls + '"' + (o.kind === 'error' ? ' role="alert"' : '') + '><div class="state-art" aria-hidden="true"><span style="--i:0"></span><span style="--i:1"></span><span style="--i:2"></span>' + icon(o.icon || (o.kind === 'error' ? 'alert' : o.kind === 'ok' ? 'check' : 'inbox')) + '</div>' +
      '<p class="state-title">' + esc(t(o.title || '')) + '</p>' + (o.text ? '<p class="state-text">' + esc(t(o.text)) + '</p>' : '') + (o.action || '') + '</div>';
  }
  function skeleton(kind, n) {
    var i, out = '';
    n = n || 4;
    if (kind === 'stats') {
      for (i = 0; i < 4; i++) out += '<div class="panel stat"><span class="sk" style="width:50%"></span><span class="sk sk--title" style="width:70%;height:30px"></span><span class="sk" style="width:40%"></span></div>';
      return '<div class="stats" aria-hidden="true">' + out + '</div>';
    }
    if (kind === 'cards') {
      for (i = 0; i < (n || 6); i++) out += '<div class="panel stack"><div class="row-flex"><span class="sk sk--orb"></span><div class="stack" style="flex:1;--gap:8px"><span class="sk" style="width:60%"></span><span class="sk" style="width:40%"></span></div></div><span class="sk" style="width:80%"></span><span class="sk" style="width:55%"></span></div>';
      return '<div class="creator-grid" aria-hidden="true">' + out + '</div>';
    }
    if (kind === 'chart') return '<div aria-hidden="true" class="stack"><span class="sk" style="width:30%;height:28px"></span><span class="sk sk--block" style="height:180px"></span></div>';
    if (kind === 'detail') return '<div aria-hidden="true" class="stack" style="--gap:14px"><span class="sk sk--title"></span><span class="sk sk--block" style="height:260px"></span><span class="sk" style="width:90%"></span><span class="sk" style="width:70%"></span><span class="sk" style="width:80%"></span></div>';
    for (i = 0; i < n; i++) out += '<div class="sk-row"><span class="sk sk--orb"></span><div class="stack"><span class="sk" style="width:' + (50 + (i * 13) % 35) + '%"></span><span class="sk" style="width:' + (28 + (i * 7) % 20) + '%"></span></div><span class="sk" style="width:60px"></span></div>';
    return '<div aria-hidden="true">' + out + '</div>';
  }
  /*
   * region(el, { skeleton, n, load, render(el, data), isEmpty(data), empty: {title,text,action,icon}, delay })
   * Hiển thị skeleton → (lỗi | rỗng | dữ liệu). ?state=loading|empty|error để xem từng trạng thái.
   */
  function region(el, o) {
    if (!el) return;
    el.setAttribute('aria-busy', 'true');
    el.innerHTML = '<span class="visually-hidden" role="status">' + esc(t('Đang tải…')) + '</span>' + skeleton(o.skeleton || 'list', o.n);
    if (STATE === 'loading' && !o.force) return;
    setTimeout(function () {
      el.removeAttribute('aria-busy');
      if (STATE === 'error' && !o.force) {
        el.innerHTML = emptyState({ kind: 'error', title: 'Không tải được dữ liệu', text: 'Có lỗi mạng hoặc máy chủ đang bận. Dữ liệu của bạn vẫn an toàn.', action: '<button class="btn btn-soft btn--plain" type="button" data-retry>' + icon('refresh', ' style="width:16px;height:16px"') + '<span>' + esc(t('Thử lại')) + '</span></button>' });
        el.querySelector('[data-retry]').addEventListener('click', function () { var o2 = Object.assign({}, o, { force: true }); region(el, o2); });
        return;
      }
      var data = o.load ? o.load() : null;
      var empty = (STATE === 'empty' && !o.force) || (o.isEmpty ? o.isEmpty(data) : false);
      if (empty && o.empty) {
        el.innerHTML = emptyState(o.empty);
        translateTree(el);
        if (o.onEmpty) o.onEmpty(el);
        return;
      }
      o.render(el, empty ? (o.emptyData ? o.emptyData() : data) : data);
      translateTree(el);
      observeReveals(el);
    }, o.delay != null ? o.delay : 420);
  }
  function html(el, markup) { el.innerHTML = markup; translateTree(el); observeReveals(el); return el; }

  /* ======================================================================
     Toasts & dialogs
     ====================================================================== */
  var toastBox;
  function toast(msg, o) {
    o = o || {};
    if (!toastBox) {
      toastBox = document.createElement('div');
      toastBox.className = 'toasts';
      toastBox.setAttribute('role', 'status');
      toastBox.setAttribute('aria-live', 'polite');
      body.appendChild(toastBox);
    }
    var el = document.createElement('div');
    el.className = 'toast' + (o.kind === 'error' ? ' toast--error' : '');
    el.innerHTML = '<span class="toast-ico">' + icon(o.kind === 'error' ? 'alert' : 'check') + '</span><span>' + esc(t(msg, o.vars)) + '</span>' +
      (o.action ? '<button type="button">' + esc(t(o.action.label)) + '</button>' : '');
    if (o.action) el.querySelector('button').addEventListener('click', function () { o.action.fn(); dismiss(); });
    toastBox.appendChild(el);
    function dismiss() { el.classList.add('is-out'); setTimeout(function () { el.remove(); }, 320); }
    setTimeout(dismiss, o.duration || 4200);
    return dismiss;
  }

  function openDialog(d) {
    if (typeof d === 'string') d = document.getElementById(d);
    if (!d) return;
    translateTree(d);
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    var f = d.querySelector('[autofocus]');
    if (f) f.focus();
  }
  function closeDialog(d) {
    if (typeof d === 'string') d = document.getElementById(d);
    if (d && d.open) { if (typeof d.close === 'function') d.close(); else d.removeAttribute('open'); }
  }
  document.addEventListener('click', function (e) {
    var op = e.target.closest('[data-open]');
    if (op) { e.preventDefault(); openDialog(op.getAttribute('data-open')); return; }
    var cl = e.target.closest('[data-close]');
    if (cl) { closeDialog(cl.closest('dialog')); return; }
    if (e.target.tagName === 'DIALOG' && e.target.classList.contains('dlg') && !e.target.hasAttribute('data-sticky')) {
      var r = e.target.getBoundingClientRect();
      var inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!inside) closeDialog(e.target);
    }
  });

  /*
   * confirm({ title, text, items[], danger, confirmLabel, cancelLabel, typed, typedHint })
   * Hộp thoại xác nhận nói rõ hậu quả. Trả về Promise<boolean>.
   */
  function confirmDlg(o) {
    return new Promise(function (resolve) {
      var d = document.createElement('dialog');
      d.className = 'dlg';
      d.setAttribute('aria-labelledby', 'cf-title');
      d.innerHTML = '<form method="dialog" class="dlg-body">' +
        '<div class="dlg-head"><h2 class="dlg-title" id="cf-title">' + esc(t(o.title, o.vars)) + '</h2><button class="icon-btn icon-btn--sm" type="button" data-x aria-label="' + esc(t('Đóng')) + '">' + icon('x') + '</button></div>' +
        (o.text ? '<p class="dlg-text">' + esc(t(o.text, o.vars)) + '</p>' : '') +
        (o.items && o.items.length ? '<ul class="dlg-list' + (o.danger ? ' dlg-list--danger' : '') + '">' + o.items.map(function (i) { return '<li><span>' + esc(typeof i === 'string' ? t(i) : t(i[0], i[1])) + '</span></li>'; }).join('') + '</ul>' : '') +
        (o.extra || '') +
        (o.typed ? '<div class="fld"><label for="cf-typed">' + esc(t('Gõ "{w}" để xác nhận', { w: o.typed })) + '</label><input class="input" id="cf-typed" autocomplete="off" spellcheck="false"></div>' : '') +
        '<div class="dlg-actions"><button class="btn btn-ghost" type="button" data-no>' + esc(t(o.cancelLabel || 'Hủy')) + '</button>' +
        '<button class="btn ' + (o.danger ? 'btn-danger' : 'btn-primary') + '" type="submit" data-yes' + (o.typed ? ' disabled' : '') + '><span class="btn-label">' + esc(t(o.confirmLabel || 'Xác nhận')) + '</span><span class="btn-spinner" aria-hidden="true"></span></button></div></form>';
      body.appendChild(d);
      translateTree(d);
      var yes = d.querySelector('[data-yes]');
      var typed = d.querySelector('#cf-typed');
      if (typed) typed.addEventListener('input', function () { yes.disabled = typed.value.trim() !== o.typed; });
      var settled = false;
      function done(v) { if (settled) return; settled = true; closeDialog(d); setTimeout(function () { d.remove(); }, 400); resolve(v); }
      d.querySelector('[data-no]').addEventListener('click', function () { done(false); });
      d.querySelector('[data-x]').addEventListener('click', function () { done(false); });
      d.addEventListener('cancel', function () { done(false); });
      d.addEventListener('close', function () { done(false); });
      d.querySelector('form').addEventListener('submit', function (e) {
        e.preventDefault();
        if (o.onConfirm) {
          yes.classList.add('is-loading');
          Promise.resolve(o.onConfirm(d)).then(function () { done(true); });
        } else done(true);
      });
      openDialog(d);
      (typed || d.querySelector('[data-no]')).focus();
    });
  }

  /* ======================================================================
     Small behaviours
     ====================================================================== */
  // tabs: [role=tablist] > [role=tab][aria-controls]
  function initTabs(root) {
    $$('[role="tablist"]', root).forEach(function (list) {
      if (list._tabs || list.hasAttribute('data-manual')) return;
      list._tabs = true;
      var tabs = $$('[role="tab"]', list);
      function select(tab, focus) {
        tabs.forEach(function (tb) {
          var on = tb === tab;
          tb.setAttribute('aria-selected', String(on));
          tb.tabIndex = on ? 0 : -1;
          var p = document.getElementById(tb.getAttribute('aria-controls'));
          if (p) p.hidden = !on;
        });
        if (focus) tab.focus();
        list.dispatchEvent(new CustomEvent('tabchange', { detail: tab }));
      }
      tabs.forEach(function (tb, i) {
        tb.addEventListener('click', function () { select(tb); });
        tb.addEventListener('keydown', function (e) {
          var k = e.key, j = i;
          if (k === 'ArrowRight') j = (i + 1) % tabs.length;
          else if (k === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length;
          else return;
          e.preventDefault();
          select(tabs[j], true);
        });
      });
      list._select = select;
    });
  }
  document.addEventListener('click', function (e) {
    var sw = e.target.closest('.switch[data-toggle]');
    if (sw) {
      var on = sw.getAttribute('aria-checked') !== 'true';
      sw.setAttribute('aria-checked', String(on));
      sw.dispatchEvent(new CustomEvent('toggle', { bubbles: true, detail: on }));
    }
    var cp = e.target.closest('[data-copy]');
    if (cp) {
      var text = cp.getAttribute('data-copy');
      var ok = function () { toast('Đã sao chép'); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, function () { fallbackCopy(text); ok(); });
      else { fallbackCopy(text); ok(); }
    }
  });
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    ta.remove();
  }
  function btnLoading(btn, on) {
    if (!btn.querySelector('.btn-spinner')) {
      var sp = document.createElement('span'); sp.className = 'btn-spinner'; sp.setAttribute('aria-hidden', 'true'); btn.appendChild(sp);
      $$(':scope > span:not(.btn-spinner)', btn).forEach(function (s) { s.classList.add('btn-label'); });
    }
    btn.classList.toggle('is-loading', on);
    if (on) btn.setAttribute('aria-busy', 'true'); else btn.removeAttribute('aria-busy');
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  /* ======================================================================
     Motion (same behaviour as main.js on the homepage)
     ====================================================================== */
  var revealIO = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add('is-in');
      revealIO.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 }) : null;
  var booted = false;
  function observeReveals(root) {
    if (!booted) return;
    $$('[data-reveal]:not(.is-in), [data-split]:not(.is-in)', root || document).forEach(function (el) {
      if (revealIO) revealIO.observe(el); else el.classList.add('is-in');
    });
  }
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
    var spans = tokens.map(function (tk, i) {
      var s = document.createElement('span');
      s.textContent = tk.w;
      el.appendChild(s);
      if (i < tokens.length - 1) el.appendChild(document.createTextNode(' '));
      return s;
    });
    var lines = [], top = null;
    spans.forEach(function (s, i) {
      var tp = s.offsetTop;
      if (top === null || Math.abs(tp - top) > 4) { lines.push([]); top = tp; }
      lines[lines.length - 1].push(tokens[i]);
    });
    el.textContent = '';
    lines.forEach(function (ws, li) {
      var line = document.createElement('span'); line.className = 'line';
      var inner = document.createElement('span'); inner.className = 'line-inner';
      inner.style.setProperty('--li', li);
      var run = null;
      ws.forEach(function (tk) {
        if (!run || run.cls !== tk.cls) {
          if (run) inner.appendChild(document.createTextNode(' '));
          run = { cls: tk.cls, node: tk.cls ? document.createElement('span') : document.createTextNode('') };
          if (tk.cls) run.node.className = tk.cls;
          inner.appendChild(run.node);
          run.node.textContent = tk.w;
        } else run.node.textContent += ' ' + tk.w;
      });
      line.appendChild(inner);
      el.appendChild(line);
      if (li < lines.length - 1) el.appendChild(document.createTextNode(' '));
    });
  }
  function initMagnetic(root) {
    if (!finePointer.matches) return;
    $$('[data-magnetic]', root).forEach(function (btn) {
      if (btn._mag) return; btn._mag = true;
      btn.addEventListener('pointermove', function (e) {
        if (reduceMotion.matches) return;
        var r = btn.getBoundingClientRect();
        btn.style.setProperty('--mx', Math.max(-6, Math.min(6, (e.clientX - (r.left + r.width / 2)) * 0.18)).toFixed(1) + 'px');
        btn.style.setProperty('--my', Math.max(-4, Math.min(4, (e.clientY - (r.top + r.height / 2)) * 0.25)).toFixed(1) + 'px');
      });
      btn.addEventListener('pointerleave', function () { btn.style.removeProperty('--mx'); btn.style.removeProperty('--my'); });
    });
  }
  function initClock() {
    var two = function (n) { return String(n).padStart(2, '0'); };
    var els = $$('[data-clock]');
    function tick() { var d = new Date(); els.forEach(function (el) { el.textContent = two(d.getHours()) + ':' + two(d.getMinutes()); }); }
    tick(); setInterval(tick, 15000);
    var o = new Date();
    $$('[data-opened]').forEach(function (el) { el.textContent = two(o.getHours()) + ':' + two(o.getMinutes()) + ':' + two(o.getSeconds()); });
  }
  function initHeaderScroll() {
    var h = $('[data-header]');
    if (!h) return;
    var fn = function () { h.classList.toggle('is-scrolled', window.scrollY > 8); };
    window.addEventListener('scroll', fn, { passive: true });
    fn();
  }
  function initLang() {
    $$('[data-lang]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var code = btn.getAttribute('data-lang');
        if (code === lang) return;
        try { localStorage.setItem(LANG_KEY, code); } catch (e) {}
        var u = new URL(location.href); u.searchParams.delete('lang');
        location.href = u.toString();
      });
    });
  }

  /* ======================================================================
     Boot
     ====================================================================== */
  if (shell === 'creator' || shell === 'brand') buildAppShell();
  else if (shell === 'settings') { shell = role; buildAppShell(); }
  else if (shell === 'public') buildPublicShell();
  else if (shell === 'flow') buildFlowShell();

  document.documentElement.lang = lang;
  if (lang === 'en') {
    var tt = document.title.split(' — ');
    document.title = tt.map(function (p) { return has.call(EN, p) ? EN[p] : p; }).join(' — ');
    var md = $('meta[name="description"]');
    if (md && has.call(EN, md.content)) md.content = EN[md.content];
  }
  translateTree(body);
  initHeaderScroll();
  initLang();
  initClock();
  initTabs(document);
  initMagnetic(document);

  var splitEls;
  function boot() {
    if (booted) return;
    booted = true;
    splitEls = $$('[data-split]');
    splitEls.forEach(splitLines);
    observeReveals(document);
  }
  if (document.fonts && document.fonts.ready) { document.fonts.ready.then(boot); setTimeout(boot, 1200); } else boot();
  var lastW = window.innerWidth, rt;
  window.addEventListener('resize', function () {
    clearTimeout(rt);
    rt = setTimeout(function () {
      if (window.innerWidth === lastW || !splitEls) return;
      lastW = window.innerWidth;
      splitEls.forEach(function (el) { var was = el.classList.contains('is-in'); splitLines(el); if (was) el.classList.add('is-in'); });
    }, 200);
  });

  if (DEBUG) {
    setTimeout(function () {
      var pre = document.createElement('pre');
      pre.id = 'debug-out';
      pre.hidden = true;
      pre.textContent = JSON.stringify({ errors: errors, missing: Object.keys(missing) });
      body.appendChild(pre);
    }, 2600);
  }

  window.L = {
    lang: lang, t: t, esc: esc, url: url, $: $, $$: $$, params: params, state: STATE, role: role,
    fmt: fmt, icon: icon, ARROW: ARROW, nt: nt, ava: ava, initials: initials, badge: badge, licBadge: licBadge, adBadge: adBadge, adStatus: adStatus,
    catLabel: catLabel, catIcon: catIcon, chLabel: chLabel, chList: chList, country: country, adArt: adArt,
    region: region, html: html, emptyState: emptyState, skeleton: skeleton, translate: translateTree,
    toast: toast, openDialog: openDialog, closeDialog: closeDialog, confirm: confirmDlg, initTabs: initTabs, initMagnetic: initMagnetic,
    btnLoading: btnLoading, wait: wait, observeReveals: observeReveals,
    patch: patch, setDemo: setDemo, pushDemo: pushDemo, resetDemo: resetDemo, creatorPending: creatorPending,
    refreshShellCounts: function () {
      var c = creatorPending().total;
      $$('.side-link[href$="creator/inbox.html"] .count, .bn-link[href$="creator/inbox.html"] .count').forEach(function (el) { el.textContent = c; el.hidden = !c; });
    },
    setBalance: function (v) { $$('[data-balance]').forEach(function (el) { el.textContent = fmt.usdc(v); }); }
  };
})();
