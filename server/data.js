'use strict';

/* Builds window.LIKENESS_BOOTSTRAP: every number a page shows comes from here (database + Arc). */
const { brandPublicId } = require('./market');

const ms = (d) => (d ? new Date(d).getTime() : null);
const num = (v) => (v == null ? 0 : Number(v));

const CREATOR_STATS_SQL = `
  SELECT c.google_sub, c.handle, c.display_name, c.country, c.bio, c.avatar_data_url, c.kyc_status, c.terms, c.created_at, c.is_public,
    c.circle_wallet_address,
    COALESCE(s.decided, 0)::int AS decided, COALESCE(s.approved, 0)::int AS approved, s.avg_hours,
    COALESCE(s.brands, 0)::int AS brands, COALESCE(d.done, 0)::int AS done
  FROM creator_profiles c
  LEFT JOIN LATERAL (
    SELECT count(*) FILTER (WHERE decided_at IS NOT NULL) AS decided,
      count(*) FILTER (WHERE decided_at IS NOT NULL AND status IN ('active', 'revoked', 'expired')) AS approved,
      avg(EXTRACT(EPOCH FROM decided_at - proposed_at) / 3600) FILTER (WHERE decided_at IS NOT NULL) AS avg_hours,
      count(DISTINCT brand_sub) FILTER (WHERE decided_at IS NOT NULL AND status IN ('active', 'revoked', 'expired')) AS brands
    FROM licenses l WHERE l.creator_sub = c.google_sub
  ) s ON TRUE
  LEFT JOIN LATERAL (
    SELECT count(*) AS done FROM ads a JOIN licenses l ON l.id = a.license_id WHERE l.creator_sub = c.google_sub AND a.status = 'done'
  ) d ON TRUE`;

function creatorDto(row) {
  const terms = row.terms || {};
  return {
    handle: row.handle,
    name: row.display_name,
    country: row.country,
    bio: row.bio || '',
    avatar: row.avatar_data_url || '',
    kycStatus: row.kyc_status || 'not_started',
    price: num(terms.price),
    categories: Array.isArray(terms.categories) ? terms.categories : [],
    channels: Array.isArray(terms.channels) ? terms.channels : [],
    maxRenders: num(terms.maxRenders),
    maxDays: num(terms.maxDays),
    note: terms.note || '',
    termsVersion: num(terms.termsVersion) || 1,
    approval: row.decided ? row.approved / row.decided : null,
    avgHours: row.avg_hours == null ? null : Math.max(1, Math.round(Number(row.avg_hours))),
    completed: row.done || 0,
    brands: row.brands || 0,
    hasWallet: Boolean(row.circle_wallet_address),
    isPublic: row.is_public !== false,
    since: ms(row.created_at) || Date.now()
  };
}

function licenseDto(row, handleBySub) {
  const decided = ms(row.decided_at);
  return {
    id: row.id,
    creator: handleBySub[row.creator_sub] || '',
    brand: brandPublicId(row.brand_sub),
    agent: row.agent_name,
    agentId: row.agent_id,
    purpose: row.purpose,
    category: row.category,
    channels: row.channels || [],
    renders: row.renders,
    used: row.used,
    price: num(row.price),
    days: row.days,
    status: row.status,
    reason: row.reason || '',
    proposedAt: ms(row.proposed_at),
    approvedAt: row.status === 'rejected' ? null : decided,
    rejectedAt: row.status === 'rejected' ? decided : null,
    expiresAt: ms(row.expires_at),
    revokedAt: ms(row.revoked_at),
    refunded: num(row.refunded),
    termsVersion: row.terms_version,
    tx: row.lock_tx || '',
    closeTx: row.close_tx || '',
    chainState: row.chain_state,
    chainError: row.chain_error || ''
  };
}

function adDto(row) {
  return {
    id: row.id,
    license: row.license_id,
    status: row.status,
    format: row.format,
    channel: row.channel,
    caption: row.caption,
    script: row.script || '',
    agent: row.agent_name,
    createdAt: ms(row.created_at),
    approvedAt: row.status === 'rejected' ? null : ms(row.decided_at),
    rejectedAt: row.status === 'rejected' ? ms(row.decided_at) : null,
    renderedAt: ms(row.settled_at),
    reason: row.reason || '',
    fileHash: row.file_hash,
    mime: row.file_mime,
    fileUrl: '/api/ads/' + encodeURIComponent(row.id) + '/file',
    tx: row.settle_tx || '',
    gross: num(row.gross),
    fee: num(row.fee),
    net: num(row.net),
    chainError: row.chain_error || ''
  };
}

function agentDto(row, log) {
  return {
    id: row.id,
    name: row.name,
    active: row.active,
    limit: num(row.spending_limit),
    used: num(row.used_amount) + num(row.reserved_amount),
    spent: num(row.used_amount),
    reserved: num(row.reserved_amount),
    categories: row.categories || [],
    channels: row.channels || [],
    lastActive: ms(row.updated_at) || Date.now(),
    keyTail: row.api_key_tail,
    createdAt: ms(row.created_at) || Date.now(),
    log: log || []
  };
}

