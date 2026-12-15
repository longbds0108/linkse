'use strict';

require('dotenv').config();

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const session = require('express-session');
const { OAuth2Client } = require('google-auth-library');
const { getAddress, isAddress } = require('viem');
const { createDb } = require('./server/db');
const { createChain } = require('./server/chain');
const { createCircle } = require('./server/circle');
const { createMarket, MarketError } = require('./server/market');
const { createData } = require('./server/data');
const kyc = require('./server/kyc');

const app = express();
const port = Number(process.env.PORT || 8000);
const isProduction = process.env.NODE_ENV === 'production';
const googleClientId = process.env.GOOGLE_CLIENT_ID || '';
const sessionSecret = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const googleClient = googleClientId ? new OAuth2Client(googleClientId) : null;

const db = createDb(process.env.DATABASE_URL || '');
const chain = createChain(process.env);
const circle = createCircle(process.env);
const market = db ? createMarket({ db, chain, feeBps: Number(process.env.FEE_BPS || 1000) }) : null;
const data = db ? createData({ db, chain, market }) : null;

if (isProduction && !process.env.SESSION_SECRET) throw new Error('SESSION_SECRET must be set in production.');
if (isProduction && !db) throw new Error('DATABASE_URL must be set in production. Run npm run db:migrate before deploying.');
if (!process.env.SESSION_SECRET) console.warn('SESSION_SECRET is temporary for this local development run.');

app.disable('x-powered-by');
if (isProduction) app.set('trust proxy', 1);
// Webhook Didit: nhận body thô để kiểm tra chữ ký, nên đặt trước express.json.
app.post('/api/kyc/webhook', express.raw({ type: () => true, limit: '256kb' }), async (req, res) => {
  try {
    const check = kyc.verifyWebhook(req.body, req.headers, kyc.config().webhookSecret);
    if (!check.ok) return res.status(401).json({ error: 'Invalid signature.' });
    if (!db) return res.status(503).json({ error: 'Database unavailable.' });
    let event;
    try { event = JSON.parse(req.body.toString('utf8')); } catch (e) { return res.status(400).json({ error: 'Bad JSON.' }); }
    if (event.webhook_type === 'status.updated' && event.session_id) {
      const next = kyc.mapStatus(event.status);
      if (next) {
        await db.query('UPDATE creator_profiles SET kyc_status = $2, kyc_checked_at = NOW() WHERE kyc_session_id = $1 AND kyc_status <> $2', [String(event.session_id), next]);
      }
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('kyc webhook failed:', error.message);
    res.status(500).json({ error: 'Server error.' });
  }
});
app.use(express.json({ limit: '256kb' }));

/* ------------------------------------------------------------------ sessions */
class DbSessionStore extends session.Store {
  get(sid, callback) {
    db.query('SELECT sess FROM auth_sessions WHERE sid = $1 AND expire > NOW()', [sid])
      .then((rows) => callback(null, rows[0] ? rows[0].sess : null))
      .catch(callback);
  }
  set(sid, value, callback) {
    const expires = expiryOf(value);
    db.query(
      'INSERT INTO auth_sessions (sid, sess, expire) VALUES ($1, $2::jsonb, $3) ON CONFLICT (sid) DO UPDATE SET sess = EXCLUDED.sess, expire = EXCLUDED.expire',
      [sid, JSON.stringify(value), expires]
    ).then(() => callback && callback()).catch((error) => callback && callback(error));
  }
  touch(sid, value, callback) {
    db.query('UPDATE auth_sessions SET expire = $2 WHERE sid = $1', [sid, expiryOf(value)])
      .then(() => callback && callback()).catch((error) => callback && callback(error));
  }
  destroy(sid, callback) {
    db.query('DELETE FROM auth_sessions WHERE sid = $1', [sid])
      .then(() => callback && callback()).catch((error) => callback && callback(error));
  }
}
function expiryOf(value) {
  return value.cookie && value.cookie.expires
    ? new Date(value.cookie.expires)
    : new Date(Date.now() + (value.cookie && value.cookie.maxAge || 7 * 24 * 60 * 60 * 1000));
}

app.use(session({
  name: 'likeness.sid',
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  ...(db ? { store: new DbSessionStore() } : {}),
  cookie: { httpOnly: true, sameSite: 'lax', secure: isProduction, maxAge: 7 * 24 * 60 * 60 * 1000 }
}));

/* ------------------------------------------------------------------- helpers */
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const sub = (req) => req.session.user.googleSub;

function requireSignedIn(req, res) {
  if (req.session.user) return true;
  res.status(401).json({ error: 'Hãy đăng nhập trước.', code: 'SIGNED_OUT' });
  return false;
}
function requireDatabase(res) {
  if (db) return true;
  res.status(503).json({ error: 'Database is not configured. Set DATABASE_URL and run npm run db:migrate.' });
  return false;
}
async function roleOf(req) {
  const rows = await db.query('SELECT role FROM account_roles WHERE google_sub = $1', [sub(req)]);
  return rows[0] ? rows[0].role : null;
}
async function requireRole(req, res, role) {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return false;
  if ((await roleOf(req)) === role) return true;
  res.status(403).json({ error: role === 'creator' ? 'Chỉ tài khoản creator làm được việc này.' : 'Chỉ tài khoản nhãn hàng làm được việc này.', code: 'WRONG_ROLE' });
  return false;
}
function amountOf(value) {
  const s = String(value == null ? '' : value).trim();
  if (!/^(?:0|[1-9]\d{0,6})(?:\.\d{1,6})?$/.test(s) || Number(s) <= 0) return null;
  return s;
}
function bootstrapScript(payload) {
  return 'window.LIKENESS_BOOTSTRAP=' + JSON.stringify(payload).replace(/</g, '\\u003c') + ';';
}
async function recordAudit(googleSub, eventType, entityType, entityId, metadata) {
  if (market) await market.audit(googleSub, eventType, entityType, entityId, metadata);
}

/* -------------------------------------------------------------------- config */
app.get('/api/config', (_req, res) => {
  res.json({
    googleClientId,
    circleAppId: circle.appId,
    circleEnabled: circle.enabled,
    databaseEnabled: Boolean(db),
    kycEnabled: kyc.enabled(),
    escrow: chain.escrow,
    chainId: chain.chainId,
    explorer: chain.explorer
  });
});

app.get('/api/bootstrap.js', wrap(async (req, res) => {
  res.type('application/javascript');
  res.set('Cache-Control', 'private, no-store, max-age=0');
  res.set('Vary', 'Cookie');
  if (!db) return res.send(bootstrapScript({ databaseEnabled: false, authenticated: Boolean(req.session.user) }));
  try {
    if (!req.session.user) {
      return res.send(bootstrapScript({
        databaseEnabled: true,
        authenticated: false,
        chain: { enabled: chain.enabled, escrow: chain.escrow, explorer: chain.explorer, chainId: chain.chainId, feeBps: market.FEE_BPS },
        publicCreators: await data.publicCreators()
      }));
    }
    return res.send(bootstrapScript({ ...(await data.forUser(req.session.user)), kycEnabled: kyc.enabled() }));
  } catch (error) {
    console.error('bootstrap failed', error.message);
    res.status(503);
    return res.send(bootstrapScript({ databaseEnabled: true, authenticated: Boolean(req.session.user), error: 'Could not load account data.' }));
  }
}));

/* ---------------------------------------------------------------------- auth */
app.post('/api/auth/google', wrap(async (req, res) => {
  if (!googleClient) return res.status(503).json({ error: 'Google sign-in is not configured on this server.' });
  const credential = req.body && req.body.credential;
  if (typeof credential !== 'string' || credential.length > 12000) return res.status(400).json({ error: 'A valid Google credential is required.' });
  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: googleClientId });
    payload = ticket.getPayload();
  } catch (_error) {
    return res.status(401).json({ error: 'Google sign-in could not be verified. Please try again.' });
  }
  if (!payload || !payload.sub || !payload.email || payload.email_verified !== true) {
    return res.status(401).json({ error: 'Google did not return a verified account.' });
  }
  if (db) {
    await db.query(
      `INSERT INTO app_users (google_sub, email, display_name, google_avatar_url) VALUES ($1, $2, $3, $4)
       ON CONFLICT (google_sub) DO UPDATE SET email = EXCLUDED.email, display_name = EXCLUDED.display_name, google_avatar_url = EXCLUDED.google_avatar_url, updated_at = NOW()`,
      [payload.sub, payload.email, payload.name || '', payload.picture || '']
    );
  }
  req.session.regenerate((error) => {
    if (error) return res.status(500).json({ error: 'Could not create a sign-in session.' });
    req.session.user = { googleSub: payload.sub, email: payload.email, name: payload.name || '', picture: payload.picture || '' };
    req.session.meta = { ua: String(req.get('user-agent') || '').slice(0, 200), at: Date.now() };
    req.session.save((saveError) => {
      if (saveError) return res.status(500).json({ error: 'Could not save the sign-in session.' });
      return res.json({ user: req.session.user });
    });
  });
}));

