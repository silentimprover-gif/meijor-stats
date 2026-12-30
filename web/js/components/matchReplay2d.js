/**
 * matchReplay2d.js — CS2 2D 战队回合动态战术回放引擎 (MJTV)
 * 支持：
 *  - 60fps 帧间平滑插值人物移动（圆点 + 1–5 CT / 6–10 T 编号对应两侧选手栏）、视野朝向、血量环、致盲/拆包/开镜/C4 标记
 *  - 交火线闪现、实时击杀播报，阵亡后原位保留红叉 (×)
 *  - 全部五类投掷物（烟雾弹 / 高爆手雷 / 闪光弹 / 诱饵弹 / 燃烧瓶）真实 3D 反弹轨迹 + 爆开与消散动画
 *  - 官方回合 1:55 计时 + 下包后 C4 40s 红色倒计时 + 拆包/爆炸状态
 *  - 两侧选手实时经济、装备总值、买枪态势、主武器、护甲头盔钳子与道具库存
 *  - CT / T 战术暂停与技术暂停标注与暂停横幅展示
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

function utilIconsHtml(um) {
  if (!um) return '<span class="rp-u-none">—</span>';
  const out = [];
  if (um & 1) out.push('<span class="rp-u is-smoke" title="烟雾弹">烟</span>');
  if (um & 2) out.push('<span class="rp-u is-flash" title="闪光弹">闪</span>');
  if (um & 4) out.push('<span class="rp-u is-flash" title="闪光弹×2">闪</span>');
  if (um & 8) out.push('<span class="rp-u is-he" title="高爆手雷">雷</span>');
  if (um & 16) out.push('<span class="rp-u is-molo" title="燃烧瓶/弹">火</span>');
  if (um & 32) out.push('<span class="rp-u is-decoy" title="诱饵弹">诱</span>');
  return out.join('');
}

function lerpAngleDeg(a, b, f) {
  let d = ((b - a + 540) % 360) - 180;
  return (a + d * f + 360) % 360;
}

/**
 * Reconstruct per-frame gear state lookup tables once per round (O(N_frames) fast precompute)
 */
function ensureRoundPrepared(round, playersCount, weapons) {
  if (round._prep) return round._prep;
  const nF = round.frames.length;

  // Assign display numbers: CT players -> 1..5, T players -> 6..10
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
  const numByPi = new Array(playersCount).fill(0);
  ctIndices.forEach((pi, i) => { numByPi[pi] = i + 1; });
  tIndices.forEach((pi, i) => { numByPi[pi] = 6 + i; });

  // Index gear events by frame index -> list of events
  const gearByFrame = new Array(nF);
  for (const ev of (round.gear_ev || [])) {
    const fi = Math.max(0, Math.min(nF - 1, ev[0]));
    if (!gearByFrame[fi]) gearByFrame[fi] = [];
    gearByFrame[fi].push(ev);
  }

  // Build dense gear snapshot per frame (tiny references shared across unchanged frames!)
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

  // Precompute cumulative K / D inside this round per player by kill timestamp
  const prep = {
    ctIndices,
    tIndices,
    sideByPi,
    numByPi,
    startByPi,
    gearSnap,
    weapons,
  };
  round._prep = prep;
  return prep;
}

