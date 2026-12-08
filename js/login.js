/* B1 — Đăng nhập và chọn vai trò */
(function () {
  'use strict';
  var L = window.L, $ = L.$, $$ = L.$$, t = L.t;
  var steps = $$('[data-step]');
  var next = L.params.get('next');
  var email = '';

  function show(name) {
    steps.forEach(function (s) { s.hidden = s.getAttribute('data-step') !== name; });
    var h = $('[data-step="' + name + '"] h1, [data-step="' + name + '"] h2');
    if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
  $$('[data-back]').forEach(function (b) { b.addEventListener('click', function () { show(b.getAttribute('data-back')); }); });

  /* ---------- email ---------- */
  var form = $('#email-form');
  var input = $('#email');
  var status = $('#email-status');
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    status.classList.remove('is-error');
    if (!input.value.trim() || !input.checkValidity()) {
      status.classList.add('is-error');
      status.textContent = t('Nhập địa chỉ email hợp lệ, ví dụ ten@email.com.');
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    input.removeAttribute('aria-invalid');
    email = input.value.trim();
    var btn = form.querySelector('button');
    L.btnLoading(btn, true);
    status.textContent = t('Đang gửi mã…');
    setTimeout(function () {
      L.btnLoading(btn, false);
      status.textContent = '';
      $('[data-otp-text]').textContent = t('Chúng tôi đã gửi mã 6 chữ số tới {email}. Mã có hiệu lực trong 10 phút.', { email: email });
      show('otp');
      startResend();
      clearOtp();
      boxes[0].focus();
    }, 900);
  });

  /* ---------- OTP ---------- */
  var otp = $('[data-otp]');
  var boxes = $$('input', otp);
  var err = $('#otp-err');
  function code() { return boxes.map(function (b) { return b.value; }).join(''); }
  function clearOtp() { boxes.forEach(function (b) { b.value = ''; }); }
  boxes.forEach(function (b, i) {
    b.addEventListener('input', function () {
      b.value = b.value.replace(/\D/g, '').slice(-1);
      otp.classList.remove('is-error');
      err.textContent = '';
      if (b.value && i < boxes.length - 1) boxes[i + 1].focus();
      if (code().length === 6) verify();
    });
    b.addEventListener('keydown', function (e) {
      if (e.key === 'Backspace' && !b.value && i > 0) boxes[i - 1].focus();
      if (e.key === 'ArrowLeft' && i > 0) boxes[i - 1].focus();
      if (e.key === 'ArrowRight' && i < boxes.length - 1) boxes[i + 1].focus();
    });
    b.addEventListener('paste', function (e) {
      var text = (e.clipboardData || window.clipboardData).getData('text').replace(/\D/g, '').slice(0, 6);
      if (!text) return;
      e.preventDefault();
      text.split('').forEach(function (d, j) { if (boxes[j]) boxes[j].value = d; });
      (boxes[text.length] || boxes[5]).focus();
      if (code().length === 6) verify();
    });
  });
  var submit = $('#otp-submit');
  $('#otp-form').addEventListener('submit', function (e) { e.preventDefault(); verify(); });
  var verifying = false;
  function verify() {
    if (verifying) return;
    if (code().length < 6) { err.textContent = t('Nhập đủ 6 chữ số.'); otp.classList.add('is-error'); return; }
    verifying = true;
    L.btnLoading(submit, true);
    setTimeout(function () {
      verifying = false;
      L.btnLoading(submit, false);
      if (code() === '000000') {
        otp.classList.remove('is-error');
        void otp.offsetWidth;
        otp.classList.add('is-error');
        err.textContent = t('Mã không đúng. Kiểm tra lại email hoặc gửi mã mới.');
        clearOtp();
        boxes[0].focus();
        return;
      }
      afterAuth();
    }, 800);
  }

  var resend = $('#resend');
  var timer;
  function startResend() {
    var s = 30;
    resend.disabled = true;
    clearInterval(timer);
    var paint = function () { resend.textContent = s > 0 ? t('Gửi lại sau {s} giây', { s: s }) : t('Gửi lại mã'); resend.disabled = s > 0; };
    paint();
    timer = setInterval(function () { s--; paint(); if (s <= 0) clearInterval(timer); }, 1000);
  }
  resend.addEventListener('click', function () { L.toast('Đã gửi mã mới tới {email}', { vars: { email: email } }); startResend(); });

  /* ---------- Google & ví ---------- */
  $('#google-btn').addEventListener('click', function () {
    var b = this;
    L.btnLoading(b, true);
    setTimeout(function () { L.btnLoading(b, false); afterAuth(); }, 900);
  });
  $$('[data-wallet]').forEach(function (b) {
    b.addEventListener('click', function () {
      var name = b.getAttribute('data-wallet');
      var st = b.querySelector('[data-wallet-state]');
      var werr = $('#wallet-err');
      werr.textContent = '';
      st.textContent = t('Đang chờ ví…');
      setTimeout(function () {
        if (!window.ethereum) {
          st.textContent = '';
          werr.textContent = t('Không tìm thấy {w} trên trình duyệt này. Cài tiện ích ví rồi thử lại, hoặc đăng nhập bằng email.', { w: name });
          return;
        }
        st.textContent = t('Đã kết nối');
        setTimeout(function () { L.closeDialog('wallet-dlg'); afterAuth(); }, 500);
      }, 900);
    });
  });

  /* ---------- vai trò ---------- */
  function afterAuth() {
    var chosen = null;
    try { chosen = localStorage.getItem('likeness-role-chosen'); } catch (e) {}
    if (chosen) success(chosen, true); else show('role');
  }
  $$('[data-role]').forEach(function (b) {
    b.addEventListener('click', function () {
      var r = b.getAttribute('data-role');
      try { localStorage.setItem('likeness-role-chosen', r); localStorage.setItem('likeness-role', r); } catch (e) {}
      success(r, false);
    });
  });
  function success(r, returning) {
    var dest = next || (r === 'creator' ? (returning ? 'creator/index.html' : 'creator/onboarding.html') : 'brand/index.html');
    var label = r === 'creator' ? (returning ? t('Tổng quan creator') : t('thiết lập hồ sơ creator')) : t('Tổng quan nhãn hàng');
    $('[data-success-text]').textContent = t('Đang chuyển tới {dest}…', { dest: label });
    show('success');
    setTimeout(function () { location.href = L.url(dest); }, 1400);
  }
})();
