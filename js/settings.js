/* B14.1 — Cài đặt tài khoản */
(function () {
  'use strict';
  var L = window.L, LD = window.LD, $ = L.$, $$ = L.$$, t = L.t, esc = L.esc, fmt = L.fmt;
  var isCreator = L.role === 'creator';
  var me = LD.me.creator ? LD.creator(LD.me.creator) : null;
  var brand = LD.me.brand ? LD.brands[LD.me.brand] : null;
  $('[data-role-label]').textContent = t(isCreator ? 'Creator' : 'Nhãn hàng');

  // mở đúng tab theo ?tab=
  var want = L.params.get('tab');
  if (want) { var tb = $('#t-' + want); if (tb) tb.click(); }

  /* ---------- hồ sơ ---------- */
  var INDUSTRIES = [['beauty', 'Mỹ phẩm và chăm sóc cá nhân'], ['fashion', 'Thời trang'], ['food', 'Thực phẩm'], ['beverage', 'Đồ uống'], ['tech', 'Công nghệ'], ['finance', 'Tài chính'], ['travel', 'Du lịch'], ['home', 'Nhà cửa và đời sống'], ['other', 'Khác']];
  var bp = LD.brandProfile || {};
  var pf = $('#profile-form');
  function paintProfile() {
    if (isCreator && !me) {
      L.html(pf, '<div class="empty"><p class="li-title">' + esc(t('Bạn chưa tạo hồ sơ creator.')) + '</p><a class="btn btn-primary btn-sm" href="/creator/onboarding.html">' + esc(t('Tạo hồ sơ')) + '</a></div>');
      return;
    }
    if (!isCreator && !brand) {
      L.html(pf, '<div class="empty"><p class="li-title">' + esc(t('Bạn chưa tạo hồ sơ nhãn hàng.')) + '</p><a class="btn btn-primary btn-sm" href="/brand/onboarding.html">' + esc(t('Tạo hồ sơ')) + '</a></div>');
      return;
    }
    L.html(pf, isCreator ?
      '<div class="ob-avatar">' + L.ava(me.name, 'xl', false, me.avatar) + '<div class="stack" style="--gap:6px"><p class="li-title" translate="no">' + esc(me.name) + '</p><p class="hint">@' + esc(me.handle) + '</p></div></div>' +
      '<div class="grid grid-2" style="gap:22px">' +
        '<div class="fld"><label for="s-name">Tên hiển thị</label><input class="input" id="s-name" value="' + esc(me.name) + '" maxlength="40"><p class="err" id="s-name-err"></p></div>' +
        '<div class="fld"><label for="s-email">Email</label><input class="input" id="s-email" type="email" value="' + esc(LD.me.email) + '" readonly><p class="hint">Email theo tài khoản Google, không đổi được ở đây.</p></div>' +
        '<div class="fld"><label for="s-country">Quốc gia</label><select class="select" id="s-country">' + Object.keys(LD.countries).map(function (k) { return '<option value="' + k + '"' + (k === me.country ? ' selected' : '') + '>' + esc(LD.countries[k]) + '</option>'; }).join('') + '</select></div>' +
        '<div class="fld"><span class="label">Đường dẫn hồ sơ</span><p class="hint" style="padding-top:12px" translate="no">' + 'likeness/c/' + esc(me.handle) + '</p></div>' +
      '</div>' +
      '<div class="fld"><label for="s-bio">Mô tả ngắn</label><textarea class="textarea" id="s-bio" maxlength="160" rows="3">' + esc(me.bio) + '</textarea></div>' +
      '<div class="switch-row"><div><strong>' + esc(t('Hiện hồ sơ cho nhãn hàng')) + '</strong><small>' + esc(t('Tắt để ngừng nhận đề xuất mới. Giấy phép đang có không bị ảnh hưởng.')) + '</small></div>' +
        '<button class="switch switch--sm" type="button" role="switch" id="s-public" data-toggle aria-checked="' + (me.isPublic !== false) + '" aria-label="' + esc(t('Hiện hồ sơ cho nhãn hàng')) + '"><span class="switch-knob" aria-hidden="true"></span></button></div>'
      :
      '<div class="ob-avatar">' + L.ava(brand.name, 'xl', true) + '<div class="stack" style="--gap:6px"><p class="li-title" translate="no">' + esc(brand.name) + '</p><p class="verified">' + L.icon('info') + '<span>' + esc(t('Doanh nghiệp chưa xác minh')) + '</span></p></div></div>' +
      '<div class="grid grid-2" style="gap:22px">' +
        '<div class="fld"><label for="s-bname">Tên doanh nghiệp</label><input class="input" id="s-bname" value="' + esc(brand.name) + '" maxlength="120"><p class="err" id="s-name-err"></p></div>' +
        '<div class="fld"><label for="s-industry">Ngành hàng</label><select class="select" id="s-industry">' + INDUSTRIES.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === (bp.industry || brand.category) ? ' selected' : '') + '>' + esc(t(o[1])) + '</option>'; }).join('') + '</select></div>' +
        '<div class="fld"><label for="s-web">Website</label><input class="input" id="s-web" type="url" placeholder="https://" value="' + esc(bp.website || brand.website || '') + '"><p class="err" id="s-web-err"></p></div>' +
        '<div class="fld"><label for="s-email">Email công việc</label><input class="input" id="s-email" type="email" value="' + esc(LD.me.brandEmail) + '" readonly><p class="hint">Email theo tài khoản Google, không đổi được ở đây.</p></div>' +
      '</div>');
    var actions = document.createElement('div');
    actions.className = 'tf-actions';
    actions.innerHTML = '<p class="hint" data-pf-state aria-live="polite"></p><button class="btn btn-primary" type="submit"><span class="btn-label">' + esc(t('Lưu thay đổi')) + '</span><span class="btn-spinner" aria-hidden="true"></span></button>';
    pf.appendChild(actions);
  }
  L.region(pf, { skeleton: 'detail', load: function () { return 1; }, render: function () { paintProfile(); } });
  pf.addEventListener('submit', function (e) {
    e.preventDefault();
    var state = $('[data-pf-state]'), btn = pf.querySelector('[type=submit]');
    if (!btn) return;
    var body, path;
    if (isCreator) {
      var n = $('#s-name');
      $('#s-name-err').textContent = n.value.trim().length < 2 ? t('Nhập ít nhất 2 ký tự.') : '';
      if ($('#s-name-err').textContent) return;
      path = '/api/profile/creator';
      body = {
        handle: me.handle, displayName: n.value.trim(), country: $('#s-country').value, bio: $('#s-bio').value.trim(),
        isPublic: $('#s-public').getAttribute('aria-checked') === 'true',
        terms: { price: me.price, categories: me.categories, channels: me.channels, maxRenders: me.maxRenders, maxDays: me.maxDays, note: me.note, termsVersion: me.termsVersion }
      };
    } else {
      var bn = $('#s-bname'), web = $('#s-web');
      $('#s-name-err').textContent = bn.value.trim().length < 2 ? t('Nhập ít nhất 2 ký tự.') : '';
      $('#s-web-err').textContent = web.value.trim() && !/^https:\/\/\S{3,200}$/i.test(web.value.trim()) ? t('Website cần bắt đầu bằng https://') : '';
      if ($('#s-name-err').textContent || $('#s-web-err').textContent) return;
      path = '/api/profile/brand';
      body = { name: bn.value.trim(), industry: $('#s-industry').value, website: web.value.trim() };
    }
    L.btnLoading(btn, true);
    state.textContent = t('Đang lưu…');
    L.api('PUT', path, body).then(function () {
      if (isCreator) Object.assign(me, { name: body.displayName, country: body.country, bio: body.bio, isPublic: body.isPublic });
      else Object.assign(brand, { name: body.name, category: body.industry, website: body.website });
      state.textContent = t('Đã lưu lúc {time}', { time: fmt.time(Date.now()) });
      L.toast('Đã lưu hồ sơ');
    }).catch(function (err) {
      state.textContent = err.message || t('Không lưu được hồ sơ.');
    }).then(function () { L.btnLoading(btn, false); });
  });

  /* ---------- bảo mật ---------- */
  function deviceOf(ua) {
    ua = ua || '';
    var os = /iPhone|iPad/.test(ua) ? (/iPad/.test(ua) ? 'iPad' : 'iPhone') : /Android/.test(ua) ? 'Android' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
    var br = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
    return [os, br].filter(Boolean).join(' · ') || t('Thiết bị không xác định');
  }
  var sessions = [];
  function paintSessions() {
    L.html($('#sessions'), sessions.length ? sessions.map(function (s) {
      var mobile = /iPhone|Android|iPad/.test(s.ua || '');
      return '<li><span class="feed-dot">' + L.icon(mobile ? 'user' : 'globe') + '</span><span class="li-main"><span class="li-title">' + esc(deviceOf(s.ua)) + (s.current ? ' · <span class="verified">' + esc(t('Thiết bị này')) + '</span>' : '') + '</span><span class="li-sub">' + esc(s.current ? t('Đang hoạt động') : (s.at ? t('Đăng nhập {when}', { when: fmt.rel(s.at) }) : t('Chưa rõ thời gian'))) + '</span></span>' +
        (s.current ? '' : '<button class="btn btn-ghost btn-sm" type="button" data-signout="' + esc(s.id) + '">' + esc(t('Đăng xuất')) + '</button>') + '</li>';
    }).join('') : '<li><span class="li-main"><span class="li-sub">' + esc(t('Không có phiên đăng nhập nào khác.')) + '</span></span></li>');
  }
  L.region($('#sessions'), {
    skeleton: 'list',
    load: function () { return L.api('GET', '/api/account/sessions').then(function (r) { sessions = r.sessions || []; return sessions; }); },
    render: paintSessions
  });
  $('#sessions').addEventListener('click', function (e) {
    var b = e.target.closest('[data-signout]');
    if (!b) return;
    var s = sessions.filter(function (x) { return x.id === b.getAttribute('data-signout'); })[0];
    if (!s) return;
    var name = deviceOf(s.ua);
    L.confirm({ title: 'Đăng xuất {d}?', vars: { d: name }, items: ['Thiết bị đó phải đăng nhập lại bằng Google.', 'Không ảnh hưởng tới tiền hay giấy phép của bạn.'], confirmLabel: 'Đăng xuất thiết bị', onConfirm: function () { return L.api('DELETE', '/api/account/sessions/' + encodeURIComponent(s.id)); } })
      .then(function (ok) { if (!ok) return; sessions = sessions.filter(function (x) { return x !== s; }); paintSessions(); L.toast('Đã đăng xuất {d}', { vars: { d: name } }); });
  });
  var W = isCreator ? LD.creatorWallet : LD.brandWallet;
  var wallet = W.address;
  var card = $('[data-wallet-card]');
  $('[data-wallet-bal]').textContent = W.usdc == null ? '—' : fmt.usdc(W.usdc);
  var statusEl = $('[data-wallet-status]');
  if (wallet) {
    $('[data-wallet]').textContent = wallet;
    $('[data-copy-wallet]').setAttribute('data-copy', wallet);
    $('[data-wallet-link]').href = LD.addressUrl(wallet);
    $('[data-wallet-status] span:last-child').textContent = t('Đã kết nối');
    // Mã QR tạo ngay trên trình duyệt (không gửi địa chỉ ví ra dịch vụ ngoài)
    if (window.QRCode) {
      window.QRCode.toString(wallet, { type: 'svg', margin: 1, color: { dark: '#111113', light: '#ffffff' } }, function (err, svg) {
        if (err || !svg) return;
        $('[data-wallet-qr-img]').innerHTML = svg;
        $('[data-wallet-qr-img] svg').setAttribute('focusable', 'false');
        $('[data-wallet-qr]').hidden = false;
      });
    }
  } else {
    card.classList.add('is-empty');
    statusEl.classList.add('is-off');
    $('[data-wallet-status] span:last-child').textContent = t('Chưa kết nối');
    $('[data-wallet]').textContent = t('Chưa có địa chỉ ví');
    $('[data-copy-wallet]').hidden = true;
    $('[data-wallet-link]').hidden = true;
    var cta = $('[data-wallet-cta]');
    cta.href = L.url(isCreator ? 'creator/earnings.html' : 'brand/onboarding.html');
    cta.hidden = false;
  }

  /* ---------- thông báo ---------- */
  var events = isCreator
    ? [['license_new', 'Đề xuất giấy phép mới', 'Khi nhãn hàng muốn hợp tác.'], ['ad_new', 'Quảng cáo mới cần duyệt', 'Mỗi quảng cáo cần bạn đồng ý.'], ['review_due', 'Đề xuất sắp hết hạn duyệt', 'Nhắc trước 12 giờ.'], ['paid', 'Nhận tiền', 'Khi quảng cáo hoàn tất.'], ['newsletter', 'Bản tin Likeness', 'Mẹo và cập nhật sản phẩm, mỗi tháng một lần.']]
    : [['decision', 'Creator duyệt hoặc từ chối', 'Phản hồi cho giấy phép và quảng cáo.'], ['ad_done', 'Quảng cáo hoàn tất', 'File cuối sẵn sàng tải về.'], ['revoked', 'Creator thu hồi giấy phép', 'Kèm số tiền được hoàn.'], ['agent_limit', 'Agent gần hết hạn mức', 'Khi đã dùng 85% hạn mức.'], ['newsletter', 'Bản tin Likeness', 'Cập nhật sản phẩm, mỗi tháng một lần.']];
  var prefs = Object.assign({}, LD.notifyPrefs || {});
  function pref(key, def) { return Object.prototype.hasOwnProperty.call(prefs, key) ? prefs[key] : def; }
  L.html($('#notify'), events.map(function (ev) {
    var isNews = ev[0] === 'newsletter';
    return '<div class="switch-row notify-row"><div><strong>' + esc(ev[1]) + '</strong><small>' + esc(ev[2]) + '</small></div>' +
      '<button class="switch switch--sm" type="button" role="switch" data-toggle data-pref="' + ev[0] + '.email" aria-checked="' + pref(ev[0] + '.email', !isNews) + '" aria-label="' + esc(t('Email: {e}', { e: t(ev[1]) })) + '"><span class="switch-knob" aria-hidden="true"></span></button>' +
      '<button class="switch switch--sm" type="button" role="switch" data-toggle data-pref="' + ev[0] + '.app" aria-checked="' + pref(ev[0] + '.app', !isNews) + '" aria-label="' + esc(t('Trong ứng dụng: {e}', { e: t(ev[1]) })) + '"><span class="switch-knob" aria-hidden="true"></span></button></div>';
  }).join(''));
  var prefTimer = null;
  $('#notify').addEventListener('toggle', function (e) {
    var sw = e.target.closest('[data-pref]');
    if (!sw) return;
    prefs[sw.getAttribute('data-pref')] = sw.getAttribute('aria-checked') === 'true';
    clearTimeout(prefTimer);
    prefTimer = setTimeout(function () {
      L.api('PUT', '/api/account/notify-prefs', { prefs: prefs })
        .then(function () { L.toast('Đã lưu cài đặt thông báo'); })
        .catch(function (err) { L.toast(err.message || 'Không lưu được cài đặt thông báo.', { kind: 'error' }); });
    }, 400);
  });

  /* ---------- dữ liệu ---------- */
  if (!isCreator) $$('[data-creator-only]').forEach(function (el) { el.hidden = true; });
  $('[data-export]').addEventListener('click', function () {
    var btn = this;
    L.btnLoading(btn, true);
    L.api('GET', '/api/account/export').then(function (data) {
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'likeness-du-lieu.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      L.toast('Đã tải dữ liệu của bạn');
    }).catch(function (err) {
      L.toast(err.message || 'Không tải được dữ liệu.', { kind: 'error' });
    }).then(function () { L.btnLoading(btn, false); });
  });
  var delPhotos = $('[data-del-photos]');
  if (delPhotos) {
    if (isCreator && !LD.photos) { delPhotos.disabled = true; delPhotos.title = t('Bạn chưa có ảnh tham chiếu.'); }
    delPhotos.addEventListener('click', function () {
      var active = me ? LD.licenses.filter(function (l) { return l.creator === me.handle && l.status === 'active'; }).length : 0;
      L.confirm({
        title: 'Xóa toàn bộ ảnh tham chiếu?', danger: true,
        items: [['Bạn đang có {n} ảnh tham chiếu.', { n: LD.photos || 0 }], 'Nhãn hàng không thể làm quảng cáo mới từ ảnh của bạn cho tới khi bạn tải ảnh mới.', ['{n} giấy phép đang hiệu lực vẫn giữ nguyên; bạn có thể thu hồi riêng từng giấy phép.', { n: active }], 'Quảng cáo đã hoàn tất và biên lai không bị ảnh hưởng.', 'Ảnh bị xóa ngay khỏi máy chủ.'],
        confirmLabel: 'Xóa ảnh', onConfirm: function () { return L.api('DELETE', '/api/profile/creator/photos'); }
      }).then(function (ok) {
        if (!ok) return;
        LD.photos = 0; delPhotos.disabled = true;
        L.toast('Đã xóa ảnh tham chiếu');
      });
    });
  }
  $('[data-del-account]').addEventListener('click', function () {
    var word = t('XÓA');
    var bal = isCreator ? LD.creatorBalance() : null;
    L.confirm({
      title: 'Xóa tài khoản vĩnh viễn?', danger: true,
      items: isCreator
        ? [bal ? ['Ví nhận tiền còn {m}. Hãy rút về tài khoản khác trước khi xóa.', { m: fmt.money(bal) }] : 'Ví nhận tiền của bạn không còn tiền.', 'Cần thu hồi hoặc chờ hết hạn mọi giấy phép đang hiệu lực.', 'Hồ sơ, ảnh tham chiếu và dữ liệu cá nhân bị xóa ngay.', 'Biên lai trên mạng Arc vẫn còn để kiểm chứng quảng cáo cũ.', 'Không thể hoàn tác.']
        : [['Cần rút hết tiền khỏi ví escrow trước (hiện có {m}).', { m: fmt.money(LD.brandWallet.free + (LD.brandWallet.locked || 0)) }], 'Mọi agent và API key ngừng hoạt động.', 'Cần kết thúc mọi giấy phép đang hiệu lực.', 'Không thể hoàn tác.'],
      typed: word, confirmLabel: 'Xóa tài khoản', onConfirm: function () { return L.api('DELETE', '/api/account'); }
    }).then(function (ok) {
      if (!ok) return;
      try { sessionStorage.clear(); } catch (e) {}
      location.href = '/index.html';
    });
  });

  /* ---------- ngôn ngữ ---------- */
  $$('input[name=lang]').forEach(function (r) {
    r.checked = r.value === L.lang;
    r.addEventListener('change', function () {
      try { localStorage.setItem('likeness-lang', r.value); } catch (e) {}
      var u = new URL(location.href); u.searchParams.set('tab', 'lang'); u.searchParams.delete('lang');
      location.href = u.toString();
    });
  });
})();