app.get('/api/auth/me', (req, res) => {
  if (!req.session.user) return res.status(401).json({ error: 'Not signed in.' });
  res.json({ user: req.session.user });
});

app.post('/api/auth/logout', (req, res) => {
  req.session.destroy((error) => {
    if (error) return res.status(500).json({ error: 'Could not sign out.' });
    res.clearCookie('likeness.sid', { httpOnly: true, sameSite: 'lax', secure: isProduction });
    res.status(204).end();
  });
});

/* ------------------------------------------------------------------- account */
app.get('/api/account', wrap(async (req, res) => {
  if (!requireSignedIn(req, res)) return;
  if (!db) return res.json({ user: req.session.user, role: null, creatorProfile: null, brandProfile: null });
  const [roles, creators, brands] = await Promise.all([
    db.query('SELECT role FROM account_roles WHERE google_sub = $1', [sub(req)]),
    db.query('SELECT handle, display_name AS "displayName", country, bio, avatar_data_url AS "avatar", kyc_status AS "kycStatus", terms, circle_wallet_address AS "wallet" FROM creator_profiles WHERE google_sub = $1', [sub(req)]),
    db.query('SELECT name, industry, website, circle_wallet_id AS "circleWalletId", circle_wallet_address AS "circleWalletAddress", circle_blockchain AS "circleBlockchain" FROM brand_profiles WHERE google_sub = $1', [sub(req)])
  ]);
  res.json({ user: req.session.user, role: roles[0] ? roles[0].role : null, creatorProfile: creators[0] || null, brandProfile: brands[0] || null });
}));

app.put('/api/account/role', wrap(async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  const role = req.body && req.body.role;
  if (role !== 'creator' && role !== 'brand') return res.status(400).json({ error: 'Choose creator or brand.' });
  await db.query(
    'INSERT INTO account_roles (google_sub, role) VALUES ($1, $2) ON CONFLICT (google_sub) DO UPDATE SET role = EXCLUDED.role, updated_at = NOW()',
    [sub(req), role]
  );
  await recordAudit(sub(req), 'role.selected', 'account', sub(req), { role });
  res.json({ role });
}));

app.get('/api/account/sessions', wrap(async (req, res) => {
  if (!requireSignedIn(req, res)) return;
  const hashId = (sid) => crypto.createHash('sha256').update(sid).digest('hex').slice(0, 16);
  if (!db) return res.json({ sessions: [{ id: hashId(req.sessionID), current: true, ua: (req.session.meta || {}).ua || '', at: (req.session.meta || {}).at || null }] });
  const rows = await db.query("SELECT sid, sess, expire FROM auth_sessions WHERE sess->'user'->>'googleSub' = $1 AND expire > NOW() ORDER BY expire DESC LIMIT 20", [sub(req)]);
  res.json({
    sessions: rows.map((r) => ({
      id: hashId(r.sid), current: r.sid === req.sessionID, ua: (r.sess.meta || {}).ua || '', at: (r.sess.meta || {}).at || null, expires: new Date(r.expire).getTime()
    }))
  });
}));

app.delete('/api/account/sessions/:id', wrap(async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  const rows = await db.query("SELECT sid FROM auth_sessions WHERE sess->'user'->>'googleSub' = $1", [sub(req)]);
  const target = rows.find((r) => crypto.createHash('sha256').update(r.sid).digest('hex').slice(0, 16) === req.params.id);
  if (!target) return res.status(404).json({ error: 'Không tìm thấy phiên đăng nhập.' });
  if (target.sid === req.sessionID) return res.status(400).json({ error: 'Dùng nút Đăng xuất cho thiết bị này.' });
  await db.query('DELETE FROM auth_sessions WHERE sid = $1', [target.sid]);
  res.status(204).end();
}));

app.put('/api/account/notify-prefs', wrap(async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  const prefs = req.body && typeof req.body.prefs === 'object' && !Array.isArray(req.body.prefs) ? req.body.prefs : null;
  if (!prefs || JSON.stringify(prefs).length > 4000) return res.status(400).json({ error: 'Cài đặt thông báo không hợp lệ.' });
  const clean = {};
  Object.keys(prefs).slice(0, 40).forEach((k) => { if (/^[a-z0-9_.-]{1,40}$/i.test(k)) clean[k] = Boolean(prefs[k]); });
  await db.query('UPDATE app_users SET notify_prefs = $2::jsonb, updated_at = NOW() WHERE google_sub = $1', [sub(req), JSON.stringify(clean)]);
  res.json({ prefs: clean });
}));

