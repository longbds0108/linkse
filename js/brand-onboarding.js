/* Brand profile (saved on the server) and Circle wallet linking. */
(function () {
  'use strict';
  var L = window.L, LD = window.LD, $ = L.$, t = L.t;
  var form = $('#brand-profile-form');
  var name = $('#brand-name');
  var industry = $('#brand-industry');
  var website = $('#brand-website');
  var status = $('#brand-profile-status');
  var walletStatus = $('[data-circle-wallet-status]');
  var walletError = $('[data-circle-wallet-error]');
  var button = form.querySelector('[type="submit"]');
  var profile = LD.brandProfile;
  var CW = window.LikenessCircleWallet;

  if (profile) {
    name.value = profile.name || '';
    industry.value = profile.industry || '';
    website.value = profile.website || '';
  }
  function linked() { return profile && profile.circleWallet && profile.circleWallet.address; }
  function paintWallet() {
    if (linked()) walletStatus.innerHTML = L.esc(t('Đã kết nối ví')) + ' · <span translate="no">' + L.esc(profile.circleWallet.address) + '</span>';
    button.querySelector('.btn-label').textContent = t(profile && !linked() ? 'Kết nối ví Circle' : 'Lưu hồ sơ và tiếp tục');
  }
  paintWallet();

  var result = CW && CW.consumeResult();
  if (result && result.kind === 'link') {
    if (result.ok) {
      status.textContent = t('Đã lưu hồ sơ và ví Circle.');
      setTimeout(function () { location.href = L.url('brand/index.html'); }, 600);
    } else {
      walletError.textContent = t(result.message);
      status.classList.add('is-error');
      status.textContent = t('Chưa kết nối được ví Circle. Bạn có thể thử lại, hoặc vào trang quản lý và kết nối sau.');
      addSkip();
    }
  }
  function addSkip() {
    if ($('[data-skip-wallet]')) return;
    var a = document.createElement('a');
    a.className = 'btn btn-ghost';
    a.href = L.url('brand/index.html');
    a.setAttribute('data-skip-wallet', '');
    a.innerHTML = '<span>' + L.esc(t('Để sau')) + '</span>';
    button.parentNode.insertBefore(a, button);
  }

  function linkWallet() {
    if (!CW) {
      L.btnLoading(button, false);
      status.classList.add('is-error');
      status.textContent = t('Circle Wallet SDK chưa tải được. Hãy tải lại trang rồi thử lại.');
      return;
    }
    walletStatus.textContent = t('Đang chuẩn bị đăng nhập Circle bằng Google…');
    status.classList.remove('is-error');
    status.textContent = t('Chọn đúng tài khoản Google bạn vừa dùng cho Likeness để liên kết ví.');
    CW.run({ kind: 'link', returnTo: '/brand/onboarding.html' }).catch(function (error) {
      L.btnLoading(button, false);
      status.classList.add('is-error');
      walletError.textContent = error.message || t('Không thể bắt đầu tạo ví Circle.');
      walletStatus.textContent = t('Chưa tạo ví Circle.');
      addSkip();
    });
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var saved = { name: name.value.trim(), industry: industry.value, website: website.value.trim() };
    var nameError = saved.name.length < 2 ? t('Nhập tên nhãn hàng, ít nhất 2 ký tự.') : '';
    var industryError = saved.industry ? '' : t('Chọn ngành hàng chính.');
    var websiteError = saved.website && (!website.checkValidity() || !/^https:\/\//i.test(saved.website)) ? t('Nhập website theo dạng https://example.com.') : '';
    $('#brand-name-error').textContent = nameError;
    $('#brand-industry-error').textContent = industryError;
    $('#brand-website-error').textContent = websiteError;
    [[name, nameError], [industry, industryError], [website, websiteError]].forEach(function (pair) {
      if (pair[1]) pair[0].setAttribute('aria-invalid', 'true');
      else pair[0].removeAttribute('aria-invalid');
    });
    if (nameError || industryError || websiteError) {
      form.querySelector('[aria-invalid="true"]').focus();
      return;
    }
    L.btnLoading(button, true);
    status.classList.remove('is-error');
    walletError.textContent = '';
    L.api('PUT', '/api/profile/brand', saved).then(function (res) {
      profile = Object.assign({}, profile || {}, res.profile, {
        circleWallet: res.profile.circleWalletAddress ? { id: res.profile.circleWalletId, address: res.profile.circleWalletAddress } : null
      });
      if (linked()) {
        status.textContent = t('Đã lưu hồ sơ.');
        setTimeout(function () { location.href = L.url('brand/index.html'); }, 400);
        return;
      }
      linkWallet();
    }, function (error) {
      L.btnLoading(button, false);
      status.classList.add('is-error');
      status.textContent = error.message || t('Không lưu được hồ sơ nhãn hàng.');
    });
  });
})();
