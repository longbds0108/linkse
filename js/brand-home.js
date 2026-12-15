/* B8 — Tổng quan nhãn hàng + ví */
(function () {
  'use strict';
  var L = window.L, LD = window.LD, $ = L.$, $$ = L.$$, t = L.t, esc = L.esc, fmt = L.fmt;
  var brand = LD.brands[LD.me.brand];
  var W = LD.brandWallet;
  var CW = window.LikenessCircleWallet;
  $('[data-today]').textContent = fmt.date(LD.NOW);
  $('[data-hello]').textContent = brand.name;
  $('[data-hello]').setAttribute('translate', 'no');

  var lics = LD.licenses.filter(function (l) { return l.brand === brand.id; });
  var licIds = lics.map(function (l) { return l.id; });
  var ads = LD.ads.filter(function (a) { return licIds.indexOf(a.license) > -1; });
  var NEW = !lics.length && !LD.agents.length && !W.deposits.length;
  var monthStart = new Date(LD.NOW); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);

  function spentMonth() {
    return ads.filter(function (a) { return a.status === 'done' && a.renderedAt >= +monthStart; })
      .reduce(function (s, a) { return s + (a.gross || LD.license(a.license).price); }, 0);
  }
  function free() { return W.free || 0; }
  function hasWallet() { return Boolean(W.address); }

  /* ---------- ví: số dư đọc trực tiếp từ hợp đồng ký quỹ trên Arc ---------- */
  function paintWallet(el) {
    var locked = LD.brandLocked(brand.id) || 0;
    var unknown = hasWallet() && !W.live;
    var foot;
    if (!hasWallet()) {
      foot = '<div class="wallet-foot"><span class="grow hint">' + esc(t('Chưa kết nối ví Circle. Kết nối để nạp tiền và trả cho creator.')) + '</span>' +
        '<button class="btn btn-primary btn-sm" type="button" data-link-wallet><span class="btn-label">' + esc(t('Kết nối ví Circle')) + '</span><span class="btn-spinner" aria-hidden="true"></span></button></div>';
    } else {
      foot = '<div class="wallet-foot"><span class="grow"><span class="micro">' + esc(t('Ví Circle · Arc Testnet')) + '</span><br>' +
        '<span class="addr" translate="no">' + esc(fmt.short(W.address, 8)) + '</span> · <span>' + esc(t('Chưa nạp: {m}', { m: W.usdc == null ? '—' : fmt.money(W.usdc) })) + '</span></span>' +
        '<button class="text-link" type="button" data-copy="' + esc(W.address) + '" style="border:0;background:none;cursor:pointer">' + L.icon('copy', ' style="width:14px;height:14px"') + '<span>' + esc(t('Sao chép')) + '</span></button>' +
        '<a class="text-link" href="' + esc(LD.addressUrl(W.address)) + '" target="_blank" rel="noopener"><span>' + esc(t('Xem trên Arc')) + '</span>' + L.icon('external', ' style="width:14px;height:14px"') + '</a>' +
        '<a class="text-link" href="https://faucet.circle.com" target="_blank" rel="noopener"><span>' + esc(t('Nhận USDC thử nghiệm')) + '</span>' + L.icon('external', ' style="width:14px;height:14px"') + '</a></div>';
    }
    L.html(el,
      '<div class="wallet-grid">' +
        '<div><p class="micro">' + esc(t('Số dư tự do')) + '</p><p class="earn-amount num">' + (unknown ? '—' : fmt.usdc(free())) + '<small>USDC</small></p><p class="hint">' + esc(t(unknown ? 'Không đọc được số dư từ mạng Arc. Tải lại trang sau ít phút.' : 'Dùng được cho giấy phép mới')) + '</p></div>' +
        '<div><p class="micro">' + esc(t('Đang giữ cho giấy phép')) + '</p><p class="stat-value">' + fmt.usdc(locked) + '<small>USDC</small></p><p class="hint">' + esc(t('Trả cho creator sau mỗi quảng cáo')) + '</p></div>' +
        '<div><p class="micro">' + esc(t('Đã chi tháng này')) + '</p><p class="stat-value">' + fmt.usdc(spentMonth()) + '<small>USDC</small></p><p class="hint">' + esc(t('Cho quảng cáo đã hoàn tất')) + '</p></div>' +
      '</div>' +
      (free() + locked > 0 ? '<div class="wallet-bar" aria-hidden="true"><span style="flex:' + free() + '"></span><span style="flex:' + locked + '"></span></div>' : '') + foot);
    L.setBalance(free());
    $('[data-withdraw]').disabled = !hasWallet() || free() <= 0;
    $('[data-deposit]').disabled = !hasWallet();
    var lk = el.querySelector('[data-link-wallet]');
    if (lk) lk.addEventListener('click', function () { linkWallet(lk); });
  }
  function linkWallet(btn) {
    if (!CW) { L.toast('Circle Wallet SDK chưa tải được. Hãy tải lại trang rồi thử lại.', { kind: 'error' }); return; }
    if (btn) L.btnLoading(btn, true);
    CW.run({ kind: 'link', returnTo: '/brand/index.html#wallet' }).catch(function (e) {
      if (btn) L.btnLoading(btn, false);
      L.toast(e.message, { kind: 'error' });
    });
  }
  L.region($('#wallet-body'), { skeleton: 'stats', load: function () { return 1; }, render: paintWallet });

  // kết quả trả về sau khi xác nhận trong Circle
  var result = CW && CW.consumeResult();
  if (result) {
    if (!result.ok) L.toast(result.message || 'Circle chưa hoàn tất thao tác.', { kind: 'error', duration: 7000 });
    else if (result.kind === 'deposit') L.toast('Đã nạp {m} vào ví ký quỹ', { vars: { m: fmt.money(Number(result.amount)) } });
    else if (result.kind === 'withdraw') L.toast('Đã rút {m}', { vars: { m: fmt.money(Number(result.amount)) } });
    else if (result.kind === 'link') L.toast('Đã kết nối ví Circle');
  }

  /* ---------- số liệu ---------- */
  L.region($('#stats'), {
    skeleton: 'stats',
    load: function () {
      var active = lics.filter(function (l) { return l.status === 'active'; }).length;
      var waiting = ads.filter(function (a) { return a.status === 'pending' && !LD.isOverdue(a); }).length + lics.filter(function (l) { return l.status === 'pending' && !LD.isOverdue(l); }).length;
      var doneMonth = ads.filter(function (a) { return a.status === 'done' && a.renderedAt >= +monthStart; }).length;
      var decided = ads.filter(function (a) { return a.status !== 'pending' && a.status !== 'cancelled'; });
      var rate = decided.length ? decided.filter(function (a) { return a.status !== 'rejected'; }).length / decided.length : 0;
      return { active: active, waiting: waiting, doneMonth: doneMonth, rate: decided.length ? rate : null };
    },
    render: function (el, d) {
      el.innerHTML = '<div class="stats">' +
        '<a class="panel stat" href="campaigns.html"><p class="micro">' + esc(t('Giấy phép đang hiệu lực')) + '</p><p class="stat-value">' + d.active + '</p><p class="stat-note">' + esc(t('Với {n} creator', { n: d.active })) + '</p></a>' +
        '<a class="panel stat" href="campaigns.html"><p class="micro">' + esc(t('Chờ creator duyệt')) + '</p><p class="stat-value">' + d.waiting + '</p><p class="stat-note">' + esc(t('Giấy phép và quảng cáo')) + '</p></a>' +
        '<div class="panel stat"><p class="micro">' + esc(t('Hoàn tất tháng này')) + '</p><p class="stat-value">' + d.doneMonth + '</p><p class="stat-note">' + esc(t('Quảng cáo sẵn sàng tải về')) + '</p></div>' +
        '<div class="panel stat"><p class="micro">' + esc(t('Tỉ lệ được duyệt')) + '</p><p class="stat-value">' + (d.rate == null ? '—' : fmt.pct(d.rate)) + '</p><p class="stat-note">' + esc(t('Quảng cáo được creator đồng ý')) + '</p></div>' +
      '</div>';
    }
  });

  if (NEW) {
    $('#lower').hidden = true;
    L.html($('#guide'),
      '<section class="panel guide" aria-labelledby="g-title" style="margin-top:clamp(16px,1.8vw,28px)">' +
        '<div class="panel-head"><h2 class="panel-title" id="g-title">Bắt đầu trong 3 bước</h2><span class="micro">Khoảng 10 phút</span></div>' +
        '<ol class="guide-steps">' +
          '<li><span class="guide-n">01</span><h3>Nạp tiền vào ví ký quỹ</h3><p>Tiền chỉ được trả cho creator khi quảng cáo đã hoàn tất.</p><button class="btn btn-primary btn-sm" type="button" data-deposit2><span>Nạp tiền</span></button></li>' +
          '<li><span class="guide-n">02</span><h3>Tạo agent và đặt hạn mức</h3><p>Agent AI đề xuất giấy phép và quảng cáo thay bạn, không vượt hạn mức.</p><a class="btn btn-soft btn--plain btn-sm" href="agents.html">Tạo agent</a></li>' +
          '<li><span class="guide-n">03</span><h3>Tìm creator phù hợp</h3><p>Lọc theo ngành hàng, kênh phát và giá mỗi lần render.</p><a class="btn btn-soft btn--plain btn-sm" href="creators.html">Tìm creator</a></li>' +
        '</ol>' +
      '</section>');
    $('[data-deposit2]').addEventListener('click', function () { if (hasWallet()) openDeposit(); else linkWallet(); });
  } else {
    /* ---------- việc gần đây ---------- */
    L.region($('#activity'), {
      skeleton: 'list', n: 5,
      load: function () {
        var ev = [];
        ads.forEach(function (a) {
          var cr = LD.creator(LD.license(a.license).creator) || { name: LD.license(a.license).creator };
          if (a.status === 'done') ev.push({ at: a.renderedAt, icon: 'check', text: t('Quảng cáo hoàn tất với {c}', { c: cr.name }), href: 'campaigns.html?ad=' + a.id });
          if (a.status === 'pending') ev.push({ at: a.createdAt, icon: 'agent', text: t('Agent đề xuất quảng cáo cho {c}', { c: cr.name }), href: 'campaigns.html?ad=' + a.id });
          if (a.status === 'approved' || a.status === 'rendering') ev.push({ at: a.approvedAt, icon: 'check', text: t('{c} đã duyệt quảng cáo {id}', { c: cr.name, id: a.id }), href: 'campaigns.html?ad=' + a.id });
          if (a.status === 'rejected') ev.push({ at: a.rejectedAt, icon: 'x', text: t('{c} từ chối quảng cáo: {r}', { c: cr.name, r: t(a.reason) }), href: 'campaigns.html?ad=' + a.id });
        });
        lics.forEach(function (l) {
          var cr = LD.creator(l.creator) || { name: l.creator };
          if (l.revokedAt) ev.push({ at: l.revokedAt, icon: 'x', text: t('{c} thu hồi giấy phép, {m} đã hoàn về ví', { c: cr.name, m: fmt.money(l.refunded || 0) }), href: 'campaigns.html' });
          if (l.status === 'pending') ev.push({ at: l.proposedAt, icon: 'agent', text: t('Agent đề xuất giấy phép cho {c}', { c: cr.name }), href: 'campaigns.html' });
        });
        return ev.sort(function (a, b) { return b.at - a.at; }).slice(0, 7);
      },
      isEmpty: function (d) { return !d.length; },
      empty: { icon: 'clock', title: 'Chưa có hoạt động', text: 'Đề xuất của agent và phản hồi của creator sẽ hiện ở đây.' },
      render: function (el, ev) {
        el.innerHTML = '<ul class="list list--plain">' + ev.map(function (e) {
          return '<li><span class="feed-dot">' + L.icon(e.icon) + '</span><a class="li-main li-link" href="' + e.href + '"><span class="li-title" style="font-weight:400">' + esc(e.text) + '</span><span class="li-sub">' + esc(fmt.rel(e.at)) + '</span></a></li>';
        }).join('') + '</ul>';
      }
    });

    /* ---------- hạn mức agent ---------- */
    L.region($('#agents'), {
      skeleton: 'list', n: 3,
      load: function () { return LD.agents; },
      isEmpty: function (d) { return !d.length; },
      empty: { icon: 'agent', title: 'Chưa có agent', text: 'Tạo agent để đề xuất giấy phép tự động.' },
      render: function (el, list) {
        el.innerHTML = '<ul class="list list--plain">' + list.map(function (a) {
          var v = a.limit ? a.used / a.limit : 0;
          return '<li style="display:block"><div class="row-flex" style="justify-content:space-between"><span class="li-title" translate="no">' + esc(a.name) + '</span><span class="micro">' + esc(t(a.active ? 'Đang bật' : 'Tạm dừng')) + '</span></div>' +
            '<span class="progress' + (v > 0.85 ? ' progress--warn' : '') + '" style="margin-top:10px" role="progressbar" aria-valuemin="0" aria-valuemax="' + a.limit + '" aria-valuenow="' + a.used + '" aria-label="' + esc(t('Hạn mức đã dùng')) + '"><span style="--v:' + v.toFixed(3) + '"></span></span>' +
            '<p class="progress-label"><span>' + esc(t('Đã dùng {u}', { u: fmt.money(a.used) })) + '</span><span>' + esc(t('Hạn mức {l}', { l: fmt.money(a.limit) })) + '</span></p></li>';
        }).join('') + '</ul>';
      }
    });
  }

  /* ---------- nạp tiền: duyệt trong Circle, máy chủ kiểm tra sự kiện Deposited trên Arc ---------- */
  var dep = $('#dep-dlg'), depForm = $('#dep-form'), depAmt = $('#dep-amount'), depBusy = false;
  function setStep(name, st, sub) {
    var li = dep.querySelector('[data-s="' + name + '"]');
    li.className = st ? 'is-' + st : '';
    if (sub) li.querySelector('[data-sub]').textContent = sub;
  }
  function openDeposit() {
    setStep('approve', '', t('Ví của bạn xác nhận cho Likeness chuyển đúng số tiền này.'));
    setStep('deposit', '', t('Tiền chuyển vào ví ký quỹ trên mạng Arc.'));
    $('#dep-err').textContent = '';
    $('#dep-hint').textContent = W.usdc == null ? '' : t('Ví Circle đang có {m}.', { m: fmt.money(W.usdc) });
    depAmt.disabled = false;
    L.openDialog(dep);
    depAmt.focus();
  }
  $('[data-deposit]').addEventListener('click', openDeposit);
  $$('[data-amt]', dep).forEach(function (c) { c.addEventListener('click', function () { depAmt.value = c.getAttribute('data-amt'); }); });
  dep.addEventListener('cancel', function (e) { if (depBusy) e.preventDefault(); });
  function amountText(v) { return String(Math.round(v * 1e6) / 1e6); }
  depForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = depForm.querySelector('[data-dep-go]');
    var v = parseFloat(depAmt.value) || 0;
    var err = v <= 0 ? t('Nhập số tiền lớn hơn 0.')
      : W.usdc != null && v > W.usdc + 1e-9 ? t('Ví Circle chỉ có {m}. Nhận thêm USDC thử nghiệm rồi nạp lại.', { m: fmt.money(W.usdc) }) : '';
    if (err) { $('#dep-err').textContent = err; depAmt.setAttribute('aria-invalid', 'true'); depAmt.focus(); return; }
    depAmt.removeAttribute('aria-invalid');
    $('#dep-err').textContent = '';
    depBusy = true; depAmt.disabled = true;
    L.btnLoading(btn, true);
    setStep('approve', 'active', t('Đang mở Circle để bạn xác nhận…'));
    CW.run({ kind: 'deposit', amount: amountText(v), returnTo: '/brand/index.html#wallet' }).catch(function (er) {
      depBusy = false; depAmt.disabled = false;
      L.btnLoading(btn, false);
      setStep('approve', '', t('Ví của bạn xác nhận cho Likeness chuyển đúng số tiền này.'));
      $('#dep-err').textContent = er.message;
    });
  });

  /* ---------- rút tiền: từ ký quỹ về lại ví Circle của nhãn hàng ---------- */
  var wd = $('#wd-dlg'), wdForm = $('#bwd-form'), wdAmt = $('#bwd-amount');
  $('[data-withdraw]').addEventListener('click', function () {
    wdAmt.value = amountText(Math.floor(free() * 100) / 100);
    $('#bwd-hint').textContent = t('Có thể rút: {m}', { m: fmt.money(free()) });
    $('#bwd-addr').textContent = W.address;
    $('#bwd-err').textContent = '';
    L.openDialog(wd);
    wdAmt.focus();
  });
  wdForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var v = parseFloat(wdAmt.value) || 0;
    var ea = v <= 0 ? t('Nhập số tiền lớn hơn 0.') : v > free() + 1e-9 ? t('Vượt quá số dư tự do ({m}).', { m: fmt.money(free()) }) : '';
    $('#bwd-err').textContent = ea;
    if (ea) return;
    var btn = wdForm.querySelector('[type="submit"]');
    L.btnLoading(btn, true);
    CW.run({ kind: 'withdraw', amount: amountText(v), returnTo: '/brand/index.html#wallet' }).catch(function (er) {
      L.btnLoading(btn, false);
      $('#bwd-err').textContent = er.message;
    });
  });
})();
