/* B2 — Onboarding creator 4 bước, có lưu nháp và quay lại */
(function () {
  'use strict';
  var L = window.L, LD = window.LD, $ = L.$, $$ = L.$$, t = L.t, esc = L.esc;
  var KEY = 'likeness-onboarding';
  var draft = (function () { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })();
  var step = Math.min(4, Math.max(1, +draft.step || 1));
  var kyc = 'idle';
  var photos = []; // {id, url, w, h, q: good|ok|small, name}
  var termsApi = null;
  var existing = LD.creatorProfile; // sửa lại hồ sơ đã có
  var taken = LD.creators.map(function (c) { return c.handle; }).filter(function (h) { return !existing || h !== existing.handle; });
  if (existing && !draft.name) {
    draft = Object.assign({}, draft, { name: existing.displayName, handle: existing.handle, country: existing.country, bio: existing.bio || '', avatar: existing.avatar || '', terms: existing.terms && existing.terms.price ? existing.terms : undefined });
  }

  var name = $('#name'), handle = $('#handle'), country = $('#country'), bio = $('#bio');
  name.value = draft.name || '';
  handle.value = draft.handle || '';
  country.value = draft.country || '';
  bio.value = draft.bio || '';

  /* ---------- lưu nháp ---------- */
  function collect() {
    return { step: step, name: name.value.trim(), handle: handle.value.trim(), country: country.value, bio: bio.value.trim(), kyc: kyc, terms: termsApi ? termsApi.get() : draft.terms, avatar: draft.avatar };
  }
  function save(silent) {
    draft = collect();
    try { localStorage.setItem(KEY, JSON.stringify(draft)); } catch (e) {}
    if (!silent) L.toast('Đã lưu nháp. Bạn có thể quay lại bất cứ lúc nào.');
  }
  $('[data-save-draft]').addEventListener('click', function () { save(false); });
  var exit = $('[data-flow-exit]');
  if (exit) exit.addEventListener('click', function () { save(true); });

  /* ---------- bước 1 ---------- */
  function slug(s) {
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);
  }
  var handleTouched = !!draft.handle;
  name.addEventListener('input', function () {
    if (!handleTouched) handle.value = slug(name.value.split(' ').slice(-2).join(' '));
    paintAvatar();
  });
  handle.addEventListener('input', function () { handleTouched = true; handle.value = handle.value.toLowerCase().replace(/[^a-z0-9-]/g, ''); });
  function paintBio() { $('[data-bio-count]').textContent = t('{n}/160 ký tự', { n: bio.value.length }); }
  bio.addEventListener('input', paintBio);
  paintBio();
  function paintAvatar() {
    var el = $('[data-ava-preview]');
    if (draft.avatar) { el.classList.add('ava--photo'); el.innerHTML = '<img src="' + draft.avatar + '" alt="">'; return; }
    el.classList.remove('ava--photo');
    el.textContent = name.value.trim() ? L.initials(name.value) : '?';
  }
  $('#avatar').addEventListener('change', function () {
    var f = this.files[0];
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) { L.toast('Ảnh lớn hơn 5 MB. Chọn ảnh khác.', { kind: 'error' }); return; }
    var r = new FileReader();
    r.onload = function () {
      // thu nhỏ để lưu nháp gọn
      var img = new Image();
      img.onload = function () {
        var c = document.createElement('canvas'), s = 160;
        c.width = c.height = s;
        var k = Math.max(s / img.width, s / img.height);
        c.getContext('2d').drawImage(img, (s - img.width * k) / 2, (s - img.height * k) / 2, img.width * k, img.height * k);
        draft.avatar = c.toDataURL('image/jpeg', 0.82);
        paintAvatar();
      };
      img.src = r.result;
    };
    r.readAsDataURL(f);
  });
  paintAvatar();

  function err(id, msg, input) {
    $('#' + id).textContent = msg ? t(msg) : '';
    if (input) { if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid'); }
    return !msg;
  }
  function validate1() {
    var ok = err('name-err', name.value.trim().length < 2 ? 'Nhập tên hiển thị, ít nhất 2 ký tự.' : '', name);
    var h = handle.value.trim();
    ok = err('handle-err', !/^[a-z0-9-]{3,24}$/.test(h) ? 'Đường dẫn cần 3–24 ký tự: chữ thường không dấu, số hoặc dấu gạch ngang.' : taken.indexOf(h) > -1 ? 'Đường dẫn này đã có người dùng. Thử thêm số hoặc tên đệm.' : '', handle) && ok;
    ok = err('country-err', country.value ? '' : 'Chọn quốc gia của bạn.', country) && ok;
    if (!ok) (document.querySelector('[data-ob="1"] [aria-invalid="true"]') || name).focus();
    return ok;
  }

  /* ---------- bước 2: xác minh danh tính (Didit) ---------- */
  var kycBox = $('[data-kyc]'), kycErr = $('#kyc-err');
  var kycEnabled = Boolean(window.LIKENESS_BOOTSTRAP && window.LIKENESS_BOOTSTRAP.kycEnabled);
  var KYC_VIEW = { verified: 'ok', pending: 'pending', in_review: 'pending', declined: 'retry', not_started: 'idle' };
  function paintKyc() {
    kycBox.setAttribute('data-kyc', kyc);
    $$('[data-kyc-view]', kycBox).forEach(function (v) { v.hidden = v.getAttribute('data-kyc-view') !== kyc; });
  }
  function applyStatus(status) {
    kyc = KYC_VIEW[status] || 'idle';
    paintKyc();
  }
  function startKyc(btn) {
    kycErr.textContent = '';
    L.btnLoading(btn, true);
    save(true); // lưu nháp trước khi rời trang
    L.api('POST', '/api/kyc/session').then(function (r) {
      if (r.status === 'verified') { applyStatus('verified'); L.btnLoading(btn, false); return; }
      if (!r.url) throw new Error(t('Không mở được trang xác minh.'));
      location.href = r.url;
    }).catch(function (e) {
      L.btnLoading(btn, false);
      kycErr.textContent = e.message || t('Không mở được trang xác minh.');
    });
  }
  function refreshKyc(btn) {
    kycErr.textContent = '';
    if (btn) L.btnLoading(btn, true);
    return L.api('POST', '/api/kyc/refresh').then(function (r) {
      applyStatus(r.status);
      if (kyc === 'ok') L.toast('Đã xác minh danh tính');
      else if (kyc === 'retry') kycErr.textContent = t('Chưa xác minh được. Thử lại với giấy tờ rõ nét hơn.');
      else if (kyc === 'idle') kycErr.textContent = t('Bạn chưa bắt đầu xác minh.');
    }).catch(function (e) {
      kycErr.textContent = e.message;
    }).then(function () { if (btn) L.btnLoading(btn, false); });
  }
  $$('[data-kyc-start]').forEach(function (b) { b.addEventListener('click', function () { startKyc(b); }); });
  $$('[data-kyc-refresh]').forEach(function (b) { b.addEventListener('click', function () { refreshKyc(b); }); });

  // Trạng thái ban đầu lấy từ máy chủ, không từ bản nháp trên trình duyệt.
  kyc = !kycEnabled ? 'off' : (KYC_VIEW[(LD.creatorProfile && LD.creatorProfile.kycStatus) || 'not_started'] || 'idle');
  paintKyc();
  // Trình duyệt quay về từ Didit: lấy kết quả mới nhất, rồi bỏ tham số khỏi URL.
  if (L.params.get('kyc') === 'return') {
    history.replaceState(null, '', location.pathname);
    if (kycEnabled) refreshKyc();
  }
  function validate2() {
    // Khi đã bật xác minh: phải bắt đầu, và không được ở trạng thái bị từ chối.
    if (!kycEnabled || kyc === 'ok' || kyc === 'pending') return true;
    kycErr.textContent = kyc === 'retry' ? t('Cần xác minh lại trước khi tiếp tục.') : t('Bắt đầu xác minh để tiếp tục.');
    return false;
  }

  /* ---------- bước 3: ảnh ---------- */
  var grid = $('[data-photo-grid]');
  var MIN = 1, MAX = 3;
  function validCount() { return photos.filter(function (p) { return p.q !== 'small'; }).length; }
  var Q = { good: 'Tốt', ok: 'Tạm được', small: 'Quá nhỏ' };
  function paintPhotos() {
    var n = validCount();
    $('#photo-count').textContent = t('{n}/{max} ảnh hợp lệ', { n: n, max: MAX });
    var bar = $('[data-photo-progress]');
    bar.setAttribute('aria-valuenow', Math.min(n, MIN));
    bar.firstElementChild.style.setProperty('--v', Math.min(1, n / MIN).toFixed(3));
    grid.innerHTML = photos.map(function (p) {
      return '<li class="photo q-' + p.q + '"><img src="' + p.url + '" alt="' + esc(t('Ảnh tham chiếu {n}', { n: photos.indexOf(p) + 1 })) + '">' +
        '<span class="photo-q">' + esc(t(Q[p.q])) + '</span>' +
        '<button class="icon-btn icon-btn--sm photo-x" type="button" data-rm="' + p.id + '" aria-label="' + esc(t('Xóa ảnh {n}', { n: photos.indexOf(p) + 1 })) + '">' + L.icon('x') + '</button></li>';
    }).join('');
    if (n >= MIN) $('#photo-err').textContent = '';
  }
  grid.addEventListener('click', function (e) {
    var b = e.target.closest('[data-rm]');
    if (!b) return;
    var p = photos.filter(function (x) { return x.id === b.getAttribute('data-rm'); })[0];
    if (p && p.url.indexOf('blob:') === 0) URL.revokeObjectURL(p.url);
    photos = photos.filter(function (x) { return x !== p; });
    paintPhotos();
  });
  function addFiles(files) {
    var list = Array.prototype.slice.call(files).filter(function (f) { return /^image\/(jpeg|png|webp)$/.test(f.type); });
    if (list.length < files.length) L.toast('Chỉ nhận ảnh JPG, PNG hoặc WebP.', { kind: 'error' });
    var room = MAX - photos.length;
    if (list.length > room) L.toast('Chỉ thêm được {n} ảnh nữa (tối đa {max}).', { kind: 'error', vars: { n: Math.max(0, room), max: MAX } });
    list.slice(0, Math.max(0, room)).forEach(function (f) {
      var url = URL.createObjectURL(f);
      var p = { id: 'p' + Math.random().toString(36).slice(2, 8), url: url, q: 'ok', name: f.name, file: f };
      photos.push(p);
      var img = new Image();
      img.onload = function () {
        var s = Math.min(img.naturalWidth, img.naturalHeight);
        p.q = s >= 1024 ? 'good' : s >= 600 ? 'ok' : 'small';
        paintPhotos();
      };
      img.src = url;
    });
    paintPhotos();
  }
  var drop = $('[data-photo-drop]');
  ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('is-over'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function () { drop.classList.remove('is-over'); }); });
  drop.addEventListener('drop', function (e) { e.preventDefault(); addFiles(e.dataTransfer.files); });
  $('#photos').addEventListener('change', function () { addFiles(this.files); this.value = ''; });
  paintPhotos();
  function validate3() {
    var n = validCount();
    if (n >= MIN || (!photos.length && LD.photos >= MIN)) return true;
    $('#photo-err').textContent = t('Tải lên ít nhất 1 ảnh hợp lệ để tiếp tục.');
    return false;
  }

  /* ---------- bước 4: điều khoản ---------- */
  function mountTerms() {
    if (termsApi) return;
    var r = window.TermsForm.marketRange(['beauty', 'fashion']) || [30, 60];
    var r2 = window.TermsForm.marketRange(['beauty', 'fashion']) ? r : [1, 5];
    var v = draft.terms || { price: Math.round((r2[0] + r2[1]) / 2 * 10) / 10, categories: ['fashion', 'beauty'], channels: ['social', 'web'], maxRenders: 10, maxDays: 60, note: '' };
    termsApi = window.TermsForm.render($('#ob-terms'), v, { compact: true, idPrefix: 'ob' });
  }

  /* ---------- điều hướng ---------- */
  var titles = ['Thông tin', 'Xác minh', 'Ảnh tham chiếu', 'Điều khoản'];
  function go(n, focus) {
    step = n;
    $$('[data-ob]').forEach(function (s) { var k = s.getAttribute('data-ob'); s.hidden = k !== String(n); });
    $$('[data-stepper] .step').forEach(function (s, i) {
      s.classList.toggle('is-done', i + 1 < n);
      s.classList.toggle('is-current', i + 1 === n);
      if (i + 1 === n) s.setAttribute('aria-current', 'step'); else s.removeAttribute('aria-current');
    });
    $('[data-step-count]').textContent = t('Bước {n}/4 · {s}', { n: n, s: t(titles[n - 1]) });
    $('[data-prev]').hidden = n === 1;
    $('[data-next-label]').textContent = n === 4 ? t('Hoàn tất') : t('Tiếp tục');
    if (n === 4) mountTerms();
    if (focus) {
      var h = $('[data-ob="' + n + '"] h1, [data-ob="' + n + '"] h2');
      h.setAttribute('tabindex', '-1');
      h.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }
  $('[data-prev]').addEventListener('click', function () { if (step > 1) { go(step - 1, true); save(true); } });
  $('#ob-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var ok = [null, validate1, validate2, validate3, function () { return termsApi.validate(); }][step]();
    if (!ok) return;
    if (step < 4) { go(step + 1, true); save(true); return; }
    finish();
  });

  // ảnh tham chiếu được thu về JPEG ≤ 2048 px trước khi tải lên (máy chủ nhận tối đa 3 MB mỗi ảnh)
  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var k = Math.min(1, 2048 / Math.max(img.naturalWidth, img.naturalHeight));
        if (k === 1 && file.size <= 2.8 * 1024 * 1024) { URL.revokeObjectURL(url); resolve(file); return; }
        var c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { if (b) resolve(b); else reject(new Error(t('Không đọc được ảnh.'))); }, 'image/jpeg', 0.9);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error(t('Không đọc được ảnh.'))); };
      img.src = url;
    });
  }
  function uploadPhotos() {
    var list = photos.filter(function (p) { return p.file && p.q !== 'small'; });
    if (!list.length) return Promise.resolve();
    // thay toàn bộ ảnh cũ bằng bộ ảnh mới
    var start = LD.photos ? L.api('DELETE', '/api/profile/creator/photos') : Promise.resolve();
    return list.reduce(function (chain, p) {
      return chain.then(function () { return shrink(p.file); }).then(function (blob) {
        return L.api('POST', '/api/profile/creator/photos?name=' + encodeURIComponent(p.name || 'photo'), blob);
      });
    }, start);
  }

  function finish() {
    var btn = $('[data-next]');
    L.btnLoading(btn, true);
    var tv = termsApi.get();
    var prevVersion = existing && existing.terms ? Number(existing.terms.termsVersion || 1) : 0;
    L.api('PUT', '/api/profile/creator', {
      handle: handle.value.trim(),
      displayName: name.value.trim(),
      country: country.value,
      bio: bio.value.trim(),
      avatar: draft.avatar && draft.avatar.indexOf('data:') === 0 ? draft.avatar : '',
      terms: Object.assign({}, tv, { termsVersion: prevVersion ? prevVersion + 1 : 1 })
    }).then(function (res) {
      LD.me.creator = res.profile.handle;
      return uploadPhotos().then(function () { return res; }, function (er) {
        L.toast(t('Đã lưu hồ sơ, nhưng chưa tải được ảnh: {e}', { e: er.message }), { kind: 'error', duration: 7000 });
        return res;
      });
    }).then(function (res) {
      try { localStorage.removeItem(KEY); } catch (e) {}
      $('#ob-form').hidden = true;
      $('[data-stepper]').hidden = true;
      $('[data-step-count]').textContent = t('Hoàn tất');
      var done = $('[data-ob="done"]');
      done.hidden = false;
      $('[data-done-profile]').href = L.url('c/index.html?h=' + res.profile.handle);
      // nạp hiệu ứng gợn sóng của trang chủ cho màn hình chúc mừng
      var s = document.createElement('script');
      s.src = L.url('ripple.js');
      document.body.appendChild(s);
      L.initMagnetic(done);
      $('#done-title').focus();
    }, function (error) {
      L.btnLoading(btn, false);
      if (error.status === 409) { go(1, true); err('handle-err', error.message, handle); }
      L.toast(error.message || t('Không lưu được hồ sơ creator.'), { kind: 'error' });
    });
  }

  go(step, false);
})();
