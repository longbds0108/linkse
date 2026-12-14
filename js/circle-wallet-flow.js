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
  function proposalKey(sub) { return 'likeness-brand-proposals:' + sub; }
  function updateProposal(sub, id, changes) {
    try {
      var proposals = parse(localStorage.getItem(proposalKey(sub))) || [];
      var proposal = proposals.find(function (item) { return item.id === id; });
      if (proposal) Object.assign(proposal, changes);
      localStorage.setItem(proposalKey(sub), JSON.stringify(proposals));
    } catch (_error) {}
  }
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
  async function fail(error) {
    try {
      var flow = readFlow();
      if (flow && flow.intent === 'transfer' && flow.googleSub && flow.proposal) {
        updateProposal(flow.googleSub, flow.proposal.id, { status: 'failed', error: error && error.message ? error.message : 'Circle did not complete the transaction.' });
        try {
          await post('/api/brand/proposals/' + encodeURIComponent(flow.proposal.id) + '/failed', {
            error: error && error.message ? error.message : 'Circle did not complete the transaction.'
          });
        } catch (_persistError) {}
        sessionStorage.removeItem(FLOW_KEY);
        sessionStorage.setItem('likeness-circle-transfer-error', error && error.message ? error.message : 'Không hoàn tất giao dịch Circle.');
        if (location.pathname === '/' || location.pathname.endsWith('/index.html')) location.replace('/brand/agents.html?circleTx=error');
        return;
      }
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
      await fail(error || new Error('Circle không hoàn tất đăng nhập Google.'));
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
      if (flow.intent === 'transfer') {
        var challenge = await post('/api/circle/transfer-challenge', {
          userToken: result.userToken,
          walletId: flow.wallet && flow.wallet.id,
          proposalId: flow.proposal.id
        });
        if (!challenge.challengeId) throw new Error('Circle did not return a transaction approval challenge.');
        await new Promise(function (resolve, reject) {
          sdk.execute(challenge.challengeId, function (executeError, executeResult) {
            if (executeError) { reject(new Error(executeError.message || 'Giao dịch chưa được xác nhận trong Circle.')); return; }
            updateProposal(flow.googleSub, flow.proposal.id, {
              status: 'submitted',
              txHash: executeResult && executeResult.data && executeResult.data.txHash || '',
              submittedAt: Date.now()
            });
            post('/api/brand/proposals/' + encodeURIComponent(flow.proposal.id) + '/complete', {
              txHash: executeResult && executeResult.data && executeResult.data.txHash || ''
            }).then(resolve, reject);
          });
        });
        sessionStorage.removeItem(FLOW_KEY);
        location.replace('/brand/agents.html?circleTx=success');
        return;
      }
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
      await fail(finishError);
    }
  }
  async function begin(flow) {
    if (!flow.googleSub) throw new Error('Hãy đăng nhập Google trước khi kết nối Circle.');
    var config = await getConfig();
    var current = readFlow();
    sdk = circleSdk(config, current, finishLogin);

    var deviceId = await sdk.getDeviceId();
    var token = await post('/api/circle/device-token', { deviceId: deviceId });
    if (!token.deviceToken || !token.deviceEncryptionKey) throw new Error('Circle không cấp device token.');
    flow.deviceId = deviceId;
    flow.deviceToken = token.deviceToken;
    flow.deviceEncryptionKey = token.deviceEncryptionKey;
    sessionStorage.setItem(FLOW_KEY, JSON.stringify(flow));
    sdk = circleSdk(config, flow, finishLogin);
    await sdk.performLogin('Google');
  }
  async function start(draft, googleSub) {
    return begin({ intent: 'create-wallet', googleSub: googleSub, draft: draft });
  }
  async function approveTransfer(proposal, googleSub) {
    var wallet = getWallet(googleSub);
    if (!wallet && window.LIKENESS_BOOTSTRAP && window.LIKENESS_BOOTSTRAP.brandProfile) {
      wallet = window.LIKENESS_BOOTSTRAP.brandProfile.circleWallet || null;
    }
    if (!wallet || !wallet.id) throw new Error('Chưa tìm thấy ví Circle của brand này.');
    if (!proposal || !proposal.id || !proposal.destinationAddress || !proposal.amount) throw new Error('Đề xuất giao dịch chưa đầy đủ.');
    return begin({ intent: 'transfer', googleSub: googleSub, proposal: proposal, wallet: wallet });
  }
  async function resume() {
    var flow = readFlow();
    if (!flow) return;
    try {
      var config = await getConfig();
      sdk = circleSdk(config, flow, finishLogin);
    } catch (error) {
      await fail(error);
    }
  }
  function consumeError() {
    try {
      var message = sessionStorage.getItem('likeness-circle-wallet-error');
      sessionStorage.removeItem('likeness-circle-wallet-error');
      return message || '';
    } catch (_error) { return ''; }
  }
  function consumeTransferError() {
    try {
      var message = sessionStorage.getItem('likeness-circle-transfer-error');
      sessionStorage.removeItem('likeness-circle-transfer-error');
      return message || '';
    } catch (_error) { return ''; }
  }

  window.LikenessCircleWallet = {
    start: start,
    approveTransfer: approveTransfer,
    getWallet: getWallet,
    consumeError: consumeError,
    consumeTransferError: consumeTransferError,
    getWalletKey: walletKey
  };

  resume();
})();
