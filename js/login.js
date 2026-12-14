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

  /* ---------- Google Identity Services ---------- */
  var googleStatus = $('#google-status');
  function rememberGoogleUser(user) {
    if (!user || !user.googleSub) return;
    try {
      localStorage.setItem('likeness-google-sub', user.googleSub);
      if (user.email) sessionStorage.setItem('likeness-google-email', user.email);
    } catch (e) {}
  }
  function googleMessage(message, isError) {
    googleStatus.textContent = message || '';
    googleStatus.classList.toggle('is-error', Boolean(isError));
  }
  window.handleGoogleCredential = async function (response) {
    if (!response || !response.credential) {
      googleMessage(t('Google không trả về thông tin đăng nhập. Vui lòng thử lại.'), true);
      return;
    }
    googleMessage(t('Đang xác thực tài khoản Google…'));
    try {
      var result = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ credential: response.credential })
      });
      var data = await result.json();
      if (!result.ok) throw new Error(data.error || t('Đăng nhập Google không thành công.'));
      rememberGoogleUser(data.user);
      googleMessage('');
      afterAuth();
    } catch (error) {
      googleMessage(error.message || t('Không kết nối được máy chủ đăng nhập.'), true);
    }
  };

  function loadGoogleScript() {
    return new Promise(function (resolve, reject) {
      if (window.google && window.google.accounts && window.google.accounts.id) return resolve();
      var script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = resolve;
      script.onerror = function () { reject(new Error(t('Không tải được dịch vụ đăng nhập Google.'))); };
      document.head.appendChild(script);
    });
  }

  async function initGoogleSignIn() {
    try {
      var configResponse = await fetch('/api/config', { credentials: 'same-origin' });
      var config = await configResponse.json();
      if (!configResponse.ok || !config.googleClientId) {
        googleMessage(t('Chưa có Google Client ID. Hãy cấu hình GOOGLE_CLIENT_ID trong .env.'), true);
        return;
      }
      await loadGoogleScript();
      window.google.accounts.id.initialize({
        client_id: config.googleClientId,
        callback: window.handleGoogleCredential,
        auto_select: false,
        ux_mode: 'popup'
      });
      window.google.accounts.id.renderButton($('#google-signin'), {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        text: 'continue_with',
        logo_alignment: 'left',
        width: Math.min(420, Math.max(240, $('#google-signin').clientWidth))
      });
      var sessionResponse = await fetch('/api/auth/me', { credentials: 'same-origin' });
      if (sessionResponse.ok) {
        var sessionData = await sessionResponse.json();
        rememberGoogleUser(sessionData.user);
        afterAuth();
      }
    } catch (error) {
      googleMessage(error.message || t('Không kết nối được máy chủ đăng nhập.'), true);
    }
  }
  initGoogleSignIn();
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
  function hasProfile(role) {
    try {
      var sub = localStorage.getItem('likeness-google-sub');
      if (!sub) return false;
      if (role === 'brand') {
        var brandProfile = JSON.parse(localStorage.getItem('likeness-brand-profile:' + sub) || 'null');
        return Boolean(brandProfile && brandProfile.name && brandProfile.circleWallet && brandProfile.circleWallet.address);
      }
      var creatorProfile = JSON.parse(localStorage.getItem('likeness-creator-profile:' + sub) || 'null');
      return Boolean(creatorProfile && creatorProfile.name);
    } catch (e) { return false; }
  }
  async function afterAuth() {
    var chosen = null;
    try {
      var sub = localStorage.getItem('likeness-google-sub');
      chosen = sub ? localStorage.getItem('likeness-role-chosen:' + sub) : null;
      localStorage.setItem('likeness-role', chosen || '');
    } catch (e) {}
    var account = null;
    try {
      var response = await fetch('/api/account', { credentials: 'same-origin' });
      if (response.ok) account = await response.json();
    } catch (_error) {}
    if (account && account.role) {
      chosen = account.role;
      try { localStorage.setItem('likeness-role-chosen:' + account.user.googleSub, chosen); } catch (_error) {}
      var profile = chosen === 'brand' ? account.brandProfile : account.creatorProfile;
      if (profile && profile.name || profile && profile.displayName) success(chosen, true);
      else success(chosen, false);
      return;
    }
    if (chosen && hasProfile(chosen)) success(chosen, true); else if (chosen) success(chosen, false); else show('role');
  }
  $$('[data-role]').forEach(function (b) {
    b.addEventListener('click', async function () {
      var r = b.getAttribute('data-role');
      try {
        var configResponse = await fetch('/api/config', { credentials: 'same-origin' });
        var config = await configResponse.json();
        if (config.databaseEnabled) {
          var saved = await fetch('/api/account/role', {
            method: 'PUT', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ role: r })
          });
          var result = await saved.json();
          if (!saved.ok) throw new Error(result.error || t('Không lưu được vai trò.'));
        }
      } catch (error) {
        googleMessage(error.message || t('Không lưu được vai trò.'), true);
        return;
      }
      try {
        var sub = localStorage.getItem('likeness-google-sub');
        if (sub) localStorage.setItem('likeness-role-chosen:' + sub, r);
        localStorage.setItem('likeness-role', r);
      } catch (e) {}
      success(r, false);
    });
  });
  function success(r, returning) {
    var dest = next || (r === 'creator' ? (returning ? 'creator/index.html' : 'creator/onboarding.html') : (returning ? 'brand/index.html' : 'brand/onboarding.html'));
    var label = r === 'creator' ? (returning ? t('Tổng quan creator') : t('thiết lập hồ sơ creator')) : (returning ? t('Tổng quan nhãn hàng') : t('thiết lập hồ sơ nhãn hàng'));
    $('[data-success-text]').textContent = t('Đang chuyển tới {dest}…', { dest: label });
    show('success');
    setTimeout(function () { location.href = L.url(dest); }, 1400);
  }
})();
