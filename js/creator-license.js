/* B6 — Chi tiết giấy phép (creator) */
(function () {
  'use strict';
  var L = window.L, LD = window.LD, $ = L.$, t = L.t, esc = L.esc, fmt = L.fmt;
  var root = $('#license');
  var id = L.params.get('id') || '';

  function draw() {
    var lic = LD.license(id);
    if (!lic || lic.creator !== LD.me.creator) {
      L.html(root, '<div class="panel" style="margin-top:24px">' + L.emptyState({ icon: 'receipt', title: 'Không tìm thấy giấy phép', text: 'Mã giấy phép không đúng hoặc giấy phép không thuộc tài khoản của bạn.', action: '<a class="btn btn-soft btn--plain" href="index.html">' + esc(t('Về Tổng quan')) + '</a>' }) + '</div>');
      return;
    }
    L.region(root, {
      skeleton: 'detail',
      load: function () { return lic; },
      render: function (el) { render(el, lic); }
    });
  }

  function brandInfo(bid) { return LD.brands[bid] || { name: t('Nhãn hàng') }; }
  function render(el, lic) {
    var br = brandInfo(lic.brand);
    var ads = LD.adsOf(lic.id).sort(function (a, b) { return (b.renderedAt || b.createdAt) - (a.renderedAt || a.createdAt); });
    var done = ads.filter(function (a) { return a.status === 'done'; });
    var waiting = ads.filter(function (a) { return a.status === 'pending' || a.status === 'approved' || a.status === 'rendering'; });
    var received = done.reduce(function (s, a) { return s + (a.net || LD.net(lic.price)); }, 0);
    var locked = LD.lockedOf(lic);
    document.title = lic.id + ' — Likeness';

    var timeline = [];
    timeline.push({ at: lic.proposedAt, title: t('{b} đề xuất giấy phép', { b: br.name }), sub: lic.agent && lic.agent !== br.name ? t('Agent: {a}', { a: lic.agent }) : '' });
    if (lic.approvedAt) timeline.push({ at: lic.approvedAt, title: t('Bạn duyệt giấy phép'), sub: t('Nhãn hàng giữ sẵn {m} cho bạn', { m: fmt.money(lic.renders * lic.price) }) });
    if (lic.rejectedAt) timeline.push({ at: lic.rejectedAt, title: t('Bạn từ chối giấy phép'), sub: t(lic.reason || ''), c: 'var(--danger)' });
    if (done.length) {
      timeline.push({ at: done[done.length - 1].renderedAt, title: t('Render đầu tiên hoàn tất'), sub: t('+{m}', { m: fmt.money(LD.net(lic.price)) }), c: 'var(--ok)' });
      if (done.length > 1) timeline.push({ at: done[0].renderedAt, title: t('{n} lần render hoàn tất', { n: done.length }), sub: t('Gần nhất: {c}', { c: done[0].caption }), c: 'var(--ok)' });
    }
    if (lic.revokedAt) timeline.push({ at: lic.revokedAt, title: t('Bạn thu hồi giấy phép'), sub: t('{m} hoàn về nhãn hàng', { m: fmt.money(lic.refunded || 0) }), c: 'var(--danger)' });
    else if (lic.status === 'expired') timeline.push({ at: lic.expiresAt, title: t('Giấy phép hết hạn'), sub: '', c: 'var(--text-muted)' });
    else if (lic.expiresAt) timeline.push({ at: lic.expiresAt, title: t('Hết hạn dự kiến'), sub: fmt.left(lic.expiresAt), c: 'var(--text-muted)', future: true });

    el.innerHTML =
      '<header class="page-head">' +
        '<div class="rule-row"><a class="micro back-link" href="index.html">' + L.icon('back') + esc(t('Tổng quan')) + '</a><p class="micro" translate="no">' + esc(lic.id) + '</p></div>' +
        '<div class="page-title-row">' +
          '<div class="row-flex lic-title" style="--gap:18px">' + L.ava(br.name, 'lg', true) + '<div><h1 class="page-title" translate="no">' + esc(br.name) + '</h1>' +
            '<p class="row-flex" style="--gap:12px;margin-top:8px">' + L.licBadge(lic) + '<span class="hint">' + esc(lic.approvedAt ? fmt.date(lic.approvedAt) + ' – ' + fmt.date(lic.revokedAt || lic.expiresAt) : t('Chưa bắt đầu')) + '</span></p></div></div>' +
        '</div>' +
        '<p class="page-lede">' + esc(t(lic.purpose)) + ' · ' + esc(L.catLabel(lic.category)) + ' · ' + esc(L.chList(lic.channels)) + '</p>' +
      '</header>' +

      (lic.status === 'revoked' ? '<div class="banner banner--danger" style="margin-bottom:24px"><span class="banner-ico">' + L.icon('x') + '</span><div><strong>' + esc(t('Giấy phép đã thu hồi ngày {d}', { d: fmt.date(lic.revokedAt) })) + '</strong>' + esc(t('Các quảng cáo đang chờ đã bị hủy và {m} đã hoàn về nhãn hàng. Quảng cáo đã hoàn tất trước đó không bị ảnh hưởng.', { m: fmt.money(lic.refunded || 0) })) + '</div></div>' : '') +

      '<div class="stats lic-stats">' +
        '<div class="panel stat"><p class="micro">' + esc(t('Số render đã dùng')) + '</p><p class="stat-value">' + lic.used + '<small>/ ' + lic.renders + '</small></p>' +
          '<span class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="' + lic.renders + '" aria-valuenow="' + lic.used + '" aria-label="' + esc(t('Số render đã dùng')) + '"><span style="--v:' + (lic.used / lic.renders).toFixed(3) + '"></span></span></div>' +
        '<div class="panel stat"><p class="micro">' + esc(t('Tiền đã nhận')) + '</p><p class="stat-value">' + fmt.usdc(received) + '<small>USDC</small></p><p class="stat-note">' + esc(t('Sau phí nền tảng {p}', { p: fmt.pct(LD.FEE) })) + '</p></div>' +
        '<div class="panel stat"><p class="micro">' + esc(t('Tiền còn được giữ')) + '</p><p class="stat-value">' + fmt.usdc(locked) + '<small>USDC</small></p><p class="stat-note">' + esc(t('Trả cho bạn sau mỗi lần render')) + '</p></div>' +
        '<div class="panel stat"><p class="micro">' + esc(t('Giá mỗi lần')) + '</p><p class="stat-value">' + fmt.usdc(lic.price) + '<small>USDC</small></p><p class="stat-note">' + esc(t('Điều khoản phiên bản {v}', { v: lic.termsVersion })) + '</p></div>' +
      '</div>' +

      '<div class="grid grid-main" style="margin-top:clamp(16px,1.8vw,28px)">' +
        '<section class="panel" aria-labelledby="ads-title"><div class="panel-head"><h2 class="panel-title" id="ads-title">' + esc(t('Quảng cáo thuộc giấy phép')) + '</h2><span class="micro">' + esc(t('{n} quảng cáo', { n: ads.length })) + '</span></div>' +
          (ads.length ? '<ul class="list">' + ads.map(function (a) {
            var when = a.renderedAt || a.createdAt;
            var amt = a.status === 'done' ? '+' + fmt.usdc(LD.net(lic.price)) : a.status === 'pending' || a.status === 'approved' || a.status === 'rendering' ? fmt.usdc(LD.net(lic.price)) : '—';
            return '<li>' + L.adArt(a, { thumb: true, preview: a.status !== 'done' }) +
              '<div class="li-main"><p class="li-title">' + esc(t(a.caption)) + '</p><p class="li-sub">' + esc(fmt.date(when)) + ' · ' + esc(L.chLabel(a.channel)) + (a.reason ? ' · ' + esc(t(a.reason)) : '') + '</p></div>' +
              '<div class="li-end">' + L.adBadge(a) + '<span class="li-sub num">' + amt + '</span>' +
              (a.status === 'done' ? '<a class="text-link" style="min-height:0;font-size:12px" href="' + L.url('verify.html?hash=' + a.fileHash) + '">' + esc(t('Xem biên lai')) + '</a>' : '') +
              (a.status === 'approved' ? '<button class="text-link" type="button" data-settle="' + esc(a.id) + '" style="min-height:0;font-size:12px;border:0;background:none;cursor:pointer">' + esc(t('Nhận tiền lại')) + '</button>' : '') + '</div></li>';
          }).join('') + '</ul>' : L.emptyState({ icon: 'film', title: 'Chưa có quảng cáo', text: 'Nhãn hàng chưa gửi quảng cáo nào theo giấy phép này.' })) +
        '</section>' +
        '<div class="stack" style="--gap:clamp(16px,1.8vw,28px)">' +
          '<section class="panel" aria-labelledby="tl-title"><h2 class="panel-title" id="tl-title" style="margin-bottom:16px">' + esc(t('Dòng thời gian')) + '</h2>' +
            '<ol class="timeline">' + timeline.map(function (e) {
              return '<li' + (e.future ? ' class="is-future"' : '') + '><span class="tl-dot" style="--c:' + (e.c || 'var(--text-primary)') + '" aria-hidden="true"></span><div><p class="tl-title">' + esc(e.title) + '</p><p class="tl-sub">' + esc(fmt.dateTime(e.at)) + (e.sub ? ' · ' : '') + '<span translate="no">' + esc(e.sub) + '</span></p></div></li>';
            }).join('') + '</ol></section>' +
          '<section class="panel panel--flat" aria-label="' + esc(t('Chi tiết kỹ thuật')) + '">' +
            '<details class="more" style="border-top:0"><summary>' + esc(t('Chi tiết kỹ thuật')) + '</summary><div><dl class="kv">' +
              '<div><dt>' + esc(t('Mã giấy phép')) + '</dt><dd translate="no">' + esc(lic.id) + '</dd></div>' +
              '<div><dt>' + esc(t('Phiên bản điều khoản')) + '</dt><dd>' + lic.termsVersion + '</dd></div>' +
              '<div><dt>' + esc(t('Agent của nhãn hàng')) + '</dt><dd translate="no">' + esc(lic.agent) + '</dd></div>' +
            '</dl>' +
            (lic.tx ? '<p class="hint" style="margin-top:12px">' + esc(t('Giao dịch duyệt trên mạng Arc')) + '</p><p class="hash">' + esc(lic.tx) + '</p><a class="text-link" href="' + esc(LD.txUrl(lic.tx)) + '" target="_blank" rel="noopener">' + esc(t('Xem trên trình duyệt khối')) + ' ' + L.icon('external') + '</a>' : '') +
            (lic.closeTx ? '<p class="hint" style="margin-top:12px">' + esc(t('Giao dịch kết thúc trên mạng Arc')) + '</p><p class="hash">' + esc(lic.closeTx) + '</p><a class="text-link" href="' + esc(LD.txUrl(lic.closeTx)) + '" target="_blank" rel="noopener">' + esc(t('Xem trên trình duyệt khối')) + ' ' + L.icon('external') + '</a>' : '') +
            '</div></details></section>' +
        '</div>' +
      '</div>' +

      (lic.status === 'active' ?
      '<section class="panel danger-zone" aria-labelledby="dz-title">' +
        '<div><h2 class="panel-title" id="dz-title">' + esc(t('Thu hồi giấy phép')) + '</h2><p class="hint" style="margin-top:6px;max-width:60ch">' + esc(t('Dừng mọi quảng cáo mới của {b} ngay lập tức. Bạn không cần giải thích lý do.', { b: br.name })) + '</p></div>' +
        '<button class="btn btn-danger-ghost" type="button" data-revoke>' + esc(t('Thu hồi giấy phép')) + '</button>' +
      '</section>' : '');

    var rv = el.querySelector('[data-revoke]');
    if (rv) rv.addEventListener('click', function () { revoke(lic, waiting, locked); });
    Array.prototype.forEach.call(el.querySelectorAll('[data-settle]'), function (b) {
      b.addEventListener('click', function () {
        b.disabled = true;
        L.api('POST', '/api/ads/' + encodeURIComponent(b.getAttribute('data-settle')) + '/settle').then(function (res) {
          L.patch('ads', res.ad.id, res.ad);
          lic.used += 1;
          draw();
          L.toast('Đã nhận {m}', { vars: { m: fmt.money(res.ad.net) } });
        }, function (er) { b.disabled = false; L.toast(er.message, { kind: 'error' }); });
      });
    });
  }

  function revoke(lic, waiting, locked) {
    var br = brandInfo(lic.brand);
    var out = null;
    L.confirm({
      title: 'Thu hồi giấy phép của {b}?',
      vars: { b: br.name },
      danger: true,
      items: [
        ['{n} quảng cáo đang chờ sẽ bị hủy.', { n: waiting.length }],
        ['{m} còn được giữ sẽ hoàn về nhãn hàng.', { m: fmt.money(locked) }],
        ['{n} quảng cáo đã hoàn tất không bị ảnh hưởng, tiền bạn đã nhận vẫn giữ nguyên.', { n: lic.used }],
        'Không thể hoàn tác. Nhãn hàng phải gửi đề xuất mới nếu muốn hợp tác lại.'
      ],
      confirmLabel: 'Thu hồi giấy phép',
      onConfirm: function () {
        return L.api('POST', '/api/licenses/' + encodeURIComponent(lic.id) + '/revoke').then(function (res) { out = res.license; }, function (er) { L.toast(er.message, { kind: 'error', duration: 7000 }); });
      }
    }).then(function (ok) {
      if (!ok || !out) return;
      L.patch('licenses', lic.id, out);
      waiting.forEach(function (a) { if (a.status === 'pending' || a.status === 'approved') L.patch('ads', a.id, { status: 'cancelled' }); });
      L.refreshShellCounts();
      draw();
      L.toast('Đã thu hồi giấy phép. {m} đã hoàn về {b}.', { vars: { m: fmt.money(out.refunded), b: br.name } });
    });
  }

  draw();
})();