// ==================== 60FPS CANVAS RENDERER ====================
function drawCrossMark(ctx, x, y, r, color, lw = 2.4) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(8, 12, 18, 0.9)';
  ctx.lineWidth = lw + 2.2;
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
  const cssSize = Math.max(280, Math.round(rect.width || 560));
  const pxSize = Math.round(cssSize * dpr);
  if (canvas.width !== pxSize || canvas.height !== pxSize) {
    canvas.width = pxSize;
    canvas.height = pxSize;
  }

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssSize, cssSize);

  // 1. Crisp 2D radar floor plan (Nuke shows LOWER top-left & UPPER bottom-right simultaneously!)
  ctx.drawImage(radarImg, 0, 0, cssSize, cssSize);
  ctx.fillStyle = 'rgba(9, 13, 20, 0.22)';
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
  const scaleR = cssSize / 560;

  // Interpolate alive player positions once for reuse (shots, dots, labels)
  const pPos = new Array(replay.players.length).fill(null);
  for (let pi = 0; pi < replay.players.length; pi++) {
    const a = frame0[pi];
    if (!a || a === 0) continue;
    const b = frame1[pi];
    let u = a[0], v = a[1], yaw = a[2] * 2, hp = a[3];
    if (b && b !== 0) {
      // Avoid interpolating across Nuke floor jump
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

  // 2. Active Molotov / Smoke / Decoy / HE / Flash effects + Flight trajectories
  const nades = round.nades || [];
  // 2a. Molotovs & Smokes (under players or softly blended)
  for (let ni = 0; ni < nades.length; ni++) {
    const nd = nades[ni];
    if (simT < nd.t0 || simT > nd.t2) continue;

    // Flight trajectory while airborne (and fade briefly 0.7s after detonate)
    if (opts.showTrails && simT <= nd.t1 + 0.7 && nd.path && nd.path.length > 1) {
      const trailAlpha = simT <= nd.t1 ? 0.82 : Math.max(0, 1 - (simT - nd.t1) / 0.7) * 0.55;
      const tCol = nd.tp === 'smoke' ? `rgba(203, 213, 225, ${trailAlpha})`
        : nd.tp === 'he' ? `rgba(249, 115, 22, ${trailAlpha})`
        : nd.tp === 'flash' ? `rgba(254, 249, 195, ${trailAlpha})`
        : nd.tp === 'molo' ? `rgba(239, 68, 68, ${trailAlpha})`
        : `rgba(52, 211, 153, ${trailAlpha})`;
      ctx.save();
      ctx.strokeStyle = tCol;
      ctx.lineWidth = 1.7 * scaleR;
      ctx.setLineDash([4 * scaleR, 3 * scaleR]);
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
          ctx.stroke();
          // Flying grenade dot
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(cx, cy, 3.6 * scaleR, 0, Math.PI * 2);
          ctx.fillStyle = nd.tp === 'smoke' ? '#e2e8f0'
            : nd.tp === 'he' ? '#fb923c'
            : nd.tp === 'flash' ? '#fef08a'
            : nd.tp === 'molo' ? '#f87171'
            : '#34d399';
          ctx.fill();
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = '#090d14';
          ctx.stroke();
        }
      } else {
        ctx.stroke();
      }
      ctx.restore();
    }

    // Detonated effects (t1 .. t2)
    if (simT >= nd.t1 && simT <= nd.t2) {
      const [ex, ey] = toXY(nd.end[0], nd.end[1]);
      const elapsed = simT - nd.t1;
      const totalD = Math.max(0.1, nd.t2 - nd.t1);
      const remain = nd.t2 - simT;

      if (nd.tp === 'molo') {
        const fadeIn = Math.min(1, elapsed / 0.35);
        const fadeOut = Math.min(1, remain / 0.8);
        const alpha = fadeIn * fadeOut;
        const baseR = (21 + Math.sin(simT * 11 + ni) * 2.2) * scaleR;
        const grad = ctx.createRadialGradient(ex, ey, 2, ex, ey, baseR);
        grad.addColorStop(0, `rgba(254, 215, 102, ${0.72 * alpha})`);
        grad.addColorStop(0.48, `rgba(249, 115, 22, ${0.58 * alpha})`);
        grad.addColorStop(1, `rgba(220, 38, 38, 0)`);
        ctx.save();
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ex, ey, baseR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(251, 146, 60, ${0.72 * alpha})`;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([3, 3]);
        ctx.stroke();
        ctx.restore();
      } else if (nd.tp === 'smoke') {
        const grow = Math.min(1, elapsed / 0.55);
        const fadeOut = Math.min(1, remain / 2.2);
        const alpha = grow * fadeOut;
        const baseR = (10 + 18 * grow) * scaleR;
        const tint = nd.sd === 1 ? 'rgba(186, 218, 245,' : 'rgba(228, 218, 198,';
        ctx.save();
        const grad = ctx.createRadialGradient(ex, ey, baseR * 0.15, ex, ey, baseR);
        grad.addColorStop(0, `${tint} ${0.78 * alpha})`);
        grad.addColorStop(0.72, `${tint} ${0.56 * alpha})`);
        grad.addColorStop(1, `${tint} 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ex, ey, baseR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = nd.sd === 1
          ? `rgba(125, 211, 252, ${0.52 * alpha})`
          : `rgba(253, 224, 71, ${0.46 * alpha})`;
        ctx.lineWidth = 1.25;
        ctx.stroke();
        ctx.restore();
      } else if (nd.tp === 'he') {
        const p = Math.min(1, elapsed / totalD);
        const alpha = Math.max(0, 1 - p);
        const ringR = (6 + 26 * Math.pow(p, 0.55)) * scaleR;
        ctx.save();
        const grad = ctx.createRadialGradient(ex, ey, 1, ex, ey, ringR);
        grad.addColorStop(0, `rgba(254, 240, 138, ${0.9 * alpha})`);
        grad.addColorStop(0.45, `rgba(249, 115, 22, ${0.65 * alpha})`);
        grad.addColorStop(1, `rgba(239, 68, 68, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ex, ey, ringR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(251, 146, 60, ${0.95 * alpha})`;
        ctx.lineWidth = (2.8 - p * 1.8) * scaleR;
        ctx.beginPath();
        ctx.arc(ex, ey, ringR * 0.9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (nd.tp === 'flash') {
        const p = Math.min(1, elapsed / totalD);
        const alpha = Math.max(0, 1 - p);
        const rOut = (8 + 24 * Math.pow(p, 0.45)) * scaleR;
        ctx.save();
        const grad = ctx.createRadialGradient(ex, ey, 1, ex, ey, rOut);
        grad.addColorStop(0, `rgba(255, 255, 255, ${0.96 * alpha})`);
        grad.addColorStop(0.5, `rgba(254, 249, 195, ${0.55 * alpha})`);
        grad.addColorStop(1, `rgba(255, 255, 255, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ex, ey, rOut, 0, Math.PI * 2);
        ctx.fill();
        // 8-point starburst rays
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.92 * alpha})`;
        ctx.lineWidth = 1.6 * scaleR;
        for (let a = 0; a < 8; a++) {
          const ang = (a * Math.PI) / 4;
          const rl = rOut * (a % 2 === 0 ? 1.1 : 0.72);
          ctx.beginPath();
          ctx.moveTo(ex + Math.cos(ang) * 3, ey + Math.sin(ang) * 3);
          ctx.lineTo(ex + Math.cos(ang) * rl, ey + Math.sin(ang) * rl);
          ctx.stroke();
        }
        ctx.restore();
      } else if (nd.tp === 'decoy') {
        const fadeOut = Math.min(1, remain / 1.0);
        const pulse = (simT * 1.4 + ni * 0.37) % 1;
        const rP = (4 + 17 * pulse) * scaleR;
        ctx.save();
        ctx.strokeStyle = `rgba(52, 211, 153, ${(1 - pulse) * 0.85 * fadeOut})`;
        ctx.lineWidth = 1.8 * scaleR;
        ctx.beginPath();
        ctx.arc(ex, ey, rP, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = `rgba(52, 211, 153, ${0.9 * fadeOut})`;
        ctx.beginPath();
        ctx.arc(ex, ey, 3.2 * scaleR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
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
      const er = (14 + 62 * ep) * scaleR;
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
      ctx.arc(bx, by, 9 * scaleR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.font = `900 ${Math.round(10 * scaleR)}px system-ui`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✓', bx, by);
    } else {
      const pulse = (simT * 2.2) % 1;
      ctx.beginPath();
      ctx.arc(bx, by, (8 + 18 * pulse) * scaleR, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(244, 63, 94, ${(1 - pulse) * 0.9})`;
      ctx.lineWidth = 2.2 * scaleR;
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#fef2f2';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(bx, by, 6.2 * scaleR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = `900 ${Math.round(7.5 * scaleR)}px system-ui`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('C4', bx, by + 0.5);
    }
    ctx.restore();
  } else if (round.c4 && round.c4.length) {
    // Check if C4 is currently dropped on the ground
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
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.roundRect(bx - 7 * scaleR, by - 5 * scaleR, 14 * scaleR, 10 * scaleR, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#090d14';
      ctx.font = `900 ${Math.round(7 * scaleR)}px system-ui`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('C4', bx, by + 0.5);
      ctx.restore();
    }
  }

  // 4. Permanent Death Red Crosses (×) + Animated Kill Combat Lines (交火线)
  const kills = round.kills || [];
  for (const k of kills) {
    const [kt, ku, kv, klv, vu, vv, vlv, ki, vi, wIdx, kfl] = k;
    if (kt > simT) break;
    const [vx, vy] = toXY(vu, vv);
    const [kx, ky] = toXY(ku, kv);
    const age = simT - kt;

    // Combat duel line (vivid for 1.8s, or persistent subtle line if opts.persistKillLines)
    if ((age <= 1.8 || opts.persistKillLines) && klv === vlv && ki >= 0 && ki !== vi) {
      const alpha = age <= 1.8 ? Math.max(0.28, 1 - age / 1.8) : 0.32;
      const kSide = prep.sideByPi[ki];
      const lineCol = kSide === 1
        ? `rgba(96, 185, 255, ${alpha})`
        : `rgba(251, 191, 36, ${alpha})`;
      ctx.save();
      ctx.strokeStyle = lineCol;
      ctx.lineWidth = (age <= 0.45 ? 3.0 : 1.9) * scaleR;
      ctx.beginPath();
      ctx.moveTo(kx, ky);
      ctx.lineTo(vx, vy);
      ctx.stroke();
      // White-hot tracer core during initial 0.35s
      if (age <= 0.35) {
        ctx.strokeStyle = `rgba(255, 255, 255, ${1 - age / 0.35})`;
        ctx.lineWidth = 1.2 * scaleR;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Permanent crimson red X at death location!
    drawCrossMark(ctx, vx, vy, 5.8 * scaleR, '#f43f5e', 2.4 * scaleR);
    // Tiny faded player number next to death X
    const vNum = prep.numByPi[vi];
    if (vNum) {
      ctx.save();
      ctx.font = `700 ${Math.round(8.5 * scaleR)}px "JetBrains Mono", monospace`;
      ctx.fillStyle = 'rgba(253, 164, 175, 0.85)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(vNum), vx + 6.5 * scaleR, vy - 4 * scaleR);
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
    const len = (20 + 10 * (1 - dtS / 0.14)) * scaleR;
    ctx.save();
    ctx.strokeStyle = `rgba(254, 240, 138, ${0.82 * (1 - dtS / 0.14)})`;
    ctx.lineWidth = 1.8 * scaleR;
    ctx.beginPath();
    ctx.moveTo(px + Math.cos(rad) * 7 * scaleR, py + Math.sin(rad) * 7 * scaleR);
    ctx.lineTo(px + Math.cos(rad) * len, py + Math.sin(rad) * len);
    ctx.stroke();
    ctx.restore();
  }

  // 6. Alive Players (Numbered Circles 1–5 CT / 6–10 T + FOV Cone + HP Ring + Badges)
  const dotR = 9.2 * scaleR;
  for (let pi = 0; pi < replay.players.length; pi++) {
    const p = pPos[pi];
    if (!p) continue;
    const [px, py] = toXY(p.u, p.v);
    const isCt = prep.sideByPi[pi] === 1;
    const pNum = prep.numByPi[pi] || (pi + 1);
    const isSelected = opts.selectedPi === pi;
    const rad = (-p.yaw * Math.PI) / 180;

    // 6a. Facing FOV cone / sniper laser
    if (opts.showFov) {
      ctx.save();
      const coneLen = (p.fl & 1) ? 48 * scaleR : 22 * scaleR;
      const coneSpread = (p.fl & 1) ? 0.10 : 0.42;
      const grad = ctx.createRadialGradient(px, py, dotR * 0.5, px, py, coneLen);
      const rgb = (p.fl & 1) ? '250, 204, 21' : (isCt ? '56, 189, 248' : '251, 191, 36');
      grad.addColorStop(0, `rgba(${rgb}, 0.42)`);
      grad.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, coneLen, rad - coneSpread, rad + coneSpread);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 6b. Selected player tracking ring
    if (isSelected) {
      ctx.save();
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2.2 * scaleR;
      ctx.beginPath();
      ctx.arc(px, py, dotR + 5 * scaleR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 6c. Flashed white blind ring (fl & 4)
    if (p.fl & 4) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.lineWidth = 3.0 * scaleR;
      ctx.beginPath();
      ctx.arc(px, py, dotR + 3.2 * scaleR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 6d. Defusing spinning cyan ring (fl & 2)
    if (p.fl & 2) {
      ctx.save();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2.6 * scaleR;
      const a0 = simT * 6;
      ctx.beginPath();
      ctx.arc(px, py, dotR + 4.2 * scaleR, a0, a0 + Math.PI * 1.4);
      ctx.stroke();
      ctx.restore();
    }

    // 6e. Main player circle
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, dotR, 0, Math.PI * 2);
    ctx.fillStyle = isCt ? '#1d6ec9' : '#c97a16';
    ctx.fill();
    ctx.lineWidth = 1.6 * scaleR;
    ctx.strokeStyle = '#090d14';
    ctx.stroke();

    // Outer HP arc
    const hpFrac = Math.max(0, Math.min(1, p.hp / 100));
    if (hpFrac > 0) {
      ctx.beginPath();
      ctx.arc(px, py, dotR + 1.0 * scaleR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hpFrac);
      ctx.strokeStyle = p.hp <= 30 ? '#fb7185' : (isCt ? '#7dd3fc' : '#fde047');
      ctx.lineWidth = 1.8 * scaleR;
      ctx.stroke();
    }

    // Number 1..10 inside circle
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.round((pNum >= 10 ? 9.2 : 10.2) * scaleR)}px "JetBrains Mono", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(pNum), px, py + 0.5);

    // Carried C4 tiny badge
    if ((p.fl & 8) && !(round.plant_t != null && simT >= round.plant_t)) {
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#090d14';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(px + dotR * 0.85, py - dotR * 0.85, 3.6 * scaleR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Optional compact Name / Weapon micro-label
    if (opts.showLabels) {
      const pName = replay.players[pi]?.name || '';
      const wName = replay.weapons[p.dispW] || '';
      const lbl = wName ? `${pName} · ${wName}` : pName;
      ctx.font = `700 ${Math.round(9.2 * scaleR)}px "Microsoft YaHei", system-ui, sans-serif`;
      const tw = ctx.measureText(lbl).width;
      const ly = py + dotR + 9 * scaleR;
      ctx.fillStyle = 'rgba(10, 14, 22, 0.78)';
      ctx.beginPath();
      ctx.roundRect(px - tw / 2 - 4, ly - 6 * scaleR, tw + 8, 12 * scaleR, 2);
      ctx.fill();
      ctx.fillStyle = isCt ? '#bae6fd' : '#fef08a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lbl, px, ly);
    }
    ctx.restore();
  }

  // 7. Nuke Dual-Level Labels (UPPER & LOWER simultaneously visible!)
  if (replay.dual_level) {
    const drawLvlTag = (bx, by, txt, borderCol, alignRight = false) => {
      ctx.save();
      ctx.font = '700 11px "Microsoft YaHei", system-ui, sans-serif';
      const tw = ctx.measureText(txt).width;
      const boxW = tw + 14;
      const x0 = alignRight ? (cssSize - boxW - 10) : bx;
      ctx.fillStyle = 'rgba(11, 16, 25, 0.84)';
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.roundRect(x0, by, boxW, 20, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e6eef9';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, x0 + 7, by + 10);
      ctx.restore();
    };
    drawLvlTag(10, 10, 'LOWER · B包点 / 管道下层', 'rgba(56, 189, 248, 0.72)', false);
    drawLvlTag(0, cssSize - 30, 'UPPER · A包点 / 外场上层', 'rgba(245, 158, 11, 0.72)', true);
  }

  // 8. Map watermark bottom-left
  ctx.save();
  ctx.font = '800 11.5px "Microsoft YaHei", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(230, 238, 249, 0.68)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`${replay.map_name.toUpperCase()} · ${replay.map_name_zh}`, 10, cssSize - 8);
  ctx.restore();

  return pPos;
}

// ==================== MAIN MOUNTABLE 2D REPLAY PLAYER ====================
export async function mountMatchReplayPlayer(container, db, replayId, { initialRound = 1, compactHeader = false } = {}) {
  if (!container || !replayId) return;

  // Cancel any previous playback loop mounted on this container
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

  const state = {
    roundIdx: Math.max(0, Math.min(replay.rounds.length - 1, initialRound - 1)),
    t: 0,                 // negative during pre-round pause banner (-pauseDisp .. 0), >= 0 during live round
    playing: true,
    speed: 1,
    autoNext: true,
    showLabels: true,
    showFov: true,
    showTrails: true,
    persistKillLines: false,
    realTimePause: false, // false = sleek 3.5s pause showcase; true = full 30s official pause countdown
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

  // Build static outer shell
  const totalPauses = replay.rounds.filter(r => r.pause).length;
  container.innerHTML = `
    <div class="rp-shell">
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

      <!-- 官方风格顶部比分 + 计时 + 经济栏 -->
      <div class="rp-hud-top" id="rpHudTop"></div>

      <!-- 主三栏：CT 1-5 | 2D 平面图画布 | T 6-10 -->
      <div class="rp-main-grid">
        <div class="rp-roster is-ct" id="rpRosterCt"></div>

        <div class="rp-stage-col">
          <div class="rp-canvas-wrap">
            <canvas class="rp-canvas" id="rpCanvas"></canvas>
            <!-- 右上角实时击杀播报 -->
            <div class="rp-killfeed" id="rpKillfeed"></div>
            <!-- 战术/技术暂停横幅 -->
            <div class="rp-pause-overlay" id="rpPauseOverlay" hidden></div>
            <!-- 回合结束胜负横幅 -->
            <div class="rp-end-banner" id="rpEndBanner" hidden></div>
          </div>
        </div>

        <div class="rp-roster is-t" id="rpRosterT"></div>
      </div>

      <!-- 底部播放控制与时间轴 -->
      <div class="rp-controls">
        <div class="rp-ctrl-left">
          <button type="button" class="rp-btn is-primary" id="rpBtnPlay" title="播放 / 暂停 (空格)">⏸ 暂停</button>
          <button type="button" class="rp-btn" id="rpBtnPrev" title="上一回合">⏮</button>
          <button type="button" class="rp-btn" id="rpBtnNext" title="下一回合">⏭</button>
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
          <label class="rp-chk"><input type="checkbox" id="rpChkKillLines"/> 保留交火线</label>
          <label class="rp-chk"><input type="checkbox" id="rpChkAutoNext" checked/> 连播</label>
        </div>
      </div>

      <!-- 逐回合快速切换条（含胜负颜色与暂停标记） -->
      <div class="rp-rounds-strip" id="rpRoundsStrip"></div>

      <!-- 图例说明 -->
      <div class="rp-legend-bar">
        <span><b class="txt-ct">①–⑤</b> CT 防守</span>
        <span><b class="txt-t">⑥–⑩</b> T 进攻</span>
        <span><b class="txt-bad">×</b> 阵亡点</span>
        <span><i class="rp-dot is-smoke"></i>烟雾</span>
        <span><i class="rp-dot is-he"></i>手雷</span>
        <span><i class="rp-dot is-flash"></i>闪光</span>
        <span><i class="rp-dot is-molo"></i>燃烧</span>
        <span><i class="rp-dot is-decoy"></i>诱饵</span>
        <span><b style="color:#facc15">●</b> C4 携带/落点</span>
        <span><b style="color:#fbbf24">⏸</b> 回合前暂停</span>
      </div>
    </div>
  `;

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

    // Event markers on scrubber (kills + plant + pause boundary)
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

    // Active mid-round technical pause check
    const activeMidPause = (r.mid_pauses || []).find(mp => state.t >= mp.t && state.t <= mp.t + 2.5);

    hudTopEl.innerHTML = `
      <div class="rp-hud-team is-ct">
        <div class="rp-ht-main">
          ${teamMonogram(ctTeam, 'sm')}
          <div class="rp-ht-info">
            <div class="rp-ht-name"><span class="rp-side-chip is-ct">CT</span> <strong>${esc(ctTeam.name)}</strong></div>
            <div class="rp-ht-econ mono">
              <span class="rp-buy-pill ${ctBuy.cls}">${ctBuy.txt}</span>
              <span>装备 ${fmtMoney(r.eq?.[0])}</span>
              <span class="txt-muted">余额 ${fmtMoney(r.bal?.[0])}</span>
            </div>
          </div>
        </div>
        <div class="rp-ht-score mono txt-ct">${scCt}</div>
      </div>

      <div class="rp-hud-clock">
        <div class="rp-clock-val mono ${clockCls}">${clockHtml}</div>
        <div class="rp-clock-sub">${esc(subClock)}</div>
      </div>

      <div class="rp-hud-team is-t">
        <div class="rp-ht-score mono txt-t">${scT}</div>
        <div class="rp-ht-main">
          <div class="rp-ht-info" style="text-align:right">
            <div class="rp-ht-name" style="justify-content:flex-end"><strong>${esc(tTeam.name)}</strong> <span class="rp-side-chip is-t">T</span></div>
            <div class="rp-ht-econ mono" style="justify-content:flex-end">
              <span class="txt-muted">余额 ${fmtMoney(r.bal?.[1])}</span>
              <span>装备 ${fmtMoney(r.eq?.[1])}</span>
              <span class="rp-buy-pill ${tBuy.cls}">${tBuy.txt}</span>
            </div>
          </div>
          ${teamMonogram(tTeam, 'sm')}
        </div>
      </div>
    `;

    // Pre-round / mid-round Pause Banner overlay (preserve DOM while active so clicks never drop)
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

    // Round-End Winner Banner
    if (isRoundEnded) {
      const winTeam = r.win === 'CT' ? ctTeam : tTeam;
      endEl.hidden = false;
      endEl.className = `rp-end-banner is-${r.win === 'CT' ? 'ct' : 't'}`;
      endEl.innerHTML = `<strong>${esc(winTeam.name)} (${r.win}) 赢下 Round ${r.r}</strong><span>${reasonIcon(r.reason)} ${reasonLabel(r.reason)}</span>`;
    } else {
      endEl.hidden = true;
    }

    // Compute per-round kills so far per player
    const rkCnt = new Array(replay.players.length).fill(0);
    const recentKills = [];
    for (const k of (r.kills || [])) {
      if (k[0] > Math.max(0, state.t)) break;
      if (k[7] >= 0) rkCnt[k[7]]++;
      if (Math.max(0, state.t) - k[0] <= 6.5) recentKills.push(k);
    }

    // Live Killfeed (top-right inside radar)
    if (recentKills.length) {
      kfEl.innerHTML = recentKills.slice(-4).map(k => {
        const [, , , , , , , ki, vi, wIdx, kfl] = k;
        const kn = ki >= 0 ? replay.players[ki]?.name : '环境';
        const vn = replay.players[vi]?.name || '?';
        const kNum = ki >= 0 ? prep.numByPi[ki] : '';
        const vNum = prep.numByPi[vi] || '';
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
            <span class="${kSideCls}">${kNum ? `<b>${kNum}</b> ` : ''}${esc(kn)}</span>
            <span class="rp-kf-wpn">${esc(wNm)}${extras.length ? `<em>${extras.join('·')}</em>` : ''}</span>
            <span class="${vSideCls}"><b>${vNum}</b> ${esc(vn)}</span>
          </div>
        `;
      }).join('');
    } else {
      kfEl.innerHTML = '';
    }

    // Render left (CT 1..5) and right (T 6..10) numbered player rosters
    const renderSideRoster = (indices, isCt) => {
      const hdr = `<div class="rp-rhdr ${isCt ? 'is-ct' : 'is-t'}">${isCt ? 'CT 防守方 (1–5)' : 'T 进攻方 (6–10)'}</div>`;
      const rows = indices.map(pi => {
        const pl = replay.players[pi];
        const num = prep.numByPi[pi];
        const live = pPos[pi];
        const st0 = prep.startByPi[pi];
        const alive = Boolean(live);
        const hp = alive ? live.hp : 0;
        const wpnIdx = alive ? live.dispW : (st0 ? (st0[7] || st0[8]) : 0);
        const wpnName = replay.weapons[wpnIdx] || (alive ? '刀' : '已阵亡');
        const isSniper = wpnName === 'AWP' || wpnName === 'SSG08';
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
        const rk = rkCnt[pi];

        return `
          <button type="button" class="rp-prow ${alive ? '' : 'is-dead'} ${state.selectedPi === pi ? 'is-selected' : ''}" data-sel-pi="${pi}" title="点击高亮追踪 ${esc(pl?.name || '')}">
            <div class="rp-pr-top">
              <span class="rp-pnum ${isCt ? 'is-ct' : 'is-t'} mono">${alive ? num : '×'}</span>
              <span class="rp-pname">${esc(pl?.name || '')}</span>
              ${isLower ? '<span class="rp-lvl-chip">B下层</span>' : ''}
              ${hasC4 ? '<span class="rp-c4-chip">C4</span>' : ''}
              ${isDefusing ? '<span class="rp-def-chip">拆包</span>' : ''}
              ${isFlashed ? '<span class="rp-fl-chip">白</span>' : ''}
              ${rk > 0 ? `<span class="rp-rk-chip mono">${rk}K</span>` : ''}
              <span class="rp-php mono ${hp <= 30 && alive ? 'txt-bad' : ''}">${alive ? hp : 'DEAD'}</span>
            </div>
            <div class="rp-hp-bar"><div class="rp-hp-fill ${isCt ? 'is-ct' : 'is-t'} ${hp <= 30 ? 'is-low' : ''}" style="width:${hp}%"></div></div>
            <div class="rp-pr-bot">
              <span class="rp-wpn mono ${isSniper ? 'is-awp' : ''}">${esc(wpnName)}</span>
              <span class="rp-gear">
                ${alive && arm > 0 ? `<span class="rp-arm" title="护甲 ${arm}${hasHelm ? '+头盔' : ''}">${hasHelm ? '⛑' : '🛡'}</span>` : ''}
                ${alive && isCt && hasKit ? '<span class="rp-kit" title="拆弹钳">✂</span>' : ''}
                <span class="rp-utils">${alive ? utilIconsHtml(um) : ''}</span>
              </span>
              <span class="rp-cash mono">${fmtMoney(money)}</span>
            </div>
          </button>
        `;
      }).join('');
      return hdr + rows;
    };

    rosterCtEl.innerHTML = renderSideRoster(prep.ctIndices, true);
    rosterTEl.innerHTML = renderSideRoster(prep.tIndices, false);
  };

  const renderFrame = (forceHud = false) => {
    if (destroyed) return;
    const r = getRound();
    const pPos = drawReplayCanvas(canvas, radarImg, replay, r, state.t, state);
    sliderEl.value = String(state.t);
    timeCurEl.textContent = state.t < 0 ? `⏸ -${Math.ceil(-state.t)}s` : fmtClock(state.t);

    const now = performance.now();
    if (forceHud || now - lastHudTs >= 110) {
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

  // Bind delegated clickers (stable across 110ms HUD refreshes)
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

  // Bind playback controls
  btnPlay.addEventListener('click', () => {
    const r = getRound();
    const maxT = r.vis_dur || r.dur || 10;
    if (!state.playing && state.t >= maxT - 0.1) {
      state.t = 0;
    }
    state.playing = !state.playing;
    updatePlayBtn();
    renderFrame(true);
  });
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

  // Clean up animation frame automatically if container is detached on route navigation
  const cleanup = () => {
    destroyed = true;
    if (rafId != null) cancelAnimationFrame(rafId);
    rafId = null;
  };
  container._rpCleanup = cleanup;
  const obs = new MutationObserver(() => {
    if (!document.body.contains(container)) {
      cleanup();
      obs.disconnect();
    }
  });
  obs.observe(document.body, { childList: true, subtree: true });

  // Start at initial round!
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
          <a href="#/stats/replays/${encodeURIComponent(cur.replay_id)}" class="inline-link" style="font-size:12.5px">全赛事回放台 →</a>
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
    mountMatchReplayPlayer(mount, db, cur.replay_id, { compactHeader: true });
  };
  renderWrap();
}

/**
 * Full-tournament 2D Replay Hub (#/stats/replays/:replay_id?)
 */
export async function mountTournamentReplayHub(container, db, { initialReplayId = null } = {}) {
  if (!container) return;
  container.innerHTML = '<div class="box"><div class="card-b txt-muted" style="padding:32px;text-align:center">正在加载全赛事 2D 回合动态回放库…</div></div>';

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

    container.innerHTML = `
      <div class="box hm-box">
        <div class="card-h">
          <h3>2D 战术动态回放台 · Match 2D Demo Replays</h3>
          <span class="card-h-sub">已收录 S3 ${allReplays.length} 张真实比赛录像 · 支持全员编号移动、交火线与红叉、五类道具弹道/爆开、经济枪械与暂停展示</span>
        </div>
        <div class="card-b">
          <div class="hm-controls" style="margin-bottom:10px">
            <div class="hm-ctrl-grp">
              <span class="hm-ctrl-lbl">战队筛选</span>
              <select id="rpHubTeamSel" class="hm-select">
                <option value="all">全部战队 (${teamSet.length} 队)</option>
                ${teamSet.map(([tid, nm]) => `<option value="${esc(tid)}" ${state.teamFilter === tid ? 'selected' : ''}>${esc(nm)}</option>`).join('')}
              </select>
            </div>
            <div class="hm-ctrl-grp">
              <span class="hm-ctrl-lbl">地图筛选</span>
              <select id="rpHubMapSel" class="hm-select">
                <option value="all">全部 7 张地图</option>
                ${mapSet.map(([mc, lbl]) => `<option value="${esc(mc)}" ${state.mapFilter === mc ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}
              </select>
            </div>
            <div class="hm-ctrl-grp" style="flex:1;min-width:240px">
              <span class="hm-ctrl-lbl">选择场次</span>
              <select id="rpHubMatchSel" class="hm-select" style="max-width:none;flex:1">
                ${filtered.map(r => `
                  <option value="${esc(r.replay_id)}" ${r.replay_id === state.replayId ? 'selected' : ''}>
                    [${esc(r.date)} · ${esc(r.stage_label)}] ${esc(r.team_a.name)} ${r.score_a}:${r.score_b} ${esc(r.team_b.name)} · ${esc(r.map_name)}${r.maps_total > 1 ? ` (图${r.map_no})` : ''} · ${r.rounds_count}R${r.pauses_count ? ` · ${r.pauses_count}暂停` : ''}
                  </option>
                `).join('')}
              </select>
            </div>
          </div>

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
      const mount = container.querySelector('#rpHubStageMount');
      mountMatchReplayPlayer(mount, db, state.replayId, { compactHeader: false });
    });

    const mount = container.querySelector('#rpHubStageMount');
    if (filtered.length) {
      mountMatchReplayPlayer(mount, db, state.replayId, { compactHeader: false });
    } else {
      mount.innerHTML = '<div class="rp-loading txt-muted">当前筛选条件下暂无回放录像。</div>';
    }
  };

  drawHub();
}
