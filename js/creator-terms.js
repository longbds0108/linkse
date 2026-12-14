/* B4 — Điều khoản cấp phép */
(function () {
  'use strict';
  var L = window.L, LD = window.LD, $ = L.$, t = L.t, esc = L.esc, fmt = L.fmt;
  var me = LD.creator(LD.me.creator);
  var form = $('#terms-form');
  var saveBtn = $('[data-save]'), resetBtn = $('[data-reset]'), stateEl = $('[data-save-state]');
  var saved = snapshot(me);
  var api;

  function snapshot(c) { return { price: c.price, categories: c.categories.slice(), channels: c.channels.slice(), maxRenders: c.maxRenders, maxDays: c.maxDays, note: c.note || '' }; }
  function same(a, b) { return JSON.stringify(norm(a)) === JSON.stringify(norm(b)); }
  function norm(v) { return { p: v.price, c: v.categories.slice().sort(), ch: v.channels.slice().sort(), r: v.maxRenders, d: v.maxDays, n: v.note || '' }; }

  function paintVersion() {
    $('[data-version]').textContent = t('Phiên bản {v}', { v: me.termsVersion });
  }

  L.region($('#terms-fields'), {
    skeleton: 'detail',
    load: function () { return saved; },
    render: function (el, v) {
      api = window.TermsForm.render(el, v, { idPrefix: 'tm' });
      api.onChange(onChange);
      preview(api.get());
    }
  });
  paintVersion();

  function onChange(v) {
    var dirty = !same(v, saved);
    saveBtn.disabled = !dirty;
    resetBtn.disabled = !dirty;
    stateEl.textContent = dirty ? t('Có thay đổi chưa lưu') : '';
    preview(v);
  }

  function preview(v) {
    var box = $('[data-preview]');
    L.html(box,
      '<div class="cc-top">' + L.ava(me.name, null, false, me.avatar) + '<div><p class="cc-name" translate="no">' + esc(me.name) + '</p><p class="verified">' + L.icon(me.kycStatus === 'verified' ? 'shield' : 'info') + esc(t(me.kycStatus === 'verified' ? 'Đã xác minh danh tính' : 'Chưa xác minh danh tính')) + '</p></div></div>' +
      '<div class="chips">' + (v.categories.length ? v.categories.map(function (c) { return '<span class="chip chip--static">' + esc(L.catLabel(c)) + '</span>'; }).join('') : '<span class="hint">' + esc(t('Chưa chọn ngành hàng')) + '</span>') + '</div>' +
      '<dl class="kv">' +
        '<div><dt>' + esc(t('Giá mỗi lần render')) + '</dt><dd class="num">' + fmt.money(v.price || 0) + '</dd></div>' +
        '<div><dt>' + esc(t('Kênh phát')) + '</dt><dd>' + esc(v.channels.length ? L.chList(v.channels) : '—') + '</dd></div>' +
        '<div><dt>' + esc(t('Số render tối đa')) + '</dt><dd class="num">' + (v.maxRenders || '—') + '</dd></div>' +
        '<div><dt>' + esc(t('Thời hạn tối đa')) + '</dt><dd>' + esc(t('{n} ngày', { n: v.maxDays || '—' })) + '</dd></div>' +
      '</dl>' +
      (v.note ? '<div class="well" style="padding:14px 16px"><p class="micro" style="margin-bottom:4px">' + esc(t('Ghi chú')) + '</p><p style="font-size:13px" translate="no">' + esc(v.note) + '</p></div>' : '') +
      '<p class="hint">' + esc(t('Ví dụ: với giấy phép {r} lần render, nhãn hàng phải giữ sẵn {m} cho bạn.', { r: v.maxRenders || 0, m: fmt.money((v.price || 0) * (v.maxRenders || 0)) })) + '</p>');
  }

  resetBtn.addEventListener('click', function () {
    L.region($('#terms-fields'), {
      skeleton: 'detail', delay: 0, force: true,
      load: function () { return saved; },
      render: function (el, v) { api = window.TermsForm.render(el, v, { idPrefix: 'tm' }); api.onChange(onChange); onChange(api.get()); }
    });
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!api || !api.validate()) { stateEl.textContent = t('Kiểm tra lại các mục được đánh dấu.'); return; }
    var v = api.get();
    L.btnLoading(saveBtn, true);
    stateEl.textContent = t('Đang lưu…');
    setTimeout(async function () {
      L.btnLoading(saveBtn, false);
      var patch = Object.assign({}, v, { termsVersion: me.termsVersion + 1 });
      if (LD.databaseEnabled) {
        try {
          var response = await fetch('/api/profile/creator', {
            method: 'PUT', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ handle: me.handle, displayName: me.name, country: me.country, bio: me.bio, terms: patch })
          });
          var result = await response.json();
          if (!response.ok) throw new Error(result.error || 'Không lưu được điều khoản.');
        } catch (error) {
          saveBtn.disabled = false;
          resetBtn.disabled = false;
          stateEl.textContent = error.message || t('Không lưu được điều khoản.');
          return;
        }
      }
      me.termsVersion += 1;
      Object.assign(me, patch);
      L.setDemo('terms', patch);
      saved = snapshot(me);
      saveBtn.disabled = true;
      resetBtn.disabled = true;
      stateEl.textContent = t('Đã lưu lúc {time}', { time: fmt.time(Date.now()) });
      paintVersion();
      L.toast('Đã lưu điều khoản phiên bản {v}', { vars: { v: me.termsVersion } });
    }, 900);
  });

  window.addEventListener('beforeunload', function (e) {
    if (!saveBtn.disabled) { e.preventDefault(); e.returnValue = ''; }
  });
})();
