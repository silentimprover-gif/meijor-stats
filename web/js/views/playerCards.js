/**
 * playerCards.js — 「模拟选人 → 队员卡」子界面 (#/draft/cards)
 * 支持查看 60 位 S3 选手实测数据与队员性格、逐位手动勾选 13 项性格并确定锁定生成「最终版队员卡」，
 * 并支持单张最终版队员卡高清 PNG 导出 + 全部已定稿性格配置 JSON 导出/导入（便于后续全站固化上线）。
 */
import { esc, ratingBadge, diffHtml } from '../store.js';
import { playerAvatar, roleBadge } from '../components/badges.js';
import {
  DRAFT_S3_RULES, TIER_META, PLAYER_TRAIT_GROUPS, PLAYER_TRAITS, PLAYER_TRAIT_MAP, PRESET_PLAYER_TRAITS,
} from '../data/draftS3.js?v=7';

const CARDS_STORAGE_KEY = 'meijor_player_cards_v1';
const CARDS_AUTH_SESSION_KEY = 'meijor_cards_auth_v1';
const CARDS_PW_SALT = 'mjtv-cards-gate-v1::';
const CARDS_PW_HASH = '70e1110e554764da0cd513cd099deea3fbeadf91f8cddea826f7cdea72d34c0c';
const TIERS = DRAFT_S3_RULES.tiers;

