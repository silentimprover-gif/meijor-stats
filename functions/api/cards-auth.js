/**
 * functions/api/cards-auth.js — Hardened Cloudflare Pages Function for MJTV Draft Hub Auth
 *
 * Security architecture (v3):
 *  1. Cloudflare Turnstile server-side Siteverify (mandatory fail-closed; verifies success, action, hostname, remoteip).
 *  2. Edge + KV Rate Limiting (CARDS_AUTH_KV + in-memory isolate burst guard):
 *       - Per-IP: max 5 failed password attempts per 10-minute window -> HTTP 429 lockout (10 min).
 *       - Global circuit-breaker: max 30 failed attempts across all IPs per 5 minutes -> HTTP 429.
 *  3. Server-side RFC 6238 TOTP (6-digit, 30s, HMAC-SHA1, ±1 step tolerance) + salted SHA-256 recovery code.
 *  4. Server-side AES-256-GCM Vault Decryption (zero key & zero ciphertext in public browser assets):
 *       - Encrypted 61-player vault lives privately in server_vault/cards-vault.js (bundled server-side only).
 *       - CARDS_DATA_KEY (256-bit random hex) NEVER leaves Cloudflare Secrets and is NEVER sent to the browser.
 *       - Only verified requests receive decrypted `cards` over HTTPS with Cache-Control: no-store, private.
 *
 * Required Cloudflare Pages bindings & secrets:
 *  - CARDS_AUTH_KV       : KV Namespace for global edge rate-limiting
 *  - CARDS_TOTP_SECRET   : 160-bit Base32 TOTP shared secret
 *  - CARDS_DATA_KEY      : 256-bit hex AES-256-GCM key for server_vault/cards-vault.js
 *  - CARDS_RECOVERY_HASH : Salted SHA-256 hex digest of emergency recovery code (optional)
 *  - TURNSTILE_SECRET    : Cloudflare Turnstile widget secret key
 *  - TURNSTILE_SITE_KEY  : Cloudflare Turnstile public sitekey
 *  - TURNSTILE_HOSTNAMES : Comma-separated allowed production frontend hostnames (no localhost)
 */
import { CARDS_VAULT } from '../../server_vault/cards-vault.js';

const RECOVERY_SALT = 'mjtv-rec-v1::';
const IP_HASH_SALT = 'mjtv-rl-ip-v1::';
const EXPECTED_ACTION = 'draft_unlock';
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

const IP_MAX_FAILURES = 5;
const IP_WINDOW_SEC = 600;       // 10 minutes
const GLOBAL_MAX_FAILURES = 30;
const GLOBAL_WINDOW_SEC = 300;   // 5 minutes

// Per-isolate burst cache to catch concurrent parallel requests before KV propagation
const MEM_IP_RL = new Map();
const MEM_GLOBAL_RL = { bucket: 0, count: 0 };

