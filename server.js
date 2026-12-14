'use strict';

require('dotenv').config();

const crypto = require('node:crypto');
const path = require('node:path');
const express = require('express');
const session = require('express-session');
const { OAuth2Client } = require('google-auth-library');
const { initiateUserControlledWalletsClient } = require('@circle-fin/user-controlled-wallets');
const { neon } = require('@neondatabase/serverless');

const app = express();
const port = Number(process.env.PORT || 8000);
const googleClientId = process.env.GOOGLE_CLIENT_ID || '';
const circleAppId = process.env.CIRCLE_APP_ID || '';
const circleApiKey = process.env.CIRCLE_API_KEY || '';
const circleApiBaseUrl = (process.env.CIRCLE_API_BASE_URL || 'https://api.circle.com').replace(/\/$/, '');
const circleBlockchain = process.env.CIRCLE_BLOCKCHAIN || 'ARC-TESTNET';
const circleAccountType = process.env.CIRCLE_ACCOUNT_TYPE || 'SCA';
const isProduction = process.env.NODE_ENV === 'production';
const sessionSecret = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const googleClient = googleClientId ? new OAuth2Client(googleClientId) : null;
const circleWalletClient = circleApiKey ? initiateUserControlledWalletsClient({ apiKey: circleApiKey }) : null;
const databaseUrl = process.env.DATABASE_URL || '';
const sql = databaseUrl ? neon(databaseUrl) : null;

if (isProduction && !process.env.SESSION_SECRET) {
  throw new Error('SESSION_SECRET must be set in production.');
}
if (isProduction && !databaseUrl) {
  throw new Error('DATABASE_URL must be set in production. Run npm run db:migrate before deploying.');
}
if (!process.env.SESSION_SECRET) {
  console.warn('SESSION_SECRET is temporary for this local development run.');
}

app.disable('x-powered-by');
if (isProduction) app.set('trust proxy', 1);
app.use(express.json({ limit: '128kb' }));

class NeonSessionStore extends session.Store {
  get(sid, callback) {
    sql.query('SELECT sess FROM auth_sessions WHERE sid = $1 AND expire > NOW()', [sid])
      .then((rows) => callback(null, rows[0] ? rows[0].sess : null))
      .catch(callback);
  }
  set(sid, value, callback) {
    const expires = value.cookie && value.cookie.expires
      ? new Date(value.cookie.expires)
      : new Date(Date.now() + (value.cookie && value.cookie.maxAge || 7 * 24 * 60 * 60 * 1000));
    sql.query(
      'INSERT INTO auth_sessions (sid, sess, expire) VALUES ($1, $2::jsonb, $3) ON CONFLICT (sid) DO UPDATE SET sess = EXCLUDED.sess, expire = EXCLUDED.expire',
      [sid, JSON.stringify(value), expires]
    ).then(() => callback && callback()).catch((error) => callback && callback(error));
  }
  touch(sid, value, callback) {
    const expires = value.cookie && value.cookie.expires
      ? new Date(value.cookie.expires)
      : new Date(Date.now() + (value.cookie && value.cookie.maxAge || 7 * 24 * 60 * 60 * 1000));
    sql.query('UPDATE auth_sessions SET expire = $2 WHERE sid = $1', [sid, expires])
      .then(() => callback && callback()).catch((error) => callback && callback(error));
  }
  destroy(sid, callback) {
    sql.query('DELETE FROM auth_sessions WHERE sid = $1', [sid])
      .then(() => callback && callback()).catch((error) => callback && callback(error));
  }
}

app.use(session({
  name: 'likeness.sid',
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  ...(sql ? { store: new NeonSessionStore() } : {}),
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction,
    maxAge: 7 * 24 * 60 * 60 * 1000
  }
}));

app.get('/api/config', (_req, res) => {
  res.json({ googleClientId, circleAppId, circleEnabled: Boolean(circleAppId && circleApiKey), databaseEnabled: Boolean(sql) });
});