function sha256PureJs(ascii) {
  const rr = (v, a) => (v >>> a) | (v << (32 - a));
  const maxW = Math.pow(2, 32);
  let res = '';
  const words = [];
  const bitLen = ascii.length * 8;
  const hash = [];
  const k = [];
  let primeCounter = 0;
  const isComposite = {};
  for (let cand = 2; primeCounter < 64; cand++) {
    if (!isComposite[cand]) {
      for (let i = 0; i < 313; i += cand) isComposite[i] = cand;
      hash[primeCounter] = (Math.pow(cand, 0.5) * maxW) | 0;
      k[primeCounter++] = (Math.pow(cand, 1 / 3) * maxW) | 0;
    }
  }
  ascii += '\x80';
  while ((ascii.length % 64) - 56) ascii += '\x00';
  for (let i = 0; i < ascii.length; i++) {
    const j = ascii.charCodeAt(i);
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (bitLen / maxW) | 0;
  words[words.length] = bitLen;
  for (let j = 0; j < words.length;) {
    const w = words.slice(j, (j += 16));
    const oldH = hash.slice(0, 8);
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15], w2 = w[i - 2];
      const a = hash[0], e = hash[4];
      const t1 = hash[7]
        + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25))
        + ((e & hash[5]) ^ ((~e) & hash[6]))
        + k[i]
        + (w[i] = (i < 16) ? w[i] : (
          w[i - 16]
          + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3))
          + w[i - 7]
          + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))
        ) | 0);
      const t2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      hash.unshift((t1 + t2) | 0);
      hash[4] = (hash[4] + t1) | 0;
      hash.length = 8;
    }
    for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldH[i]) | 0;
  }
  for (let i = 0; i < 8; i++) {
    for (let j = 3; j >= 0; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      res += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return res;
}

async function verifyCardsPassword(input) {
  const payload = CARDS_PW_SALT + String(input || '').trim();
  try {
    if (globalThis.crypto && globalThis.crypto.subtle) {
      const bytes = new TextEncoder().encode(payload);
      const buf = await globalThis.crypto.subtle.digest('SHA-256', bytes);
      const hex = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
      return hex === CARDS_PW_HASH;
    }
  } catch { /* fallback below */ }
  const utf8Ascii = unescape(encodeURIComponent(payload));
  return sha256PureJs(utf8Ascii) === CARDS_PW_HASH;
}

function isCardsUnlocked() {
  try {
    return sessionStorage.getItem(CARDS_AUTH_SESSION_KEY) === CARDS_PW_HASH.slice(0, 16);
  } catch {
    return false;
  }
}

function setCardsUnlocked(unlocked) {
  try {
    if (unlocked) sessionStorage.setItem(CARDS_AUTH_SESSION_KEY, CARDS_PW_HASH.slice(0, 16));
    else sessionStorage.removeItem(CARDS_AUTH_SESSION_KEY);
  } catch { /* ignore */ }
}

const PISTOL_WPNS = new Set(['USP-S', 'Glock-18', 'P2000', 'Desert Eagle', 'P250', 'Five-SeveN', 'Tec-9', 'CZ75-Auto', 'Dual Berettas', 'R8 Revolver']);
const SHOTGUN_WPNS = new Set(['XM1014', 'MAG-7', 'Nova', 'Sawed-Off']);
const SMG_WPNS = new Set(['MAC-10', 'MP9', 'MP7', 'MP5-SD', 'UMP-45', 'P90', 'PP-Bizon']);
const RIFLE_WPNS = new Set(['AK-47', 'M4A1-S', 'M4A4', 'Galil AR', 'FAMAS', 'AUG', 'SG 553']);

function fmtCoins(n) {
  return Number(n || 0).toLocaleString('en-US');
}

function loadCardConfigs() {
  const base = {};
  for (const [pid, cfg] of Object.entries(PRESET_PLAYER_TRAITS || {})) {
    if (cfg && typeof cfg === 'object') {
      base[pid] = {
        traits: Array.isArray(cfg.traits) ? cfg.traits.filter(id => PLAYER_TRAIT_MAP[id]) : [],
        finalized: Boolean(cfg.finalized),
        note: String(cfg.note || ''),
      };
    }
  }
  try {
    const raw = localStorage.getItem(CARDS_STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      if (saved && typeof saved === 'object') {
        for (const [pid, cfg] of Object.entries(saved)) {
          if (cfg && typeof cfg === 'object') {
            base[pid] = {
              traits: Array.isArray(cfg.traits) ? cfg.traits.filter(id => PLAYER_TRAIT_MAP[id]) : [],
              finalized: Boolean(cfg.finalized),
              note: String(cfg.note || ''),
              updatedAt: Number(cfg.updatedAt || 0),
            };
          }
        }
      }
    }
  } catch { /* ignore */ }
  return base;
}

function saveCardConfigs(cfgMap) {
  try {
    localStorage.setItem(CARDS_STORAGE_KEY, JSON.stringify(cfgMap));
  } catch { /* ignore */ }
}

function traitPillHtml(traitId, { compact = false } = {}) {
  const t = PLAYER_TRAIT_MAP[traitId];
  if (!t) return '';
  return `<span class="pc-trait-pill ${compact ? 'is-compact' : ''} is-${t.group}" style="--tr-c:${t.color};--tr-bg:${t.bg};--tr-bd:${t.bd}" title="${esc(t.desc)}">${esc(t.label)}</span>`;
}

function weaponBreakdown(p) {
  let pistol = 0, shotgun = 0, smg = 0, rifle = 0;
  for (const w of p.weapons || []) {
    if (PISTOL_WPNS.has(w.weapon)) pistol += w.kills;
    else if (SHOTGUN_WPNS.has(w.weapon)) shotgun += w.kills;
    else if (SMG_WPNS.has(w.weapon)) smg += w.kills;
    else if (RIFLE_WPNS.has(w.weapon)) rifle += w.kills;
  }
  return { pistol, shotgun, smg, rifle, awp: p.awp_kills || 0 };
}

function suggestTraitsFromData(p) {
  const wb = weaponBreakdown(p);
  const picks = [];
  if (wb.awp >= 18 || p.role?.code === 'AWP') picks.push('awp');
  else if (wb.rifle >= 45 && p.rating >= 1.0) picks.push('rifle');
  if (wb.smg >= 12) picks.push('smg');
  if (wb.shotgun >= 4) picks.push('shotgun');
  if (wb.pistol >= 16) picks.push('pistol');
  if (p.clutches_won >= 4) picks.push('clutch');
  if (p.rating >= 1.25 && p.clutches_won >= 3) picks.push('big_heart');
  if (p.kast >= 79 && p.ud_per_round >= 3.5) picks.push('diligent');
  else if (p.kast >= 80) picks.push('loyal');
  if (p.fk_diff <= -6 && p.opening_deaths >= 18) picks.push('impatient');
  return [...new Set(picks)].slice(0, 4);
}

/* ==================== PURE CANVAS 2× HD PRO PLAYER CARD PNG EXPORTER ==================== */

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function loadImgAsync(src) {
  return new Promise(resolve => {
    if (!src) { resolve(null); return; }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function exportPlayerCardPng(p, cardCfg) {
  const W = 720, H = 1040;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const tm = TIER_META[p.tier] || TIER_META.D;
  const fontStack = '"Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif';
  const monoStack = '"Cascadia Mono", "Consolas", "Bahnschrift", monospace';

  // Background metallic gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#131b24');
  bg.addColorStop(0.55, '#192431');
  bg.addColorStop(1, '#0f161e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle top accent radial glow
  const rad = ctx.createRadialGradient(W * 0.5, 190, 20, W * 0.5, 190, 340);
  rad.addColorStop(0, tm.bg.replace('0.16', '0.32'));
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, W, 520);

  // Outer card metallic frame
  drawRoundedRect(ctx, 20, 20, W - 40, H - 40, 18);
  ctx.lineWidth = 4;
  ctx.strokeStyle = tm.color;
  ctx.stroke();

  drawRoundedRect(ctx, 32, 32, W - 64, H - 64, 12);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.stroke();

  // Top header ribbon
  ctx.fillStyle = tm.color;
  drawRoundedRect(ctx, 54, 54, 118, 42, 6);
  ctx.fill();
  ctx.fillStyle = '#0d131a';
  ctx.font = `900 22px ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tm.label, 54 + 59, 54 + 22);

  // Tier rank + Brand
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9db0c4';
  ctx.font = `700 17px ${monoStack}`;
  ctx.fillText(`MJTV · 2026 鱼姚妹JOR S3`, 188, 67);
  ctx.fillStyle = '#6f849a';
  ctx.font = `600 15px ${fontStack}`;
  const subTag = p.isSub
    ? `S3 赛前替补（代${p.subFor || '南书'}）`
    : (p.withdrawnS3 ? '原选人 B 档 · 数据参考 2026 S2' : `${p.tier} 档实战 #${p.tierRank} · ${p.estPrice > 0 ? `参考估值 ${fmtCoins(p.estPrice)} 币` : '免费顺选档'}`);
  ctx.fillText(subTag, 188, 90);

  // Big Rating block top-right
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 50px ${monoStack}`;
  ctx.fillText(p.rating.toFixed(2), W - 54, 80);
  ctx.fillStyle = tm.color;
  ctx.font = `800 13px ${monoStack}`;
  ctx.fillText('MEI RATING 3.0', W - 54, 114);

  // Avatar frame
  const avSize = 188;
  const avX = (W - avSize) / 2;
  const avY = 148;
  ctx.save();
  drawRoundedRect(ctx, avX - 6, avY - 6, avSize + 12, avSize + 12, 22);
  ctx.fillStyle = tm.color;
  ctx.globalAlpha = 0.25;
  ctx.fill();
  ctx.restore();

  const avImg = await loadImgAsync(p.avatar);
  ctx.save();
  drawRoundedRect(ctx, avX, avY, avSize, avSize, 18);
  ctx.clip();
  if (avImg) {
    ctx.drawImage(avImg, avX, avY, avSize, avSize);
  } else {
    ctx.fillStyle = '#243447';
    ctx.fillRect(avX, avY, avSize, avSize);
    ctx.fillStyle = '#e2edf7';
    ctx.font = `900 72px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((p.officialName || '?')[0], avX + avSize / 2, avY + avSize / 2);
  }
  ctx.restore();

  drawRoundedRect(ctx, avX, avY, avSize, avSize, 18);
  ctx.lineWidth = 3;
  ctx.strokeStyle = tm.color;
  ctx.stroke();

  // Finalized stamp badge
  if (cardCfg.finalized) {
    drawRoundedRect(ctx, avX + avSize - 16, avY + avSize - 32, 116, 30, 5);
    ctx.fillStyle = '#14532d';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#34d399';
    ctx.stroke();
    ctx.fillStyle = '#6ee7b7';
    ctx.font = `800 14px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✓ 最终版队员卡', avX + avSize - 16 + 58, avY + avSize - 17);
  }

  // Player Name & Team Subtitle
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 38px ${fontStack}`;
  ctx.fillText(p.displayName, W / 2, 390);

  ctx.fillStyle = '#8dbbe8';
  ctx.font = `700 20px ${fontStack}`;
  ctx.fillText(`${p.teamName}（队长 ${p.captain}） · ${p.role.label}`, W / 2, 424);

  // Divider
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(54, 448);
  ctx.lineTo(W - 54, 448);
  ctx.stroke();

  // 6 Core Stats (3×2 grid)
  const statBoxes = [
    { k: 'MEI Rating', v: p.rating.toFixed(2), c: p.rating >= 1.15 ? '#34d399' : (p.rating <= 0.85 ? '#f87171' : '#ffffff') },
    { k: '场均伤害 ADR', v: p.adr.toFixed(1), c: '#ffffff' },
    { k: '回合参与 KAST', v: `${p.kast.toFixed(1)}%`, c: '#ffffff' },
    { k: '击杀比 K/D', v: p.kd.toFixed(2), c: '#ffffff' },
    { k: '爆头率 HS%', v: `${p.hs_pct.toFixed(1)}%`, c: '#ffffff' },
    { k: '残局胜 / 首杀差', v: `${p.clutches_won}胜 / ${p.fk_diff >= 0 ? '+' : ''}${p.fk_diff}`, c: '#5ca6eb' },
  ];
  const gx0 = 54, gy0 = 468, gw = 194, gh = 78, gap = 15;
  statBoxes.forEach((sb, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const bx = gx0 + col * (gw + gap);
    const by = gy0 + row * (gh + gap);
    drawRoundedRect(ctx, bx, by, gw, gh, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#8fa3b8';
    ctx.font = `600 14px ${fontStack}`;
    ctx.fillText(sb.k, bx + gw / 2, by + 26);

    ctx.fillStyle = sb.c;
    ctx.font = `900 25px ${monoStack}`;
    ctx.fillText(sb.v, bx + gw / 2, by + 60);
  });

  // Top weapons bar
  const topW = (p.weapons || []).slice(0, 3).map(w => `${w.weapon} (${w.kills})`).join('   ·   ') || '暂无武器明细';
  drawRoundedRect(ctx, 54, 656, W - 108, 42, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9db0c4';
  ctx.font = `700 15px ${fontStack}`;
  ctx.fillText(`招牌武器：${topW}`, W / 2, 682);

  // Traits section
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9db0c4';
  ctx.font = `800 16px ${fontStack}`;
  ctx.fillText('队员性格与专精词条', 54, 738);

  const traits = (cardCfg.traits || []).map(id => PLAYER_TRAIT_MAP[id]).filter(Boolean);
  if (!traits.length) {
    ctx.fillStyle = '#64748b';
    ctx.font = `600 16px ${fontStack}`;
    ctx.fillText('尚未设定队员性格词条', 54, 778);
  } else {
    let tx = 54, ty = 758;
    const maxRight = W - 54;
    ctx.font = `800 18px ${fontStack}`;
    for (const tr of traits) {
      const tw = Math.ceil(ctx.measureText(tr.label).width) + 34;
      if (tx + tw > maxRight) {
        tx = 54;
        ty += 46;
      }
      if (ty > 900) break;
      drawRoundedRect(ctx, tx, ty, tw, 36, 6);
      ctx.fillStyle = tr.bg;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = tr.color;
      ctx.stroke();

      ctx.fillStyle = tr.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tr.label, tx + tw / 2, ty + 19);
      tx += tw + 10;
    }
  }

  // Optional custom note
  if (cardCfg.note) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `italic 600 16px ${fontStack}`;
    const trimmed = cardCfg.note.length > 38 ? `${cardCfg.note.slice(0, 38)}…` : cardCfg.note;
    ctx.fillText(`“${trimmed}”`, 54, 938);
  }

  // Footer
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#64748b';
  ctx.font = `700 14px ${monoStack}`;
  ctx.fillText('MJTV · 妹JOR 数据台 · OFFICIAL S3 PLAYER CARD', W / 2, H - 46);

  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = `${p.officialName}_MJTV_S3_队员卡.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/* ==================== RENDER PLAYER CARDS SUBVIEW ==================== */

export function renderPlayerCardsTab(mount, s3Db, pool) {
  const cardList = pool.cardAll || pool.all;
  const cardById = pool.cardById || pool.byId;
  const totalCount = cardList.length;

  let configs = loadCardConfigs();
  let viewMode = 'studio'; // 'studio' | 'showcase'
  let filterTier = 'ALL';
  let filterTeam = 'ALL';
  let filterStatus = 'ALL'; // 'ALL' | 'finalized' | 'pending'
  let sortMode = 'tier'; // 'tier' | 'rating' | 'team'
  let searchQ = '';
  let selectedId = pool.byTier.S[3]?.id || cardList[0]?.id; // 默认定位颜七或首位
  let statusFlash = '';
  let importOpen = false;

  const getCfg = pid => configs[pid] || { traits: [], finalized: false, note: '' };
  const setCfg = (pid, patch) => {
    const cur = getCfg(pid);
    configs[pid] = { ...cur, ...patch, updatedAt: Date.now() };
    saveCardConfigs(configs);
  };

  function getFilteredPool() {
    const q = searchQ.trim().toLowerCase();
    return cardList
      .filter(p => filterTier === 'ALL' || p.tier === filterTier)
      .filter(p => filterTeam === 'ALL' || p.teamId === filterTeam)
      .filter(p => {
        const cfg = getCfg(p.id);
        if (filterStatus === 'finalized') return cfg.finalized;
        if (filterStatus === 'pending') return !cfg.finalized;
        return true;
      })
      .filter(p => {
        if (!q) return true;
        const cfg = getCfg(p.id);
        const traitText = cfg.traits.map(id => PLAYER_TRAIT_MAP[id]?.label || '').join(' ');
        return (
          p.officialName.toLowerCase().includes(q)
          || p.displayName.toLowerCase().includes(q)
          || p.gameName.toLowerCase().includes(q)
          || p.teamName.toLowerCase().includes(q)
          || p.captain.toLowerCase().includes(q)
          || traitText.toLowerCase().includes(q)
        );
      })
      .slice()
      .sort((a, b) => {
        if (sortMode === 'rating') return (b.rating - a.rating) || (b.adr - a.adr);
        if (sortMode === 'team') return a.teamId.localeCompare(b.teamId) || (TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier)) || (a.order - b.order);
        return (TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier)) || (a.order - b.order);
      });
  }

  function renderProCardPreview(p, cfg) {
    const tm = TIER_META[p.tier] || TIER_META.D;
    const topW = (p.weapons || []).slice(0, 3);
    const tierSub = p.isSub ? 'S3替补' : (p.withdrawnS3 ? 'S2参考' : `${p.tier}#${p.tierRank}`);
    const priceTag = p.isSub
      ? 'S3 替补出战'
      : (p.withdrawnS3 ? '原选人 · S2参考' : (p.estPrice > 0 ? `估 ${fmtCoins(p.estPrice)}` : '免费顺选'));
    return `
      <div class="pc-pro-card is-${p.tier.toLowerCase()} ${cfg.finalized ? 'is-final' : ''}" style="--t-c:${tm.color};--t-bg:${tm.bg};--t-bd:${tm.bd}">
        <div class="pc-pro-top">
          <div class="pc-pro-tier-badge">
            <span class="pc-pro-tier-lbl">${tm.label}</span>
            <span class="pc-pro-rank mono">${esc(tierSub)}</span>
          </div>
          <div class="pc-pro-rating-box">
            <span class="pc-pro-rating-num mono">${p.rating.toFixed(2)}</span>
            <span class="pc-pro-rating-sub">${p.withdrawnS3 ? 'S2 RATING' : 'MEI RATING'}</span>
          </div>
        </div>

        <div class="pc-pro-hero">
          <div class="pc-pro-av-wrap">
            ${playerAvatar(p, 'lg', p.teamColor)}
            ${cfg.finalized ? '<span class="pc-final-stamp">✓ 最终版</span>' : '<span class="pc-draft-stamp">性格编辑中</span>'}
          </div>
          <div class="pc-pro-identity">
            <div class="pc-pro-name">${esc(p.displayName)}</div>
            <div class="pc-pro-team">${esc(p.teamName)} · 队长 ${esc(p.captain)}</div>
            <div class="pc-pro-tags-row">
              ${roleBadge(p.role)}
              <span class="pc-est-tag mono">${esc(priceTag)}</span>
            </div>
          </div>
        </div>

        <div class="pc-pro-stats">
          <div class="pc-st-cell"><span>ADR</span><strong class="mono">${p.adr.toFixed(1)}</strong></div>
          <div class="pc-st-cell"><span>KAST%</span><strong class="mono">${p.kast.toFixed(1)}%</strong></div>
          <div class="pc-st-cell"><span>K/D</span><strong class="mono">${p.kd.toFixed(2)}</strong></div>
          <div class="pc-st-cell"><span>HS%</span><strong class="mono">${p.withdrawnS3 ? '—' : `${p.hs_pct.toFixed(1)}%`}</strong></div>
          <div class="pc-st-cell"><span>首杀差</span><strong class="mono">${p.withdrawnS3 ? '—' : diffHtml(p.fk_diff)}</strong></div>
          <div class="pc-st-cell"><span>残局胜</span><strong class="mono">${p.withdrawnS3 ? '—' : `${p.clutches_won}/${p.clutches_att}`}</strong></div>
        </div>

        ${topW.length ? `
          <div class="pc-pro-wpns">
            <span class="txt-muted">常用武器</span>
            <span class="mono">${topW.map(w => `${esc(w.weapon)} ${w.kills}`).join(' · ')}</span>
          </div>
        ` : ''}

        <div class="pc-pro-traits">
          <div class="pc-pro-traits-h">
            <span>队员性格与专精</span>
            <span class="mono txt-muted">${cfg.traits.length} 项</span>
          </div>
          <div class="pc-pro-traits-list">
            ${cfg.traits.length
              ? cfg.traits.map(id => traitPillHtml(id)).join('')
              : '<span class="txt-muted" style="font-size:12px">请在右侧手动勾选队员性格词条…</span>'}
          </div>
          ${cfg.note ? `<div class="pc-pro-note">“${esc(cfg.note)}”</div>` : ''}
        </div>

        <div class="pc-pro-foot mono">MJTV · 2026 鱼姚妹JOR S3 · ${cfg.finalized ? 'FINAL EDITION' : 'CUSTOM DRAFT'}</div>
      </div>
    `;
  }

  function renderStudio(filtered) {
    const p = cardById.get(selectedId) || filtered[0] || cardList[0];
    if (!p) return '';
    selectedId = p.id;
    const cfg = getCfg(p.id);
    const wb = weaponBreakdown(p);
    const navList = filtered.length ? filtered : cardList;
    const curIdx = Math.max(0, navList.findIndex(x => x.id === p.id));

    return `
      <div class="box pc-studio-box" id="pcStudioBox">
        <div class="card-h">
          <h3>队员卡性格工坊 · 手动设定性格并制作最终版队员卡</h3>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn sm" id="pcPrevBtn">← 上一位</button>
            <select id="pcQuickJump" style="height:26px;max-width:230px">
              ${cardList.map(x => {
                const f = getCfg(x.id).finalized ? '✓ ' : '';
                const tag = x.isSub ? '·替补' : (x.withdrawnS3 ? '·退赛' : '');
                return `<option value="${esc(x.id)}" ${x.id === p.id ? 'selected' : ''}>${f}[${x.tier}档${tag}] ${esc(x.displayName)} (${x.rating.toFixed(2)})</option>`;
              }).join('')}
            </select>
            <button type="button" class="btn sm" id="pcNextBtn">下一位 →</button>
          </div>
        </div>
        <div class="card-b">
          <div class="pc-studio-grid">
            <!-- 左侧：实时高清队员卡预览 -->
            <div class="pc-preview-col">
              ${renderProCardPreview(p, cfg)}
              <div class="pc-preview-actions">
                <button type="button" class="btn primary" id="pcDownloadPngBtn" style="flex:1;justify-content:center">⬇ 下载本张最终版队员卡 PNG</button>
                <a href="${esc(p.profileHref)}" class="btn sm">${p.hasS3Profile ? '查看详情页 →' : '查看退赛公告 →'}</a>
              </div>
            </div>

            <!-- 右侧：数据参考 + 19 项性格手动选择器 -->
            <div class="pc-editor-col">
              <div class="pc-editor-head">
                <div>
                  <strong style="font-size:16px;color:var(--text-strong)">${esc(p.displayName)}</strong>
                  ${p.isSub ? '<span class="dr-sub-badge" style="margin-left:6px">S3替补·仅卡池</span>' : ''}
                  ${p.withdrawnS3 ? '<span class="dr-sub-badge" style="margin-left:6px">原选人·赛前退赛</span>' : ''}
                  <span class="txt-muted" style="margin-left:6px;font-size:12.5px">${esc(p.teamName)} · ${p.tier} 档 · ${p.withdrawnS3 ? `S2 历史 ${p.rounds} 回合` : `S3 出战 ${p.rounds} 回合`}</span>
                </div>
                <span class="pc-status-pill ${cfg.finalized ? 'is-done' : ''}">${cfg.finalized ? '✓ 已制作最终版队员卡' : '待确认定稿'}</span>
              </div>

              <!-- 实测数据参考条（辅助手动判断性格） -->
              <div class="pc-ref-bar">
                ${p.withdrawnS3 ? `
                  <div class="pc-ref-lbl">2026 S2 历史战绩参考（S3 赛前因不可抗力退赛，保留在 60 人选人池与队员卡池）：</div>
                  <div class="pc-ref-chips mono">
                    <span>S2 Rating <strong>${p.rating.toFixed(2)}</strong></span>
                    <span>S2 ADR <strong>${p.adr.toFixed(1)}</strong></span>
                    <span>S2 KAST <strong>${p.kast.toFixed(1)}%</strong></span>
                    <span>S2 K/D <strong>${p.kd.toFixed(2)}</strong></span>
                    <span>S2 场次 <strong>${p.matches}场 / ${p.rounds}R</strong></span>
                  </div>
                ` : `
                  <div class="pc-ref-lbl">${p.isSub ? 'S3 正赛替补实测参考（顶替南书出战，保留在队员卡池、不入选人池）：' : 'S3 正赛实测参考：'}</div>
                  <div class="pc-ref-chips mono">
                    <span>Rating <strong>${p.rating.toFixed(2)}</strong></span>
                    <span>AWP <strong>${wb.awp}杀</strong></span>
                    <span>步枪 <strong>${wb.rifle}杀</strong></span>
                    <span>吹风机 <strong>${wb.smg}杀</strong></span>
                    <span>手枪 <strong>${wb.pistol}杀</strong></span>
                    <span>喷子 <strong>${wb.shotgun}杀</strong></span>
                    <span>残局 <strong>${p.clutches_won}/${p.clutches_att}</strong></span>
                    <span>3K/4K/5K <strong>${p.multi_kills.k3}/${p.multi_kills.k4}/${p.multi_kills.k5}</strong></span>
                    <span>道具伤 <strong>${p.ud_per_round.toFixed(1)}/r</strong></span>
                  </div>
                `}
              </div>

              <!-- 三大性格分类点选区 -->
              <div class="pc-trait-groups">
                ${PLAYER_TRAIT_GROUPS.map(grp => {
                  const list = PLAYER_TRAITS.filter(t => t.group === grp.id);
                  return `
                    <div class="pc-tgrp">
                      <div class="pc-tgrp-h">
                        <strong>${esc(grp.label)}</strong>
                        <span class="txt-muted">${esc(grp.sub)}</span>
                      </div>
                      <div class="pc-tgrp-chips">
                        ${list.map(tr => {
                          const active = cfg.traits.includes(tr.id);
                          return `
                            <button type="button" class="pc-trait-btn ${active ? 'is-selected' : ''} is-${tr.group}" data-toggle-trait="${esc(tr.id)}" style="--tr-c:${tr.color};--tr-bg:${tr.bg};--tr-bd:${tr.bd}" title="${esc(tr.desc)}">
                              <span class="pc-tb-chk">${active ? '✓' : '+'}</span>
                              <span>${esc(tr.label)}</span>
                            </button>
                          `;
                        }).join('')}
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>

              <div class="pc-note-row">
                <label for="pcNoteInput" class="txt-sec" style="font-size:12.5px;white-space:nowrap">卡面短评（选填）</label>
                <input type="text" id="pcNoteInput" value="${esc(cfg.note)}" maxlength="42" placeholder="可留空，或输入一句 15–30 字队员评价展示在卡面底部…" />
              </div>

              <div class="pc-confirm-bar">
                <button type="button" class="btn primary" id="pcFinalizeBtn">${cfg.finalized ? '✓ 更新最终版队员卡' : '✓ 确定制作最终版队员卡'}</button>
                <button type="button" class="btn" id="pcFinalizeNextBtn">✓ 确定并编辑下一位 →</button>
                <button type="button" class="btn sm" id="pcAutoSuggestBtn" title="仅按正赛 Demo 数据自动预勾参考，勾选后仍可自由增删">✨ 按数据预勾参考</button>
                <button type="button" class="btn sm" id="pcClearCurBtn" style="margin-left:auto">清空本卡性格</button>
              </div>
              ${statusFlash ? `<div class="pc-flash-ok">${esc(statusFlash)}</div>` : ''}
              <div class="txt-muted" style="font-size:12px;margin-top:6px">
                提示：你在此选择的性格会自动保存在本地浏览器；全部设定确认后，可点击上方「导出性格定稿 JSON」发给我，我会直接将你的定稿永久写入全站最终版队员卡。当前筛选列表第 ${curIdx + 1} / ${navList.length} 位。
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function render() {
    const filtered = getFilteredPool();
    const totalFinal = cardList.filter(p => getCfg(p.id).finalized).length;
    const totalTagged = cardList.filter(p => getCfg(p.id).traits.length > 0).length;

    mount.innerHTML = `
      <!-- 顶部进度与模式控制条 -->
      <div class="box pc-top-bar-box">
        <div class="card-b pc-top-bar">
          <div class="pc-progress-blk">
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
              <strong>最终版队员卡制作进度</strong>
              <span class="mono" style="color:var(--good);font-weight:800">已定稿 ${totalFinal} / ${totalCount} 人</span>
              <span class="txt-muted" style="font-size:12px">（60 位选人池含南书 + 替补蓝色短裙 · 已选性格 ${totalTagged} 人）</span>
            </div>
            <div class="dr-budget-bar" style="margin:5px 0 0;height:6px">
              <div class="dr-budget-fill" style="width:${(totalFinal / Math.max(1, totalCount) * 100).toFixed(1)}%;background:linear-gradient(90deg,#10b981,#34d399)"></div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap">
            <div class="seg" id="pcViewModeSeg">
              <button type="button" class="${viewMode === 'studio' ? 'is-active' : ''}" data-vmode="studio">性格编辑工坊</button>
              <button type="button" class="${viewMode === 'showcase' ? 'is-active' : ''}" data-vmode="showcase">最终版队员卡墙</button>
            </div>
            <button type="button" class="btn primary sm" id="pcExportJsonBtn">📋 导出定稿配置 JSON</button>
            <button type="button" class="btn sm" id="pcToggleImportBtn">📥 导入 JSON</button>
            <button type="button" class="btn sm" id="pcResetAllBtn">重置</button>
            <button type="button" class="btn sm" id="pcLockNowBtn" title="立即重新锁定队员卡界面">🔒 锁定</button>
          </div>
        </div>
        ${importOpen ? `
          <div class="card-b" style="border-top:1px solid var(--border);background:var(--bg-box-alt)">
            <div style="font-size:12.5px;margin-bottom:6px;color:var(--text-secondary)">粘贴之前导出的队员卡性格 JSON 配置并点击应用：</div>
            <textarea id="pcImportText" rows="3" class="pc-import-ta" placeholder='{"s_76561199681471628":{"traits":["awp","big_heart"],"finalized":true,"note":""}}'></textarea>
            <div style="display:flex;gap:8px;margin-top:6px">
              <button type="button" class="btn primary sm" id="pcApplyImportBtn">确认导入配置</button>
              <button type="button" class="btn sm" id="pcCancelImportBtn">取消</button>
            </div>
          </div>
        ` : ''}
      </div>

      ${viewMode === 'studio' ? renderStudio(filtered) : ''}

      <!-- 61 人队员卡总览墙（含南书 + 替补蓝色短裙） -->
      <div class="box" style="margin-top:10px">
        <div class="card-h">
          <h3>队员卡总览（${filtered.length}/${totalCount}）</h3>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <div class="seg" id="pcTierSeg">
              <button type="button" class="${filterTier === 'ALL' ? 'is-active' : ''}" data-ptier="ALL">全部</button>
              ${TIERS.map(t => `<button type="button" class="${filterTier === t ? 'is-active' : ''}" data-ptier="${t}">${t}</button>`).join('')}
            </div>
            <select id="pcTeamSel" style="height:26px">
              <option value="ALL">全部 12 队</option>
              ${s3Db.teams.map(t => `<option value="${esc(t.id)}" ${filterTeam === t.id ? 'selected' : ''}>${esc(t.name)} (${esc(t.captain)})</option>`).join('')}
            </select>
            <select id="pcStatusSel" style="height:26px">
              <option value="ALL" ${filterStatus === 'ALL' ? 'selected' : ''}>全部状态</option>
              <option value="finalized" ${filterStatus === 'finalized' ? 'selected' : ''}>已定稿 (${totalFinal})</option>
              <option value="pending" ${filterStatus === 'pending' ? 'selected' : ''}>待设定 (${totalCount - totalFinal})</option>
            </select>
            <select id="pcSortSel" style="height:26px">
              <option value="tier" ${sortMode === 'tier' ? 'selected' : ''}>按正式分档</option>
              <option value="rating" ${sortMode === 'rating' ? 'selected' : ''}>按 MEI Rating</option>
              <option value="team" ${sortMode === 'team' ? 'selected' : ''}>按战队分组</option>
            </select>
            <input type="search" id="pcSearchInp" value="${esc(searchQ)}" placeholder="搜索选手 / 战队 / 性格…" style="width:155px;height:26px" />
          </div>
        </div>
        <div class="card-b">
          ${filtered.length ? `
            <div class="pc-cards-grid">
              ${filtered.map(p => {
                const cfg = getCfg(p.id);
                const tm = TIER_META[p.tier];
                const isSel = viewMode === 'studio' && p.id === selectedId;
                return `
                  <div class="pc-mini-card is-${p.tier.toLowerCase()} ${cfg.finalized ? 'is-final' : ''} ${isSel ? 'is-active' : ''}" data-select-card="${esc(p.id)}" style="--t-c:${tm.color};--t-bg:${tm.bg};--t-bd:${tm.bd}">
                    <div class="pc-mc-top">
                      <span class="pc-mc-tier">${tm.label} · ${p.isSub ? '替补' : (p.withdrawnS3 ? 'S2参' : `#${p.tierRank}`)}</span>
                      ${cfg.finalized ? '<span class="pc-mc-final">✓ 最终版</span>' : '<span class="pc-mc-pending">待设定</span>'}
                      <span class="pc-mc-rt mono">${p.rating.toFixed(2)}</span>
                    </div>
                    <div class="pc-mc-hero">
                      ${playerAvatar(p, 'md', p.teamColor)}
                      <div style="flex:1;min-width:0">
                        <div class="pc-mc-name">${esc(p.displayName)}</div>
                        <div class="txt-muted" style="font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.teamName)} · ${esc(p.role.label)}</div>
                      </div>
                    </div>
                    <div class="pc-mc-stats mono">
                      <span>ADR <b>${p.adr.toFixed(0)}</b></span>
                      <span>KAST <b>${p.kast.toFixed(0)}%</b></span>
                      <span>K/D <b>${p.kd.toFixed(2)}</b></span>
                      <span>残局 <b>${p.clutches_won}</b></span>
                    </div>
                    <div class="pc-mc-traits">
                      ${cfg.traits.length
                        ? cfg.traits.map(id => traitPillHtml(id, { compact: true })).join('')
                        : '<span class="txt-muted" style="font-size:11.5px">点击选择队员性格 →</span>'}
                    </div>
                    ${viewMode === 'showcase' ? `
                      <div class="pc-mc-foot">
                        <button type="button" class="btn sm" data-edit-card="${esc(p.id)}">调整性格</button>
                        <button type="button" class="btn primary sm" data-dl-card="${esc(p.id)}">⬇ PNG</button>
                      </div>
                    ` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          ` : '<div class="txt-muted" style="text-align:center;padding:24px">当前筛选条件下暂无匹配队员卡</div>'}
        </div>
      </div>
    `;

    bindEvents(filtered);
  }

  function bindEvents(filtered) {
    const navList = filtered.length ? filtered : cardList;
    const stepPlayer = delta => {
      const idx = Math.max(0, navList.findIndex(x => x.id === selectedId));
      const next = navList[(idx + delta + navList.length) % navList.length];
      if (next) {
        selectedId = next.id;
        statusFlash = '';
        render();
      }
    };

    mount.querySelectorAll('#pcViewModeSeg button').forEach(btn => {
      btn.addEventListener('click', () => { viewMode = btn.dataset.vmode; statusFlash = ''; render(); });
    });
    mount.querySelector('#pcPrevBtn')?.addEventListener('click', () => stepPlayer(-1));
    mount.querySelector('#pcNextBtn')?.addEventListener('click', () => stepPlayer(1));
    mount.querySelector('#pcQuickJump')?.addEventListener('change', e => {
      selectedId = e.target.value;
      statusFlash = '';
      render();
    });

    // 手动勾选/取消性格
    mount.querySelectorAll('[data-toggle-trait]').forEach(btn => {
      btn.addEventListener('click', () => {
        const tid = btn.dataset.toggleTrait;
        const cur = getCfg(selectedId);
        const exists = cur.traits.includes(tid);
        const nextTraits = exists ? cur.traits.filter(x => x !== tid) : [...cur.traits, tid];
        setCfg(selectedId, { traits: nextTraits });
        statusFlash = '';
        render();
      });
    });

    mount.querySelector('#pcNoteInput')?.addEventListener('input', e => {
      setCfg(selectedId, { note: e.target.value });
      // 同步更新预览卡面底部短评，避免打字失焦
      const previewTraitsBox = mount.querySelector('.pc-pro-traits');
      if (previewTraitsBox) {
        let noteEl = previewTraitsBox.querySelector('.pc-pro-note');
        const val = e.target.value.trim();
        if (val) {
          if (!noteEl) {
            noteEl = document.createElement('div');
            noteEl.className = 'pc-pro-note';
            previewTraitsBox.appendChild(noteEl);
          }
          noteEl.textContent = `“${val}”`;
        } else if (noteEl) {
          noteEl.remove();
        }
      }
    });

    mount.querySelector('#pcFinalizeBtn')?.addEventListener('click', () => {
      const p = cardById.get(selectedId);
      setCfg(selectedId, { finalized: true });
      statusFlash = `✓ 已成功制作并锁定【${p?.displayName}】最终版队员卡！可点击左侧按钮下载高清 PNG，或继续编辑下一位。`;
      render();
    });

    mount.querySelector('#pcFinalizeNextBtn')?.addEventListener('click', () => {
      const p = cardById.get(selectedId);
      setCfg(selectedId, { finalized: true });
      const idx = Math.max(0, navList.findIndex(x => x.id === selectedId));
      const next = navList[(idx + 1) % navList.length];
      if (next) selectedId = next.id;
      statusFlash = `✓ 已定稿【${p?.displayName}】，自动切换至【${next?.displayName}】。`;
      render();
    });

    mount.querySelector('#pcAutoSuggestBtn')?.addEventListener('click', () => {
      const p = cardById.get(selectedId);
      if (!p) return;
      const suggested = suggestTraitsFromData(p);
      setCfg(selectedId, { traits: suggested });
      statusFlash = suggested.length
        ? `已按实战数据预勾 ${suggested.length} 项参考性格，你可自由增删后再点确定。`
        : '该选手数据较为均衡，请直接按你的印象手动点选性格。';
      render();
    });

    mount.querySelector('#pcClearCurBtn')?.addEventListener('click', () => {
      setCfg(selectedId, { traits: [], finalized: false, note: '' });
      statusFlash = '已清空当前队员的性格设定。';
      render();
    });

    mount.querySelector('#pcDownloadPngBtn')?.addEventListener('click', async e => {
      const btnEl = e.currentTarget;
      const p = cardById.get(selectedId);
      if (!p) return;
      if (btnEl) btnEl.textContent = '正在生成高清 PNG…';
      await exportPlayerCardPng(p, getCfg(p.id));
      if (btnEl) {
        btnEl.textContent = '✓ 已下载 PNG';
        setTimeout(() => { btnEl.textContent = '⬇ 下载本张最终版队员卡 PNG'; }, 1600);
      }
    });

    // 导出/导入/重置全部配置
    mount.querySelector('#pcExportJsonBtn')?.addEventListener('click', async e => {
      const btnEl = e.currentTarget;
      const out = {};
      for (const p of cardList) {
        const c = getCfg(p.id);
        if (c.traits.length || c.finalized || c.note) {
          out[p.id] = {
            name: p.officialName,
            tier: p.tier,
            traits: c.traits,
            traitLabels: c.traits.map(id => PLAYER_TRAIT_MAP[id]?.label || id),
            finalized: c.finalized,
            note: c.note || '',
          };
        }
      }
      const jsonText = JSON.stringify(out, null, 2);
      if (!Object.keys(out).length) {
        alert('你还没有给任何队员设定性格哦，先在下方挑选性格并确认后再导出！');
        return;
      }
      // 既复制到剪贴板，也触发 .json 文件下载
      try { await navigator.clipboard.writeText(jsonText); } catch { /* ignore */ }
      const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'meijor_s3_player_cards_traits.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (btnEl) {
        btnEl.textContent = `✓ 已复制并下载 (${Object.keys(out).length}人)`;
        setTimeout(() => { btnEl.textContent = '📋 导出定稿配置 JSON'; }, 2200);
      }
    });

    mount.querySelector('#pcToggleImportBtn')?.addEventListener('click', () => {
      importOpen = !importOpen;
      render();
    });
    mount.querySelector('#pcCancelImportBtn')?.addEventListener('click', () => {
      importOpen = false;
      render();
    });
    mount.querySelector('#pcApplyImportBtn')?.addEventListener('click', () => {
      const txt = mount.querySelector('#pcImportText')?.value?.trim() || '';
      if (!txt) return;
      try {
        const parsed = JSON.parse(txt);
        let importedCount = 0;
        for (const [pid, item] of Object.entries(parsed)) {
          if (!cardById.has(pid) || !item || typeof item !== 'object') continue;
          const validTraits = Array.isArray(item.traits) ? item.traits.filter(id => PLAYER_TRAIT_MAP[id]) : [];
          configs[pid] = {
            traits: validTraits,
            finalized: Boolean(item.finalized),
            note: String(item.note || ''),
            updatedAt: Date.now(),
          };
          importedCount += 1;
        }
        saveCardConfigs(configs);
        importOpen = false;
        statusFlash = `✓ 成功导入 ${importedCount} 位队员的性格配置！`;
        render();
      } catch {
        alert('JSON 格式有误，请检查后重试。');
      }
    });

    mount.querySelector('#pcResetAllBtn')?.addEventListener('click', () => {
      if (!confirm('确定清空本地所有队员卡性格设定并恢复初始状态吗？')) return;
      try { localStorage.removeItem(CARDS_STORAGE_KEY); } catch { /* ignore */ }
      configs = loadCardConfigs();
      statusFlash = '已重置全部本地队员卡设定。';
      render();
    });

    mount.querySelector('#pcLockNowBtn')?.addEventListener('click', () => {
      setCardsUnlocked(false);
      renderLockGate();
    });

    // 筛选事件
    mount.querySelectorAll('#pcTierSeg button').forEach(btn => {
      btn.addEventListener('click', () => { filterTier = btn.dataset.ptier; render(); });
    });
    mount.querySelector('#pcTeamSel')?.addEventListener('change', e => { filterTeam = e.target.value; render(); });
    mount.querySelector('#pcStatusSel')?.addEventListener('change', e => { filterStatus = e.target.value; render(); });
    mount.querySelector('#pcSortSel')?.addEventListener('change', e => { sortMode = e.target.value; render(); });
    mount.querySelector('#pcSearchInp')?.addEventListener('input', e => {
      searchQ = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const nextInp = mount.querySelector('#pcSearchInp');
      if (nextInp) { nextInp.focus(); nextInp.setSelectionRange(pos, pos); }
    });

    // 卡片点击
    mount.querySelectorAll('[data-select-card]').forEach(card => {
      card.addEventListener('click', e => {
        if (e.target.closest('button')) return;
        selectedId = card.dataset.selectCard;
        viewMode = 'studio';
        statusFlash = '';
        render();
        mount.querySelector('#pcStudioBox')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
    mount.querySelectorAll('[data-edit-card]').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedId = btn.dataset.editCard;
        viewMode = 'studio';
        statusFlash = '';
        render();
        mount.querySelector('#pcStudioBox')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
    mount.querySelectorAll('[data-dl-card]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const p = cardById.get(btn.dataset.dlCard);
        if (!p) return;
        await exportPlayerCardPng(p, getCfg(p.id));
      });
    });
  }

  function renderLockGate() {
    mount.innerHTML = `
      <div class="pc-lock-wrap">
        <div class="box pc-lock-card" id="pcLockCard">
          <div class="pc-lock-icon" aria-hidden="true">🔒</div>
          <h2 class="pc-lock-title">队员卡 · 访问加密</h2>
          <p class="pc-lock-desc">
            该子界面已单独开启密码保护。请输入访问密码解锁查看与编辑全部 <strong>${totalCount}</strong> 位选手队员卡（模拟选人其他板块仍对外公开）。
          </p>
          <form class="pc-lock-form" id="pcLockForm" autocomplete="off">
            <div class="pc-lock-input-row">
              <input
                type="password"
                id="pcLockInput"
                class="pc-lock-input mono"
                inputmode="numeric"
                autocomplete="new-password"
                placeholder="请输入 6 位访问密码…"
                maxlength="24"
                required
              />
              <button type="button" class="btn sm pc-lock-eye" id="pcLockEyeBtn" title="显示 / 隐藏密码" aria-label="显示或隐藏密码">👁</button>
            </div>
            <div class="pc-lock-err" id="pcLockErr" role="alert" aria-live="polite"></div>
            <button type="submit" class="btn primary pc-lock-submit" id="pcLockSubmitBtn">🔓 解锁进入队员卡</button>
          </form>
          <div class="pc-lock-foot">
            <span class="txt-muted">当前标签页关闭后将自动重新锁定</span>
            <a href="#/draft" class="inline-link">← 返回模拟选人大会</a>
          </div>
        </div>
      </div>
    `;

    const form = mount.querySelector('#pcLockForm');
    const inp = mount.querySelector('#pcLockInput');
    const errEl = mount.querySelector('#pcLockErr');
    const cardEl = mount.querySelector('#pcLockCard');
    const eyeBtn = mount.querySelector('#pcLockEyeBtn');

    if (inp) setTimeout(() => inp.focus(), 30);

    eyeBtn?.addEventListener('click', () => {
      if (!inp) return;
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      eyeBtn.textContent = show ? '🙈' : '👁';
      inp.focus();
    });

    inp?.addEventListener('input', () => {
      if (errEl) errEl.textContent = '';
    });

    form?.addEventListener('submit', async e => {
      e.preventDefault();
      const val = inp ? inp.value.trim() : '';
      if (!val) {
        if (errEl) errEl.textContent = '请输入访问密码';
        inp?.focus();
        return;
      }
      const ok = await verifyCardsPassword(val);
      if (ok) {
        setCardsUnlocked(true);
        render();
      } else {
        if (errEl) errEl.textContent = '密码错误，请重新输入';
        if (cardEl) {
          cardEl.classList.remove('is-shake');
          void cardEl.offsetWidth;
          cardEl.classList.add('is-shake');
        }
        if (inp) {
          inp.value = '';
          inp.focus();
        }
      }
    });
  }

  if (isCardsUnlocked()) {
    render();
  } else {
    renderLockGate();
  }
}
