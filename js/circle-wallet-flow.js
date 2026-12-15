/*
 * Circle User-Controlled Wallets: one flow for every money action.
 *   link     — create (or find) the user's Arc wallet; the server reads it from Circle and stores it
 *   deposit  — brand: approve USDC (when needed) then deposit into the escrow contract
 *   withdraw — brand: withdraw free balance from the escrow back to the Circle wallet
 *   payout   — creator: send USDC from the Circle wallet to another address
 * The server builds every challenge and checks the result on Arc; the browser only approves in Circle.
 * Google sign-in for Circle redirects to the site root (index.html), which finishes the flow and
 * returns to the page that started it. A Circle token is kept for this tab only, for 50 minutes.
 */
(function () {
  'use strict';

  var FLOW_KEY = 'likeness-circle-flow';
  var SESSION_KEY = 'likeness-circle-session';
  var RESULT_KEY = 'likeness-circle-result';
  var TOKEN_TTL = 50 * 60e3;
  var configPromise;
  var sdk;

  function parse(v) { try { return JSON.parse(v || 'null'); } catch (_e) { return null; } }
  function readFlow() { try { return parse(sessionStorage.getItem(FLOW_KEY)); } catch (_e) { return null; } }
  function writeFlow(f) { try { sessionStorage.setItem(FLOW_KEY, JSON.stringify(f)); } catch (_e) {} }
  function clearFlow() { try { sessionStorage.removeItem(FLOW_KEY); } catch (_e) {} }
  function readSession(sub) {
    var s; try { s = parse(sessionStorage.getItem(SESSION_KEY)); } catch (_e) { s = null; }
    if (!s || s.sub !== sub || Date.now() - s.at > TOKEN_TTL) return null;
    return s;
  }
  function writeSession(sub, userToken, encryptionKey) {
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({ sub: sub, userToken: userToken, encryptionKey: encryptionKey, at: Date.now() })); } catch (_e) {}
  }
  function clearSession() { try { sessionStorage.removeItem(SESSION_KEY); } catch (_e) {} }

  function getConfig() {
    if (!configPromise) {
      configPromise = fetch('/api/config', { credentials: 'same-origin' }).then(function (r) {
        return r.json().then(function (d) {
          if (!r.ok || !d.circleEnabled) throw new Error('Circle Wallets chưa được cấu hình trên máy chủ.');
          return d;
        });
      });
    }
    return configPromise;
  }
  function post(url, data) {
    return fetch(url, {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (b) {
        if (!r.ok) { var e = new Error(b.error || b.message || 'Yêu cầu tới Circle không thành công.'); e.code = b.code; e.status = r.status; throw e; }
        return b;
      });
    });
  }
  function makeSdk(config, flow, callback) {
    if (!window.CircleWalletSDK) throw new Error('Chưa tải được Circle Wallet SDK.');
    var configs = {
      appSettings: { appId: config.circleAppId },
      loginConfigs: { google: { clientId: config.googleClientId, redirectUri: location.origin, selectAccountPrompt: true } }
    };
    if (flow && flow.deviceToken && flow.deviceEncryptionKey) {
      configs.loginConfigs.deviceToken = flow.deviceToken;
      configs.loginConfigs.deviceEncryptionKey = flow.deviceEncryptionKey;
    }
    return new window.CircleWalletSDK(configs, callback);
  }
  function execute(challengeId) {
    return new Promise(function (resolve, reject) {
      sdk.execute(challengeId, function (err, res) {
        if (err) { reject(new Error(err.message || 'Bạn chưa xác nhận trong Circle.')); return; }
        resolve(res);
      });
    });
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  /* ------------------------------------------------------------ the actions */
  async function doLink(userToken) {
    var init = null;
    try { init = await post('/api/circle/initialize', { userToken: userToken }); }
    catch (e) { if (Number(e.code) !== 155106) throw e; } // 155106: user already initialized
    if (init && init.challengeId) await execute(init.challengeId);
    // Circle creates the wallet asynchronously after the PIN step
    for (var i = 0; i < 8; i++) {
      try { return await post('/api/wallet/link', { userToken: userToken }); }
      catch (e) { if (e.code !== 'NO_WALLET' || i === 7) throw e; await wait(1500); }
    }
  }
  async function doDeposit(userToken, amount) {
    var ch = await post('/api/escrow/challenge', { userToken: userToken, action: 'deposit', amount: amount });
    if (ch.step === 'approve') {
      await execute(ch.challengeId);
      await post('/api/escrow/confirm', { userToken: userToken, challengeId: ch.challengeId, step: 'approve', amount: amount });
      ch = await post('/api/escrow/challenge', { userToken: userToken, action: 'deposit', amount: amount });
    }
    await execute(ch.challengeId);
    return post('/api/escrow/confirm', { userToken: userToken, challengeId: ch.challengeId, step: 'deposit', amount: amount });
  }
  async function doWithdraw(userToken, amount) {
    var ch = await post('/api/escrow/challenge', { userToken: userToken, action: 'withdraw', amount: amount });
    await execute(ch.challengeId);
    return post('/api/escrow/confirm', { userToken: userToken, challengeId: ch.challengeId, step: 'withdraw', amount: amount });
  }
  async function doPayout(userToken, amount, destination) {
    var ch = await post('/api/payouts/challenge', { userToken: userToken, amount: amount, destination: destination });
    await execute(ch.challengeId);
    return post('/api/payouts/confirm', { userToken: userToken, challengeId: ch.challengeId });
  }
  function perform(flow, userToken) {
    if (flow.kind === 'link') return doLink(userToken);
    if (flow.kind === 'deposit') return doDeposit(userToken, flow.amount);
    if (flow.kind === 'withdraw') return doWithdraw(userToken, flow.amount);
    if (flow.kind === 'payout') return doPayout(userToken, flow.amount, flow.destination);
    return Promise.reject(new Error('Thao tác ví không hợp lệ.'));
  }

  function finish(flow, ok, data, error) {
    clearFlow();
    try {
      sessionStorage.setItem(RESULT_KEY, JSON.stringify({
        kind: flow.kind, ok: ok, amount: flow.amount || null,
        txHash: data && data.txHash || '', message: error ? (error.message || 'Circle chưa hoàn tất thao tác.') : ''
      }));
    } catch (_e) {}
    // a fresh query value forces a reload even when returning to the same page, so balances are re-read from Arc
    var back = (flow.returnTo || '/').split('#');
    location.replace(back[0] + (back[0].indexOf('?') > -1 ? '&' : '?') + 'cw=' + Date.now() + (back[1] ? '#' + back[1] : ''));
  }

  /* After Google sign-in Circle sends the browser back to the site root with the result. */
  async function finishLogin(error, result) {
    var flow = readFlow();
    if (!flow || !flow.sub) return;
    if (error || !result || !result.userToken || !result.encryptionKey) {
      finish(flow, false, null, error || new Error('Circle không hoàn tất đăng nhập Google.'));
      return;
    }
    try {
      var circleEmail = result.oAuthInfo && result.oAuthInfo.socialUserInfo && result.oAuthInfo.socialUserInfo.email;
      if (flow.email && circleEmail && flow.email.toLowerCase() !== String(circleEmail).toLowerCase()) {
        throw new Error('Hãy chọn cùng tài khoản Google đã dùng để đăng nhập Likeness.');
      }
      sdk.setAuthentication({ userToken: result.userToken, encryptionKey: result.encryptionKey });
      writeSession(flow.sub, result.userToken, result.encryptionKey);
      var data = await perform(flow, result.userToken);
      finish(flow, true, data, null);
    } catch (e) {
      if (e && e.status === 401) clearSession();
      finish(flow, false, null, e);
    }
  }

  async function signInAndRun(flow) {
    var config = await getConfig();
    sdk = makeSdk(config, null, finishLogin);
    var deviceId = await sdk.getDeviceId();
    var token = await post('/api/circle/device-token', { deviceId: deviceId });
    if (!token.deviceToken || !token.deviceEncryptionKey) throw new Error('Circle không cấp device token.');
    flow.deviceToken = token.deviceToken;
    flow.deviceEncryptionKey = token.deviceEncryptionKey;
    writeFlow(flow);
    sdk = makeSdk(config, flow, finishLogin);
    await sdk.performLogin('Google');
  }

  /*
   * run({ kind, amount, destination, returnTo }) → Promise that rejects on an error shown on this page.
   * On success the browser always lands on returnTo (reloaded, so numbers come fresh from Arc);
   * read the outcome there with consumeResult(). Without a Circle session in this tab it goes through Google sign-in first.
   */
  async function run(opts) {
    var B = window.LIKENESS_BOOTSTRAP || {};
    var sub = B.user && B.user.googleSub;
    if (!sub) throw new Error('Hãy đăng nhập trước khi dùng ví.');
    var flow = {
      kind: opts.kind, amount: opts.amount != null ? String(opts.amount) : null, destination: opts.destination || '',
      returnTo: opts.returnTo || (location.pathname + location.search), sub: sub, email: B.user.email || ''
    };
    var cached = readSession(sub);
    if (cached && window.CircleWalletSDK) {
      try {
        var config = await getConfig();
        sdk = makeSdk(config, null, function () {});
        sdk.setAuthentication({ userToken: cached.userToken, encryptionKey: cached.encryptionKey });
        var data = await perform(flow, cached.userToken);
        finish(flow, true, data, null);
        return new Promise(function () {});
      } catch (e) {
        // an expired Circle token is the only reason to sign in again; other errors go back to the page
        if (e && (e.status === 401 || /token/i.test(e.message || ''))) clearSession();
        else throw e;
      }
    }
    await signInAndRun(flow);
    return new Promise(function () {}); // the page is leaving for Google sign-in
  }

  function consumeResult() {
    try {
      var r = parse(sessionStorage.getItem(RESULT_KEY));
      sessionStorage.removeItem(RESULT_KEY);
      var u = new URL(location.href);
      if (u.searchParams.has('cw')) { u.searchParams.delete('cw'); history.replaceState(null, '', u.pathname + u.search + u.hash); }
      return r;
    } catch (_e) { return null; }
  }

  async function resume() {
    var flow = readFlow();
    if (!flow) return;
    try {
      var config = await getConfig();
      sdk = makeSdk(config, flow, finishLogin);
    } catch (e) {
      finish(flow, false, null, e);
    }
  }

  window.LikenessCircleWallet = { run: run, consumeResult: consumeResult, hasSession: function () {
    var B = window.LIKENESS_BOOTSTRAP || {};
    return Boolean(B.user && readSession(B.user.googleSub));
  } };

  resume();
})();
