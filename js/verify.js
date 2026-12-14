/* B12 — Trang Verify công khai */
(function () {
  'use strict';
  var L = window.L, LD = window.LD, $ = L.$, $$ = L.$$, t = L.t, fmt = L.fmt, esc = L.esc;
  var result = $('#result');
  var hashInput = $('#hash');
  var status = $('#hash-status');
  if (LD.databaseEnabled && $('[data-demo-samples]')) $('[data-demo-samples]').hidden = true;

  function findReceipt(hash) {
    hash = hash.toLowerCase();
    return LD.ads.filter(function (a) { return a.fileHash && a.fileHash.toLowerCase() === hash; })[0];
  }

  function checking(label) {
    L.html(result, '<div class="panel verify-card" aria-busy="true"><div class="row-flex" style="--gap:16px"><span class="btn-spinner verify-spin" aria-hidden="true"></span><div><p class="li-title">' + esc(label) + '</p><p class="li-sub">' + esc(t('Thường mất dưới một giây.')) + '</p></div></div></div>');
  }

  function show(hash) {
    var ad = findReceipt(hash);
    if (!ad) return notFound(hash);
    var lic = LD.license(ad.license);
    var cr = LD.creator(lic.creator);
    var br = LD.brands[lic.brand];
    var bad = lic.status === 'revoked' || lic.status === 'expired';
    var mark = bad
      ? '<div class="big-mark" style="--c:var(--warn)">' + L.icon('alert') + '</div>'
      : '<div class="big-mark">' + L.icon('check') + '</div>';
    var title = lic.status === 'revoked' ? t('Có biên lai, nhưng giấy phép đã bị thu hồi')
      : lic.status === 'expired' ? t('Có biên lai, nhưng giấy phép đã hết hạn')
      : t('Quảng cáo hợp lệ');
    var lede = lic.status === 'revoked' ? t('Quảng cáo được tạo hợp lệ ngày {d}, nhưng creator đã thu hồi quyền dùng ngày {r}. Không được tiếp tục phát quảng cáo này.', { d: fmt.date(ad.renderedAt), r: fmt.date(lic.revokedAt) })
      : lic.status === 'expired' ? t('Quảng cáo được tạo hợp lệ ngày {d}, nhưng quyền dùng đã hết hạn ngày {e}. Không được tiếp tục phát quảng cáo này.', { d: fmt.date(ad.renderedAt), e: fmt.date(lic.expiresAt) })
      : t('Creator đã duyệt quảng cáo này và giấy phép vẫn còn hiệu lực.');

    L.html(result,
      '<article class="panel verify-card" data-reveal>' +
      '<header class="verify-head">' + mark + '<div><h2 class="page-title verify-res-title">' + esc(title) + '</h2><p class="page-lede">' + esc(lede) + '</p></div></header>' +
      (bad ? '<div class="banner banner--warn"><span class="banner-ico">' + L.icon('alert') + '</span><div><strong>' + esc(t('Cảnh báo')) + '</strong>' + esc(t('Nếu bạn thấy quảng cáo này đang chạy, hãy báo cho chúng tôi.')) + '</div><button class="btn btn-soft btn--plain btn-sm" type="button" data-open="report-dlg">' + esc(t('Báo cáo')) + '</button></div>' : '') +
      '<div class="grid grid-2 verify-grid">' +
      '<div class="well"><p class="micro">' + esc(t('Creator')) + '</p><a class="row-flex verify-who" href="' + L.url('c/index.html?h=' + cr.handle) + '">' + L.ava(cr.name, 'lg', false, cr.avatar) + '<span><span class="li-title" translate="no">' + esc(cr.name) + '</span><span class="verified">' + L.icon('shield') + esc(t('Đã xác minh danh tính')) + '</span></span></a></div>' +
      '<div class="well"><p class="micro">' + esc(t('Nhãn hàng')) + '</p><div class="row-flex verify-who">' + L.ava(br.name, 'lg', true) + '<span><span class="li-title" translate="no">' + esc(br.name) + '</span><span class="verified">' + L.icon('shield') + esc(t('Doanh nghiệp đã xác minh')) + '</span></span></div></div>' +
      '</div>' +
      '<dl class="kv">' +
      '<div><dt>' + esc(t('Ngày tạo quảng cáo')) + '</dt><dd>' + fmt.dateTime(ad.renderedAt) + '</dd></div>' +
      '<div><dt>' + esc(t('Kênh được phép')) + '</dt><dd>' + esc(L.chList(lic.channels)) + '</dd></div>' +
      '<div><dt>' + esc(t('Quyền dùng đến')) + '</dt><dd>' + fmt.date(lic.revokedAt || lic.expiresAt) + '</dd></div>' +
      '<div><dt>' + esc(t('Trạng thái giấy phép hiện tại')) + '</dt><dd>' + L.licBadge(lic) + '</dd></div>' +
      '<div><dt>' + esc(t('Mã giấy phép')) + '</dt><dd translate="no">' + esc(lic.id) + '</dd></div>' +
      '</dl>' +
      '<details class="more"><summary>' + esc(t('Chi tiết kỹ thuật')) + '</summary><div class="stack" style="--gap:10px">' +
      '<p class="hint">' + esc(t('Mã hash SHA-256 của file')) + '</p><p class="hash">' + esc(ad.fileHash) + '</p>' +
      '<p class="hint">' + esc(t('Biên lai được ghi trên mạng Arc trong giao dịch')) + '</p><p class="hash">' + esc(ad.tx) + '</p>' +
      '<a class="text-link" href="' + LD.EXPLORER + '/tx/' + ad.tx + '" target="_blank" rel="noopener">' + esc(t('Xem giao dịch trên trình duyệt khối của Arc')) + ' ' + L.icon('external') + '</a>' +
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
    if (LD.databaseEnabled) {
      L.btnLoading(btn, false);
      L.html(result, '<div class="panel verify-card"><h2 class="panel-title">' + esc(t('Sổ xác minh chưa được kết nối')) + '</h2><p class="page-lede">' + esc(t('Ứng dụng hiện chưa có ledger on-chain để đối chiếu biên lai. Không thể kết luận file hợp lệ hoặc không hợp lệ.')) + '</p></div>');
      return;
    }
    checking(t('Đang đối chiếu biên lai…'));
    setTimeout(function () { L.btnLoading(btn, false); show(v); }, 700);
  });

  $$('[data-sample]').forEach(function (b) {
    b.addEventListener('click', function () {
      var k = b.getAttribute('data-sample');
      hashInput.value = k === 'none' ? '9b1f0e2d3c4a5b6c7d8e9f00112233445566778899aabbccddeeff0011223344' : LD.sample[k].fileHash;
      $('#hash-form').requestSubmit();
    });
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
      setTimeout(function () { show(hex); }, 300);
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
    L.btnLoading(btn, true);
    setTimeout(function () {
      L.btnLoading(btn, false);
      L.closeDialog('report-dlg');
      e.target.reset();
      L.toast('Đã gửi báo cáo. Mã hồ sơ: RP-{n}', { vars: { n: 4100 + Math.floor(Math.random() * 800) } });
    }, 900);
  });

  // mở từ biên lai: verify.html?hash=…
  var q = L.params.get('hash');
  if (q) { hashInput.value = q; setTimeout(function () { $('#hash-form').requestSubmit(); }, 50); }
})();