app.get('/api/account/export', wrap(async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  const s = sub(req);
  const q = (text) => db.query(text, [s]);
  const [user, role, creator, brand, licenses, ads, withdrawals, escrowTxs, agents, notes, photos] = await Promise.all([
    q('SELECT email, display_name, notify_prefs, created_at FROM app_users WHERE google_sub = $1'),
    q('SELECT role, updated_at FROM account_roles WHERE google_sub = $1'),
    q('SELECT handle, display_name, country, bio, kyc_status, terms, is_public, circle_wallet_address, created_at, updated_at FROM creator_profiles WHERE google_sub = $1'),
    q('SELECT name, industry, website, circle_wallet_address, created_at, updated_at FROM brand_profiles WHERE google_sub = $1'),
    q('SELECT id, agent_name, purpose, category, channels, renders, used, price, days, status, reason, lock_tx, close_tx, refunded, proposed_at, decided_at, expires_at, revoked_at FROM licenses WHERE creator_sub = $1 OR brand_sub = $1 ORDER BY proposed_at'),
    q('SELECT a.id, a.license_id, a.caption, a.script, a.channel, a.format, a.file_hash, a.status, a.reason, a.settle_tx, a.gross, a.fee, a.net, a.created_at, a.settled_at FROM ads a JOIN licenses l ON l.id = a.license_id WHERE l.creator_sub = $1 OR l.brand_sub = $1 ORDER BY a.created_at'),
    q('SELECT amount, destination, status, tx_hash, created_at FROM creator_withdrawals WHERE creator_sub = $1 ORDER BY created_at'),
    q('SELECT kind, amount, tx_hash, created_at FROM escrow_transactions WHERE brand_sub = $1 ORDER BY created_at'),
    q('SELECT name, active, spending_limit, used_amount, reserved_amount, categories, channels, api_key_tail, created_at FROM brand_agents WHERE brand_google_sub = $1'),
    q('SELECT template, vars, href, created_at, read_at FROM notifications WHERE google_sub = $1 ORDER BY created_at'),
    q('SELECT file_name, mime_type, size_bytes, sha256, created_at FROM creator_reference_photos WHERE google_sub = $1')
  ]);
  res.set('Content-Disposition', 'attachment; filename="likeness-data.json"');
  res.json({
    exportedAt: new Date().toISOString(),
    account: user[0] || null, role: role[0] || null, creatorProfile: creator[0] || null, brandProfile: brand[0] || null,
    referencePhotos: photos, licenses, ads, withdrawals, escrowTransactions: escrowTxs, agents, notifications: notes
  });
}));

app.delete('/api/account', wrap(async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  const s = sub(req);
  const active = await db.query("SELECT count(*)::int AS n FROM licenses WHERE (creator_sub = $1 OR brand_sub = $1) AND status = 'active'", [s]);
  if (active[0].n) return res.status(409).json({ error: 'Còn giấy phép đang hiệu lực. Thu hồi hoặc chờ hết hạn trước khi xóa tài khoản.', code: 'ACTIVE_LICENSES' });
  const brand = await db.query('SELECT circle_wallet_address FROM brand_profiles WHERE google_sub = $1', [s]);
  if (brand[0] && brand[0].circle_wallet_address && chain.enabled) {
    const bal = await chain.escrowBalances(brand[0].circle_wallet_address);
    if (bal.free > 0 || bal.locked > 0) return res.status(409).json({ error: 'Rút hết tiền khỏi escrow trước khi xóa tài khoản.', code: 'ESCROW_NOT_EMPTY' });
  }
  await db.query("DELETE FROM auth_sessions WHERE sess->'user'->>'googleSub' = $1", [s]);
  await db.query('DELETE FROM app_users WHERE google_sub = $1', [s]);
  req.session.destroy(() => {
    res.clearCookie('likeness.sid', { httpOnly: true, sameSite: 'lax', secure: isProduction });
    res.status(204).end();
  });
}));

/* ------------------------------------------------------------------ profiles */
app.put('/api/profile/creator', wrap(async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  const body = req.body || {};
  const handle = typeof body.handle === 'string' ? body.handle.trim().toLowerCase() : '';
  const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
  const country = typeof body.country === 'string' ? body.country.toUpperCase() : '';
  const bio = typeof body.bio === 'string' ? body.bio.trim() : '';
  const avatar = typeof body.avatar === 'string' ? body.avatar : '';
  const isPublic = typeof body.isPublic === 'boolean' ? body.isPublic : null;
  const terms = body.terms && typeof body.terms === 'object' && !Array.isArray(body.terms) ? body.terms : {};
  const price = Number(terms.price);
  const termsOk = Number.isFinite(price) && price > 0 && price <= 100000 && Math.round(price * 1e6) === price * 1e6 &&
    Array.isArray(terms.categories) && terms.categories.every((c) => market.CATEGORIES.includes(c)) &&
    Array.isArray(terms.channels) && terms.channels.every((c) => market.CHANNELS.includes(c)) &&
    Number.isInteger(Number(terms.maxRenders)) && Number(terms.maxRenders) >= 1 && Number(terms.maxRenders) <= 1000 &&
    Number.isInteger(Number(terms.maxDays)) && Number(terms.maxDays) >= 1 && Number(terms.maxDays) <= 365 &&
    String(terms.note || '').length <= 240;
  if (!/^[a-z0-9-]{3,24}$/.test(handle) || displayName.length < 2 || displayName.length > 40 || !/^[A-Z]{2}$/.test(country) || bio.length > 160 || !termsOk ||
      (avatar && (avatar.length > 80000 || !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(avatar)))) {
    return res.status(400).json({ error: 'Thông tin hồ sơ hoặc điều khoản không hợp lệ.' });
  }
  const cleanTerms = {
    price, categories: [...new Set(terms.categories)], channels: [...new Set(terms.channels)],
    maxRenders: Number(terms.maxRenders), maxDays: Number(terms.maxDays), note: String(terms.note || '').trim(),
    termsVersion: Math.max(1, Number(terms.termsVersion) || 1)
  };
  try {
    const rows = await db.query(
      `INSERT INTO creator_profiles (google_sub, handle, display_name, country, bio, avatar_data_url, terms, is_public)
       VALUES ($1, $2, $3, $4, $5, NULLIF($6, ''), $7::jsonb, COALESCE($8, TRUE))
       ON CONFLICT (google_sub) DO UPDATE SET handle = EXCLUDED.handle, display_name = EXCLUDED.display_name, country = EXCLUDED.country, bio = EXCLUDED.bio,
         avatar_data_url = COALESCE(EXCLUDED.avatar_data_url, creator_profiles.avatar_data_url), terms = EXCLUDED.terms,
         is_public = COALESCE($8, creator_profiles.is_public), updated_at = NOW()
       RETURNING handle, display_name AS "displayName", country, bio, avatar_data_url AS avatar, kyc_status AS "kycStatus", terms, is_public AS "isPublic"`,
      [sub(req), handle, displayName, country, bio, avatar, JSON.stringify(cleanTerms), isPublic]
    );
    await recordAudit(sub(req), 'profile.saved', 'creator_profile', handle, {});
    res.json({ profile: rows[0] });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'Đường dẫn hồ sơ này đã có người dùng.' });
    throw error;
  }
}));

app.put('/api/profile/brand', wrap(async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  const body = req.body || {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const industry = typeof body.industry === 'string' ? body.industry.trim() : '';
  const website = typeof body.website === 'string' ? body.website.trim() : '';
  if (name.length < 2 || name.length > 120 || !/^[a-z0-9_-]{2,40}$/i.test(industry) || (website && !/^https:\/\/[^\s]{3,200}$/i.test(website))) {
    return res.status(400).json({ error: 'Thông tin nhãn hàng không hợp lệ.' });
  }
  const rows = await db.query(
    `INSERT INTO brand_profiles (google_sub, name, industry, website) VALUES ($1, $2, $3, $4)
     ON CONFLICT (google_sub) DO UPDATE SET name = EXCLUDED.name, industry = EXCLUDED.industry, website = EXCLUDED.website, updated_at = NOW()
     RETURNING name, industry, website, circle_wallet_id AS "circleWalletId", circle_wallet_address AS "circleWalletAddress", circle_blockchain AS "circleBlockchain"`,
    [sub(req), name, industry, website]
  );
  await recordAudit(sub(req), 'profile.saved', 'brand_profile', sub(req), {});
  res.json({ profile: rows[0] });
}));

