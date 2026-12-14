'use strict';

require('dotenv').config();

const crypto = require('node:crypto');
const path = require('node:path');
const express = require('express');
const session = require('express-session');
const { OAuth2Client } = require('google-auth-library');
const { initiateUserControlledWalletsClient } = require('@circle-fin/user-controlled-wallets');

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

if (isProduction && !process.env.SESSION_SECRET) {
  throw new Error('SESSION_SECRET must be set in production.');
}
if (!process.env.SESSION_SECRET) {
  console.warn('SESSION_SECRET is temporary for this local development run.');
}

app.disable('x-powered-by');
if (isProduction) app.set('trust proxy', 1);
app.use(express.json({ limit: '16kb' }));
app.use(session({
  name: 'likeness.sid',
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction,
    maxAge: 7 * 24 * 60 * 60 * 1000
  }
}));

app.get('/api/config', (_req, res) => {
  res.json({ googleClientId, circleAppId, circleEnabled: Boolean(circleAppId && circleApiKey) });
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
  const body = req.body || {};
  const userToken = body.userToken;
  const walletId = body.walletId;
  const destinationAddress = body.destinationAddress;
  const amount = typeof body.amount === 'string' ? body.amount : String(body.amount || '');
  if (typeof userToken !== 'string' || userToken.length > 8192 ||
      typeof walletId !== 'string' || walletId.length > 128 ||
      !/^0x[a-fA-F0-9]{40}$/.test(destinationAddress || '') ||
      !/^(?:0|[1-9]\d{0,5})(?:\.\d{1,6})?$/.test(amount) || Number(amount) <= 0 || Number(amount) > 10000) {
    return res.status(400).json({ error: 'Invalid Circle transfer details. Testnet transfer limit is 10,000 USDC.' });
  }

  try {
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

    const transferResult = await circleWalletClient.createTransaction({
      userToken,
      walletId,
      tokenId: usdc.token.id,
      destinationAddress,
      amounts: [amount],
      fee: { type: 'level', config: { feeLevel: 'MEDIUM' } },
      idempotencyKey: crypto.randomUUID()
    });
    return res.json({ challengeId: transferResult.data && transferResult.data.challengeId });
  } catch (_error) {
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
    return res.status(401).json({ error: 'Google sign-in could not be verified. Please try again.' });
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

app.use(express.static(path.join(__dirname), { extensions: ['html'] }));
app.listen(port, '0.0.0.0', () => {
  console.log(`Likeness is running at http://localhost:${port}`);
  if (!googleClientId) console.log('Add GOOGLE_CLIENT_ID to .env to enable Google sign-in.');
});
