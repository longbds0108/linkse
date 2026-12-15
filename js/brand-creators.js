/* B9 — Tìm creator + đề xuất giấy phép */
(function () {
  'use strict';
  var L = window.L, LD = window.LD, $ = L.$, $$ = L.$$, t = L.t, esc = L.esc, fmt = L.fmt;
  var brand = LD.brands[LD.me.brand];
  var q = $('#q'), fCat = $('#f-cat'), fCh = $('#f-ch'), fMin = $('#f-min'), fMax = $('#f-max'), fCountry = $('#f-country'), fSpeed = $('#f-speed'), fSort = $('#f-sort');
  var sheet = $('#cr-sheet'), sheetBody = $('#cr-body');

  function opt(sel, v, label) { var o = document.createElement('option'); o.value = v; o.textContent = label; sel.appendChild(o); }
  LD.categories.forEach(function (c) { opt(fCat, c.id, t(c.label)); });
  LD.channels.forEach(function (c) { opt(fCh, c.id, t(c.label)); });
  Object.keys(LD.countries).forEach(function (k) { opt(fCountry, k, L.country(k)); });
  if (LD.categories.some(function (c) { return c.id === brand.category; })) fCat.value = brand.category; // gợi ý: ngành hàng của nhãn hàng

  function list() {
    var s = q.value.trim().toLowerCase();
    var min = parseFloat(fMin.value), max = parseFloat(fMax.value);
    var out = LD.creators.filter(function (c) {
      if (c.handle === LD.me.creator || !c.isPublic) return false;
      if (s && (c.name + ' ' + t(c.bio)).toLowerCase().indexOf(s) < 0) return false;
      if (fCat.value && c.categories.indexOf(fCat.value) < 0) return false;
      if (fCh.value && c.channels.indexOf(fCh.value) < 0) return false;
      if (!isNaN(min) && c.price < min) return false;
      if (!isNaN(max) && c.price > max) return false;
      if (fCountry.value && c.country !== fCountry.value) return false;
      if (fSpeed.value && (c.avgHours == null || c.avgHours > +fSpeed.value)) return false;
      return true;
    });
    var k = fSort.value;
    // creators with no history yet sort after those with real numbers
    function hrs(c) { return c.avgHours == null ? 1e6 : c.avgHours; }
    function apr(c) { return c.approval == null ? -1 : c.approval; }
    out.sort(function (a, b) {
      if (k === 'price') return a.price - b.price;
      if (k === 'speed') return hrs(a) - hrs(b);
      if (k === 'approval') return apr(b) - apr(a);
      return (apr(b) * 100 - Math.min(hrs(b), 200) + b.completed) - (apr(a) * 100 - Math.min(hrs(a), 200) + a.completed);
    });
    return out;
  }
  function anyFilter() { return q.value || fCat.value || fCh.value || fMin.value || fMax.value || fCountry.value || fSpeed.value; }

  function card(c) {
    return '<button class="panel creator-card" type="button" data-h="' + c.handle + '" aria-haspopup="dialog">' +
      '<span class="cc-top">' + L.ava(c.name, null, false, c.avatar) + '<span class="li-main"><span class="cc-name" translate="no">' + esc(c.name) + '</span><span class="verified">' + L.icon(c.kycStatus === 'verified' ? 'shield' : 'info') + esc(t(c.kycStatus === 'verified' ? 'Đã xác minh' : 'Chưa xác minh danh tính')) + ' · ' + esc(L.country(c.country)) + '</span></span></span>' +
      '<span class="chips">' + c.categories.slice(0, 3).map(function (x) { return '<span class="chip chip--static">' + esc(L.catLabel(x)) + '</span>'; }).join('') + (c.categories.length > 3 ? '<span class="chip chip--static">+' + (c.categories.length - 3) + '</span>' : '') + '</span>' +
      '<span class="cc-meta"><span><strong>' + fmt.usdc(c.price) + '</strong><span>' + esc(t('USDC / render')) + '</span></span><span><strong>' + fmt.pct(c.approval) + '</strong><span>' + esc(t('Tỉ lệ duyệt')) + '</span></span><span><strong>' + esc(fmt.hours(c.avgHours)) + '</strong><span>' + esc(t('Duyệt trung bình')) + '</span></span></span>' +
      '</button>';
  }

  var resultsEl = $('#results');
  function paint() {
    var items = list();
    $('[data-count]').textContent = t('{n} creator phù hợp', { n: items.length });
    $('[data-clear]').hidden = !anyFilter();
    if (!items.length) {
      L.html(resultsEl, '<div class="panel">' + L.emptyState({ icon: 'search', title: 'Không có creator khớp bộ lọc', text: 'Thử nới khoảng giá hoặc bỏ bớt điều kiện.', action: '<button class="btn btn-soft btn--plain" type="button" data-clear2>' + esc(t('Xóa bộ lọc')) + '</button>' }) + '</div>');
      resultsEl.querySelector('[data-clear2]').addEventListener('click', clear);
      return;
    }
    L.html(resultsEl, '<div class="creator-grid">' + items.map(card).join('') + '</div>');
  }
  function clear() { [q, fMin, fMax].forEach(function (i) { i.value = ''; }); [fCat, fCh, fCountry, fSpeed].forEach(function (s) { s.value = ''; }); paint(); }
  $('[data-clear]').addEventListener('click', clear);
  [q, fMin, fMax].forEach(function (i) { i.addEventListener('input', paint); });
  [fCat, fCh, fCountry, fSpeed, fSort].forEach(function (s) { s.addEventListener('change', paint); });
  resultsEl.addEventListener('click', function (e) { var b = e.target.closest('[data-h]'); if (b) openCreator(b.getAttribute('data-h')); });

  L.region(resultsEl, {
    skeleton: 'cards', n: 6,
    load: function () { return list(); },
    isEmpty: function (d) { return !LD.creators.some(function (c) { return c.handle !== LD.me.creator && c.isPublic; }); },
    empty: { icon: 'search', title: 'Chưa có creator nào', text: 'Chưa có creator nào bật hồ sơ công khai. Danh sách sẽ hiện ngay khi có người đăng ký.' },
    render: function () { paint(); var h = L.params.get('c'); if (h) openCreator(h); }
  });

  /* ---------- chi tiết creator ---------- */
  var current = null;
  function openCreator(h) {
    var c = LD.creator(h);
    if (!c) return;
    current = c;
    L.html(sheetBody,
      '<div class="dlg-head"><div class="row-flex" style="--gap:14px">' + L.ava(c.name, 'lg', false, c.avatar) + '<div><h2 class="dlg-title" id="cr-title" translate="no">' + esc(c.name) + '</h2><p class="verified">' + L.icon(c.kycStatus === 'verified' ? 'shield' : 'info') + esc(t(c.kycStatus === 'verified' ? 'Đã xác minh danh tính' : 'Chưa xác minh danh tính')) + ' · ' + esc(L.country(c.country)) + '</p></div></div>' +
        '<button class="icon-btn icon-btn--sm" type="button" data-close aria-label="Đóng">' + L.icon('x') + '</button></div>' +
      '<p class="dlg-text">' + esc(t(c.bio)) + '</p>' +
      '<div class="stats sheet-stats">' +
        '<div class="well stat"><p class="micro">' + esc(t('Giá mỗi render')) + '</p><p class="stat-value">' + fmt.usdc(c.price) + '<small>USDC</small></p></div>' +
        '<div class="well stat"><p class="micro">' + esc(t('Duyệt trung bình')) + '</p><p class="stat-value">' + (c.avgHours == null ? '—' : c.avgHours + '<small>' + esc(t('giờ')) + '</small>') + '</p></div>' +
      '</div>' +
      '<div><p class="micro" style="margin-bottom:10px">' + esc(t('Ngành hàng được phép')) + '</p><div class="chips">' + c.categories.map(function (x) { return '<span class="chip chip--static">' + L.icon(L.catIcon(x)) + esc(L.catLabel(x)) + '</span>'; }).join('') + '</div></div>' +
      '<dl class="kv">' +
        '<div><dt>' + esc(t('Kênh phát')) + '</dt><dd>' + esc(L.chList(c.channels)) + '</dd></div>' +
        '<div><dt>' + esc(t('Số render tối đa mỗi giấy phép')) + '</dt><dd class="num">' + c.maxRenders + '</dd></div>' +
        '<div><dt>' + esc(t('Thời hạn tối đa')) + '</dt><dd>' + esc(t('{n} ngày', { n: c.maxDays })) + '</dd></div>' +
        '<div><dt>' + esc(t('Tỉ lệ duyệt')) + '</dt><dd>' + fmt.pct(c.approval) + '</dd></div>' +
        '<div><dt>' + esc(t('Quảng cáo đã hoàn tất')) + '</dt><dd class="num">' + c.completed + '</dd></div>' +
      '</dl>' +
      (c.note ? '<div class="banner banner--info"><span class="banner-ico">' + L.icon('info') + '</span><div><strong>' + esc(t('Ghi chú của creator')) + '</strong>' + esc(t(c.note)) + '</div></div>' : '') +
      '<div class="dlg-actions"><a class="btn btn-ghost" href="' + L.url('c/index.html?h=' + c.handle) + '">' + esc(t('Hồ sơ công khai')) + '</a><button class="btn btn-primary" type="button" data-propose><span>' + esc(t('Đề xuất giấy phép')) + '</span>' + L.ARROW + '</button></div>');
    sheetBody.querySelector('[data-propose]').addEventListener('click', function () { proposeForm(c); });
    if (!sheet.open) L.openDialog(sheet);
    history.replaceState(null, '', '?c=' + c.handle);
  }
  sheet.addEventListener('close', function () { history.replaceState(null, '', location.pathname); });

  /* ---------- form đề xuất giấy phép ---------- */
  function proposeForm(c) {
    var agents = LD.agents.filter(function (a) { return a.active; });
    L.html(sheetBody,
      '<div class="dlg-head"><div><p class="micro">' + esc(t('Đề xuất giấy phép')) + '</p><h2 class="dlg-title" id="cr-title" translate="no">' + esc(c.name) + '</h2></div><button class="icon-btn icon-btn--sm" type="button" data-close aria-label="Đóng">' + L.icon('x') + '</button></div>' +
      '<form class="form" id="pp-form" novalidate>' +
        '<div class="fld"><label for="pp-purpose">Mục đích sử dụng</label><input class="input" id="pp-purpose" maxlength="80" placeholder="Ví dụ: Chiến dịch kem chống nắng mùa hè"><p class="err" id="pp-purpose-err"></p></div>' +
        '<div class="grid grid-2" style="gap:18px">' +
          '<div class="fld"><label for="pp-cat">Ngành hàng</label><select class="select" id="pp-cat">' + LD.categories.map(function (x) { return '<option value="' + x.id + '"' + (x.id === brand.category ? ' selected' : '') + '>' + esc(x.label) + '</option>'; }).join('') + '</select><p class="err" id="pp-cat-err"></p></div>' +
          '<div class="fld"><label for="pp-agent">Đề xuất dưới tên</label><select class="select" id="pp-agent"><option value="">' + esc(brand.name) + '</option>' + agents.map(function (a) { return '<option value="' + esc(a.id) + '" translate="no">' + esc(a.name) + ' · ' + esc(t('còn {m}', { m: fmt.money(Math.max(0, a.limit - a.used)) })) + '</option>'; }).join('') + '</select></div>' +
        '</div>' +
        '<fieldset><legend>Kênh phát</legend><div class="chips">' + LD.channels.map(function (x) { return '<label class="check-tile check-tile--chip"><input type="checkbox" name="pp-ch" value="' + x.id + '"' + (x.id === 'social' ? ' checked' : '') + '><span>' + esc(x.label) + '</span></label>'; }).join('') + '</div><p class="err" id="pp-ch-err"></p></fieldset>' +
        '<div class="grid grid-2" style="gap:18px">' +
          '<div class="fld"><label for="pp-renders">Số lần render</label><input class="input num" id="pp-renders" type="number" min="1" value="' + Math.min(10, c.maxRenders) + '"><p class="hint">' + esc(t('Tối đa: {n}', { n: c.maxRenders })) + '</p><p class="err" id="pp-renders-err"></p></div>' +
          '<div class="fld"><label for="pp-days">Thời hạn (ngày)</label><input class="input num" id="pp-days" type="number" min="1" value="' + Math.min(30, c.maxDays) + '"><p class="hint">' + esc(t('Tối đa: {n} ngày', { n: c.maxDays })) + '</p><p class="err" id="pp-days-err"></p></div>' +
        '</div>' +
        '<div class="well pp-total"><div><p class="micro">Tổng tiền sẽ được giữ</p><p class="stat-value num" data-total></p><p class="hint" data-total-note></p></div></div>' +
        '<div data-balance-warn></div>' +
        '<div class="dlg-actions"><button class="btn btn-ghost" type="button" data-back-detail>Quay lại</button><button class="btn btn-primary" type="submit"><span class="btn-label">Gửi đề xuất</span><span class="btn-spinner" aria-hidden="true"></span></button></div>' +
      '</form>');

    var f = $('#pp-form');
    var g = function (id) { return $('#' + id, sheetBody); };
    function vals() {
      return {
        purpose: g('pp-purpose').value.trim(), cat: g('pp-cat').value,
        ch: $$('input[name=pp-ch]:checked', sheetBody).map(function (i) { return i.value; }),
        renders: parseInt(g('pp-renders').value, 10) || 0, days: parseInt(g('pp-days').value, 10) || 0, agent: g('pp-agent').value
      };
    }
    function e(id, msg, input) {
      g(id + '-err').textContent = msg || '';
      if (input) { if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid'); }
      return !msg;
    }
    // kiểm tra ngay theo điều khoản của creator
    function live() {
      var v = vals(), ok = true;
      ok = e('pp-cat', c.categories.indexOf(v.cat) < 0 ? t('{n} không cho phép ngành {c}.', { n: c.name, c: L.catLabel(v.cat) }) : '', g('pp-cat')) && ok;
      var bad = v.ch.filter(function (x) { return c.channels.indexOf(x) < 0; });
      ok = e('pp-ch', !v.ch.length ? t('Chọn ít nhất một kênh.') : bad.length ? t('Kênh không được phép: {c}.', { c: L.chList(bad) }) : '') && ok;
      ok = e('pp-renders', v.renders < 1 ? t('Nhập ít nhất 1 lần.') : v.renders > c.maxRenders ? t('Vượt mức tối đa {n} lần của creator.', { n: c.maxRenders }) : '', g('pp-renders')) && ok;
      ok = e('pp-days', v.days < 1 ? t('Nhập ít nhất 1 ngày.') : v.days > c.maxDays ? t('Vượt thời hạn tối đa {n} ngày của creator.', { n: c.maxDays }) : '', g('pp-days')) && ok;
      var total = v.renders * c.price;
      $('[data-total]', sheetBody).innerHTML = esc(fmt.usdc(total)) + '<small>USDC</small>';
      $('[data-total-note]', sheetBody).textContent = t('{r} lần × {p}. Chỉ trả khi creator duyệt và quảng cáo hoàn tất.', { r: v.renders, p: fmt.money(c.price) });
      var warn = $('[data-balance-warn]', sheetBody);
      var W = LD.brandWallet;
      var agent = LD.agents.filter(function (a) { return a.id === v.agent; })[0];
      var agentLeft = agent ? agent.limit - agent.used : Infinity;
      var msg = !W.address ? ['Chưa kết nối ví Circle', 'Kết nối ví và nạp tiền trước khi gửi đề xuất.', 'Kết nối ví']
        : total > W.free + 1e-9 ? ['Số dư không đủ', t('Cần thêm {m} trong số dư tự do trước khi creator duyệt.', { m: fmt.money(total - W.free) }), 'Nạp tiền']
        : total > agentLeft + 1e-9 ? ['Vượt hạn mức agent', t('Agent này chỉ còn {m}. Chọn agent khác hoặc tăng hạn mức.', { m: fmt.money(Math.max(0, agentLeft)) }), ''] : null;
      warn.innerHTML = msg
        ? '<div class="banner banner--warn"><span class="banner-ico">' + L.icon('alert') + '</span><div><strong>' + esc(t(msg[0])) + '</strong>' + esc(t(msg[1])) + '</div>' + (msg[2] ? '<a class="text-link" href="index.html#wallet">' + esc(t(msg[2])) + '</a>' : '') + '</div>' : '';
      return ok && !msg;
    }
    f.addEventListener('input', live);
    f.addEventListener('change', live);
    live();
    sheetBody.querySelector('[data-back-detail]').addEventListener('click', function () { openCreator(c.handle); });
    g('pp-purpose').focus();
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var v = vals();
      var okP = e('pp-purpose', v.purpose.length < 5 ? t('Mô tả ngắn mục đích, ít nhất 5 ký tự.') : '', g('pp-purpose'));
      if (!live() || !okP) { var bad = sheetBody.querySelector('[aria-invalid="true"]'); if (bad) bad.focus(); return; }
      var btn = f.querySelector('[type=submit]');
      L.btnLoading(btn, true);
      L.api('POST', '/api/licenses', { creator: c.handle, purpose: v.purpose, category: v.cat, channels: v.ch, renders: v.renders, days: v.days, agentId: v.agent || null }).then(function (res) {
        var lic = res.license;
        LD.licenses.unshift(lic);
        L.html(sheetBody,
          '<div class="dlg-head"><span></span><button class="icon-btn icon-btn--sm" type="button" data-close aria-label="Đóng">' + L.icon('x') + '</button></div>' +
          L.emptyState({ kind: 'ok', icon: 'check', title: 'Đã gửi đề xuất', text: t('{n} có 72 giờ để duyệt. Chúng tôi sẽ báo bạn ngay khi có phản hồi.', { n: c.name }) }) +
          '<dl class="kv well" style="padding:6px 18px"><div><dt>' + esc(t('Mã giấy phép')) + '</dt><dd translate="no">' + esc(lic.id) + '</dd></div><div><dt>' + esc(t('Tổng tiền sẽ được giữ')) + '</dt><dd class="num">' + fmt.money(lic.renders * lic.price) + '</dd></div><div><dt>' + esc(t('Hạn duyệt')) + '</dt><dd>' + fmt.dateTime(lic.proposedAt + LD.REVIEW_WINDOW) + '</dd></div></dl>' +
          '<div class="dlg-actions"><a class="btn btn-soft btn--plain" href="campaigns.html">' + esc(t('Xem chiến dịch')) + '</a><button class="btn btn-primary" type="button" data-close>' + esc(t('Tìm thêm creator')) + '</button></div>');
      }, function (er) {
        L.btnLoading(btn, false);
        L.toast(er.message, { kind: 'error', duration: 6000 });
      });
    });
  }
})();
