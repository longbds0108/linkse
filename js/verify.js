/* B12 — Trang Verify công khai */
(function () {
  'use strict';
  var L = window.L, LD = window.LD, $ = L.$, $$ = L.$$, t = L.t, fmt = L.fmt, esc = L.esc;
  var result = $('#result');
  var hashInput = $('#hash');
  var status = $('#hash-status');
  var lastHash = '';

  function checking(label) {
    L.html(result, '<div class="panel verify-card" aria-busy="true"><div class="row-flex" style="--gap:16px"><span class="btn-spinner verify-spin" aria-hidden="true"></span><div><p class="li-title">' + esc(label) + '</p><p class="li-sub">' + esc(t('Thường mất dưới một giây.')) + '</p></div></div></div>');
  }

  function show(hash) {
    checking(t('Đang đối chiếu biên lai…'));
    return L.api('GET', '/api/verify/' + encodeURIComponent(hash), undefined, { allowSignedOut: true }).then(function (r) {
      if (!r.found) return notFound(hash);
      render(r);
    }, function (er) {
      L.html(result, L.emptyState({ kind: 'error', title: 'Không kiểm tra được', text: er.message }));
    });
  }

  function render(r) {
    var ad = r.ad, lic = r.license, cr = r.creator, br = r.brand;
    var expired = lic.status === 'expired' || (lic.status === 'active' && lic.expiresAt && lic.expiresAt < Date.now());
    var revoked = lic.status === 'revoked';
    var bad = revoked || expired;
    var chainOk = r.onchain && r.onchain.matches;
    var mark = bad || !chainOk
      ? '<div class="big-mark" style="--c:var(--warn)">' + L.icon('alert') + '</div>'
      : '<div class="big-mark">' + L.icon('check') + '</div>';
    var title = revoked ? t('Có biên lai, nhưng giấy phép đã bị thu hồi')
      : expired ? t('Có biên lai, nhưng giấy phép đã hết hạn')
      : t('Quảng cáo hợp lệ');
    var lede = revoked ? t('Quảng cáo được tạo hợp lệ ngày {d}, nhưng creator đã thu hồi quyền dùng ngày {r}. Không được tiếp tục phát quảng cáo này.', { d: fmt.date(ad.renderedAt), r: fmt.date(lic.revokedAt) })
      : expired ? t('Quảng cáo được tạo hợp lệ ngày {d}, nhưng quyền dùng đã hết hạn ngày {e}. Không được tiếp tục phát quảng cáo này.', { d: fmt.date(ad.renderedAt), e: fmt.date(lic.expiresAt) })
      : t('Creator đã duyệt quảng cáo này và giấy phép vẫn còn hiệu lực.');
    var shownStatus = expired && lic.status === 'active' ? 'expired' : lic.status;
    var verified = cr.kycStatus === 'verified';

    L.html(result,
      '<article class="panel verify-card" data-reveal>' +
      '<header class="verify-head">' + mark + '<div><h2 class="page-title verify-res-title">' + esc(title) + '</h2><p class="page-lede">' + esc(lede) + '</p></div></header>' +
      (bad ? '<div class="banner banner--warn"><span class="banner-ico">' + L.icon('alert') + '</span><div><strong>' + esc(t('Cảnh báo')) + '</strong>' + esc(t('Nếu bạn thấy quảng cáo này đang chạy, hãy báo cho chúng tôi.')) + '</div><button class="btn btn-soft btn--plain btn-sm" type="button" data-open="report-dlg">' + esc(t('Báo cáo')) + '</button></div>' : '') +
      (!chainOk ? '<div class="banner banner--warn"><span class="banner-ico">' + L.icon('info') + '</span><div><strong>' + esc(t('Chưa đối chiếu được trên mạng Arc')) + '</strong>' + esc(t(r.onchain ? 'Biên lai trên mạng Arc không khớp với hồ sơ của Likeness.' : 'Không đọc được biên lai trên mạng Arc lúc này. Thử lại sau ít phút.')) + '</div></div>' : '') +
      '<div class="grid grid-2 verify-grid">' +
      '<div class="well"><p class="micro">' + esc(t('Creator')) + '</p><a class="row-flex verify-who" href="' + L.url('c/index.html?h=' + encodeURIComponent(cr.handle)) + '">' + L.ava(cr.name, 'lg', false, cr.avatar) + '<span><span class="li-title" translate="no">' + esc(cr.name) + '</span><span class="verified">' + L.icon(verified ? 'shield' : 'info') + esc(t(verified ? 'Đã xác minh danh tính' : 'Chưa xác minh danh tính')) + '</span></span></a></div>' +
      '<div class="well"><p class="micro">' + esc(t('Nhãn hàng')) + '</p><div class="row-flex verify-who">' + L.ava(br.name, 'lg', true) + '<span><span class="li-title" translate="no">' + esc(br.name) + '</span>' + (br.category ? '<span class="verified">' + esc(L.catLabel(br.category)) + '</span>' : '') + '</span></div></div>' +
      '</div>' +
      '<dl class="kv">' +
      '<div><dt>' + esc(t('Ngày tạo quảng cáo')) + '</dt><dd>' + fmt.dateTime(ad.renderedAt) + '</dd></div>' +
      '<div><dt>' + esc(t('Kênh được phép')) + '</dt><dd>' + esc(L.chList(lic.channels || [])) + '</dd></div>' +
      '<div><dt>' + esc(t('Quyền dùng đến')) + '</dt><dd>' + (lic.revokedAt || lic.expiresAt ? fmt.date(lic.revokedAt || lic.expiresAt) : '—') + '</dd></div>' +
      '<div><dt>' + esc(t('Trạng thái giấy phép hiện tại')) + '</dt><dd>' + L.badge('license', shownStatus) + '</dd></div>' +
      '<div><dt>' + esc(t('Mã giấy phép')) + '</dt><dd translate="no">' + esc(lic.id) + '</dd></div>' +
      '</dl>' +
      '<details class="more"><summary>' + esc(t('Chi tiết kỹ thuật')) + '</summary><div class="stack" style="--gap:10px">' +
      '<p class="hint">' + esc(t('Mã hash SHA-256 của file')) + '</p><p class="hash">' + esc(r.hash) + '</p>' +
      (ad.tx ? '<p class="hint">' + esc(t('Biên lai được ghi trên mạng Arc trong giao dịch')) + '</p><p class="hash">' + esc(ad.tx) + '</p>' +
      '<a class="text-link" href="' + esc((r.explorer || LD.EXPLORER) + '/tx/' + ad.tx) + '" target="_blank" rel="noopener">' + esc(t('Xem giao dịch trên trình duyệt khối của Arc')) + ' ' + L.icon('external') + '</a>' : '') +
      (r.onchain ? '<p class="hint">' + esc(t('Biên lai trên chuỗi: ghi lúc {d}, {m}.', { d: fmt.dateTime(r.onchain.settledAt), m: fmt.money(r.onchain.amount) })) + '</p>' : '') +
      '</div></details>' +
      '<div class="row-flex verify-again"><button class="btn btn-soft btn--plain" type="button" data-again>' + esc(t('Kiểm tra file khác')) + '</button><button class="text-link" type="button" data-open="report-dlg">' + esc(t('Báo cáo sử dụng trái phép')) + '</button></div>' +
      '</article>');
    focusResult();
  }

  function notFound(hash) {
    L.html(result,
      '<article class="panel verify-card" data-reveal>' +
      '<header class="verify-head"><div class="big-mark" style="--c:var(--danger)">' + L.icon('x') + '</div><div><h2 class="page-title verify-res-title">' + esc(t('Không tìm thấy biên lai')) + '</h2>' +
      '<p class="page-lede">' + esc(t('File này không có biên lai trên Likeness. Có thể file đã bị chỉnh sửa sau khi tạo, hoặc quảng cáo chưa được creator cấp phép.')) + '</p></div></header>' +
      '<div class="well stack" style="--gap:8px"><p class="micro">' + esc(t('Mã hash đã kiểm tra')) + '</p><p class="hash">' + esc(hash) + '</p></div>' +
      '<ul class="dlg-list"><li><span>' + esc(t('Chỉ cần cắt, nén lại hoặc chụp màn hình là mã hash đã khác. Hãy thử với file gốc nếu có.')) + '</span></li>' +
      '<li><span>' + esc(t('Nếu đây là gương mặt của bạn và bạn chưa đồng ý, hãy báo cho chúng tôi.')) + '</span></li></ul>' +
      '<div class="row-flex verify-again"><button class="btn btn-primary" type="button" data-open="report-dlg"><span class="btn-label">' + esc(t('Báo cáo sử dụng trái phép')) + '</span></button><button class="btn btn-soft btn--plain" type="button" data-again>' + esc(t('Kiểm tra file khác')) + '</button></div>' +
      '</article>');
    focusResult();
  }

  function focusResult() {
    result.focus({ preventScroll: true });
    result.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }
  result.addEventListener('click', function (e) {
    if (e.target.closest('[data-again]')) {
      result.innerHTML = '';
      hashInput.value = '';
      window.scrollTo({ top: 0, behavior: 'smooth' });
      hashInput.focus();
    }
  });

  /* ---------- hash form ---------- */
  $('#hash-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var v = hashInput.value.trim().replace(/^0x/i, '');
    status.classList.remove('is-error');
    if (!/^[0-9a-f]{64}$/i.test(v)) {
      status.classList.add('is-error');
      status.textContent = t('Mã hash SHA-256 gồm đúng 64 ký tự 0–9 và a–f.');
      hashInput.setAttribute('aria-invalid', 'true');
      return;
    }
    hashInput.removeAttribute('aria-invalid');
    status.textContent = '';
    var btn = this.querySelector('button');
    L.btnLoading(btn, true);
    lastHash = v.toLowerCase();
    show(lastHash).then(function () { L.btnLoading(btn, false); });
  });

  /* ---------- file → SHA-256 trong trình duyệt ---------- */
  var drop = $('[data-drop]');
  var file = $('#file');
  ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('is-over'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function () { drop.classList.remove('is-over'); }); });
  drop.addEventListener('drop', function (e) { e.preventDefault(); if (e.dataTransfer.files[0]) hashFile(e.dataTransfer.files[0]); });
  file.addEventListener('change', function () { if (file.files[0]) hashFile(file.files[0]); });

  function hashFile(f) {
    if (!window.crypto || !crypto.subtle) {
      status.classList.add('is-error');
      status.textContent = t('Trình duyệt này không tính được mã hash. Hãy dán mã hash thay vì tải file.');
      return;
    }
    checking(t('Đang tính mã hash của {name}…', { name: f.name }));
    f.arrayBuffer().then(function (buf) { return crypto.subtle.digest('SHA-256', buf); }).then(function (d) {
      var hex = Array.prototype.map.call(new Uint8Array(d), function (x) { return x.toString(16).padStart(2, '0'); }).join('');
      hashInput.value = hex;
      lastHash = hex;
      show(hex);
    }).catch(function () {
      L.html(result, L.emptyState({ kind: 'error', title: 'Không đọc được file', text: 'Thử lại với một file khác, hoặc dán mã hash.' }));
    });
    file.value = '';
  }

  /* ---------- báo cáo ---------- */
  $('#report-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var em = $('#r-email'), er = $('#r-email-err');
    if (!em.value.trim() || !em.checkValidity()) { er.textContent = t('Nhập email để chúng tôi phản hồi.'); em.setAttribute('aria-invalid', 'true'); em.focus(); return; }
    er.textContent = ''; em.removeAttribute('aria-invalid');
    var btn = this.querySelector('[type=submit]');
    var form = e.target;
    L.btnLoading(btn, true);
    L.api('POST', '/api/reports', {
      email: em.value.trim(), link: $('#r-link').value.trim(), who: $('#r-who').selectedIndex, description: $('#r-desc').value.trim(), hash: lastHash
    }, { allowSignedOut: true }).then(function (r) {
      L.btnLoading(btn, false);
      L.closeDialog('report-dlg');
      form.reset();
      L.toast('Đã gửi báo cáo. Mã hồ sơ: {n}', { vars: { n: r.id } });
    }, function (er) {
      L.btnLoading(btn, false);
      L.toast(er.message, { kind: 'error' });
    });
  });

  // mở từ biên lai: verify.html?hash=…
  var q = L.params.get('hash');
  if (q) { hashInput.value = q; $('#hash-form').requestSubmit(); }
})();
