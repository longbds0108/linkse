/* B14.1 — Cài đặt tài khoản */
(function () {
  'use strict';
  var L = window.L, LD = window.LD, $ = L.$, $$ = L.$$, t = L.t, esc = L.esc, fmt = L.fmt;
  var isCreator = L.role === 'creator';
  var me = LD.creator(LD.me.creator);
  var brand = LD.brands[LD.me.brand];
  $('[data-role-label]').textContent = t(isCreator ? 'Creator' : 'Nhãn hàng');

  // mở đúng tab theo ?tab=
  var want = L.params.get('tab');
  if (want) { var tb = $('#t-' + want); if (tb) tb.click(); }

  /* ---------- hồ sơ ---------- */
  var pf = $('#profile-form');
  function paintProfile() {
    L.html(pf, isCreator ?
      '<div class="ob-avatar">' + L.ava(me.name, 'xl', false, me.avatar) + '<div class="stack" style="--gap:6px"><p class="li-title" translate="no">' + esc(me.name) + '</p><p class="hint">@' + esc(me.handle) + '</p></div></div>' +
      '<div class="grid grid-2" style="gap:22px">' +
        '<div class="fld"><label for="s-name">Tên hiển thị</label><input class="input" id="s-name" value="' + esc(me.name) + '" maxlength="40"><p class="err" id="s-name-err"></p></div>' +
        '<div class="fld"><label for="s-email">Email</label><input class="input" id="s-email" type="email" value="' + esc(LD.me.email) + '"><p class="err" id="s-email-err"></p></div>' +
        '<div class="fld"><label for="s-country">Quốc gia</label><select class="select" id="s-country">' + Object.keys(LD.countries).map(function (k) { return '<option value="' + k + '"' + (k === me.country ? ' selected' : '') + '>' + esc(LD.countries[k]) + '</option>'; }).join('') + '</select></div>' +
        '<div class="fld"><span class="label">Đường dẫn hồ sơ</span><p class="hint" style="padding-top:12px" translate="no">likeness/c/' + esc(me.handle) + '</p></div>' +
      '</div>' +
      '<div class="fld"><label for="s-bio">Mô tả ngắn</label><textarea class="textarea" id="s-bio" maxlength="160" rows="3">' + esc(t(me.bio)) + '</textarea></div>'
      :
      '<div class="ob-avatar">' + L.ava(brand.name, 'xl', true) + '<div class="stack" style="--gap:6px"><p class="li-title" translate="no">' + esc(brand.name) + '</p><p class="verified">' + L.icon(LD.databaseEnabled ? 'info' : 'shield') + '<span>' + esc(t(LD.databaseEnabled ? 'Doanh nghiệp chưa xác minh' : 'Doanh nghiệp đã xác minh')) + '</span></p></div></div>' +
      '<div class="grid grid-2" style="gap:22px">' +
        '<div class="fld"><label for="s-name">Tên người liên hệ</label><input class="input" id="s-name" value="' + esc(LD.me.brandUser) + '" maxlength="40"><p class="err" id="s-name-err"></p></div>' +
        '<div class="fld"><label for="s-email">Email công việc</label><input class="input" id="s-email" type="email" value="' + esc(LD.me.brandEmail) + '"><p class="err" id="s-email-err"></p></div>' +
        '<div class="fld"><span class="label">Tên doanh nghiệp</span><p class="hint" style="padding-top:12px">Đổi tên doanh nghiệp cần xác minh lại. Liên hệ hỗ trợ.</p></div>' +
      '</div>');
    var actions = document.createElement('div');
    actions.className = 'tf-actions';
    actions.innerHTML = '<p class="hint" data-pf-state aria-live="polite"></p><button class="btn btn-primary" type="submit"><span class="btn-label">' + esc(t('Lưu thay đổi')) + '</span><span class="btn-spinner" aria-hidden="true"></span></button>';
    pf.appendChild(actions);
    if (LD.databaseEnabled) {
      $('#s-email').readOnly = true;
      if (!isCreator) {
        $('#s-name').readOnly = true;
        pf.querySelector('[type="submit"]').disabled = true;
        $('[data-pf-state]').textContent = t('Thông tin doanh nghiệp được lưu trong hồ sơ; chỉnh sửa sẽ mở sau.');
      }
    }
  }
  L.region(pf, { skeleton: 'detail', load: function () { return 1; }, render: function () { paintProfile(); } });
  pf.addEventListener('submit', function (e) {
    e.preventDefault();
    var n = $('#s-name'), m = $('#s-email');
    var ok = true;
    $('#s-name-err').textContent = n.value.trim().length < 2 ? t('Nhập ít nhất 2 ký tự.') : '';
    $('#s-email-err').textContent = !m.checkValidity() || !m.value ? t('Nhập email hợp lệ.') : '';
    if ($('#s-name-err').textContent || $('#s-email-err').textContent) ok = false;
    if (!ok) return;
    var btn = pf.querySelector('[type=submit]');
    L.btnLoading(btn, true);
    $('[data-pf-state]').textContent = t('Đang lưu…');
    setTimeout(async function () {
      L.btnLoading(btn, false);
      if (LD.databaseEnabled && isCreator) {
        try {
          var response = await fetch('/api/profile/creator', {
            method: 'PUT', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              handle: me.handle,
              displayName: n.value.trim(),
              country: $('#s-country').value,
              bio: $('#s-bio').value.trim(),
              terms: {
                price: me.price, categories: me.categories, channels: me.channels,
                maxRenders: me.maxRenders, maxDays: me.maxDays, note: me.note, termsVersion: me.termsVersion
              }
            })
          });
          var result = await response.json();
          if (!response.ok) throw new Error(result.error || 'Không lưu được hồ sơ.');
          Object.assign(me, { name: n.value.trim(), country: $('#s-country').value, bio: $('#s-bio').value.trim() });
        } catch (error) {
          $('[data-pf-state]').textContent = error.message || t('Không lưu được hồ sơ.');
          return;
        }
      } else if (!LD.databaseEnabled && isCreator) {
        L.setDemo('profile', { name: n.value.trim(), country: $('#s-country').value, bio: $('#s-bio').value.trim() });
      }
      $('[data-pf-state]').textContent = t('Đã lưu lúc {time}', { time: fmt.time(Date.now()) });
      L.toast('Đã lưu hồ sơ');
    }, 800);
  });

  /* ---------- bảo mật ---------- */
  var sessions = [
    { id: 's1', device: 'MacBook · Chrome', place: 'TP. Hồ Chí Minh', at: Date.now(), current: true },
    { id: 's2', device: 'iPhone · Safari', place: 'TP. Hồ Chí Minh', at: LD.NOW - 3 * LD.H },
    { id: 's3', device: 'Windows · Edge', place: 'Hà Nội', at: LD.NOW - 6 * LD.D }
  ];
  function paintSessions() {
    L.html($('#sessions'), sessions.map(function (s) {
      return '<li><span class="feed-dot">' + L.icon(s.device.indexOf('iPhone') > -1 ? 'user' : 'globe') + '</span><span class="li-main"><span class="li-title">' + esc(s.device) + (s.current ? ' · <span class="verified">' + esc(t('Thiết bị này')) + '</span>' : '') + '</span><span class="li-sub">' + esc(t(s.place)) + ' · ' + esc(s.current ? t('Đang hoạt động') : fmt.rel(s.at)) + '</span></span>' +
        (s.current ? '' : '<button class="btn btn-ghost btn-sm" type="button" data-signout="' + s.id + '">' + esc(t('Đăng xuất')) + '</button>') + '</li>';
    }).join(''));
  }
  paintSessions();
  $('#sessions').addEventListener('click', function (e) {
    var b = e.target.closest('[data-signout]');
    if (!b) return;
    var s = sessions.filter(function (x) { return x.id === b.getAttribute('data-signout'); })[0];
    L.confirm({ title: 'Đăng xuất {d}?', vars: { d: s.device }, items: ['Thiết bị này phải đăng nhập lại bằng email.', 'Không ảnh hưởng tới tiền hay giấy phép của bạn.'], confirmLabel: 'Đăng xuất thiết bị', onConfirm: function () { return L.wait(500); } })
      .then(function (ok) { if (!ok) return; sessions = sessions.filter(function (x) { return x !== s; }); paintSessions(); L.toast('Đã đăng xuất {d}', { vars: { d: s.device } }); });
  });
  var wallet = isCreator ? '0x71C7656EC7ab88b098defB751B7401B5f6d89A3e' : '0x3fA9b2C41d07E8f6a1B2c3D4e5F60718293a4B5c';
  $('[data-wallet]').textContent = wallet;
  $('[data-copy-wallet]').setAttribute('data-copy', wallet);

  /* ---------- thông báo ---------- */
  var events = isCreator
    ? [['Đề xuất giấy phép mới', 'Khi nhãn hàng muốn hợp tác.', true, true], ['Quảng cáo mới cần duyệt', 'Mỗi quảng cáo cần bạn đồng ý.', true, true], ['Đề xuất sắp hết hạn duyệt', 'Nhắc trước 12 giờ.', true, true], ['Nhận tiền', 'Khi quảng cáo hoàn tất.', true, false], ['Bản tin Likeness', 'Mẹo và cập nhật sản phẩm, mỗi tháng một lần.', false, false]]
    : [['Creator duyệt hoặc từ chối', 'Phản hồi cho giấy phép và quảng cáo.', true, true], ['Quảng cáo hoàn tất', 'File cuối sẵn sàng tải về.', true, false], ['Creator thu hồi giấy phép', 'Kèm số tiền được hoàn.', true, true], ['Agent gần hết hạn mức', 'Khi đã dùng 85% hạn mức.', true, true], ['Bản tin Likeness', 'Cập nhật sản phẩm, mỗi tháng một lần.', false, false]];
  L.html($('#notify'), events.map(function (ev, i) {
    return '<div class="switch-row notify-row"><div><strong>' + esc(ev[0]) + '</strong><small>' + esc(ev[1]) + '</small></div>' +
      '<button class="switch switch--sm" type="button" role="switch" data-toggle aria-checked="' + ev[2] + '" aria-label="' + esc(t('Email: {e}', { e: t(ev[0]) })) + '"><span class="switch-knob" aria-hidden="true"></span></button>' +
      '<button class="switch switch--sm" type="button" role="switch" data-toggle aria-checked="' + ev[3] + '" aria-label="' + esc(t('Điện thoại: {e}', { e: t(ev[0]) })) + '"><span class="switch-knob" aria-hidden="true"></span></button></div>';
  }).join(''));
  $('#notify').addEventListener('toggle', function () { L.toast('Đã lưu cài đặt thông báo'); });

  /* ---------- dữ liệu ---------- */
  if (!isCreator) $$('[data-creator-only]').forEach(function (el) { el.hidden = true; });
  $('[data-export]').addEventListener('click', function () {
    var btn = this;
    L.btnLoading(btn, true);
    setTimeout(function () {
      L.btnLoading(btn, false);
      var data = isCreator
        ? { profile: me, licenses: LD.licenses.filter(function (l) { return l.creator === me.handle; }), earnings: LD.earningsOf(me.handle), withdrawals: LD.withdrawals }
        : { brand: brand, licenses: LD.licenses.filter(function (l) { return l.brand === brand.id; }), agents: LD.agents };
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'likeness-du-lieu.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      L.toast('Đã tải dữ liệu của bạn');
    }, 1000);
  });
  var delPhotos = $('[data-del-photos]');
  if (delPhotos) delPhotos.addEventListener('click', function () {
    var active = LD.licenses.filter(function (l) { return l.creator === me.handle && l.status === 'active'; }).length;
    L.confirm({
      title: 'Xóa toàn bộ ảnh tham chiếu?', danger: true,
      items: ['Không thể tạo quảng cáo mới cho tới khi bạn tải ảnh mới.', ['{n} giấy phép đang hiệu lực sẽ tạm dừng; quảng cáo đang chờ bị hủy và tiền hoàn về nhãn hàng.', { n: active }], 'Quảng cáo đã hoàn tất và biên lai không bị ảnh hưởng.', 'Ảnh bị xóa vĩnh viễn khỏi máy chủ trong 24 giờ.'],
      confirmLabel: 'Xóa ảnh', onConfirm: function () { return L.wait(900); }
    }).then(function (ok) { if (ok) L.toast('Đã xóa ảnh tham chiếu'); });
  });
  $('[data-del-account]').addEventListener('click', function () {
    var word = t('XÓA');
    L.confirm({
      title: 'Xóa tài khoản vĩnh viễn?', danger: true,
      items: isCreator
        ? [['Số dư {m} cần được rút trước, nếu không sẽ được chuyển về ví của bạn.', { m: fmt.money(LD.creatorBalance(me.handle)) }], 'Mọi giấy phép đang hiệu lực bị thu hồi, quảng cáo đang chờ bị hủy.', 'Ảnh tham chiếu và dữ liệu cá nhân bị xóa trong 30 ngày.', 'Biên lai trên mạng Arc vẫn còn để kiểm chứng quảng cáo cũ.', 'Không thể hoàn tác.']
        : [['Số dư tự do {m} được chuyển về ví của bạn.', { m: fmt.money(LD.brandWallet.free) }], 'Mọi agent và API key ngừng hoạt động.', 'Giấy phép đang hiệu lực kết thúc, tiền đang giữ được hoàn lại.', 'Không thể hoàn tác.'],
      typed: word, confirmLabel: 'Xóa tài khoản', onConfirm: function () { return L.wait(1200); }
    }).then(function (ok) {
      if (!ok) return;
      L.toast('Đã gửi yêu cầu xóa tài khoản. Chúng tôi sẽ gửi email xác nhận.');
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