app.get('/api/bootstrap.js', async (req, res) => {
  res.type('application/javascript');
  res.set('Cache-Control', 'private, no-store, max-age=0');
  res.set('Vary', 'Cookie');
  if (!sql) {
    return res.send('window.LIKENESS_BOOTSTRAP=' + JSON.stringify({ databaseEnabled: false, authenticated: Boolean(req.session.user) }).replace(/</g, '\\u003c') + ';');
  }
  try {
    if (!req.session.user) {
      const rows = await sql.query('SELECT handle, display_name, country, bio, avatar_data_url, kyc_status, terms, created_at FROM creator_profiles WHERE is_public = TRUE ORDER BY created_at DESC LIMIT 500');
      const creators = rows.map((row) => {
        const terms = row.terms || {};
        return {
          handle: row.handle,
          name: row.display_name,
          country: row.country,
          bio: row.bio,
          avatar: row.avatar_data_url || '',
          kycStatus: row.kyc_status,
          price: Number(terms.price || 0),
          categories: Array.isArray(terms.categories) ? terms.categories : [],
          channels: Array.isArray(terms.channels) ? terms.channels : [],
          maxRenders: Number(terms.maxRenders || 0),
          maxDays: Number(terms.maxDays || 0),
          note: terms.note || '',
          approval: 0, avgHours: 0, completed: 0, brands: 0,
          termsVersion: Number(terms.termsVersion || 1), since: row.created_at ? new Date(row.created_at).getTime() : Date.now()
        };
      });
      return res.send('window.LIKENESS_BOOTSTRAP=' + JSON.stringify({ databaseEnabled: true, authenticated: false, publicCreators: creators }).replace(/</g, '\\u003c') + ';');
    }
    const sub = req.session.user.googleSub;
    const [roles, creatorRows, brandRows, agentRows, publicCreatorRows] = await Promise.all([
      sql.query('SELECT role FROM account_roles WHERE google_sub = $1', [sub]),
      sql.query('SELECT handle, display_name, country, bio, avatar_data_url, kyc_status, terms FROM creator_profiles WHERE google_sub = $1', [sub]),
      sql.query('SELECT name, industry, website, circle_wallet_id, circle_wallet_address, circle_blockchain FROM brand_profiles WHERE google_sub = $1', [sub]),
      sql.query('SELECT id, name, active, spending_limit, used_amount, reserved_amount, categories, channels, api_key_tail, created_at, updated_at FROM brand_agents WHERE brand_google_sub = $1 ORDER BY created_at DESC', [sub]),
      sql.query('SELECT handle, display_name, country, bio, avatar_data_url, kyc_status, terms, created_at FROM creator_profiles WHERE is_public = TRUE ORDER BY created_at DESC LIMIT 500')
    ]);
    const toCreator = (row) => {
      const terms = row.terms || {};
      return {
        handle: row.handle,
        name: row.display_name,
        country: row.country,
        bio: row.bio,
        avatar: row.avatar_data_url || '',
        kycStatus: row.kyc_status || 'not_started',
        price: Number(terms.price || 0),
        categories: Array.isArray(terms.categories) ? terms.categories : [],
        channels: Array.isArray(terms.channels) ? terms.channels : [],
        maxRenders: Number(terms.maxRenders || 0),
        maxDays: Number(terms.maxDays || 0),
        note: terms.note || '',
        approval: 0,
        avgHours: 0,
        completed: 0,
        brands: 0,
        termsVersion: Number(terms.termsVersion || 1),
        since: row.created_at ? new Date(row.created_at).getTime() : Date.now()
      };
    };
    const creator = creatorRows[0] ? toCreator(creatorRows[0]) : null;
    const brand = brandRows[0] ? {
      name: brandRows[0].name,
      industry: brandRows[0].industry,
      website: brandRows[0].website,
      circleWallet: brandRows[0].circle_wallet_id ? {
        id: brandRows[0].circle_wallet_id,
        address: brandRows[0].circle_wallet_address,
        blockchain: brandRows[0].circle_blockchain
      } : null
    } : null;
    const payload = {
      databaseEnabled: true,
      authenticated: true,
      user: req.session.user,
      role: roles[0] && roles[0].role || null,
      creatorProfile: creatorRows[0] ? {
        handle: creatorRows[0].handle,
        displayName: creatorRows[0].display_name,
        country: creatorRows[0].country,
        bio: creatorRows[0].bio,
        avatar: creatorRows[0].avatar_data_url || '',
        kycStatus: creatorRows[0].kyc_status,
        terms: creatorRows[0].terms || {}
      } : null,
      brandProfile: brand,
      publicCreators: publicCreatorRows.map(toCreator),
      agents: agentRows.map(agentDto)
    };
    return res.send('window.LIKENESS_BOOTSTRAP=' + JSON.stringify(payload).replace(/</g, '\\u003c') + ';');
  } catch (_error) {
    res.status(503);
    return res.send('window.LIKENESS_BOOTSTRAP=' + JSON.stringify({ databaseEnabled: true, authenticated: true, error: 'Could not load account data.' }) + ';');
  }
});

function requireDatabase(res) {
  if (sql) return true;
  res.status(503).json({ error: 'Database is not configured. Set DATABASE_URL and run npm run db:migrate.' });
  return false;
}

