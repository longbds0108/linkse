/* B5 — Hộp thư duyệt (trang creator dùng nhiều nhất; phải duyệt nhanh trên điện thoại) */
(function () {
  'use strict';
  var L = window.L, LD = window.LD, $ = L.$, $$ = L.$$, t = L.t, esc = L.esc, fmt = L.fmt;
  var me = LD.creator(LD.me.creator);
  var inbox = $('#inbox'), listEl = $('#list'), detailEl = $('#detail');
  var mobile = window.matchMedia('(max-width: 860px)');

  var state = {
    tab: L.params.get('tab') === 'ads' ? 'ads' : 'licenses',
    brand: '',
    soon: false,
    id: L.params.get('id') || null
  };
  if (state.id && /^AD-/.test(state.id)) state.tab = 'ads';

  /* ---------- data ---------- */
  function myLicenses() { return LD.licenses.filter(function (l) { return l.creator === me.handle; }); }
  function brandOf(item) { return item.brand || LD.license(item.license).brand; }
  function brandInfo(id) { return LD.brands[id] || { name: t('Nhãn hàng'), category: '' }; }
  var CW = window.LikenessCircleWallet;
  function hasWallet() { return Boolean(LD.creatorWallet.address); }
  function walletBanner() {
    return '<div class="banner banner--warn"><span class="banner-ico">' + L.icon('wallet') + '</span><div><strong>' + esc(t('Tạo ví nhận tiền trước khi duyệt')) + '</strong>' +
      esc(t('Tiền của nhãn hàng được giữ và trả thẳng vào ví này. Bạn chỉ cần đăng nhập Google một lần.')) + '</div>' +
      '<button class="btn btn-primary btn-sm" type="button" data-make-wallet><span class="btn-label">' + esc(t('Tạo ví')) + '</span><span class="btn-spinner" aria-hidden="true"></span></button></div>';
  }
  function makeWallet(btn) {
    if (!CW) { L.toast('Không tải được công cụ tạo ví. Hãy tải lại trang.', { kind: 'error' }); return; }
    if (btn) L.btnLoading(btn, true);
    CW.run({ kind: 'link', returnTo: location.pathname + location.search }).catch(function (e) {
      if (btn) L.btnLoading(btn, false);
      L.toast(e.message, { kind: 'error' });
    });
  }
  var cwResult = CW && CW.consumeResult();
  if (cwResult && cwResult.kind === 'link') {
    if (cwResult.ok) L.toast('Đã tạo ví nhận tiền. Bạn có thể duyệt đề xuất.');
    else L.toast(cwResult.message || 'Chưa tạo được ví.', { kind: 'error', duration: 7000 });
  }
  function pool(tab) {
    var ids = myLicenses().map(function (l) { return l.id; });
    var src = tab === 'licenses'
      ? myLicenses().filter(function (l) { return l.status === 'pending'; })
      : LD.ads.filter(function (a) { return a.status === 'pending' && ids.indexOf(a.license) > -1; });
    return src.slice().sort(function (a, b) {
      var oa = LD.isOverdue(a), ob = LD.isOverdue(b);
      if (oa !== ob) return oa ? 1 : -1;
      return LD.dueAt(a) - LD.dueAt(b);
    });
  }
  function visible() {
    return pool(state.tab).filter(function (i) {
      if (state.brand && brandOf(i) !== state.brand) return false;
      if (state.soon && (LD.isOverdue(i) || LD.dueAt(i) - LD.NOW > 24 * LD.H)) return false;
      return true;
    });
  }
  function live(tab) { return pool(tab).filter(function (i) { return !LD.isOverdue(i); }).length; }

  /* ---------- toolbar ---------- */
  var tabs = $$('[data-tab]');
  function paintTabs() {
    tabs.forEach(function (b) {
      var on = b.getAttribute('data-tab') === state.tab;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    inbox.setAttribute('aria-labelledby', 'tab-' + state.tab);
    ['licenses', 'ads'].forEach(function (k) { var c = $('[data-count="' + k + '"]'); c.textContent = live(k); });
  }
  tabs.forEach(function (b, i) {
    b.addEventListener('click', function () { if (state.tab === b.getAttribute('data-tab')) return; state.tab = b.getAttribute('data-tab'); state.id = null; closeDetailMobile(); paint(); });
    b.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      var o = tabs[(i + 1) % 2]; o.focus(); o.click();
    });
  });
  var brandSel = $('#f-brand');
  var brandIds = {};
  pool('licenses').concat(pool('ads')).forEach(function (i) { brandIds[brandOf(i)] = 1; });
  Object.keys(brandIds).forEach(function (id) {
    var o = document.createElement('option'); o.value = id; o.textContent = brandInfo(id).name; o.setAttribute('translate', 'no'); brandSel.appendChild(o);
  });
  brandSel.addEventListener('change', function () { state.brand = brandSel.value; state.id = null; paint(); });
  var soonBtn = $('[data-soon]');
  soonBtn.addEventListener('click', function () { state.soon = !state.soon; soonBtn.setAttribute('aria-pressed', String(state.soon)); state.id = null; paint(); });

  /* ---------- list ---------- */
  function dueHtml(i) {
    var due = LD.dueAt(i), left = due - LD.NOW;
    var cls = left <= 0 ? ' is-over' : left < 12 * LD.H ? ' is-soon' : '';
    return '<span class="due' + cls + '">' + esc(left <= 0 ? t('Đã hết hạn') : fmt.left(due)) + '</span>';
  }
  function listItem(i) {
    var isAd = state.tab === 'ads';
    var l = isAd ? LD.license(i.license) : i;
    var br = brandInfo(l.brand);
    var lead = isAd ? L.adArt(i, { thumb: true, preview: true }) : L.ava(br.name, null, true);
    var sub = isAd ? i.caption : t(i.purpose);
    return '<li><button class="inbox-item' + (LD.isOverdue(i) ? ' is-expired' : '') + '" type="button" data-id="' + i.id + '"' + (i.id === state.id ? ' aria-current="true"' : '') + '>' + lead +
      '<span class="li-main"><span class="li-title" translate="no">' + esc(br.name) + '</span><span class="li-sub inbox-sub">' + esc(sub) + '</span></span>' +
      '<span class="li-end">' + dueHtml(i) + (isAd ? '<span class="li-amount">+' + fmt.usdc(LD.net(l.price)) + '</span>' : '<span class="li-sub num">' + esc(t('{n} lần', { n: i.renders })) + '</span>') + '</span></button></li>';
  }

  function paint() {
    paintTabs();
    var items = visible();
    if (!items.length) {
      var filtered = state.brand || state.soon;
      L.html(listEl, '<li class="panel panel--flat">' + L.emptyState(filtered
        ? { icon: 'search', title: 'Không có đề xuất khớp bộ lọc', text: 'Thử bỏ bộ lọc để xem tất cả đề xuất.', action: '<button class="btn btn-soft btn--plain" type="button" data-clear>' + esc(t('Bỏ bộ lọc')) + '</button>' }
        : { kind: 'ok', icon: 'check', title: state.tab === 'ads' ? 'Không còn quảng cáo nào chờ duyệt' : 'Không còn giấy phép nào chờ duyệt', text: 'Bạn đã xem hết đề xuất. Chúng tôi sẽ báo qua email và điện thoại khi có đề xuất mới.' }) + '</li>');
      var clr = listEl.querySelector('[data-clear]');
      if (clr) clr.addEventListener('click', function () { state.brand = ''; state.soon = false; brandSel.value = ''; soonBtn.setAttribute('aria-pressed', 'false'); paint(); });
      detailEl.innerHTML = '';
      detailEl.parentElement.hidden = true;
      inbox.classList.add('is-empty');
      return;
    }
    inbox.classList.remove('is-empty');
    detailEl.parentElement.hidden = false;
    if (!state.id || !items.some(function (i) { return i.id === state.id; })) state.id = mobile.matches && !inbox.classList.contains('is-detail') ? null : items[0].id;
    L.html(listEl, items.map(listItem).join(''));
    if (state.id) renderDetail(items.filter(function (i) { return i.id === state.id; })[0], items);
  }
  listEl.addEventListener('click', function (e) {
    var b = e.target.closest('[data-id]');
    if (!b) return;
    select(b.getAttribute('data-id'), true);
  });
  function select(id, focus) {
    state.id = id;
    $$('.inbox-item', listEl).forEach(function (b) { if (b.getAttribute('data-id') === id) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    var items = visible();
    renderDetail(items.filter(function (i) { return i.id === id; })[0], items);
    if (mobile.matches) openDetailMobile();
    if (focus) detailEl.focus({ preventScroll: !mobile.matches });
    history.replaceState(null, '', '?tab=' + state.tab + '&id=' + id);
  }
  function openDetailMobile() { inbox.classList.add('is-detail'); document.body.classList.add('has-action-bar'); window.scrollTo(0, 0); }
  function closeDetailMobile() { inbox.classList.remove('is-detail'); document.body.classList.remove('has-action-bar'); }

  /* ---------- detail ---------- */
  function check(label, value, ok, why) {
    return '<div><span class="k">' + esc(t(label)) + '</span><span class="v">' + esc(value) + '<span class="mark mark--' + (ok ? 'ok' : 'no') + '" role="img" aria-label="' + esc(ok ? t('Khớp') : t('Không khớp')) + '"' + (why ? ' title="' + esc(why) + '"' : '') + '>' + L.icon(ok ? 'check' : 'x') + '</span></span></div>';
  }

  function renderDetail(item, items) {
    if (!item) { detailEl.innerHTML = ''; return; }
    var isAd = /^AD-/.test(item.id);
    var lic = isAd ? LD.license(item.license) : item;
    var br = brandInfo(lic.brand);
    var over = LD.isOverdue(item);
    var idx = items.indexOf(item);
    var nav = '<div class="detail-nav"><button class="text-link detail-back" type="button" data-back>' + L.icon('back') + '<span>' + esc(t('Danh sách')) + '</span></button>' +
      '<span class="spacer"></span><span class="micro num">' + (idx + 1) + ' / ' + items.length + '</span>' +
      '<button class="icon-btn icon-btn--sm" type="button" data-step="-1" aria-label="' + esc(t('Đề xuất trước')) + '"' + (idx <= 0 ? ' disabled' : '') + '>' + L.icon('back') + '</button>' +
      '<button class="icon-btn icon-btn--sm" type="button" data-step="1" aria-label="' + esc(t('Đề xuất tiếp theo')) + '"' + (idx >= items.length - 1 ? ' disabled' : '') + '>' + L.icon('arrow') + '</button></div>';
    var head = '<header class="detail-head">' + L.ava(br.name, null, true) + '<div class="li-main"><h2 class="panel-title" translate="no">' + esc(br.name) + '</h2>' +
      '<p class="li-sub">' + (br.category ? '<span>' + esc(L.catLabel(br.category)) + '</span>' : '') + (lic.agent && lic.agent !== br.name ? '<span>' + esc(t('Agent: {a}', { a: lic.agent })) + '</span>' : '') + '</p></div>' + dueHtml(item) + '</header>';
    var overdue = over ? '<div class="banner banner--warn"><span class="banner-ico">' + L.icon('clock') + '</span><div><strong>' + esc(t('Đề xuất đã hết hạn duyệt')) + '</strong>' + esc(t('Đề xuất này đã quá 72 giờ nên không thể duyệt nữa. Nhãn hàng cần gửi lại nếu vẫn muốn hợp tác.')) + '</div></div>' : '';
    var needWallet = !over && !isAd && !hasWallet();
    var actions = over ? '' : needWallet ? walletBanner() :
      '<div class="detail-actions action-bar"><button class="btn btn-ghost" type="button" data-reject>' + esc(t('Từ chối')) + '</button>' +
      '<button class="btn btn-primary" type="button" data-approve><span class="btn-label">' + esc(isAd ? t('Duyệt quảng cáo') : t('Duyệt giấy phép')) + '</span><span class="btn-spinner" aria-hidden="true"></span></button></div>';
    var body;

    if (!isAd) {
      var total = lic.renders * lic.price;
      var catOk = me.categories.indexOf(lic.category) > -1;
      var badCh = lic.channels.filter(function (c) { return me.channels.indexOf(c) < 0; });
      var rows = [
        check('Giá mỗi lần render', fmt.money(lic.price), lic.price >= me.price, t('Giá của bạn: {p}', { p: fmt.money(me.price) })),
        check('Ngành hàng', L.catLabel(lic.category), catOk),
        check('Kênh phát', L.chList(lic.channels), !badCh.length),
        check('Số render', String(lic.renders), lic.renders <= me.maxRenders, t('Tối đa: {n}', { n: me.maxRenders })),
        check('Thời hạn', t('{n} ngày', { n: lic.days }), lic.days <= me.maxDays, t('Tối đa: {n} ngày', { n: me.maxDays })),
        check('Danh mục cấm', t('Không thuộc danh mục cấm'), true)
      ];
      var bad = (lic.price < me.price) + !catOk + (badCh.length ? 1 : 0) + (lic.renders > me.maxRenders) + (lic.days > me.maxDays);
      item._mismatch = bad;
      body =
        '<p class="detail-purpose">' + esc(t(lic.purpose)) + '</p>' +
        '<div class="grid grid-2 detail-split">' +
          '<dl class="kv">' +
            '<div><dt>' + esc(t('Ngành hàng')) + '</dt><dd>' + esc(L.catLabel(lic.category)) + '</dd></div>' +
            '<div><dt>' + esc(t('Kênh phát')) + '</dt><dd>' + esc(L.chList(lic.channels)) + '</dd></div>' +
            '<div><dt>' + esc(t('Số lần render')) + '</dt><dd class="num">' + lic.renders + '</dd></div>' +
            '<div><dt>' + esc(t('Thời hạn')) + '</dt><dd>' + esc(t('{n} ngày', { n: lic.days })) + '</dd></div>' +
            '<div><dt>' + esc(t('Bạn nhận mỗi lần')) + '</dt><dd class="num">' + fmt.money(LD.net(lic.price)) + '</dd></div>' +
            '<div><dt>' + esc(t('Mã giấy phép')) + '</dt><dd translate="no">' + esc(lic.id) + '</dd></div>' +
          '</dl>' +
          '<div class="well detail-total"><p class="micro">' + esc(t('Tổng tiền sẽ được giữ')) + '</p><p class="stat-value">' + fmt.usdc(total) + '<small>USDC</small></p>' +
          '<p class="hint">' + esc(t('Nhãn hàng đặt sẵn số tiền này khi bạn duyệt. Bạn nhận dần sau mỗi quảng cáo hoàn tất.')) + '</p></div>' +
        '</div>' +
        '<section class="detail-check" aria-labelledby="ck-' + lic.id + '"><h3 class="micro" id="ck-' + lic.id + '">' + esc(t('Đối chiếu với điều khoản của bạn')) + '</h3>' +
          (bad ? '<div class="banner banner--warn"><span class="banner-ico">' + L.icon('alert') + '</span><div><strong>' + esc(t('{n} mục không khớp điều khoản hiện tại', { n: bad })) + '</strong>' + esc(t('Đề xuất được gửi theo điều khoản phiên bản {v}, trước khi bạn thay đổi. Chỉ duyệt nếu bạn đồng ý ngoại lệ này.', { v: lic.termsVersion })) + '</div></div>' : '') +
          '<div class="kv kv--check">' + rows.join('') + '</div></section>';
    } else {
      var used = lic.used + LD.ads.filter(function (a) { return a.license === lic.id && (a.status === 'approved' || a.status === 'rendering'); }).length;
      body =
        '<div class="grid grid-2 detail-split detail-ad">' +
          '<div>' + L.adArt(item, { preview: true, label: t('Bản xem trước có watermark') }) + '</div>' +
          '<div class="stack" style="--gap:18px">' +
            '<div><p class="micro" style="margin-bottom:6px">' + esc(t('Lời quảng cáo')) + '</p><p class="detail-purpose">“' + esc(t(item.caption)) + '”</p></div>' +
            (item.script ? '<div><p class="micro" style="margin-bottom:6px">' + esc(t('Kịch bản')) + '</p><p class="secondary" style="font-size:14px">' + esc(t(item.script)) + '</p></div>' : '') +
            '<div class="well detail-total"><p class="micro">' + esc(t('Bạn nhận được nếu duyệt')) + '</p><p class="stat-value">' + fmt.usdc(LD.net(lic.price)) + '<small>USDC</small></p><p class="hint">' + esc(t('Chuyển vào số dư ngay khi bạn duyệt.')) + '</p></div>' +
            '<dl class="kv">' +
              '<div><dt>' + esc(t('Kênh phát')) + '</dt><dd>' + esc(L.chLabel(item.channel)) + '</dd></div>' +
              '<div><dt>' + esc(t('Định dạng')) + '</dt><dd>' + esc(item.format) + '</dd></div>' +
              '<div><dt>' + esc(t('Giấy phép')) + '</dt><dd><a class="text-link" style="min-height:0" href="' + L.url('creator/license.html?id=' + lic.id) + '">' + esc(lic.id) + '</a></dd></div>' +
              '<div><dt>' + esc(t('Số render còn lại')) + '</dt><dd class="num">' + Math.max(0, lic.renders - used) + ' / ' + lic.renders + '</dd></div>' +
            '</dl>' +
          '</div>' +
        '</div>';
    }

    L.html(detailEl, nav + head + overdue + body + actions + (mobile.matches ? '<p class="hint swipe-hint">' + esc(t('Vuốt sang trái hoặc phải để chuyển đề xuất')) + '</p>' : ''));
    var ap = detailEl.querySelector('[data-approve]');
    if (ap) ap.addEventListener('click', function () { approve(item, ap); });
    var rj = detailEl.querySelector('[data-reject]');
    if (rj) rj.addEventListener('click', function () { openReject(item); });
    var mw = detailEl.querySelector('[data-make-wallet]');
    if (mw) mw.addEventListener('click', function () { makeWallet(mw); });
    detailEl.querySelector('[data-back]').addEventListener('click', function () { closeDetailMobile(); state.id = null; var b = listEl.querySelector('[aria-current="true"]'); if (b) b.focus(); });
    $$('[data-step]', detailEl).forEach(function (b) { b.addEventListener('click', function () { step(+b.getAttribute('data-step')); }); });
  }

  function step(dir) {
    var items = visible();
    var i = items.map(function (x) { return x.id; }).indexOf(state.id);
    var n = items[i + dir];
    if (n) select(n.id, false);
  }
  // vuốt trên điện thoại
  var sx = null, sy = null;
  detailEl.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  detailEl.addEventListener('touchend', function (e) {
    if (sx === null) return;
    var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    sx = null;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
  });

  /* ---------- duyệt ---------- */
  function afterDecision(item, msg, vars) {
    var items = visible();
    L.refreshShellCounts();
    var nextItem = items.filter(function (i) { return !LD.isOverdue(i); })[0];
    state.id = nextItem ? nextItem.id : null;
    if (!nextItem) closeDetailMobile();
    paint();
    L.toast(msg, { vars: vars });
    if (nextItem && mobile.matches) openDetailMobile();
  }
  // duyệt ngoại lệ (đề xuất lệch điều khoản hiện tại) cần xác nhận rõ hậu quả
  function approve(item, btn) {
    if (!/^AD-/.test(item.id) && item._mismatch) {
      L.confirm({
        title: 'Duyệt ngoại lệ cho {b}?', vars: { b: brandInfo(item.brand).name },
        items: [['{n} mục không khớp điều khoản hiện tại của bạn.', { n: item._mismatch }], 'Ngoại lệ chỉ áp dụng cho giấy phép này, điều khoản của bạn giữ nguyên.', 'Bạn vẫn duyệt từng quảng cáo trước khi được tạo.'],
        confirmLabel: 'Vẫn duyệt'
      }).then(function (ok) { if (ok) doApprove(item, btn); });
      return;
    }
    doApprove(item, btn);
  }
  function doApprove(item, btn) {
    L.btnLoading(btn, true);
    var rj = detailEl.querySelector('[data-reject]');
    if (rj) rj.disabled = true;
    var isAd = /^AD-/.test(item.id);
    var path = (isAd ? '/api/ads/' : '/api/licenses/') + encodeURIComponent(item.id) + '/approve';
    L.api('POST', path).then(function (res) {
      if (isAd) {
        L.patch('ads', item.id, res.ad);
        var lic = LD.license(item.license);
        if (lic) lic.used += 1;
        afterDecision(item, 'Đã duyệt. Bạn nhận {m}.', { m: fmt.money(res.ad.net) });
      } else {
        L.patch('licenses', item.id, res.license);
        afterDecision(item, 'Đã duyệt giấy phép. {m} đã được giữ an toàn cho bạn.', { m: fmt.money(item.renders * item.price) });
      }
    }, function (er) {
      L.btnLoading(btn, false);
      if (rj) rj.disabled = false;
      if (er.code === 'CREATOR_WALLET_MISSING') { LD.creatorWallet.address = ''; renderDetail(item, visible()); }
      // approved but the payout is not on Arc yet: the ad leaves the queue and can be retried from the license page
      if (isAd && er.status === 502) { L.patch('ads', item.id, { status: 'approved', chainError: er.code || '' }); afterDecision(item, er.message); return; }
      L.toast(er.message, { kind: 'error', duration: 7000 });
    });
  }

  /* ---------- từ chối ---------- */
  var rjDlg = $('#reject-dlg'), rjForm = $('#reject-form'), rjItem = null, rjReason = '';
  function openReject(item) {
    rjItem = item;
    rjReason = '';
    var isAd = /^AD-/.test(item.id);
    $$('[data-reason]', rjDlg).forEach(function (c) { c.setAttribute('aria-pressed', 'false'); });
    $('#rj-note').value = '';
    $('#rj-err').textContent = '';
    $('[data-rj-chips]').hidden = !isAd;
    $('[data-rj-note]').hidden = isAd;
    var lic = isAd ? LD.license(item.license) : item;
    $('[data-rj-text]').textContent = isAd
      ? t('Từ chối quảng cáo này của {b}. Chọn lý do để nhãn hàng sửa đề xuất sau.', { b: brandInfo(lic.brand).name })
      : t('Từ chối giấy phép của {b}. Lý do sẽ được gửi tới nhãn hàng.', { b: brandInfo(lic.brand).name });
    $('[data-rj-list]').innerHTML = (isAd
      ? ['Quảng cáo này sẽ không được dùng.', 'Không có khoản tiền nào được trả cho quảng cáo này.', 'Giấy phép vẫn còn hiệu lực cho các quảng cáo khác.']
      : ['Nhãn hàng không thể gửi quảng cáo theo giấy phép này.', 'Không có khoản tiền nào bị giữ.', 'Bạn không thể hoàn tác, nhưng nhãn hàng có thể gửi đề xuất mới.']
    ).map(function (s) { return '<li><span>' + esc(t(s)) + '</span></li>'; }).join('');
    L.openDialog(rjDlg);
  }
  $$('[data-reason]', rjDlg).forEach(function (c) {
    c.addEventListener('click', function () {
      rjReason = c.getAttribute('data-reason');
      $$('[data-reason]', rjDlg).forEach(function (o) { o.setAttribute('aria-pressed', String(o === c)); });
      $('[data-rj-note]').hidden = rjReason !== 'Khác';
      $('#rj-err').textContent = '';
      if (rjReason === 'Khác') $('#rj-note').focus();
    });
  });
  rjForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var isAd = /^AD-/.test(rjItem.id);
    var note = $('#rj-note').value.trim();
    if (isAd && !rjReason) { $('#rj-err').textContent = ''; L.toast('Chọn một lý do', { kind: 'error' }); return; }
    if (isAd && rjReason === 'Khác' && !note) { $('#rj-err').textContent = t('Viết ngắn gọn lý do để nhãn hàng hiểu.'); $('#rj-note').focus(); return; }
    var btn = rjForm.querySelector('[type=submit]');
    L.btnLoading(btn, true);
    var reason = rjReason === 'Khác' || !isAd ? (note || t('Không ghi lý do')) : rjReason;
    var path = (isAd ? '/api/ads/' : '/api/licenses/') + encodeURIComponent(rjItem.id) + '/reject';
    L.api('POST', path, { reason: reason }).then(function (res) {
      L.btnLoading(btn, false);
      L.closeDialog(rjDlg);
      if (isAd) L.patch('ads', rjItem.id, res.ad);
      else L.patch('licenses', rjItem.id, res.license);
      afterDecision(rjItem, isAd ? 'Đã từ chối quảng cáo.' : 'Đã từ chối giấy phép.');
    }, function (er) {
      L.btnLoading(btn, false);
      L.toast(er.message, { kind: 'error' });
    });
  });

  mobile.addEventListener('change', function () { if (!mobile.matches) closeDetailMobile(); paint(); });

  /* ---------- tải lần đầu ---------- */
  L.region(listEl, {
    skeleton: 'list', n: 5,
    load: function () { return null; },
    isEmpty: function () { return false; },
    empty: { kind: 'ok', icon: 'check', title: 'Không còn gì để duyệt', text: 'Bạn đã xem hết đề xuất. Chúng tôi sẽ báo qua email và điện thoại khi có đề xuất mới.' },
    onEmpty: function () { detailEl.parentElement.hidden = true; inbox.classList.add('is-empty'); paintTabs(); ['licenses', 'ads'].forEach(function (k) { $('[data-count="' + k + '"]').textContent = 0; }); },
    render: function () {
      if (mobile.matches && L.params.get('id')) inbox.classList.add('is-detail');
      paint();
      if (mobile.matches && state.id && L.params.get('id')) openDetailMobile();
    }
  });
  detailEl.innerHTML = L.skeleton('detail');
  if (L.state === 'error') detailEl.parentElement.hidden = true;
  paintTabs();
})();
