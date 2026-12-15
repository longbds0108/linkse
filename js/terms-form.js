/*
 * Form điều khoản cấp phép, dùng chung cho Điều khoản (B4) và Onboarding bước 4 (B2, dạng rút gọn).
 * TermsForm.render(el, values, { compact, idPrefix }) → { get, validate, onChange, set }
 */
(function () {
  'use strict';
  var L = window.L, LD = window.LD, t = L.t, esc = L.esc;

  function marketRange(cats) {
    var pool = LD.creators.filter(function (c) {
      return c.handle !== LD.me.creator && (!cats.length || c.categories.some(function (x) { return cats.indexOf(x) > -1; }));
    }).map(function (c) { return c.price; }).sort(function (a, b) { return a - b; });
    if (!pool.length) return null;
    var lo = pool[Math.floor(pool.length * 0.2)], hi = pool[Math.min(pool.length - 1, Math.ceil(pool.length * 0.8))];
    return [lo, hi];
  }

  function render(el, v, o) {
    o = o || {};
    var p = o.idPrefix || 'tf';
    var listeners = [];
    el.innerHTML =
      '<div class="form">' +
        '<div class="grid grid-2" style="gap:22px">' +
          '<div class="fld"><label for="' + p + '-price">Giá mỗi lần render</label>' +
            '<div class="affix"><input class="input num" id="' + p + '-price" name="price" type="number" inputmode="decimal" min="0.1" max="10000" step="any" value="' + v.price + '" aria-describedby="' + p + '-price-hint ' + p + '-price-err"><span>USDC</span></div>' +
            '<p class="hint" id="' + p + '-price-hint" data-market></p><p class="err" id="' + p + '-price-err"></p></div>' +
          '<div class="fld"><span class="label" id="' + p + '-net-l">Bạn thực nhận mỗi lần</span>' +
            '<p class="tf-net num" aria-labelledby="' + p + '-net-l" data-net></p><p class="hint">' + esc(t('Sau khi trừ phí nền tảng {p}.', { p: L.fmt.pct(LD.FEE) })) + '</p></div>' +
        '</div>' +

        '<fieldset><legend>Ngành hàng được phép</legend>' +
          '<div class="tiles-grid">' + LD.categories.map(function (c) {
            return '<label class="check-tile"><input type="checkbox" name="cat" value="' + c.id + '"' + (v.categories.indexOf(c.id) > -1 ? ' checked' : '') + '><span>' + L.icon(c.icon) + esc(c.label) + '</span></label>';
          }).join('') + '</div>' +
          '<p class="err" id="' + p + '-cat-err"></p>' +
        '</fieldset>' +

        '<fieldset class="tf-locked"><legend>Luôn bị cấm</legend>' +
          '<div class="tiles-grid">' + LD.forbidden.map(function (f) {
            return '<label class="check-tile check-tile--locked"><input type="checkbox" disabled aria-describedby="' + p + '-lock-note"><span>' + L.icon('lock') + esc(f.label) + '</span></label>';
          }).join('') + '</div>' +
          '<p class="hint" id="' + p + '-lock-note" style="margin-top:10px">Các danh mục này bị khóa cho mọi creator để bảo vệ bạn và người xem. Không ai mở được, kể cả bạn.</p>' +
        '</fieldset>' +

        '<fieldset><legend>Kênh phát</legend>' +
          '<div class="tiles-grid">' + LD.channels.map(function (c) {
            return '<label class="check-tile"><input type="checkbox" name="ch" value="' + c.id + '"' + (v.channels.indexOf(c.id) > -1 ? ' checked' : '') + '><span>' + esc(c.label) + '</span></label>';
          }).join('') + '</div>' +
          '<p class="err" id="' + p + '-ch-err"></p>' +
        '</fieldset>' +

        '<div class="grid grid-2" style="gap:22px">' +
          '<div class="fld"><label for="' + p + '-renders">Số render tối đa mỗi giấy phép</label>' +
            '<input class="input num" id="' + p + '-renders" name="renders" type="number" inputmode="numeric" min="1" max="100" step="1" value="' + v.maxRenders + '" aria-describedby="' + p + '-renders-err"><p class="err" id="' + p + '-renders-err"></p></div>' +
          '<div class="fld"><label for="' + p + '-days">Thời hạn tối đa</label>' +
            '<div class="affix"><input class="input num" id="' + p + '-days" name="days" type="number" inputmode="numeric" min="7" max="365" step="1" value="' + v.maxDays + '" aria-describedby="' + p + '-days-err"><span data-unit-days>ngày</span></div><p class="err" id="' + p + '-days-err"></p></div>' +
        '</div>' +

        (o.compact ? '' :
        '<div class="fld"><label for="' + p + '-note">Ghi chú cho nhãn hàng</label>' +
          '<textarea class="textarea" id="' + p + '-note" name="note" maxlength="240" rows="3" placeholder="Ví dụ: không dùng cho sản phẩm có cồn.">' + esc(v.note || '') + '</textarea>' +
          '<p class="hint" data-note-count></p></div>') +
      '</div>';
    L.translate(el);

    var $ = function (s) { return el.querySelector(s); };
    var price = $('#' + p + '-price'), renders = $('#' + p + '-renders'), days = $('#' + p + '-days'), note = $('#' + p + '-note');

    function get() {
      return {
        price: parseFloat(price.value) || 0,
        categories: L.$$('input[name=cat]:checked', el).map(function (i) { return i.value; }),
        channels: L.$$('input[name=ch]:checked', el).map(function (i) { return i.value; }),
        maxRenders: parseInt(renders.value, 10) || 0,
        maxDays: parseInt(days.value, 10) || 0,
        note: note ? note.value.trim() : v.note
      };
    }
    function paint() {
      var g = get();
      var r = marketRange(g.categories);
      $('[data-market]').textContent = r ? t('Creator cùng ngành thường đặt {a}–{b} USDC mỗi lần render.', { a: L.fmt.int(r[0]), b: L.fmt.int(r[1]) }) : '';
      $('[data-net]').innerHTML = esc(L.fmt.usdc(LD.net(g.price))) + ' <small>USDC</small>';
      if (note) $('[data-note-count]').textContent = t('{n}/240 ký tự', { n: note.value.length });
    }
    function setErr(id, msg, input) {
      var e = $('#' + p + '-' + id + '-err');
      e.textContent = msg ? t(msg) : '';
      if (input) { if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid'); }
      return !msg;
    }
    function validate() {
      var g = get(), ok = true;
      ok = setErr('price', g.price < 0.1 ? 'Giá tối thiểu là 0,1 USDC.' : g.price > 10000 ? 'Giá tối đa là 10.000 USDC.' : '', price) && ok;
      ok = setErr('cat', g.categories.length ? '' : 'Chọn ít nhất một ngành hàng.') && ok;
      ok = setErr('ch', g.channels.length ? '' : 'Chọn ít nhất một kênh phát.') && ok;
      ok = setErr('renders', g.maxRenders < 1 || g.maxRenders > 100 ? 'Nhập số từ 1 đến 100.' : '', renders) && ok;
      ok = setErr('days', g.maxDays < 7 || g.maxDays > 365 ? 'Nhập số ngày từ 7 đến 365.' : '', days) && ok;
      if (!ok) { var first = el.querySelector('[aria-invalid="true"]') || el.querySelector('.err:not(:empty)'); if (first && first.focus) first.focus(); }
      return ok;
    }
    el.addEventListener('input', function () { paint(); listeners.forEach(function (fn) { fn(get()); }); });
    el.addEventListener('change', function () { paint(); listeners.forEach(function (fn) { fn(get()); }); });
    paint();
    return { get: get, validate: validate, onChange: function (fn) { listeners.push(fn); } };
  }

  window.TermsForm = { render: render, marketRange: marketRange };
})();