async function recordAudit(googleSub, eventType, entityType, entityId, metadata) {
  if (!sql) return;
  await sql.query(
    'INSERT INTO audit_events (google_sub, event_type, entity_type, entity_id, metadata) VALUES ($1, $2, $3, $4, $5::jsonb)',
    [googleSub, eventType, entityType, String(entityId), JSON.stringify(metadata || {})]
  );
}

app.get('/api/account', async (req, res) => {
  if (!requireSignedIn(req, res)) return;
  if (!sql) return res.json({ user: req.session.user, role: null, creatorProfile: null, brandProfile: null });
  try {
    const [roles, creators, brands] = await Promise.all([
      sql.query('SELECT role FROM account_roles WHERE google_sub = $1', [req.session.user.googleSub]),
      sql.query('SELECT handle, display_name AS "displayName", country, bio, avatar_data_url AS "avatar", avatar_blob_path AS "avatarBlobPath", kyc_status AS "kycStatus", terms FROM creator_profiles WHERE google_sub = $1', [req.session.user.googleSub]),
      sql.query('SELECT name, industry, website, circle_wallet_id AS "circleWalletId", circle_wallet_address AS "circleWalletAddress", circle_blockchain AS "circleBlockchain" FROM brand_profiles WHERE google_sub = $1', [req.session.user.googleSub])
    ]);
    return res.json({ user: req.session.user, role: roles[0] && roles[0].role || null, creatorProfile: creators[0] || null, brandProfile: brands[0] || null });
  } catch (_error) {
    return res.status(503).json({ error: 'Database is not ready. Run npm run db:migrate.' });
  }
});

app.put('/api/account/role', async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  const role = req.body && req.body.role;
  if (role !== 'creator' && role !== 'brand') return res.status(400).json({ error: 'Choose creator or brand.' });
  try {
    await sql.query(
      'INSERT INTO account_roles (google_sub, role) VALUES ($1, $2) ON CONFLICT (google_sub) DO UPDATE SET role = EXCLUDED.role, updated_at = NOW()',
      [req.session.user.googleSub, role]
    );
    await recordAudit(req.session.user.googleSub, 'role.selected', 'account', req.session.user.googleSub, { role });
    return res.json({ role });
  } catch (_error) {
    return res.status(503).json({ error: 'Could not save account role. Check the database migration.' });
  }
});

app.put('/api/profile/creator', async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  const body = req.body || {};
  const handle = typeof body.handle === 'string' ? body.handle.trim().toLowerCase() : '';
  const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
  const country = typeof body.country === 'string' ? body.country.toUpperCase() : '';
  const bio = typeof body.bio === 'string' ? body.bio.trim() : '';
  const avatar = typeof body.avatar === 'string' ? body.avatar : '';
  const terms = body.terms && typeof body.terms === 'object' && !Array.isArray(body.terms) ? body.terms : {};
  if (!/^[a-z0-9-]{3,24}$/.test(handle) || displayName.length < 2 || displayName.length > 40 || !/^[A-Z]{2}$/.test(country) || bio.length > 160 ||
      (avatar && (avatar.length > 80000 || !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(avatar)))) {
    return res.status(400).json({ error: 'Creator profile fields are invalid.' });
  }
  try {
    const rows = await sql.query(
      'INSERT INTO creator_profiles (google_sub, handle, display_name, country, bio, avatar_data_url, terms) VALUES ($1, $2, $3, $4, $5, NULLIF($6, \'\'), $7::jsonb) ON CONFLICT (google_sub) DO UPDATE SET handle = EXCLUDED.handle, display_name = EXCLUDED.display_name, country = EXCLUDED.country, bio = EXCLUDED.bio, avatar_data_url = COALESCE(EXCLUDED.avatar_data_url, creator_profiles.avatar_data_url), terms = EXCLUDED.terms, updated_at = NOW() RETURNING handle, display_name AS "displayName", country, bio, avatar_data_url AS avatar, kyc_status AS "kycStatus", terms',
      [req.session.user.googleSub, handle, displayName, country, bio, avatar, JSON.stringify(terms)]
    );
    await recordAudit(req.session.user.googleSub, 'profile.saved', 'creator_profile', handle, {});
    return res.json({ profile: rows[0] });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'This creator profile URL is already taken.' });
    return res.status(503).json({ error: 'Could not save creator profile.' });
  }
});