const PHOTO_TYPES = { 'image/jpeg': true, 'image/png': true, 'image/webp': true };
app.post('/api/profile/creator/photos', express.raw({ type: () => true, limit: '3mb' }), wrap(async (req, res) => {
  if (!(await requireRole(req, res, 'creator'))) return;
  const mime = String(req.get('content-type') || '').split(';')[0];
  const buf = req.body;
  if (!PHOTO_TYPES[mime] || !Buffer.isBuffer(buf) || !buf.length) return res.status(415).json({ error: 'Chỉ nhận ảnh JPG, PNG hoặc WebP.' });
  const profile = await db.query('SELECT 1 FROM creator_profiles WHERE google_sub = $1', [sub(req)]);
  if (!profile[0]) return res.status(409).json({ error: 'Lưu hồ sơ creator trước khi tải ảnh.' });
  const count = await db.query('SELECT count(*)::int AS n FROM creator_reference_photos WHERE google_sub = $1', [sub(req)]);
  if (count[0].n >= 3) return res.status(409).json({ error: 'Đã đủ 3 ảnh tham chiếu.' });
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  const id = crypto.randomUUID();
  await db.query(
    "INSERT INTO creator_reference_photos (id, google_sub, blob_path, file_name, mime_type, size_bytes, sha256, data) VALUES ($1, $2, $3, $4, $5, $6, $7, decode($8, 'base64'))",
    [id, sub(req), 'db:' + id, String(req.query.name || '').slice(0, 120), mime, buf.length, sha, buf.toString('base64')]
  );
  res.status(201).json({ id, sha256: sha });
}));

app.delete('/api/profile/creator/photos', wrap(async (req, res) => {
  if (!(await requireRole(req, res, 'creator'))) return;
  const rows = await db.query('DELETE FROM creator_reference_photos WHERE google_sub = $1 RETURNING id', [sub(req)]);
  await recordAudit(sub(req), 'photos.deleted', 'creator_profile', sub(req), { count: rows.length });
  res.json({ deleted: rows.length });
}));

/* ----------------------------------------------------- identity (Didit KYC) */
const KYC_NOT_CONFIGURED = { error: 'Xác minh danh tính chưa được cấu hình trên máy chủ.', code: 'KYC_NOT_CONFIGURED' };
app.post('/api/kyc/session', wrap(async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  if (!(await requireRole(req, res, 'creator'))) return;
  if (!kyc.enabled()) return res.status(503).json(KYC_NOT_CONFIGURED);
  const rows = await db.query('SELECT kyc_status, kyc_ref FROM creator_profiles WHERE google_sub = $1', [sub(req)]);
  if (!rows[0]) return res.status(409).json({ error: 'Lưu hồ sơ creator trước khi xác minh.' });
  if (rows[0].kyc_status === 'verified') return res.json({ status: 'verified' });
  // Mã nội bộ ngẫu nhiên gửi cho Didit; không gửi tên, email hay ảnh của người dùng.
  const ref = rows[0].kyc_ref || crypto.randomUUID();
  if (!rows[0].kyc_ref) await db.query('UPDATE creator_profiles SET kyc_ref = $2 WHERE google_sub = $1', [sub(req), ref]);
  const origin = (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  let session;
  try {
    session = await kyc.createSession({ vendorData: ref, callback: origin + '/creator/onboarding.html?kyc=return' });
  } catch (error) {
    return res.status(error.status || 502).json({ error: error.message });
  }
  await db.query('UPDATE creator_profiles SET kyc_session_id = $2, kyc_status = $3, kyc_checked_at = NOW() WHERE google_sub = $1', [sub(req), String(session.session_id), 'pending']);
  await recordAudit(sub(req), 'kyc.started', 'creator_profile', ref, {});
  res.json({ url: session.url, status: 'pending' });
}));

app.post('/api/kyc/refresh', wrap(async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  if (!(await requireRole(req, res, 'creator'))) return;
  if (!kyc.enabled()) return res.status(503).json(KYC_NOT_CONFIGURED);
  const rows = await db.query('SELECT kyc_status, kyc_session_id FROM creator_profiles WHERE google_sub = $1', [sub(req)]);
  const row = rows[0];
  if (!row) return res.status(409).json({ error: 'Lưu hồ sơ creator trước khi xác minh.' });
  if (!row.kyc_session_id || row.kyc_status === 'verified') return res.json({ status: row.kyc_status });
  let decision;
  try {
    decision = await kyc.getDecision(row.kyc_session_id);
  } catch (error) {
    return res.status(error.status || 502).json({ error: error.message });
  }
  const next = kyc.mapStatus(decision.status || (decision.decision && decision.decision.status));
  if (next) await db.query('UPDATE creator_profiles SET kyc_status = $2, kyc_checked_at = NOW() WHERE google_sub = $1', [sub(req), next]);
  res.json({ status: next || row.kyc_status });
}));

/* -------------------------------------------------------------------- Circle */
function circleReady(res) {
  if (circle.enabled) return true;
  res.status(503).json({ error: 'Circle Wallets is not configured on this server.' });
  return false;
}
function sendCircleError(res, error) {
  return res.status(error.status && error.status < 500 ? error.status : 502).json({ error: error.message || 'Circle wallet request failed.', code: error.code });
}
function userTokenOf(req, res) {
  const token = req.body && req.body.userToken;
  if (typeof token === 'string' && token && token.length <= 8192) return token;
  res.status(400).json({ error: 'A valid Circle user token is required.' });
  return null;
}

app.post('/api/circle/device-token', wrap(async (req, res) => {
  if (!requireSignedIn(req, res) || !circleReady(res)) return;
  const deviceId = req.body && req.body.deviceId;
  if (typeof deviceId !== 'string' || !deviceId || deviceId.length > 512) return res.status(400).json({ error: 'A valid Circle device ID is required.' });
  try {
    res.json(await circle.request('/v1/w3s/users/social/token', { method: 'POST', body: JSON.stringify({ idempotencyKey: crypto.randomUUID(), deviceId }) }));
  } catch (error) { sendCircleError(res, error); }
}));

app.post('/api/circle/initialize', wrap(async (req, res) => {
  if (!requireSignedIn(req, res) || !circleReady(res)) return;
  const userToken = userTokenOf(req, res);
  if (!userToken) return;
  try {
    res.json(await circle.request('/v1/w3s/user/initialize', {
      method: 'POST',
      headers: circle.asUser(userToken),
      body: JSON.stringify({ idempotencyKey: crypto.randomUUID(), accountType: circle.accountType, blockchains: [circle.blockchain] })
    }));
  } catch (error) { sendCircleError(res, error); }
}));

app.post('/api/circle/wallets', wrap(async (req, res) => {
  if (!requireSignedIn(req, res) || !circleReady(res)) return;
  const userToken = userTokenOf(req, res);
  if (!userToken) return;
  try { res.json({ wallets: await circle.wallets(userToken) }); } catch (error) { sendCircleError(res, error); }
}));

