/**
 * matchReplay2d.js — CS2 2D 战队回合动态战术回放引擎 (MJTV · 独立大板块影院级版)
 * 特性：
 *  - 独立宽幅 2D 战术回放台 (#/replays)，2D 地图等比 1:1 放大至最大画幅并支持一键适应一屏与原生全屏
 *  - 左右两侧完全对齐 CS2 赛事直播 HUD 样式：左侧 T 进攻方 (1–5 金黄血条) / 右侧 CT 防守方 (6–9,0 天蓝血条镜像)
 *  - 实时整图累计 K / D、经济、护甲/头盔、拆弹钳、C4、武器与道具剪影（手中持械高亮白 / 背负暗色剪影）
 *  - 阵亡叉按阵营区分：T 阵亡黄色叉 / CT 阵亡蓝色叉
 *  - 五类投掷物（烟雾弹 / 闪光弹 / 高爆手雷 / 燃烧瓶·弹 / 诱饵弹）在 2D 地图上以不同外形绘制，弹道与爆开特效均按 T(黄) / CT(蓝) 区分颜色
 *  - de_nuke 上下层双平面图同屏实时联动展示
 */
import { esc } from '../store.js';
import { teamMonogram } from './badges.js';

let _replayIndexPromise = null;
const _replayCache = new Map();
const _radarImgCache = new Map();

export function loadReplayIndex() {
  if (!_replayIndexPromise) {
    _replayIndexPromise = fetch('data/replays/index.json', { cache: 'no-cache' })
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      });
  }
  return _replayIndexPromise;
}

export function loadReplayData(replayId) {
  if (!_replayCache.has(replayId)) {
    const p = fetch(`data/replays/${encodeURIComponent(replayId)}.json`, { cache: 'no-cache' })
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      });
    _replayCache.set(replayId, p);
  }
  return _replayCache.get(replayId);
}

function loadRadarImg(src) {
  if (!_radarImgCache.has(src)) {
    _radarImgCache.set(src, new Promise((resolve, reject) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => resolve(im);
      im.onerror = reject;
      im.src = src;
    }));
  }
  return _radarImgCache.get(src);
}

// ==================== FORMAT & BUY-TYPE HELPERS ====================
function fmtClock(sec) {
  const s = Math.max(0, sec);
  const mm = Math.floor(s / 60);
  const ss = Math.floor(s % 60);
  return `${mm}:${ss < 10 ? '0' : ''}${ss}`;
}

function fmtMoney(v) {
  return `$${Number(v || 0).toLocaleString('en-US')}`;
}

function fmtMoneyHud(v) {
  return `$${Number(v || 0).toLocaleString('en-US').replace(/,/g, ' ')}`;
}

function buyTierBadge(eqVal, isPistol) {
  if (isPistol) return { txt: '手枪局', cls: 'is-pistol' };
  if (eqVal >= 20000) return { txt: '满起', cls: 'is-full' };
  if (eqVal >= 12500) return { txt: '半起/强起', cls: 'is-force' };
  if (eqVal >= 6500) return { txt: '轻起', cls: 'is-semi' };
  return { txt: 'Eco', cls: 'is-eco' };
}

function reasonLabel(r) {
  if (r === 'defuse') return '拆除 C4';
  if (r === 'bomb') return 'C4 爆炸';
  if (r === 'time') return '时间耗尽';
  return '全歼对手';
}

function reasonIcon(r) {
  if (r === 'defuse') return '✂';
  if (r === 'bomb') return '💣';
  if (r === 'time') return '⏱';
  return '✕';
}

function lerpAngleDeg(a, b, f) {
  const d = ((b - a + 540) % 360) - 180;
  return (a + d * f + 360) % 360;
}

// ==================== ESL / CS2 BROADCAST HUD SVG ICONS ====================
const SVG_KILL = '<svg class="rp-hud-ico" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.3" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="8" cy="8" r="1.4" fill="currentColor"/><path d="M8 1.2v3M8 11.8v3M1.2 8h3M11.8 8h3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

const SVG_SKULL = '<svg class="rp-hud-ico" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 1.6C4.7 1.6 2.4 3.9 2.4 7c0 1.9.9 3.5 2.3 4.4V13c0 .6.4 1 1 1h.7v-1.3h.9V14h1.4v-1.3h.9V14h.7c.6 0 1-.4 1-1v-1.6c1.4-.9 2.3-2.5 2.3-4.4 0-3.1-2.3-5.4-5.6-5.4zM5.8 8.7a1.35 1.35 0 1 1 0-2.7 1.35 1.35 0 0 1 0 2.7zm4.4 0a1.35 1.35 0 1 1 0-2.7 1.35 1.35 0 0 1 0 2.7z"/></svg>';

const SVG_HP_PLUS = '<svg class="rp-hp-plus" viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M6.2 2h3.6v4.2H14v3.6H9.8V14H6.2V9.8H2V6.2h4.2z"/></svg>';

const SVG_KIT = '<svg class="rp-kit-svg" viewBox="0 0 20 18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M3.5 3.5l6.2 5.7M16.5 3.5l-6.2 5.7M9.7 9.2l4.8 6.4M10.3 9.2l-4.8 6.4"/><circle cx="10" cy="9" r="1.5" fill="currentColor"/></svg>';

function hudArmorSvg(hasHelm) {
  if (hasHelm) {
    return '<svg class="rp-arm-svg" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 1.4L2.5 3.6v4.3c0 3.3 2.3 5.9 5.5 6.8 3.2-.9 5.5-3.5 5.5-6.8V3.6L8 1.4zm0 2.4c1.6 0 2.9 1.1 3.1 2.7H4.9C5.1 4.9 6.4 3.8 8 3.8zm-2.3 4h4.6v1.4c0 1.2-1 2.2-2.3 2.5-1.3-.3-2.3-1.3-2.3-2.5V7.8z"/></svg>';
  }
  return '<svg class="rp-arm-svg" viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" d="M8 1.8L2.9 3.8v4c0 3 2.1 5.4 5.1 6.3 3-.9 5.1-3.3 5.1-6.3v-4L8 1.8z"/></svg>';
}

function hudUtilSvg(kind, { isCt = false, active = false } = {}) {
  const cls = `rp-u-svg is-${kind} ${active ? 'is-active' : ''}`;
  if (kind === 'he') {
    return `<svg class="${cls}" viewBox="0 0 14 18" title="高爆手雷 (HE)"><path fill="currentColor" d="M5.5 1.5h3v1.8h-3zM8.5 2.2h2.2l1.2 2.4-1 .5-.9-1.7H8.5z"/><ellipse cx="7" cy="10.2" rx="4.7" ry="5.8" fill="currentColor"/><path d="M3.2 8.4h7.6M3.2 11.8h7.6" stroke="#11151b" stroke-width="1.1"/></svg>`;
  }
  if (kind === 'smoke') {
    return `<svg class="${cls}" viewBox="0 0 12 18" title="烟雾弹 (Smoke)"><path fill="currentColor" d="M4.2 1.2h3.6v2H4.2zM7.8 2h1.6l.8 2.8-.9.3-.6-2H7.8z"/><rect x="2.6" y="3.6" width="6.8" height="12.6" rx="1.6" fill="currentColor"/><rect x="2.6" y="6.8" width="6.8" height="2" fill="#11151b" opacity="0.6"/></svg>`;
  }
  if (kind === 'flash') {
    const rays = active
      ? '<path stroke="currentColor" stroke-width="1.2" stroke-linecap="round" d="M1.2 4.5l1.6 1M12.8 4.5l-1.6 1M1 8.5h1.8M11.2 8.5H13M1.8 12.2l1.4-.9M12.2 12.2l-1.4-.9"/>'
      : '';
    return `<svg class="${cls}" viewBox="0 0 14 18" title="闪光弹 (Flash)">${rays}<path fill="currentColor" d="M5.2 1.4h3.6v1.8H5.2z"/><rect x="4.1" y="3.6" width="5.8" height="12.6" rx="1.4" fill="currentColor"/><rect x="4.1" y="6.4" width="5.8" height="1.5" fill="#11151b" opacity="0.65"/><rect x="4.1" y="11.6" width="5.8" height="1.5" fill="#11151b" opacity="0.65"/></svg>`;
  }
  if (kind === 'molo') {
    if (isCt) {
      // CT 燃烧弹 (Incendiary canister with flame emblem — matches b1t in reference image 2)
      return `<svg class="${cls}" viewBox="0 0 13 18" title="燃烧弹 (Incendiary)"><path fill="currentColor" d="M4.6 1.2h3.8v1.9H4.6z"/><rect x="2.5" y="3.4" width="8" height="13" rx="1.5" fill="currentColor"/><path fill="#11151b" d="M6.5 6.2c.8 1.5 2 2.4 2 4a2 2 0 1 1-4 0c0-1 .5-2 1.2-2.7.1.7.5 1.1.9 1.2-.1-.9-.3-1.7-.1-2.5z"/></svg>`;
    }
    // T 燃烧瓶 (Molotov glass bottle + flame)
    return `<svg class="${cls}" viewBox="0 0 13 18" title="燃烧瓶 (Molotov)"><path fill="currentColor" d="M6.6.8c1.1 1.2 1.4 2.2.7 3.1-.4.5-1 .6-1.4.2-.6-.6-.2-1.8.7-3.3zM5.2 4.3h2.6v2.6l2.1 2.5v6.4c0 .8-.6 1.4-1.4 1.4h-4c-.8 0-1.4-.6-1.4-1.4V9.4l2.1-2.5V4.3z"/></svg>`;
  }
  if (kind === 'decoy') {
    return `<svg class="${cls}" viewBox="0 0 14 18" title="诱饵弹 (Decoy)"><rect x="4.9" y="3.2" width="4.2" height="13" rx="1.2" fill="currentColor"/><path fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" d="M3 6.2a4.5 4.5 0 0 0 0 5.6M11 6.2a4.5 4.5 0 0 1 0 5.6"/></svg>`;
  }
  if (kind === 'c4') {
    return `<svg class="${cls} is-c4" viewBox="0 0 16 14" title="C4 炸弹"><rect x="1.5" y="2.2" width="13" height="9.6" rx="1.8" fill="currentColor"/><rect x="4.2" y="4.5" width="7.6" height="3.2" rx="0.6" fill="#11151b"/><circle cx="11.2" cy="9.7" r="1" fill="#ef4444"/></svg>`;
  }
  return '';
}

/**
 * Crisp CS2 side-profile weapon silhouettes (drawn pointing LEFT for CT Image 2; T mirrors via CSS scaleX(-1) to point RIGHT matching Image 1)
 */
