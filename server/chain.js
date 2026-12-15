'use strict';

/* Arc Testnet access: reads (balances, receipts) and operator writes on LikenessEscrow. */
const {
  createPublicClient, http, defineChain, keccak256, toHex,
  parseUnits, formatUnits, decodeEventLog, encodeFunctionData, getAddress, isAddress
} = require('viem');
const { privateKeyToAccount } = require('viem/accounts');

const USDC_ADDRESS = '0x3600000000000000000000000000000000000000';
const USDC_DECIMALS = 6;
const EXPLORER = 'https://explorer.testnet.arc.io';

const ESCROW_ABI = [
  { type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'brand', type: 'address' }], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'lockedOf', stateMutability: 'view', inputs: [{ name: 'brand', type: 'address' }], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'feeBps', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint16' }] },
  {
    type: 'function', name: 'licenses', stateMutability: 'view', inputs: [{ name: 'id', type: 'bytes32' }],
    outputs: [
      { name: 'brand', type: 'address' }, { name: 'creator', type: 'address' }, { name: 'pricePerRender', type: 'uint128' },
      { name: 'rendersAllowed', type: 'uint32' }, { name: 'rendersUsed', type: 'uint32' }, { name: 'expiresAt', type: 'uint64' },
      { name: 'locked', type: 'uint128' }, { name: 'status', type: 'uint8' }
    ]
  },
  {
    type: 'function', name: 'receipts', stateMutability: 'view', inputs: [{ name: 'fileHash', type: 'bytes32' }],
    outputs: [
      { name: 'licenseId', type: 'bytes32' }, { name: 'adId', type: 'bytes32' }, { name: 'creator', type: 'address' },
      { name: 'settledAt', type: 'uint64' }, { name: 'amount', type: 'uint128' }
    ]
  },
  {
    type: 'function', name: 'lockLicense', stateMutability: 'nonpayable',
    inputs: [
      { name: 'licenseId', type: 'bytes32' }, { name: 'brand', type: 'address' }, { name: 'creator', type: 'address' },
      { name: 'pricePerRender', type: 'uint128' }, { name: 'renders', type: 'uint32' }, { name: 'expiresAt', type: 'uint64' }
    ],
    outputs: []
  },
  { type: 'function', name: 'settleRender', stateMutability: 'nonpayable', inputs: [{ name: 'licenseId', type: 'bytes32' }, { name: 'adId', type: 'bytes32' }, { name: 'fileHash', type: 'bytes32' }], outputs: [] },
  { type: 'function', name: 'closeLicense', stateMutability: 'nonpayable', inputs: [{ name: 'licenseId', type: 'bytes32' }], outputs: [] },
  { type: 'event', name: 'Deposited', inputs: [{ name: 'brand', type: 'address', indexed: true }, { name: 'amount', type: 'uint256', indexed: false }] },
  { type: 'event', name: 'Withdrawn', inputs: [{ name: 'brand', type: 'address', indexed: true }, { name: 'amount', type: 'uint256', indexed: false }] },
  {
    type: 'event', name: 'LicenseClosed',
    inputs: [{ name: 'licenseId', type: 'bytes32', indexed: true }, { name: 'brand', type: 'address', indexed: true }, { name: 'refunded', type: 'uint256', indexed: false }, { name: 'revoked', type: 'bool', indexed: false }]
  },
  { type: 'error', name: 'InsufficientBalance', inputs: [] },
  { type: 'error', name: 'LicenseExists', inputs: [] },
  { type: 'error', name: 'LicenseNotActive', inputs: [] },
  { type: 'error', name: 'LicenseExpired', inputs: [] },
  { type: 'error', name: 'NoRendersLeft', inputs: [] },
  { type: 'error', name: 'AdAlreadySettled', inputs: [] },
  { type: 'error', name: 'FileAlreadyRecorded', inputs: [] },
  { type: 'error', name: 'IsPaused', inputs: [] },
  { type: 'error', name: 'NotOperator', inputs: [] },
  { type: 'error', name: 'BadExpiry', inputs: [] }
];

const ERC20_ABI = [
  { type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'a', type: 'address' }], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'allowance', stateMutability: 'view', inputs: [{ name: 'o', type: 'address' }, { name: 's', type: 'address' }], outputs: [{ type: 'uint256' }] },
  { type: 'event', name: 'Transfer', inputs: [{ name: 'from', type: 'address', indexed: true }, { name: 'to', type: 'address', indexed: true }, { name: 'value', type: 'uint256', indexed: false }] }
];