/* The server reads the wallet from Circle with the user's own token: the browser never chooses the address. */
app.post('/api/wallet/link', wrap(async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res) || !circleReady(res)) return;
  const userToken = userTokenOf(req, res);
  if (!userToken) return;
  const role = await roleOf(req);
  let wallet;
  try { wallet = await circle.arcWallet(userToken); } catch (error) { return sendCircleError(res, error); }
  if (!wallet || !isAddress(wallet.address || '')) return res.status(409).json({ error: 'Circle chưa tạo ví trên Arc Testnet cho tài khoản này.', code: 'NO_WALLET' });
  const address = getAddress(wallet.address);
  const rows = role === 'brand'
    ? await db.query('UPDATE brand_profiles SET circle_wallet_id = $2, circle_wallet_address = $3, circle_blockchain = $4, updated_at = NOW() WHERE google_sub = $1 RETURNING google_sub', [sub(req), wallet.id, address, wallet.blockchain])
    : role === 'creator'
      ? await db.query('UPDATE creator_profiles SET circle_wallet_id = $2, circle_wallet_address = $3, updated_at = NOW() WHERE google_sub = $1 RETURNING google_sub', [sub(req), wallet.id, address])
      : [];
  if (!rows[0]) return res.status(409).json({ error: 'Lưu hồ sơ trước khi kết nối ví.', code: 'NO_PROFILE' });
  await recordAudit(sub(req), 'wallet.linked', role + '_profile', sub(req), { walletId: wallet.id, address });
  res.json({ wallet: { id: wallet.id, address, blockchain: wallet.blockchain } });
}));

async function ownWallet(req, res, table) {
  const rows = await db.query('SELECT circle_wallet_id, circle_wallet_address FROM ' + table + ' WHERE google_sub = $1', [sub(req)]);
  const row = rows[0];
  if (!row || !row.circle_wallet_id) { res.status(409).json({ error: 'Chưa kết nối ví Circle.', code: 'NO_WALLET' }); return null; }
  return { id: row.circle_wallet_id, address: row.circle_wallet_address };
}
async function checkWalletOwner(res, userToken, wallet) {
  let found;
  try { found = await circle.arcWallet(userToken, wallet.id); } catch (error) { sendCircleError(res, error); return false; }
  if (!found || String(found.address).toLowerCase() !== wallet.address.toLowerCase()) {
    res.status(403).json({ error: 'Hãy đăng nhập Circle bằng đúng tài khoản Google đã dùng cho Likeness.', code: 'WALLET_MISMATCH' });
    return false;
  }
  return true;
}

/* -------------------------------------------------------------- brand escrow */
app.post('/api/escrow/challenge', wrap(async (req, res) => {
  if (!(await requireRole(req, res, 'brand')) || !circleReady(res)) return;
  if (!chain.enabled) return res.status(503).json({ error: 'Escrow chưa được cấu hình trên máy chủ.' });
  const userToken = userTokenOf(req, res);
  if (!userToken) return;
  const action = req.body.action;
  const amount = amountOf(req.body.amount);
  if (!amount || (action !== 'deposit' && action !== 'withdraw')) return res.status(400).json({ error: 'Số tiền hoặc thao tác không hợp lệ.' });
  const wallet = await ownWallet(req, res, 'brand_profiles');
  if (!wallet || !(await checkWalletOwner(res, userToken, wallet))) return;
  const units = chain.units(amount).toString();
  try {
    if (action === 'deposit') {
      const balance = await chain.usdcBalance(wallet.address);
      if (balance + 1e-9 < Number(amount)) return res.status(400).json({ error: 'Ví Circle không đủ USDC. Số dư hiện có: ' + balance + ' USDC.', code: 'INSUFFICIENT_USDC' });
      const allowance = await chain.allowance(wallet.address);
      if (allowance + 1e-9 < Number(amount)) {
        const ch = await circle.contractChallenge(userToken, wallet.id, chain.usdc, 'approve(address,uint256)', [chain.escrow, units]);
        return res.json({ challengeId: ch.challengeId, step: 'approve' });
      }
      const ch = await circle.contractChallenge(userToken, wallet.id, chain.escrow, 'deposit(uint256)', [units]);
      return res.json({ challengeId: ch.challengeId, step: 'deposit' });
    }
    const bal = await chain.escrowBalances(wallet.address);
    if (bal.free + 1e-9 < Number(amount)) return res.status(400).json({ error: 'Số dư tự do trong escrow chỉ còn ' + bal.free + ' USDC.', code: 'INSUFFICIENT_FREE' });
    const ch = await circle.contractChallenge(userToken, wallet.id, chain.escrow, 'withdraw(uint256)', [units]);
    res.json({ challengeId: ch.challengeId, step: 'withdraw' });
  } catch (error) { sendCircleError(res, error); }
}));

app.post('/api/escrow/confirm', wrap(async (req, res) => {
  if (!(await requireRole(req, res, 'brand')) || !circleReady(res)) return;
  const userToken = userTokenOf(req, res);
  if (!userToken) return;
  const { challengeId, step } = req.body;
  const amount = amountOf(req.body.amount);
  if (typeof challengeId !== 'string' || !['approve', 'deposit', 'withdraw'].includes(step) || !amount) return res.status(400).json({ error: 'Thiếu thông tin xác nhận.' });
  const wallet = await ownWallet(req, res, 'brand_profiles');
  if (!wallet) return;
  let tx;
  try { tx = await circle.challengeTransaction(userToken, challengeId); } catch (error) { return res.status(502).json({ error: error.message }); }
  try {
    if (step === 'approve') {
      for (let i = 0; i < 10; i++) {
        if ((await chain.allowance(wallet.address)) + 1e-9 >= Number(amount)) return res.json({ ok: true, next: 'deposit', txHash: tx.txHash });
        await new Promise((r) => setTimeout(r, 1500));
      }
      return res.status(502).json({ error: 'Arc chưa ghi nhận quyền nạp tiền. Thử lại sau ít phút.' });
    }
    const value = await chain.escrowEvent(tx.txHash, wallet.address, step === 'deposit' ? 'Deposited' : 'Withdrawn');
    await db.query(
      'INSERT INTO escrow_transactions (brand_sub, kind, amount, tx_hash) VALUES ($1, $2, $3, $4) ON CONFLICT (tx_hash) DO NOTHING',
      [sub(req), step, value, tx.txHash]
    );
    await recordAudit(sub(req), 'escrow.' + step, 'brand_profile', sub(req), { amount: value, tx: tx.txHash });
    res.json({ ok: true, amount: value, txHash: tx.txHash, balances: await chain.escrowBalances(wallet.address) });
  } catch (error) {
    res.status(502).json({ error: chain.readableError(error) });
  }
}));

/* ------------------------------------------------------------ creator payout */
app.post('/api/payouts/challenge', wrap(async (req, res) => {
  if (!(await requireRole(req, res, 'creator')) || !circleReady(res)) return;
  const userToken = userTokenOf(req, res);
  if (!userToken) return;
  const amount = amountOf(req.body.amount);
  const destination = String(req.body.destination || '').trim();
  if (!amount) return res.status(400).json({ error: 'Số tiền không hợp lệ.' });
  if (!isAddress(destination)) return res.status(400).json({ error: 'Địa chỉ ví nhận không hợp lệ.' });
  const wallet = await ownWallet(req, res, 'creator_profiles');
  if (!wallet || !(await checkWalletOwner(res, userToken, wallet))) return;
  if (destination.toLowerCase() === wallet.address.toLowerCase()) return res.status(400).json({ error: 'Đây là ví Likeness của bạn. Nhập ví khác để rút tiền.' });
  const balance = await chain.usdcBalance(wallet.address);
  if (balance + 1e-9 < Number(amount)) return res.status(400).json({ error: 'Số dư chỉ còn ' + balance + ' USDC.', code: 'INSUFFICIENT_USDC' });
  try {
    const tokenId = await circle.usdcToken(userToken, wallet.id);
    if (!tokenId) return res.status(409).json({ error: 'Ví chưa có USDC để rút.' });
    const ch = await circle.transferChallenge(userToken, wallet.id, tokenId, getAddress(destination), amount);
    await db.query(
      'INSERT INTO creator_withdrawals (creator_sub, amount, destination, circle_challenge_id) VALUES ($1, $2, $3, $4)',
      [sub(req), amount, getAddress(destination), ch.challengeId]
    );
    res.json({ challengeId: ch.challengeId });
  } catch (error) { sendCircleError(res, error); }
}));