function hudWeaponSvg(wpnName) {
  const w = String(wpnName || '');
  // Snipers: AWP / SSG08 / G3SG1 / SCAR-20
  if (w === 'AWP' || w === 'SSG08' || w === 'G3SG1' || w === 'SCAR-20') {
    return '<svg class="rp-wpn-svg is-wide" viewBox="0 0 68 18" aria-hidden="true"><path fill="currentColor" d="M1 7.2h23v1.9H1zM24 5.8h17.5v1.3H24zM26 3.2h12.5v2H26zM23 7h22.5l4.2 1.2L65 6.8v7.6l-13.8-1.5-5.2-1.8h-4.5l-1 4.6h-3.6l.6-4.6h-5.8l-.8 3.6h-3.2l.4-3.6H23zM9 9.1l-3 4.8h2l2.6-4.8z"/></svg>';
  }
  // AK-47 / Galil
  if (w === 'AK-47' || w === 'Galil') {
    return '<svg class="rp-wpn-svg is-wide" viewBox="0 0 60 18" aria-hidden="true"><path fill="currentColor" d="M2 7.2h15v1.8H2zM14 5.2h3.5v2.2H14zM17 6.6h21.5l4 1.2 15.5-1.2v6.8l-14.2-1.6-4.6-1.4h-3.8l-2 5.4h-3.6l1.3-5.4h-4.2l-2.4 6.2h-4.2l2.2-6.2H17z"/></svg>';
  }
  // M4A1-S (long suppressed carbine)
  if (w === 'M4A1-S') {
    return '<svg class="rp-wpn-svg is-wide" viewBox="0 0 64 18" aria-hidden="true"><path fill="currentColor" d="M1 7.4h14.5v2.2H1zM15.5 7.8h8v1.4h-8zM22 5.4h2.4v2.6H22zM23.5 6.8h19.5v4.2h-4.2l-1 4.8h-3.3l.6-4.8h-4.5l-.9 5h-3.4l.7-5h-3.5zM31 4.2h9.5v2.2H31zM43 7.3h11.5v-1h7.5v6.4h-6.5l-1.5-2.2H43z"/></svg>';
  }
  // M4A4 / FAMAS / AUG / SG553
  if (w === 'M4A4' || w === 'FAMAS' || w === 'AUG' || w === 'SG553') {
    return '<svg class="rp-wpn-svg is-wide" viewBox="0 0 58 18" aria-hidden="true"><path fill="currentColor" d="M3 7.6h13.5v1.6H3zM15.5 5.2h2.2v2.6h-2.2zM16.5 6.6h22v4.3h-4.3l-1 4.9h-3.3l.6-4.9h-4.6l-.9 5h-3.5l.7-5h-5.7zM25.5 4.2h10v2h-10zM38.5 7.2h10v-1h7.5v6.6h-6.8l-1.5-2.2h-9.2z"/></svg>';
  }
  // Shotguns / LMGs
  if (w === 'XM1014' || w === 'MAG-7' || w === 'Nova' || w === 'Sawed-Off' || w === 'Negev' || w === 'M249') {
    return '<svg class="rp-wpn-svg is-wide" viewBox="0 0 58 18" aria-hidden="true"><path fill="currentColor" d="M2 6.8h24v2H2zM11 8.8h14v2H11zM25 6.4h17.5l4 1.6 9.5-1.2v6.6l-10.5-1.4-4-1.4h-5.5l-1.6 4.8h-3.6l1.2-4.8H25z"/></svg>';
  }
  // SMGs (MP9 / MAC-10 / MP7 / MP5-SD / UMP-45 / P90 / Bizon)
  if (w === 'MP9' || w === 'MAC-10' || w === 'MP7' || w === 'MP5-SD' || w === 'UMP-45' || w === 'P90' || w === 'Bizon') {
    return '<svg class="rp-wpn-svg is-med" viewBox="0 0 42 18" aria-hidden="true"><path fill="currentColor" d="M3 6.2h9v2H3zM11 4.8h18.5v5.2h-4.5l-1.2 6h-3.5l1-6h-3.6l-1.4 5.2h-3.4l1.1-5.2H11zM29.5 6h9.5v4.6h-3V7.6h-6.5z"/></svg>';
  }
  // Silenced Pistol (USP-S)
  if (w === 'USP-S') {
    return '<svg class="rp-wpn-svg is-sm" viewBox="0 0 36 18" aria-hidden="true"><path fill="currentColor" d="M2 5.4h11v2.6H2zM13 4.8h16.5v4.4h-4.2l1.8 6.8h-4.5l-2-6.8H13z"/></svg>';
  }
  // Heavy Pistol (Deagle / R8)
  if (w === 'Deagle' || w === 'R8') {
    return '<svg class="rp-wpn-svg is-sm" viewBox="0 0 34 18" aria-hidden="true"><path fill="currentColor" d="M4 4.2h23v5H22l2.2 7h-5.4l-2.3-7H9.5V6.6H4z"/></svg>';
  }
  // Standard Pistols (Glock / P250 / P2000 / Tec-9 / 5-7 / CZ75 / Dualies)
  if (w === 'Glock' || w === 'P250' || w === 'P2000' || w === 'Tec-9' || w === '5-7' || w === 'CZ75' || w === 'Dualies') {
    return '<svg class="rp-wpn-svg is-sm" viewBox="0 0 30 18" aria-hidden="true"><path fill="currentColor" d="M5 4.8h19.5v4.6h-4.5l1.9 6.6h-4.8l-2-6.6H5z"/></svg>';
  }
  // Knife / Zeus / fallback
  if (w === 'Knife' || w === 'Zeus') {
    return '<svg class="rp-wpn-svg is-sm" viewBox="0 0 34 18" aria-hidden="true"><path fill="currentColor" d="M3 10.6c5.5-4.4 12.2-6 18.8-5.4l1 2.8-4.2 1.2L30 8.5l1 2.6-10.6 1.6-2-1.8c-4.8 1-10.2.8-15.4-.3z"/></svg>';
  }
  return '';
}

function wpnToUtilKind(wpnName) {
  const w = String(wpnName || '');
  if (w === 'Smoke') return 'smoke';
  if (w === 'Flash') return 'flash';
  if (w === 'HE') return 'he';
  if (w === 'Molotov' || w === 'Incendiary') return 'molo';
  if (w === 'Decoy') return 'decoy';
  if (w === 'C4') return 'c4';
  return '';
}

/**
 * Precompute cumulative map K/D before each round once per replay
 */
function ensureReplayCareerTotals(replay) {
  if (replay._career) return replay._career;
  const nP = (replay.players || []).length;
  const nR = (replay.rounds || []).length;
  const baseK = new Array(nR);
  const baseD = new Array(nR);
  const accK = new Array(nP).fill(0);
  const accD = new Array(nP).fill(0);
  for (let ri = 0; ri < nR; ri++) {
    baseK[ri] = accK.slice();
    baseD[ri] = accD.slice();
    const kills = replay.rounds[ri].kills || [];
    for (const k of kills) {
      const ki = k[7];
      const vi = k[8];
      if (ki >= 0 && ki < nP && ki !== vi) accK[ki]++;
      if (vi >= 0 && vi < nP) accD[vi]++;
    }
  }
  replay._career = { baseK, baseD };
  return replay._career;
}

/**
 * Reconstruct per-frame gear state lookup tables once per round.
 * Slot numbering matches Image 1 & Image 2:
 *  - Left T side: 1, 2, 3, 4, 5
 *  - Right CT side: 6, 7, 8, 9, 0
 */
function ensureRoundPrepared(round, playersCount, weapons) {
  if (round._prep) return round._prep;
  const nF = round.frames.length;

  const ctIndices = [];
  const tIndices = [];
  const sideByPi = new Array(playersCount).fill(0);
  const startByPi = new Array(playersCount).fill(null);
  for (const ps of (round.p_start || [])) {
    const pi = ps[0];
    const sd = ps[1];
    sideByPi[pi] = sd;
    startByPi[pi] = ps;
    if (sd === 1) ctIndices.push(pi);
    else tIndices.push(pi);
  }
  const slotLabelByPi = new Array(playersCount).fill('');
  tIndices.forEach((pi, i) => { slotLabelByPi[pi] = String(i + 1); });
  ctIndices.forEach((pi, i) => { slotLabelByPi[pi] = i === 4 ? '0' : String(6 + i); });

  const gearByFrame = new Array(nF);
  for (const ev of (round.gear_ev || [])) {
    const fi = Math.max(0, Math.min(nF - 1, ev[0]));
    if (!gearByFrame[fi]) gearByFrame[fi] = [];
    gearByFrame[fi].push(ev);
  }

  const gearSnap = new Array(nF);
  const cur = new Array(playersCount);
  for (let pi = 0; pi < playersCount; pi++) {
    const ps = startByPi[pi];
    if (ps) {
      const disp = ps[7] || ps[8] || 0;
      const fl = (ps[5] ? 16 : 0) | (ps[6] ? 32 : 0) | (round.bomber === pi ? 8 : 0);
      cur[pi] = [disp, disp, fl, Math.round(ps[2] / 50), ps[4], ps[9]];
    } else {
      cur[pi] = [0, 0, 0, 0, 0, 0];
    }
  }
  for (let fi = 0; fi < nF; fi++) {
    const evs = gearByFrame[fi];
    if (evs) {
      for (const e of evs) {
        cur[e[1]] = [e[2], e[3], e[4], e[5], e[6], e[7]];
      }
    }
    gearSnap[fi] = cur.slice();
  }

  const prep = {
    ctIndices,
    tIndices,
    sideByPi,
    slotLabelByPi,
    startByPi,
    gearSnap,
    weapons,
  };
  round._prep = prep;
  return prep;
}

// ==================== 60FPS CANVAS RENDERER ====================
function drawCrossMark(ctx, x, y, r, color, lw = 2.5) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(7, 10, 16, 0.94)';
  ctx.lineWidth = lw + 2.4;
  ctx.beginPath();
  ctx.moveTo(x - r, y - r);
  ctx.lineTo(x + r, y + r);
  ctx.moveTo(x + r, y - r);
  ctx.lineTo(x - r, y + r);
  ctx.stroke();

  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(x - r, y - r);
  ctx.lineTo(x + r, y + r);
  ctx.moveTo(x + r, y - r);
  ctx.lineTo(x - r, y + r);
  ctx.stroke();
  ctx.restore();
}

/**
 * Draw 5 distinct grenade silhouettes directly on the 2D tactical map, color-coded by T (Gold) vs CT (Blue)
 */