app.put('/api/profile/brand', async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  const body = req.body || {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const industry = typeof body.industry === 'string' ? body.industry.trim() : '';
  const website = typeof body.website === 'string' ? body.website.trim() : '';
  const wallet = body.circleWallet && typeof body.circleWallet === 'object' ? body.circleWallet : {};
  if (name.length < 2 || name.length > 120 || !/^[a-z0-9_-]{2,40}$/i.test(industry) || (website && !/^https:\/\//i.test(website)) ||
      typeof wallet.id !== 'string' || wallet.id.length > 128 || !/^0x[a-fA-F0-9]{40}$/.test(wallet.address || '') || wallet.blockchain !== circleBlockchain) {
    return res.status(400).json({ error: 'Brand profile or Circle wallet details are invalid.' });
  }
  try {
    const rows = await sql.query(
      'INSERT INTO brand_profiles (google_sub, name, industry, website, circle_wallet_id, circle_wallet_address, circle_blockchain) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (google_sub) DO UPDATE SET name = EXCLUDED.name, industry = EXCLUDED.industry, website = EXCLUDED.website, circle_wallet_id = EXCLUDED.circle_wallet_id, circle_wallet_address = EXCLUDED.circle_wallet_address, circle_blockchain = EXCLUDED.circle_blockchain, updated_at = NOW() RETURNING name, industry, website, circle_wallet_id AS "circleWalletId", circle_wallet_address AS "circleWalletAddress", circle_blockchain AS "circleBlockchain"',
      [req.session.user.googleSub, name, industry, website, wallet.id, wallet.address, wallet.blockchain]
    );
    await recordAudit(req.session.user.googleSub, 'profile.saved', 'brand_profile', req.session.user.googleSub, { walletId: wallet.id });
    return res.json({ profile: rows[0] });
  } catch (_error) {
    return res.status(503).json({ error: 'Could not save brand profile.' });
  }
});

function agentDto(row) {
  return {
    id: row.id,
    name: row.name,
    active: row.active,
    limit: Number(row.spending_limit),
    used: Number(row.used_amount) + Number(row.reserved_amount || 0),
    categories: row.categories || [],
    channels: row.channels || [],
    lastActive: row.updated_at ? new Date(row.updated_at).getTime() : Date.now(),
    keyTail: row.api_key_tail,
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    log: []
  };
}

app.get('/api/brand/agents', async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  try {
    const rows = await sql.query(
      'SELECT id, name, active, spending_limit, used_amount, reserved_amount, categories, channels, api_key_tail, created_at, updated_at FROM brand_agents WHERE brand_google_sub = $1 ORDER BY created_at DESC',
      [req.session.user.googleSub]
    );
    return res.json({ agents: rows.map(agentDto) });
  } catch (_error) {
    return res.status(503).json({ error: 'Could not load agents.' });
  }
});

app.post('/api/brand/agents', async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  const body = req.body || {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const limit = Number(body.limit);
  const categories = Array.isArray(body.categories) ? body.categories : [];
  const channels = Array.isArray(body.channels) ? body.channels : [];
  const validCategories = new Set(['fashion', 'beauty', 'beverage', 'tech', 'travel', 'sports', 'education', 'finance', 'food', 'home']);
  const validChannels = new Set(['social', 'web', 'ooh', 'tv']);
  if (name.length < 3 || name.length > 40 || !Number.isFinite(limit) || limit < 50 || limit > 1000000 ||
      !categories.length || categories.some((item) => !validCategories.has(item)) ||
      !channels.length || channels.some((item) => !validChannels.has(item))) {
    return res.status(400).json({ error: 'Agent name, spending limit, categories, or channels are invalid.' });
  }
  try {
    const apiKey = 'lk_live_' + crypto.randomBytes(32).toString('base64url');
    const rows = await sql.query(
      'INSERT INTO brand_agents (brand_google_sub, name, spending_limit, categories, channels, api_key_hash, api_key_tail) SELECT $1, $2, $3, $4, $5, $6, $7 WHERE EXISTS (SELECT 1 FROM brand_profiles WHERE google_sub = $1) RETURNING id, name, active, spending_limit, used_amount, reserved_amount, categories, channels, api_key_tail, created_at, updated_at',
      [req.session.user.googleSub, name, limit, categories, channels, crypto.createHash('sha256').update(apiKey).digest('hex'), apiKey.slice(-4)]
    );
    if (!rows[0]) return res.status(409).json({ error: 'Create your brand profile first.' });
    await recordAudit(req.session.user.googleSub, 'agent.created', 'brand_agent', rows[0].id, {});
    return res.status(201).json({ agent: agentDto(rows[0]), apiKey });
  } catch (_error) {
    return res.status(503).json({ error: 'Could not create agent.' });
  }
});