app.post('/api/payouts/confirm', wrap(async (req, res) => {
  if (!(await requireRole(req, res, 'creator')) || !circleReady(res)) return;
  const userToken = userTokenOf(req, res);
  if (!userToken) return;
  const challengeId = String(req.body.challengeId || '');
  const rows = await db.query('SELECT * FROM creator_withdrawals WHERE circle_challenge_id = $1 AND creator_sub = $2', [challengeId, sub(req)]);
  const w = rows[0];
  if (!w) return res.status(404).json({ error: 'Không tìm thấy lệnh rút tiền.' });
  if (w.status === 'complete') return res.json({ ok: true, txHash: w.tx_hash });
  const wallet = await ownWallet(req, res, 'creator_profiles');
  if (!wallet) return;
  try {
    const tx = await circle.challengeTransaction(userToken, challengeId);
    await chain.usdcTransfer(tx.txHash, wallet.address, w.destination);
    await db.query("UPDATE creator_withdrawals SET status = 'complete', tx_hash = $2, error_message = NULL, updated_at = NOW() WHERE id = $1", [w.id, tx.txHash]);
    await recordAudit(sub(req), 'payout.complete', 'creator_withdrawal', w.id, { amount: Number(w.amount), tx: tx.txHash });
    res.json({ ok: true, txHash: tx.txHash });
  } catch (error) {
    const message = chain.readableError(error);
    await db.query("UPDATE creator_withdrawals SET status = 'failed', error_message = $2, updated_at = NOW() WHERE id = $1", [w.id, message]);
    res.status(502).json({ error: message });
  }
}));

/* -------------------------------------------------------------------- agents */
function agentApiDto(row) {
  return {
    id: row.id, name: row.name, active: row.active, limit: Number(row.spending_limit),
    used: Number(row.used_amount) + Number(row.reserved_amount || 0), spent: Number(row.used_amount), reserved: Number(row.reserved_amount || 0),
    categories: row.categories || [], channels: row.channels || [], keyTail: row.api_key_tail,
    lastActive: row.updated_at ? new Date(row.updated_at).getTime() : Date.now(),
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(), log: []
  };
}
const AGENT_COLUMNS = 'id, name, active, spending_limit, used_amount, reserved_amount, categories, channels, api_key_tail, created_at, updated_at';
const newApiKey = () => 'lk_live_' + crypto.randomBytes(32).toString('base64url');
const hashKey = (key) => crypto.createHash('sha256').update(key).digest('hex');

app.get('/api/brand/agents', wrap(async (req, res) => {
  if (!(await requireRole(req, res, 'brand'))) return;
  const rows = await db.query('SELECT ' + AGENT_COLUMNS + ' FROM brand_agents WHERE brand_google_sub = $1 ORDER BY created_at DESC', [sub(req)]);
  res.json({ agents: rows.map(agentApiDto) });
}));