function jsonResp(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      'Pragma': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

function logEvent(event, detail = {}) {
  try {
    console.log(JSON.stringify({ ts: new Date().toISOString(), service: 'mjtv-cards-auth', event, ...detail }));
  } catch { /* ignore */ }
}

function base32Decode(str) {
  const clean = String(str || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx < 0) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

function hexToBytes(hex) {
  const clean = String(hex || '').trim();
  if (!/^[0-9a-fA-F]+$/.test(clean) || clean.length % 2 !== 0) return new Uint8Array(0);
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function constantTimeEqual(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  const len = Math.max(sa.length, sb.length);
  let diff = sa.length ^ sb.length;
  for (let i = 0; i < len; i++) {
    diff |= (sa.charCodeAt(i) || 0) ^ (sb.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function toHex(buf) {
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashIp(ip) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(IP_HASH_SALT + String(ip || 'unknown')),
  );
  return toHex(digest).slice(0, 32);
}

/* ==================== RATE LIMITING (KV + ISOLATE MEMORY) ==================== */

function pruneMemIp(nowSec) {
  if (MEM_IP_RL.size < 256) return;
  for (const [k, rec] of MEM_IP_RL) {
    if (!rec || rec.resetAt <= nowSec) MEM_IP_RL.delete(k);
  }
}

async function checkRateLimit(env, ipHash) {
  const nowSec = Math.floor(Date.now() / 1000);
  const globalBucket = Math.floor(nowSec / GLOBAL_WINDOW_SEC);

  // 1. Fast in-memory check
  const memIp = MEM_IP_RL.get(ipHash);
  if (memIp && memIp.resetAt > nowSec && memIp.count >= IP_MAX_FAILURES) {
    return { blocked: true, scope: 'ip', retryAfter: Math.max(1, memIp.resetAt - nowSec) };
  }
  if (MEM_GLOBAL_RL.bucket === globalBucket && MEM_GLOBAL_RL.count >= GLOBAL_MAX_FAILURES) {
    const retryAfter = Math.max(1, (globalBucket + 1) * GLOBAL_WINDOW_SEC - nowSec);
    return { blocked: true, scope: 'global', retryAfter };
  }

  // 2. Global KV check
  const kv = env.CARDS_AUTH_KV;
  if (!kv) return { blocked: false };

  try {
    const [ipRaw, glRaw] = await Promise.all([
      kv.get(`rl:ip:${ipHash}`, 'json'),
      kv.get(`rl:gl:${globalBucket}`, 'text'),
    ]);
    if (ipRaw && typeof ipRaw.count === 'number' && ipRaw.resetAt > nowSec) {
      const merged = Math.max(ipRaw.count, (memIp && memIp.resetAt > nowSec) ? memIp.count : 0);
      MEM_IP_RL.set(ipHash, { count: merged, resetAt: ipRaw.resetAt });
      if (merged >= IP_MAX_FAILURES) {
        return { blocked: true, scope: 'ip', retryAfter: Math.max(1, ipRaw.resetAt - nowSec) };
      }
    }
    const glCount = Number(glRaw || 0);
    if (glCount >= GLOBAL_MAX_FAILURES) {
      MEM_GLOBAL_RL.bucket = globalBucket;
      MEM_GLOBAL_RL.count = Math.max(MEM_GLOBAL_RL.count, glCount);
      const retryAfter = Math.max(1, (globalBucket + 1) * GLOBAL_WINDOW_SEC - nowSec);
      return { blocked: true, scope: 'global', retryAfter };
    }
  } catch (err) {
    logEvent('kv_read_error', { err: String(err?.message || err) });
  }
  return { blocked: false };
}

async function recordFailure(env, ipHash) {
  const nowSec = Math.floor(Date.now() / 1000);
  pruneMemIp(nowSec);
  const globalBucket = Math.floor(nowSec / GLOBAL_WINDOW_SEC);

  const curMem = MEM_IP_RL.get(ipHash);
  let nextIpCount = (curMem && curMem.resetAt > nowSec) ? curMem.count + 1 : 1;
  let nextResetAt = nowSec + IP_WINDOW_SEC;

  if (MEM_GLOBAL_RL.bucket !== globalBucket) {
    MEM_GLOBAL_RL.bucket = globalBucket;
    MEM_GLOBAL_RL.count = 1;
  } else {
    MEM_GLOBAL_RL.count += 1;
  }

  const kv = env.CARDS_AUTH_KV;
  if (kv) {
    try {
      const [ipRaw, glRaw] = await Promise.all([
        kv.get(`rl:ip:${ipHash}`, 'json'),
        kv.get(`rl:gl:${globalBucket}`, 'text'),
      ]);
      if (ipRaw && typeof ipRaw.count === 'number' && ipRaw.resetAt > nowSec) {
        nextIpCount = Math.max(nextIpCount, ipRaw.count + 1);
      }
      const nextGlCount = Math.max(MEM_GLOBAL_RL.count, Number(glRaw || 0) + 1);
      MEM_GLOBAL_RL.count = nextGlCount;
      await Promise.all([
        kv.put(`rl:ip:${ipHash}`, JSON.stringify({ count: nextIpCount, resetAt: nextResetAt }), {
          expirationTtl: IP_WINDOW_SEC,
        }),
        kv.put(`rl:gl:${globalBucket}`, String(nextGlCount), {
          expirationTtl: GLOBAL_WINDOW_SEC + 60,
        }),
      ]);
    } catch (err) {
      logEvent('kv_write_error', { err: String(err?.message || err) });
    }
  }

  MEM_IP_RL.set(ipHash, { count: nextIpCount, resetAt: nextResetAt });
  return {
    ipCount: nextIpCount,
    remaining: Math.max(0, IP_MAX_FAILURES - nextIpCount),
    lockedNow: nextIpCount >= IP_MAX_FAILURES,
  };
}

async function clearFailure(env, ipHash) {
  MEM_IP_RL.delete(ipHash);
  const kv = env.CARDS_AUTH_KV;
  if (!kv) return;
  try {
    await kv.delete(`rl:ip:${ipHash}`);
  } catch { /* ignore */ }
}

/* ==================== CLOUDFLARE TURNSTILE SITEVERIFY ==================== */

async function verifyTurnstile(token, clientIp, env) {
  const expectedHostnames = new Set(
    String(env.TURNSTILE_HOSTNAMES || '')
      .split(',')
      .map(h => h.trim())
      .filter(Boolean),
  );

  if (
    typeof token !== 'string'
    || token.length === 0
    || token.length > 2048
    || !env.TURNSTILE_SECRET
    || expectedHostnames.size === 0
  ) {
    return { ok: false, reason: 'missing_or_unconfigured' };
  }

  let result;
  try {
    const form = new URLSearchParams({
      secret: env.TURNSTILE_SECRET,
      response: token,
    });
    if (clientIp) form.set('remoteip', clientIp);

    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(10_000),
      body: form,
    });
    if (!r.ok) {
      return { ok: false, reason: `siteverify_http_${r.status}` };
    }
    result = await r.json();
  } catch {
    // Fail closed on network error, timeout, or non-JSON response
    return { ok: false, reason: 'siteverify_error' };
  }

  if (
    result?.success !== true
    || result?.action !== EXPECTED_ACTION
    || !expectedHostnames.has(result?.hostname)
  ) {
    return {
      ok: false,
      reason: 'siteverify_rejected',
      codes: Array.isArray(result?.['error-codes']) ? result['error-codes'] : [],
      hostnameOk: expectedHostnames.has(result?.hostname),
      actionOk: result?.action === EXPECTED_ACTION,
    };
  }

  return { ok: true };
}

/* ==================== TOTP & RECOVERY CODE ==================== */

async function generateTotpAtStep(base32Secret, step) {
  const keyBytes = base32Decode(base32Secret);
  if (!keyBytes.length) return '';
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );
  const counterBuf = new ArrayBuffer(8);
  const view = new DataView(counterBuf);
  const hi = Math.floor(step / 0x100000000);
  const lo = step >>> 0;
  view.setUint32(0, hi, false);
  view.setUint32(4, lo, false);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, counterBuf));
  const offset = sig[sig.length - 1] & 0x0f;
  const binary =
    ((sig[offset] & 0x7f) << 24)
    | ((sig[offset + 1] & 0xff) << 16)
    | ((sig[offset + 2] & 0xff) << 8)
    | (sig[offset + 3] & 0xff);
  return String(binary % 1000000).padStart(6, '0');
}