app.patch('/api/brand/agents/:id', async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  const body = req.body || {};
  const active = typeof body.active === 'boolean' ? body.active : null;
  const limit = body.limit == null ? null : Number(body.limit);
  if (active === null && (limit === null || !Number.isFinite(limit) || limit < 50 || limit > 1000000)) {
    return res.status(400).json({ error: 'Provide a valid active flag or spending limit.' });
  }
  try {
    const rows = await sql.query(
      'UPDATE brand_agents SET active = COALESCE($3, active), spending_limit = COALESCE($4, spending_limit), updated_at = NOW() WHERE id = $1 AND brand_google_sub = $2 AND ($4 IS NULL OR $4 >= used_amount + reserved_amount) RETURNING id, name, active, spending_limit, used_amount, reserved_amount, categories, channels, api_key_tail, created_at, updated_at',
      [req.params.id, req.session.user.googleSub, active, limit]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Agent not found or limit is below used amount.' });
    return res.json({ agent: agentDto(rows[0]) });
  } catch (_error) {
    return res.status(503).json({ error: 'Could not update agent.' });
  }
});

app.post('/api/brand/agents/:id/rotate-key', async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  const apiKey = 'lk_live_' + crypto.randomBytes(32).toString('base64url');
  try {
    const rows = await sql.query(
      'UPDATE brand_agents SET api_key_hash = $3, api_key_tail = $4, updated_at = NOW() WHERE id = $1 AND brand_google_sub = $2 RETURNING id',
      [req.params.id, req.session.user.googleSub, crypto.createHash('sha256').update(apiKey).digest('hex'), apiKey.slice(-4)]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Agent not found.' });
    return res.json({ apiKey, keyTail: apiKey.slice(-4) });
  } catch (_error) {
    return res.status(503).json({ error: 'Could not rotate agent API key.' });
  }
});

app.delete('/api/brand/agents/:id', async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  try {
    const rows = await sql.query('DELETE FROM brand_agents WHERE id = $1 AND brand_google_sub = $2 RETURNING id', [req.params.id, req.session.user.googleSub]);
    if (!rows[0]) return res.status(404).json({ error: 'Agent not found.' });
    return res.status(204).end();
  } catch (_error) {
    return res.status(503).json({ error: 'Could not delete agent.' });
  }
});

function proposalDto(row) {
  return {
    id: row.id,
    agentId: row.agent_id,
    agentName: row.agent_name,
    purpose: row.purpose,
    amount: String(row.amount),
    destinationAddress: row.destination_address,
    status: row.status,
    blockchain: row.blockchain,
    txHash: row.transaction_hash || '',
    error: row.error_message || '',
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now()
  };
}

app.get('/api/brand/proposals', async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  try {
    const rows = await sql.query(
      'SELECT id, agent_id, agent_name, purpose, amount, destination_address, status, blockchain, transaction_hash, error_message, created_at FROM transaction_proposals WHERE brand_google_sub = $1 ORDER BY created_at DESC LIMIT 100',
      [req.session.user.googleSub]
    );
    return res.json({ proposals: rows.map(proposalDto) });
  } catch (_error) {
    return res.status(503).json({ error: 'Could not load brand proposals.' });
  }
});

app.post('/api/brand/proposals', async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  const body = req.body || {};
  const agentId = body.agentId;
  const purpose = typeof body.purpose === 'string' ? body.purpose.trim() : '';
  const amount = typeof body.amount === 'string' ? body.amount : String(body.amount || '');
  const destinationAddress = body.destinationAddress;
  if (typeof agentId !== 'string' || !/^[0-9a-f-]{36}$/i.test(agentId) || purpose.length < 3 || purpose.length > 200 ||
      !/^(?:0|[1-9]\d{0,5})(?:\.\d{1,6})?$/.test(amount) || Number(amount) <= 0 || Number(amount) > 10000 ||
      !/^0x[a-fA-F0-9]{40}$/.test(destinationAddress || '')) {
    return res.status(400).json({ error: 'Proposal details are invalid.' });
  }
  try {
    const rows = await sql.query(
      'WITH reserved AS (UPDATE brand_agents a SET reserved_amount = a.reserved_amount + $4, updated_at = NOW() WHERE a.id = $2 AND a.brand_google_sub = $1 AND a.active AND a.used_amount + a.reserved_amount + $4 <= a.spending_limit AND EXISTS (SELECT 1 FROM brand_profiles WHERE google_sub = $1) RETURNING a.id, a.name) INSERT INTO transaction_proposals (brand_google_sub, agent_id, agent_name, purpose, amount, destination_address, blockchain) SELECT $1, reserved.id, reserved.name, $3, $4, $5, $6 FROM reserved RETURNING id, agent_id, agent_name, purpose, amount, destination_address, status, blockchain, transaction_hash, error_message, created_at',
      [req.session.user.googleSub, agentId, purpose, amount, destinationAddress, circleBlockchain]
    );
    if (!rows[0]) return res.status(409).json({ error: 'Agent is inactive, missing, or over its remaining spending limit; check the brand profile too.' });
    await recordAudit(req.session.user.googleSub, 'transaction.proposed', 'transaction_proposal', rows[0].id, { amount, blockchain: circleBlockchain });
    return res.status(201).json({ proposal: proposalDto(rows[0]) });
  } catch (_error) {
    return res.status(503).json({ error: 'Could not save the transaction proposal.' });
  }
});

