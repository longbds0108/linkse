/* Brand profile creation and Circle User-Controlled Wallet onboarding. */
(function () {
  'use strict';
  var L = window.L, $ = L.$, t = L.t;
  var form = $('#brand-profile-form');
  var name = $('#brand-name');
  var industry = $('#brand-industry');
  var website = $('#brand-website');
  var status = $('#brand-profile-status');
  var walletStatus = $('[data-circle-wallet-status]');
  var walletError = $('[data-circle-wallet-error]');
  var googleSub = '';
  try { googleSub = localStorage.getItem('likeness-google-sub') || ''; } catch (_error) {}
  var profileKey = googleSub ? 'likeness-brand-profile:' + googleSub : 'likeness-brand-profile';
  var draftKey = 'likeness-brand-onboarding-draft:' + googleSub;
  var profile = null;
  var draft = null;
  try {
    profile = JSON.parse(localStorage.getItem(profileKey) || 'null');
    draft = googleSub ? JSON.parse(localStorage.getItem(draftKey) || 'null') : null;
  } catch (_error) {}

  if (profile) {
    name.value = profile.name || '';
    industry.value = profile.industry || '';
    website.value = profile.website || '';
  } else if (draft) {
    name.value = draft.name || '';
    industry.value = draft.industry || '';
    website.value = draft.website || '';
  }

  function showWallet(wallet) {
    if (!wallet) return;
    walletStatus.textContent = (wallet.blockchain || 'ARC-TESTNET') + ' · ' + wallet.address;
  }

  async function saveProfile(saved, wallet) {
    var fullProfile = Object.assign({}, saved, { circleWallet: wallet });
    try {
      var configResponse = await fetch('/api/config', { credentials: 'same-origin' });
      var config = await configResponse.json();
      if (config.databaseEnabled) {
        var response = await fetch('/api/profile/brand', {
          method: 'PUT', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(fullProfile)
        });
        var result = await response.json();
        if (!response.ok) throw new Error(result.error || t('Không lưu được hồ sơ nhãn hàng.'));
        fullProfile = Object.assign({}, fullProfile, result.profile);
      }
    } catch (error) {
      status.classList.add('is-error');
      status.textContent = error.message || t('Không lưu được hồ sơ nhãn hàng.');
      L.btnLoading(form.querySelector('[type="submit"]'), false);
      return;
    }
    try {
      localStorage.setItem(profileKey, JSON.stringify(fullProfile));
      localStorage.setItem('likeness-role', 'brand');
      localStorage.setItem('likeness-role-chosen', 'brand');
      if (googleSub) {
        localStorage.setItem('likeness-role-chosen:' + googleSub, 'brand');
        localStorage.removeItem(draftKey);
      }
    } catch (_error) {
      status.classList.add('is-error');
      status.textContent = t('Không lưu được hồ sơ trên trình duyệt này. Hãy kiểm tra dung lượng lưu trữ rồi thử lại.');
      var button = form.querySelector('[type="submit"]');
      L.btnLoading(button, false);
      return;
    }
    status.classList.remove('is-error');
    status.textContent = t('Đã lưu hồ sơ và ví Circle.');
    setTimeout(function () { location.href = L.url('brand/index.html'); }, 500);
  }

  var wallet = window.LikenessCircleWallet && googleSub ? window.LikenessCircleWallet.getWallet(googleSub) : null;
  showWallet(wallet);
  if (window.LikenessCircleWallet) {
    var circleError = window.LikenessCircleWallet.consumeError();
    if (circleError) {
      walletError.textContent = circleError;
      status.classList.add('is-error');
      status.textContent = t('Chưa tạo được ví Circle. Kiểm tra cấu hình rồi thử lưu lại.');
    }
  }

  var search = new URLSearchParams(location.search);
  if (search.get('circleWallet') === 'ready') {
    wallet = window.LikenessCircleWallet && googleSub ? window.LikenessCircleWallet.getWallet(googleSub) : null;
    var pendingDraft = null;
    try { pendingDraft = JSON.parse(localStorage.getItem(draftKey) || 'null'); } catch (_error) {}
    if (wallet && pendingDraft) {
      name.value = pendingDraft.name || '';
      industry.value = pendingDraft.industry || '';
      website.value = pendingDraft.website || '';
      showWallet(wallet);
      walletStatus.textContent = 'Ví Circle đã tạo · ' + (wallet.blockchain || 'ARC-TESTNET') + ' · ' + wallet.address;
      saveProfile(pendingDraft, wallet);
    }
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var saved = {
      name: name.value.trim(),
      industry: industry.value,
      website: website.value.trim()
    };
    var nameError = saved.name.length < 2 ? t('Nhập tên nhãn hàng, ít nhất 2 ký tự.') : '';
    var industryError = saved.industry ? '' : t('Chọn ngành hàng chính.');
    var websiteError = saved.website && !website.checkValidity() ? t('Nhập website theo dạng https://example.com.') : '';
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

    var button = form.querySelector('[type="submit"]');
    L.btnLoading(button, true);
    status.classList.remove('is-error');
    walletError.textContent = '';
    wallet = window.LikenessCircleWallet && googleSub ? window.LikenessCircleWallet.getWallet(googleSub) : null;
    if (wallet) {
      saveProfile(saved, wallet);
      return;
    }
    if (!window.LikenessCircleWallet) {
      L.btnLoading(button, false);
      status.classList.add('is-error');
      status.textContent = t('Circle Wallet SDK chưa tải được. Hãy tải lại trang rồi thử lại.');
      return;
    }
    walletStatus.textContent = t('Đang chuẩn bị đăng nhập Circle bằng Google…');
    status.textContent = t('Chọn đúng tài khoản Google bạn vừa dùng cho Likeness để liên kết ví.');
    window.LikenessCircleWallet.start(saved, googleSub).catch(function (error) {
      L.btnLoading(button, false);
      status.classList.add('is-error');
      walletError.textContent = error.message || t('Không thể bắt đầu tạo ví Circle.');
      walletStatus.textContent = t('Chưa tạo ví Circle.');
    });
  });
})();
