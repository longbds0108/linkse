/* Thiết lập hồ sơ nhãn hàng sau khi đăng nhập và chọn vai trò. */
(function () {
  'use strict';
  var L = window.L, $ = L.$, t = L.t;
  var form = $('#brand-profile-form');
  var name = $('#brand-name');
  var industry = $('#brand-industry');
  var website = $('#brand-website');
  var status = $('#brand-profile-status');
  var profile;
  var googleSub = '';
  try { googleSub = localStorage.getItem('likeness-google-sub') || ''; } catch (e) {}
  var profileKey = googleSub ? 'likeness-brand-profile:' + googleSub : 'likeness-brand-profile';
  try { profile = JSON.parse(localStorage.getItem(profileKey) || 'null'); } catch (e) { profile = null; }

  if (profile) {
    name.value = profile.name || '';
    industry.value = profile.industry || '';
    website.value = profile.website || '';
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var valid = true;
    var nameError = name.value.trim().length < 2 ? t('Nhập tên nhãn hàng, ít nhất 2 ký tự.') : '';
    var industryError = industry.value ? '' : t('Chọn ngành hàng chính.');
    var websiteError = website.value.trim() && !website.checkValidity() ? t('Nhập website theo dạng https://example.com.') : '';
    $('#brand-name-error').textContent = nameError;
    $('#brand-industry-error').textContent = industryError;
    $('#brand-website-error').textContent = websiteError;
    [[name, nameError], [industry, industryError], [website, websiteError]].forEach(function (pair) {
      if (pair[1]) { pair[0].setAttribute('aria-invalid', 'true'); valid = false; }
      else pair[0].removeAttribute('aria-invalid');
    });
    if (!valid) {
      form.querySelector('[aria-invalid="true"]').focus();
      return;
    }

    var button = form.querySelector('[type="submit"]');
    L.btnLoading(button, true);
    status.textContent = '';
    var saved = {
      name: name.value.trim(),
      industry: industry.value,
      website: website.value.trim()
    };
    try {
      localStorage.setItem(profileKey, JSON.stringify(saved));
      localStorage.setItem('likeness-role', 'brand');
      localStorage.setItem('likeness-role-chosen', 'brand');
    } catch (error) {
      L.btnLoading(button, false);
      status.classList.add('is-error');
      status.textContent = t('Không lưu được hồ sơ trên trình duyệt này. Hãy kiểm tra dung lượng lưu trữ rồi thử lại.');
      return;
    }
    setTimeout(function () { location.href = L.url('brand/index.html'); }, 350);
  });
})();
