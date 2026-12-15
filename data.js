/*
 * Dữ liệu của các trang con: lấy hoàn toàn từ /api/bootstrap.js (cơ sở dữ liệu + mạng Arc).
 * Không còn dữ liệu mẫu. Chỉ giữ các danh mục tham chiếu (ngành hàng, kênh, quốc gia).
 * Chuỗi hiển thị viết bằng tiếng Việt; app.js dịch qua t() khi người dùng chọn EN.
 */
(function () {
  'use strict';

  var MIN = 60e3, H = 60 * MIN, D = 24 * H;
  var NOW = Date.now();
  var REVIEW_WINDOW = 72 * H;     // hạn duyệt đề xuất (khớp với máy chủ)

  /* ---------- Danh mục tham chiếu ---------- */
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

  /* ---------- Dữ liệu thật từ máy chủ ---------- */
  var B = window.LIKENESS_BOOTSTRAP || {};
  var chain = B.chain || {};
  var FEE = Number.isFinite(chain.feeBps) ? chain.feeBps / 10000 : 0.10;
  var EXPLORER = chain.explorer || 'https://explorer.testnet.arc.io';
  var user = B.user || null;
  var role = B.role || null;
  var cp = B.creatorProfile || null;
  var bp = B.brandProfile || null;
  var wallet = B.wallet || null;

  var creators = (B.publicCreators || []).slice();
  var brands = B.brands || {};
  var licenses = B.licenses || [];
  var ads = B.ads || [];
  var withdrawals = B.withdrawals || [];
  var agents = B.agents || [];
  var escrowTransactions = B.escrowTransactions || [];
  var notifications = { creator: [], brand: [] };
  if (role === 'creator' || role === 'brand') notifications[role] = B.notifications || [];

  // Hồ sơ của chính mình luôn có trong danh sách, kể cả khi đang ẩn khỏi trang công khai.
  if (cp && !creators.some(function (c) { return c.handle === cp.handle; })) {
    var tm = cp.terms || {};
    creators.unshift({
      handle: cp.handle, name: cp.displayName, country: cp.country, bio: cp.bio || '', avatar: cp.avatar || '', kycStatus: cp.kycStatus || 'not_started',
      price: Number(tm.price || 0), categories: tm.categories || [], channels: tm.channels || [], maxRenders: Number(tm.maxRenders || 0),
      maxDays: Number(tm.maxDays || 0), note: tm.note || '', termsVersion: Number(tm.termsVersion || 1),
      approval: null, avgHours: null, completed: 0, brands: 0, hasWallet: Boolean(cp.wallet), isPublic: cp.isPublic !== false, since: NOW
    });
  }
  if (bp && !brands[bp.id]) brands[bp.id] = { id: bp.id, name: bp.name, category: bp.industry, website: bp.website || '' };

  var brandWallet = {
    address: bp && bp.circleWallet ? bp.circleWallet.address : '',
    usdc: wallet && role === 'brand' ? wallet.usdc : null,
    free: wallet && role === 'brand' && wallet.free != null ? wallet.free : 0,
    locked: wallet && role === 'brand' ? wallet.locked : null,
    deposits: escrowTransactions.filter(function (x) { return x.kind === 'deposit'; }),
    withdrawals: escrowTransactions.filter(function (x) { return x.kind === 'withdraw'; }),
    live: Boolean(wallet && role === 'brand' && wallet.free != null)
  };
  var creatorWallet = {
    address: cp && cp.wallet ? cp.wallet : '',
    usdc: wallet && role === 'creator' ? wallet.usdc : null
  };

  var me = {
    creator: cp ? cp.handle : '',
    email: user && user.email || '',
    name: user && user.name || '',
    picture: user && user.picture || '',
    brand: bp ? bp.id : '',
    brandUser: user && user.name || '',
    brandEmail: user && user.email || ''
  };

  /* ---------- Truy vấn ---------- */
  function creator(h) { return creators.filter(function (c) { return c.handle === h; })[0]; }
  function license(id) { return licenses.filter(function (l) { return l.id === id; })[0]; }
  function ad(id) { return ads.filter(function (a) { return a.id === id; })[0]; }
  function adsOf(licId) { return ads.filter(function (a) { return a.license === licId; }); }
  function net(gross) { return Math.round(gross * (1 - FEE) * 1e6) / 1e6; }
  function dueAt(item) { return (item.proposedAt || item.createdAt) + REVIEW_WINDOW; }
  function isOverdue(item) { return item.status === 'pending' && dueAt(item) < NOW; }

  // thu nhập = các quảng cáo đã ghi biên lai trên Arc
  function earningsOf(handle) {
    return ads.filter(function (a) {
      var l = license(a.license);
      return a.status === 'done' && l && l.creator === handle;
    }).map(function (a) {
      var l = license(a.license);
      var gross = a.gross || l.price;
      return { id: a.id, at: a.renderedAt, brand: l.brand, license: l.id, caption: a.caption, gross: gross, fee: a.fee || Math.round(gross * FEE * 1e6) / 1e6, net: a.net || net(gross), tx: a.tx };
    }).sort(function (x, y) { return y.at - x.at; });
  }
  // số dư = USDC thật trong ví Circle của creator (đọc từ Arc)
  function creatorBalance() { return creatorWallet.usdc == null ? 0 : creatorWallet.usdc; }
  function lockedOf(l) { return l.status === 'active' ? Math.max(0, (l.renders - l.used)) * l.price : 0; }
  function brandLocked(brandId) {
    if (brandWallet.locked != null) return brandWallet.locked;
    return licenses.filter(function (l) { return l.brand === brandId; }).reduce(function (s, l) { return s + lockedOf(l); }, 0);
  }
  function txUrl(hash) { return hash ? EXPLORER + '/tx/' + hash : ''; }
  function addressUrl(addr) { return addr ? EXPLORER + '/address/' + addr : ''; }

  window.LD = {
    NOW: NOW, H: H, D: D, MIN: MIN, FEE: FEE, REVIEW_WINDOW: REVIEW_WINDOW, EXPLORER: EXPLORER,
    categories: categories, forbidden: forbidden, channels: channels, countries: countries,
    creators: creators, brands: brands, licenses: licenses, ads: ads, withdrawals: withdrawals,
    brandWallet: brandWallet, creatorWallet: creatorWallet, agents: agents, notifications: notifications, me: me,
    escrowTransactions: escrowTransactions,
    user: user, role: role, creatorProfile: cp, brandProfile: bp, chain: chain, photos: B.photos || 0, notifyPrefs: B.notifyPrefs || {},
    creator: creator, license: license, ad: ad, adsOf: adsOf, net: net, dueAt: dueAt, isOverdue: isOverdue,
    earningsOf: earningsOf, creatorBalance: creatorBalance, lockedOf: lockedOf, brandLocked: brandLocked,
    txUrl: txUrl, addressUrl: addressUrl,
    databaseEnabled: Boolean(B.databaseEnabled), authenticated: Boolean(B.authenticated), loadError: B.error || ''
  };
})();
