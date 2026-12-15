/* B7 — Thu nhập */
(function () {
  'use strict';
  var L = window.L, LD = window.LD, $ = L.$, $$ = L.$$, t = L.t, esc = L.esc, fmt = L.fmt;
  var me = LD.creator(LD.me.creator);
  var entries = LD.earningsOf(me.handle);
  var FEE_OUT = 0;     // Circle trả phí mạng cho ví của bạn trên Arc Testnet
  var MIN_OUT = 0.01;
  var CW = window.LikenessCircleWallet;
  function brandName(id) { return (LD.brands[id] || { name: t('Nhãn hàng') }).name; }
  function hasWallet() { return Boolean(LD.creatorWallet.address); }

  function balance() { return LD.creatorBalance(); }

  /* ---------- số dư ---------- */
  function paintBalance() {
    var b = balance();
    var wbtn = $('[data-withdraw]');
    if (!hasWallet()) {
      $('[data-bal]').innerHTML = esc(fmt.usdc(0)) + '<small>USDC</small>';
      $('[data-bal-note]').textContent = t('Tạo ví nhận tiền để nhận thanh toán từ nhãn hàng.');
      wbtn.querySelector('.btn-label').textContent = t('Tạo ví nhận tiền');
      wbtn.disabled = false;
      wbtn.dataset.mode = 'link';
    } else {
      $('[data-bal]').innerHTML = (LD.creatorWallet.usdc == null ? '—' : esc(fmt.usdc(b))) + '<small>USDC</small>';
      $('[data-bal-note]').textContent = LD.creatorWallet.usdc == null ? t('Chưa đọc được số dư. Tải lại trang sau ít phút.') : b < MIN_OUT ? t('Chưa có tiền để rút.') : t('Rút về ví ngoài, thường xong trong vài giây.');
      wbtn.disabled = b < MIN_OUT;
      wbtn.dataset.mode = '';
    }
    L.setBalance(b);
    var wl = $('[data-wd-list]');
    var w = LD.withdrawals.filter(function (x) { return x.status === 'complete'; }).slice(0, 3);
    L.html(wl, w.length ? '<li class="micro" style="border:0;padding-bottom:4px">' + esc(t('Lần rút gần đây')) + '</li>' + w.map(function (x) {
      return '<li><span class="li-main"><span class="li-title" style="font-weight:400">' + esc(fmt.date(x.at)) + '</span><span class="li-sub" translate="no">' + esc(t('Ví ngoài {a}', { a: fmt.short(x.to, 4) })) + '</span></span><span class="li-amount">−' + fmt.usdc(x.amount) + '</span></li>';
    }).join('') : '');
  }
  if (L.state !== 'loading') paintBalance();

  /* ---------- biểu đồ ---------- */
  var range = { days: 30, by: 'day' };
  function drawChart(force) {
    L.region($('#chart'), {
      skeleton: 'chart', delay: force ? 120 : undefined, force: !!force && L.state !== 'loading',
      load: function () { return entries; },
      isEmpty: function (d) { return !d.length; },
      empty: { icon: 'wallet', title: 'Chưa có thu nhập', text: 'Khi quảng cáo đầu tiên hoàn tất, thu nhập sẽ hiện ở đây.' },
      render: function (el, list) {
        var pts = window.LChart.bucket(list, range.days, range.by);
        var sum = pts.reduce(function (s, p) { return s + p.value; }, 0);
        var byLabel = { day: 'Theo ngày', week: 'Theo tuần', month: 'Theo tháng' }[range.by];
        el.innerHTML = '<div class="chart-sum"><p class="stat-value">' + fmt.usdc(sum) + '<small>USDC</small></p><p class="hint">' + esc(t(byLabel)) + '</p></div><div data-bars></div>';
        window.LChart.bars(el.querySelector('[data-bars]'), pts, { ariaLabel: t('Thu nhập {by}, {d} ngày gần nhất', { by: t(byLabel).toLowerCase(), d: range.days }) });
      }
    });
  }
  $$('[data-range] button').forEach(function (b) {
    b.addEventListener('click', function () {
      $$('[data-range] button').forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
      range = { days: +b.getAttribute('data-days'), by: b.getAttribute('data-by') };
      drawChart(true);
    });
  });
  drawChart();

  /* ---------- bảng giao dịch ---------- */
  var q = $('#q'), fb = $('#f-brand');
  var seen = {};
  entries.forEach(function (e) { seen[e.brand] = 1; });
  Object.keys(seen).forEach(function (id) { var o = document.createElement('option'); o.value = id; o.textContent = brandName(id); o.setAttribute('translate', 'no'); fb.appendChild(o); });

  function filtered() {
    var s = q.value.trim().toLowerCase();
    return entries.filter(function (e) {
      if (fb.value && e.brand !== fb.value) return false;
      if (!s) return true;
      return (brandName(e.brand) + ' ' + e.caption + ' ' + e.id + ' ' + e.license).toLowerCase().indexOf(s) > -1;
    });
  }
  function table(el) {
    var rows = filtered();
    if (!rows.length) {
      L.html(el, L.emptyState(entries.length
        ? { icon: 'search', title: 'Không có giao dịch khớp', text: 'Thử từ khóa khác hoặc bỏ bộ lọc.' }
        : { icon: 'receipt', title: 'Chưa có giao dịch', text: 'Mỗi quảng cáo hoàn tất sẽ tạo một dòng ở đây, kèm biên lai.' }));
      return;
    }
    var tot = rows.reduce(function (a, e) { return { g: a.g + e.gross, f: a.f + e.fee, n: a.n + e.net }; }, { g: 0, f: 0, n: 0 });
    L.html(el, '<div class="table-wrap"><table class="table table--stack"><thead><tr>' +
      '<th>Ngày</th><th>Nhãn hàng</th><th>Quảng cáo</th><th class="r">Số tiền gộp</th><th class="r">Phí nền tảng</th><th class="r">Thực nhận</th><th class="r">Biên lai</th></tr></thead><tbody>' +
      rows.map(function (e) {
        return '<tr><td data-label="Ngày" class="num nowrap">' + esc(fmt.date(e.at)) + '</td>' +
          '<td data-label="Nhãn hàng" class="td-head"><span class="cell-main" translate="no">' + esc(brandName(e.brand)) + '</span></td>' +
          '<td data-label="Quảng cáo"><span class="cell-sub">' + esc(t(e.caption)) + '</span></td>' +
          '<td data-label="Số tiền gộp" class="r num">' + fmt.usdc(e.gross) + '</td>' +
          '<td data-label="Phí nền tảng" class="r num muted">−' + fmt.usdc(e.fee) + '</td>' +
          '<td data-label="Thực nhận" class="r num cell-main">' + fmt.usdc(e.net) + '</td>' +
          '<td data-label="Biên lai" class="r"><a class="text-link" style="min-height:0;font-size:12.5px" href="' + L.url('verify.html?hash=' + (LD.ad(e.id).fileHash || '')) + '">' + esc(e.id) + '</a></td></tr>';
      }).join('') +
      '</tbody><tfoot><tr><td colspan="3" class="cell-main">' + esc(t('{n} giao dịch', { n: rows.length })) + '</td><td class="r num">' + fmt.usdc(tot.g) + '</td><td class="r num muted">−' + fmt.usdc(tot.f) + '</td><td class="r num cell-main">' + fmt.usdc(tot.n) + '</td><td></td></tr></tfoot></table></div>');
  }
  L.region($('#tx'), {
    skeleton: 'list', n: 6,
    load: function () { return entries; },
    isEmpty: function (d) { return !d.length; },
    empty: { icon: 'receipt', title: 'Chưa có giao dịch', text: 'Mỗi quảng cáo hoàn tất sẽ tạo một dòng ở đây, kèm biên lai.' },
    render: function (el) { table(el); q.addEventListener('input', function () { table(el); }); fb.addEventListener('change', function () { table(el); }); }
  });

  $('[data-csv]').addEventListener('click', function () {
    var rows = filtered();
    if (!rows.length) { L.toast('Không có dữ liệu để xuất', { kind: 'error' }); return; }
    var head = [t('Ngày'), t('Nhãn hàng'), t('Quảng cáo'), t('Mã quảng cáo'), t('Giấy phép'), t('Số tiền gộp'), t('Phí nền tảng'), t('Thực nhận'), t('Mã giao dịch')];
    var lines = [head].concat(rows.map(function (e) {
      return [new Date(e.at).toISOString().slice(0, 10), brandName(e.brand), e.caption, e.id, e.license, e.gross.toFixed(6), e.fee.toFixed(6), e.net.toFixed(6), e.tx || ''];
    })).map(function (r) { return r.map(function (c) { c = String(c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); });
    var blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'likeness-thu-nhap-' + new Date(LD.NOW).toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    L.toast('Đã xuất {n} giao dịch', { vars: { n: rows.length } });
  });

  /* ---------- rút tiền ---------- */
  var dlg = $('#wd-dlg'), form = $('#wd-form'), amt = $('#wd-amount'), addr = $('#wd-addr');
  function step(name) { $$('[data-wd-step]', dlg).forEach(function (s) { s.hidden = s.getAttribute('data-wd-step') !== name; }); }
  function paintFee() {
    var v = parseFloat(amt.value) || 0;
    $('[data-fee]').textContent = FEE_OUT ? fmt.money(FEE_OUT) : t('Miễn phí');
    $('[data-recv]').textContent = fmt.money(Math.max(0, v - FEE_OUT));
  }
  $('[data-withdraw]').addEventListener('click', function () {
    if (this.dataset.mode === 'link') {
      var lb = this;
      if (!CW) { L.toast('Không tải được công cụ tạo ví. Hãy tải lại trang.', { kind: 'error' }); return; }
      L.btnLoading(lb, true);
      CW.run({ kind: 'link', returnTo: location.pathname }).catch(function (er) { L.btnLoading(lb, false); L.toast(er.message, { kind: 'error' }); });
      return;
    }
    step('form');
    amt.value = Math.floor(balance() * 100) / 100;
    $('#wd-amount-hint').textContent = t('Có thể rút: {m}.', { m: fmt.money(balance()) });
    $('#wd-amount-err').textContent = ''; $('#wd-addr-err').textContent = '';
    paintFee();
    L.openDialog(dlg);
    amt.focus(); amt.select();
  });
  $('[data-max]').addEventListener('click', function () { amt.value = Math.floor(balance() * 100) / 100; paintFee(); });
  amt.addEventListener('input', paintFee);
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var v = parseFloat(amt.value) || 0, ok = true;
    var errA = v < MIN_OUT ? t('Số tiền tối thiểu là {m}.', { m: fmt.money(MIN_OUT) }) : v > balance() + 1e-9 ? t('Vượt quá số dư có thể rút ({m}).', { m: fmt.money(balance()) }) : '';
    $('#wd-amount-err').textContent = errA; if (errA) { amt.setAttribute('aria-invalid', 'true'); ok = false; } else amt.removeAttribute('aria-invalid');
    var errB = !/^0x[0-9a-fA-F]{40}$/.test(addr.value.trim()) ? t('Địa chỉ ví gồm 0x và 40 ký tự 0–9, a–f.')
      : addr.value.trim().toLowerCase() === LD.creatorWallet.address.toLowerCase() ? t('Đây là ví Likeness của bạn. Nhập ví khác để rút tiền.') : '';
    $('#wd-addr-err').textContent = errB; if (errB) { addr.setAttribute('aria-invalid', 'true'); ok = false; } else addr.removeAttribute('aria-invalid');
    if (!ok) { (errA ? amt : addr).focus(); return; }
    var a = addr.value.trim();
    $('[data-wd-summary]').innerHTML = [
      t('Rút {m} từ số dư Likeness.', { m: fmt.money(v) }),
      t('Bạn nhận đủ {r}, không mất phí chuyển.', { r: fmt.money(v - FEE_OUT) }),
      t('Bạn sẽ đăng nhập Google để xác nhận lệnh rút.'),
      t('Gửi tới ví {a}.', { a: a.slice(0, 6) + '…' + a.slice(-4) })
    ].map(function (s) { return '<li><span>' + esc(s) + '</span></li>'; }).join('');
    step('confirm');
    $('[data-wd-go]').focus();
  });
  $('[data-wd-back]').addEventListener('click', function () { step('form'); amt.focus(); });
  $('[data-wd-go]').addEventListener('click', function () {
    var btn = this, v = parseFloat(amt.value);
    L.btnLoading(btn, true);
    $('[data-wd-back]').disabled = true;
    CW.run({ kind: 'payout', amount: String(Math.round(v * 1e6) / 1e6), destination: addr.value.trim(), returnTo: location.pathname }).catch(function (er) {
      L.btnLoading(btn, false);
      $('[data-wd-back]').disabled = false;
      step('form');
      $('#wd-amount-err').textContent = er.message;
    });
  });
  function showDone(r) {
    $('[data-wd-done-text]').textContent = t('{r} đã được gửi tới ví của bạn.', { r: fmt.money(Number(r.amount)) });
    $('[data-wd-tx]').textContent = r.txHash || '';
    $('[data-wd-link]').href = LD.txUrl(r.txHash);
    $('[data-wd-link]').hidden = !r.txHash;
    step('done');
    L.openDialog(dlg);
  }
  // kết quả sau khi xác nhận bằng Google
  var result = CW && CW.consumeResult();
  if (result) {
    if (result.kind === 'payout' && result.ok) { showDone(result); L.toast('Đã rút {m}', { vars: { m: fmt.money(Number(result.amount)) } }); }
    else if (result.kind === 'link' && result.ok) L.toast('Đã tạo ví nhận tiền');
    else if (!result.ok) L.toast(result.message || 'Chưa hoàn tất.', { kind: 'error', duration: 7000 });
  }
})();