app.post('/api/brand/agents', wrap(async (req, res) => {
  if (!(await requireRole(req, res, 'brand'))) return;
  const body = req.body || {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const limit = Number(body.limit);
  const categories = Array.isArray(body.categories) ? [...new Set(body.categories)] : [];
  const channels = Array.isArray(body.channels) ? [...new Set(body.channels)] : [];
  if (name.length < 3 || name.length > 40 || !Number.isFinite(limit) || limit < 1 || limit > 1000000 ||
      !categories.length || categories.some((c) => !market.CATEGORIES.includes(c)) ||
      !channels.length || channels.some((c) => !market.CHANNELS.includes(c))) {
    return res.status(400).json({ error: 'Tên agent, hạn mức, ngành hàng hoặc kênh không hợp lệ.' });
  }
  const apiKey = newApiKey();
  const rows = await db.query(
    `INSERT INTO brand_agents (brand_google_sub, name, spending_limit, categories, channels, api_key_hash, api_key_tail)
     SELECT $1, $2, $3, $4, $5, $6, $7 WHERE EXISTS (SELECT 1 FROM brand_profiles WHERE google_sub = $1) RETURNING ` + AGENT_COLUMNS,
    [sub(req), name, limit, categories, channels, hashKey(apiKey), apiKey.slice(-4)]
  );
  if (!rows[0]) return res.status(409).json({ error: 'Tạo hồ sơ nhãn hàng trước.' });
  await recordAudit(sub(req), 'agent.created', 'brand_agent', rows[0].id, {});
  res.status(201).json({ agent: agentApiDto(rows[0]), apiKey });
}));

app.patch('/api/brand/agents/:id', wrap(async (req, res) => {
  if (!(await requireRole(req, res, 'brand'))) return;
  const body = req.body || {};
  const active = typeof body.active === 'boolean' ? body.active : null;
  const limit = body.limit == null ? null : Number(body.limit);
  if (active === null && (limit === null || !Number.isFinite(limit) || limit < 1 || limit > 1000000)) {
    return res.status(400).json({ error: 'Provide a valid active flag or spending limit.' });
  }
  const rows = await db.query(
    `UPDATE brand_agents SET active = COALESCE($3, active), spending_limit = COALESCE($4, spending_limit), updated_at = NOW()
     WHERE id::text = $1 AND brand_google_sub = $2 AND ($4::numeric IS NULL OR $4::numeric >= used_amount + reserved_amount) RETURNING ` + AGENT_COLUMNS,
    [req.params.id, sub(req), active, limit]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Không tìm thấy agent, hoặc hạn mức thấp hơn số đã dùng.' });
  res.json({ agent: agentApiDto(rows[0]) });
}));

app.post('/api/brand/agents/:id/rotate-key', wrap(async (req, res) => {
  if (!(await requireRole(req, res, 'brand'))) return;
  const apiKey = newApiKey();
  const rows = await db.query(
    'UPDATE brand_agents SET api_key_hash = $3, api_key_tail = $4, updated_at = NOW() WHERE id::text = $1 AND brand_google_sub = $2 RETURNING id',
    [req.params.id, sub(req), hashKey(apiKey), apiKey.slice(-4)]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Agent not found.' });
  res.json({ apiKey, keyTail: apiKey.slice(-4) });
}));

app.delete('/api/brand/agents/:id', wrap(async (req, res) => {
  if (!(await requireRole(req, res, 'brand'))) return;
  const rows = await db.query('DELETE FROM brand_agents WHERE id::text = $1 AND brand_google_sub = $2 RETURNING id', [req.params.id, sub(req)]);
  if (!rows[0]) return res.status(404).json({ error: 'Agent not found.' });
  res.status(204).end();
}));

/* --------------------------------------------------------- licenses and ads */
async function sessionAgent(req, agentId) {
  if (!agentId) return null;
  const rows = await db.query('SELECT id, name, active, categories, channels FROM brand_agents WHERE id::text = $1 AND brand_google_sub = $2', [String(agentId), sub(req)]);
  if (!rows[0]) throw new MarketError(404, 'Không tìm thấy agent.', 'AGENT_NOT_FOUND');
  return rows[0];
}
function rowsOut(row) { return data.licenseDto(row, {}); }

app.post('/api/licenses', wrap(async (req, res) => {
  if (!(await requireRole(req, res, 'brand'))) return;
  const agent = await sessionAgent(req, req.body.agentId);
  const out = await market.proposeLicense({ brandSub: sub(req), agent, input: req.body || {} });
  res.status(201).json({ license: Object.assign(rowsOut(out.license), { creator: out.creator.handle }) });
}));

for (const action of ['approve', 'reject', 'revoke']) {
  app.post('/api/licenses/:id/' + action, wrap(async (req, res) => {
    if (!(await requireRole(req, res, 'creator'))) return;
    const handle = (await db.query('SELECT handle FROM creator_profiles WHERE google_sub = $1', [sub(req)]))[0];
    const fn = { approve: market.approveLicense, reject: market.rejectLicense, revoke: market.revokeLicense }[action];
    const row = await fn(sub(req), req.params.id, req.body && req.body.reason);
    res.json({ license: Object.assign(rowsOut(row), { creator: handle ? handle.handle : '' }) });
  }));
}

const rawFile = express.raw({ type: () => true, limit: '4mb' });
function fileFrom(req) {
  return { mime: String(req.get('content-type') || '').split(';')[0].trim(), buffer: Buffer.isBuffer(req.body) ? req.body : null };
}
app.post('/api/ads', rawFile, wrap(async (req, res) => {
  if (!(await requireRole(req, res, 'brand'))) return;
  const agent = await sessionAgent(req, req.query.agentId);
  const row = await market.proposeAd({ brandSub: sub(req), agent, input: req.query, file: fileFrom(req) });
  res.status(201).json({ ad: data.adDto(row) });
}));

for (const action of ['approve', 'reject']) {
  app.post('/api/ads/:id/' + action, wrap(async (req, res) => {
    if (!(await requireRole(req, res, 'creator'))) return;
    const row = action === 'approve'
      ? await market.approveAd(sub(req), req.params.id)
      : await market.rejectAd(sub(req), req.params.id, req.body && req.body.reason);
    res.json({ ad: data.adDto(row) });
  }));
}
app.post('/api/ads/:id/settle', wrap(async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  res.json({ ad: data.adDto(await market.retrySettle(sub(req), req.params.id)) });
}));

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4' };
app.get('/api/ads/:id/file', wrap(async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  const rows = await db.query(
    `SELECT a.id, a.file_mime, encode(f.data, 'base64') AS data FROM ads a JOIN licenses l ON l.id = a.license_id JOIN ad_files f ON f.ad_id = a.id
     WHERE a.id = $1 AND (l.creator_sub = $2 OR l.brand_sub = $2)`, [req.params.id, sub(req)]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Không tìm thấy file.' });
  const buf = Buffer.from(rows[0].data, 'base64');
  res.set('Content-Type', rows[0].file_mime);
  res.set('Cache-Control', 'private, max-age=3600');
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Content-Disposition', (req.query.download ? 'attachment' : 'inline') + '; filename="' + rows[0].id + '.' + (EXT[rows[0].file_mime] || 'bin') + '"');
  res.send(buf);
}));

/* ------------------------------------------------------------- notifications */
app.post('/api/notifications/read', wrap(async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  const ids = Array.isArray(req.body.ids) ? req.body.ids.map(String).filter((x) => /^\d{1,18}$/.test(x)).slice(0, 100) : null;
  if (ids && ids.length) await db.query('UPDATE notifications SET read_at = NOW() WHERE google_sub = $1 AND id::text = ANY($2) AND read_at IS NULL', [sub(req), ids]);
  else await db.query('UPDATE notifications SET read_at = NOW() WHERE google_sub = $1 AND read_at IS NULL', [sub(req)]);
  res.status(204).end();
}));

/* -------------------------------------------------------------------- verify */
app.get('/api/verify/:hash', wrap(async (req, res) => {
  if (!requireDatabase(res)) return;
  const hash = String(req.params.hash || '').toLowerCase().replace(/^0x/, '');
  if (!/^[0-9a-f]{64}$/.test(hash)) return res.status(400).json({ error: 'Mã hash phải gồm 64 ký tự hex.' });
  const rows = await db.query(
    `SELECT a.id, a.caption, a.channel, a.format, a.settled_at, a.settle_tx, a.gross, a.status AS ad_status,
       l.id AS license_id, l.status AS license_status, l.purpose, l.category, l.channels, l.expires_at, l.revoked_at, l.decided_at,
       c.handle, c.display_name, c.avatar_data_url, c.kyc_status, b.name AS brand_name, b.industry
     FROM ads a JOIN licenses l ON l.id = a.license_id JOIN creator_profiles c ON c.google_sub = l.creator_sub JOIN brand_profiles b ON b.google_sub = l.brand_sub
     WHERE a.file_hash = $1`, [hash]
  );
  const r = rows[0];
  let onchain = null;
  if (chain.enabled) {
    const rc = await chain.receipt(hash).catch(() => null);
    if (rc && rc.settledAt) onchain = { settledAt: rc.settledAt, amount: rc.amount, matches: Boolean(r) && rc.licenseKey === chain.idKey(r.license_id) && rc.adKey === chain.idKey(r.id) };
  }
  if (!r || r.ad_status !== 'done') return res.json({ found: false, hash, onchain });
  res.json({
    found: true,
    hash,
    ad: { id: r.id, caption: r.caption, channel: r.channel, format: r.format, renderedAt: new Date(r.settled_at).getTime(), tx: r.settle_tx || '', amount: Number(r.gross) },
    license: {
      id: r.license_id, status: r.license_status, purpose: r.purpose, category: r.category, channels: r.channels,
      approvedAt: r.decided_at ? new Date(r.decided_at).getTime() : null,
      expiresAt: r.expires_at ? new Date(r.expires_at).getTime() : null, revokedAt: r.revoked_at ? new Date(r.revoked_at).getTime() : null
    },
    creator: { handle: r.handle, name: r.display_name, avatar: r.avatar_data_url || '', kycStatus: r.kyc_status },
    brand: { name: r.brand_name, category: r.industry },
    onchain,
    explorer: chain.explorer
  });
}));

/* ------------------------------------------------------------ abuse reports */
const reportHits = new Map();
app.post('/api/reports', wrap(async (req, res) => {
  if (!requireDatabase(res)) return;
  const ip = String(req.ip || '');
  const now = Date.now();
  const hits = (reportHits.get(ip) || []).filter((t) => now - t < 3600e3);
  if (hits.length >= 10) return res.status(429).json({ error: 'Bạn đã gửi nhiều báo cáo. Thử lại sau một giờ.' });
  const body = req.body || {};
  const email = String(body.email || '').trim();
  const link = String(body.link || '').trim();
  const description = String(body.description || '').trim();
  const hash = String(body.hash || '').toLowerCase().replace(/^0x/, '');
  const kinds = ['subject', 'viewer', 'legal'];
  const kind = kinds[Number(body.who)] || 'viewer';
  if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email)) return res.status(400).json({ error: 'Nhập email để chúng tôi phản hồi.' });
  if (link.length > 500 || description.length > 2000 || (hash && !/^[0-9a-f]{64}$/.test(hash))) return res.status(400).json({ error: 'Thông tin báo cáo không hợp lệ.' });
  hits.push(now);
  reportHits.set(ip, hits);
  const id = 'RP-' + crypto.randomBytes(4).toString('hex').toUpperCase();
  await db.query(
    'INSERT INTO abuse_reports (id, email, link, reporter_kind, description, file_hash, reporter_sub) VALUES ($1, $2, $3, $4, $5, $6, $7)',
    [id, email, link, kind, description, hash, req.session.user ? req.session.user.googleSub : null]
  );
  res.status(201).json({ id });
}));