app.post('/api/brand/proposals/:id/complete', async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  const txHash = req.body && req.body.txHash;
  if (typeof txHash !== 'string' || (txHash && !/^0x[a-fA-F0-9]{64}$/.test(txHash))) {
    return res.status(400).json({ error: 'Invalid transaction hash.' });
  }
  try {
    const rows = await sql.query(
      "WITH updated AS (UPDATE transaction_proposals SET status = 'submitted', transaction_hash = $3, error_message = NULL, updated_at = NOW() WHERE id = $1 AND brand_google_sub = $2 AND status = 'authorizing' RETURNING id, agent_id, amount), consumed AS (UPDATE brand_agents a SET reserved_amount = GREATEST(0, a.reserved_amount - u.amount), used_amount = a.used_amount + u.amount, updated_at = NOW() FROM updated u WHERE a.id = u.agent_id RETURNING a.id) SELECT id FROM updated",
      [req.params.id, req.session.user.googleSub, txHash || null]
    );
    if (!rows[0]) return res.status(409).json({ error: 'Proposal is not awaiting Circle confirmation.' });
    await recordAudit(req.session.user.googleSub, 'transaction.submitted', 'transaction_proposal', req.params.id, { txHash: txHash || null });
    return res.json({ ok: true });
  } catch (_error) {
    return res.status(503).json({ error: 'Could not update transaction status.' });
  }
});

app.post('/api/brand/proposals/:id/failed', async (req, res) => {
  if (!requireSignedIn(req, res) || !requireDatabase(res)) return;
  const message = typeof (req.body && req.body.error) === 'string' ? req.body.error.slice(0, 500) : 'Circle transaction was not completed.';
  try {
    await sql.query(
      "WITH failed AS (UPDATE transaction_proposals SET status = 'failed', error_message = $3, updated_at = NOW() WHERE id = $1 AND brand_google_sub = $2 AND status IN ('pending', 'authorizing') RETURNING agent_id, amount) UPDATE brand_agents a SET reserved_amount = GREATEST(0, a.reserved_amount - failed.amount), updated_at = NOW() FROM failed WHERE a.id = failed.agent_id",
      [req.params.id, req.session.user.googleSub, message]
    );
    return res.json({ ok: true });
  } catch (_error) {
    return res.status(503).json({ error: 'Could not update transaction status.' });
  }
});

function circleReady(res) {
  if (circleApiKey && circleAppId) return true;
  res.status(503).json({ error: 'Circle Wallets is not configured on this server.' });
  return false;
}

function requireSignedIn(req, res) {
  if (req.session.user) return true;
  res.status(401).json({ error: 'Sign in with Google before creating a Circle wallet.' });
  return false;
}

async function circleRequest(endpoint, options) {
  const response = await fetch(circleApiBaseUrl + endpoint, {
    ...options,
    headers: {
      Authorization: 'Bearer ' + circleApiKey,
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(options && options.headers ? options.headers : {})
    }
  });
  const body = await response.json().catch(() => ({}));
  return { response, body };
}

function sendCircleError(res, response, body) {
  return res.status(response.status).json({
    error: body.message || body.error || 'Circle wallet request failed.',
    code: body.code
  });
}

app.post('/api/circle/device-token', async (req, res) => {
  if (!requireSignedIn(req, res) || !circleReady(res)) return;
  const deviceId = req.body && req.body.deviceId;
  if (typeof deviceId !== 'string' || !deviceId || deviceId.length > 512) {
    return res.status(400).json({ error: 'A valid Circle device ID is required.' });
  }
  try {
    const { response, body } = await circleRequest('/v1/w3s/users/social/token', {
      method: 'POST',
      body: JSON.stringify({ idempotencyKey: crypto.randomUUID(), deviceId })
    });
    if (!response.ok) return sendCircleError(res, response, body);
    return res.json(body.data || {});
  } catch (_error) {
    return res.status(502).json({ error: 'Could not reach Circle Wallets.' });
  }
});

app.post('/api/circle/initialize', async (req, res) => {
  if (!requireSignedIn(req, res) || !circleReady(res)) return;
  const userToken = req.body && req.body.userToken;
  if (typeof userToken !== 'string' || !userToken || userToken.length > 8192) {
    return res.status(400).json({ error: 'A valid Circle user token is required.' });
  }
  try {
    const { response, body } = await circleRequest('/v1/w3s/user/initialize', {
      method: 'POST',
      headers: { 'X-User-Token': userToken },
      body: JSON.stringify({
        idempotencyKey: crypto.randomUUID(),
        accountType: circleAccountType,
        blockchains: [circleBlockchain]
      })
    });
    if (!response.ok) return sendCircleError(res, response, body);
    return res.json(body.data || {});
  } catch (_error) {
    return res.status(502).json({ error: 'Could not reach Circle Wallets.' });
  }
});

