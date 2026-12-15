/* B1 — Đăng nhập bằng Google và chọn vai trò (dữ liệu thật từ máy chủ) */
(function () {
  'use strict';
  var L = window.L, $ = L.$, $$ = L.$$, t = L.t;
  var steps = $$('[data-step]');
  var next = L.params.get('next');
  // chỉ cho phép chuyển tiếp trong cùng trang web
  if (next && (/^[a-z]+:/i.test(next) || next.indexOf('//') === 0)) next = null;

  function show(name) {
    steps.forEach(function (s) { s.hidden = s.getAttribute('data-step') !== name; });
    var h = $('[data-step="' + name + '"] h1, [data-step="' + name + '"] h2');
    if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
  $$('[data-back]').forEach(function (b) { b.addEventListener('click', function () { show(b.getAttribute('data-back')); }); });

  /* ---------- Google Identity Services ---------- */
  var googleStatus = $('#google-status');
  function googleMessage(message, isError) {
    googleStatus.textContent = message || '';
    googleStatus.classList.toggle('is-error', Boolean(isError));
  }
  function rememberEmail(user) {
    try { if (user && user.email) sessionStorage.setItem('likeness-google-email', user.email); } catch (e) {}
  }
  window.handleGoogleCredential = async function (response) {
    if (!response || !response.credential) {
      googleMessage(t('Google không trả về thông tin đăng nhập. Vui lòng thử lại.'), true);
      return;
    }
    googleMessage(t('Đang xác thực tài khoản Google…'));
    try {
      var data = await L.api('POST', '/api/auth/google', { credential: response.credential }, { allowSignedOut: true });
      rememberEmail(data.user);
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
      var me = await fetch('/api/auth/me', { credentials: 'same-origin' });
      if (me.ok) {
        var sessionData = await me.json();
        rememberEmail(sessionData.user);
        afterAuth();
        return;
      }
      var config = await L.api('GET', '/api/config', null, { allowSignedOut: true });
      if (!config.googleClientId) {
        googleMessage(t('Chưa có Google Client ID. Hãy cấu hình GOOGLE_CLIENT_ID trong .env.'), true);
        return;
      }
      if (!config.databaseEnabled) googleMessage(t('Máy chủ chưa kết nối cơ sở dữ liệu. Hãy cấu hình DATABASE_URL.'), true);
      await loadGoogleScript();
      window.google.accounts.id.initialize({
        client_id: config.googleClientId,
        callback: window.handleGoogleCredential,
        auto_select: false,
        ux_mode: 'popup'
      });
      window.google.accounts.id.renderButton($('#google-signin'), {
        type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', logo_alignment: 'left',
        width: Math.min(420, Math.max(240, $('#google-signin').clientWidth))
      });
    } catch (error) {
      googleMessage(error.message || t('Không kết nối được máy chủ đăng nhập.'), true);
    }
  }
  initGoogleSignIn();

  /* ---------- vai trò ---------- */
  async function afterAuth() {
    var account;
    try {
      account = await L.api('GET', '/api/account', null, { allowSignedOut: true });
    } catch (error) {
      show('start');
      googleMessage(error.message || t('Không tải được tài khoản.'), true);
      return;
    }
    if (!account.role) { show('role'); return; }
    var profile = account.role === 'brand' ? account.brandProfile : account.creatorProfile;
    success(account.role, Boolean(profile && (profile.name || profile.displayName)));
  }
  $$('[data-role]').forEach(function (b) {
    b.addEventListener('click', async function () {
      var r = b.getAttribute('data-role');
      $$('[data-role]').forEach(function (x) { x.disabled = true; });
      try {
        await L.api('PUT', '/api/account/role', { role: r });
      } catch (error) {
        $$('[data-role]').forEach(function (x) { x.disabled = false; });
        L.toast(error.message || 'Không lưu được vai trò.', { kind: 'error' });
        return;
      }
      success(r, false);
    });
  });
  function success(r, returning) {
    var dest = next || (r === 'creator' ? (returning ? 'creator/index.html' : 'creator/onboarding.html') : (returning ? 'brand/index.html' : 'brand/onboarding.html'));
    var label = r === 'creator' ? (returning ? t('Tổng quan creator') : t('thiết lập hồ sơ creator')) : (returning ? t('Tổng quan nhãn hàng') : t('thiết lập hồ sơ nhãn hàng'));
    $('[data-success-text]').textContent = t('Đang chuyển tới {dest}…', { dest: label });
    show('success');
    setTimeout(function () { location.href = L.url(dest); }, 600);
  }
})();
