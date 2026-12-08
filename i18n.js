/*
 * Chuyển ngôn ngữ Việt / Anh cho trang chủ.
 * Mỗi phần tử có data-i18n="khóa" (nội dung chữ), data-i18n-html (có thẻ HTML),
 * data-i18n-aria (aria-label). Chọn ngôn ngữ được lưu trong localStorage; đổi ngôn ngữ thì tải lại trang
 * để hiệu ứng tách chữ (data-split) chạy lại đúng với nội dung mới.
 * Chạy đồng bộ ở cuối <body>, trước main.js và ripple.js (defer), nên các script đó đọc nội dung đã dịch.
 */
(function () {
  var STORAGE_KEY = 'likeness-lang';
  var DEFAULT_LANG = 'vi';

  var DICT = {
    vi: {
      title: 'Likeness — Cấp phép gương mặt cho quảng cáo AI trên Arc',
      description: 'Cho thuê gương mặt cho quảng cáo AI. Bạn đặt giá, bạn duyệt, và chỉ được trả khi quảng cáo đã tạo xong.',
      ogTitle: 'Likeness — Cấp phép gương mặt cho quảng cáo AI trên Arc',
      ogDescription: 'Bạn đặt giá, bạn duyệt từng quảng cáo. Tiền chỉ chuyển khi quảng cáo đã tạo xong.',
      ogLocale: 'vi_VN',

      skip: 'Bỏ qua, đi tới nội dung chính',
      brandAria: 'Likeness — về đầu trang',
      statusLocal: 'giờ địa phương',
      navMainAria: 'Chính',
      navProcess: 'Quy trình',
      navVerify: 'Kiểm chứng quảng cáo',
      navProductCaption: 'Sản phẩm',
      navAbout: 'Về Likeness',
      navContact: 'Liên hệ',
      navCompanyCaption: 'Công ty',
      langGroupAria: 'Ngôn ngữ',
      ctaCreator: 'Tôi là creator',
      ctaBrand: 'Tôi là nhãn hàng',
      menuOpen: 'Mở menu',
      mobileAria: 'Di động',

      heroTitle: 'Cho thuê gương mặt cho quảng cáo AI. <span class="tone">Bạn quyết định mọi thứ.</span>',
      heroLede: 'Đặt giá, duyệt từng quảng cáo, nhận USDC trên Arc. Không quảng cáo nào chạy khi bạn chưa đồng ý.',

      techTitle: 'Chạy trên Arc',
      techTags: 'USDC · Smart contract · C2PA',

      metricsKicker: 'Hiệu năng',
      metricsLive: 'Đo trực tiếp',
      dialUnit: 'Khung hình mỗi giây<br>trên thiết bị của bạn',
      metricsTitle: 'Mọi số liệu ở đây do trình duyệt của bạn đo. <span class="tone">Không số nào được viết sẵn.</span>',
      metricLoad: 'Thời gian tải trang',
      metricMeasuring: 'Đang đo…',
      metricFcp: 'Thời gian hiển thị nội dung đầu tiên',
      metricWeight: 'Tài nguyên đã tải',
      metricLibs: 'Thư viện JavaScript bên ngoài',
      metricCounting: 'Đang đếm…',

      featuresKicker: 'Quy trình',
      featuresCount: 'Năm bước · một luồng',
      featuresTitle: 'Không quảng cáo nào chạy khi bạn chưa duyệt.',
      featuresAside: 'Bạn đặt điều khoản. Nhãn hàng đề xuất. Bạn duyệt. Quảng cáo xong thì tiền về ví bạn. Ai cũng kiểm tra được file là thật.',
      featuresMore: 'Xem kế hoạch đầy đủ',
      cardTerms: 'Điều khoản',
      cardTermsText: 'Bạn đặt giá, ngành hàng và số lần được dùng.',
      cardPropose: 'Đề xuất',
      cardProposeText: 'Nhãn hàng gửi ý tưởng quảng cáo, trong phạm vi bạn cho phép.',
      cardApprove: 'Duyệt',
      cardApproveText: 'Bạn duyệt hoặc từ chối từng quảng cáo.',
      cardPay: 'Thanh toán',
      cardPayText: 'Tiền chuyển cho bạn khi quảng cáo đã tạo xong.',
      cardVerify: 'Kiểm chứng',
      cardVerifyText: 'Ai cũng kiểm tra được file có thật hay không.',
      switchAria: 'Tạm giữ đề xuất',
      switchOn: 'Đang tạm giữ đề xuất',
      switchOff: 'Đang nhận đề xuất',

      principlesKicker: 'Nguyên tắc',
      principlesCaption: 'Đặt điều khoản · Duyệt · Trả khi xong',
      aboutHeading: 'Về Likeness',
      principlesText: 'Gương mặt là của bạn. Bạn luôn có quyền nói không, và có thể thu hồi quyền dùng bất cứ lúc nào.',
      p1Title: 'Điều khoản',
      p1Text: 'Bạn đặt giá và phạm vi dùng. Mọi thay đổi đều có phiên bản.',
      p2Title: 'Duyệt',
      p2Text: 'Không quảng cáo nào được tạo khi bạn chưa đồng ý. Đề xuất không duyệt trong 72 giờ sẽ tự hết hạn.',
      p3Title: 'Trả khi xong',
      p3Text: 'Thu hồi quyền dùng bằng một thao tác. Quảng cáo đang chờ sẽ bị hủy.',

      ctaTitle: 'Bắt đầu với giá của bạn. <span class="tone">Bạn quyết định.</span>',

      footerOpened: 'Mở trang lúc',
      footerDevice: 'Giờ thiết bị của bạn',
      footerAria: 'Chân trang',
      footerPlan: 'Kế hoạch',
      footerResources: 'Tài nguyên',
      footerTop: 'Lên đầu trang',
      footerLegal: 'Quyền riêng tư · Bảo mật · Điều khoản',
      footerTag: 'Cấp phép có kiểm soát'
    },

    en: {
      title: 'Likeness — License your face for AI-made ads on Arc',
      description: 'License your face for AI ads. You set the price, you approve, and you get paid only when the ad is ready.',
      ogTitle: 'Likeness — License your face for AI-made ads on Arc',
      ogDescription: 'You set the price and approve every ad. Money moves only when the ad is ready.',
      ogLocale: 'en_US',

      skip: 'Skip to main content',
      brandAria: 'Likeness — back to top',
      statusLocal: 'your local time',
      navMainAria: 'Main',
      navProcess: 'How it works',
      navVerify: 'Verify an ad',
      navProductCaption: 'Product',
      navAbout: 'About',
      navContact: 'Contact',
      navCompanyCaption: 'Company',
      langGroupAria: 'Language',
      ctaCreator: "I'm a creator",
      ctaBrand: "I'm a brand",
      menuOpen: 'Open menu',
      mobileAria: 'Mobile',

      heroTitle: 'License your face for AI ads. <span class="tone">You decide everything.</span>',
      heroLede: 'Set your price, approve every ad, and get paid in USDC on Arc. No ad runs until you agree.',

      techTitle: 'Runs on Arc',
      techTags: 'USDC · Smart contracts · C2PA',

      metricsKicker: 'Performance',
      metricsLive: 'Measured live',
      dialUnit: 'Frames per second<br>on your device',
      metricsTitle: 'Every number here is measured by your browser. <span class="tone">None was written in advance.</span>',
      metricLoad: 'Page load time',
      metricMeasuring: 'Measuring…',
      metricFcp: 'Time to first content',
      metricWeight: 'Resources loaded',
      metricLibs: 'External JavaScript libraries',
      metricCounting: 'Counting…',

      featuresKicker: 'How it works',
      featuresCount: 'Five steps · one flow',
      featuresTitle: 'No ad runs until you approve it.',
      featuresAside: 'You set the terms. The brand proposes. You approve. When the ad is ready, the money goes to your wallet. Anyone can check that the file is real.',
      featuresMore: 'Read the full plan',
      cardTerms: 'Terms',
      cardTermsText: 'You set the price, the categories and how many uses.',
      cardPropose: 'Proposals',
      cardProposeText: 'The brand sends ad ideas within the limits you allow.',
      cardApprove: 'Approve',
      cardApproveText: 'You approve or reject each ad.',
      cardPay: 'Payment',
      cardPayText: 'Money goes to you when the ad is ready.',
      cardVerify: 'Verify',
      cardVerifyText: 'Anyone can check whether a file is real.',
      switchAria: 'Pause proposals',
      switchOn: 'Proposals paused',
      switchOff: 'Accepting proposals',

      principlesKicker: 'Principles',
      principlesCaption: 'Set terms · Approve · Paid on delivery',
      aboutHeading: 'About Likeness',
      principlesText: 'Your face is yours. You can always say no, and revoke access at any time.',
      p1Title: 'Terms',
      p1Text: 'You set the price and the scope. Every change is versioned.',
      p2Title: 'Approve',
      p2Text: 'No ad is created until you agree. Proposals not approved within 72 hours expire.',
      p3Title: 'Paid on delivery',
      p3Text: 'Revoke access in one step. Pending ads are cancelled.',

      ctaTitle: 'Start with your price. <span class="tone">You decide.</span>',

      footerOpened: 'Page opened at',
      footerDevice: 'Your device time',
      footerAria: 'Footer',
      footerPlan: 'Plan',
      footerResources: 'Resources',
      footerTop: 'Back to top',
      footerLegal: 'Privacy · Security · Terms',
      footerTag: 'Licensing you control'
    }
  };

  function readLang() {
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'vi' || saved === 'en') return saved;
    } catch (e) {
      // localStorage bị chặn: dùng ngôn ngữ mặc định.
    }
    return DEFAULT_LANG;
  }

  var lang = readLang();
  var t = DICT[lang];

  document.documentElement.lang = lang;
  document.title = t.title;
  setMeta('meta[name="description"]', t.description);
  setMeta('meta[property="og:title"]', t.ogTitle);
  setMeta('meta[property="og:description"]', t.ogDescription);
  setMeta('meta[property="og:locale"]', t.ogLocale);

  forEach('[data-i18n]', function (el) {
    el.textContent = t[el.getAttribute('data-i18n')];
  });
  forEach('[data-i18n-html]', function (el) {
    el.innerHTML = t[el.getAttribute('data-i18n-html')];
  });
  forEach('[data-i18n-aria]', function (el) {
    el.setAttribute('aria-label', t[el.getAttribute('data-i18n-aria')]);
  });
  // Nhãn trạng thái công tắc: main.js đọc hai giá trị này khi người dùng bấm.
  forEach('[data-i18n-on]', function (el) {
    el.dataset.textOn = t[el.getAttribute('data-i18n-on')];
  });
  forEach('[data-i18n-off]', function (el) {
    el.dataset.textOff = t[el.getAttribute('data-i18n-off')];
  });

  forEach('[data-lang]', function (btn) {
    var code = btn.getAttribute('data-lang');
    btn.setAttribute('aria-pressed', String(code === lang));
    btn.addEventListener('click', function () {
      if (code === lang) return;
      try {
        localStorage.setItem(STORAGE_KEY, code);
      } catch (e) {
        // Không lưu được thì vẫn đổi ngôn ngữ cho lần tải này.
      }
      window.location.reload();
    });
  });

  function forEach(selector, fn) {
    var nodes = document.querySelectorAll(selector);
    for (var i = 0; i < nodes.length; i++) fn(nodes[i]);
  }

  function setMeta(selector, value) {
    var el = document.querySelector(selector);
    if (el) el.setAttribute('content', value);
  }
})();