async function verifyTotp(code, base32Secret, nowMs = Date.now()) {
  const normalized = String(code || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;
  const curStep = Math.floor(nowMs / 1000 / 30);
  let matched = false;
  for (const offset of [-1, 0, 1]) {
    const expected = await generateTotpAtStep(base32Secret, curStep + offset);
    if (expected && constantTimeEqual(normalized, expected)) {
      matched = true;
    }
  }
  return matched;
}

async function verifyRecoveryCode(input, expectedHash) {
  if (!expectedHash) return false;
  const norm = String(input || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (norm.length < 8) return false;
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(RECOVERY_SALT + norm),
  );
  return constantTimeEqual(toHex(digest), String(expectedHash).trim().toLowerCase());
}

/* ==================== SERVER-SIDE AES-256-GCM VAULT DECRYPTION ==================== */

async function decryptVaultServerSide(keyHex) {
  const keyBytes = hexToBytes(keyHex);
  const ivBytes = hexToBytes(CARDS_VAULT.iv);
  if (keyBytes.length !== 32 || ivBytes.length !== 12 || !CARDS_VAULT.data) {
    throw new Error('vault_key_or_iv_invalid');
  }
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'AES-GCM' },
    false,
    ['decrypt'],
  );
  const ctBytes = base64ToBytes(CARDS_VAULT.data);
  const ptBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: ivBytes },
    cryptoKey,
    ctBytes,
  );
  const parsed = JSON.parse(new TextDecoder('utf-8').decode(ptBuf));
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('vault_payload_invalid');
  }
  return parsed;
}

/* ==================== ROUTE HANDLERS ==================== */