/* ---------------------------------------------------------------- agent API */
async function agentAuth(req, res) {
  if (!requireDatabase(res)) return null;
  const header = String(req.get('authorization') || '');
  const key = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!/^lk_live_[A-Za-z0-9_-]{20,}$/.test(key)) { res.status(401).json({ error: 'Missing or invalid API key.' }); return null; }
  const rows = await db.query(
    'SELECT a.id, a.name, a.active, a.categories, a.channels, a.brand_google_sub FROM brand_agents a WHERE a.api_key_hash = $1', [hashKey(key)]
  );
  const agent = rows[0];
  if (!agent) { res.status(401).json({ error: 'Unknown API key.' }); return null; }
  if (!agent.active) { res.status(403).json({ error: 'This agent is paused.' }); return null; }
  db.query('UPDATE brand_agents SET updated_at = NOW() WHERE id = $1', [agent.id]).catch(() => {});
  return agent;
}
async function agentRefuse(agent, reason, res, status, message) {
  await market.audit(agent.brand_google_sub, 'agent.rejected', 'brand_agent', agent.id, { agentId: agent.id, reason });
  res.status(status).json({ error: message || reason });
}

app.get('/api/v1/creators', wrap(async (req, res) => {
  const agent = await agentAuth(req, res);
  if (!agent) return;
  const list = (await data.publicCreators()).filter((c) =>
    (!req.query.category || c.categories.includes(String(req.query.category))) &&
    (!req.query.channel || c.channels.includes(String(req.query.channel))) &&
    (!req.query.maxPrice || c.price <= Number(req.query.maxPrice)));
  res.json({ creators: list.map((c) => ({ handle: c.handle, name: c.name, country: c.country, price: c.price, categories: c.categories, channels: c.channels, maxRenders: c.maxRenders, maxDays: c.maxDays, note: c.note, approval: c.approval, avgHours: c.avgHours, hasWallet: c.hasWallet })) });
}));

app.get('/api/v1/creators/:handle', wrap(async (req, res) => {
  const agent = await agentAuth(req, res);
  if (!agent) return;
  const c = (await data.publicCreators()).find((x) => x.handle === String(req.params.handle).toLowerCase());
  if (!c) return res.status(404).json({ error: 'Creator not found.' });
  res.json({ creator: c });
}));

app.post('/api/v1/licenses', wrap(async (req, res) => {
  const agent = await agentAuth(req, res);
  if (!agent) return;
  const input = req.body || {};
  if (!agent.categories.includes(input.category)) return agentRefuse(agent, 'Ngành hàng ngoài phạm vi của agent', res, 403, 'Category is outside this agent\'s scope.');
  if (!Array.isArray(input.channels) || input.channels.some((c) => !agent.channels.includes(c))) return agentRefuse(agent, 'Kênh ngoài phạm vi của agent', res, 403, 'Channel is outside this agent\'s scope.');
  try {
    const out = await market.proposeLicense({ brandSub: agent.brand_google_sub, agent, input });
    res.status(201).json({ license: Object.assign(rowsOut(out.license), { creator: out.creator.handle }) });
  } catch (error) {
    if (error instanceof MarketError) return agentRefuse(agent, error.message, res, error.status, error.message);
    throw error;
  }
}));

app.get('/api/v1/licenses/:id', wrap(async (req, res) => {
  const agent = await agentAuth(req, res);
  if (!agent) return;
  const rows = await db.query(
    'SELECT l.*, c.handle FROM licenses l JOIN creator_profiles c ON c.google_sub = l.creator_sub WHERE l.id = $1 AND l.brand_sub = $2', [req.params.id, agent.brand_google_sub]
  );
  if (!rows[0]) return res.status(404).json({ error: 'License not found.' });
  const ads = await db.query('SELECT * FROM ads WHERE license_id = $1 ORDER BY created_at DESC', [req.params.id]);
  res.json({ license: Object.assign(rowsOut(rows[0]), { creator: rows[0].handle }), ads: ads.map(data.adDto) });
}));

app.post('/api/v1/ads', rawFile, wrap(async (req, res) => {
  const agent = await agentAuth(req, res);
  if (!agent) return;
  try {
    const row = await market.proposeAd({ brandSub: agent.brand_google_sub, agent, input: req.query, file: fileFrom(req) });
    res.status(201).json({ ad: data.adDto(row) });
  } catch (error) {
    if (error instanceof MarketError) return agentRefuse(agent, error.message, res, error.status, error.message);
    throw error;
  }
}));

app.get('/api/v1/ads/:id', wrap(async (req, res) => {
  const agent = await agentAuth(req, res);
  if (!agent) return;
  const rows = await db.query('SELECT a.* FROM ads a JOIN licenses l ON l.id = a.license_id WHERE a.id = $1 AND l.brand_sub = $2', [req.params.id, agent.brand_google_sub]);
  if (!rows[0]) return res.status(404).json({ error: 'Ad not found.' });
  res.json({ ad: data.adDto(rows[0]) });
}));

/* ---------------------------------------------------------- static and errors */
const staticDirectory = fs.existsSync(path.join(__dirname, 'public')) ? path.join(__dirname, 'public') : __dirname;
app.use(express.static(staticDirectory, { extensions: ['html'], dotfiles: 'ignore' }));

app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));
app.use((req, res) => {
  res.status(404);
  const page = path.join(staticDirectory, '404.html');
  if (req.accepts('html') && fs.existsSync(page)) return res.sendFile(page);
  res.type('text/plain').send('Not found');
});

app.use((error, req, res, _next) => {
  if (error instanceof MarketError) return res.status(error.status).json({ error: error.message, code: error.code });
  if (error && error.type === 'entity.too.large') return res.status(413).json({ error: 'File quá lớn (tối đa 3,5 MB).', code: 'FILE_TOO_LARGE' });
  console.error(error);
  if (req.path.startsWith('/api/')) return res.status(500).json({ error: 'Máy chủ gặp lỗi. Vui lòng thử lại.' });
  const page = path.join(staticDirectory, '500.html');
  res.status(500);
  if (fs.existsSync(page)) return res.sendFile(page);
  res.type('text/plain').send('Server error');
});

if (require.main === module) {
  app.listen(port, '0.0.0.0', () => {
    console.log(`Likeness is running at http://localhost:${port}`);
    if (!googleClientId) console.log('Add GOOGLE_CLIENT_ID to .env to enable Google sign-in.');
    if (!db) console.log('DATABASE_URL is missing; account data is not available.');
    console.log(chain.enabled ? `Escrow ${chain.escrow} on Arc Testnet (operator ${chain.operator}).` : 'Escrow is not configured (ESCROW_ADDRESS / OPERATOR_PRIVATE_KEY).');
  });
}

module.exports = app;