function drawNadeShape(ctx, x, y, tp, isCt, s = 1, alpha = 1) {
  const mainCol = isCt ? '#38bdf8' : '#facc15';
  const hiCol = isCt ? '#e0f2fe' : '#fef9c3';
  const darkOut = 'rgba(8, 12, 18, 0.94)';

  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (tp === 'smoke') {
    // Tall cylindrical canister + top cap & side lever
    const w = 6.2 * s;
    const h = 10.6 * s;
    ctx.fillStyle = mainCol;
    ctx.strokeStyle = darkOut;
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2 + 1.2 * s, w, h - 1.2 * s, 1.8 * s);
    ctx.fill();
    ctx.stroke();
    // Top cap
    ctx.fillStyle = hiCol;
    ctx.beginPath();
    ctx.roundRect(-w * 0.34, -h / 2 - 1.2 * s, w * 0.68, 2.5 * s, 0.8 * s);
    ctx.fill();
    ctx.stroke();
    // Side stripe
    ctx.fillStyle = darkOut;
    ctx.fillRect(-w / 2 + 0.8 * s, -0.8 * s, w - 1.6 * s, 1.8 * s);
  } else if (tp === 'flash') {
    // Slender flash cylinder + pin ring + 4 corner glints
    const w = 4.8 * s;
    const h = 10.2 * s;
    ctx.fillStyle = hiCol;
    ctx.strokeStyle = darkOut;
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2 + 0.8 * s, w, h - 0.8 * s, 1.3 * s);
    ctx.fill();
    ctx.stroke();
    // Colored twin bands
    ctx.fillStyle = mainCol;
    ctx.fillRect(-w / 2 + 0.6 * s, -2.2 * s, w - 1.2 * s, 1.9 * s);
    ctx.fillRect(-w / 2 + 0.6 * s, 1.4 * s, w - 1.2 * s, 1.9 * s);
    // 4-point spark rays
    ctx.strokeStyle = mainCol;
    ctx.lineWidth = 1.25 * s;
    const r0 = 4.6 * s;
    const r1 = 7.2 * s;
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + k * (Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }
  } else if (tp === 'he') {
    // Oval pineapple frag body + fuse top & spoon
    ctx.fillStyle = mainCol;
    ctx.strokeStyle = darkOut;
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.ellipse(0, 1.1 * s, 4.6 * s, 5.4 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Fuse cap & spoon lever
    ctx.fillStyle = hiCol;
    ctx.beginPath();
    ctx.rect(-1.8 * s, -5.6 * s, 3.6 * s, 2.2 * s);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = hiCol;
    ctx.lineWidth = 1.3 * s;
    ctx.beginPath();
    ctx.moveTo(1.8 * s, -4.6 * s);
    ctx.lineTo(4.2 * s, -3.2 * s);
    ctx.lineTo(4.8 * s, -0.6 * s);
    ctx.stroke();
    // Equator notch
    ctx.strokeStyle = darkOut;
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.moveTo(-3.8 * s, 1.2 * s);
    ctx.lineTo(3.8 * s, 1.2 * s);
    ctx.stroke();
  } else if (tp === 'molo') {
    if (isCt) {
      // CT Incendiary canister + blue-white flame tip
      ctx.fillStyle = mainCol;
      ctx.strokeStyle = darkOut;
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath();
      ctx.roundRect(-3.4 * s, -2.5 * s, 6.8 * s, 8.2 * s, 1.4 * s);
      ctx.fill();
      ctx.stroke();
      // Flame crest on top
      ctx.fillStyle = hiCol;
      ctx.beginPath();
      ctx.moveTo(0, -7.8 * s);
      ctx.quadraticCurveTo(3.4 * s, -4.2 * s, 1.8 * s, -2.2 * s);
      ctx.lineTo(-1.8 * s, -2.2 * s);
      ctx.quadraticCurveTo(-3.4 * s, -4.2 * s, 0, -7.8 * s);
      ctx.fill();
      ctx.stroke();
    } else {
      // T Molotov glass bottle + amber flame tip
      ctx.fillStyle = mainCol;
      ctx.strokeStyle = darkOut;
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath();
      ctx.moveTo(-1.5 * s, -4.0 * s);
      ctx.lineTo(1.5 * s, -4.0 * s);
      ctx.lineTo(1.8 * s, -1.2 * s);
      ctx.lineTo(3.8 * s, 0.8 * s);
      ctx.lineTo(3.8 * s, 5.4 * s);
      ctx.quadraticCurveTo(3.8 * s, 6.5 * s, 2.5 * s, 6.5 * s);
      ctx.lineTo(-2.5 * s, 6.5 * s);
      ctx.quadraticCurveTo(-3.8 * s, 6.5 * s, -3.8 * s, 5.4 * s);
      ctx.lineTo(-3.8 * s, 0.8 * s);
      ctx.lineTo(-1.8 * s, -1.2 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Flame teardrop at neck
      ctx.fillStyle = hiCol;
      ctx.beginPath();
      ctx.moveTo(0.4 * s, -8.2 * s);
      ctx.quadraticCurveTo(3.0 * s, -5.5 * s, 1.2 * s, -3.8 * s);
      ctx.lineTo(-1.2 * s, -3.8 * s);
      ctx.quadraticCurveTo(-2.6 * s, -5.6 * s, 0.4 * s, -8.2 * s);
      ctx.fill();
      ctx.stroke();
    }
  } else {
    // Decoy: slim canister + left/right sound-wave arcs
    ctx.fillStyle = mainCol;
    ctx.strokeStyle = darkOut;
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.roundRect(-2.1 * s, -5.0 * s, 4.2 * s, 10.0 * s, 1.2 * s);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = hiCol;
    ctx.lineWidth = 1.3 * s;
    ctx.beginPath();
    ctx.arc(-2.5 * s, 0, 3.6 * s, Math.PI * 0.72, Math.PI * 1.28);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(2.5 * s, 0, 3.6 * s, -Math.PI * 0.28, Math.PI * 0.28);
    ctx.stroke();
  }

  ctx.restore();
}

function interpNadePos(path, t) {
  if (!path || !path.length) return null;
  if (t <= path[0][0]) return [path[0][1], path[0][2], path[0][3]];
  const last = path[path.length - 1];
  if (t >= last[0]) return [last[1], last[2], last[3]];
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    if (t >= a[0] && t <= b[0]) {
      const span = Math.max(0.001, b[0] - a[0]);
      const f = (t - a[0]) / span;
      if (a[3] !== b[3] || (Math.abs(b[1] - a[1]) + Math.abs(b[2] - a[2]) > 220)) {
        return f < 0.5 ? [a[1], a[2], a[3]] : [b[1], b[2], b[3]];
      }
      return [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3]];
    }
  }
  return [last[1], last[2], last[3]];
}

