/* B8 — Tổng quan nhãn hàng + ví */
(function () {
  'use strict';
  var L = window.L, LD = window.LD, $ = L.$, $$ = L.$$, t = L.t, esc = L.esc, fmt = L.fmt;
  var brand = LD.brands[LD.me.brand];
  var NEW = L.state === 'empty';
  var brandProfile = null;
  try {
    var googleSub = localStorage.getItem('likeness-google-sub');
    brandProfile = LD.databaseEnabled && window.LIKENESS_BOOTSTRAP ? window.LIKENESS_BOOTSTRAP.brandProfile : JSON.parse(localStorage.getItem(googleSub ? 'likeness-brand-profile:' + googleSub : 'likeness-brand-profile') || 'null');
  } catch (e) {}
  $('[data-today]').textContent = fmt.date(LD.NOW);
  $('[data-hello]').textContent = brandProfile && brandProfile.name ? brandProfile.name : brand.name;
  $('[data-hello]').setAttribute('translate', 'no');
  if (LD.databaseEnabled) $('#w-title').textContent = 'Ví Circle · Arc Testnet';

  var lics = LD.licenses.filter(function (l) { return l.brand === brand.id; });
  var licIds = lics.map(function (l) { return l.id; });
  var ads = LD.ads.filter(function (a) { return licIds.indexOf(a.license) > -1; });
  var monthStart = new Date(LD.NOW); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);

  function spentMonth() {
    return ads.filter(function (a) { return a.status === 'done' && a.renderedAt >= +monthStart; })
      .reduce(function (s, a) { return s + LD.license(a.license).price; }, 0);
  }
  function free() { return NEW ? 0 : LD.brandWallet.free; }

  /* ---------- ví ---------- */
  function paintWallet(el) {
    var locked = NEW ? 0 : LD.brandLocked(brand.id);
    var liveAddress = LD.brandWallet.address || '';
    L.html(el,
      '<div class="wallet-grid">' +
        '<div><p class="micro">' + esc(t(LD.databaseEnabled ? 'Số dư Circle' : 'Số dư tự do')) + '</p><p class="earn-amount num">' + (LD.databaseEnabled ? '—' : fmt.usdc(free())) + (LD.databaseEnabled ? '' : '<small>USDC</small>') + '</p><p class="hint">' + esc(t(LD.databaseEnabled ? 'Chưa đồng bộ số dư on-chain.' : 'Dùng được cho giấy phép mới')) + '</p></div>' +
        '<div><p class="micro">' + esc(t('Đang giữ cho giấy phép')) + '</p><p class="stat-value">' + (LD.databaseEnabled ? '—' : fmt.usdc(locked) + '<small>USDC</small>') + '</p><p class="hint">' + esc(t(LD.databaseEnabled ? 'Chưa có hợp đồng escrow được kết nối.' : 'Trả cho creator sau mỗi quảng cáo')) + '</p></div>' +
        '<div><p class="micro">' + esc(t('Đã chi tháng này')) + '</p><p class="stat-value">' + (LD.databaseEnabled ? '—' : fmt.usdc(NEW ? 0 : spentMonth()) + '<small>USDC</small>') + '</p><p class="hint">' + esc(t(LD.databaseEnabled ? 'Số liệu sẽ hiện khi ledger thanh toán được kết nối.' : 'Cho quảng cáo đã hoàn tất')) + '</p></div>' +
      '</div>' +
      (LD.databaseEnabled ? '<p class="hint" style="margin-top:12px">' + esc(liveAddress ? 'Ví Circle · ARC-TESTNET · ' + liveAddress : 'Chưa liên kết ví Circle.') + ' · Nạp/rút và escrow chưa được kết nối.</p>' : '') +
      (free() + locked > 0 ? '<div class="wallet-bar" aria-hidden="true"><span style="flex:' + free() + '"></span><span style="flex:' + locked + '"></span></div>' : ''));
    L.setBalance(LD.databaseEnabled ? 0 : free());
    $('[data-withdraw]').disabled = free() <= 0;
    if (LD.databaseEnabled) $('[data-deposit]').disabled = true;
  }
  L.region($('#wallet-body'), { skeleton: 'stats', load: function () { return 1; }, render: paintWallet });

  /* ---------- số liệu ---------- */
  L.region($('#stats'), {
    skeleton: 'stats',
    load: function () {
      var active = lics.filter(function (l) { return l.status === 'active'; }).length;
      var waiting = ads.filter(function (a) { return a.status === 'pending' && !LD.isOverdue(a); }).length + lics.filter(function (l) { return l.status === 'pending' && !LD.isOverdue(l); }).length;
      var doneMonth = ads.filter(function (a) { return a.status === 'done' && a.renderedAt >= +monthStart; }).length;
      var decided = ads.filter(function (a) { return a.status !== 'pending' && a.status !== 'cancelled'; });
      var rate = decided.length ? decided.filter(function (a) { return a.status !== 'rejected'; }).length / decided.length : 0;
      return NEW ? { active: 0, waiting: 0, doneMonth: 0, rate: null } : { active: active, waiting: waiting, doneMonth: doneMonth, rate: rate };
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
    $('[data-deposit2]').addEventListener('click', openDeposit);
    if (LD.databaseEnabled) $('[data-deposit2]').disabled = true;
  } else {
    /* ---------- việc gần đây ---------- */
    L.region($('#activity'), {
      skeleton: 'list', n: 5,
      load: function () {
        var ev = [];
        ads.forEach(function (a) {
          var cr = LD.creator(LD.license(a.license).creator);
          if (a.status === 'done') ev.push({ at: a.renderedAt, icon: 'check', text: t('Quảng cáo hoàn tất với {c}', { c: cr.name }), href: 'campaigns.html?ad=' + a.id });
          if (a.status === 'pending') ev.push({ at: a.createdAt, icon: 'agent', text: t('Agent đề xuất quảng cáo cho {c}', { c: cr.name }), href: 'campaigns.html?ad=' + a.id });
          if (a.status === 'approved' || a.status === 'rendering') ev.push({ at: a.approvedAt, icon: 'check', text: t('{c} đã duyệt quảng cáo {id}', { c: cr.name, id: a.id }), href: 'campaigns.html?ad=' + a.id });
          if (a.status === 'rejected') ev.push({ at: a.rejectedAt, icon: 'x', text: t('{c} từ chối quảng cáo: {r}', { c: cr.name, r: t(a.reason) }), href: 'campaigns.html?ad=' + a.id });
        });
        lics.forEach(function (l) {
          var cr = LD.creator(l.creator);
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

  /* ---------- nạp tiền ---------- */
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
    depForm.querySelector('[data-dep-go] .btn-label').textContent = t('Bắt đầu nạp');
    depForm.querySelector('[data-dep-go]').dataset.done = '';
    depAmt.disabled = false;
    L.openDialog(dep);
    depAmt.focus();
  }
  $('[data-deposit]').addEventListener('click', openDeposit);
  $$('[data-amt]', dep).forEach(function (c) { c.addEventListener('click', function () { depAmt.value = c.getAttribute('data-amt'); }); });
  dep.addEventListener('cancel', function (e) { if (depBusy) e.preventDefault(); });
  depForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = depForm.querySelector('[data-dep-go]');
    if (btn.dataset.done) { L.closeDialog(dep); return; }
    var v = parseFloat(depAmt.value) || 0;
    if (v < 50) { $('#dep-err').textContent = t('Số tiền nạp tối thiểu là 50 USDC.'); depAmt.setAttribute('aria-invalid', 'true'); depAmt.focus(); return; }
    depAmt.removeAttribute('aria-invalid');
    $('#dep-err').textContent = '';
    depBusy = true; depAmt.disabled = true;
    L.btnLoading(btn, true);
    setStep('approve', 'active', t('Đang chờ ví của bạn xác nhận…'));
    setTimeout(function () {
      setStep('approve', 'done', t('Đã cho phép {m}.', { m: fmt.money(v) }));
      setStep('deposit', 'active', t('Đang nạp vào ví ký quỹ…'));
      setTimeout(function () {
        setStep('deposit', 'done', t('Đã nạp {m}. Số dư tự do đã cập nhật.', { m: fmt.money(v) }));
        LD.brandWallet.free += v;
        L.setDemo('brandFree', LD.brandWallet.free);
        L.btnLoading(btn, false);
        btn.querySelector('.btn-label').textContent = t('Xong');
        btn.dataset.done = '1';
        depBusy = false;
        paintWallet($('#wallet-body'));
        L.toast('Đã nạp {m} vào ví ký quỹ', { vars: { m: fmt.money(v) } });
      }, 1400);
    }, 1300);
  });

  /* ---------- rút tiền ---------- */
  var wd = $('#wd-dlg'), wdForm = $('#bwd-form'), wdAmt = $('#bwd-amount'), wdAddr = $('#bwd-addr');
  $('[data-withdraw]').addEventListener('click', function () {
    wdAmt.value = Math.floor(free());
    $('#bwd-hint').textContent = t('Có thể rút: {m}', { m: fmt.money(free()) });
    $('#bwd-err').textContent = ''; $('#bwd-addr-err').textContent = '';
    L.openDialog(wd);
    wdAmt.focus();
  });
  wdForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var v = parseFloat(wdAmt.value) || 0;
    var ea = v <= 0 ? t('Nhập số tiền lớn hơn 0.') : v > free() ? t('Vượt quá số dư tự do ({m}).', { m: fmt.money(free()) }) : '';
    var eb = /^0x[0-9a-fA-F]{40}$/.test(wdAddr.value.trim()) ? '' : t('Địa chỉ ví gồm 0x và 40 ký tự 0–9, a–f.');
    $('#bwd-err').textContent = ea; $('#bwd-addr-err').textContent = eb;
    if (ea || eb) return;
    L.closeDialog(wd);
    L.confirm({
      title: 'Rút {m} về ví?', vars: { m: fmt.money(v) },
      items: [['Gửi tới {a}.', { a: wdAddr.value.trim().slice(0, 6) + '…' + wdAddr.value.trim().slice(-4) }], 'Giấy phép đang hiệu lực không bị ảnh hưởng.', 'Không thể hủy sau khi xác nhận.'],
      confirmLabel: 'Xác nhận rút tiền',
      onConfirm: function () { return L.wait(1100); }
    }).then(function (ok) {
      if (!ok) return;
      LD.brandWallet.free -= v;
      L.setDemo('brandFree', LD.brandWallet.free);
      paintWallet($('#wallet-body'));
      L.toast('Đã rút {m}', { vars: { m: fmt.money(v) } });
    });
  });
})();
