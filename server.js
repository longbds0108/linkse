'use strict';

require('dotenv').config();

const crypto = require('node:crypto');
const path = require('node:path');
const express = require('express');
const session = require('express-session');
const { OAuth2Client } = require('google-auth-library');

const app = express();
const port = Number(process.env.PORT || 8000);
const googleClientId = process.env.GOOGLE_CLIENT_ID || '';
const isProduction = process.env.NODE_ENV === 'production';
const sessionSecret = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const googleClient = googleClientId ? new OAuth2Client(googleClientId) : null;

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
  res.json({ googleClientId });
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
