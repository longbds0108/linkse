/* B13 — Hồ sơ công khai của creator: c/index.html?h=handle */
(function () {
  'use strict';
  var L = window.L, LD = window.LD, $ = L.$, t = L.t, fmt = L.fmt, esc = L.esc;
  var root = $('#profile');
  var handle = L.params.get('h') || LD.me.creator;
  var cr = handle ? LD.creator(handle) : null;

  if (!cr) {
    L.html(root, '<div class="panel">' + L.emptyState({ icon: 'user', title: 'Không tìm thấy hồ sơ', text: 'Handle này không tồn tại hoặc creator đã tạm ẩn hồ sơ.', action: '<a class="btn btn-soft btn--plain" href="' + L.url('brand/creators.html') + '">' + esc(t('Tìm creator khác')) + '</a>' }) + '</div>');
    return;
  }

  document.title = cr.name + ' — Likeness';
  var link = location.origin + location.pathname + '?h=' + cr.handle;
  var proposeHref = L.url('login.html?next=' + encodeURIComponent('brand/creators.html?c=' + cr.handle));

  L.region(root, {
    skeleton: 'detail',
    load: function () { return cr; },
    render: function (el) {
      el.innerHTML =
        '<div class="rule-row" data-reveal><p class="micro">' + esc(t('Hồ sơ creator')) + '</p><p class="micro" translate="no">likeness/c/' + esc(cr.handle) + '</p></div>' +
        '<section class="profile-head" aria-labelledby="p-name">' +
          L.ava(cr.name, 'xl', false, cr.avatar) +
          '<div class="profile-id">' +
            '<h1 class="page-title" id="p-name" translate="no">' + esc(cr.name) + '</h1>' +
            '<p class="row-flex" style="--gap:14px"><span class="verified">' + L.icon(cr.kycStatus === 'verified' ? 'shield' : 'info') + esc(t(cr.kycStatus === 'verified' ? 'Đã xác minh danh tính' : 'Chưa xác minh danh tính')) + '</span><span class="muted">' + esc(L.country(cr.country)) + '</span><span class="muted">' + esc(t('Tham gia từ {d}', { d: fmt.date(cr.since) })) + '</span></p>' +
            '<p class="page-lede">' + esc(t(cr.bio)) + '</p>' +
          '</div>' +
          '<div class="page-actions profile-actions">' +
            '<a class="btn btn-primary" href="' + proposeHref + '" data-magnetic><span>' + esc(t('Đề xuất hợp tác')) + '</span>' + L.ARROW + '</a>' +
            '<button class="btn btn-soft btn--plain" type="button" data-share>' + L.icon('share', ' style="width:16px;height:16px"') + '<span>' + esc(t('Chia sẻ')) + '</span></button>' +
          '</div>' +
        '</section>' +

        '<div class="stats profile-stats">' +
          stat('Giá mỗi lần render', cr.price ? fmt.usdc(cr.price) : '—', cr.price ? 'USDC' : '') +
          stat('Thời gian duyệt trung bình', cr.avgHours == null ? '—' : fmt.int(cr.avgHours), cr.avgHours == null ? '' : t('giờ')) +
          stat('Quảng cáo đã hoàn tất', fmt.int(cr.completed), '') +
          stat('Nhãn hàng đã hợp tác', fmt.int(cr.brands), '') +
        '</div>' +

        '<div class="grid grid-main profile-grid">' +
          '<section class="panel" aria-labelledby="t-title">' +
            '<div class="panel-head"><h2 class="panel-title" id="t-title">' + esc(t('Điều khoản cấp phép')) + '</h2><span class="micro">' + esc(t('Phiên bản {v}', { v: cr.termsVersion })) + '</span></div>' +
            '<div class="stack" style="--gap:22px">' +
              '<div><p class="micro" style="margin-bottom:10px">' + esc(t('Ngành hàng được phép')) + '</p><div class="chips">' + cr.categories.map(function (c) { return '<span class="chip">' + L.icon(L.catIcon(c)) + esc(L.catLabel(c)) + '</span>'; }).join('') + '</div></div>' +
              '<div><p class="micro" style="margin-bottom:10px">' + esc(t('Kênh phát')) + '</p><div class="chips">' + cr.channels.map(function (c) { return '<span class="chip">' + esc(L.chLabel(c)) + '</span>'; }).join('') + '</div></div>' +
              '<dl class="kv">' +
                '<div><dt>' + esc(t('Số render tối đa mỗi giấy phép')) + '</dt><dd>' + cr.maxRenders + '</dd></div>' +
                '<div><dt>' + esc(t('Thời hạn tối đa')) + '</dt><dd>' + esc(t('{n} ngày', { n: cr.maxDays })) + '</dd></div>' +
                '<div><dt>' + esc(t('Tỉ lệ duyệt')) + '</dt><dd>' + fmt.pct(cr.approval) + '</dd></div>' +
              '</dl>' +
              (cr.note ? '<div class="well"><p class="micro" style="margin-bottom:6px">' + esc(t('Ghi chú cho nhãn hàng')) + '</p><p>' + esc(t(cr.note)) + '</p></div>' : '') +
            '</div>' +
          '</section>' +
          '<aside class="stack" style="--gap:var(--gap-lg, 24px)">' +
            '<section class="panel panel--flat" aria-labelledby="h-title"><h2 class="panel-title" id="h-title" style="margin-bottom:14px">' + esc(t('Cách hợp tác')) + '</h2>' +
              '<ol class="timeline">' +
                step('Nhãn hàng gửi đề xuất giấy phép', 'Trong phạm vi điều khoản ở bên cạnh.') +
                step('Creator duyệt giấy phép', 'Tiền cho toàn bộ số render được giữ an toàn.') +
                step('Creator duyệt từng quảng cáo', 'Không quảng cáo nào được tạo khi chưa duyệt.') +
                step('Tạo quảng cáo và trả tiền', 'Mỗi quảng cáo có biên lai kiểm chứng được.') +
              '</ol></section>' +
            '<section class="panel panel--flat" aria-labelledby="f-title"><h2 class="panel-title" id="f-title" style="margin-bottom:10px">' + esc(t('Luôn bị cấm')) + '</h2>' +
              '<p class="hint" style="margin-bottom:12px">' + esc(t('Áp dụng cho mọi creator, không thể thay đổi.')) + '</p>' +
              '<div class="chips">' + LD.forbidden.map(function (f) { return '<span class="chip chip--static">' + L.icon('lock') + esc(t(f.label)) + '</span>'; }).join('') + '</div></section>' +
          '</aside>' +
        '</div>';
      L.initMagnetic(el);
      el.querySelector('[data-share]').addEventListener('click', share);
    }
  });

  function stat(label, value, unit) {
    return '<div class="panel stat"><p class="micro">' + esc(t(label)) + '</p><p class="stat-value">' + value + (unit ? '<small>' + esc(unit) + '</small>' : '') + '</p></div>';
  }
  function step(title, sub) {
    return '<li><span class="tl-dot" aria-hidden="true"></span><div><p class="tl-title">' + esc(t(title)) + '</p><p class="tl-sub">' + esc(t(sub)) + '</p></div></li>';
  }
  function share() {
    var data = { title: t('{name} trên Likeness', { name: cr.name }), text: t('Cấp phép gương mặt của {name} cho quảng cáo AI.', { name: cr.name }), url: link };
    if (navigator.share) { navigator.share(data).catch(function () {}); return; }
    var done = function () { L.toast('Đã sao chép liên kết hồ sơ'); };
    if (navigator.clipboard) navigator.clipboard.writeText(link).then(done, done); else done();
  }
})();