function createChain(env) {
  const rpc = env.ARC_RPC_URL || 'https://rpc.testnet.arc.io';
  const escrow = env.ESCROW_ADDRESS && isAddress(env.ESCROW_ADDRESS) ? getAddress(env.ESCROW_ADDRESS) : null;
  const key = env.OPERATOR_PRIVATE_KEY || '';
  const arc = defineChain({
    id: 5042002,
    name: 'Arc Testnet',
    nativeCurrency: { name: 'USDC', symbol: 'USDC', decimals: 18 },
    rpcUrls: { default: { http: [rpc] } },
    blockExplorers: { default: { name: 'Arc Explorer', url: EXPLORER } }
  });
  const pub = createPublicClient({ chain: arc, transport: http(rpc, { timeout: 15000, retryCount: 2 }) });
  const account = /^0x[0-9a-fA-F]{64}$/.test(key) ? privateKeyToAccount(key) : null;
  const enabled = Boolean(escrow && account);

  const units = (amount) => parseUnits(String(amount), USDC_DECIMALS);
  const fromUnits = (value) => Number(formatUnits(value, USDC_DECIMALS));
  const idKey = (id) => keccak256(toHex(String(id)));
  const hashKey = (hex) => ('0x' + String(hex).replace(/^0x/, '').toLowerCase());

  async function usdcBalance(address) {
    return fromUnits(await pub.readContract({ address: USDC_ADDRESS, abi: ERC20_ABI, functionName: 'balanceOf', args: [getAddress(address)] }));
  }
  async function allowance(owner) {
    return fromUnits(await pub.readContract({ address: USDC_ADDRESS, abi: ERC20_ABI, functionName: 'allowance', args: [getAddress(owner), escrow] }));
  }
  async function escrowBalances(brand) {
    const [free, locked] = await Promise.all([
      pub.readContract({ address: escrow, abi: ESCROW_ABI, functionName: 'balanceOf', args: [getAddress(brand)] }),
      pub.readContract({ address: escrow, abi: ESCROW_ABI, functionName: 'lockedOf', args: [getAddress(brand)] })
    ]);
    return { free: fromUnits(free), locked: fromUnits(locked) };
  }
  async function receipt(fileHash) {
    const r = await pub.readContract({ address: escrow, abi: ESCROW_ABI, functionName: 'receipts', args: [hashKey(fileHash)] });
    return { licenseKey: r[0], adKey: r[1], creator: r[2], settledAt: Number(r[3]) * 1000, amount: fromUnits(r[4]) };
  }
  async function license(id) {
    const r = await pub.readContract({ address: escrow, abi: ESCROW_ABI, functionName: 'licenses', args: [idKey(id)] });
    return { brand: r[0], creator: r[1], price: fromUnits(r[2]), renders: r[3], used: r[4], expiresAt: Number(r[5]) * 1000, locked: fromUnits(r[6]), status: r[7] };
  }

  function readableError(error) {
    let name = '';
    if (error && typeof error.walk === 'function') {
      const inner = error.walk((e) => e && e.data && e.data.errorName);
      if (inner) name = inner.data.errorName;
    }
    if (name) return name;
    const short = error && (error.shortMessage || error.message) || 'Arc transaction failed';
    return short.split('\n')[0].slice(0, 240);
  }

  /* The public RPC is load-balanced; a node sometimes answers -32601 to a valid raw transaction.
     Re-sending the same signed bytes is safe: the hash is the same and the nonce prevents doubles. */
  async function sendRaw(raw) {
    let last;
    for (let i = 0; i < 6; i++) {
      try {
        return await pub.sendRawTransaction({ serializedTransaction: raw });
      } catch (error) {
        last = error;
        const msg = String(error && (error.details || error.shortMessage || error.message) || '');
        if (/already known|known transaction/i.test(msg)) return keccak256(raw);
        if (!/not supported|does not exist|timeout|fetch failed|502|503|ECONNRESET/i.test(msg)) throw error;
        await new Promise((r) => setTimeout(r, 500 + i * 400));
      }
    }
    throw last;
  }

  /* Sign locally and send raw: Arc's RPC does not handle viem's eth_fillTransaction path. */
  async function write(functionName, args) {
    if (!enabled) throw new Error('Escrow is not configured on this server.');
    await pub.simulateContract({ address: escrow, abi: ESCROW_ABI, functionName, args, account });
    const data = encodeFunctionData({ abi: ESCROW_ABI, functionName, args });
    const [nonce, fees, gas] = await Promise.all([
      pub.getTransactionCount({ address: account.address, blockTag: 'pending' }),
      pub.estimateFeesPerGas(),
      pub.estimateGas({ account: account.address, to: escrow, data })
    ]);
    const raw = await account.signTransaction({
      chainId: arc.id, type: 'eip1559', to: escrow, data, nonce, gas: gas * 12n / 10n,
      maxFeePerGas: fees.maxFeePerGas, maxPriorityFeePerGas: fees.maxPriorityFeePerGas
    });
    const hash = await sendRaw(raw);
    const rcpt = await pub.waitForTransactionReceipt({ hash, timeout: 30000 });
    if (rcpt.status !== 'success') throw new Error('Arc transaction reverted: ' + hash);
    return { hash, receipt: rcpt };
  }

  return {
    enabled,
    escrow,
    operator: account ? account.address : null,
    usdc: USDC_ADDRESS,
    explorer: EXPLORER,
    chainId: arc.id,
    units,
    fromUnits,
    idKey,
    usdcBalance,
    allowance,
    escrowBalances,
    receipt,
    license,
    readableError,
    lockLicense: ({ id, brand, creator, price, renders, expiresAt }) =>
      write('lockLicense', [idKey(id), getAddress(brand), getAddress(creator), units(price), Number(renders), BigInt(Math.floor(expiresAt / 1000))]),
    settleRender: ({ licenseId, adId, fileHash }) => write('settleRender', [idKey(licenseId), idKey(adId), hashKey(fileHash)]),
    closeLicense: async (id) => {
      const out = await write('closeLicense', [idKey(id)]);
      let refunded = 0;
      for (const log of out.receipt.logs) {
        if (String(log.address).toLowerCase() !== escrow.toLowerCase()) continue;
        try {
          const ev = decodeEventLog({ abi: ESCROW_ABI, data: log.data, topics: log.topics });
          if (ev.eventName === 'LicenseClosed') refunded = fromUnits(ev.args.refunded);
        } catch (_e) { /* other event */ }
      }
      return { hash: out.hash, refunded };
    },
    /* Confirms a brand's own deposit/withdraw transaction: returns the amount the escrow recorded. */
    async escrowEvent(txHash, brand, eventName) {
      const rcpt = await pub.waitForTransactionReceipt({ hash: txHash, timeout: 30000 });
      if (rcpt.status !== 'success') throw new Error('The transaction failed on Arc.');
      for (const log of rcpt.logs) {
        if (String(log.address).toLowerCase() !== escrow.toLowerCase()) continue;
        try {
          const ev = decodeEventLog({ abi: ESCROW_ABI, data: log.data, topics: log.topics });
          if (ev.eventName === eventName && ev.args.brand.toLowerCase() === String(brand).toLowerCase()) return fromUnits(ev.args.amount);
        } catch (_e) { /* other event */ }
      }
      throw new Error('No ' + eventName + ' event for this wallet in the transaction.');
    },
    /* Confirms a USDC transfer between two addresses in a transaction. */
    async usdcTransfer(txHash, from, to) {
      const rcpt = await pub.waitForTransactionReceipt({ hash: txHash, timeout: 30000 });
      if (rcpt.status !== 'success') throw new Error('The transaction failed on Arc.');
      for (const log of rcpt.logs) {
        if (String(log.address).toLowerCase() !== USDC_ADDRESS.toLowerCase()) continue;
        try {
          const ev = decodeEventLog({ abi: ERC20_ABI, data: log.data, topics: log.topics });
          if (ev.eventName === 'Transfer' && ev.args.from.toLowerCase() === String(from).toLowerCase() && ev.args.to.toLowerCase() === String(to).toLowerCase()) {
            return fromUnits(ev.args.value);
          }
        } catch (_e) { /* other event */ }
      }
      throw new Error('No matching USDC transfer in the transaction.');
    }
  };
}

module.exports = { createChain, USDC_ADDRESS, EXPLORER };
