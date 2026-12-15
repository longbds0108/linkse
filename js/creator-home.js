/* B3 — Tổng quan creator */
(function () {
  'use strict';
  var L = window.L, LD = window.LD, $ = L.$, t = L.t, esc = L.esc, fmt = L.fmt;
  var me = LD.creator(LD.me.creator);
  var first = me.name.split(' ').pop();
  var CW = window.LikenessCircleWallet;
  function brandName(id) { return (LD.brands[id] || { name: t('Nhãn hàng') }).name; }

  $('[data-today]').textContent = fmt.date(LD.NOW);
  $('[data-profile-link]').href = L.url('c/index.html?h=' + me.handle);

  var lics = LD.licenses.filter(function (l) { return l.creator === me.handle; });
  var NEW = !lics.length; // creator mới: chưa nhận đề xuất nào
  $('[data-hello]').innerHTML = esc(t('Chào {name}.', { name: first })) + ' <span class="tone">' + esc(NEW ? t('Hồ sơ đã sẵn sàng.') : t('Hôm nay có việc cho bạn.')) + '</span>';

  // ví nhận tiền: cần có trước khi duyệt giấy phép đầu tiên
  if (!LD.creatorWallet.address) {
    var wb = document.createElement('div');
    wb.className = 'banner banner--warn';
    wb.style.marginBottom = 'clamp(16px,1.8vw,28px)';
    wb.innerHTML = '<span class="banner-ico">' + L.icon('wallet') + '</span><div><strong>' + esc(t('Tạo ví nhận tiền')) + '</strong>' +
      esc(t('Tiền của nhãn hàng được trả thẳng vào ví này sau mỗi quảng cáo. Bạn chỉ cần đăng nhập Google một lần.')) + '</div>' +
      '<button class="btn btn-primary btn-sm" type="button"><span class="btn-label">' + esc(t('Tạo ví')) + '</span><span class="btn-spinner" aria-hidden="true"></span></button>';
    $('#stats').parentNode.insertBefore(wb, $('#stats'));
    var wbtn = wb.querySelector('button');
    wbtn.addEventListener('click', function () {
      if (!CW) { L.toast('Không tải được công cụ tạo ví. Hãy tải lại trang.', { kind: 'error' }); return; }
      L.btnLoading(wbtn, true);
      CW.run({ kind: 'link', returnTo: location.pathname }).catch(function (er) { L.btnLoading(wbtn, false); L.toast(er.message, { kind: 'error' }); });
    });
  }
  var cwResult = CW && CW.consumeResult();
  if (cwResult) {
    if (cwResult.ok && cwResult.kind === 'link') L.toast('Đã tạo ví nhận tiền');
    else if (!cwResult.ok) L.toast(cwResult.message || 'Chưa tạo được ví.', { kind: 'error', duration: 7000 });
  }
  var licIds = lics.map(function (l) { return l.id; });
  var earnings = LD.earningsOf(me.handle);
  var monthStart = new Date(LD.NOW); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);

  function pendingItems() {
    var a = lics.filter(function (l) { return l.status === 'pending' && !LD.isOverdue(l); });
    var b = LD.ads.filter(function (x) { return x.status === 'pending' && licIds.indexOf(x.license) > -1 && !LD.isOverdue(x); });
    return a.concat(b).sort(function (x, y) { return LD.dueAt(x) - LD.dueAt(y); });
  }

  /* ---------- số liệu ---------- */
  L.region($('#stats'), {
    skeleton: 'stats',
    load: function () {
      var month = earnings.filter(function (e) { return e.at >= +monthStart; });
      var active = lics.filter(function (l) { return l.status === 'active'; });
      var pend = pendingItems();
      return { bal: LD.creatorBalance(), month: month.reduce(function (s, e) { return s + e.net; }, 0), monthN: month.length, pend: pend, active: active };
    },
    render: function (el, d) {
      var left = d.active.reduce(function (s, l) { return s + (l.renders - l.used); }, 0);
      el.innerHTML = '<div class="stats">' +
        '<a class="panel stat" href="earnings.html"><p class="micro">' + esc(t('Số dư có thể rút')) + '</p><p class="stat-value">' + fmt.usdc(d.bal) + '<small>USDC</small></p><p class="stat-note">' + esc(t('Rút về ví của bạn bất cứ lúc nào')) + '</p></a>' +
        '<div class="panel stat"><p class="micro">' + esc(t('Thu nhập tháng này')) + '</p><p class="stat-value">' + fmt.usdc(d.month) + '<small>USDC</small></p><p class="stat-note">' + esc(t('{n} quảng cáo hoàn tất', { n: d.monthN })) + '</p></div>' +
        '<a class="panel stat' + (d.pend.length ? ' stat--hot' : '') + '" href="inbox.html"><p class="micro">' + esc(t('Đề xuất chờ duyệt')) + '</p><p class="stat-value">' + d.pend.length + '</p><p class="stat-note">' +
          esc(d.pend.length ? t('Hạn gần nhất: {left}', { left: fmt.left(LD.dueAt(d.pend[0])).toLowerCase() }) : t('Không có gì cần duyệt')) + '</p></a>' +
        '<div class="panel stat"><p class="micro">' + esc(t('Giấy phép đang hiệu lực')) + '</p><p class="stat-value">' + d.active.length + '</p><p class="stat-note">' + esc(t('Còn {n} lần render', { n: left })) + '</p></div>' +
      '</div>';
    }
  });

  if (NEW) {
    $('#dash').hidden = true;
    var link = L.url('c/index.html?h=' + me.handle);
    L.html($('#newbie'),
      '<section class="panel newbie" aria-labelledby="nb-title">' +
        '<div class="newbie-art" aria-hidden="true"><div class="rings"><span style="--i:0"></span><span style="--i:1"></span><span style="--i:2"></span><span style="--i:3"></span><span style="--i:4"></span><i class="rings-pulse"></i><i class="rings-pulse p2"></i></div></div>' +
        '<div class="newbie-copy">' +
          '<p class="micro">Bắt đầu</p>' +
          '<h2 class="section-title newbie-title" id="nb-title">Chia sẻ hồ sơ để nhận đề xuất đầu tiên.</h2>' +
          '<p class="page-lede">Gửi liên kết hồ sơ cho nhãn hàng bạn muốn hợp tác, hoặc đăng lên mạng xã hội. Nhãn hàng thấy giá và điều khoản của bạn, rồi gửi đề xuất về hộp thư.</p>' +
          '<div class="key-reveal newbie-link"><code translate="no">' + esc(link) + '</code><button class="btn btn-primary btn-sm" type="button" data-copy="' + esc(link) + '"><span>Sao chép liên kết</span></button></div>' +
          '<ol class="newbie-steps">' +
            '<li><span class="micro">01</span><span>Kiểm tra lại giá và ngành hàng trong <a class="text-link" style="min-height:0" href="terms.html">Điều khoản</a>.</span></li>' +
            '<li><span class="micro">02</span><span>Bật thông báo để không lỡ hạn duyệt 72 giờ.</span></li>' +
            '<li><span class="micro">03</span><span>Duyệt đề xuất đầu tiên ngay trên điện thoại.</span></li>' +
          '</ol>' +
        '</div>' +
      '</section>');
    setTimeout(function () { var n = $('.newbie'); if (n) n.classList.add('is-in'); }, 400);
    return;
  }

  /* ---------- cần bạn duyệt ---------- */
  L.region($('#need'), {
    skeleton: 'list', n: 4,
    load: function () { return pendingItems().slice(0, 5); },
    isEmpty: function (d) { return !d.length; },
    empty: { kind: 'ok', icon: 'check', title: 'Bạn đã duyệt hết', text: 'Đề xuất mới sẽ hiện ở đây.' },
    render: function (el, items) {
      el.innerHTML = '<ul class="list list--plain">' + items.map(function (i) {
        var isAd = /^AD-/.test(i.id);
        var l = isAd ? LD.license(i.license) : i;
        var br = { name: brandName(l.brand) };
        var left = LD.dueAt(i) - LD.NOW;
        return '<li><a class="row-flex li-link" style="flex:1;min-width:0;--gap:14px" href="inbox.html?tab=' + (isAd ? 'ads' : 'licenses') + '&id=' + i.id + '">' +
          (isAd ? L.adArt(i, { thumb: true, preview: true }) : L.ava(br.name, null, true)) +
          '<span class="li-main"><span class="li-title" translate="no">' + esc(br.name) + '</span><span class="li-sub">' +
          esc(isAd ? t('Quảng cáo · {c}', { c: t(i.caption) }) : t('Giấy phép · {n} lần render · {m}', { n: i.renders, m: fmt.money(i.renders * i.price) })) + '</span></span>' +
          '<span class="due' + (left < 12 * LD.H ? ' is-soon' : '') + '">' + esc(fmt.left(LD.dueAt(i))) + '</span></a></li>';
      }).join('') + '</ul>';
    }
  });

  /* ---------- biểu đồ ---------- */
  L.region($('#chart'), {
    skeleton: 'chart',
    load: function () { return earnings; },
    isEmpty: function (d) { return !d.length; },
    empty: { icon: 'wallet', title: 'Chưa có thu nhập', text: 'Thu nhập hiện ở đây sau quảng cáo đầu tiên.' },
    render: function (el, list) {
      var pts = window.LChart.bucket(list, 30, 'day');
      var sum = pts.reduce(function (s, p) { return s + p.value; }, 0);
      var n = list.filter(function (e) { return e.at > LD.NOW - 30 * LD.D; }).length;
      el.innerHTML = '<div class="chart-sum"><p class="stat-value">' + fmt.usdc(sum) + '<small>USDC</small></p><p class="hint">' + esc(t('từ {n} quảng cáo trong 30 ngày', { n: n })) + '</p></div><div data-bars></div>';
      window.LChart.bars(el.querySelector('[data-bars]'), pts, { ariaLabel: t('Thu nhập theo ngày, 30 ngày gần nhất') });
    }
  });

  /* ---------- giấy phép đang hiệu lực ---------- */
  L.region($('#licenses'), {
    skeleton: 'list', n: 3,
    load: function () { return lics.filter(function (l) { return l.status === 'active'; }).sort(function (a, b) { return a.expiresAt - b.expiresAt; }); },
    isEmpty: function (d) { return !d.length; },
    empty: { icon: 'receipt', title: 'Chưa có giấy phép nào', text: 'Giấy phép bạn duyệt sẽ hiện ở đây.' },
    render: function (el, list) {
      el.innerHTML = '<ul class="list list--plain">' + list.map(function (l) {
        var br = { name: brandName(l.brand) }, soon = l.expiresAt - LD.NOW < 14 * LD.D;
        return '<li><a class="li-link dash-lic" href="license.html?id=' + l.id + '">' + L.ava(br.name, 'sm', true) +
          '<span class="li-main"><span class="row-flex" style="justify-content:space-between;--gap:8px"><span class="li-title" translate="no">' + esc(br.name) + '</span><span class="li-sub num">' + l.used + ' / ' + l.renders + '</span></span>' +
          '<span class="progress' + (l.used / l.renders > 0.75 ? ' progress--warn' : '') + '" style="margin-top:8px" role="progressbar" aria-valuemin="0" aria-valuemax="' + l.renders + '" aria-valuenow="' + l.used + '" aria-label="' + esc(t('Số render đã dùng')) + '"><span style="--v:' + (l.used / l.renders).toFixed(3) + '"></span></span>' +
          '<span class="li-sub' + (soon ? '" style="color:var(--warn)' : '') + '">' + esc(t('Hết hạn {d}', { d: fmt.date(l.expiresAt) })) + '</span></span></a></li>';
      }).join('') + '</ul>';
    }
  });

  /* ---------- hoạt động gần đây ---------- */
  L.region($('#activity'), {
    skeleton: 'list', n: 4,
    load: function () {
      var ev = [];
      earnings.slice(0, 6).forEach(function (e) { ev.push({ at: e.at, icon: 'check', text: t('Render hoàn tất cho {b}', { b: brandName(e.brand) }), amt: '+' + fmt.usdc(e.net) }); });
      lics.forEach(function (l) {
        if (l.approvedAt) ev.push({ at: l.approvedAt, icon: 'receipt', text: t('Giấy phép mới với {b}', { b: brandName(l.brand) }) });
        if (l.revokedAt) ev.push({ at: l.revokedAt, icon: 'x', text: t('Bạn đã thu hồi giấy phép của {b}', { b: brandName(l.brand) }) });
      });
      LD.withdrawals.filter(function (w) { return w.status === 'complete'; }).forEach(function (w) { ev.push({ at: w.at, icon: 'wallet', text: t('Rút tiền về ví'), amt: '−' + fmt.usdc(w.amount) }); });
      return ev.sort(function (a, b) { return b.at - a.at; }).slice(0, 6);
    },
    isEmpty: function (d) { return !d.length; },
    empty: { icon: 'clock', title: 'Chưa có hoạt động', text: '' },
    render: function (el, ev) {
      el.innerHTML = '<ul class="list list--plain">' + ev.map(function (e) {
        return '<li><span class="feed-dot">' + L.icon(e.icon) + '</span><span class="li-main"><span class="li-title" style="font-weight:400">' + esc(e.text) + '</span><span class="li-sub">' + esc(fmt.rel(e.at)) + '</span></span>' + (e.amt ? '<span class="li-amount">' + e.amt + '</span>' : '') + '</li>';
      }).join('') + '</ul>';
    }
  });
})();
