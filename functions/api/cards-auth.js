/**
 * functions/api/cards-auth.js — Cloudflare Pages Function for MJTV Dynamic TOTP Auth
 *
 * Server-side RFC 6238 TOTP (6-digit, 30s, HMAC-SHA1, ±1 step drift tolerance) + emergency recovery code.
 * Envelope encryption architecture:
 *   - All 61 finalized player cards in draftS3.js are encrypted with a 256-bit random key (CARDS_DATA_KEY)
 *     that NEVER enters GitHub or frontend source code, making offline brute-force impossible.
 *   - Only after Cloudflare's edge verifies the user's live 6-digit phone TOTP (or emergency recovery code)
 *     does this function return `decryptKey` over HTTPS (Cache-Control: no-store) for in-memory decryption.
 *
 * Required Cloudflare Pages encrypted secrets:
 *   - CARDS_TOTP_SECRET   : 160-bit Base32 TOTP shared secret (bound to WeChat 腾讯身份验证器)
 *   - CARDS_DATA_KEY      : 256-bit hex decryption key for ENCRYPTED_PLAYER_CARDS
 *   - CARDS_RECOVERY_HASH : Salted SHA-256 hex digest of emergency recovery code (optional)
 */

const RECOVERY_SALT = 'mjtv-rec-v1::';
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function jsonResp(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      'Pragma': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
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

export async function onRequestGet(context) {
  const { env } = context;
  const configured = Boolean(env.CARDS_TOTP_SECRET && env.CARDS_DATA_KEY);
  return jsonResp({ mode: 'totp', configured });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const cfRay = request.headers.get('cf-ray') || '';

  if (!env.CARDS_TOTP_SECRET || !env.CARDS_DATA_KEY) {
    logEvent('config_missing', { method: 'POST', cf_ray: cfRay });
    return jsonResp({ unlocked: false, error: '云端动态密码尚未配置完成，请联系站长。' }, 503);
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return jsonResp({ unlocked: false, error: '请求格式无效' }, 400);
  }

  const code = String(body.code || '').trim();
  if (!code) {
    return jsonResp({ unlocked: false, error: '请输入腾讯身份验证器当前显示的 6 位动态密码' }, 400);
  }

  const okTotp = await verifyTotp(code, env.CARDS_TOTP_SECRET);
  const okRecovery = !okTotp && await verifyRecoveryCode(code, env.CARDS_RECOVERY_HASH);

  if (!okTotp && !okRecovery) {
    await new Promise(r => setTimeout(r, 350));
    logEvent('auth_failed', { cf_ray: cfRay });
    return jsonResp(
      { unlocked: false, error: '动态密码错误或已过期，请查看腾讯身份验证器最新 6 位数字' },
      401,
    );
  }

  logEvent('auth_success', { via: okTotp ? 'totp' : 'recovery', cf_ray: cfRay });
  return jsonResp({
    unlocked: true,
    mode: 'totp',
    via: okTotp ? 'totp' : 'recovery',
    decryptKey: env.CARDS_DATA_KEY,
  });
}
