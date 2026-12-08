/*
 * Biểu đồ cột dạng viên nang rỗng (giống thẻ 05 trên trang chủ).
 * Chart.bars(el, points[{label, value, tip}], { unit, ariaLabel })
 * Có bảng ẩn cho trình đọc màn hình và tooltip khi rê chuột hoặc focus bàn phím.
 */
(function () {
  'use strict';
  var L = window.L, esc = L.esc;

  function bars(el, pts, o) {
    o = o || {};
    var max = Math.max.apply(null, pts.map(function (p) { return p.value; }).concat([1]));
    var step = Math.ceil(pts.length / 6);
    el.innerHTML =
      '<div class="chart">' +
        '<div class="chart-bars" role="img" aria-label="' + esc(o.ariaLabel || '') + '">' +
          pts.map(function (p, i) {
            return '<button type="button" class="chart-bar' + (p.value ? '' : ' is-zero') + '" style="--h:' + (p.value / max).toFixed(3) + '" data-i="' + i + '" aria-label="' + esc(p.tip) + '"><i></i></button>';
          }).join('') +
        '</div>' +
        '<div class="chart-axis" aria-hidden="true">' + pts.map(function (p, i) { return i % step === 0 || i === pts.length - 1 ? '<span>' + esc(p.label) + '</span>' : ''; }).join('') + '</div>' +
        '<table class="visually-hidden"><caption>' + esc(o.ariaLabel || '') + '</caption><tbody>' + pts.map(function (p) { return '<tr><th>' + esc(p.label) + '</th><td>' + esc(p.tip) + '</td></tr>'; }).join('') + '</tbody></table>' +
      '</div>';
    var chart = el.querySelector('.chart');
    var tip = document.createElement('div');
    tip.className = 'chart-tip';
    tip.hidden = true;
    chart.appendChild(tip);
    function show(b) {
      var p = pts[+b.getAttribute('data-i')];
      var cr = chart.getBoundingClientRect(), br = b.getBoundingClientRect();
      tip.textContent = p.tip;
      tip.hidden = false;
      var x = br.left - cr.left + br.width / 2;
      x = Math.max(tip.offsetWidth / 2, Math.min(cr.width - tip.offsetWidth / 2, x));
      tip.style.left = x + 'px';
      tip.style.top = (br.bottom - cr.top - br.height * (+b.style.getPropertyValue('--h') || 0) - 10) + 'px';
    }
    L.$$('.chart-bar', el).forEach(function (b) {
      b.addEventListener('pointerenter', function () { show(b); });
      b.addEventListener('focus', function () { show(b); });
      b.addEventListener('pointerleave', function () { tip.hidden = true; });
      b.addEventListener('blur', function () { tip.hidden = true; });
    });
  }

  // gom các khoản theo ngày / tuần / tháng
  function bucket(entries, days, by) {
    var LD = window.LD, out = [], fmt = L.fmt;
    var end = new Date(LD.NOW); end.setHours(23, 59, 59, 999);
    if (by === 'month') {
      var months = Math.max(1, Math.round(days / 30));
      for (var m = months - 1; m >= 0; m--) {
        var s = new Date(end.getFullYear(), end.getMonth() - m, 1), e = new Date(end.getFullYear(), end.getMonth() - m + 1, 1);
        out.push({ start: +s, end: +e, label: new Intl.DateTimeFormat(L.lang === 'en' ? 'en-US' : 'vi-VN', { month: 'short' }).format(s) });
      }
    } else {
      var size = by === 'week' ? 7 : 1;
      var n = Math.ceil(days / size);
      for (var i = n - 1; i >= 0; i--) {
        var e2 = +end - i * size * LD.D, s2 = e2 - size * LD.D;
        out.push({ start: s2, end: e2, label: fmt.dm(s2 + 1) });
      }
    }
    return out.map(function (b) {
      var sum = entries.filter(function (x) { return x.at >= b.start && x.at < b.end; }).reduce(function (a, x) { return a + x.net; }, 0);
      var range = by === 'day' ? fmt.date(b.start + 1) : fmt.dm(b.start + 1) + ' – ' + fmt.dm(b.end - 1);
      return { label: b.label, value: sum, tip: range + ': ' + fmt.money(sum) };
    });
  }

  window.LChart = { bars: bars, bucket: bucket };
})();
