'use strict';

/*
 * Xác minh danh tính creator qua Didit (https://docs.didit.me).
 * Likeness chỉ lưu trạng thái kết quả, không lưu ảnh giấy tờ hay video của người dùng.
 */

const crypto = require('node:crypto');

const API_BASE = 'https://verification.didit.me';
const WEBHOOK_TOLERANCE_SECONDS = 300;

function config(env = process.env) {
  return {
    apiKey: env.DIDIT_API_KEY || '',
    workflowId: env.DIDIT_WORKFLOW_ID || '',
    webhookSecret: env.DIDIT_WEBHOOK_SECRET || ''
  };
}

function enabled(env = process.env) {
  const c = config(env);
  return Boolean(c.apiKey && c.workflowId);
}

// Trạng thái Didit -> trạng thái trong Likeness (kyc_status).
function mapStatus(status) {
  switch (status) {
    case 'Approved': return 'verified';
    case 'Declined': return 'declined';
    case 'In Review': return 'in_review';
    case 'Not Started':
    case 'In Progress':
    case 'Resubmitted':
    case 'Awaiting User': return 'pending';
    case 'Expired':
    case 'Abandoned':
    case 'Kyc Expired': return 'not_started';
    default: return null;
  }
}

async function didit(method, path, apiKey, body) {
  const response = await fetch(API_BASE + path, {
    method,
    headers: { 'x-api-key': apiKey, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(10000)
  });
  const text = await response.text();
  let json = {};
  try { json = text ? JSON.parse(text) : {}; } catch (e) { json = {}; }
  if (!response.ok) {
    const error = new Error('Dịch vụ xác minh chưa phản hồi. Thử lại sau.');
    error.status = response.status === 429 ? 429 : 502;
    error.detail = json;
    throw error;
  }
  return json;
}

// Tạo phiên xác minh. vendorData là mã nội bộ ngẫu nhiên, không chứa thông tin cá nhân.
function createSession({ vendorData, callback, env = process.env }) {
  const c = config(env);
  return didit('POST', '/v3/session/', c.apiKey, {
    workflow_id: c.workflowId,
    vendor_data: vendorData,
    callback,
    callback_method: 'both',
    language: 'vi'
  });
}

function getDecision(sessionId, env = process.env) {
  return didit('GET', `/v3/session/${encodeURIComponent(sessionId)}/decision/`, config(env).apiKey);
}

// JSON chuẩn: sắp xếp khóa đệ quy, không khoảng trắng (khớp với X-Signature-V2 của Didit).
function canonicalJson(value) {
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map((k) => JSON.stringify(k) + ':' + canonicalJson(value[k])).join(',') + '}';
  }
  return JSON.stringify(value);
}

function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

// Kiểm tra chữ ký webhook. rawBody là Buffer nguyên bản từ request.
function verifyWebhook(rawBody, headers, secret, now = Date.now()) {
  if (!secret || !Buffer.isBuffer(rawBody)) return { ok: false, reason: 'missing-secret' };
  const timestamp = Number(headers['x-timestamp']);
  if (!Number.isFinite(timestamp) || Math.abs(now / 1000 - timestamp) > WEBHOOK_TOLERANCE_SECONDS) {
    return { ok: false, reason: 'stale-timestamp' };
  }
  const hmac = (data) => crypto.createHmac('sha256', secret).update(data).digest('hex');
  const candidates = [];
  const v2 = headers['x-signature-v2'];
  const legacy = headers['x-signature'];
  if (v2) {
    let parsed;
    try { parsed = JSON.parse(rawBody.toString('utf8')); } catch (e) { return { ok: false, reason: 'bad-json' }; }
    candidates.push(safeEqualHex(String(v2), hmac(canonicalJson(parsed))));
  }
  if (legacy) candidates.push(safeEqualHex(String(legacy), hmac(rawBody)));
  return candidates.some(Boolean) ? { ok: true } : { ok: false, reason: 'bad-signature' };
}

module.exports = { enabled, config, mapStatus, createSession, getDecision, verifyWebhook, canonicalJson };
