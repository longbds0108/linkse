/* B11 — Giấy phép và quảng cáo của nhãn hàng */
(function () {
  'use strict';
  var L = window.L, LD = window.LD, $ = L.$, $$ = L.$$, t = L.t, esc = L.esc, fmt = L.fmt;
  var brand = LD.brands[LD.me.brand];
  var lics = LD.licenses.filter(function (l) { return l.brand === brand.id; });
  var licIds = lics.map(function (l) { return l.id; });
  var ads = LD.ads.filter(function (a) { return licIds.indexOf(a.license) > -1; });
  var view = 'table';
  var ORDER = ['pending', 'approved', 'rendering', 'done', 'rejected', 'cancelled'];
  var NAMES = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rendering: 'Đang render', done: 'Hoàn tất', rejected: 'Bị từ chối', cancelled: 'Đã hủy' };

  /* ---------- thông báo thu hồi ---------- */
  var DISMISS = 'likeness-dismissed';
  var dismissed = (function () { try { return JSON.parse(localStorage.getItem(DISMISS)) || []; } catch (e) { return []; } })();
  function paintNotices() {
    var recent = lics.filter(function (l) { return l.status === 'revoked' && LD.NOW - l.revokedAt < 14 * LD.D && dismissed.indexOf(l.id) < 0; });
    L.html($('#notices'), recent.map(function (l) {
      var cr = creatorOf(l);
      var cancelled = ads.filter(function (a) { return a.license === l.id && a.status === 'cancelled'; });
      return '<div class="banner banner--danger" role="status"><span class="banner-ico">' + L.icon('x') + '</span><div><strong>' + esc(t('{c} đã thu hồi giấy phép {id}', { c: cr.name, id: l.id })) + '</strong>' +
        esc(t('Ngày {d}: {n} quảng cáo đang chờ bị hủy ({list}). {m} đã hoàn về số dư tự do. Quảng cáo đã hoàn tất trước đó vẫn được dùng theo thời hạn cũ.', { d: fmt.date(l.revokedAt), n: cancelled.length, list: cancelled.map(function (a) { return a.id; }).join(', ') || '—', m: fmt.money(l.refunded || 0) })) +
        '</div><button class="icon-btn icon-btn--sm" type="button" data-dismiss="' + l.id + '" aria-label="' + esc(t('Ẩn thông báo')) + '">' + L.icon('x') + '</button></div>';
    }).join(''));
  }
  $('#notices').addEventListener('click', function (e) {
    var b = e.target.closest('[data-dismiss]');
    if (!b) return;
    dismissed.push(b.getAttribute('data-dismiss'));
    try { localStorage.setItem(DISMISS, JSON.stringify(dismissed)); } catch (er) {}
    paintNotices();
  });
  if (L.state !== 'loading' && L.state !== 'error') paintNotices();
  function creatorOf(l) { return LD.creator(l.creator) || { name: l.creator || '—', avatar: '' }; }
  function inFlight(l) { return ads.filter(function (a) { return a.license === l.id && ['pending', 'approved', 'rendering'].indexOf(a.status) > -1; }).length; }
  function canSend(l) { return l.status === 'active' && l.expiresAt > Date.now() && l.used + inFlight(l) < l.renders; }

  /* ---------- giấy phép ---------- */
  var licRegion = {
    skeleton: 'list', n: 4,
    load: function () { return lics.slice().sort(function (a, b) { return ORDER_L(a) - ORDER_L(b) || b.proposedAt - a.proposedAt; }); },
    isEmpty: function (d) { return !d.length; },
    empty: { icon: 'receipt', title: 'Chưa có giấy phép', text: 'Tìm creator và gửi đề xuất giấy phép đầu tiên.', action: '<a class="btn btn-primary" href="creators.html"><span>Tìm creator</span></a>' },
    onEmpty: function () { $('[data-lic-count]').textContent = ''; },
    render: function (el, list) {
      $('[data-lic-count]').textContent = t('{n} giấy phép', { n: list.length });
      el.innerHTML = '<div class="table-wrap"><table class="table table--stack"><thead><tr><th>Creator</th><th>Giấy phép</th><th>Trạng thái</th><th class="r">Render</th><th class="r">Đang giữ</th><th class="r">Hết hạn</th><th class="r">Hành động</th></tr></thead><tbody>' +
        list.map(function (l) {
          var cr = creatorOf(l);
          var lockFail = l.status === 'pending' && l.chainError === 'InsufficientBalance';
          return '<tr><td data-label="Creator" class="td-head"><span class="row-flex" style="--gap:10px">' + L.ava(cr.name, 'sm', false, cr.avatar) + '<span class="cell-main" translate="no">' + esc(cr.name) + '</span></span></td>' +
            '<td data-label="Giấy phép"><span class="cell-main" translate="no">' + esc(l.id) + '</span><br><span class="cell-sub">' + esc(t(l.purpose)) + '</span></td>' +
            '<td data-label="Trạng thái">' + L.licBadge(l) + (l.status === 'pending' && !LD.isOverdue(l) ? '<br><span class="cell-sub">' + esc(fmt.left(LD.dueAt(l))) + '</span>' : '') +
              (lockFail ? '<br><span class="cell-sub" style="color:var(--warn)">' + esc(t('Creator đã muốn duyệt nhưng số dư tự do không đủ. Nạp thêm để creator duyệt lại.')) + '</span>' : '') + '</td>' +
            '<td data-label="Render" class="r num">' + l.used + ' / ' + l.renders + '</td>' +
            '<td data-label="Đang giữ" class="r num">' + fmt.usdc(LD.lockedOf(l)) + '</td>' +
            '<td data-label="Hết hạn" class="r num">' + (l.expiresAt ? fmt.date(l.revokedAt || l.expiresAt) : '—') + '</td>' +
            '<td data-label="Hành động" class="r nowrap">' + (canSend(l) ? '<button class="text-link" type="button" data-send="' + esc(l.id) + '" style="min-height:32px;border:0;background:none;cursor:pointer">' + esc(t('Gửi quảng cáo')) + '</button>' : lockFail ? '<a class="text-link" href="index.html#wallet">' + esc(t('Nạp tiền')) + '</a>' : '<span class="muted">—</span>') + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }
  };
  L.region($('#licenses'), licRegion);
  function ORDER_L(l) { return { pending: 0, active: 1, revoked: 2, expired: 3, rejected: 4 }[l.status]; }

  /* ---------- quảng cáo ---------- */
  var fCreator = $('#f-creator'), fStatus = $('#f-status');
  var seen = {};
  lics.forEach(function (l) { seen[l.creator] = 1; });
  Object.keys(seen).forEach(function (h) { var o = document.createElement('option'); o.value = h; o.textContent = (LD.creator(h) || { name: h }).name; o.setAttribute('translate', 'no'); fCreator.appendChild(o); });
  ORDER.forEach(function (s) { var o = document.createElement('option'); o.value = s; o.textContent = t(NAMES[s]); fStatus.appendChild(o); });

  function filtered() {
    return ads.filter(function (a) {
      var l = LD.license(a.license);
      if (fCreator.value && l.creator !== fCreator.value) return false;
      if (fStatus.value && L.adStatus(a) !== fStatus.value) return false;
      return true;
    }).sort(function (a, b) { return (b.renderedAt || b.approvedAt || b.createdAt) - (a.renderedAt || a.approvedAt || a.createdAt); });
  }
  function cost(a) {
    var l = LD.license(a.license);
    if (a.status === 'done') return fmt.usdc(a.gross || l.price);
    if (a.status === 'rejected' || L.adStatus(a) === 'cancelled') return '<span class="muted">0</span>';
    return '<span class="muted" title="' + esc(t('Đang giữ, chưa trả')) + '">' + fmt.usdc(l.price) + '</span>';
  }
  function tableView(list) {
    return '<div class="table-wrap"><table class="table table--stack"><thead><tr><th>Quảng cáo</th><th>Creator</th><th>Giấy phép</th><th>Trạng thái</th><th class="r">Chi phí (USDC)</th><th class="r">Ngày</th><th class="r">Hành động</th></tr></thead><tbody>' +
      list.map(function (a) {
        var l = LD.license(a.license), cr = creatorOf(l);
        return '<tr><td data-label="Quảng cáo" class="td-head"><button class="row-flex ad-open" type="button" data-ad="' + a.id + '" style="--gap:12px">' + L.adArt(a, { thumb: true }) + '<span class="li-main" style="text-align:left"><span class="cell-main">' + esc(a.id) + '</span><br><span class="cell-sub">' + esc(t(a.caption)) + '</span></span></button></td>' +
          '<td data-label="Creator"><span translate="no">' + esc(cr.name) + '</span></td>' +
          '<td data-label="Giấy phép" class="num" translate="no">' + esc(l.id) + '</td>' +
          '<td data-label="Trạng thái">' + L.adBadge(a) + '</td>' +
          '<td data-label="Chi phí (USDC)" class="r num">' + cost(a) + '</td>' +
          '<td data-label="Ngày" class="r num nowrap">' + fmt.date(a.renderedAt || a.approvedAt || a.createdAt) + '</td>' +
          '<td data-label="Hành động" class="r nowrap">' + (a.status === 'done'
            ? '<a class="icon-btn icon-btn--sm" href="' + esc(a.fileUrl) + '?download=1" download aria-label="' + esc(t('Tải file {id}', { id: a.id })) + '">' + L.icon('download') + '</a> <a class="icon-btn icon-btn--sm" href="' + L.url('verify.html?hash=' + a.fileHash) + '" aria-label="' + esc(t('Xem biên lai {id}', { id: a.id })) + '">' + L.icon('receipt') + '</a>'
            : '<button class="text-link" type="button" data-ad="' + a.id + '" style="min-height:32px">' + esc(t('Chi tiết')) + '</button>') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  function kanbanView(list) {
    var cols = fStatus.value ? [fStatus.value] : ORDER;
    return '<div class="kanban">' + cols.map(function (s) {
      var items = list.filter(function (a) { return L.adStatus(a) === s; });
      return '<section class="kan-col" aria-label="' + esc(t(NAMES[s])) + '"><div class="kan-head">' + L.badge('ad', s) + '<span class="micro num">' + items.length + '</span></div>' +
        (items.length ? items.map(function (a) {
          var l = LD.license(a.license), cr = creatorOf(l);
          return '<button class="kan-card" type="button" data-ad="' + a.id + '"><span class="row-flex" style="--gap:10px">' + L.adArt(a, { thumb: true }) + '<span class="li-main"><span class="li-title">' + esc(a.id) + '</span><span class="li-sub" translate="no">' + esc(cr.name) + '</span></span></span><span class="li-sub">' + esc(t(a.caption)) + '</span></button>';
        }).join('') : '<p class="hint" style="padding:4px">' + esc(t('Trống')) + '</p>') + '</section>';
    }).join('') + '</div>';
  }
  function paintAds(el) {
    var list = filtered();
    if (!list.length) {
      L.html(el, L.emptyState(ads.length ? { icon: 'search', title: 'Không có quảng cáo khớp bộ lọc', text: 'Thử chọn creator hoặc trạng thái khác.' } : { icon: 'film', title: 'Chưa có quảng cáo', text: 'Khi có giấy phép đang hiệu lực, bấm "Gửi quảng cáo" để tải file lên cho creator duyệt.' }));
      return;
    }
    L.html(el, view === 'table' ? tableView(list) : kanbanView(list));
  }
  var adsEl = $('#ads');
  L.region(adsEl, {
    skeleton: 'list', n: 6,
    load: function () { return ads; },
    isEmpty: function (d) { return !d.length; },
    empty: { icon: 'film', title: 'Chưa có quảng cáo', text: 'Khi có giấy phép đang hiệu lực, bấm "Gửi quảng cáo" để tải file lên cho creator duyệt.' },
    render: function (el) {
      paintAds(el);
      var id = L.params.get('ad');
      if (id) openAd(id);
    }
  });
  [fCreator, fStatus].forEach(function (s) { s.addEventListener('change', function () { paintAds(adsEl); }); });
  $$('[data-view]').forEach(function (b) {
    b.addEventListener('click', function () {
      view = b.getAttribute('data-view');
      $$('[data-view]').forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
      paintAds(adsEl);
    });
  });
  adsEl.addEventListener('click', function (e) {
    var o = e.target.closest('[data-ad]');
    if (o) openAd(o.getAttribute('data-ad'));
  });

  /* ---------- chi tiết quảng cáo ---------- */
  var dlg = $('#ad-dlg'), body = $('#ad-body');
  function openAd(id) {
    var a = LD.ad(id);
    if (!a || licIds.indexOf(a.license) < 0) return;
    var l = LD.license(a.license), cr = creatorOf(l);
    var done = a.status === 'done';
    var info = '';
    if (a.status === 'rejected') info = '<div class="banner banner--danger"><span class="banner-ico">' + L.icon('x') + '</span><div><strong>' + esc(t('Creator từ chối')) + '</strong>' + esc(t('Lý do: {r}. Tiền của lần này đã quay lại hạn mức.', { r: t(a.reason || '') })) + '</div></div>';
    if (a.status === 'cancelled') info = '<div class="banner banner--danger"><span class="banner-ico">' + L.icon('x') + '</span><div><strong>' + esc(t('Đã hủy do giấy phép bị thu hồi')) + '</strong>' + esc(t('Không tính tiền cho quảng cáo này.')) + '</div></div>';
    if (a.status === 'pending') info = '<div class="banner banner--warn"><span class="banner-ico">' + L.icon('clock') + '</span><div><strong>' + esc(t('Chờ creator duyệt')) + '</strong>' + esc(LD.isOverdue(a) ? t('Đề xuất đã hết hạn duyệt. Gửi lại nếu vẫn cần.') : t('Hạn duyệt: {d}.', { d: fmt.dateTime(LD.dueAt(a)) })) + '</div></div>';
    if (a.status === 'rendering') info = '<div class="banner banner--info"><span class="banner-ico">' + L.icon('refresh') + '</span><div><strong>' + esc(t('Đang ghi biên lai')) + '</strong>' + esc(t('Creator đã duyệt. Biên lai đang được ghi lên mạng Arc.')) + '</div></div>';
    if (a.status === 'approved') info = '<div class="banner banner--warn"><span class="banner-ico">' + L.icon('refresh') + '</span><div><strong>' + esc(t('Đã duyệt, chưa ghi được biên lai')) + '</strong>' + esc(t('Mạng Arc chưa nhận giao dịch ({e}). Thử ghi lại.', { e: a.chainError || '—' })) + '</div><button class="btn btn-soft btn--plain btn-sm" type="button" data-retry-settle><span class="btn-label">' + esc(t('Thử lại')) + '</span><span class="btn-spinner" aria-hidden="true"></span></button></div>';

    L.html(body,
      '<div class="dlg-head"><div><p class="micro">' + esc(t('Quảng cáo')) + ' · ' + esc(a.id) + '</p><h2 class="dlg-title" id="ad-title">' + esc(t(a.caption)) + '</h2></div><button class="icon-btn icon-btn--sm" type="button" data-close aria-label="Đóng">' + L.icon('x') + '</button></div>' +
      '<div class="grid grid-2 ad-detail">' +
        '<div>' + L.adArt(a, { label: done ? t('Bản cuối của quảng cáo') : t('File quảng cáo bạn đã gửi') }) + '</div>' +
        '<div class="stack" style="--gap:16px">' +
          '<div class="row-flex">' + L.adBadge(a) + '</div>' + info +
          '<dl class="kv">' +
            '<div><dt>' + esc(t('Creator')) + '</dt><dd translate="no">' + esc(cr.name) + '</dd></div>' +
            '<div><dt>' + esc(t('Giấy phép')) + '</dt><dd translate="no">' + esc(l.id) + '</dd></div>' +
            '<div><dt>' + esc(t('Kênh được phép')) + '</dt><dd>' + esc(L.chList(l.channels)) + '</dd></div>' +
            '<div><dt>' + esc(t('Quyền dùng đến')) + '</dt><dd>' + (l.expiresAt ? fmt.date(l.revokedAt || l.expiresAt) : '—') + '</dd></div>' +
            '<div><dt>' + esc(t('Định dạng')) + '</dt><dd>' + esc(a.format) + '</dd></div>' +
            (a.script ? '<div><dt>' + esc(t('Mô tả cảnh quay')) + '</dt><dd>' + esc(a.script) + '</dd></div>' : '') +
            '<div><dt>' + esc(t('Kênh phát')) + '</dt><dd>' + esc(L.chLabel(a.channel)) + '</dd></div>' +
            '<div><dt>' + esc(t('Chi phí')) + '</dt><dd class="num">' + (done ? fmt.money(a.gross || l.price) : a.status === 'rejected' || L.adStatus(a) === 'cancelled' ? fmt.money(0) : t('{m} (đang giữ)', { m: fmt.money(l.price) })) + '</dd></div>' +
          '</dl>' +
          (done ? '<div class="well stack" style="--gap:6px"><p class="micro">' + esc(t('Mã hash SHA-256')) + '</p><p class="hash">' + esc(a.fileHash) + '</p><a class="text-link" href="' + L.url('verify.html?hash=' + a.fileHash) + '">' + esc(t('Mở trang kiểm chứng')) + ' ' + L.icon('external') + '</a>' + (a.tx ? '<p class="micro" style="margin-top:8px">' + esc(t('Giao dịch trên Arc')) + '</p>' + L.txLink(a.tx) : '') + '</div>' : '') +
        '</div>' +
      '</div>' +
      '<div class="dlg-actions"><button class="btn btn-ghost" type="button" data-close>' + esc(t('Đóng')) + '</button>' +
        (done ? '<a class="btn btn-primary" href="' + esc(a.fileUrl) + '?download=1" download>' + L.icon('download', ' style="width:16px;height:16px"') + '<span>' + esc(t('Tải xuống')) + '</span></a>' : '') + '</div>');
    var rs = body.querySelector('[data-retry-settle]');
    if (rs) rs.addEventListener('click', function () {
      L.btnLoading(rs, true);
      L.api('POST', '/api/ads/' + encodeURIComponent(a.id) + '/settle').then(function (res) {
        L.patch('ads', a.id, res.ad);
        paintAds(adsEl); openAd(a.id);
        L.toast('Đã ghi biên lai cho {id}', { vars: { id: a.id } });
      }, function (er) { L.btnLoading(rs, false); L.toast(er.message, { kind: 'error' }); });
    });
    if (!dlg.open) L.openDialog(dlg);
  }

  /* ---------- gửi quảng cáo: tải file thật lên máy chủ ---------- */
  var up = $('#up-dlg'), upForm = $('#up-form'), upFile = $('#up-file'), upLic = $('#up-license'), upCh = $('#up-channel'), upFmt = $('#up-format');
  var MAX = 3.5 * 1024 * 1024, TYPES = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4'];
  var chosen = null, previewUrl = '';
  function sendable() { return lics.filter(canSend); }
  function paintNewBtn() {
    var b = $('[data-new-ad]');
    b.disabled = !sendable().length;
    b.title = b.disabled ? t('Cần một giấy phép đang hiệu lực còn lượt render.') : '';
  }
  paintNewBtn();
  function fillChannels() {
    var l = LD.license(upLic.value);
    upCh.innerHTML = l ? l.channels.map(function (c) { return '<option value="' + esc(c) + '">' + esc(L.chLabel(c)) + '</option>'; }).join('') : '';
    $('#up-license-hint').textContent = l ? t('Còn {n} lượt · mỗi lượt {m}', { n: l.renders - l.used - inFlight(l), m: fmt.money(l.price) }) : '';
  }
  function paintPreview() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = chosen ? URL.createObjectURL(chosen) : '';
    $('#up-preview').innerHTML = L.adArt(chosen ? { fileUrl: previewUrl, mime: chosen.type } : {}, { format: upFmt.value, label: t('File quảng cáo') });
  }
  function openUpload(licId) {
    var list = sendable();
    if (!list.length) { L.toast('Cần một giấy phép đang hiệu lực còn lượt render.', { kind: 'error' }); return; }
    upLic.innerHTML = list.map(function (l) { return '<option value="' + esc(l.id) + '">' + esc(l.id + ' · ' + creatorOf(l).name + ' · ' + t(l.purpose)) + '</option>'; }).join('');
    if (licId) upLic.value = licId;
    fillChannels();
    chosen = null; upFile.value = '';
    ['up-file-err', 'up-caption-err', 'up-license-err'].forEach(function (id) { $('#' + id).textContent = ''; });
    $('#up-status').textContent = '';
    paintPreview();
    L.openDialog(up);
  }
  $('[data-new-ad]').addEventListener('click', function () { openUpload(); });
  $('#licenses').addEventListener('click', function (e) { var b = e.target.closest('[data-send]'); if (b) openUpload(b.getAttribute('data-send')); });
  upLic.addEventListener('change', fillChannels);
  upFmt.addEventListener('change', paintPreview);
  upFile.addEventListener('change', function () {
    var f = upFile.files && upFile.files[0];
    var err = !f ? '' : TYPES.indexOf(f.type) < 0 ? t('Chỉ nhận ảnh JPG, PNG, WebP hoặc video MP4.') : f.size > MAX ? t('File quá lớn (tối đa 3,5 MB).') : '';
    $('#up-file-err').textContent = err;
    chosen = err ? null : f || null;
    paintPreview();
  });
  upForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var caption = $('#up-caption').value.trim();
    var ec = caption.length < 3 ? t('Lời quảng cáo cần 3–160 ký tự.') : '';
    $('#up-caption-err').textContent = ec;
    if (!chosen && !$('#up-file-err').textContent) $('#up-file-err').textContent = t('Chọn file quảng cáo.');
    if (ec || !chosen) return;
    var btn = upForm.querySelector('[type=submit]');
    L.btnLoading(btn, true);
    $('#up-status').textContent = t('Đang tải file lên…');
    var q = new URLSearchParams({ license: upLic.value, caption: caption, script: $('#up-script').value.trim(), channel: upCh.value, format: upFmt.value });
    L.api('POST', '/api/ads?' + q.toString(), chosen).then(function (res) {
      LD.ads.unshift(res.ad);
      ads.unshift(res.ad);
      L.btnLoading(btn, false);
      L.closeDialog(up);
      $('#up-caption').value = ''; $('#up-script').value = '';
      paintAds(adsEl); paintNewBtn();
      L.region($('#licenses'), licRegion);
      L.toast('Đã gửi {id}. Creator có 72 giờ để duyệt.', { vars: { id: res.ad.id } });
    }, function (er) {
      L.btnLoading(btn, false);
      $('#up-status').textContent = '';
      L.toast(er.message, { kind: 'error', duration: 6000 });
    });
  });
})();