app.post('/api/circle/wallets', async (req, res) => {
  if (!requireSignedIn(req, res) || !circleReady(res)) return;
  const userToken = req.body && req.body.userToken;
  if (typeof userToken !== 'string' || !userToken || userToken.length > 8192) {
    return res.status(400).json({ error: 'A valid Circle user token is required.' });
  }
  try {
    const { response, body } = await circleRequest('/v1/w3s/wallets', {
      method: 'GET',
      headers: { 'X-User-Token': userToken }
    });
    if (!response.ok) return sendCircleError(res, response, body);
    return res.json(body.data || {});
  } catch (_error) {
    return res.status(502).json({ error: 'Could not reach Circle Wallets.' });
  }
});

app.post('/api/circle/transfer-challenge', async (req, res) => {
  if (!requireSignedIn(req, res) || !circleReady(res)) return;
  if (!requireDatabase(res)) return;
  const body = req.body || {};
  const userToken = body.userToken;
  const walletId = body.walletId;
  const proposalId = body.proposalId;
  if (typeof userToken !== 'string' || userToken.length > 8192 ||
      typeof walletId !== 'string' || walletId.length > 128 ||
      typeof proposalId !== 'string' || proposalId.length > 64) {
    return res.status(400).json({ error: 'A Circle user token, wallet, and saved proposal are required.' });
  }

  try {
    const proposalRows = await sql.query(
      "SELECT p.id, p.agent_id, p.status, p.amount, p.destination_address, p.blockchain, b.circle_wallet_id FROM transaction_proposals p JOIN brand_profiles b ON b.google_sub = p.brand_google_sub WHERE p.id = $1 AND p.brand_google_sub = $2 AND p.status IN ('pending', 'failed')",
      [proposalId, req.session.user.googleSub]
    );
    const proposal = proposalRows[0];
    if (!proposal) return res.status(404).json({ error: 'Proposal was not found or has already been submitted.' });
    if (proposal.circle_wallet_id !== walletId) return res.status(403).json({ error: 'This is not the Circle wallet linked to this brand.' });
    const amount = String(proposal.amount);
    const destinationAddress = proposal.destination_address;
    if (!/^0x[a-fA-F0-9]{40}$/.test(destinationAddress) || Number(amount) <= 0 || Number(amount) > 10000 || proposal.blockchain !== circleBlockchain) {
      return res.status(400).json({ error: 'The saved proposal is invalid for this configured test network.' });
    }

    const walletsResult = await circleRequest('/v1/w3s/wallets?pageSize=100', {
      method: 'GET', headers: { 'X-User-Token': userToken }
    });
    if (!walletsResult.response.ok) return sendCircleError(res, walletsResult.response, walletsResult.body);
    const wallets = walletsResult.body.data && walletsResult.body.data.wallets || [];
    const wallet = wallets.find((item) => item.id === walletId && item.blockchain === circleBlockchain);
    if (!wallet) return res.status(403).json({ error: 'The Circle wallet is not available to this signed-in user on the configured test network.' });

    const balanceResult = await circleRequest('/v1/w3s/wallets/' + encodeURIComponent(walletId) + '/balances', {
      method: 'GET', headers: { 'X-User-Token': userToken }
    });
    if (!balanceResult.response.ok) return sendCircleError(res, balanceResult.response, balanceResult.body);
    const tokenBalances = balanceResult.body.data && balanceResult.body.data.tokenBalances || [];
    const usdc = tokenBalances.find((item) => {
      const symbol = item.token && item.token.symbol || '';
      const name = item.token && item.token.name || '';
      return symbol === 'USDC' || name === 'USD Coin';
    });
    if (!usdc || !usdc.token || !usdc.token.id) return res.status(400).json({ error: 'No USDC balance is available in this Circle wallet.' });
    if (Number(amount) > Number(usdc.amount || 0)) return res.status(400).json({ error: 'The Circle wallet does not have enough USDC for this proposal.' });

    const authorizationRows = proposal.status === 'failed'
      ? await sql.query(
        "WITH reserved AS (UPDATE brand_agents a SET reserved_amount = a.reserved_amount + $3, updated_at = NOW() FROM transaction_proposals p WHERE p.id = $1 AND p.brand_google_sub = $2 AND p.status = 'failed' AND a.id = p.agent_id AND a.brand_google_sub = $2 AND a.active AND a.used_amount + a.reserved_amount + p.amount <= a.spending_limit RETURNING a.id), updated AS (UPDATE transaction_proposals p SET status = 'authorizing', error_message = NULL, updated_at = NOW() FROM reserved WHERE p.id = $1 AND p.brand_google_sub = $2 AND p.status = 'failed' RETURNING p.id) SELECT id FROM updated",
        [proposalId, req.session.user.googleSub, amount]
      )
      : await sql.query(
        "UPDATE transaction_proposals SET status = 'authorizing', error_message = NULL, updated_at = NOW() WHERE id = $1 AND brand_google_sub = $2 AND status = 'pending' RETURNING id",
        [proposalId, req.session.user.googleSub]
      );
    if (!authorizationRows[0]) return res.status(409).json({ error: 'Proposal is already being confirmed or the agent has insufficient remaining budget.' });

    const transferResult = await circleWalletClient.createTransaction({
      userToken,
      walletId,
      tokenId: usdc.token.id,
      destinationAddress,
      amounts: [amount],
      fee: { type: 'level', config: { feeLevel: 'MEDIUM' } },
      idempotencyKey: crypto.randomUUID()
    });
    const challengeId = transferResult.data && transferResult.data.challengeId;
    if (!challengeId) throw new Error('Circle did not return a transaction challenge.');
    await sql.query(
      "UPDATE transaction_proposals SET circle_challenge_id = $3, updated_at = NOW() WHERE id = $1 AND brand_google_sub = $2 AND status = 'authorizing'",
      [proposalId, req.session.user.googleSub, challengeId]
    );
    return res.json({ challengeId });
  } catch (_error) {
    await sql.query(
      "WITH failed AS (UPDATE transaction_proposals SET status = 'failed', error_message = 'Circle authorization could not be started.', updated_at = NOW() WHERE id = $1 AND brand_google_sub = $2 AND status = 'authorizing' RETURNING agent_id, amount) UPDATE brand_agents a SET reserved_amount = GREATEST(0, a.reserved_amount - failed.amount), updated_at = NOW() FROM failed WHERE a.id = failed.agent_id",
      [req.body && req.body.proposalId, req.session.user.googleSub]
    ).catch(() => {});
    return res.status(502).json({ error: 'Could not reach Circle Wallets.' });
  }
});

