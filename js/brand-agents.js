/* B10 — Agent và hạn mức */
(function () {
  'use strict';
  var L = window.L, LD = window.LD, $ = L.$, $$ = L.$$, t = L.t, esc = L.esc, fmt = L.fmt;
  var listEl = $('#agents');

  function newKey() {
    var s = ''; var a = 'abcdefghijkmnpqrstuvwxyz23456789';
    var buf = new Uint8Array(32);
    (window.crypto || {}).getRandomValues ? crypto.getRandomValues(buf) : buf.forEach(function (_, i) { buf[i] = Math.random() * 255; });
    buf.forEach(function (b) { s += a[b % a.length]; });
    return 'lk_live_' + s;
  }
  function saveAgentChange(id, changes) {
    return fetch('/api/config', { credentials: 'same-origin' }).then(function (response) { return response.json(); }).then(function (config) {
      if (!config.databaseEnabled) return null;
      return fetch('/api/brand/agents/' + encodeURIComponent(id), {
        method: 'PATCH', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(changes)
      }).then(function (response) { return response.json().then(function (data) {
        if (!response.ok) throw new Error(data.error || 'Không cập nhật được agent.');
        return data.agent;
      }); });
    });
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

  /* ---------- đề xuất giao dịch cần brand ký ---------- */
  var googleSub = '';
  try { googleSub = localStorage.getItem('likeness-google-sub') || ''; } catch (_error) {}
  var proposalKey = googleSub ? 'likeness-brand-proposals:' + googleSub : 'likeness-brand-proposals-demo';
  var proposalList = $('#agent-proposals');
  var createProposalDialog = $('#proposal-create-dlg');
  var createProposalForm = $('#proposal-create-form');
  var reviewDialog = $('#proposal-review-dlg');
  var reviewBody = $('[data-proposal-review]');

  function readProposals() {
    try {
      var items = JSON.parse(localStorage.getItem(proposalKey) || '[]');
      return Array.isArray(items) ? items : [];
    } catch (_error) { return []; }
  }
  function writeProposals(items) {
    localStorage.setItem(proposalKey, JSON.stringify(items));
  }
  function proposalStatus(p) {
    if (p.status === 'submitted') return 'Đã gửi Circle · chờ xác nhận trên Arc';
    if (p.status === 'failed') return 'Chưa hoàn tất';
    return 'Chờ brand xác nhận';
  }
  function paintProposals() {
    var proposals = readProposals();
    if (!proposals.length) {
      L.html(proposalList, L.emptyState({ icon: 'agent', title: 'Chưa có đề xuất giao dịch', text: 'Tạo đề xuất thử để xem brand kiểm tra chi tiết và xác nhận giao dịch bằng Circle.' }));
      return;
    }
    L.html(proposalList, '<ul class="list list--plain">' + proposals.slice().reverse().map(function (p) {
      var action = p.status === 'pending' || p.status === 'failed'
        ? '<button class="btn btn-soft btn--plain btn-sm" type="button" data-review-proposal="' + esc(p.id) + '">Xem đề xuất</button>'
        : '';
      var hash = p.txHash ? '<p class="li-sub" style="overflow-wrap:anywhere" translate="no">Tx: ' + esc(p.txHash) + '</p>' : '';
      var error = p.error ? '<p class="err">' + esc(p.error) + '</p>' : '';
      return '<li><div class="li-main"><span class="micro">' + esc(p.agentName) + ' · ' + esc(proposalStatus(p)) + '</span><span class="li-title" style="margin-top:4px">' + esc(p.purpose) + '</span><span class="li-sub">' + esc(fmt.money(Number(p.amount))) + ' · Arc Testnet</span><span class="li-sub" style="overflow-wrap:anywhere" translate="no">' + esc(p.destinationAddress) + '</span>' + hash + error + '</div><div class="agent-side">' + action + '</div></li>';
    }).join('') + '</ul>');
  }
  function openReview(proposal) {
    L.html(reviewBody,
      '<div class="dlg-head"><div><p class="micro">' + esc(proposal.agentName) + '</p><h2 class="dlg-title" id="proposal-review-title">Xem đề xuất</h2></div><button class="icon-btn icon-btn--sm" type="button" data-close aria-label="Đóng">' + L.icon('x') + '</button></div>' +
      '<div class="banner banner--warn"><span class="banner-ico">!</span><div><strong>Kiểm tra kỹ trước khi ký</strong>Đây là giao dịch USDC trực tiếp đến địa chỉ bên dưới trên Arc Testnet; Circle sẽ mở bước xác nhận.</div></div>' +
      '<dl class="kv"><div><dt>Agent</dt><dd>' + esc(proposal.agentName) + '</dd></div><div><dt>Mục đích</dt><dd>' + esc(proposal.purpose) + '</dd></div><div><dt>Số tiền</dt><dd>' + esc(fmt.money(Number(proposal.amount))) + '</dd></div><div><dt>Mạng</dt><dd>ARC-TESTNET</dd></div><div><dt>Ví nhận</dt><dd style="overflow-wrap:anywhere" translate="no">' + esc(proposal.destinationAddress) + '</dd></div></dl>' +
      '<p class="hint">Chỉ giao dịch sau khi bạn xác nhận trong Circle. Giao dịch test hiện chuyển thẳng đến địa chỉ nhận, chưa khóa tiền trong escrow.</p>' +
      '<div class="dlg-actions"><button class="btn btn-ghost" type="button" data-close>Quay lại</button><button class="btn btn-primary" type="button" data-approve-proposal="' + esc(proposal.id) + '"><span class="btn-label">Xác nhận bằng Circle</span><span class="btn-spinner" aria-hidden="true"></span></button></div>');
    L.openDialog(reviewDialog);
  }

  var agentSelect = $('#proposal-agent');
  function refreshProposalAgents() {
    var active = LD.agents.filter(function (agent) { return agent.active; });
    agentSelect.innerHTML = active.length
      ? active.map(function (agent) { return '<option value="' + esc(agent.id) + '">' + esc(agent.name) + '</option>'; }).join('')
      : '<option value="">Chưa có agent đang bật</option>';
  }
  function openProposalCreate() {
    refreshProposalAgents();
    createProposalForm.reset();
    $$('.err', createProposalForm).forEach(function (el) { el.textContent = ''; });
    L.openDialog(createProposalDialog);
  }
  $('[data-proposal-create]').addEventListener('click', openProposalCreate);
  createProposalForm.addEventListener('submit', async function (event) {
    event.preventDefault();
    var agent = LD.agents.filter(function (item) { return item.id === agentSelect.value && item.active; })[0];
    var amount = Number($('#proposal-amount').value);
    var purpose = $('#proposal-purpose').value.trim();
    var destination = $('#proposal-destination').value.trim();
    var available = agent ? Math.max(0, Number(agent.limit) - Number(agent.used)) : 0;
    var errors = {
      agent: agent ? '' : 'Tạo và bật một agent trước khi đề xuất.',
      purpose: purpose.length >= 3 ? '' : 'Nhập mục đích giao dịch.',
      amount: amount > 0 && amount <= 10000 && amount <= available ? '' : 'Số tiền phải lớn hơn 0, tối đa 10.000 USDC và trong hạn mức agent còn lại.',
      destination: /^0x[a-fA-F0-9]{40}$/.test(destination) ? '' : 'Nhập địa chỉ EVM gồm 0x và 40 ký tự hex.'
    };
    Object.keys(errors).forEach(function (key) { $('[data-proposal-' + key + '-error]').textContent = errors[key] ? t(errors[key]) : ''; });
    if (Object.keys(errors).some(function (key) { return Boolean(errors[key]); })) return;

    var button = createProposalForm.querySelector('[type="submit"]');
    L.btnLoading(button, true);
    var proposal = {
      id: 'prop_' + Date.now().toString(36),
      agentId: agent.id,
      agentName: agent.name,
      amount: String(amount),
      destinationAddress: destination,
      purpose: purpose,
      status: 'pending',
      createdAt: Date.now()
    };
    try {
      var configResponse = await fetch('/api/config', { credentials: 'same-origin' });
      var config = await configResponse.json();
      if (config.databaseEnabled) {
        var saveResponse = await fetch('/api/brand/proposals', {
          method: 'POST', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            agentId: proposal.agentId,
            purpose: proposal.purpose,
            amount: proposal.amount,
            destinationAddress: proposal.destinationAddress
          })
        });
        var saved = await saveResponse.json();
        if (!saveResponse.ok) throw new Error(saved.error || 'Không lưu được đề xuất vào database.');
        proposal = saved.proposal;
      }
      var proposals = readProposals();
      proposals.push(proposal);
      writeProposals(proposals);
      L.btnLoading(button, false);
      L.closeDialog(createProposalDialog);
      paintProposals();
      openReview(proposal);
    } catch (_error) {
      L.btnLoading(button, false);
      L.toast('Không lưu được đề xuất trên trình duyệt này.');
    }
  });
  proposalList.addEventListener('click', function (event) {
    var button = event.target.closest('[data-review-proposal]');
    if (!button) return;
    var proposal = readProposals().find(function (item) { return item.id === button.getAttribute('data-review-proposal'); });
    if (proposal) openReview(proposal);
  });
  reviewBody.addEventListener('click', function (event) {
    var button = event.target.closest('[data-approve-proposal]');
    if (!button) return;
    var proposal = readProposals().find(function (item) { return item.id === button.getAttribute('data-approve-proposal'); });
    if (!proposal) return;
    if (!window.LikenessCircleWallet || !googleSub) {
      L.toast('Hãy đăng nhập Google và kết nối ví Circle của brand trước.');
      return;
    }
    L.btnLoading(button, true);
    button.disabled = true;
    proposal.status = 'authorizing';
    writeProposals(readProposals().map(function (item) { return item.id === proposal.id ? proposal : item; }));
    L.closeDialog(reviewDialog);
    window.LikenessCircleWallet.approveTransfer(proposal, googleSub).catch(function (error) {
      proposal.status = 'failed';
      proposal.error = error.message || 'Không thể bắt đầu xác nhận Circle.';
      writeProposals(readProposals().map(function (item) { return item.id === proposal.id ? proposal : item; }));
      paintProposals();
      L.toast(proposal.error);
    });
  });
  async function loadProposals() {
    try {
      var configResponse = await fetch('/api/config', { credentials: 'same-origin' });
      var config = await configResponse.json();
      if (config.databaseEnabled) {
        var response = await fetch('/api/brand/proposals', { credentials: 'same-origin' });
        var result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Không tải được đề xuất.');
        localStorage.setItem(proposalKey, JSON.stringify(result.proposals || []));
      }
    } catch (error) {
      L.toast(error.message || 'Không tải được đề xuất giao dịch.', { kind: 'error' });
    }
    paintProposals();
  }
  loadProposals();
  var circleTxStatus = new URLSearchParams(location.search).get('circleTx');
  if (circleTxStatus === 'success') {
    L.toast('Circle đã gửi giao dịch lên Arc Testnet; đang chờ mạng xác nhận.');
    history.replaceState(null, '', location.pathname);
  }
  if (circleTxStatus === 'error') {
    var txError = window.LikenessCircleWallet && window.LikenessCircleWallet.consumeTransferError();
    if (txError) L.toast(txError);
    history.replaceState(null, '', location.pathname);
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
    L.patch('agents', id, { active: on });
    saveAgentChange(id, { active: on }).catch(function (error) { L.toast(error.message, { kind: 'error' }); });
    var a = LD.agents.filter(function (x) { return x.id === id; })[0];
    paint();
    if ($('#ag-sheet').open) openDetail(id);
    L.toast(on ? 'Đã bật {n}' : 'Đã tạm dừng {n}. Agent không gửi được đề xuất mới.', { vars: { n: a.name } });
  }

  /* ---------- tạo agent ---------- */
  var cDlg = $('#create-dlg'), cForm = $('#create-form');
  $('[data-ag-cats]').innerHTML = LD.categories.map(function (c) { return '<label class="check-tile check-tile--chip"><input type="checkbox" name="ag-cat" value="' + c.id + '"' + (c.id === LD.brands[LD.me.brand].category ? ' checked' : '') + '><span>' + esc(c.label) + '</span></label>'; }).join('');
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
      'ag-limit-err': limit < 50 ? 'Hạn mức tối thiểu là 50 USDC.' : '',
      'ag-cat-err': cats.length ? '' : 'Chọn ít nhất một ngành hàng.',
      'ag-ch-err': chs.length ? '' : 'Chọn ít nhất một kênh phát.'
    };
    var ok = true;
    Object.keys(errs).forEach(function (k) { $('#' + k).textContent = errs[k] ? t(errs[k]) : ''; if (errs[k]) ok = false; });
    if (!ok) return;
    var btn = cForm.querySelector('[type=submit]');
    L.btnLoading(btn, true);
    setTimeout(async function () {
      L.btnLoading(btn, false);
      var key = newKey();
      var a = { id: 'agt_' + Date.now().toString(36), name: name, active: true, limit: limit, used: 0, categories: cats, channels: chs, lastActive: Date.now(), keyTail: key.slice(-4), createdAt: Date.now(), log: [{ at: Date.now(), text: 'Agent được tạo', ok: true }] };
      try {
        var configResponse = await fetch('/api/config', { credentials: 'same-origin' });
        var config = await configResponse.json();
        if (config.databaseEnabled) {
          var response = await fetch('/api/brand/agents', {
            method: 'POST', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: name, limit: limit, categories: cats, channels: chs })
          });
          var result = await response.json();
          if (!response.ok) throw new Error(result.error || 'Không lưu được agent.');
          a = result.agent;
          key = result.apiKey;
        } else {
          L.pushDemo('newAgents', a);
        }
      } catch (error) {
        L.toast(error.message || 'Không tạo được agent.', { kind: 'error' });
        return;
      }
      if (!LD.agents.some(function (item) { return item.id === a.id; })) LD.agents.unshift(a);
      L.closeDialog(cDlg);
      paint();
      showKey(key);
    }, 900);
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
      '<form class="fld" data-limit-form><label for="ags-limit">' + esc(t('Đổi hạn mức')) + '</label><div class="input-row"><div class="affix" style="flex:1"><input class="input num" id="ags-limit" type="number" min="' + Math.max(50, Math.ceil(a.used)) + '" step="50" value="' + a.limit + '"><span>USDC</span></div><button class="btn btn-soft btn--plain" type="submit">' + esc(t('Lưu')) + '</button></div><p class="err" data-limit-err></p></form>' +
      '<dl class="kv"><div><dt>' + esc(t('Ngành hàng')) + '</dt><dd>' + esc(a.categories.map(L.catLabel).join(', ')) + '</dd></div><div><dt>' + esc(t('Kênh phát')) + '</dt><dd>' + esc(L.chList(a.channels)) + '</dd></div><div><dt>' + esc(t('Tạo ngày')) + '</dt><dd>' + fmt.date(a.createdAt) + '</dd></div></dl>' +
      '<div><p class="micro" style="margin-bottom:8px">' + esc(t('API key')) + '</p><div class="key-reveal"><code translate="no">lk_live_••••••••••••' + esc(a.keyTail) + '</code><button class="btn btn-soft btn--plain btn-sm" type="button" data-rotate>' + esc(t('Đổi key')) + '</button></div></div>' +
      '<div><p class="micro" style="margin-bottom:6px">' + esc(t('Nhật ký đề xuất')) + '</p><ul class="list">' + a.log.map(function (l) {
        return '<li><span class="mark mark--' + (l.ok ? 'ok' : 'no') + '" aria-hidden="true">' + L.icon(l.ok ? 'check' : 'x') + '</span><span class="li-main"><span class="li-title" style="font-weight:400">' + esc(t(l.text)) + '</span><span class="li-sub">' + esc(fmt.dateTime(l.at)) + '</span></span></li>';
      }).join('') + '</ul></div>' +
      '<div class="dlg-actions" style="justify-content:space-between"><button class="btn btn-danger-ghost" type="button" data-delete>' + esc(t('Xóa agent')) + '</button><button class="btn btn-ghost" type="button" data-close>' + esc(t('Đóng')) + '</button></div>');
    sb.querySelector('[data-toggle]').addEventListener('toggle', function (e) { e.stopPropagation(); setActive(a.id, e.detail); });
    sb.querySelector('[data-limit-form]').addEventListener('submit', function (e) {
      e.preventDefault();
      var nv = parseFloat($('#ags-limit').value) || 0;
      var er = sb.querySelector('[data-limit-err]');
      if (nv < Math.max(50, a.used)) { er.textContent = t('Hạn mức phải từ {m} trở lên (đã dùng).', { m: fmt.money(Math.max(50, a.used)) }); return; }
      er.textContent = '';
      saveAgentChange(a.id, { limit: nv }).then(function () {
        L.patch('agents', a.id, { limit: nv });
        paint(); openDetail(a.id);
        L.toast('Đã đổi hạn mức thành {m}', { vars: { m: fmt.money(nv) } });
      }).catch(function (error) { er.textContent = error.message; });
    });
    sb.querySelector('[data-rotate]').addEventListener('click', function () {
      L.confirm({
        title: 'Đổi API key của {n}?', vars: { n: a.name }, danger: true,
        items: ['Key cũ ngừng hoạt động ngay lập tức.', 'Agent đang chạy sẽ bị lỗi xác thực cho tới khi bạn cập nhật key mới.', 'Đề xuất đã gửi không bị ảnh hưởng.'],
        confirmLabel: 'Đổi key', onConfirm: function () { return L.wait(700); }
      }).then(async function (ok) {
        if (!ok) return;
        var k = newKey();
        try {
          var configResponse = await fetch('/api/config', { credentials: 'same-origin' });
          var config = await configResponse.json();
          if (config.databaseEnabled) {
            var response = await fetch('/api/brand/agents/' + encodeURIComponent(a.id) + '/rotate-key', { method: 'POST', credentials: 'same-origin' });
            var result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Không đổi được API key.');
            k = result.apiKey;
          }
          L.patch('agents', a.id, { keyTail: k.slice(-4) });
        } catch (error) { L.toast(error.message || 'Không đổi được API key.', { kind: 'error' }); return; }
        L.closeDialog(sheet);
        showKey(k);
      });
    });
    sb.querySelector('[data-delete]').addEventListener('click', function () {
      L.confirm({
        title: 'Xóa {n}?', vars: { n: a.name }, danger: true,
        items: ['Agent và API key ngừng hoạt động ngay.', 'Đề xuất đang chờ của agent vẫn giữ nguyên, bạn theo dõi trong Chiến dịch.', 'Hạn mức chưa dùng không bị trừ tiền.', 'Không thể hoàn tác.'],
        typed: a.name, confirmLabel: 'Xóa agent', onConfirm: function () { return L.wait(700); }
      }).then(async function (ok) {
        if (!ok) return;
        try {
          var configResponse = await fetch('/api/config', { credentials: 'same-origin' });
          var config = await configResponse.json();
          if (config.databaseEnabled) {
            var response = await fetch('/api/brand/agents/' + encodeURIComponent(a.id), { method: 'DELETE', credentials: 'same-origin' });
            if (!response.ok) { var result = await response.json(); throw new Error(result.error || 'Không xóa được agent.'); }
          } else L.pushDemo('deletedAgents', a.id);
        } catch (error) { L.toast(error.message || 'Không xóa được agent.', { kind: 'error' }); return; }
        LD.agents = LD.agents.filter(function (x) { return x.id !== a.id; });
        L.closeDialog(sheet);
        paint();
        L.toast('Đã xóa {n}', { vars: { n: a.name } });
      });
    });
    if (!sheet.open) L.openDialog(sheet);
  }

  /* ---------- copy snippet ---------- */
  $('[data-copy-snippet]').addEventListener('click', function () {
    var text = $('#mcp-snippet').textContent;
    var done = function () { L.toast('Đã sao chép cấu hình MCP'); };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, done); else done();
  });
})();