function drawReplayCanvas(canvas, radarImg, replay, round, t, opts) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  const cssSize = Math.max(280, Math.round(rect.width || 640));
  const pxSize = Math.round(cssSize * dpr);
  if (canvas.width !== pxSize || canvas.height !== pxSize) {
    canvas.width = pxSize;
    canvas.height = pxSize;
  }

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssSize, cssSize);

  // 1. Crisp 1:1 2D radar floor plan (never stretched)
  ctx.drawImage(radarImg, 0, 0, cssSize, cssSize);
  ctx.fillStyle = 'rgba(9, 13, 20, 0.20)';
  ctx.fillRect(0, 0, cssSize, cssSize);

  const toXY = (u, v) => [(u / 1000) * cssSize, (v / 1000) * cssSize];
  const prep = ensureRoundPrepared(round, replay.players.length, replay.weapons);
  const dt = replay.dt || 0.3125;
  const simT = Math.max(0, t);
  const nF = round.frames.length;
  const fExact = Math.min(nF - 1, Math.max(0, simT / dt));
  const f0 = Math.floor(fExact);
  const f1 = Math.min(nF - 1, f0 + 1);
  const frac = fExact - f0;
  const frame0 = round.frames[f0] || [];
  const frame1 = round.frames[f1] || frame0;
  const gearNow = prep.gearSnap[f0] || [];

  // worldScale = linear scale for real CS2 physical AoE radii (smoke/fire/HE)
  // uiScale = gently damped scale so dots/icons stay razor-sharp & crisp on huge theater maps!
  const worldScale = cssSize / 560;
  const uiScale = Math.pow(cssSize / 560, 0.72);

  // Interpolate alive player positions once for reuse
  const pPos = new Array(replay.players.length).fill(null);
  for (let pi = 0; pi < replay.players.length; pi++) {
    const a = frame0[pi];
    if (!a || a === 0) continue;
    const b = frame1[pi];
    let u = a[0], v = a[1], yaw = a[2] * 2, hp = a[3];
    if (b && b !== 0) {
      if (Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]) <= 180) {
        u = a[0] + (b[0] - a[0]) * frac;
        v = a[1] + (b[1] - a[1]) * frac;
        yaw = lerpAngleDeg(a[2] * 2, b[2] * 2, frac);
      }
      hp = Math.round(a[3] + (b[3] - a[3]) * frac);
    }
    const g = gearNow[pi] || [0, 0, 0, 0, 0, 0];
    pPos[pi] = { u, v, yaw, hp, dispW: g[0], actW: g[1], fl: g[2], bal: g[3] * 50, arm: g[4], um: g[5] };
  }

  // 2. Active Grenades: 5 distinct shapes + T (Gold) / CT (Blue) color-coded trails & effects
  const nades = round.nades || [];
  for (let ni = 0; ni < nades.length; ni++) {
    const nd = nades[ni];
    if (simT < nd.t0 || simT > nd.t2) continue;
    const isCt = nd.sd === 1;

    // 2a. Flight trajectory & shaped projectile while airborne
    if (simT <= nd.t1 + 0.7 && nd.path && nd.path.length > 1) {
      const trailAlpha = simT <= nd.t1 ? 0.86 : Math.max(0, 1 - (simT - nd.t1) / 0.7) * 0.52;
      if (opts.showTrails) {
        ctx.save();
        ctx.strokeStyle = isCt
          ? `rgba(56, 189, 248, ${trailAlpha})`
          : `rgba(250, 204, 21, ${trailAlpha})`;
        ctx.lineWidth = 1.9 * uiScale;
        ctx.setLineDash([5 * uiScale, 3.2 * uiScale]);
        ctx.beginPath();
        let started = false;
        let prevLv = -1;
        for (let k = 0; k < nd.path.length; k++) {
          const pt = nd.path[k];
          if (pt[0] > simT) break;
          const [px, py] = toXY(pt[1], pt[2]);
          if (!started || prevLv !== pt[3]) {
            ctx.moveTo(px, py);
            started = true;
          } else {
            ctx.lineTo(px, py);
          }
          prevLv = pt[3];
        }
        if (simT < nd.t1) {
          const curPt = interpNadePos(nd.path, simT);
          if (curPt) {
            const [cx, cy] = toXY(curPt[0], curPt[1]);
            if (started && prevLv === curPt[2]) ctx.lineTo(cx, cy);
          }
        }
        ctx.stroke();
        ctx.restore();
      }
      if (simT < nd.t1) {
        const curPt = interpNadePos(nd.path, simT);
        if (curPt) {
          const [cx, cy] = toXY(curPt[0], curPt[1]);
          drawNadeShape(ctx, cx, cy, nd.tp, isCt, 1.05 * uiScale, 0.98);
        }
      }
    }

    // 2b. Detonated effects (t1 .. t2) — all color-differentiated by CT (Blue) vs T (Yellow/Gold)!
    if (simT >= nd.t1 && simT <= nd.t2) {
      const [ex, ey] = toXY(nd.end[0], nd.end[1]);
      const elapsed = simT - nd.t1;
      const totalD = Math.max(0.1, nd.t2 - nd.t1);
      const remain = nd.t2 - simT;

      if (nd.tp === 'smoke') {
        const grow = Math.min(1, elapsed / 0.55);
        const fadeOut = Math.min(1, remain / 2.2);
        const alpha = grow * fadeOut;
        const baseR = (10 + 18.5 * grow) * worldScale;
        ctx.save();
        const grad = ctx.createRadialGradient(ex, ey, baseR * 0.12, ex, ey, baseR);
        if (isCt) {
          grad.addColorStop(0, `rgba(186, 224, 250, ${0.80 * alpha})`);
          grad.addColorStop(0.68, `rgba(96, 176, 232, ${0.58 * alpha})`);
          grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        } else {
          grad.addColorStop(0, `rgba(250, 232, 184, ${0.80 * alpha})`);
          grad.addColorStop(0.68, `rgba(232, 186, 92, ${0.56 * alpha})`);
          grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ex, ey, baseR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = isCt
          ? `rgba(56, 189, 248, ${0.78 * alpha})`
          : `rgba(250, 204, 21, ${0.78 * alpha})`;
        ctx.lineWidth = 1.8 * uiScale;
        ctx.stroke();

        // Subtle inner dashed swirl
        ctx.beginPath();
        ctx.arc(ex, ey, baseR * 0.62, 0, Math.PI * 2);
        ctx.strokeStyle = isCt
          ? `rgba(224, 242, 254, ${0.32 * alpha})`
          : `rgba(254, 249, 195, ${0.32 * alpha})`;
        ctx.lineWidth = 1.1 * uiScale;
        ctx.setLineDash([4 * uiScale, 4 * uiScale]);
        ctx.stroke();
        ctx.restore();

        // Distinct smoke canister icon at center
        drawNadeShape(ctx, ex, ey, 'smoke', isCt, 0.85 * uiScale, 0.85 * alpha);
      } else if (nd.tp === 'molo') {
        const fadeIn = Math.min(1, elapsed / 0.35);
        const fadeOut = Math.min(1, remain / 0.8);
        const alpha = fadeIn * fadeOut;
        const baseR = (21 + Math.sin(simT * 11 + ni) * 2.2) * worldScale;
        ctx.save();
        const grad = ctx.createRadialGradient(ex, ey, 2, ex, ey, baseR);
        if (isCt) {
          // CT Incendiary — electric sky-blue / ice-cyan flame zone
          grad.addColorStop(0, `rgba(224, 242, 254, ${0.84 * alpha})`);
          grad.addColorStop(0.45, `rgba(56, 189, 248, ${0.66 * alpha})`);
          grad.addColorStop(0.82, `rgba(37, 99, 235, ${0.36 * alpha})`);
          grad.addColorStop(1, 'rgba(30, 64, 175, 0)');
        } else {
          // T Molotov — blazing golden-amber / orange-yellow flame zone
          grad.addColorStop(0, `rgba(254, 249, 195, ${0.86 * alpha})`);
          grad.addColorStop(0.45, `rgba(245, 158, 11, ${0.68 * alpha})`);
          grad.addColorStop(0.82, `rgba(217, 119, 6, ${0.36 * alpha})`);
          grad.addColorStop(1, 'rgba(180, 83, 9, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ex, ey, baseR, 0, Math.PI * 2);
        ctx.fill();

        // Flickering flame perimeter polygon
        const pts = 14;
        ctx.beginPath();
        for (let k = 0; k <= pts; k++) {
          const ang = (k / pts) * Math.PI * 2;
          const wob = 1 + Math.sin(simT * 14 + k * 2.1 + ni) * 0.11;
          const rx = ex + Math.cos(ang) * baseR * 0.92 * wob;
          const ry = ey + Math.sin(ang) * baseR * 0.92 * wob;
          if (k === 0) ctx.moveTo(rx, ry);
          else ctx.lineTo(rx, ry);
        }
        ctx.closePath();
        ctx.strokeStyle = isCt
          ? `rgba(125, 211, 252, ${0.88 * alpha})`
          : `rgba(253, 224, 71, ${0.88 * alpha})`;
        ctx.lineWidth = 1.7 * uiScale;
        ctx.stroke();
        ctx.restore();

        drawNadeShape(ctx, ex, ey, 'molo', isCt, 0.88 * uiScale, 0.9 * alpha);
      } else if (nd.tp === 'he') {
        const p = Math.min(1, elapsed / totalD);
        const alpha = Math.max(0, 1 - p);
        const ringR = (6 + 27 * Math.pow(p, 0.55)) * worldScale;
        ctx.save();
        const grad = ctx.createRadialGradient(ex, ey, 1, ex, ey, ringR);
        if (isCt) {
          grad.addColorStop(0, `rgba(224, 242, 254, ${0.95 * alpha})`);
          grad.addColorStop(0.45, `rgba(56, 189, 248, ${0.72 * alpha})`);
          grad.addColorStop(1, 'rgba(37, 99, 235, 0)');
        } else {
          grad.addColorStop(0, `rgba(254, 249, 195, ${0.95 * alpha})`);
          grad.addColorStop(0.45, `rgba(245, 158, 11, ${0.72 * alpha})`);
          grad.addColorStop(1, 'rgba(217, 119, 6, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ex, ey, ringR, 0, Math.PI * 2);
        ctx.fill();

        // Jagged shockwave ring + blast polygon
        const spikes = 10;
        ctx.beginPath();
        for (let k = 0; k <= spikes * 2; k++) {
          const ang = (k / (spikes * 2)) * Math.PI * 2;
          const r = ringR * (k % 2 === 0 ? 1.04 : 0.70);
          const bx = ex + Math.cos(ang) * r;
          const by = ey + Math.sin(ang) * r;
          if (k === 0) ctx.moveTo(bx, by);
          else ctx.lineTo(bx, by);
        }
        ctx.closePath();
        ctx.strokeStyle = isCt
          ? `rgba(125, 211, 252, ${0.95 * alpha})`
          : `rgba(253, 224, 71, ${0.95 * alpha})`;
        ctx.lineWidth = (2.6 - p * 1.5) * uiScale;
        ctx.stroke();
        ctx.restore();

        if (alpha > 0.25) drawNadeShape(ctx, ex, ey, 'he', isCt, 0.9 * uiScale, alpha);
      } else if (nd.tp === 'flash') {
        const p = Math.min(1, elapsed / totalD);
        const alpha = Math.max(0, 1 - p);
        const rOut = (8 + 25 * Math.pow(p, 0.45)) * worldScale;
        ctx.save();
        const grad = ctx.createRadialGradient(ex, ey, 1, ex, ey, rOut);
        grad.addColorStop(0, `rgba(255, 255, 255, ${0.98 * alpha})`);
        if (isCt) {
          grad.addColorStop(0.45, `rgba(125, 211, 252, ${0.72 * alpha})`);
          grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        } else {
          grad.addColorStop(0.45, `rgba(253, 224, 71, ${0.72 * alpha})`);
          grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ex, ey, rOut, 0, Math.PI * 2);
        ctx.fill();

        // 8-point starburst rays colored by side
        ctx.strokeStyle = isCt
          ? `rgba(186, 230, 253, ${0.96 * alpha})`
          : `rgba(254, 240, 138, ${0.96 * alpha})`;
        ctx.lineWidth = 2.0 * uiScale;
        for (let a = 0; a < 8; a++) {
          const ang = (a * Math.PI) / 4;
          const rl = rOut * (a % 2 === 0 ? 1.18 : 0.74);
          ctx.beginPath();
          ctx.moveTo(ex + Math.cos(ang) * 3 * uiScale, ey + Math.sin(ang) * 3 * uiScale);
          ctx.lineTo(ex + Math.cos(ang) * rl, ey + Math.sin(ang) * rl);
          ctx.stroke();
        }
        ctx.restore();

        if (alpha > 0.3) drawNadeShape(ctx, ex, ey, 'flash', isCt, 0.88 * uiScale, alpha);
      } else if (nd.tp === 'decoy') {
        const fadeOut = Math.min(1, remain / 1.0);
        const pulse = (simT * 1.4 + ni * 0.37) % 1;
        const rP = (4 + 18 * pulse) * worldScale;
        ctx.save();
        ctx.strokeStyle = isCt
          ? `rgba(56, 189, 248, ${(1 - pulse) * 0.9 * fadeOut})`
          : `rgba(250, 204, 21, ${(1 - pulse) * 0.9 * fadeOut})`;
        ctx.lineWidth = 2.0 * uiScale;
        ctx.beginPath();
        ctx.arc(ex, ey, rP, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        drawNadeShape(ctx, ex, ey, 'decoy', isCt, 0.88 * uiScale, 0.92 * fadeOut);
      }
    }
  }

  // 3. Dropped / Planted C4 bomb marker
  if (round.plant_t != null && simT >= round.plant_t && round.plant_uv) {
    const [bx, by] = toXY(round.plant_uv[0], round.plant_uv[1]);
    const isDefused = round.defuse_t != null && simT >= round.defuse_t;
    const isExploded = round.explode_t != null && simT >= round.explode_t;
    ctx.save();
    if (isExploded) {
      const ep = Math.min(1, (simT - round.explode_t) / 1.6);
      const er = (14 + 62 * ep) * worldScale;
      const g = ctx.createRadialGradient(bx, by, 2, bx, by, er);
      g.addColorStop(0, `rgba(255, 251, 235, ${1 - ep})`);
      g.addColorStop(0.4, `rgba(249, 115, 22, ${(1 - ep) * 0.85})`);
      g.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, er, 0, Math.PI * 2);
      ctx.fill();
    } else if (isDefused) {
      ctx.beginPath();
      ctx.arc(bx, by, 9.5 * uiScale, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2 * uiScale;
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.font = `900 ${Math.round(10.5 * uiScale)}px system-ui`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✓', bx, by);
    } else {
      const pulse = (simT * 2.2) % 1;
      ctx.beginPath();
      ctx.arc(bx, by, (8 + 18 * pulse) * uiScale, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(244, 63, 94, ${(1 - pulse) * 0.9})`;
      ctx.lineWidth = 2.2 * uiScale;
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#fef2f2';
      ctx.lineWidth = 1.4 * uiScale;
      ctx.beginPath();
      ctx.arc(bx, by, 6.6 * uiScale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = `900 ${Math.round(7.8 * uiScale)}px system-ui`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('C4', bx, by + 0.5);
    }
    ctx.restore();
  } else if (round.c4 && round.c4.length) {
    let dropEv = null;
    for (const ce of round.c4) {
      if (ce[0] > simT) break;
      if (ce[1] === 0) dropEv = ce;
      else dropEv = null;
    }
    if (dropEv) {
      const [bx, by] = toXY(dropEv[2], dropEv[3]);
      ctx.save();
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#090d14';
      ctx.lineWidth = 1.3 * uiScale;
      ctx.beginPath();
      ctx.roundRect(bx - 7.5 * uiScale, by - 5.2 * uiScale, 15 * uiScale, 10.4 * uiScale, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#090d14';
      ctx.font = `900 ${Math.round(7.2 * uiScale)}px system-ui`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('C4', bx, by + 0.5);
      ctx.restore();
    }
  }

  // 4. Permanent Side-Colored Death Crosses (T = 黄色, CT = 蓝色) + Kill Combat Lines
  const kills = round.kills || [];
  for (const k of kills) {
    const [kt, ku, kv, klv, vu, vv, vlv, ki, vi] = k;
    if (kt > simT) break;
    const [vx, vy] = toXY(vu, vv);
    const [kx, ky] = toXY(ku, kv);
    const age = simT - kt;

    // Combat duel line
    if ((age <= 1.8 || opts.persistKillLines) && klv === vlv && ki >= 0 && ki !== vi) {
      const alpha = age <= 1.8 ? Math.max(0.28, 1 - age / 1.8) : 0.34;
      const kSide = prep.sideByPi[ki];
      const lineCol = kSide === 1
        ? `rgba(56, 189, 248, ${alpha})`
        : `rgba(250, 204, 21, ${alpha})`;
      ctx.save();
      ctx.strokeStyle = lineCol;
      ctx.lineWidth = (age <= 0.45 ? 3.0 : 1.9) * uiScale;
      ctx.beginPath();
      ctx.moveTo(kx, ky);
      ctx.lineTo(vx, vy);
      ctx.stroke();
      if (age <= 0.35) {
        ctx.strokeStyle = `rgba(255, 255, 255, ${1 - age / 0.35})`;
        ctx.lineWidth = 1.2 * uiScale;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Permanent Death X: CT = Sky Blue (#38bdf8), T = Gold Yellow (#facc15)
    const vIsCt = prep.sideByPi[vi] === 1;
    const crossCol = vIsCt ? '#38bdf8' : '#facc15';
    drawCrossMark(ctx, vx, vy, 6.2 * uiScale, crossCol, 2.5 * uiScale);

    const vSlot = prep.slotLabelByPi[vi];
    if (vSlot) {
      ctx.save();
      ctx.font = `800 ${Math.round(8.8 * uiScale)}px "JetBrains Mono", monospace`;
      ctx.fillStyle = vIsCt ? 'rgba(125, 211, 252, 0.92)' : 'rgba(253, 224, 71, 0.92)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(vSlot, vx + 7.2 * uiScale, vy - 4.2 * uiScale);
      ctx.restore();
    }
  }

  // 5. Gunfire muzzle flash rays (shots within last 0.14s)
  for (const sh of (round.shots || [])) {
    const dtS = simT - sh[0];
    if (dtS < 0) break;
    if (dtS > 0.14) continue;
    const p = pPos[sh[1]];
    if (!p) continue;
    const [px, py] = toXY(p.u, p.v);
    const rad = (-p.yaw * Math.PI) / 180;
    const len = (20 + 10 * (1 - dtS / 0.14)) * uiScale;
    ctx.save();
    ctx.strokeStyle = `rgba(254, 240, 138, ${0.82 * (1 - dtS / 0.14)})`;
    ctx.lineWidth = 1.8 * uiScale;
    ctx.beginPath();
    ctx.moveTo(px + Math.cos(rad) * 7 * uiScale, py + Math.sin(rad) * 7 * uiScale);
    ctx.lineTo(px + Math.cos(rad) * len, py + Math.sin(rad) * len);
    ctx.stroke();
    ctx.restore();
  }

  // 6. Alive Players (Numbered Circles 1–5 T Left / 6–9,0 CT Right + FOV Cone + HP Ring)
  const dotR = 9.4 * uiScale;
  for (let pi = 0; pi < replay.players.length; pi++) {
    const p = pPos[pi];
    if (!p) continue;
    const [px, py] = toXY(p.u, p.v);
    const isCt = prep.sideByPi[pi] === 1;
    const pSlot = prep.slotLabelByPi[pi] || String(pi + 1);
    const isSelected = opts.selectedPi === pi;
    const rad = (-p.yaw * Math.PI) / 180;

    if (opts.showFov) {
      ctx.save();
      const coneLen = (p.fl & 1) ? 48 * uiScale : 23 * uiScale;
      const coneSpread = (p.fl & 1) ? 0.10 : 0.42;
      const grad = ctx.createRadialGradient(px, py, dotR * 0.5, px, py, coneLen);
      const rgb = (p.fl & 1) ? '250, 204, 21' : (isCt ? '56, 189, 248' : '250, 186, 36');
      grad.addColorStop(0, `rgba(${rgb}, 0.44)`);
      grad.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, coneLen, rad - coneSpread, rad + coneSpread);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    if (isSelected) {
      ctx.save();
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2.4 * uiScale;
      ctx.beginPath();
      ctx.arc(px, py, dotR + 5 * uiScale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (p.fl & 4) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.lineWidth = 3.0 * uiScale;
      ctx.beginPath();
      ctx.arc(px, py, dotR + 3.2 * uiScale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (p.fl & 2) {
      ctx.save();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2.6 * uiScale;
      const a0 = simT * 6;
      ctx.beginPath();
      ctx.arc(px, py, dotR + 4.2 * uiScale, a0, a0 + Math.PI * 1.4);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, dotR, 0, Math.PI * 2);
    ctx.fillStyle = isCt ? '#2183c8' : '#d68910';
    ctx.fill();
    ctx.lineWidth = 1.6 * uiScale;
    ctx.strokeStyle = '#090d14';
    ctx.stroke();

    // Outer HP arc
    const hpFrac = Math.max(0, Math.min(1, p.hp / 100));
    if (hpFrac > 0) {
      ctx.beginPath();
      ctx.arc(px, py, dotR + 1.0 * uiScale, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hpFrac);
      ctx.strokeStyle = p.hp <= 30 ? '#fb7185' : (isCt ? '#7dd3fc' : '#fde047');
      ctx.lineWidth = 1.9 * uiScale;
      ctx.stroke();
    }

    // Slot digit inside circle (1-5 T / 6-9,0 CT)
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(10.5 * uiScale)}px "JetBrains Mono", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pSlot, px, py + 0.5);

    // Carried C4 tiny badge
    if ((p.fl & 8) && !(round.plant_t != null && simT >= round.plant_t)) {
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#090d14';
      ctx.lineWidth = 1.1 * uiScale;
      ctx.beginPath();
      ctx.arc(px + dotR * 0.85, py - dotR * 0.85, 3.8 * uiScale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Optional compact Name / Weapon micro-label
    if (opts.showLabels) {
      const pName = replay.players[pi]?.name || '';
      const wName = replay.weapons[p.dispW] || '';
      const lbl = wName ? `${pName} · ${wName}` : pName;
      ctx.font = `700 ${Math.round(9.4 * uiScale)}px "Microsoft YaHei", system-ui, sans-serif`;
      const tw = ctx.measureText(lbl).width;
      const ly = py + dotR + 9.5 * uiScale;
      ctx.fillStyle = 'rgba(10, 14, 22, 0.80)';
      ctx.beginPath();
      ctx.roundRect(px - tw / 2 - 4, ly - 6.2 * uiScale, tw + 8, 12.4 * uiScale, 2);
      ctx.fill();
      ctx.fillStyle = isCt ? '#bae6fd' : '#fef08a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lbl, px, ly);
    }
    ctx.restore();
  }

  // 7. Nuke Dual-Level Labels
  if (replay.dual_level) {
    const drawLvlTag = (bx, by, txt, borderCol, alignRight = false) => {
      ctx.save();
      ctx.font = '700 11.5px "Microsoft YaHei", system-ui, sans-serif';
      const tw = ctx.measureText(txt).width;
      const boxW = tw + 14;
      const x0 = alignRight ? (cssSize - boxW - 10) : bx;
      ctx.fillStyle = 'rgba(11, 16, 25, 0.86)';
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(x0, by, boxW, 22, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e6eef9';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, x0 + 7, by + 11);
      ctx.restore();
    };
    drawLvlTag(10, 10, 'LOWER · B包点 / 管道下层', 'rgba(56, 189, 248, 0.72)', false);
    drawLvlTag(0, cssSize - 32, 'UPPER · A包点 / 外场上层', 'rgba(245, 158, 11, 0.72)', true);
  }

  // 8. Map watermark bottom-left
  ctx.save();
  ctx.font = '800 12px "Microsoft YaHei", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(230, 238, 249, 0.70)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`${replay.map_name.toUpperCase()} · ${replay.map_name_zh}`, 10, cssSize - 8);
  ctx.restore();

  return pPos;
}

// ==================== MAIN MOUNTABLE 2D REPLAY PLAYER ====================
export async function mountMatchReplayPlayer(
  container,
  db,
  replayId,
  { initialRound = 1, compactHeader = false, theaterMode = false } = {}
) {
  if (!container || !replayId) return;

  if (typeof container._rpCleanup === 'function') {
    container._rpCleanup();
    container._rpCleanup = null;
  }

  container.innerHTML = '<div class="rp-loading txt-muted">正在加载 2D 战术回放轨迹与道具弹道数据…</div>';

  let replay;
  let radarImg;
  try {
    replay = await loadReplayData(replayId);
    radarImg = await loadRadarImg(replay.radar);
  } catch (err) {
    container.innerHTML = `<div class="rp-loading txt-bad">加载 2D 回放失败：${esc(err?.message || '')}</div>`;
    return;
  }

  if (!replay.rounds || !replay.rounds.length) {
    container.innerHTML = '<div class="rp-loading txt-muted">该地图暂无可用回合轨迹数据。</div>';
    return;
  }

  const career = ensureReplayCareerTotals(replay);

  const state = {
    roundIdx: Math.max(0, Math.min(replay.rounds.length - 1, initialRound - 1)),
    t: 0,
    playing: true,
    speed: 1,
    autoNext: true,
    showLabels: true,
    showFov: true,
    showTrails: true,
    persistKillLines: false,
    realTimePause: false,
    fitViewport: true, // true = 保证整张 2D 地图全貌完整可见（等比最大化适配当前屏幕高度）；false = 超大滚动画幅
    selectedPi: -1,
  };

  let rafId = null;
  let lastTs = 0;
  let lastHudTs = 0;
  let destroyed = false;

  const getRound = () => replay.rounds[state.roundIdx];
  const getPauseDispDur = r => {
    if (!r.pause) return 0;
    return state.realTimePause ? Math.max(5, r.pause.dur || 30) : 3.5;
  };

  const setRound = (idx, autoPlay = state.playing) => {
    state.roundIdx = Math.max(0, Math.min(replay.rounds.length - 1, idx));
    const r = getRound();
    const pDur = getPauseDispDur(r);
    state.t = pDur > 0 ? -pDur : 0;
    state.playing = autoPlay;
    lastHudTs = 0;
    renderRoundShell();
    renderFrame(true);
  };

  const totalPauses = replay.rounds.filter(r => r.pause).length;
  container.innerHTML = `
    <div class="rp-shell ${theaterMode ? 'is-theater' : ''} ${theaterMode && state.fitViewport ? 'is-fit-screen' : ''}" id="rpShell">
      ${compactHeader ? '' : `
        <div class="rp-top-meta">
          <div class="rp-meta-left">
            <span class="rp-live-tag">2D 战术回放</span>
            <strong>${esc(replay.team_a.name)} ${replay.score_a}:${replay.score_b} ${esc(replay.team_b.name)}</strong>
            <span class="txt-muted mono">${esc(replay.map_name)} (${esc(replay.map_name_zh)}) · ${replay.rounds.length}R${totalPauses ? ` · 含 ${totalPauses} 次暂停` : ''}${replay.dual_level ? ' · 上下双层同屏' : ''}</span>
          </div>
          <a href="#/match/${encodeURIComponent(replay.match_id)}" class="inline-link" style="font-size:12.5px">查看完整战报 →</a>
        </div>
      `}

      <!-- 官方风格顶部比分 + 计时 + 经济栏（左 T 1–5 | 中 计时 | 右 CT 6–0） -->
      <div class="rp-hud-top" id="rpHudTop"></div>

      <!-- 主三栏：左 T (1–5 图一样式) | 中 2D 等比最大画布 | 右 CT (6–9,0 图二样式) -->
      <div class="rp-main-grid">
        <div class="rp-roster is-t" id="rpRosterT"></div>

        <div class="rp-stage-col">
          <div class="rp-canvas-wrap" id="rpCanvasWrap">
            <canvas class="rp-canvas" id="rpCanvas"></canvas>
            <div class="rp-killfeed" id="rpKillfeed"></div>
            <div class="rp-pause-overlay" id="rpPauseOverlay" hidden></div>
            <div class="rp-end-banner" id="rpEndBanner" hidden></div>
          </div>
        </div>

        <div class="rp-roster is-ct" id="rpRosterCt"></div>
      </div>

      <!-- 底部播放控制与时间轴 -->
      <div class="rp-controls">
        <div class="rp-ctrl-left">
          <button type="button" class="rp-btn is-primary" id="rpBtnPlay" title="播放 / 暂停 (空格)">⏸ 暂停</button>
          <button type="button" class="rp-btn" id="rpBtnPrev" title="上一回合 ([)">⏮</button>
          <button type="button" class="rp-btn" id="rpBtnNext" title="下一回合 (])">⏭</button>
          <div class="rp-speed-seg" id="rpSpeedSeg">
            ${[0.5, 1, 2, 4].map(sp => `<button type="button" class="${sp === state.speed ? 'is-active' : ''}" data-spd="${sp}">${sp}×</button>`).join('')}
          </div>
        </div>

        <div class="rp-scrubber-wrap">
          <span class="rp-time-cur mono" id="rpTimeCur">0:00</span>
          <div class="rp-slider-box">
            <div class="rp-slider-marks" id="rpSliderMarks"></div>
            <input type="range" id="rpSlider" class="rp-slider" min="0" max="100" step="0.1" value="0" />
          </div>
          <span class="rp-time-tot mono" id="rpTimeTot">1:55</span>
        </div>

        <div class="rp-ctrl-toggles">
          <label class="rp-chk"><input type="checkbox" id="rpChkLabels" checked/> 名字/枪械</label>
          <label class="rp-chk"><input type="checkbox" id="rpChkFov" checked/> 朝向</label>
          <label class="rp-chk"><input type="checkbox" id="rpChkTrails" checked/> 道具轨迹</label>
          <label class="rp-chk"><input type="checkbox" id="rpChkKillLines"/> 交火线</label>
          <label class="rp-chk"><input type="checkbox" id="rpChkAutoNext" checked/> 连播</label>
        </div>

        <div class="rp-ctrl-right">
          ${theaterMode ? '<button type="button" class="rp-btn" id="rpBtnSizeMode" title="在「整图全貌自适应」与「超大滚动画幅」之间切换">🔍 超大画幅</button>' : ''}
          <button type="button" class="rp-btn" id="rpBtnFullscreen" title="全屏影院模式">⛶ 全屏</button>
        </div>
      </div>

      <!-- 逐回合快速切换条 -->
      <div class="rp-rounds-strip" id="rpRoundsStrip"></div>

      <!-- 图例说明（含五类道具外形与 T黄/CT蓝 阵营色说明） -->
      <div class="rp-legend-bar">
        <span><b class="txt-t">①–⑤</b> T 进攻方</span>
        <span><b class="txt-ct">⑥–⓪</b> CT 防守方</span>
        <span><b style="color:#facc15;font-weight:900">×</b> T阵亡</span>
        <span><b style="color:#38bdf8;font-weight:900">×</b> CT阵亡</span>
        <span class="rp-leg-sep">|</span>
        <span class="rp-leg-nade">${hudUtilSvg('smoke', { active: true })} 烟雾</span>
        <span class="rp-leg-nade">${hudUtilSvg('flash', { active: true })} 闪光</span>
        <span class="rp-leg-nade">${hudUtilSvg('he', { active: true })} 手雷</span>
        <span class="rp-leg-nade">${hudUtilSvg('molo', { isCt: false, active: true })} 燃烧</span>
        <span class="rp-leg-nade">${hudUtilSvg('decoy', { active: true })} 诱饵</span>
        <span class="txt-muted">（道具外形与特效：<b style="color:#facc15">黄=T</b> / <b style="color:#38bdf8">蓝=CT</b>）</span>
        <span><b style="color:#facc15">●</b> C4</span>
        <span><b style="color:#fbbf24">⏸</b> 暂停</span>
      </div>
    </div>
  `;

  const shellEl = container.querySelector('#rpShell');
  const canvasWrapEl = container.querySelector('#rpCanvasWrap');
  const canvas = container.querySelector('#rpCanvas');
  const hudTopEl = container.querySelector('#rpHudTop');
  const rosterCtEl = container.querySelector('#rpRosterCt');
  const rosterTEl = container.querySelector('#rpRosterT');
  const kfEl = container.querySelector('#rpKillfeed');
  const pauseEl = container.querySelector('#rpPauseOverlay');
  const endEl = container.querySelector('#rpEndBanner');
  const sliderEl = container.querySelector('#rpSlider');
  const marksEl = container.querySelector('#rpSliderMarks');
  const timeCurEl = container.querySelector('#rpTimeCur');
  const timeTotEl = container.querySelector('#rpTimeTot');
  const btnPlay = container.querySelector('#rpBtnPlay');
  const btnSizeMode = container.querySelector('#rpBtnSizeMode');
  const btnFullscreen = container.querySelector('#rpBtnFullscreen');
  const roundsStripEl = container.querySelector('#rpRoundsStrip');

  const updatePlayBtn = () => {
    if (btnPlay) btnPlay.textContent = state.playing ? '⏸ 暂停' : '▶ 播放';
  };

  const renderRoundStrip = () => {
    roundsStripEl.innerHTML = replay.rounds.map((r, idx) => {
      const halfDiv = r.r === 13 ? '<span class="rp-half-div" title="半场换边">HT</span>'
        : (r.r > 24 && (r.r - 25) % 3 === 0 ? '<span class="rp-half-div" title="加时换边">OT</span>' : '');
      const winCls = r.win === 'CT' ? 'is-ct-win' : 'is-t-win';
      const pTag = r.pause ? `<span class="rp-r-pause" title="${esc(r.pause.team)} 暂停 ${r.pause.dur}s">⏸</span>` : '';
      return `
        ${halfDiv}
        <button type="button" class="rp-rpill ${winCls} ${idx === state.roundIdx ? 'is-active' : ''}" data-ridx="${idx}" title="Round ${r.r} · ${r.win} 胜 (${reasonLabel(r.reason)})${r.pause ? ` · 含暂停(${r.pause.team} ${r.pause.dur}s)` : ''}">
          <span class="rp-rp-num mono">R${r.r}</span>
          <span class="rp-rp-ico">${reasonIcon(r.reason)}</span>
          ${pTag}
        </button>
      `;
    }).join('');
    roundsStripEl.querySelectorAll('button[data-ridx]').forEach(btn => {
      btn.addEventListener('click', () => setRound(Number(btn.dataset.ridx), true));
    });
  };

  const renderRoundShell = () => {
    const r = getRound();
    const pDur = getPauseDispDur(r);
    const maxT = Math.max(1, r.vis_dur || r.dur || 10);
    sliderEl.min = String(-pDur);
    sliderEl.max = String(maxT);
    sliderEl.value = String(state.t);
    timeTotEl.textContent = fmtClock(r.dur || maxT);

    const span = maxT + pDur;
    const toPct = v => Math.max(0, Math.min(100, ((v + pDur) / Math.max(0.1, span)) * 100)).toFixed(2);
    const marks = [];
    if (pDur > 0) {
      marks.push(`<span class="rp-mk is-pause" style="left:0%;width:${toPct(0)}%" title="暂停时段"></span>`);
    }
    if (r.plant_t != null) {
      marks.push(`<span class="rp-mk is-plant" style="left:${toPct(r.plant_t)}%" title="下包 ${fmtClock(r.plant_t)}"></span>`);
    }
    for (const k of (r.kills || [])) {
      marks.push(`<span class="rp-mk is-kill" style="left:${toPct(k[0])}%" title="击杀 ${fmtClock(k[0])}"></span>`);
    }
    marksEl.innerHTML = marks.join('');
    renderRoundStrip();
    updatePlayBtn();
  };

  const updateHudAndRosters = (r, pPos) => {
    const prep = ensureRoundPrepared(r, replay.players.length, replay.weapons);
    const ctTeam = r.ct_team === 0 ? replay.team_a : replay.team_b;
    const tTeam = r.ct_team === 0 ? replay.team_b : replay.team_a;
    const isRoundEnded = state.t >= r.dur;
    const scCt = isRoundEnded ? r.sc_after[0] : r.sc[0];
    const scT = isRoundEnded ? r.sc_after[1] : r.sc[1];
    const isPistol = r.r === 1 || r.r === 13;
    const ctBuy = buyTierBadge(r.eq?.[0] || 0, isPistol);
    const tBuy = buyTierBadge(r.eq?.[1] || 0, isPistol);

    // Official CS2 Round / Bomb Clock
    let clockHtml = '';
    let clockCls = '';
    let subClock = `ROUND ${r.r} / ${replay.rounds.length}`;
    if (state.t < 0 && r.pause) {
      const pDisp = getPauseDispDur(r);
      const fracRem = Math.max(0, -state.t / Math.max(0.1, pDisp));
      const realRem = Math.ceil(fracRem * (r.pause.dur || 30));
      clockHtml = `⏸ 0:${realRem < 10 ? '0' : ''}${realRem}`;
      clockCls = 'is-pause';
      subClock = `${r.pause.kind === 'ct' ? 'CT 战术暂停' : (r.pause.kind === 't' ? 'T 战术暂停' : '技术暂停')} · ${r.pause.team}`;
    } else if (r.plant_t != null && state.t >= r.plant_t) {
      if (r.defuse_t != null && state.t >= r.defuse_t) {
        clockHtml = '✓ DEFUSED';
        clockCls = 'is-defused';
        subClock = `${r.plant_site || ''} 包点 C4 已拆除`;
      } else if (r.explode_t != null && state.t >= r.explode_t) {
        clockHtml = '💥 BOOM';
        clockCls = 'is-bomb';
        subClock = `${r.plant_site || ''} 包点 C4 已爆炸`;
      } else {
        const c4Rem = Math.max(0, 40.0 - (state.t - r.plant_t));
        clockHtml = `💣 ${c4Rem.toFixed(1)}s`;
        clockCls = 'is-bomb';
        subClock = `C4 已安放 · ${r.plant_site || ''} 包点`;
      }
    } else {
      const rem = Math.max(0, 115.0 - Math.max(0, state.t));
      clockHtml = fmtClock(rem);
      clockCls = rem <= 15 ? 'is-low' : '';
    }

    const activeMidPause = (r.mid_pauses || []).find(mp => state.t >= mp.t && state.t <= mp.t + 2.5);

    // Top HUD aligned directly above Left=T (1–5) & Right=CT (6–0)!
    hudTopEl.innerHTML = `
      <div class="rp-hud-team is-t">
        <div class="rp-ht-main">
          ${teamMonogram(tTeam, 'sm')}
          <div class="rp-ht-info">
            <div class="rp-ht-name"><span class="rp-side-chip is-t">T</span> <strong>${esc(tTeam.name)}</strong></div>
            <div class="rp-ht-econ mono">
              <span class="rp-buy-pill ${tBuy.cls}">${tBuy.txt}</span>
              <span>装备 ${fmtMoney(r.eq?.[1])}</span>
              <span class="txt-muted">余额 ${fmtMoney(r.bal?.[1])}</span>
            </div>
          </div>
        </div>
        <div class="rp-ht-score mono txt-t">${scT}</div>
      </div>

      <div class="rp-hud-clock">
        <div class="rp-clock-val mono ${clockCls}">${clockHtml}</div>
        <div class="rp-clock-sub">${esc(subClock)}</div>
      </div>

      <div class="rp-hud-team is-ct">
        <div class="rp-ht-score mono txt-ct">${scCt}</div>
        <div class="rp-ht-main">
          <div class="rp-ht-info" style="text-align:right">
            <div class="rp-ht-name" style="justify-content:flex-end"><strong>${esc(ctTeam.name)}</strong> <span class="rp-side-chip is-ct">CT</span></div>
            <div class="rp-ht-econ mono" style="justify-content:flex-end">
              <span class="txt-muted">余额 ${fmtMoney(r.bal?.[0])}</span>
              <span>装备 ${fmtMoney(r.eq?.[0])}</span>
              <span class="rp-buy-pill ${ctBuy.cls}">${ctBuy.txt}</span>
            </div>
          </div>
          ${teamMonogram(ctTeam, 'sm')}
        </div>
      </div>
    `;

    // Pre-round / mid-round Pause Overlay
    if (state.t < 0 && r.pause) {
      const pDisp = getPauseDispDur(r);
      const fracRem = Math.max(0, -state.t / Math.max(0.1, pDisp));
      const realRem = Math.ceil(fracRem * (r.pause.dur || 30));
      const kindTxt = r.pause.kind === 'ct' ? 'CT 防守方战术暂停' : (r.pause.kind === 't' ? 'T 进攻方战术暂停' : '比赛技术暂停');
      const pKey = `pre-${r.r}-${r.pause.kind}`;
      pauseEl.hidden = false;
      if (pauseEl.dataset.pkey !== pKey) {
        pauseEl.dataset.pkey = pKey;
        pauseEl.innerHTML = `
          <div class="rp-pause-card is-${esc(r.pause.kind)}">
            <div class="rp-po-badge">⏸ ${esc(kindTxt)}</div>
            <div class="rp-po-team">${esc(r.pause.team)} · Round ${r.r} 赛前暂停</div>
            <div class="rp-po-timer mono" id="rpPoTimer">剩余 ${realRem}s <small>(官方时长 ${r.pause.dur}s)</small></div>
            <div class="rp-po-bar"><div id="rpPoFill" style="width:${(fracRem * 100).toFixed(1)}%"></div></div>
            <button type="button" class="rp-po-skip" data-skip-pause="1">跳过暂停，直接开打 →</button>
          </div>
        `;
      } else {
        const tmEl = pauseEl.querySelector('#rpPoTimer');
        const flEl = pauseEl.querySelector('#rpPoFill');
        if (tmEl) tmEl.innerHTML = `剩余 ${realRem}s <small>(官方时长 ${r.pause.dur}s)</small>`;
        if (flEl) flEl.style.width = `${(fracRem * 100).toFixed(1)}%`;
      }
    } else if (activeMidPause) {
      const pKey = `mid-${r.r}-${activeMidPause.t}`;
      pauseEl.hidden = false;
      if (pauseEl.dataset.pkey !== pKey) {
        pauseEl.dataset.pkey = pKey;
        pauseEl.innerHTML = `
          <div class="rp-pause-card is-tech">
            <div class="rp-po-badge">⏸ 回合中技术暂停</div>
            <div class="rp-po-team">Round ${r.r} · 暂停约 ${activeMidPause.dur}s</div>
          </div>
        `;
      }
    } else {
      pauseEl.hidden = true;
      pauseEl.dataset.pkey = '';
    }

    if (isRoundEnded) {
      const winTeam = r.win === 'CT' ? ctTeam : tTeam;
      endEl.hidden = false;
      endEl.className = `rp-end-banner is-${r.win === 'CT' ? 'ct' : 't'}`;
      endEl.innerHTML = `<strong>${esc(winTeam.name)} (${r.win}) 赢下 Round ${r.r}</strong><span>${reasonIcon(r.reason)} ${reasonLabel(r.reason)}</span>`;
    } else {
      endEl.hidden = true;
    }

    // Live cumulative map K & D up to current timestamp
    const curK = career.baseK[state.roundIdx].slice();
    const curD = career.baseD[state.roundIdx].slice();
    const recentKills = [];
    const curSimT = Math.max(0, state.t);
    for (const k of (r.kills || [])) {
      if (k[0] > curSimT) break;
      const ki = k[7];
      const vi = k[8];
      if (ki >= 0 && ki < curK.length && ki !== vi) curK[ki]++;
      if (vi >= 0 && vi < curD.length) curD[vi]++;
      if (curSimT - k[0] <= 6.5) recentKills.push(k);
    }

    // Live Killfeed (top-right inside radar)
    if (recentKills.length) {
      kfEl.innerHTML = recentKills.slice(-4).map(k => {
        const [, , , , , , , ki, vi, wIdx, kfl] = k;
        const kn = ki >= 0 ? replay.players[ki]?.name : '环境';
        const vn = replay.players[vi]?.name || '?';
        const kSlot = ki >= 0 ? prep.slotLabelByPi[ki] : '';
        const vSlot = prep.slotLabelByPi[vi] || '';
        const kSideCls = ki >= 0 && prep.sideByPi[ki] === 1 ? 'txt-ct' : 'txt-t';
        const vSideCls = prep.sideByPi[vi] === 1 ? 'txt-ct' : 'txt-t';
        const wNm = replay.weapons[wIdx] || '击杀';
        const extras = [];
        if (kfl & 1) extras.push('HS');
        if (kfl & 4) extras.push('烟');
        if (kfl & 2) extras.push('穿');
        if (kfl & 8) extras.push('盲');
        return `
          <div class="rp-kf-item">
            <span class="${kSideCls}">${kSlot ? `<b>${kSlot}</b> ` : ''}${esc(kn)}</span>
            <span class="rp-kf-wpn">${esc(wNm)}${extras.length ? `<em>${extras.join('·')}</em>` : ''}</span>
            <span class="${vSideCls}"><b>${vSlot}</b> ${esc(vn)}</span>
          </div>
        `;
      }).join('');
    } else {
      kfEl.innerHTML = '';
    }

    // Render ESL / Major Broadcast HUD Roster Cards:
    // Left = T (1–5, Gold HP bar filling Left->Right) — matches Image 1
    // Right = CT (6–9,0, Cyan HP bar filling Right->Left, mirrored) — matches Image 2
    const renderSideRoster = (indices, isCt) => {
      const sideCls = isCt ? 'is-ct' : 'is-t';
      const hdr = `<div class="rp-rhdr ${sideCls}">${isCt ? 'CT 防守方 · 6–0' : 'T 进攻方 · 1–5'}</div>`;
      const cards = indices.map(pi => {
        const pl = replay.players[pi];
        const slotLbl = prep.slotLabelByPi[pi] || '';
        const live = pPos[pi];
        const st0 = prep.startByPi[pi];
        const alive = Boolean(live);
        const hp = alive ? Math.max(0, Math.min(100, live.hp)) : 0;
        const dispWIdx = alive ? live.dispW : (st0 ? (st0[7] || st0[8]) : 0);
        const actWIdx = alive ? live.actW : 0;
        const wpnName = replay.weapons[dispWIdx] || '';
        const actWpnName = replay.weapons[actWIdx] || '';
        const actUtilKind = alive ? wpnToUtilKind(actWpnName) : '';
        const isWpnActive = alive && wpnName && (actWIdx === dispWIdx || (!actUtilKind && actWpnName === wpnName));
        const money = alive ? live.bal : (st0 ? st0[2] : 0);
        const arm = alive ? live.arm : 0;
        const fl = alive ? live.fl : 0;
        const um = alive ? live.um : 0;
        const hasHelm = (fl & 16) !== 0;
        const hasKit = (fl & 32) !== 0;
        const hasC4 = (fl & 8) !== 0 && !(r.plant_t != null && state.t >= r.plant_t);
        const isDefusing = (fl & 2) !== 0;
        const isFlashed = (fl & 4) !== 0;
        const isLower = replay.dual_level && alive && (fl & 64) !== 0;
        const killsVal = curK[pi] || 0;
        const deathsVal = curD[pi] || 0;

        // Build utility icons strip (HE, Flash×1/2, Smoke, Molotov/Incendiary, Decoy, C4, CT Kit)
        const utilParts = [];
        if (alive) {
          if (um & 8) utilParts.push(hudUtilSvg('he', { isCt, active: actUtilKind === 'he' }));
          if (um & 2) utilParts.push(hudUtilSvg('flash', { isCt, active: actUtilKind === 'flash' && !(um & 4) }));
          if (um & 4) utilParts.push(hudUtilSvg('flash', { isCt, active: actUtilKind === 'flash' }));
          if (um & 1) utilParts.push(hudUtilSvg('smoke', { isCt, active: actUtilKind === 'smoke' }));
          if (um & 16) utilParts.push(hudUtilSvg('molo', { isCt, active: actUtilKind === 'molo' }));
          if (um & 32) utilParts.push(hudUtilSvg('decoy', { isCt, active: actUtilKind === 'decoy' }));
          if (!isCt && hasC4) utilParts.push(hudUtilSvg('c4', { isCt: false, active: actUtilKind === 'c4' }));
          if (isCt && hasKit) utilParts.push(`<span class="rp-kit-wrap" title="拆弹钳">${SVG_KIT}</span>`);
        }

        const statusChips = [
          isLower ? '<span class="rp-lvl-chip">下层</span>' : '',
          isDefusing ? '<span class="rp-def-chip">拆包</span>' : '',
          isFlashed ? '<span class="rp-fl-chip">白</span>' : '',
        ].filter(Boolean).join('');

        const kdHtml = `
          <span class="rp-esl-kd mono" title="本图累计击杀 / 阵亡">
            <span class="rp-kd-pair">${SVG_KILL}<b>${killsVal}</b></span>
            <span class="rp-kd-pair">${SVG_SKULL}<b>${deathsVal}</b></span>
          </span>
        `;
        const nameHtml = `
          <span class="rp-esl-name-wrap">
            <span class="rp-esl-name">${esc(pl?.name || '')}</span>
            ${statusChips}
          </span>
        `;
        const moneyHtml = `<span class="rp-esl-money mono">${fmtMoneyHud(money)}</span>`;
        const utilHtml = `<span class="rp-esl-utils">${utilParts.join('')}</span>`;

        const hpCluster = alive ? `
          <span class="rp-esl-hp mono">
            ${isCt ? `
              ${arm > 0 ? `<span class="rp-arm-wrap" title="护甲 ${arm}${hasHelm ? ' + 头盔' : ''}">${hudArmorSvg(hasHelm)}</span>` : ''}
              <strong class="rp-hp-num">${hp}</strong>
              ${SVG_HP_PLUS}
            ` : `
              ${SVG_HP_PLUS}
              <strong class="rp-hp-num">${hp}</strong>
              ${arm > 0 ? `<span class="rp-arm-wrap" title="护甲 ${arm}${hasHelm ? ' + 头盔' : ''}">${hudArmorSvg(hasHelm)}</span>` : ''}
            `}
          </span>
        ` : `<span class="rp-esl-hp is-dead-lbl mono">${SVG_SKULL} DEAD</span>`;

        const wpnSvg = alive ? hudWeaponSvg(wpnName) : '';
        const wpnCluster = alive && wpnName ? `
          <span class="rp-esl-wpn ${isWpnActive ? 'is-active' : 'is-holstered'}" title="${esc(wpnName)}${isWpnActive ? '（当前手持）' : ''}">
            ${wpnSvg || `<span class="rp-wpn-txt mono">${esc(wpnName)}</span>`}
          </span>
        ` : '<span class="rp-esl-wpn"></span>';

        return `
          <button type="button" class="rp-esl-card ${sideCls} ${alive ? '' : 'is-dead'} ${state.selectedPi === pi ? 'is-selected' : ''}" data-sel-pi="${pi}" title="点击高亮追踪 ${esc(pl?.name || '')}${wpnName ? ` · ${wpnName}` : ''}">
            <span class="rp-esl-slot mono">${esc(slotLbl)}</span>
            <div class="rp-esl-upper">
              <div class="rp-esl-row1">
                ${isCt ? `${kdHtml}${nameHtml}` : `${nameHtml}${kdHtml}`}
              </div>
              <div class="rp-esl-row2">
                ${isCt ? `${utilHtml}${moneyHtml}` : `${moneyHtml}${utilHtml}`}
              </div>
            </div>
            <div class="rp-esl-lower">
              <div class="rp-esl-hpfill ${hp <= 25 && alive ? 'is-low' : ''}" style="width:${hp}%"></div>
              <div class="rp-esl-lower-in">
                ${isCt ? `${wpnCluster}${hpCluster}` : `${hpCluster}${wpnCluster}`}
              </div>
            </div>
          </button>
        `;
      }).join('');
      return hdr + cards;
    };

    rosterTEl.innerHTML = renderSideRoster(prep.tIndices, false);
    rosterCtEl.innerHTML = renderSideRoster(prep.ctIndices, true);
  };

  const renderFrame = (forceHud = false) => {
    if (destroyed) return;
    const r = getRound();
    const pPos = drawReplayCanvas(canvas, radarImg, replay, r, state.t, state);
    sliderEl.value = String(state.t);
    timeCurEl.textContent = state.t < 0 ? `⏸ -${Math.ceil(-state.t)}s` : fmtClock(state.t);

    const now = performance.now();
    if (forceHud || now - lastHudTs >= 100) {
      lastHudTs = now;
      updateHudAndRosters(r, pPos);
    }
  };

  const tick = ts => {
    if (destroyed) return;
    if (!lastTs) lastTs = ts;
    const dtReal = Math.min(0.1, (ts - lastTs) / 1000);
    lastTs = ts;

    if (state.playing) {
      const r = getRound();
      const maxT = r.vis_dur || r.dur || 10;
      const mult = state.t < 0 ? 1.0 : state.speed;
      state.t += dtReal * mult;
      if (state.t >= maxT) {
        if (state.autoNext && state.roundIdx < replay.rounds.length - 1) {
          setRound(state.roundIdx + 1, true);
          rafId = requestAnimationFrame(tick);
          return;
        }
        state.t = maxT;
        state.playing = false;
        updatePlayBtn();
        renderFrame(true);
      } else {
        renderFrame(false);
      }
    }
    rafId = requestAnimationFrame(tick);
  };

  // Delegated clickers (stable across 100ms HUD refreshes)
  pauseEl.addEventListener('click', e => {
    if (e.target.closest('[data-skip-pause]')) {
      state.t = 0;
      renderFrame(true);
    }
  });
  [rosterCtEl, rosterTEl].forEach(box => {
    box.addEventListener('click', e => {
      const btn = e.target.closest('[data-sel-pi]');
      if (!btn) return;
      const pi = Number(btn.dataset.selPi);
      state.selectedPi = state.selectedPi === pi ? -1 : pi;
      renderFrame(true);
    });
  });

  // Playback controls
  const togglePlay = () => {
    const r = getRound();
    const maxT = r.vis_dur || r.dur || 10;
    if (!state.playing && state.t >= maxT - 0.1) {
      state.t = 0;
    }
    state.playing = !state.playing;
    updatePlayBtn();
    renderFrame(true);
  };
  btnPlay.addEventListener('click', togglePlay);
  container.querySelector('#rpBtnPrev')?.addEventListener('click', () => setRound(state.roundIdx - 1, true));
  container.querySelector('#rpBtnNext')?.addEventListener('click', () => setRound(state.roundIdx + 1, true));
  container.querySelectorAll('#rpSpeedSeg button').forEach(btn => {
    btn.addEventListener('click', () => {
      state.speed = Number(btn.dataset.spd) || 1;
      container.querySelectorAll('#rpSpeedSeg button').forEach(b => b.classList.toggle('is-active', b === btn));
    });
  });
  sliderEl.addEventListener('input', () => {
    state.t = Number(sliderEl.value);
    renderFrame(true);
  });
  container.querySelector('#rpChkLabels')?.addEventListener('change', e => { state.showLabels = e.target.checked; renderFrame(true); });
  container.querySelector('#rpChkFov')?.addEventListener('change', e => { state.showFov = e.target.checked; renderFrame(true); });
  container.querySelector('#rpChkTrails')?.addEventListener('change', e => { state.showTrails = e.target.checked; renderFrame(true); });
  container.querySelector('#rpChkKillLines')?.addEventListener('change', e => { state.persistKillLines = e.target.checked; renderFrame(true); });
  container.querySelector('#rpChkAutoNext')?.addEventListener('change', e => { state.autoNext = e.target.checked; });

  btnSizeMode?.addEventListener('click', () => {
    state.fitViewport = !state.fitViewport;
    shellEl.classList.toggle('is-fit-screen', state.fitViewport);
    btnSizeMode.textContent = state.fitViewport ? '🔍 超大画幅' : '⊞ 整图全貌';
    requestAnimationFrame(() => renderFrame(true));
  });

  const syncFsBtn = () => {
    if (!btnFullscreen) return;
    const isFs = document.fullscreenElement === shellEl;
    btnFullscreen.textContent = isFs ? '✕ 退出全屏' : '⛶ 全屏';
    shellEl.classList.toggle('is-fullscreen', isFs);
    requestAnimationFrame(() => renderFrame(true));
  };
  btnFullscreen?.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement === shellEl) {
        await document.exitFullscreen();
      } else if (shellEl.requestFullscreen) {
        await shellEl.requestFullscreen();
      }
    } catch { /* ignore */ }
  });
  document.addEventListener('fullscreenchange', syncFsBtn);

  // Keyboard shortcuts while viewing replay
  const onKeyDown = e => {
    if (destroyed) return;
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'Space') {
      e.preventDefault();
      togglePlay();
    } else if (e.code === 'ArrowLeft') {
      e.preventDefault();
      const r = getRound();
      state.t = Math.max(-getPauseDispDur(r), state.t - 5);
      renderFrame(true);
    } else if (e.code === 'ArrowRight') {
      e.preventDefault();
      const r = getRound();
      state.t = Math.min(r.vis_dur || r.dur || 10, state.t + 5);
      renderFrame(true);
    } else if (e.key === '[') {
      setRound(state.roundIdx - 1, true);
    } else if (e.key === ']') {
      setRound(state.roundIdx + 1, true);
    }
  };
  document.addEventListener('keydown', onKeyDown);

  // Redraw crisp canvas whenever container resizes (e.g. window resize / fullscreen / layout toggle)
  let resizeObs = null;
  if (typeof ResizeObserver !== 'undefined' && canvasWrapEl) {
    resizeObs = new ResizeObserver(() => {
      if (!destroyed) renderFrame(false);
    });
    resizeObs.observe(canvasWrapEl);
  }

  const cleanup = () => {
    destroyed = true;
    if (rafId != null) cancelAnimationFrame(rafId);
    rafId = null;
    document.removeEventListener('fullscreenchange', syncFsBtn);
    document.removeEventListener('keydown', onKeyDown);
    if (resizeObs) { resizeObs.disconnect(); resizeObs = null; }
  };
  container._rpCleanup = cleanup;
  const obs = new MutationObserver(() => {
    if (!document.body.contains(container)) {
      cleanup();
      obs.disconnect();
    }
  });
  obs.observe(document.body, { childList: true, subtree: true });

  setRound(state.roundIdx, true);
  rafId = requestAnimationFrame(tick);
}

/**
 * Match Detail embedded section: loads available map replays for a match_id
 */
export async function mountMatchDetailReplaySection(container, db, matchId) {
  if (!container || !matchId) return;
  let idx;
  try {
    idx = await loadReplayIndex();
  } catch {
    container.innerHTML = '';
    return;
  }
  const mapReplays = idx.by_match?.[matchId] || [];
  if (!mapReplays.length) {
    container.innerHTML = '';
    return;
  }

  let activeIdx = 0;
  const renderWrap = () => {
    const cur = mapReplays[activeIdx];
    container.innerHTML = `
      <div class="box" style="margin-bottom:10px" id="mdReplayBox">
        <div class="card-h">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <h3>2D 回合动态回放 · Live Tactical Replay</h3>
            ${mapReplays.length > 1 ? `
              <div class="tabs" id="mdRpMapTabs">
                ${mapReplays.map((mr, i) => `
                  <button type="button" class="tab-btn ${i === activeIdx ? 'is-active' : ''}" data-rp-idx="${i}">
                    Map ${mr.map_no}: ${esc(mr.map_name)} (${mr.score_a}:${mr.score_b})${mr.pauses_count ? ` · ${mr.pauses_count}暂停` : ''}
                  </button>
                `).join('')}
              </div>
            ` : `<span class="card-h-sub">${esc(cur.map_name)} (${esc(cur.map_name_zh)}) · ${cur.rounds_count}R · ${cur.nades_count} 颗道具${cur.pauses_count ? ` · ${cur.pauses_count} 次暂停` : ''}</span>`}
          </div>
          <a href="#/replays/${encodeURIComponent(cur.replay_id)}" class="btn primary sm">打开大屏 2D 回放台 →</a>
        </div>
        <div class="card-b" id="mdRpPlayerMount"></div>
      </div>
    `;
    container.querySelectorAll('#mdRpMapTabs button').forEach(btn => {
      btn.addEventListener('click', () => {
        activeIdx = Number(btn.dataset.rpIdx);
        renderWrap();
      });
    });
    const mount = container.querySelector('#mdRpPlayerMount');
    mountMatchReplayPlayer(mount, db, cur.replay_id, { compactHeader: true, theaterMode: false });
  };
  renderWrap();
}

/**
 * Full-tournament Standalone 2D Replay Theater Hub (#/replays/:replay_id?)
 */
export async function mountTournamentReplayHub(container, db, { initialReplayId = null, standalone = true } = {}) {
  if (!container) return;
  container.innerHTML = '<div class="box"><div class="card-b txt-muted" style="padding:32px;text-align:center">正在加载全赛事 2D 战术动态回放库…</div></div>';

  let idx;
  try {
    idx = await loadReplayIndex();
  } catch (err) {
    container.innerHTML = `<div class="box"><div class="card-b txt-bad">加载 2D 回放索引失败：${esc(err?.message || '')}</div></div>`;
    return;
  }

  const allReplays = idx.replays || [];
  if (!allReplays.length) {
    container.innerHTML = '<div class="box"><div class="card-b txt-muted">暂无可用的 2D 回放数据。</div></div>';
    return;
  }

  const state = {
    teamFilter: 'all',
    mapFilter: 'all',
    replayId: (initialReplayId && allReplays.some(r => r.replay_id === initialReplayId))
      ? initialReplayId
      : allReplays[0].replay_id,
  };

  const mapSet = [...new Map(allReplays.map(r => [r.map, `${r.map_name} (${r.map_name_zh})`])).entries()];
  const teamSet = [...new Map(
    allReplays.flatMap(r => [[r.team_a.id, r.team_a.name], [r.team_b.id, r.team_b.name]])
  ).entries()].sort((a, b) => a[1].localeCompare(b[1], 'zh'));

  const drawHub = () => {
    const filtered = allReplays.filter(r => {
      if (state.teamFilter !== 'all' && r.team_a.id !== state.teamFilter && r.team_b.id !== state.teamFilter) return false;
      if (state.mapFilter !== 'all' && r.map !== state.mapFilter) return false;
      return true;
    });
    if (filtered.length && !filtered.some(r => r.replay_id === state.replayId)) {
      state.replayId = filtered[0].replay_id;
    }

    const curMeta = filtered.find(r => r.replay_id === state.replayId) || filtered[0] || null;
    const matchHref = curMeta ? `#/match/${encodeURIComponent(curMeta.match_id)}` : '#/results';

    container.innerHTML = `
      <div class="box hm-box rp-theater-box">
        <div class="rp-theater-toolbar">
          <div class="rp-tb-brand">
            <span class="rp-live-tag">2D 战术回放台</span>
            <span class="txt-muted mono rp-tb-cnt">${allReplays.length} 场</span>
          </div>
          <div class="rp-tb-filters">
            <select id="rpHubTeamSel" class="hm-select rp-tb-sel" aria-label="筛选战队">
              <option value="all">全部战队 (${teamSet.length} 队)</option>
              ${teamSet.map(([tid, nm]) => `<option value="${esc(tid)}" ${state.teamFilter === tid ? 'selected' : ''}>${esc(nm)}</option>`).join('')}
            </select>
            <select id="rpHubMapSel" class="hm-select rp-tb-sel" aria-label="筛选地图">
              <option value="all">全部 7 张地图</option>
              ${mapSet.map(([mc, lbl]) => `<option value="${esc(mc)}" ${state.mapFilter === mc ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}
            </select>
            <select id="rpHubMatchSel" class="hm-select rp-tb-match" aria-label="选择比赛场次">
              ${filtered.map(r => `
                <option value="${esc(r.replay_id)}" ${r.replay_id === state.replayId ? 'selected' : ''}>
                  [${esc(r.date)} · ${esc(r.stage_label)}] ${esc(r.team_a.name)} ${r.score_a}:${r.score_b} ${esc(r.team_b.name)} · ${esc(r.map_name)}${r.maps_total > 1 ? ` (图${r.map_no})` : ''} · ${r.rounds_count}R${r.pauses_count ? ` · ${r.pauses_count}暂停` : ''}
                </option>
              `).join('')}
            </select>
          </div>
          <a id="rpHubMatchLink" href="${matchHref}" class="inline-link rp-tb-link">完整战报 →</a>
        </div>
        <div class="card-b">
          <div id="rpHubStageMount"></div>
        </div>
      </div>
    `;

    container.querySelector('#rpHubTeamSel')?.addEventListener('change', e => {
      state.teamFilter = e.target.value;
      drawHub();
    });
    container.querySelector('#rpHubMapSel')?.addEventListener('change', e => {
      state.mapFilter = e.target.value;
      drawHub();
    });
    container.querySelector('#rpHubMatchSel')?.addEventListener('change', e => {
      state.replayId = e.target.value;
      const selMeta = filtered.find(r => r.replay_id === state.replayId);
      const lnk = container.querySelector('#rpHubMatchLink');
      if (lnk && selMeta) lnk.href = `#/match/${encodeURIComponent(selMeta.match_id)}`;
      const mount = container.querySelector('#rpHubStageMount');
      mountMatchReplayPlayer(mount, db, state.replayId, { compactHeader: true, theaterMode: standalone });
    });

    const mount = container.querySelector('#rpHubStageMount');
    if (filtered.length) {
      mountMatchReplayPlayer(mount, db, state.replayId, { compactHeader: true, theaterMode: standalone });
    } else {
      mount.innerHTML = '<div class="rp-loading txt-muted">当前筛选条件下暂无回放录像。</div>';
    }
  };

  drawHub();
}
