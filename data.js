/*
 * Dữ liệu mẫu cho các trang con (chưa nối API).
 * Mọi mốc thời gian tính tương đối so với lúc mở trang, để hạn duyệt 72 giờ luôn có ý nghĩa.
 * Chuỗi hiển thị viết bằng tiếng Việt; app.js dịch qua t() khi người dùng chọn EN.
 */
(function () {
  'use strict';

  var MIN = 60e3, H = 60 * MIN, D = 24 * H;
  var NOW = Date.now();
  function ago(ms) { return NOW - ms; }
  function inn(ms) { return NOW + ms; }

  var FEE = 0.10;                 // phí nền tảng
  var REVIEW_WINDOW = 72 * H;     // hạn duyệt đề xuất
  var EXPLORER = 'https://testnet.arcscan.app'; // kiểm tra lại trong tài liệu Arc trước khi ra mắt

  /* ---------- Danh mục ---------- */
  var categories = [
    { id: 'fashion',   label: 'Thời trang', icon: 'shirt' },
    { id: 'beauty',    label: 'Mỹ phẩm',    icon: 'drop' },
    { id: 'beverage',  label: 'Đồ uống',    icon: 'cup' },
    { id: 'tech',      label: 'Công nghệ',  icon: 'chip' },
    { id: 'travel',    label: 'Du lịch',    icon: 'plane' },
    { id: 'sports',    label: 'Thể thao',   icon: 'ball' },
    { id: 'education', label: 'Giáo dục',   icon: 'book' },
    { id: 'finance',   label: 'Tài chính',  icon: 'coins' },
    { id: 'food',      label: 'Ẩm thực',    icon: 'bowl' },
    { id: 'home',      label: 'Gia dụng',   icon: 'house' }
  ];
  var forbidden = [
    { id: 'politics',  label: 'Chính trị' },
    { id: 'adult',     label: 'Người lớn' },
    { id: 'minors',    label: 'Trẻ vị thành niên' },
    { id: 'imperson',  label: 'Mạo danh' },
    { id: 'scam',      label: 'Lừa đảo' }
  ];
  var channels = [
    { id: 'social', label: 'Mạng xã hội' },
    { id: 'web',    label: 'Website' },
    { id: 'ooh',    label: 'Quảng cáo ngoài trời' },
    { id: 'tv',     label: 'TV' }
  ];
  var countries = { VN: 'Việt Nam', SG: 'Singapore', TH: 'Thái Lan', JP: 'Nhật Bản' };

  /* ---------- Creator ---------- */
  var creators = [
    { handle: 'mai-linh', name: 'Nguyễn Mai Linh', country: 'VN', bio: 'Người mẫu ảnh và creator về làm đẹp, du lịch. Ưu tiên hình ảnh tự nhiên, ánh sáng mềm.',
      price: 45, categories: ['fashion', 'beauty', 'beverage', 'travel', 'food'], channels: ['social', 'web', 'ooh'], maxRenders: 20, maxDays: 90,
      approval: 0.92, avgHours: 6, completed: 38, brands: 11, note: 'Không dùng cho sản phẩm có cồn.', termsVersion: 3, since: ago(210 * D) },
    { handle: 'minh-khoa', name: 'Trần Minh Khoa', country: 'VN', bio: 'Reviewer công nghệ, phong cách tối giản.',
      price: 60, categories: ['tech', 'sports', 'education'], channels: ['social', 'web'], maxRenders: 15, maxDays: 60,
      approval: 0.88, avgHours: 9, completed: 24, brands: 7, note: 'Chỉ nhận sản phẩm đã có mặt trên thị trường.', termsVersion: 2, since: ago(160 * D) },
    { handle: 'thu-ha', name: 'Lê Thu Hà', country: 'VN', bio: 'Giáo viên tiếng Anh, làm nội dung giáo dục cho người trẻ.',
      price: 30, categories: ['education', 'beverage', 'home'], channels: ['social', 'web'], maxRenders: 25, maxDays: 120,
      approval: 0.95, avgHours: 4, completed: 52, brands: 14, note: '', termsVersion: 1, since: ago(300 * D) },
    { handle: 'gia-huy', name: 'Phạm Gia Huy', country: 'VN', bio: 'Vận động viên chạy bộ, thích các chiến dịch ngoài trời.',
      price: 55, categories: ['sports', 'travel', 'beverage'], channels: ['social', 'ooh', 'tv'], maxRenders: 12, maxDays: 90,
      approval: 0.81, avgHours: 14, completed: 19, brands: 6, note: 'Không quảng cáo nước tăng lực.', termsVersion: 4, since: ago(140 * D) },
    { handle: 'bao-ngoc', name: 'Đỗ Bảo Ngọc', country: 'VN', bio: 'Người mẫu thời trang, từng làm việc với nhiều nhãn hàng mỹ phẩm.',
      price: 80, categories: ['beauty', 'fashion'], channels: ['social', 'web', 'ooh', 'tv'], maxRenders: 10, maxDays: 60,
      approval: 0.74, avgHours: 20, completed: 31, brands: 12, note: 'Chỉ dùng ảnh tông màu sáng.', termsVersion: 2, since: ago(250 * D) },
    { handle: 'quoc-anh', name: 'Võ Quốc Anh', country: 'SG', bio: 'Chuyên viên tài chính, làm nội dung về đầu tư cá nhân.',
      price: 70, categories: ['finance', 'tech'], channels: ['web', 'social'], maxRenders: 8, maxDays: 45,
      approval: 0.9, avgHours: 8, completed: 11, brands: 4, note: 'Không quảng cáo sản phẩm hứa hẹn lợi nhuận.', termsVersion: 1, since: ago(90 * D) },
    { handle: 'lan-chi', name: 'Hoàng Lan Chi', country: 'VN', bio: 'Blogger du lịch bụi, yêu ẩm thực đường phố.',
      price: 25, categories: ['travel', 'food', 'education'], channels: ['social'], maxRenders: 30, maxDays: 90,
      approval: 0.97, avgHours: 3, completed: 64, brands: 18, note: '', termsVersion: 3, since: ago(330 * D) },
    { handle: 'duc-tam', name: 'Bùi Đức Tâm', country: 'TH', bio: 'Đầu bếp, làm video nấu ăn tại nhà.',
      price: 35, categories: ['food', 'beverage', 'home'], channels: ['social', 'web', 'tv'], maxRenders: 20, maxDays: 90,
      approval: 0.86, avgHours: 11, completed: 27, brands: 9, note: '', termsVersion: 2, since: ago(180 * D) },
    { handle: 'thao-vy', name: 'Ngô Thảo Vy', country: 'JP', bio: 'Creator chăm sóc da, sống tại Tokyo.',
      price: 50, categories: ['beauty', 'fashion', 'travel'], channels: ['social', 'web'], maxRenders: 15, maxDays: 60,
      approval: 0.89, avgHours: 7, completed: 22, brands: 8, note: 'Không chỉnh sửa màu da.', termsVersion: 1, since: ago(120 * D) }
  ];
  var me = { creator: 'mai-linh', email: 'mailinh@example.com', brand: 'lumi', brandUser: 'Trần Quốc Bảo', brandEmail: 'bao.tran@lumi.example' };

  /* ---------- Nhãn hàng ---------- */
  var brands = {
    lumi:     { id: 'lumi',     name: 'Lumi Skincare',     category: 'beauty' },
    moc:      { id: 'moc',      name: 'Mộc Fashion',       category: 'fashion' },
    benthanh: { id: 'benthanh', name: 'Bến Thành Travel',  category: 'travel' },
    suongmai: { id: 'suongmai', name: 'Sương Mai Coffee',  category: 'beverage' },
    sgbites:  { id: 'sgbites',  name: 'Sài Gòn Bites',     category: 'food' },
    vanan:    { id: 'vanan',    name: 'Vạn An Finance',    category: 'finance' },
    hatngoc:  { id: 'hatngoc',  name: 'Hạt Ngọc Tea',      category: 'beverage' },
    bepxanh:  { id: 'bepxanh',  name: 'Nhà Bếp Xanh',      category: 'food' }
  };

  /* ---------- Giấy phép ----------
     status: pending | active | rejected | revoked | expired */
  var licenses = [
    { id: 'LIC-2041', creator: 'mai-linh', brand: 'lumi', agent: 'Lumi Agent — Tết 2027', purpose: 'Chiến dịch dưỡng ẩm mùa Tết trên mạng xã hội',
      category: 'beauty', channels: ['social', 'web'], renders: 20, used: 7, price: 45, days: 90, status: 'active',
      proposedAt: ago(21 * D), approvedAt: ago(20 * D), expiresAt: inn(70 * D), termsVersion: 3, tx: '0x8c1f4e2a9b7d03c5e6f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3' },
    { id: 'LIC-2038', creator: 'mai-linh', brand: 'moc', agent: 'Mộc Studio Agent', purpose: 'Bộ sưu tập túi vải thu đông',
      category: 'fashion', channels: ['social'], renders: 15, used: 12, price: 45, days: 60, status: 'active',
      proposedAt: ago(49 * D), approvedAt: ago(48 * D), expiresAt: inn(12 * D), termsVersion: 3, tx: '0x41ab9e07c3d2f18e5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f' },
    { id: 'LIC-2044', creator: 'mai-linh', brand: 'benthanh', agent: 'BT Travel Planner', purpose: 'Quảng bá tour Đà Lạt mùa hoa',
      category: 'travel', channels: ['social', 'ooh'], renders: 10, used: 2, price: 45, days: 60, status: 'active',
      proposedAt: ago(7 * D), approvedAt: ago(6 * D), expiresAt: inn(54 * D), termsVersion: 3, tx: '0x7e2d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a5f4e3d2c1b0a9f8e7d' },
    { id: 'LIC-2029', creator: 'mai-linh', brand: 'sgbites', agent: 'Bites Promo Bot', purpose: 'Món mới thực đơn mùa mưa',
      category: 'food', channels: ['social'], renders: 12, used: 3, price: 40, days: 60, status: 'revoked',
      proposedAt: ago(40 * D), approvedAt: ago(39 * D), revokedAt: ago(9 * D), expiresAt: inn(20 * D), termsVersion: 2, refunded: 360, tx: '0x2b9a8f7e6d5c4b3a29180f7e6d5c4b3a2918f0e7d6c5b4a39281706f5e4d3c2b' },
    { id: 'LIC-2017', creator: 'mai-linh', brand: 'suongmai', agent: 'Sương Mai Agent', purpose: 'Cà phê sữa đá phiên bản đóng lon',
      category: 'beverage', channels: ['social', 'web'], renders: 10, used: 10, price: 40, days: 60, status: 'expired',
      proposedAt: ago(95 * D), approvedAt: ago(94 * D), expiresAt: ago(34 * D), termsVersion: 2, tx: '0x9d8c7b6a5f4e3d2c1b0a99887766554433221100ffeeddccbbaa998877665544' },
    { id: 'LIC-2035', creator: 'mai-linh', brand: 'vanan', agent: 'Vạn An Growth', purpose: 'Ứng dụng tiết kiệm tự động',
      category: 'finance', channels: ['social'], renders: 6, used: 0, price: 45, days: 30, status: 'rejected',
      proposedAt: ago(16 * D), rejectedAt: ago(15 * D), reason: 'Sai ngành hàng', termsVersion: 3 },

    // đề xuất đang chờ creator duyệt
    { id: 'LIC-2052', creator: 'mai-linh', brand: 'hatngoc', agent: 'Hạt Ngọc Launch Agent', purpose: 'Ra mắt dòng trà ô long đóng chai',
      category: 'beverage', channels: ['social', 'web'], renders: 12, used: 0, price: 45, days: 60, status: 'pending', proposedAt: ago(5 * H), termsVersion: 3 },
    { id: 'LIC-2053', creator: 'mai-linh', brand: 'vanan', agent: 'Vạn An Growth', purpose: 'Thẻ tín dụng hoàn tiền cho người trẻ',
      category: 'finance', channels: ['social', 'tv'], renders: 8, used: 0, price: 40, days: 120, status: 'pending', proposedAt: ago(40 * H), termsVersion: 2 },
    { id: 'LIC-2054', creator: 'mai-linh', brand: 'bepxanh', agent: 'Bếp Xanh Agent', purpose: 'Bộ nồi chiên không dầu mới',
      category: 'food', channels: ['social'], renders: 6, used: 0, price: 45, days: 30, status: 'pending', proposedAt: ago(66 * H), termsVersion: 3 },
    { id: 'LIC-2049', creator: 'mai-linh', brand: 'moc', agent: 'Mộc Studio Agent', purpose: 'Áo len dệt kim cho mùa Tết',
      category: 'fashion', channels: ['social'], renders: 5, used: 0, price: 45, days: 30, status: 'pending', proposedAt: ago(80 * H), termsVersion: 3 },

    // giấy phép của Lumi với các creator khác (góc nhìn nhãn hàng)
    { id: 'LIC-2046', creator: 'bao-ngoc', brand: 'lumi', agent: 'Lumi Agent — Tết 2027', purpose: 'Kem chống nắng phổ rộng cho mùa hè',
      category: 'beauty', channels: ['social', 'web', 'ooh'], renders: 10, used: 3, price: 80, days: 60, status: 'active',
      proposedAt: ago(12 * D), approvedAt: ago(11 * D), expiresAt: inn(49 * D), termsVersion: 2, tx: '0x5a4b3c2d1e0f9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a0b9c8d7e6f5a4b' },
    { id: 'LIC-2047', creator: 'thao-vy', brand: 'lumi', agent: 'Lumi Agent — Social', purpose: 'Dòng sữa rửa mặt dịu nhẹ',
      category: 'beauty', channels: ['social'], renders: 8, used: 0, price: 50, days: 45, status: 'pending', proposedAt: ago(20 * H), termsVersion: 1 },
    { id: 'LIC-2036', creator: 'gia-huy', brand: 'lumi', agent: 'Lumi Agent — Social', purpose: 'Xịt khoáng cho người chạy bộ',
      category: 'beauty', channels: ['social', 'ooh'], renders: 8, used: 2, price: 55, days: 60, status: 'revoked',
      proposedAt: ago(30 * D), approvedAt: ago(29 * D), revokedAt: ago(3 * D), expiresAt: inn(31 * D), termsVersion: 4, refunded: 330, cancelledAds: ['AD-7806', 'AD-7807'], tx: '0x3c2b1a0f9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b3a2f1e0d9c8b7a6f5e4d3c2b' },
    { id: 'LIC-2031', creator: 'lan-chi', brand: 'lumi', agent: 'Lumi Agent — Social', purpose: 'Son dưỡng cho chuyến đi xa',
      category: 'beauty', channels: ['social'], renders: 6, used: 6, price: 25, days: 30, status: 'expired',
      proposedAt: ago(70 * D), approvedAt: ago(69 * D), expiresAt: ago(39 * D), termsVersion: 3, tx: '0x1f2e3d4c5b6a79881726354453627180f9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4' }
  ];

  /* ---------- Quảng cáo ----------
     status: pending | approved | rendering | done | rejected | cancelled */
  var scenes = ['bottle', 'jar', 'tote', 'suitcase', 'cup', 'bowl', 'phone'];
  var sceneOf = { beauty: 'bottle', fashion: 'tote', travel: 'suitcase', beverage: 'cup', food: 'bowl', tech: 'phone', finance: 'phone' };

  var ads = [
    { id: 'AD-7811', license: 'LIC-2041', status: 'pending', scene: 'bottle', format: '4:5', channel: 'social', createdAt: ago(2 * H),
      caption: 'Làn da căng mọng suốt mùa Tết — Lumi Hydra Serum.',
      script: 'Cận cảnh khuôn mặt dưới ánh nắng sớm, tay cầm chai serum. Chữ hiện dần: "Căng mọng suốt mùa Tết".' },
    { id: 'AD-7812', license: 'LIC-2041', status: 'pending', scene: 'jar', format: '1:1', channel: 'web', createdAt: ago(9 * H),
      caption: 'Kem dưỡng đêm Lumi — ngủ ngon, sáng da.',
      script: 'Nửa người, nền phòng ngủ tông kem. Nhân vật mỉm cười, đặt hũ kem lên bàn.' },
    { id: 'AD-7809', license: 'LIC-2038', status: 'pending', scene: 'tote', format: '4:5', channel: 'social', createdAt: ago(30 * H),
      caption: 'Túi vải Mộc — đi đâu cũng vừa.',
      script: 'Toàn thân, đường phố Hà Nội mùa thu, đeo túi vải trên vai.' },
    { id: 'AD-7814', license: 'LIC-2044', status: 'pending', scene: 'suitcase', format: '9:16', channel: 'ooh', createdAt: ago(61 * H),
      caption: 'Đà Lạt mùa hoa — đặt tour cùng Bến Thành Travel.',
      script: 'Đứng giữa đồi hoa, kéo vali, nhìn về phía máy quay.' },
    { id: 'AD-7790', license: 'LIC-2038', status: 'pending', scene: 'tote', format: '1:1', channel: 'social', createdAt: ago(75 * H),
      caption: 'Mộc Fashion — bộ sưu tập thu đông.',
      script: 'Ngồi ở quán cà phê, túi đặt bên cạnh.' },

    { id: 'AD-7801', license: 'LIC-2041', status: 'rendering', scene: 'bottle', format: '9:16', channel: 'social', createdAt: ago(28 * H), approvedAt: ago(1 * H),
      caption: 'Lumi Hydra Serum — 3 giây thấm nhanh.', script: 'Cận cảnh nhỏ serum lên mu bàn tay.' },
    { id: 'AD-7795', license: 'LIC-2041', status: 'rejected', scene: 'jar', format: '4:5', channel: 'social', createdAt: ago(4 * D), rejectedAt: ago(3.6 * D),
      reason: 'Không giống tôi', caption: 'Lumi — mặt nạ ngủ.', script: 'Nhân vật đeo mặt nạ ngủ, nền tối.' },
    { id: 'AD-7820', license: 'LIC-2046', status: 'approved', scene: 'bottle', format: '4:5', channel: 'ooh', createdAt: ago(20 * H), approvedAt: ago(30 * MIN),
      caption: 'Lumi Sun SPF50 — nắng cũng không ngại.', script: 'Đứng trên bãi biển, đưa chai kem chống nắng về phía trước.' },
    { id: 'AD-7821', license: 'LIC-2046', status: 'pending', scene: 'bottle', format: '1:1', channel: 'web', createdAt: ago(3 * H),
      caption: 'Lumi Sun SPF50 — mỏng nhẹ, không bết.', script: 'Bán thân, nền trắng, thoa kem lên má.' },
    { id: 'AD-7806', license: 'LIC-2036', status: 'cancelled', scene: 'bottle', format: '9:16', channel: 'social', createdAt: ago(4 * D),
      caption: 'Xịt khoáng Lumi — mát lạnh sau 10 km.', script: 'Chạy bộ buổi sáng, dừng lại xịt khoáng.' },
    { id: 'AD-7807', license: 'LIC-2036', status: 'cancelled', scene: 'bottle', format: '4:5', channel: 'ooh', createdAt: ago(3.5 * D),
      caption: 'Xịt khoáng Lumi — cho người chạy bộ.', script: 'Đứng ở vạch đích, cầm chai xịt.' }
  ];

  // quảng cáo đã hoàn tất: sinh theo số render đã dùng của mỗi giấy phép
  var seed = 7;
  function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  function hex(n) { var s = ''; for (var i = 0; i < n; i++) s += '0123456789abcdef'[Math.floor(rnd() * 16)]; return s; }
  var captions = {
    beauty: ['Da sáng khỏe mỗi ngày.', 'Dưỡng ẩm suốt 24 giờ.', 'Nhẹ như không thoa.'],
    fashion: ['Phong cách tối giản.', 'Mặc đẹp mỗi ngày.', 'Chất liệu tự nhiên.'],
    travel: ['Chuyến đi đáng nhớ.', 'Săn mây Đà Lạt.'],
    food: ['Món mới, vị quen.', 'Ăn ngon mùa mưa.'],
    beverage: ['Thức tỉnh mỗi sáng.', 'Đậm vị cà phê Việt.']
  };
  var doneNo = 7300;
  licenses.forEach(function (l) {
    if (!l.approvedAt || !l.used) return;
    var start = l.approvedAt, end = Math.min(l.revokedAt || NOW, l.expiresAt, NOW) - 6 * H;
    for (var i = 0; i < l.used; i++) {
      var t = Math.round(start + (end - start) * ((i + 0.6) / l.used) + (rnd() - 0.5) * 8 * H);
      var cap = captions[l.category] || captions.beauty;
      ads.push({
        id: 'AD-' + (doneNo++), license: l.id, status: 'done', scene: sceneOf[l.category] || 'bottle',
        format: ['4:5', '1:1', '9:16'][i % 3], channel: l.channels[i % l.channels.length],
        createdAt: t - 26 * H, approvedAt: t - 3 * H, renderedAt: t,
        caption: brands[l.brand].name + ' — ' + cap[i % cap.length], script: '',
        fileHash: hex(64), tx: '0x' + hex(64)
      });
    }
  });

  // biên lai cố định cho trang Verify (ba ví dụ có thể dán thử)
  var sample = {
    valid:   ads.filter(function (a) { return a.license === 'LIC-2041' && a.status === 'done'; })[0],
    revoked: ads.filter(function (a) { return a.license === 'LIC-2029' && a.status === 'done'; })[0],
    expired: ads.filter(function (a) { return a.license === 'LIC-2017' && a.status === 'done'; })[0]
  };
  sample.valid.fileHash   = 'a3f1c09e7b52d4e8f6a1b2c3d4e5f60718293a4b5c6d7e8f9a0b1c2d3e4f5a6b';
  sample.revoked.fileHash = '5d2e9b7c1a3f4e6d8c0b2a4f6e8d0c2b4a6f8e0d2c4b6a8f0e2d4c6b8a0f2e4d';
  sample.expired.fileHash = 'e7c4a1f8d5b2e9c6f3a0d7b4e1c8f5a2d9b6e3c0f7a4d1b8e5c2f9a6d3b0e7c4';

  /* ---------- Rút tiền của creator ---------- */
  var withdrawals = [
    { id: 'WD-311', amount: 520, at: ago(26 * D), to: '0x71C…9A3e', tx: '0x' + hex(64) },
    { id: 'WD-298', amount: 360, at: ago(58 * D), to: '0x71C…9A3e', tx: '0x' + hex(64) }
  ];

  /* ---------- Ví nhãn hàng & agent ---------- */
  var brandWallet = { free: 4250, deposits: [{ amount: 5000, at: ago(35 * D) }, { amount: 3000, at: ago(12 * D) }] };
  var agents = [
    { id: 'agt_tet', name: 'Lumi Agent — Tết 2027', active: true, limit: 3000, used: 1840, categories: ['beauty'], channels: ['social', 'web', 'ooh'],
      lastActive: ago(25 * MIN), keyTail: '9f2c', createdAt: ago(40 * D),
      log: [
        { at: ago(25 * MIN), text: 'Đề xuất quảng cáo AD-7821 cho Đỗ Bảo Ngọc', ok: true },
        { at: ago(20 * H), text: 'Đề xuất quảng cáo AD-7820 cho Đỗ Bảo Ngọc', ok: true },
        { at: ago(2 * D), text: 'Bị từ chối: vượt số render tối đa của creator', ok: false },
        { at: ago(12 * D), text: 'Đề xuất giấy phép LIC-2046 cho Đỗ Bảo Ngọc', ok: true },
        { at: ago(21 * D), text: 'Đề xuất giấy phép LIC-2041 cho Nguyễn Mai Linh', ok: true }
      ] },
    { id: 'agt_social', name: 'Lumi Agent — Social', active: true, limit: 1500, used: 420, categories: ['beauty'], channels: ['social'],
      lastActive: ago(3 * H), keyTail: '41d8', createdAt: ago(75 * D),
      log: [
        { at: ago(3 * H), text: 'Tra cứu điều khoản của Ngô Thảo Vy', ok: true },
        { at: ago(20 * H), text: 'Đề xuất giấy phép LIC-2047 cho Ngô Thảo Vy', ok: true },
        { at: ago(30 * D), text: 'Đề xuất giấy phép LIC-2036 cho Phạm Gia Huy', ok: true }
      ] },
    { id: 'agt_ooh', name: 'Lumi Agent — OOH', active: false, limit: 500, used: 0, categories: ['beauty'], channels: ['ooh'],
      lastActive: ago(12 * D), keyTail: 'c07a', createdAt: ago(14 * D), log: [{ at: ago(12 * D), text: 'Agent bị tạm dừng', ok: false }] }
  ];

  /* ---------- Thông báo ---------- */
  var notifications = {
    creator: [
      { id: 'n1', at: ago(2 * H), text: 'Lumi Skincare gửi một quảng cáo mới cần bạn duyệt.', href: 'creator/inbox.html?tab=ads&id=AD-7811', unread: true },
      { id: 'n2', at: ago(5 * H), text: 'Hạt Ngọc Tea đề xuất giấy phép 12 lần render.', href: 'creator/inbox.html?tab=licenses&id=LIC-2052', unread: true },
      { id: 'n3', at: ago(7 * H), text: 'Bạn nhận 40,50 USDC từ một quảng cáo của Mộc Fashion.', href: 'creator/earnings.html', unread: true },
      { id: 'n4', at: ago(30 * H), text: 'Đề xuất của Nhà Bếp Xanh sắp hết hạn duyệt.', href: 'creator/inbox.html?tab=licenses&id=LIC-2054', unread: false },
      { id: 'n5', at: ago(3 * D), text: 'Bạn đã thu hồi giấy phép của Sài Gòn Bites.', href: 'creator/license.html?id=LIC-2029', unread: false }
    ],
    brand: [
      { id: 'b1', at: ago(30 * MIN), text: 'Đỗ Bảo Ngọc đã duyệt quảng cáo AD-7820.', href: 'brand/campaigns.html?ad=AD-7820', unread: true },
      { id: 'b2', at: ago(1 * H), text: 'Nguyễn Mai Linh đã duyệt quảng cáo AD-7801, đang tạo bản cuối.', href: 'brand/campaigns.html?ad=AD-7801', unread: true },
      { id: 'b3', at: ago(3 * D), text: 'Phạm Gia Huy đã thu hồi giấy phép LIC-2036. 330 USDC đã hoàn về ví.', href: 'brand/campaigns.html', unread: false },
      { id: 'b4', at: ago(4 * D), text: 'Nguyễn Mai Linh từ chối quảng cáo AD-7795: Không giống tôi.', href: 'brand/campaigns.html?ad=AD-7795', unread: false }
    ]
  };

  /* Authenticated production accounts start from their own database records,
     never from the prototype's shared sample creators, balances, or licenses. */
  var bootstrap = window.LIKENESS_BOOTSTRAP;
  if (bootstrap && bootstrap.databaseEnabled) {
    var sub = bootstrap.user && bootstrap.user.googleSub || '';
    var ownCreator = bootstrap.creatorProfile;
    var ownBrand = bootstrap.brandProfile;
    creators = (bootstrap.publicCreators || []).slice();
    if (ownCreator && !creators.some(function (c) { return c.handle === ownCreator.handle; })) {
      var ownTerms = ownCreator.terms || {};
      creators.unshift({
        handle: ownCreator.handle, name: ownCreator.displayName, country: ownCreator.country, bio: ownCreator.bio || '', avatar: ownCreator.avatar || '', kycStatus: ownCreator.kycStatus || 'not_started',
        price: Number(ownTerms.price || 0), categories: ownTerms.categories || [], channels: ownTerms.channels || [],
        maxRenders: Number(ownTerms.maxRenders || 0), maxDays: Number(ownTerms.maxDays || 0), note: ownTerms.note || '',
        approval: 0, avgHours: 0, completed: 0, brands: 0, termsVersion: Number(ownTerms.termsVersion || 1), since: NOW
      });
    }
    brands = {};
    if (ownBrand) brands[sub] = { id: sub, name: ownBrand.name, category: ownBrand.industry, website: ownBrand.website || '', circleWallet: ownBrand.circleWallet || null };
    licenses = [];
    ads = [];
    withdrawals = [];
    agents = bootstrap.role === 'brand' ? (bootstrap.agents || []) : [];
    notifications = { creator: [], brand: [] };
    brandWallet = { free: 0, deposits: [], address: ownBrand && ownBrand.circleWallet ? ownBrand.circleWallet.address : '' };
    me = {
      creator: ownCreator ? ownCreator.handle : '',
      email: bootstrap.user && bootstrap.user.email || '',
      brand: ownBrand ? sub : '',
      brandUser: bootstrap.user && bootstrap.user.name || '',
      brandEmail: bootstrap.user && bootstrap.user.email || ''
    };
    sample = {};
  }

  /* ---------- Truy vấn ---------- */
  function creator(h) { return creators.filter(function (c) { return c.handle === h; })[0]; }
  function license(id) { return licenses.filter(function (l) { return l.id === id; })[0]; }
  function ad(id) { return ads.filter(function (a) { return a.id === id; })[0]; }
  function adsOf(licId) { return ads.filter(function (a) { return a.license === licId; }); }
  function net(gross) { return Math.round(gross * (1 - FEE) * 100) / 100; }
  function dueAt(item) { return (item.proposedAt || item.createdAt) + REVIEW_WINDOW; }
  function isOverdue(item) { return item.status === 'pending' && dueAt(item) < NOW; }

  function earningsOf(handle) {
    return ads.filter(function (a) {
      var l = license(a.license);
      return a.status === 'done' && l.creator === handle;
    }).map(function (a) {
      var l = license(a.license);
      return { id: a.id, at: a.renderedAt, brand: l.brand, license: l.id, caption: a.caption, gross: l.price, fee: Math.round(l.price * FEE * 100) / 100, net: net(l.price), tx: a.tx };
    }).sort(function (x, y) { return y.at - x.at; });
  }
  function creatorBalance(handle) {
    var earned = earningsOf(handle).reduce(function (s, e) { return s + e.net; }, 0);
    var out = withdrawals.reduce(function (s, w) { return s + w.amount; }, 0);
    return Math.round((earned - out) * 100) / 100;
  }
  function lockedOf(l) { return l.status === 'active' ? (l.renders - l.used) * l.price : 0; }
  function brandLocked(brandId) {
    return licenses.filter(function (l) { return l.brand === brandId; }).reduce(function (s, l) { return s + lockedOf(l); }, 0);
  }

  window.LD = {
    NOW: NOW, H: H, D: D, MIN: MIN, FEE: FEE, REVIEW_WINDOW: REVIEW_WINDOW, EXPLORER: EXPLORER,
    categories: categories, forbidden: forbidden, channels: channels, countries: countries,
    creators: creators, brands: brands, licenses: licenses, ads: ads, withdrawals: withdrawals,
    brandWallet: brandWallet, agents: agents, notifications: notifications, me: me, sample: sample, scenes: scenes,
    creator: creator, license: license, ad: ad, adsOf: adsOf, net: net, dueAt: dueAt, isOverdue: isOverdue,
    earningsOf: earningsOf, creatorBalance: creatorBalance, lockedOf: lockedOf, brandLocked: brandLocked,
    databaseEnabled: Boolean(bootstrap && bootstrap.databaseEnabled)
  };
})();