const AGENT_EVENTS = {
  'license.proposed': (m) => ({ text: 'Đề xuất giấy phép {id} cho {c}', ok: true, vars: { c: m.creator } }),
  'license.approved': () => ({ text: 'Giấy phép {id} được duyệt', ok: true, vars: {} }),
  'license.rejected': (m) => ({ text: 'Giấy phép {id} bị từ chối: {r}', ok: false, vars: { r: m.reason } }),
  'license.revoked': () => ({ text: 'Giấy phép {id} bị thu hồi', ok: false, vars: {} }),
  'ad.proposed': (m) => ({ text: 'Đề xuất quảng cáo {id} cho {c}', ok: true, vars: { c: m.creator } }),
  'ad.settled': () => ({ text: 'Quảng cáo {id} hoàn tất', ok: true, vars: {} }),
  'ad.rejected': (m) => ({ text: 'Quảng cáo {id} bị từ chối: {r}', ok: false, vars: { r: m.reason } }),
  'agent.rejected': (m) => ({ text: 'Bị từ chối: {r}', ok: false, vars: { r: m.reason } })
};

function createData({ db, chain, market }) {
  async function publicCreators() {
    const rows = await db.query(CREATOR_STATS_SQL + ' WHERE c.is_public = TRUE ORDER BY c.created_at DESC LIMIT 500');
    return rows.map(creatorDto);
  }

  async function withTimeout(promise, ms, fallback) {
    let timer;
    const t = new Promise((resolve) => { timer = setTimeout(() => resolve(fallback), ms); });
    try { return await Promise.race([promise.catch(() => fallback), t]); } finally { clearTimeout(timer); }
  }

  async function forUser(user) {
    const sub = user.googleSub;
    await market.sweep().catch(() => {});
    const [roles, creatorRows, brandRows, prefsRows] = await Promise.all([
      db.query('SELECT role FROM account_roles WHERE google_sub = $1', [sub]),
      db.query(CREATOR_STATS_SQL + ' WHERE c.google_sub = $1', [sub]),
      db.query('SELECT name, industry, website, circle_wallet_id, circle_wallet_address, circle_blockchain FROM brand_profiles WHERE google_sub = $1', [sub]),
      db.query('SELECT notify_prefs FROM app_users WHERE google_sub = $1', [sub])
    ]);
    const role = roles[0] ? roles[0].role : null;
    const creatorRow = creatorRows[0] || null;
    const brandRow = brandRows[0] || null;
    const payload = {
      databaseEnabled: true,
      authenticated: true,
      user,
      role,
      notifyPrefs: prefsRows[0] ? prefsRows[0].notify_prefs || {} : {},
      chain: { enabled: chain.enabled, escrow: chain.escrow, explorer: chain.explorer, chainId: chain.chainId, feeBps: market.FEE_BPS },
      creatorProfile: creatorRow ? {
        handle: creatorRow.handle,
        displayName: creatorRow.display_name,
        country: creatorRow.country,
        bio: creatorRow.bio,
        avatar: creatorRow.avatar_data_url || '',
        kycStatus: creatorRow.kyc_status,
        terms: creatorRow.terms || {},
        isPublic: creatorRow.is_public,
        wallet: creatorRow.circle_wallet_address || ''
      } : null,
      brandProfile: brandRow ? {
        id: brandPublicId(sub),
        name: brandRow.name,
        industry: brandRow.industry,
        website: brandRow.website,
        circleWallet: brandRow.circle_wallet_address ? { id: brandRow.circle_wallet_id, address: brandRow.circle_wallet_address, blockchain: brandRow.circle_blockchain } : null
      } : null,
      publicCreators: await publicCreators(),
      licenses: [], ads: [], brands: {}, withdrawals: [], escrowTransactions: [], agents: [], notifications: [], wallet: null, photos: 0
    };
    if (creatorRow) payload.publicCreators = mergeCreator(payload.publicCreators, creatorDto(creatorRow));

    if (role === 'creator' && creatorRow) {
      const [lics, ads, brands, wds, notes, photos] = await Promise.all([
        db.query('SELECT * FROM licenses WHERE creator_sub = $1 ORDER BY proposed_at DESC LIMIT 500', [sub]),
        db.query('SELECT a.* FROM ads a JOIN licenses l ON l.id = a.license_id WHERE l.creator_sub = $1 ORDER BY a.created_at DESC LIMIT 1000', [sub]),
        db.query('SELECT b.google_sub, b.name, b.industry FROM brand_profiles b WHERE b.google_sub IN (SELECT DISTINCT brand_sub FROM licenses WHERE creator_sub = $1)', [sub]),
        db.query('SELECT * FROM creator_withdrawals WHERE creator_sub = $1 ORDER BY created_at DESC LIMIT 200', [sub]),
        notifications(sub, 'creator'),
        db.query('SELECT count(*)::int AS n FROM creator_reference_photos WHERE google_sub = $1', [sub])
      ]);
      const handles = { [sub]: creatorRow.handle };
      payload.licenses = lics.map((l) => licenseDto(l, handles));
      payload.ads = ads.map(adDto);
      brands.forEach((b) => { payload.brands[brandPublicId(b.google_sub)] = { id: brandPublicId(b.google_sub), name: b.name, category: b.industry }; });
      payload.withdrawals = wds.map((w) => ({
        id: w.id, amount: num(w.amount), at: ms(w.created_at), to: w.destination, tx: w.tx_hash || '', status: w.status, error: w.error_message || ''
      }));
      payload.notifications = notes;
      payload.photos = photos[0] ? photos[0].n : 0;
      if (creatorRow.circle_wallet_address && chain.enabled) {
        const usdc = await withTimeout(chain.usdcBalance(creatorRow.circle_wallet_address), 4000, null);
        payload.wallet = { address: creatorRow.circle_wallet_address, usdc };
      } else if (creatorRow.circle_wallet_address) {
        payload.wallet = { address: creatorRow.circle_wallet_address, usdc: null };
      }
    }

    if (role === 'brand' && brandRow) {
      const [lics, ads, agentRows, events, txs, notes] = await Promise.all([
        db.query('SELECT * FROM licenses WHERE brand_sub = $1 ORDER BY proposed_at DESC LIMIT 500', [sub]),
        db.query('SELECT a.* FROM ads a JOIN licenses l ON l.id = a.license_id WHERE l.brand_sub = $1 ORDER BY a.created_at DESC LIMIT 1000', [sub]),
        db.query('SELECT * FROM brand_agents WHERE brand_google_sub = $1 ORDER BY created_at DESC', [sub]),
        db.query(
          `SELECT event_type, entity_id, metadata, created_at FROM audit_events
           WHERE metadata ? 'agentId' AND metadata->>'agentId' IN (SELECT id::text FROM brand_agents WHERE brand_google_sub = $1)
           ORDER BY created_at DESC LIMIT 300`, [sub]
        ),
        db.query('SELECT kind, amount, tx_hash, created_at FROM escrow_transactions WHERE brand_sub = $1 ORDER BY created_at DESC LIMIT 100', [sub]),
        notifications(sub, 'brand')
      ]);
      const creatorSubs = [...new Set(lics.map((l) => l.creator_sub))];
      const creatorRows2 = creatorSubs.length ? await db.query(CREATOR_STATS_SQL + ' WHERE c.google_sub = ANY($1)', [creatorSubs]) : [];
      const handles = {};
      creatorRows2.forEach((c) => {
        handles[c.google_sub] = c.handle;
        payload.publicCreators = mergeCreator(payload.publicCreators, creatorDto(c));
      });
      payload.licenses = lics.map((l) => licenseDto(l, handles));
      payload.ads = ads.map(adDto);
      payload.brands[brandPublicId(sub)] = { id: brandPublicId(sub), name: brandRow.name, category: brandRow.industry, website: brandRow.website };
      const logs = {};
      events.forEach((e) => {
        const id = e.metadata && e.metadata.agentId;
        const fmt = AGENT_EVENTS[e.event_type];
        if (!id || !fmt) return;
        const item = fmt(e.metadata || {});
        (logs[id] = logs[id] || []).push({ at: ms(e.created_at), text: item.text, ok: item.ok, vars: Object.assign({ id: e.entity_id }, item.vars) });
      });
      payload.agents = agentRows.map((a) => agentDto(a, (logs[a.id] || []).slice(0, 30)));
      payload.escrowTransactions = txs.map((x) => ({ kind: x.kind, amount: num(x.amount), tx: x.tx_hash, at: ms(x.created_at) }));
      payload.notifications = notes;
      if (brandRow.circle_wallet_address && chain.enabled) {
        const [usdc, escrow] = await Promise.all([
          withTimeout(chain.usdcBalance(brandRow.circle_wallet_address), 4000, null),
          withTimeout(chain.escrowBalances(brandRow.circle_wallet_address), 4000, null)
        ]);
        payload.wallet = { address: brandRow.circle_wallet_address, usdc, free: escrow ? escrow.free : null, locked: escrow ? escrow.locked : null };
      } else if (brandRow.circle_wallet_address) {
        payload.wallet = { address: brandRow.circle_wallet_address, usdc: null, free: null, locked: null };
      }
    }
    return payload;
  }

  async function notifications(sub, role) {
    const rows = await db.query(
      'SELECT id, template, vars, href, created_at, read_at FROM notifications WHERE google_sub = $1 AND role = $2 ORDER BY created_at DESC LIMIT 50', [sub, role]
    );
    return rows.map((n) => ({ id: String(n.id), at: ms(n.created_at), text: n.template, vars: n.vars || {}, href: n.href, unread: !n.read_at }));
  }

  function mergeCreator(list, c) {
    const out = list.filter((x) => x.handle !== c.handle);
    out.unshift(c);
    return out;
  }

  return { forUser, publicCreators, creatorDto, licenseDto, adDto, agentDto };
}

module.exports = { createData };
