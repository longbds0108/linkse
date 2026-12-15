'use strict';

/* Circle User-Controlled Wallets (REST). Every call that touches a wallet carries the user's own
   token, so the server can only act on wallets the signed-in person controls. */
const crypto = require('node:crypto');

function createCircle(env) {
  const apiKey = env.CIRCLE_API_KEY || '';
  const appId = env.CIRCLE_APP_ID || '';
  const base = (env.CIRCLE_API_BASE_URL || 'https://api.circle.com').replace(/\/$/, '');
  const blockchain = env.CIRCLE_BLOCKCHAIN || 'ARC-TESTNET';
  const accountType = env.CIRCLE_ACCOUNT_TYPE || 'SCA';
  const enabled = Boolean(apiKey && appId);

  async function request(endpoint, options) {
    const response = await fetch(base + endpoint, {
      ...options,
      headers: {
        Authorization: 'Bearer ' + apiKey,
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(options && options.headers ? options.headers : {})
      }
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(body.message || body.error || 'Circle request failed.');
      error.status = response.status;
      error.code = body.code;
      throw error;
    }
    return body.data || {};
  }
  const asUser = (userToken) => ({ 'X-User-Token': userToken });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function wallets(userToken) {
    const data = await request('/v1/w3s/wallets?pageSize=50', { method: 'GET', headers: asUser(userToken) });
    return Array.isArray(data.wallets) ? data.wallets : [];
  }
  /* The wallet on the configured chain that belongs to the token holder, or null. */
  async function arcWallet(userToken, walletId) {
    const list = await wallets(userToken);
    return list.find((w) => w.blockchain === blockchain && (!walletId || w.id === walletId)) || null;
  }
  async function usdcToken(userToken, walletId) {
    const data = await request('/v1/w3s/wallets/' + encodeURIComponent(walletId) + '/balances', { method: 'GET', headers: asUser(userToken) });
    const list = data.tokenBalances || [];
    const usdc = list.find((b) => b.token && (b.token.symbol === 'USDC' || b.token.name === 'USD Coin'));
    return usdc && usdc.token ? usdc.token.id : null;
  }
  function contractChallenge(userToken, walletId, contractAddress, abiFunctionSignature, abiParameters) {
    return request('/v1/w3s/user/transactions/contractExecution', {
      method: 'POST',
      headers: asUser(userToken),
      body: JSON.stringify({
        idempotencyKey: crypto.randomUUID(),
        walletId,
        contractAddress,
        abiFunctionSignature,
        abiParameters,
        feeLevel: 'MEDIUM'
      })
    });
  }
  function transferChallenge(userToken, walletId, tokenId, destinationAddress, amount) {
    return request('/v1/w3s/user/transactions/transfer', {
      method: 'POST',
      headers: asUser(userToken),
      body: JSON.stringify({
        idempotencyKey: crypto.randomUUID(),
        walletId,
        tokenId,
        destinationAddress,
        amounts: [String(amount)],
        feeLevel: 'MEDIUM'
      })
    });
  }
  /* After the user completes a challenge in the Circle SDK, find its transaction and wait for the hash. */
  async function challengeTransaction(userToken, challengeId, timeoutMs) {
    const deadline = Date.now() + (timeoutMs || 45000);
    let txId = null;
    while (Date.now() < deadline) {
      if (!txId) {
        const data = await request('/v1/w3s/user/challenges/' + encodeURIComponent(challengeId), { method: 'GET', headers: asUser(userToken) });
        const ch = data.challenge || data;
        if (ch.status === 'FAILED' || ch.status === 'EXPIRED') throw new Error('The Circle confirmation was not completed.');
        if (ch.correlationIds && ch.correlationIds.length) txId = ch.correlationIds[0];
      }
      if (txId) {
        const data = await request('/v1/w3s/transactions/' + encodeURIComponent(txId), { method: 'GET', headers: asUser(userToken) });
        const tx = data.transaction || data;
        if (['FAILED', 'CANCELLED', 'DENIED'].includes(tx.state)) throw new Error(tx.errorReason || 'Circle could not send the transaction.');
        if (tx.txHash) return { id: txId, txHash: tx.txHash, state: tx.state };
      }
      await sleep(1500);
    }
    throw new Error('Circle has not sent the transaction yet. Refresh in a minute to see the result.');
  }

  return {
    enabled, appId, blockchain, accountType, request, asUser,
    wallets, arcWallet, usdcToken, contractChallenge, transferChallenge, challengeTransaction
  };
}

module.exports = { createCircle };
