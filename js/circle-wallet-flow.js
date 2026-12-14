/* Circle User-Controlled Wallet creation for the brand onboarding flow. */
(function () {
  'use strict';

  var FLOW_KEY = 'likeness-circle-wallet-flow';
  var WALLET_PREFIX = 'likeness-brand-circle-wallet:';
  var configPromise;
  var sdk;

  function parse(value) {
    try { return JSON.parse(value || 'null'); } catch (_error) { return null; }
  }
  function readFlow() {
    try { return parse(sessionStorage.getItem(FLOW_KEY)); } catch (_error) { return null; }
  }
  function walletKey(sub) { return WALLET_PREFIX + sub; }
  function getWallet(sub) {
    try { return parse(localStorage.getItem(walletKey(sub))); } catch (_error) { return null; }
  }
  async function getConfig() {
    if (!configPromise) {
      configPromise = fetch('/api/config', { credentials: 'same-origin' }).then(function (response) {
        return response.json().then(function (data) {
          if (!response.ok || !data.circleEnabled) throw new Error('Circle Wallets chưa được cấu hình trên máy chủ.');
          return data;
        });
      });
    }
    return configPromise;
  }
  function post(url, data) {
    return fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (body) {
        if (!response.ok) {
          var error = new Error(body.error || body.message || 'Circle Wallet request failed.');
          error.code = body.code;
          throw error;
        }
        return body;
      });
    });
  }
  function fail(error) {
    try {
      var flow = readFlow();
      if (flow && flow.googleSub && flow.draft) {
        localStorage.setItem('likeness-brand-onboarding-draft:' + flow.googleSub, JSON.stringify(flow.draft));
      }
      sessionStorage.removeItem(FLOW_KEY);
      sessionStorage.setItem('likeness-circle-wallet-error', error && error.message ? error.message : 'Không tạo được ví Circle.');
    } catch (_error) {}
    if (location.pathname === '/' || location.pathname.endsWith('/index.html')) {
      location.replace('/brand/onboarding.html?circleWallet=error');
    }
  }
  function circleSdk(config, flow, callback) {
    if (!window.CircleWalletSDK) throw new Error('Chưa tải được Circle Wallet SDK.');
    var google = {
      clientId: config.googleClientId,
      redirectUri: location.origin,
      selectAccountPrompt: true
    };
    var configs = {
      appSettings: { appId: config.circleAppId },
      loginConfigs: { google: google }
    };
    if (flow && flow.deviceToken && flow.deviceEncryptionKey) {
      configs.loginConfigs.deviceToken = flow.deviceToken;
      configs.loginConfigs.deviceEncryptionKey = flow.deviceEncryptionKey;
    }
    return new window.CircleWalletSDK(configs, callback);
  }
  async function listWallets(userToken) {
    var data = await post('/api/circle/wallets', { userToken: userToken });
    var wallets = Array.isArray(data.wallets) ? data.wallets : [];
    var wallet = wallets.find(function (item) { return item.blockchain === 'ARC-TESTNET'; }) || wallets[0];
    if (!wallet || !wallet.address) throw new Error('Circle chưa trả về địa chỉ ví. Hãy thử đăng nhập lại.');
    return wallet;
  }
  async function finishLogin(error, result) {
    var flow = readFlow();
    if (!flow || !flow.googleSub) return;
    if (error || !result || !result.userToken || !result.encryptionKey) {
      fail(error || new Error('Circle không hoàn tất đăng nhập Google.'));
      return;
    }
    try {
      var appEmail = '';
      try { appEmail = (sessionStorage.getItem('likeness-google-email') || '').toLowerCase(); } catch (_error) {}
      var circleEmail = result.oAuthInfo && result.oAuthInfo.socialUserInfo && result.oAuthInfo.socialUserInfo.email;
      if (appEmail && circleEmail && appEmail !== String(circleEmail).toLowerCase()) {
        throw new Error('Hãy chọn cùng tài khoản Google đã dùng để đăng nhập Likeness.');
      }
      sdk.setAuthentication({ userToken: result.userToken, encryptionKey: result.encryptionKey });
      var initialized;
      try {
        initialized = await post('/api/circle/initialize', { userToken: result.userToken });
      } catch (initError) {
        if (Number(initError.code) !== 155106) throw initError;
      }

      var wallet;
      if (initialized && initialized.challengeId) {
        wallet = await new Promise(function (resolve, reject) {
          sdk.execute(initialized.challengeId, function (executeError) {
            if (executeError) { reject(new Error(executeError.message || 'Circle không tạo được ví.')); return; }
            setTimeout(function () {
              listWallets(result.userToken).then(resolve, reject);
            }, 1800);
          });
        });
      } else {
        wallet = await listWallets(result.userToken);
      }

      localStorage.setItem(walletKey(flow.googleSub), JSON.stringify({
        id: wallet.id,
        address: wallet.address,
        blockchain: wallet.blockchain || 'ARC-TESTNET'
      }));
      localStorage.setItem('likeness-brand-onboarding-draft:' + flow.googleSub, JSON.stringify(flow.draft || {}));
      sessionStorage.removeItem(FLOW_KEY);
      location.replace('/brand/onboarding.html?circleWallet=ready');
    } catch (finishError) {
      fail(finishError);
    }
  }
  async function start(draft, googleSub) {
    if (!googleSub) throw new Error('Hãy đăng nhập Google trước khi tạo ví.');
    var config = await getConfig();
    var current = readFlow();
    sdk = circleSdk(config, current, finishLogin);

    var deviceId = await sdk.getDeviceId();
    var token = await post('/api/circle/device-token', { deviceId: deviceId });
    if (!token.deviceToken || !token.deviceEncryptionKey) throw new Error('Circle không cấp device token.');
    var flow = {
      googleSub: googleSub,
      draft: draft,
      deviceId: deviceId,
      deviceToken: token.deviceToken,
      deviceEncryptionKey: token.deviceEncryptionKey
    };
    sessionStorage.setItem(FLOW_KEY, JSON.stringify(flow));
    sdk = circleSdk(config, flow, finishLogin);
    await sdk.performLogin('Google');
  }
  async function resume() {
    var flow = readFlow();
    if (!flow) return;
    try {
      var config = await getConfig();
      sdk = circleSdk(config, flow, finishLogin);
    } catch (error) {
      fail(error);
    }
  }
  function consumeError() {
    try {
      var message = sessionStorage.getItem('likeness-circle-wallet-error');
      sessionStorage.removeItem('likeness-circle-wallet-error');
      return message || '';
    } catch (_error) { return ''; }
  }

  window.LikenessCircleWallet = {
    start: start,
    getWallet: getWallet,
    consumeError: consumeError,
    getWalletKey: walletKey
  };

  resume();
})();
