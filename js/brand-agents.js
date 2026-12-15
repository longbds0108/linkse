/* B10 — Agent và hạn mức */
(function () {
  'use strict';
  var L = window.L, LD = window.LD, $ = L.$, $$ = L.$$, t = L.t, esc = L.esc, fmt = L.fmt;
  var listEl = $('#agents');

  function saveAgentChange(id, changes) {
    return L.api('PATCH', '/api/brand/agents/' + encodeURIComponent(id), changes).then(function (r) { return r.agent; });
  }

  /* ---------- danh sách ---------- */
  function row(a) {
    var v = a.limit ? a.used / a.limit : 0;
    return '<li class="agent-row">' +
      '<div class="agent-main"><button class="li-title agent-name" type="button" data-detail="' + a.id + '" translate="no">' + esc(a.name) + '</button>' +
        '<p class="li-sub">' + esc(t('Hoạt động {r}', { r: fmt.rel(a.lastActive).toLowerCase() })) + ' · ' + esc(a.categories.map(L.catLabel).join(', ')) + ' · ' + esc(L.chList(a.channels)) + '</p>' +
        '<span class="progress' + (v > 0.85 ? ' progress--warn' : '') + '" style="margin-top:10px" role="progressbar" aria-valuemin="0" aria-valuemax="' + a.limit + '" aria-valuenow="' + a.used + '" aria-label="' + esc(t('Hạn mức đã dùng')) + '"><span style="--v:' + v.toFixed(3) + '"></span></span>' +
        '<p class="progress-label"><span>' + esc(t('Đã dùng {u}', { u: fmt.money(a.used) })) + '</span><span>' + esc(t('Hạn mức {l}', { l: fmt.money(a.limit) })) + '</span></p></div>' +
      '<div class="agent-side"><button class="switch switch--sm" type="button" role="switch" aria-checked="' + a.active + '" data-toggle data-ag="' + a.id + '" aria-label="' + esc(t('Bật hoặc tạm dừng {n}', { n: a.name })) + '"><span class="switch-knob" aria-hidden="true"></span></button>' +
        '<span class="micro">' + esc(t(a.active ? 'Đang bật' : 'Tạm dừng')) + '</span></div>' +
      '</li>';
  }
  function paint() {
    $('[data-agent-count]').textContent = t('{n} agent', { n: LD.agents.length });
    if (!LD.agents.length) {
      L.html(listEl, L.emptyState({ icon: 'agent', title: 'Chưa có agent', text: 'Tạo agent đầu tiên để tự động tìm creator và đề xuất giấy phép trong hạn mức bạn đặt.', action: '<button class="btn btn-primary" type="button" data-create2><span>' + esc(t('Tạo agent')) + '</span></button>' }));
      listEl.querySelector('[data-create2]').addEventListener('click', openCreate);
      return;
    }
    L.html(listEl, '<ul class="list agent-list">' + LD.agents.map(row).join('') + '</ul>');
  }

  L.region(listEl, {
    skeleton: 'list', n: 3,
    load: function () { return LD.agents; },
    isEmpty: function (d) { return !d.length; },
    empty: { icon: 'agent', title: 'Chưa có agent', text: 'Tạo agent đầu tiên để tự động tìm creator và đề xuất giấy phép trong hạn mức bạn đặt.' },
    onEmpty: function () { $('[data-agent-count]').textContent = t('{n} agent', { n: 0 }); },
    render: function () { paint(); }
  });

  listEl.addEventListener('toggle', function (e) {
    var id = e.target.getAttribute('data-ag');
    setActive(id, e.detail);
  });
  listEl.addEventListener('click', function (e) { var b = e.target.closest('[data-detail]'); if (b) openDetail(b.getAttribute('data-detail')); });
  function setActive(id, on) {
    var a = LD.agents.filter(function (x) { return x.id === id; })[0];
    saveAgentChange(id, { active: on }).then(function (fresh) {
      L.patch('agents', id, { active: fresh.active });
      paint();
      if ($('#ag-sheet').open) openDetail(id);
      L.toast(on ? 'Đã bật {n}' : 'Đã tạm dừng {n}. Agent không gửi được đề xuất mới.', { vars: { n: a.name } });
    }, function (error) {
      L.toast(error.message, { kind: 'error' });
      paint();
      if ($('#ag-sheet').open) openDetail(id);
    });
  }

  /* ---------- tạo agent ---------- */
  var cDlg = $('#create-dlg'), cForm = $('#create-form');
  $('[data-ag-cats]').innerHTML = LD.categories.map(function (c) { return '<label class="check-tile check-tile--chip"><input type="checkbox" name="ag-cat" value="' + c.id + '"' + (c.id === (LD.brands[LD.me.brand] || {}).category ? ' checked' : '') + '><span>' + esc(c.label) + '</span></label>'; }).join('');
  $('[data-ag-chs]').innerHTML = LD.channels.map(function (c) { return '<label class="check-tile check-tile--chip"><input type="checkbox" name="ag-ch" value="' + c.id + '"' + (c.id === 'social' ? ' checked' : '') + '><span>' + esc(c.label) + '</span></label>'; }).join('');
  function openCreate() { cForm.reset(); $$('.err', cForm).forEach(function (e) { e.textContent = ''; }); L.openDialog(cDlg); $('#ag-name').focus(); }
  $('[data-create]').addEventListener('click', openCreate);
  cForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('#ag-name').value.trim(), limit = parseFloat($('#ag-limit').value) || 0;
    var cats = $$('input[name=ag-cat]:checked', cForm).map(function (i) { return i.value; });
    var chs = $$('input[name=ag-ch]:checked', cForm).map(function (i) { return i.value; });
    var errs = {
      'ag-name-err': name.length < 3 ? 'Đặt tên ít nhất 3 ký tự.' : LD.agents.some(function (a) { return a.name.toLowerCase() === name.toLowerCase(); }) ? 'Đã có agent cùng tên.' : '',
      'ag-limit-err': limit < 1 ? 'Hạn mức tối thiểu là 1 USDC.' : '',
      'ag-cat-err': cats.length ? '' : 'Chọn ít nhất một ngành hàng.',
      'ag-ch-err': chs.length ? '' : 'Chọn ít nhất một kênh phát.'
    };
    var ok = true;
    Object.keys(errs).forEach(function (k) { $('#' + k).textContent = errs[k] ? t(errs[k]) : ''; if (errs[k]) ok = false; });
    if (!ok) return;
    var btn = cForm.querySelector('[type=submit]');
    L.btnLoading(btn, true);
    L.api('POST', '/api/brand/agents', { name: name, limit: limit, categories: cats, channels: chs }).then(function (result) {
      L.btnLoading(btn, false);
      if (!LD.agents.some(function (item) { return item.id === result.agent.id; })) LD.agents.unshift(result.agent);
      L.closeDialog(cDlg);
      paint();
      showKey(result.apiKey);
    }, function (error) {
      L.btnLoading(btn, false);
      L.toast(error.message || 'Không tạo được agent.', { kind: 'error' });
    });
  });

  /* ---------- key: một lần ---------- */
  var kDlg = $('#key-dlg');
  function showKey(key) {
    $('[data-key]', kDlg).textContent = key;
    $('[data-ack]', kDlg).checked = false;
    $('[data-key-done]', kDlg).disabled = true;
    $('[data-copy-key]', kDlg).onclick = function () {
      var done = function () { L.toast('Đã sao chép API key'); };
      if (navigator.clipboard) navigator.clipboard.writeText(key).then(done, done); else done();
    };
    L.openDialog(kDlg);
  }
  $('[data-ack]', kDlg).addEventListener('change', function () { $('[data-key-done]', kDlg).disabled = !this.checked; });
  kDlg.addEventListener('cancel', function (e) { if ($('[data-key-done]', kDlg).disabled) e.preventDefault(); });
  $('[data-key-done]', kDlg).addEventListener('click', function () { $('[data-key]', kDlg).textContent = ''; L.closeDialog(kDlg); L.toast('Agent đã sẵn sàng'); });

  /* ---------- chi tiết ---------- */
  var sheet = $('#ag-sheet'), sb = $('#ags-body');
  var newKey = null;
  function openDetail(id) {
    var a = LD.agents.filter(function (x) { return x.id === id; })[0];
    if (!a) return;
    var v = a.limit ? a.used / a.limit : 0;
    L.html(sb,
      '<div class="dlg-head"><div><p class="micro">' + esc(t('Agent')) + '</p><h2 class="dlg-title" id="ags-title" translate="no">' + esc(a.name) + '</h2></div><button class="icon-btn icon-btn--sm" type="button" data-close aria-label="Đóng">' + L.icon('x') + '</button></div>' +
      '<div class="switch-row"><div><strong>' + esc(t(a.active ? 'Đang bật' : 'Tạm dừng')) + '</strong><small>' + esc(t(a.active ? 'Agent được gửi đề xuất mới.' : 'Agent không gửi được đề xuất mới.')) + '</small></div>' +
        '<button class="switch switch--sm" type="button" role="switch" aria-checked="' + a.active + '" data-toggle data-ag="' + a.id + '" aria-label="' + esc(t('Bật hoặc tạm dừng {n}', { n: a.name })) + '"><span class="switch-knob" aria-hidden="true"></span></button></div>' +
      '<div><span class="progress' + (v > 0.85 ? ' progress--warn' : '') + '" role="progressbar" aria-valuemin="0" aria-valuemax="' + a.limit + '" aria-valuenow="' + a.used + '" aria-label="' + esc(t('Hạn mức đã dùng')) + '"><span style="--v:' + v.toFixed(3) + '"></span></span>' +
        '<p class="progress-label"><span>' + esc(t('Đã dùng {u}', { u: fmt.money(a.used) })) + '</span><span>' + esc(t('Hạn mức {l}', { l: fmt.money(a.limit) })) + '</span></p></div>' +
      '<form class="fld" data-limit-form><label for="ags-limit">' + esc(t('Đổi hạn mức')) + '</label><div class="input-row"><div class="affix" style="flex:1"><input class="input num" id="ags-limit" type="number" min="' + Math.max(1, a.used) + '" step="any" value="' + a.limit + '"><span>USDC</span></div><button class="btn btn-soft btn--plain" type="submit">' + esc(t('Lưu')) + '</button></div><p class="err" data-limit-err></p></form>' +
      '<dl class="kv"><div><dt>' + esc(t('Ngành hàng')) + '</dt><dd>' + esc(a.categories.map(L.catLabel).join(', ')) + '</dd></div><div><dt>' + esc(t('Kênh phát')) + '</dt><dd>' + esc(L.chList(a.channels)) + '</dd></div><div><dt>' + esc(t('Tạo ngày')) + '</dt><dd>' + fmt.date(a.createdAt) + '</dd></div></dl>' +
      '<div><p class="micro" style="margin-bottom:8px">' + esc(t('API key')) + '</p><div class="key-reveal"><code translate="no">lk_live_••••••••••••' + esc(a.keyTail) + '</code><button class="btn btn-soft btn--plain btn-sm" type="button" data-rotate>' + esc(t('Đổi key')) + '</button></div></div>' +
      '<div><p class="micro" style="margin-bottom:6px">' + esc(t('Nhật ký đề xuất')) + '</p>' + (a.log.length ? '' : '<p class="hint">' + esc(t('Agent chưa gửi đề xuất nào.')) + '</p>') + '<ul class="list">' + a.log.map(function (l) {
        return '<li><span class="mark mark--' + (l.ok ? 'ok' : 'no') + '" aria-hidden="true">' + L.icon(l.ok ? 'check' : 'x') + '</span><span class="li-main"><span class="li-title" style="font-weight:400">' + esc(t(l.text)) + '</span><span class="li-sub">' + esc(fmt.dateTime(l.at)) + '</span></span></li>';
      }).join('') + '</ul></div>' +
      '<div class="dlg-actions" style="justify-content:space-between"><button class="btn btn-danger-ghost" type="button" data-delete>' + esc(t('Xóa agent')) + '</button><button class="btn btn-ghost" type="button" data-close>' + esc(t('Đóng')) + '</button></div>');
    sb.querySelector('[data-toggle]').addEventListener('toggle', function (e) { e.stopPropagation(); setActive(a.id, e.detail); });
    sb.querySelector('[data-limit-form]').addEventListener('submit', function (e) {
      e.preventDefault();
      var nv = parseFloat($('#ags-limit').value) || 0;
      var er = sb.querySelector('[data-limit-err]');
      if (nv < Math.max(1, a.used)) { er.textContent = t('Hạn mức phải từ {m} trở lên (đã dùng).', { m: fmt.money(Math.max(1, a.used)) }); return; }
      er.textContent = '';
      saveAgentChange(a.id, { limit: nv }).then(function (fresh) {
        L.patch('agents', a.id, { limit: fresh.limit, used: fresh.used });
        paint(); openDetail(a.id);
        L.toast('Đã đổi hạn mức thành {m}', { vars: { m: fmt.money(nv) } });
      }).catch(function (error) { er.textContent = error.message; });
    });
    sb.querySelector('[data-rotate]').addEventListener('click', function () {
      L.confirm({
        title: 'Đổi API key của {n}?', vars: { n: a.name }, danger: true,
        items: ['Key cũ ngừng hoạt động ngay lập tức.', 'Agent đang chạy sẽ bị lỗi xác thực cho tới khi bạn cập nhật key mới.', 'Đề xuất đã gửi không bị ảnh hưởng.'],
        confirmLabel: 'Đổi key', onConfirm: function () {
          return L.api('POST', '/api/brand/agents/' + encodeURIComponent(a.id) + '/rotate-key').then(function (r) { newKey = r.apiKey; }, function (e) { newKey = null; L.toast(e.message, { kind: 'error' }); });
        }
      }).then(function (ok) {
        if (!ok || !newKey) return;
        L.patch('agents', a.id, { keyTail: newKey.slice(-4) });
        L.closeDialog(sheet);
        showKey(newKey);
      });
    });
    sb.querySelector('[data-delete]').addEventListener('click', function () {
      L.confirm({
        title: 'Xóa {n}?', vars: { n: a.name }, danger: true,
        items: ['Agent và API key ngừng hoạt động ngay.', 'Đề xuất đang chờ của agent vẫn giữ nguyên, bạn theo dõi trong Chiến dịch.', 'Hạn mức chưa dùng không bị trừ tiền.', 'Không thể hoàn tác.'],
        typed: a.name, confirmLabel: 'Xóa agent', onConfirm: function () {
          return L.api('DELETE', '/api/brand/agents/' + encodeURIComponent(a.id)).then(function () { a._deleted = true; }, function (e) { L.toast(e.message || 'Không xóa được agent.', { kind: 'error' }); });
        }
      }).then(function (ok) {
        if (!ok || !a._deleted) return;
        var i = LD.agents.indexOf(a);
        if (i > -1) LD.agents.splice(i, 1);
        L.closeDialog(sheet);
        paint();
        L.toast('Đã xóa {n}', { vars: { n: a.name } });
      });
    });
    if (!sheet.open) L.openDialog(sheet);
  }

  /* ---------- copy snippet ---------- */
  $('[data-api-base]').textContent = location.origin + '/api/v1';
  $('[data-copy-snippet]').addEventListener('click', function () {
    var text = $('#mcp-snippet').textContent;
    var done = function () { L.toast('Đã sao chép lệnh mẫu'); };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, done); else done();
  });
})();