export async function onRequestGet(context) {
  const { env } = context;
  const configured = Boolean(
    env.CARDS_TOTP_SECRET
    && env.CARDS_DATA_KEY
    && env.TURNSTILE_SECRET
    && env.TURNSTILE_SITE_KEY
    && env.TURNSTILE_HOSTNAMES,
  );
  return jsonResp({
    mode: 'totp',
    configured,
    turnstileSiteKey: env.TURNSTILE_SITE_KEY || '',
    turnstileAction: EXPECTED_ACTION,
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const cfRay = request.headers.get('cf-ray') || '';
  const clientIp = request.headers.get('cf-connecting-ip') || '';
  const ipHash = await hashIp(clientIp);
  const ipTag = ipHash.slice(0, 12);

  if (!env.CARDS_TOTP_SECRET || !env.CARDS_DATA_KEY || !env.TURNSTILE_SECRET || !env.TURNSTILE_HOSTNAMES) {
    logEvent('config_missing', { method: 'POST', cf_ray: cfRay });
    return jsonResp({ unlocked: false, error: '云端安全校验尚未配置完成，请联系站长。' }, 503);
  }

  // 1. Check IP & global rate limit first
  const rl = await checkRateLimit(env, ipHash);
  if (rl.blocked) {
    const mins = Math.max(1, Math.ceil(rl.retryAfter / 60));
    logEvent('rate_limited', { scope: rl.scope, ip: ipTag, retry_after: rl.retryAfter, cf_ray: cfRay });
    return jsonResp(
      {
        unlocked: false,
        rateLimited: true,
        retryAfter: rl.retryAfter,
        error: rl.scope === 'global'
          ? `当前访问验证繁忙，请约 ${mins} 分钟后再试`
          : `连续输错次数过多，当前网络已临时锁定，请约 ${mins} 分钟后再试`,
      },
      429,
      { 'Retry-After': String(rl.retryAfter) },
    );
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return jsonResp({ unlocked: false, error: '请求格式无效' }, 400);
  }

  const code = String(body.code || '').trim();
  const turnstileToken = body['cf-turnstile-response'] ?? body.turnstileToken ?? '';

  if (!code) {
    return jsonResp({ unlocked: false, error: '请输入 6 位动态密码' }, 400);
  }

  // 2. Mandatory Cloudflare Turnstile siteverify (fail closed)
  const tsCheck = await verifyTurnstile(turnstileToken, clientIp, env);
  if (!tsCheck.ok) {
    logEvent('turnstile_rejected', {
      ip: ipTag,
      reason: tsCheck.reason,
      codes: tsCheck.codes || [],
      cf_ray: cfRay,
    });
    return jsonResp(
      {
        unlocked: false,
        turnstileFailed: true,
        error: '人机安全校验未通过或已过期，请稍候自动刷新验证后重试',
      },
      403,
    );
  }

  // 3. Verify 6-digit phone TOTP or emergency recovery code
  const okTotp = await verifyTotp(code, env.CARDS_TOTP_SECRET);
  const okRecovery = !okTotp && await verifyRecoveryCode(code, env.CARDS_RECOVERY_HASH);

  if (!okTotp && !okRecovery) {
    const fail = await recordFailure(env, ipHash);
    await new Promise(r => setTimeout(r, 350));
    logEvent('auth_failed', { ip: ipTag, count: fail.ipCount, locked: fail.lockedNow, cf_ray: cfRay });
    if (fail.lockedNow) {
      return jsonResp(
        {
          unlocked: false,
          rateLimited: true,
          retryAfter: IP_WINDOW_SEC,
          error: '连续输错次数过多，当前网络已临时锁定 10 分钟，请稍后再试',
        },
        429,
        { 'Retry-After': String(IP_WINDOW_SEC) },
      );
    }
    return jsonResp(
      {
        unlocked: false,
        remainingAttempts: fail.remaining,
        error: `动态密码错误或已过期，请重新输入（还可尝试 ${fail.remaining} 次）`,
      },
      401,
    );
  }

  // 4. Verified -> clear failure counter & decrypt vault strictly server-side (never send decryptKey!)
  await clearFailure(env, ipHash);

  let cards;
  try {
    cards = await decryptVaultServerSide(env.CARDS_DATA_KEY);
  } catch (err) {
    logEvent('vault_decrypt_error', { ip: ipTag, err: String(err?.message || err), cf_ray: cfRay });
    return jsonResp({ unlocked: false, error: '云端数据解密异常，请联系站长处理' }, 500);
  }

  logEvent('auth_success', { via: okTotp ? 'totp' : 'recovery', ip: ipTag, count: Object.keys(cards).length, cf_ray: cfRay });
  return jsonResp({
    unlocked: true,
    mode: 'totp',
    via: okTotp ? 'totp' : 'recovery',
    cards,
  });
}