app.post('/api/auth/google', async (req, res) => {
  if (!googleClient || !googleClientId) {
    return res.status(503).json({ error: 'Google sign-in is not configured on this server.' });
  }

  const credential = req.body && req.body.credential;
  if (typeof credential !== 'string' || credential.length > 12000) {
    return res.status(400).json({ error: 'A valid Google credential is required.' });
  }

  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: googleClientId
    });
    const payload = ticket.getPayload();
    if (!payload || !payload.sub || !payload.email || payload.email_verified !== true) {
      return res.status(401).json({ error: 'Google did not return a verified account.' });
    }

    if (sql) {
      await sql.query(
        'INSERT INTO app_users (google_sub, email, display_name, google_avatar_url) VALUES ($1, $2, $3, $4) ON CONFLICT (google_sub) DO UPDATE SET email = EXCLUDED.email, display_name = EXCLUDED.display_name, google_avatar_url = EXCLUDED.google_avatar_url, updated_at = NOW()',
        [payload.sub, payload.email, payload.name || '', payload.picture || '']
      );
    }

    req.session.regenerate((error) => {
      if (error) return res.status(500).json({ error: 'Could not create a sign-in session.' });
      req.session.user = {
        googleSub: payload.sub,
        email: payload.email,
        name: payload.name || '',
        picture: payload.picture || ''
      };
      req.session.save((saveError) => {
        if (saveError) return res.status(500).json({ error: 'Could not save the sign-in session.' });
        return res.json({ user: req.session.user });
      });
    });
  } catch (_error) {
    return res.status(sql ? 503 : 401).json({ error: sql ? 'Database sign-in setup failed. Check DATABASE_URL and run npm run db:migrate.' : 'Google sign-in could not be verified. Please try again.' });
  }
});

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

const staticDirectory = require('node:fs').existsSync(path.join(__dirname, 'public'))
  ? path.join(__dirname, 'public')
  : __dirname;
app.use(express.static(staticDirectory, { extensions: ['html'] }));

if (require.main === module) {
  app.listen(port, '0.0.0.0', () => {
    console.log(`Likeness is running at http://localhost:${port}`);
    if (!googleClientId) console.log('Add GOOGLE_CLIENT_ID to .env to enable Google sign-in.');
    if (!sql) console.log('DATABASE_URL is missing; only local demo sessions are available.');
  });
}

module.exports = app;
