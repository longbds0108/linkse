'use strict';

/* Marketplace rules: licenses and ads. Used by the signed-in dashboard and by the agent API,
   so both paths enforce the same terms, limits and escrow checks. */
const crypto = require('node:crypto');

const REVIEW_HOURS = 72;
const CATEGORIES = ['fashion', 'beauty', 'beverage', 'tech', 'travel', 'sports', 'education', 'finance', 'food', 'home'];
const CHANNELS = ['social', 'web', 'ooh', 'tv'];
const FORMATS = ['4:5', '1:1', '9:16', '16:9'];
const MAX_FILE = 3.5 * 1024 * 1024;
const MIME = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/webp': (b) => b.slice(0, 4).toString('latin1') === 'RIFF' && b.slice(8, 12).toString('latin1') === 'WEBP',
  'video/mp4': (b) => b.slice(4, 8).toString('latin1') === 'ftyp'
};

/* Notification templates: Vietnamese source strings, translated on the client like the rest of the UI. */
const N = {
  licenseProposed: '{b} đề xuất giấy phép {n} lần render.',
  adProposed: '{b} gửi một quảng cáo mới cần bạn duyệt.',
  adSettledCreator: 'Bạn nhận {m} từ một quảng cáo của {b}.',
  licenseApproved: '{c} đã duyệt giấy phép {id}. {m} đã được giữ cho giấy phép này.',
  licenseRejected: '{c} từ chối giấy phép {id}: {r}.',
  licenseRevoked: '{c} đã thu hồi giấy phép {id}. {m} đã hoàn về số dư tự do.',
  licenseExpired: 'Giấy phép {id} đã hết hạn. {m} chưa dùng đã hoàn về số dư tự do.',
  licenseLockFailed: '{c} muốn duyệt giấy phép {id} nhưng số dư tự do không đủ {m}. Nạp thêm để creator duyệt lại.',
  adSettledBrand: '{c} đã duyệt quảng cáo {id}. File cuối và biên lai đã sẵn sàng.',
  adRejected: '{c} từ chối quảng cáo {id}: {r}.'
};

class MarketError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code || '';
  }
}
const fail = (status, message, code) => { throw new MarketError(status, message, code); };

function newId(prefix) {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (const x of crypto.randomBytes(7)) s += A[x % A.length];
  return prefix + '-' + s;
}
const round6 = (n) => Math.round(Number(n) * 1e6) / 1e6;
const brandPublicId = (sub) => 'b' + crypto.createHash('md5').update(String(sub)).digest('hex').slice(0, 12);

function createMarket({ db, chain, feeBps }) {
  const FEE_BPS = Number.isFinite(feeBps) ? feeBps : 1000;

  async function notify(sub, role, template, vars, href) {
    await db.query(
      'INSERT INTO notifications (google_sub, role, template, vars, href) VALUES ($1, $2, $3, $4::jsonb, $5)',
      [sub, role, template, JSON.stringify(vars || {}), href || '']
    ).catch(() => {});
  }
  async function audit(sub, type, entityType, entityId, meta) {
    await db.query(
      'INSERT INTO audit_events (google_sub, event_type, entity_type, entity_id, metadata) VALUES ($1, $2, $3, $4, $5::jsonb)',
      [sub, type, entityType, String(entityId), JSON.stringify(meta || {})]
    ).catch(() => {});
  }
  async function releaseReservation(agentId, amount, used) {
    if (!agentId) return;
    await db.query(
      'UPDATE brand_agents SET reserved_amount = GREATEST(0, reserved_amount - $2), used_amount = GREATEST(0, used_amount + $3), updated_at = NOW() WHERE id = $1',
      [agentId, amount, used || 0]
    ).catch(() => {});
  }

  /* ------------------------------------------------------------ housekeeping */
  async function sweep() {
    const expired = await db.query(
      `UPDATE licenses SET status = 'expired', updated_at = NOW()
       WHERE status = 'pending' AND chain_state IN ('none', 'error') AND proposed_at < NOW() - INTERVAL '${REVIEW_HOURS} hours'
       RETURNING agent_id, price * renders AS amount`
    );
    for (const row of expired) await releaseReservation(row.agent_id, row.amount, 0);
    await db.query(
      `UPDATE ads SET status = 'cancelled', updated_at = NOW() WHERE status = 'pending' AND created_at < NOW() - INTERVAL '${REVIEW_HOURS} hours'`
    );
    if (!chain.enabled) return;
    const due = await db.query(
      `SELECT l.id, l.brand_sub, l.agent_id, c.display_name FROM licenses l JOIN creator_profiles c ON c.google_sub = l.creator_sub
       WHERE l.status = 'active' AND l.chain_state = 'locked' AND l.expires_at < NOW() ORDER BY l.expires_at LIMIT 3`
    );
    for (const l of due) {
      try {
        const claimed = await db.query("UPDATE licenses SET chain_state = 'closing' WHERE id = $1 AND chain_state = 'locked' RETURNING id", [l.id]);
        if (!claimed[0]) continue;
        const out = await chain.closeLicense(l.id);
        await db.query(
          "UPDATE licenses SET status = 'expired', chain_state = 'closed', refunded = $2, close_tx = $3, chain_error = NULL, updated_at = NOW() WHERE id = $1",
          [l.id, out.refunded, out.hash]
        );
        await db.query("UPDATE ads SET status = 'cancelled', updated_at = NOW() WHERE license_id = $1 AND status IN ('pending', 'approved')", [l.id]);
        await releaseReservation(l.agent_id, 0, -out.refunded);
        await notify(l.brand_sub, 'brand', N.licenseExpired, { id: l.id, m: out.refunded }, 'brand/campaigns.html');
      } catch (error) {
        await db.query("UPDATE licenses SET chain_state = 'locked', chain_error = $2 WHERE id = $1", [l.id, chain.readableError(error)]).catch(() => {});
      }
    }
  }

  /* ------------------------------------------------------------- licenses */
  async function proposeLicense({ brandSub, agent, input }) {
    const handle = String(input.creator || '').trim().toLowerCase();
    const purpose = String(input.purpose || '').trim();
    const category = String(input.category || '');
    const channels = Array.isArray(input.channels) ? [...new Set(input.channels.map(String))] : [];
    const renders = Number(input.renders);
    const days = Number(input.days);
    if (purpose.length < 5 || purpose.length > 120) fail(400, 'Mô tả ngắn mục đích, 5–120 ký tự.', 'BAD_PURPOSE');
    if (!CATEGORIES.includes(category)) fail(400, 'Ngành hàng không hợp lệ.', 'BAD_CATEGORY');
    if (!channels.length || channels.some((c) => !CHANNELS.includes(c))) fail(400, 'Chọn kênh phát hợp lệ.', 'BAD_CHANNELS');
    if (!Number.isInteger(renders) || renders < 1 || !Number.isInteger(days) || days < 1) fail(400, 'Số render và thời hạn phải là số nguyên dương.', 'BAD_NUMBERS');

    const creators = await db.query(
      'SELECT google_sub, handle, display_name, terms, is_public FROM creator_profiles WHERE handle = $1', [handle]
    );
    const creator = creators[0];
    if (!creator || !creator.is_public) fail(404, 'Không tìm thấy creator này.', 'CREATOR_NOT_FOUND');
    if (creator.google_sub === brandSub) fail(400, 'Không thể đề xuất giấy phép cho chính mình.', 'SELF');
    const terms = creator.terms || {};
    const price = round6(terms.price || 0);
    if (!(price > 0)) fail(409, 'Creator chưa đặt giá.', 'NO_PRICE');
    if (!(terms.categories || []).includes(category)) fail(409, 'Creator không cho phép ngành hàng này.', 'TERMS_CATEGORY');
    const badCh = channels.filter((c) => !(terms.channels || []).includes(c));
    if (badCh.length) fail(409, 'Creator không cho phép kênh: ' + badCh.join(', ') + '.', 'TERMS_CHANNEL');
    if (renders > Number(terms.maxRenders || 0)) fail(409, 'Vượt số render tối đa của creator.', 'TERMS_RENDERS');
    if (days > Number(terms.maxDays || 0)) fail(409, 'Vượt thời hạn tối đa của creator.', 'TERMS_DAYS');

    const brands = await db.query('SELECT name, circle_wallet_address FROM brand_profiles WHERE google_sub = $1', [brandSub]);
    const brand = brands[0];
    if (!brand) fail(409, 'Tạo hồ sơ nhãn hàng trước.', 'NO_BRAND');
    if (!brand.circle_wallet_address) fail(409, 'Kết nối ví Circle của nhãn hàng trước khi đề xuất.', 'NO_BRAND_WALLET');
    const amount = round6(price * renders);
    if (chain.enabled) {
      const bal = await chain.escrowBalances(brand.circle_wallet_address);
      if (bal.free + 1e-9 < amount) fail(409, 'Số dư tự do trong escrow không đủ. Cần thêm ' + round6(amount - bal.free) + ' USDC.', 'INSUFFICIENT_ESCROW');
    }

    let agentId = null;
    let agentName = brand.name;
    if (agent) {
      const reserved = await db.query(
        `UPDATE brand_agents SET reserved_amount = reserved_amount + $3, updated_at = NOW()
         WHERE id = $1 AND brand_google_sub = $2 AND active AND used_amount + reserved_amount + $3 <= spending_limit RETURNING id, name`,
        [agent.id, brandSub, amount]
      );
      if (!reserved[0]) fail(409, 'Agent đang tạm dừng hoặc vượt hạn mức chi tiêu còn lại.', 'AGENT_LIMIT');
      agentId = reserved[0].id;
      agentName = reserved[0].name;
    }

    let row;
    for (let attempt = 0; attempt < 3 && !row; attempt++) {
      try {
        const rows = await db.query(
          `INSERT INTO licenses (id, creator_sub, brand_sub, agent_id, agent_name, purpose, category, channels, renders, price, days, terms_version)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
          [newId('LIC'), creator.google_sub, brandSub, agentId, agentName, purpose, category, channels, renders, price, days, Number(terms.termsVersion || 1)]
        );
        row = rows[0];
      } catch (error) {
        if (error.code !== '23505') { await releaseReservation(agentId, amount, 0); throw error; }
      }
    }
    if (!row) { await releaseReservation(agentId, amount, 0); fail(503, 'Không tạo được mã giấy phép, thử lại.'); }
    await notify(creator.google_sub, 'creator', N.licenseProposed, { b: brand.name, n: renders }, 'creator/inbox.html?tab=licenses&id=' + row.id);
    await audit(brandSub, 'license.proposed', 'license', row.id, { agentId, creator: creator.handle, amount });
    return { license: row, creator, amount };
  }

  async function loadLicenseForCreator(creatorSub, id) {
    const rows = await db.query(
      `SELECT l.*, c.display_name AS creator_name, c.circle_wallet_address AS creator_address, b.name AS brand_name, b.circle_wallet_address AS brand_address
       FROM licenses l JOIN creator_profiles c ON c.google_sub = l.creator_sub JOIN brand_profiles b ON b.google_sub = l.brand_sub
       WHERE l.id = $1 AND l.creator_sub = $2`, [id, creatorSub]
    );
    if (!rows[0]) fail(404, 'Không tìm thấy giấy phép.', 'NOT_FOUND');
    return rows[0];
  }

  async function approveLicense(creatorSub, id) {
    const l = await loadLicenseForCreator(creatorSub, id);
    if (l.status !== 'pending') fail(409, 'Giấy phép này không còn chờ duyệt.', 'NOT_PENDING');
    if (Date.now() - new Date(l.proposed_at).getTime() > REVIEW_HOURS * 3600e3) fail(409, 'Đề xuất đã quá 72 giờ nên không thể duyệt nữa.', 'OVERDUE');
    if (!l.creator_address) fail(409, 'Tạo ví nhận tiền trước khi duyệt giấy phép.', 'CREATOR_WALLET_MISSING');
    if (!l.brand_address) fail(409, 'Nhãn hàng chưa kết nối ví.', 'BRAND_WALLET_MISSING');
    if (!chain.enabled) fail(503, 'Escrow chưa được cấu hình trên máy chủ.', 'NO_ESCROW');
    const claimed = await db.query(
      "UPDATE licenses SET chain_state = 'locking', updated_at = NOW() WHERE id = $1 AND status = 'pending' AND chain_state IN ('none', 'error') RETURNING id", [id]
    );
    if (!claimed[0]) fail(409, 'Giấy phép đang được xử lý.', 'BUSY');
    const amount = round6(Number(l.price) * l.renders);
    const expiresAt = Date.now() + l.days * 86400e3;
    let txHash = null;
    let chainExpires = expiresAt;
    try {
      const out = await chain.lockLicense({ id, brand: l.brand_address, creator: l.creator_address, price: Number(l.price), renders: l.renders, expiresAt });
      txHash = out.hash;
    } catch (error) {
      const name = chain.readableError(error);
      if (name === 'LicenseExists') {
        const onChain = await chain.license(id).catch(() => null);
        if (onChain && onChain.status === 1 && onChain.creator.toLowerCase() === l.creator_address.toLowerCase()) chainExpires = onChain.expiresAt;
        else { await markLicenseError(id, name); fail(409, 'Giấy phép đã tồn tại trên chain với dữ liệu khác.', name); }
      } else {
        await markLicenseError(id, name);
        if (name === 'InsufficientBalance') {
          await notify(l.brand_sub, 'brand', N.licenseLockFailed, { c: l.creator_name, id, m: amount }, 'brand/index.html#wallet');
          fail(409, 'Nhãn hàng chưa nạp đủ tiền cho giấy phép này. Chúng tôi đã báo nhãn hàng; bạn có thể duyệt lại sau.', name);
        }
        fail(502, 'Không giữ được tiền trên Arc: ' + name, name);
      }
    }
    const rows = await db.query(
      `UPDATE licenses SET status = 'active', chain_state = 'locked', chain_error = NULL, decided_at = NOW(), expires_at = $2,
       lock_tx = COALESCE($3, lock_tx), updated_at = NOW() WHERE id = $1 RETURNING *`,
      [id, new Date(chainExpires), txHash]
    );
    if (l.agent_id) await releaseReservation(l.agent_id, amount, amount);
    await notify(l.brand_sub, 'brand', N.licenseApproved, { c: l.creator_name, id, m: amount }, 'brand/campaigns.html');
    await audit(creatorSub, 'license.approved', 'license', id, { agentId: l.agent_id, tx: txHash, amount });
    return rows[0];
  }
  async function markLicenseError(id, message) {
    await db.query("UPDATE licenses SET chain_state = 'error', chain_error = $2, updated_at = NOW() WHERE id = $1", [id, message]);
  }

  async function rejectLicense(creatorSub, id, reason) {
    const l = await loadLicenseForCreator(creatorSub, id);
    const text = String(reason || '').trim().slice(0, 200) || 'Không ghi lý do';
    const rows = await db.query(
      `UPDATE licenses SET status = 'rejected', reason = $2, decided_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND status = 'pending' AND chain_state IN ('none', 'error') RETURNING *`, [id, text]
    );
    if (!rows[0]) fail(409, 'Giấy phép này không còn chờ duyệt.', 'NOT_PENDING');
    await releaseReservation(l.agent_id, round6(Number(l.price) * l.renders), 0);
    await notify(l.brand_sub, 'brand', N.licenseRejected, { c: l.creator_name, id, r: text }, 'brand/campaigns.html');
    await audit(creatorSub, 'license.rejected', 'license', id, { agentId: l.agent_id, reason: text });
    return rows[0];
  }

  async function revokeLicense(creatorSub, id) {
    const l = await loadLicenseForCreator(creatorSub, id);
    if (l.status !== 'active') fail(409, 'Chỉ thu hồi được giấy phép đang hiệu lực.', 'NOT_ACTIVE');
    const claimed = await db.query("UPDATE licenses SET chain_state = 'closing', updated_at = NOW() WHERE id = $1 AND chain_state = 'locked' RETURNING id", [id]);
    if (!claimed[0]) fail(409, 'Giấy phép đang được xử lý.', 'BUSY');
    let out;
    try {
      out = await chain.closeLicense(id);
    } catch (error) {
      const name = chain.readableError(error);
      await db.query("UPDATE licenses SET chain_state = 'locked', chain_error = $2 WHERE id = $1", [id, name]);
      fail(502, 'Không thu hồi được trên Arc: ' + name, name);
    }
    const rows = await db.query(
      `UPDATE licenses SET status = 'revoked', chain_state = 'closed', revoked_at = NOW(), refunded = $2, close_tx = $3, chain_error = NULL, updated_at = NOW()
       WHERE id = $1 RETURNING *`, [id, out.refunded, out.hash]
    );
    const cancelled = await db.query(
      "UPDATE ads SET status = 'cancelled', updated_at = NOW() WHERE license_id = $1 AND status IN ('pending', 'approved') RETURNING id", [id]
    );
    await releaseReservation(l.agent_id, 0, -out.refunded);
    await notify(l.brand_sub, 'brand', N.licenseRevoked, { c: l.creator_name, id, m: out.refunded }, 'brand/campaigns.html');
    await audit(creatorSub, 'license.revoked', 'license', id, { agentId: l.agent_id, refunded: out.refunded, tx: out.hash, cancelled: cancelled.map((a) => a.id) });
    return rows[0];
  }

  /* ------------------------------------------------------------------ ads */
  async function proposeAd({ brandSub, agent, input, file }) {
    const licenseId = String(input.license || '');
    const caption = String(input.caption || '').trim();
    const script = String(input.script || '').trim();
    const channel = String(input.channel || '');
    const format = FORMATS.includes(input.format) ? input.format : '4:5';
    if (caption.length < 3 || caption.length > 160) fail(400, 'Lời quảng cáo cần 3–160 ký tự.', 'BAD_CAPTION');
    if (script.length > 600) fail(400, 'Kịch bản tối đa 600 ký tự.', 'BAD_SCRIPT');
    if (!file || !Buffer.isBuffer(file.buffer) || !file.buffer.length) fail(400, 'Đính kèm file quảng cáo.', 'NO_FILE');
    if (file.buffer.length > MAX_FILE) fail(413, 'File quá lớn (tối đa 3,5 MB).', 'FILE_TOO_LARGE');
    const check = MIME[file.mime];
    if (!check || !check(file.buffer)) fail(415, 'Chỉ nhận ảnh JPG, PNG, WebP hoặc video MP4.', 'BAD_FILE');

    const rows = await db.query(
      `SELECT l.*, c.display_name AS creator_name, b.name AS brand_name,
        (SELECT count(*)::int FROM ads a WHERE a.license_id = l.id AND a.status IN ('pending', 'approved', 'rendering')) AS in_flight
       FROM licenses l JOIN creator_profiles c ON c.google_sub = l.creator_sub JOIN brand_profiles b ON b.google_sub = l.brand_sub
       WHERE l.id = $1 AND l.brand_sub = $2`, [licenseId, brandSub]
    );
    const l = rows[0];
    if (!l) fail(404, 'Không tìm thấy giấy phép.', 'NOT_FOUND');
    if (l.status !== 'active' || new Date(l.expires_at).getTime() <= Date.now()) fail(409, 'Giấy phép không còn hiệu lực.', 'NOT_ACTIVE');
    if (agent && l.agent_id && agent.id !== l.agent_id) fail(403, 'Giấy phép này thuộc agent khác.', 'WRONG_AGENT');
    if (!l.channels.includes(channel)) fail(409, 'Kênh này không có trong giấy phép.', 'BAD_CHANNEL');
    if (l.used + l.in_flight >= l.renders) fail(409, 'Giấy phép đã dùng hết số render.', 'NO_RENDERS');

    const hash = crypto.createHash('sha256').update(file.buffer).digest('hex');
    let row;
    for (let attempt = 0; attempt < 3 && !row; attempt++) {
      try {
        const out = await db.query(
          `INSERT INTO ads (id, license_id, agent_id, agent_name, caption, script, channel, format, file_hash, file_mime, file_size)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
          [newId('AD'), l.id, agent ? agent.id : null, agent ? agent.name : l.brand_name, caption, script, channel, format, hash, file.mime, file.buffer.length]
        );
        row = out[0];
      } catch (error) {
        if (error.code !== '23505') throw error;
        if (/file_hash/.test(error.constraint || error.detail || error.message)) fail(409, 'File này đã được dùng cho một quảng cáo khác.', 'DUPLICATE_FILE');
      }
    }
    if (!row) fail(503, 'Không tạo được mã quảng cáo, thử lại.');
    await db.query("INSERT INTO ad_files (ad_id, data) VALUES ($1, decode($2, 'base64'))", [row.id, file.buffer.toString('base64')]);
    await notify(l.creator_sub, 'creator', N.adProposed, { b: l.brand_name }, 'creator/inbox.html?tab=ads&id=' + row.id);
    await audit(brandSub, 'ad.proposed', 'ad', row.id, { agentId: agent ? agent.id : l.agent_id, license: l.id, creator: l.creator_name });
    return row;
  }

  async function loadAd(id) {
    const rows = await db.query(
      `SELECT a.*, l.creator_sub, l.brand_sub, l.price, l.status AS license_status, l.expires_at, l.agent_id AS license_agent,
        c.display_name AS creator_name, b.name AS brand_name
       FROM ads a JOIN licenses l ON l.id = a.license_id JOIN creator_profiles c ON c.google_sub = l.creator_sub JOIN brand_profiles b ON b.google_sub = l.brand_sub
       WHERE a.id = $1`, [id]
    );
    if (!rows[0]) fail(404, 'Không tìm thấy quảng cáo.', 'NOT_FOUND');
    return rows[0];
  }

  async function settle(a) {
    if (!chain.enabled) fail(503, 'Escrow chưa được cấu hình trên máy chủ.', 'NO_ESCROW');
    if (a.license_status !== 'active' || new Date(a.expires_at).getTime() <= Date.now()) fail(409, 'Giấy phép không còn hiệu lực.', 'NOT_ACTIVE');
    const claimed = await db.query(
      "UPDATE ads SET status = 'rendering', decided_at = COALESCE(decided_at, NOW()), updated_at = NOW() WHERE id = $1 AND status IN ('pending', 'approved') RETURNING id", [a.id]
    );
    if (!claimed[0]) fail(409, 'Quảng cáo đang được xử lý.', 'BUSY');
    let txHash = null;
    try {
      txHash = (await chain.settleRender({ licenseId: a.license_id, adId: a.id, fileHash: a.file_hash })).hash;
    } catch (error) {
      const name = chain.readableError(error);
      const already = name === 'AdAlreadySettled' ? await chain.receipt(a.file_hash).catch(() => null) : null;
      if (!(already && already.settledAt)) {
        await db.query("UPDATE ads SET status = 'approved', chain_error = $2, updated_at = NOW() WHERE id = $1", [a.id, name]);
        fail(502, 'Đã duyệt, nhưng chưa ghi được lên Arc (' + name + '). Thử lại sau ít phút.', name);
      }
    }
    const gross = round6(a.price);
    const fee = round6(gross * FEE_BPS / 10000);
    const rows = await db.query(
      `UPDATE ads SET status = 'done', settled_at = NOW(), settle_tx = COALESCE($2, settle_tx), gross = $3, fee = $4, net = $5, chain_error = NULL, updated_at = NOW()
       WHERE id = $1 RETURNING *`, [a.id, txHash, gross, fee, round6(gross - fee)]
    );
    await db.query('UPDATE licenses SET used = used + 1, updated_at = NOW() WHERE id = $1', [a.license_id]);
    await notify(a.creator_sub, 'creator', N.adSettledCreator, { b: a.brand_name, m: round6(gross - fee) }, 'creator/earnings.html');
    await notify(a.brand_sub, 'brand', N.adSettledBrand, { c: a.creator_name, id: a.id }, 'brand/campaigns.html?ad=' + a.id);
    await audit(a.creator_sub, 'ad.settled', 'ad', a.id, { agentId: a.agent_id || a.license_agent, tx: txHash, net: round6(gross - fee) });
    return rows[0];
  }

  async function approveAd(creatorSub, id) {
    const a = await loadAd(id);
    if (a.creator_sub !== creatorSub) fail(404, 'Không tìm thấy quảng cáo.', 'NOT_FOUND');
    if (a.status !== 'pending') fail(409, 'Quảng cáo này không còn chờ duyệt.', 'NOT_PENDING');
    if (Date.now() - new Date(a.created_at).getTime() > REVIEW_HOURS * 3600e3) fail(409, 'Đề xuất đã quá 72 giờ nên không thể duyệt nữa.', 'OVERDUE');
    return settle(a);
  }
  async function retrySettle(sub, id) {
    const a = await loadAd(id);
    if (a.creator_sub !== sub && a.brand_sub !== sub) fail(404, 'Không tìm thấy quảng cáo.', 'NOT_FOUND');
    if (a.status !== 'approved') fail(409, 'Quảng cáo không ở trạng thái chờ ghi lên Arc.', 'NOT_APPROVED');
    return settle(a);
  }
  async function rejectAd(creatorSub, id, reason) {
    const a = await loadAd(id);
    if (a.creator_sub !== creatorSub) fail(404, 'Không tìm thấy quảng cáo.', 'NOT_FOUND');
    const text = String(reason || '').trim().slice(0, 200) || 'Không ghi lý do';
    const rows = await db.query(
      "UPDATE ads SET status = 'rejected', reason = $2, decided_at = NOW(), updated_at = NOW() WHERE id = $1 AND status = 'pending' RETURNING *", [id, text]
    );
    if (!rows[0]) fail(409, 'Quảng cáo này không còn chờ duyệt.', 'NOT_PENDING');
    await notify(a.brand_sub, 'brand', N.adRejected, { c: a.creator_name, id, r: text }, 'brand/campaigns.html?ad=' + id);
    await audit(creatorSub, 'ad.rejected', 'ad', id, { agentId: a.agent_id || a.license_agent, reason: text });
    return rows[0];
  }

  return {
    MarketError, sweep, notify, audit, brandPublicId,
    proposeLicense, approveLicense, rejectLicense, revokeLicense,
    proposeAd, approveAd, rejectAd, retrySettle, loadAd, REVIEW_HOURS, CATEGORIES, CHANNELS, FEE_BPS
  };
}

module.exports = { createMarket, MarketError, brandPublicId, N };
