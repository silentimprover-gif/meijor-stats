/**
 * mapHeatmap.js — 交互式 2D 地图平面图热力图与选手站位习惯分析组件
 * 支持：
 *  1. 选手个人页（mountPlayerHeatmapPanel）：单选手全地图热力与 CT/T 站位习惯画像
 *  2. 统计数据「2D 地图热力图」子版块（mountTournamentHeatmapHub）：全赛事 / 战队 / 选手多维热力分析台
 */
import { esc } from '../store.js';
import { teamMonogram, playerAvatar } from './badges.js';

let _indexPromise = null;
const _mapCache = new Map();
const _imgCache = new Map();

export function loadHeatmapIndex() {
  if (!_indexPromise) {
    _indexPromise = fetch('data/heatmaps/index.json', { cache: 'no-cache' })
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      });
  }
  return _indexPromise;
}

export function loadMapHeatmap(mapCode) {
  if (!_mapCache.has(mapCode)) {
    const p = fetch(`data/heatmaps/${encodeURIComponent(mapCode)}.json`, { cache: 'no-cache' })
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      });
    _mapCache.set(mapCode, p);
  }
  return _mapCache.get(mapCode);
}

function loadRadarImage(src) {
  if (!_imgCache.has(src)) {
    _imgCache.set(src, new Promise((resolve, reject) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => resolve(im);
      im.onerror = reject;
      im.src = src;
    }));
  }
  return _imgCache.get(src);
}

// ==================== PERCEPTUAL THERMAL COLORMAPS ====================
function buildGradientLUT(stops) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 1;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  for (const [pos, col] of stops) g.addColorStop(pos, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 1);
  return ctx.getImageData(0, 0, 256, 1).data; // 256 * 4 Uint8ClampedArray
}

const PALETTES = {
  pos_all: buildGradientLUT([
    [0.00, 'rgba(0,0,0,0)'],
    [0.12, 'rgba(36, 128, 235, 0.45)'],
    [0.34, 'rgba(34, 211, 238, 0.72)'],
    [0.56, 'rgba(74, 222, 128, 0.84)'],
    [0.78, 'rgba(250, 204, 21, 0.92)'],
    [1.00, 'rgba(244, 63, 94, 0.98)'],
  ]),
  pos_ct: buildGradientLUT([
    [0.00, 'rgba(0,0,0,0)'],
    [0.12, 'rgba(29, 78, 216, 0.48)'],
    [0.36, 'rgba(56, 189, 248, 0.76)'],
    [0.64, 'rgba(45, 212, 191, 0.88)'],
    [0.86, 'rgba(250, 204, 21, 0.94)'],
    [1.00, 'rgba(255, 255, 255, 0.98)'],
  ]),
  pos_t: buildGradientLUT([
    [0.00, 'rgba(0,0,0,0)'],
    [0.12, 'rgba(180, 83, 9, 0.48)'],
    [0.38, 'rgba(245, 158, 11, 0.78)'],
    [0.68, 'rgba(249, 115, 22, 0.90)'],
    [0.88, 'rgba(239, 68, 68, 0.95)'],
    [1.00, 'rgba(254, 240, 138, 0.98)'],
  ]),
  kills: buildGradientLUT([
    [0.00, 'rgba(0,0,0,0)'],
    [0.14, 'rgba(16, 185, 129, 0.48)'],
    [0.42, 'rgba(52, 211, 153, 0.78)'],
    [0.72, 'rgba(163, 230, 53, 0.90)'],
    [1.00, 'rgba(254, 240, 138, 0.98)'],
  ]),
  deaths: buildGradientLUT([
    [0.00, 'rgba(0,0,0,0)'],
    [0.14, 'rgba(234, 88, 12, 0.48)'],
    [0.45, 'rgba(239, 68, 68, 0.80)'],
    [0.78, 'rgba(244, 63, 94, 0.92)'],
    [1.00, 'rgba(253, 186, 116, 0.98)'],
  ]),
  plants: buildGradientLUT([
    [0.00, 'rgba(0,0,0,0)'],
    [0.16, 'rgba(217, 119, 6, 0.50)'],
    [0.48, 'rgba(245, 158, 11, 0.82)'],
    [0.80, 'rgba(251, 191, 36, 0.94)'],
    [1.00, 'rgba(255, 251, 235, 0.98)'],
  ]),
};

const LEGEND_GRADIENTS = {
  pos_all: 'linear-gradient(90deg, #2480eb, #22d3ee, #4ade80, #facc15, #f43f5e)',
  pos_ct:  'linear-gradient(90deg, #1d4ed8, #38bdf8, #2dd4bf, #facc15, #ffffff)',
  pos_t:   'linear-gradient(90deg, #b45309, #f59e0b, #f97316, #ef4444, #fef08a)',
  kills:   'linear-gradient(90deg, #10b981, #34d399, #a3e635, #fef08a)',
  deaths:  'linear-gradient(90deg, #ea580c, #ef4444, #f43f5e, #fdba74)',
  plants:  'linear-gradient(90deg, #d97706, #f59e0b, #fbbf24, #fffbeb)',
};

function renderHeatLayer(points, paletteKey, radiusNorm = 24, canvasSize = 260) {
  // points: Array of [u(0..1000), v(0..1000), weight]
  const off = document.createElement('canvas');
  off.width = canvasSize;
  off.height = canvasSize;
  if (!points.length) return off;

  const rPx = Math.max(4, Math.round((radiusNorm / 1000) * canvasSize));
  const field = new Float32Array(canvasSize * canvasSize);

  // Precompute Gaussian kernel
  const kSize = rPx * 2 + 1;
  const kernel = new Float32Array(kSize * kSize);
  const sigma = rPx * 0.44;
  const inv2s2 = 1 / (2 * sigma * sigma);
  for (let dy = -rPx; dy <= rPx; dy++) {
    for (let dx = -rPx; dx <= rPx; dx++) {
      const d2 = dx * dx + dy * dy;
      if (d2 <= rPx * rPx) {
        kernel[(dy + rPx) * kSize + (dx + rPx)] = Math.exp(-d2 * inv2s2);
      }
    }
  }

  for (let i = 0; i < points.length; i++) {
    const [u, v, w = 1] = points[i];
    const cx = Math.round((u / 1000) * (canvasSize - 1));
    const cy = Math.round((v / 1000) * (canvasSize - 1));
    const x0 = Math.max(0, cx - rPx);
    const x1 = Math.min(canvasSize - 1, cx + rPx);
    const y0 = Math.max(0, cy - rPx);
    const y1 = Math.min(canvasSize - 1, cy + rPx);
    for (let y = y0; y <= y1; y++) {
      const kRow = (y - cy + rPx) * kSize;
      const fRow = y * canvasSize;
      for (let x = x0; x <= x1; x++) {
        const kv = kernel[kRow + (x - cx + rPx)];
        if (kv > 0) field[fRow + x] += kv * w;
      }
    }
  }

  // Soft percentile cap so one dense spawn/anchor spot doesn't wash out other routes
  const nonZero = [];
  for (let i = 0; i < field.length; i++) {
    if (field[i] > 0.01) nonZero.push(field[i]);
  }
  if (!nonZero.length) return off;
  nonZero.sort((a, b) => a - b);
  const p96 = nonZero[Math.min(nonZero.length - 1, Math.floor(nonZero.length * 0.965))];
  const pMax = nonZero[nonZero.length - 1];
  const normMax = Math.max(0.01, p96 * 0.72 + pMax * 0.28);

  const lut = PALETTES[paletteKey] || PALETTES.pos_all;
  const ctx = off.getContext('2d');
  const imgData = ctx.createImageData(canvasSize, canvasSize);
  const out = imgData.data;

  for (let i = 0; i < field.length; i++) {
    const raw = field[i];
    if (raw <= 0.005) continue;
    const norm = Math.min(1, Math.pow(raw / normMax, 0.78));
    if (norm < 0.04) continue;
    const idx = Math.min(255, Math.floor(norm * 255)) * 4;
    const o = i * 4;
    out[o]     = lut[idx];
    out[o + 1] = lut[idx + 1];
    out[o + 2] = lut[idx + 2];
    out[o + 3] = Math.round(lut[idx + 3] * Math.min(1, norm * 2.4));
  }
  ctx.putImageData(imgData, 0, 0);
  return off;
}

function drawArrowLine(ctx, x1, y1, x2, y2, color, width = 1.6) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  const ang = Math.atan2(y2 - y1, x2 - x1);
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len > 14) {
    const hl = Math.min(9, len * 0.25);
    const mx = x2 - Math.cos(ang) * 5;
    const my = y2 - Math.sin(ang) * 5;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.lineTo(mx - hl * Math.cos(ang - 0.45), my - hl * Math.sin(ang - 0.45));
    ctx.lineTo(mx - hl * Math.cos(ang + 0.45), my - hl * Math.sin(ang + 0.45));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawCross(ctx, x, y, r, color, lw = 2.1) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r, y - r);
  ctx.lineTo(x + r, y + r);
  ctx.moveTo(x + r, y - r);
  ctx.lineTo(x - r, y + r);
  ctx.stroke();
  ctx.restore();
}

/**
 * Filter & collect data for current view state
 */
function queryMapData(mapData, opts) {
  const {
    teamId = 'all',
    playerId = 'all',
    side = 'all',   // 'all' | 'ct' | 't'
    phase = 'all',  // 'all' | '0' | '1' | '2'
    layer = 'pos',  // 'pos' | 'kills' | 'deaths' | 'opening' | 'plants'
  } = opts;

  const players = mapData.players || [];
  const matchPIdx = new Set();
  players.forEach((p, idx) => {
    if (playerId !== 'all') {
      if (p.id === playerId) matchPIdx.add(idx);
    } else if (teamId !== 'all') {
      if (p.tid === teamId) matchPIdx.add(idx);
    } else {
      matchPIdx.add(idx);
    }
  });

  const sideNum = side === 'ct' ? 1 : (side === 't' ? 0 : -1);
  const phNum = phase === 'all' ? -1 : Number(phase);

  // 1. Position heat points
  const posPts = [];
  if (layer === 'pos') {
    const agg = new Map();
    for (const idx of matchPIdx) {
      const p = players[idx];
      for (const [ub, vb, s, ph, cnt] of (p.pos || [])) {
        if (sideNum !== -1 && s !== sideNum) continue;
        if (phNum !== -1 && ph !== phNum) continue;
        const key = (ub << 10) | vb;
        agg.set(key, (agg.get(key) || 0) + cnt);
      }
    }
    for (const [key, w] of agg.entries()) {
      posPts.push([key >> 10, key & 1023, w]);
    }
  }

  // 2. Combat duels (duel = [ku, kv, vu, vv, k_side, k_idx, v_idx, flags, k_z, v_z])
  const duels = mapData.duels || [];
  const filteredDuels = [];
  const heatPts = [];
  const hoverItems = [];

  if (layer === 'kills' || layer === 'deaths' || layer === 'opening') {
    const isSingleScope = playerId !== 'all' || teamId !== 'all';
    for (const d of duels) {
      const [ku, kv, vu, vv, kSide, kIdx, vIdx, flags, kZ, vZ] = d;
      const isOpen = (flags & 1) !== 0;
      if (layer === 'opening' && !isOpen) continue;

      const kMatch = matchPIdx.has(kIdx);
      const vMatch = matchPIdx.has(vIdx);
      const vSide = kSide === 1 ? 0 : 1;

      if (layer === 'kills') {
        if (!kMatch) continue;
        if (sideNum !== -1 && kSide !== sideNum) continue;
        filteredDuels.push({ ku, kv, vu, vv, kSide, kIdx, vIdx, flags, kZ, vZ, kind: 'kill' });
        heatPts.push([ku, kv, 1]);
        hoverItems.push({ u: ku, v: kv, d, kind: 'kill' });
      } else if (layer === 'deaths') {
        if (!vMatch) continue;
        if (sideNum !== -1 && vSide !== sideNum) continue;
        filteredDuels.push({ ku, kv, vu, vv, kSide, kIdx, vIdx, flags, kZ, vZ, kind: 'death' });
        heatPts.push([vu, vv, 1]);
        hoverItems.push({ u: vu, v: vv, d, kind: 'death' });
      } else if (layer === 'opening') {
        if (isSingleScope) {
          // Show both our opening kills & our opening deaths
          if (kMatch && (sideNum === -1 || kSide === sideNum)) {
            filteredDuels.push({ ku, kv, vu, vv, kSide, kIdx, vIdx, flags, kZ, vZ, kind: 'open_win' });
            hoverItems.push({ u: ku, v: kv, d, kind: 'open_win' });
          }
          if (vMatch && (sideNum === -1 || vSide === sideNum)) {
            filteredDuels.push({ ku, kv, vu, vv, kSide, kIdx, vIdx, flags, kZ, vZ, kind: 'open_loss' });
            hoverItems.push({ u: vu, v: vv, d, kind: 'open_loss' });
          }
        } else {
          if (sideNum !== -1 && kSide !== sideNum) continue;
          filteredDuels.push({ ku, kv, vu, vv, kSide, kIdx, vIdx, flags, kZ, vZ, kind: kSide === 1 ? 'open_ct' : 'open_t' });
          heatPts.push([ku, kv, 1]);
          hoverItems.push({ u: ku, v: kv, d, kind: kSide === 1 ? 'open_ct' : 'open_t' });
        }
      }
    }
  }

  // 3. Bomb plants ([u, v, site_idx, p_idx, tid])
  const filteredPlants = [];
  if (layer === 'plants') {
    for (const pl of (mapData.plants || [])) {
      const [u, v, siteIdx, pIdx, tid] = pl;
      if (playerId !== 'all' && (pIdx < 0 || players[pIdx]?.id !== playerId)) continue;
      if (playerId === 'all' && teamId !== 'all' && tid !== teamId) continue;
      filteredPlants.push({ u, v, siteIdx, pIdx, tid });
      heatPts.push([u, v, 1]);
      hoverItems.push({ u, v, plant: pl, kind: 'plant' });
    }
  }

  return { posPts, heatPts, filteredDuels, filteredPlants, hoverItems };
}

/**
 * Draw full interactive 2D radar + heatmap + vector/point overlays onto canvas
 */
async function drawRadarScene(canvas, mapData, state) {
  const radarImg = await loadRadarImage(mapData.radar);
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

  // 1. Crisp 2D radar floor plan
  ctx.drawImage(radarImg, 0, 0, cssSize, cssSize);
  // Subtle dark glaze so thermal glow stands out sharply
  ctx.fillStyle = 'rgba(10, 14, 22, 0.18)';
  ctx.fillRect(0, 0, cssSize, cssSize);

  const q = queryMapData(mapData, state);
  const toXY = (u, v) => [(u / 1000) * cssSize, (v / 1000) * cssSize];
  const { layer, side, showVectors, showDots, playerId, teamId } = state;

  // 2. Gaussian thermal layer
  if (layer === 'pos' && q.posPts.length) {
    const pal = side === 'ct' ? 'pos_ct' : (side === 't' ? 'pos_t' : 'pos_all');
    const radius = playerId !== 'all' ? 28 : 22;
    const heat = renderHeatLayer(q.posPts, pal, radius, 260);
    ctx.save();
    ctx.globalAlpha = 0.88;
    ctx.drawImage(heat, 0, 0, cssSize, cssSize);
    ctx.restore();
  } else if ((layer === 'kills' || layer === 'deaths') && q.heatPts.length) {
    const radius = playerId !== 'all' ? 30 : 23;
    const heat = renderHeatLayer(q.heatPts, layer, radius, 260);
    ctx.save();
    ctx.globalAlpha = 0.82;
    ctx.drawImage(heat, 0, 0, cssSize, cssSize);
    ctx.restore();
  } else if (layer === 'plants' && q.heatPts.length) {
    const heat = renderHeatLayer(q.heatPts, 'plants', 22, 260);
    ctx.save();
    ctx.globalAlpha = 0.78;
    ctx.drawImage(heat, 0, 0, cssSize, cssSize);
    ctx.restore();
  } else if (layer === 'opening' && playerId === 'all' && teamId === 'all' && q.heatPts.length) {
    const pal = side === 'ct' ? 'pos_ct' : (side === 't' ? 'pos_t' : 'pos_all');
    const heat = renderHeatLayer(q.heatPts, pal, 24, 260);
    ctx.save();
    ctx.globalAlpha = 0.62;
    ctx.drawImage(heat, 0, 0, cssSize, cssSize);
    ctx.restore();
  }

  // 3. Duel vector arrows (Killer -> Victim)
  const capVectors = q.filteredDuels.length > 180 ? q.filteredDuels.slice(-180) : q.filteredDuels;
  if ((layer === 'kills' || layer === 'deaths' || layer === 'opening') && (showVectors || layer === 'opening')) {
    for (const d of capVectors) {
      const [x1, y1] = toXY(d.ku, d.kv);
      const [x2, y2] = toXY(d.vu, d.vv);
      let col = 'rgba(52, 211, 153, 0.42)';
      if (d.kind === 'death' || d.kind === 'open_loss') col = 'rgba(248, 113, 113, 0.46)';
      else if (d.kind === 'open_win') col = 'rgba(52, 211, 153, 0.72)';
      else if (d.kind === 'open_ct') col = 'rgba(56, 189, 248, 0.42)';
      else if (d.kind === 'open_t') col = 'rgba(245, 158, 11, 0.42)';
      drawArrowLine(ctx, x1, y1, x2, y2, col, layer === 'opening' ? 1.8 : 1.35);
    }
  }

  // 4. Crisp marker dots
  if ((layer === 'kills' || layer === 'deaths') && showDots) {
    const dotR = playerId !== 'all' ? 4.2 : 2.8;
    for (const d of q.filteredDuels) {
      const isAwp = (d.flags & 4) !== 0;
      const isOpen = (d.flags & 1) !== 0;
      if (layer === 'kills') {
        const [x, y] = toXY(d.ku, d.kv);
        ctx.beginPath();
        ctx.arc(x, y, isOpen ? dotR + 1.2 : dotR, 0, Math.PI * 2);
        ctx.fillStyle = isAwp ? '#facc15' : '#34d399';
        ctx.fill();
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = 'rgba(10, 14, 22, 0.85)';
        ctx.stroke();
      } else {
        const [x, y] = toXY(d.vu, d.vv);
        drawCross(ctx, x, y, dotR, isOpen ? '#fbbf24' : '#f87171', playerId !== 'all' ? 2.0 : 1.5);
      }
    }
  } else if (layer === 'opening') {
    const dotR = playerId !== 'all' ? 5.2 : 3.6;
    for (const d of q.filteredDuels) {
      if (d.kind === 'open_loss') {
        const [x, y] = toXY(d.vu, d.vv);
        drawCross(ctx, x, y, dotR, '#fb7185', 2.2);
      } else {
        const [x, y] = toXY(d.ku, d.kv);
        ctx.beginPath();
        ctx.arc(x, y, dotR, 0, Math.PI * 2);
        ctx.fillStyle = d.kind === 'open_win' ? '#34d399' : (d.kSide === 1 ? '#38bdf8' : '#f59e0b');
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = '#0b1018';
        ctx.stroke();
      }
    }
  } else if (layer === 'plants') {
    for (const pl of q.filteredPlants) {
      const [x, y] = toXY(pl.u, pl.v);
      ctx.beginPath();
      ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = pl.siteIdx === 0 ? '#f59e0b' : '#22d3ee';
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = '#0b1018';
      ctx.stroke();
    }
  }

  // 5. Dual-level indicator for de_nuke
  if (mapData.dual_level) {
    const drawBadge = (bx, by, txt, col) => {
      ctx.save();
      ctx.font = '700 11px "Microsoft YaHei", system-ui, sans-serif';
      const tw = ctx.measureText(txt).width;
      ctx.fillStyle = 'rgba(13, 18, 28, 0.82)';
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(bx, by, tw + 14, 20, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e6eef9';
      ctx.fillText(txt, bx + 7, by + 13.5);
      ctx.restore();
    };
    drawBadge(10, 10, 'LOWER · B包点 / 管道下层', 'rgba(56, 189, 248, 0.65)');
    drawBadge(cssSize - 178, cssSize - 30, 'UPPER · A包点 / 外场上层', 'rgba(245, 158, 11, 0.65)');
  }

  // 6. Subtle map title watermark in bottom-left
  ctx.save();
  ctx.font = '800 12px "Microsoft YaHei", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(230, 238, 249, 0.72)';
  ctx.fillText(`${mapData.map_name.toUpperCase()} · ${mapData.map_name_zh}`, 10, cssSize - 10);
  ctx.restore();

  return q;
}

function attachHoverTooltip(canvas, tipEl, mapData, getQuery) {
  if (!canvas || !tipEl) return;
  const players = mapData.players || [];
  const zones = mapData.zones || [];

  canvas.onmousemove = e => {
    const q = getQuery();
    if (!q || !q.hoverItems || !q.hoverItems.length) {
      tipEl.hidden = true;
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const u = ((e.clientX - rect.left) / rect.width) * 1000;
    const v = ((e.clientY - rect.top) / rect.height) * 1000;
    let best = null;
    let bestD2 = 22 * 22;
    for (const item of q.hoverItems) {
      const dx = item.u - u;
      const dy = item.v - v;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = item;
      }
    }
    if (!best) {
      tipEl.hidden = true;
      return;
    }

    let html = '';
    if (best.kind === 'plant') {
      const [, , siteIdx, pIdx] = best.plant;
      const planter = pIdx >= 0 ? players[pIdx]?.name : 'T 方选手';
      html = `
        <div class="hm-tip-title">${siteIdx === 0 ? 'A 包点下包' : 'B 包点下包'}</div>
        <div class="hm-tip-sub">下包选手：<strong>${esc(planter || '未知')}</strong></div>
      `;
    } else {
      const [, , , , kSide, kIdx, vIdx, flags, kZ, vZ] = best.d;
      const kn = players[kIdx]?.name || '?';
      const vn = players[vIdx]?.name || '?';
      const tags = [];
      if (flags & 1) tags.push('首杀');
      if (flags & 2) tags.push('爆头');
      if (flags & 4) tags.push('狙杀');
      if (flags & 8) tags.push('穿烟/盲杀');
      const kSideStr = kSide === 1 ? 'CT' : 'T';
      const zoneStr = best.kind === 'death' || best.kind === 'open_loss' ? (zones[vZ] || '') : (zones[kZ] || '');
      html = `
        <div class="hm-tip-title">
          <span class="${kSide === 1 ? 'txt-ct' : 'txt-t'}">[${kSideStr}]</span>
          ${esc(kn)} → ${esc(vn)}
          ${tags.length ? `<span class="hm-tip-tag">${esc(tags.join('·'))}</span>` : ''}
        </div>
        <div class="hm-tip-sub">位置：${esc(zoneStr || '交火区')}</div>
      `;
    }
    tipEl.innerHTML = html;
    tipEl.hidden = false;
    const tx = Math.min(rect.width - 210, Math.max(8, e.clientX - rect.left + 12));
    const ty = Math.min(rect.height - 64, Math.max(8, e.clientY - rect.top - 48));
    tipEl.style.left = `${tx}px`;
    tipEl.style.top = `${ty}px`;
  };
  canvas.onmouseleave = () => { tipEl.hidden = true; };
}

function renderZoneBars(zonePairs, zones, barClass) {
  if (!zonePairs || !zonePairs.length) {
    return '<div class="txt-muted" style="font-size:12.5px;padding:6px 0">该阵营暂无足够站位样本</div>';
  }
  const maxPct = Math.max(15, ...zonePairs.map(x => x[1]));
  return zonePairs.slice(0, 5).map(([zi, pct], idx) => {
    const lbl = zones[zi] || '其他';
    return `
      <div class="hm-zbar-row">
        <span class="hm-zbar-rk mono">${idx + 1}.</span>
        <span class="hm-zbar-lbl" title="${esc(lbl)}">${esc(lbl)}</span>
        <div class="hm-zbar-track">
          <div class="hm-zbar-fill ${barClass}" style="width:${Math.min(100, (pct / maxPct) * 100).toFixed(1)}%"></div>
        </div>
        <span class="hm-zbar-val mono">${pct.toFixed(1)}%</span>
      </div>
    `;
  }).join('');
}

function renderPlayerHabitCard(pMap, mapData, { showProfileLink = false, team = null } = {}) {
  const zones = mapData.zones || [];
  const openAtt = (pMap.ok || 0) + (pMap.od || 0);
  const openWr = openAtt > 0 ? Math.round((pMap.ok / openAtt) * 100) : null;
  const kdDiff = (pMap.k || 0) - (pMap.d || 0);

  return `
    <div class="hm-habit-card">
      <div class="hm-habit-head">
        <div class="hm-habit-who">
          ${team ? teamMonogram(team, 'sm') : ''}
          <strong>${esc(pMap.name)}</strong>
          <span class="txt-muted mono" style="font-size:12px">${esc(mapData.map_name)} · ${pMap.m} 图 (${pMap.ct_r + pMap.t_r}R)</span>
        </div>
        ${showProfileLink ? `<a href="#/player/${encodeURIComponent(pMap.id)}" class="inline-link" style="font-size:12.5px">个人档案 →</a>` : ''}
      </div>

      <div class="hm-habit-tags">
        <span class="hm-role-pill is-ct">CT 防守：<strong>${esc(pMap.ct_tag)}</strong></span>
        <span class="hm-role-pill is-t">T 进攻：<strong>${esc(pMap.t_tag)}</strong></span>
      </div>

      <p class="hm-habit-summary">${esc(pMap.sum)}</p>

      <div class="hm-habit-kpis">
        <div class="hm-hk">
          <span>图内 K-D</span>
          <strong class="mono ${kdDiff > 0 ? 'txt-good' : (kdDiff < 0 ? 'txt-bad' : '')}">${pMap.k}-${pMap.d} (${kdDiff >= 0 ? '+' : ''}${kdDiff})</strong>
        </div>
        <div class="hm-hk">
          <span>CT / T 回合</span>
          <strong class="mono"><span class="txt-ct">${pMap.ct_r}</span> / <span class="txt-t">${pMap.t_r}</span></strong>
        </div>
        <div class="hm-hk">
          <span>首杀对枪</span>
          <strong class="mono">${pMap.ok}胜-${pMap.od}负${openWr != null ? ` (${openWr}%)` : ''}</strong>
        </div>
      </div>

      <div class="hm-habit-sec">
        <div class="hm-habit-sec-t"><span class="txt-ct">●</span> CT 防守方常驻点位 TOP 5</div>
        ${renderZoneBars(pMap.ct_z, zones, 'is-ct')}
      </div>

      <div class="hm-habit-sec">
        <div class="hm-habit-sec-t"><span class="txt-t">●</span> T 进攻方常规落位 TOP 5</div>
        ${renderZoneBars(pMap.t_z, zones, 'is-t')}
      </div>

      <div class="hm-habit-sec">
        <div class="hm-habit-sec-t">主要交火点位 K-D 明细</div>
        ${(pMap.kz && pMap.kz.length) ? `
          <div class="hm-kz-grid">
            ${pMap.kz.slice(0, 6).map(([zi, k, d]) => {
              const df = k - d;
              return `
                <div class="hm-kz-item">
                  <span class="hm-kz-name" title="${esc(zones[zi] || '')}">${esc((zones[zi] || '').split(' (')[0])}</span>
                  <span class="hm-kz-stat mono">
                    <span class="txt-good">${k}</span>-<span class="txt-bad">${d}</span>
                    <em class="${df > 0 ? 'txt-good' : (df < 0 ? 'txt-bad' : 'txt-muted')}">(${df >= 0 ? '+' : ''}${df})</em>
                  </span>
                </div>
              `;
            }).join('')}
          </div>
        ` : '<div class="txt-muted" style="font-size:12.5px">暂无点位交火明细</div>'}
      </div>
    </div>
  `;
}

function getLegendInfo(state) {
  const { layer, side } = state;
  if (layer === 'pos') {
    const k = side === 'ct' ? 'pos_ct' : (side === 't' ? 'pos_t' : 'pos_all');
    const lbl = side === 'ct' ? 'CT 防守站位密度' : (side === 't' ? 'T 进攻站位密度' : '全阵营站位密度');
    return { grad: LEGEND_GRADIENTS[k], left: '低频路过', right: `${lbl} · 高频常驻` };
  }
  if (layer === 'kills') return { grad: LEGEND_GRADIENTS.kills, left: '单次击杀', right: '高产火力点（黄点=AWP狙杀）' };
  if (layer === 'deaths') return { grad: LEGEND_GRADIENTS.deaths, left: '零星阵亡', right: '高危阵亡点（× 标记落点）' };
  if (layer === 'opening') return { grad: LEGEND_GRADIENTS.pos_all, left: '绿/蓝/橙=首杀发起点', right: '箭头指向被首杀点位（×=被首杀）' };
  return { grad: LEGEND_GRADIENTS.plants, left: '金橙=A包点下包', right: '青蓝=B包点下包' };
}

/**
 * 1. 选手个人页专属：2D 地图热力图与站位习惯面板
 */
export async function mountPlayerHeatmapPanel(container, db, player, { initialMap = null } = {}) {
  if (!container || !player) return;
  container.innerHTML = '<div class="box"><div class="card-b txt-muted" style="padding:26px;text-align:center">正在加载 2D 地图平面图与 Demo 空间热力数据…</div></div>';

  let idx;
  try {
    idx = await loadHeatmapIndex();
  } catch (err) {
    container.innerHTML = `<div class="box"><div class="card-b txt-muted">暂未加载到 2D 热力图数据（${esc(err?.message || '')}）。</div></div>`;
    return;
  }

  const availMaps = idx.player_maps?.[player.id] || [];
  if (!availMaps.length) {
    container.innerHTML = `
      <div class="box">
        <div class="card-h"><h3>2D 地图热力图与站位习惯</h3></div>
        <div class="card-b txt-muted" style="padding:22px">
          该选手当前在 S3 空间热力库中暂无 Demo 录像记录（注：历史届次 S2 仅含赛果汇总，不含逐秒 Demo 坐标）。
        </div>
      </div>
    `;
    return;
  }

  const state = {
    mapCode: (initialMap && availMaps.some(m => m.map === initialMap)) ? initialMap : availMaps[0].map,
    side: 'all',
    layer: 'pos',
    phase: 'all',
    showVectors: false,
    showDots: true,
    playerId: player.id,
    teamId: 'all',
  };

  let curMapData = null;
  let curQuery = null;

  const renderShell = async () => {
    container.innerHTML = `
      <div class="box hm-box">
        <div class="card-h">
          <h3>2D 地图热力图与站位习惯 · ${esc(player.name)}</h3>
          <span class="card-h-sub">基于 S3 真实 Demo 逐回合坐标投影 · <a href="#/stats/heatmaps" class="inline-link">打开全赛事热力图分析台 →</a></span>
        </div>
        <div class="card-b">
          <!-- 地图切换条 -->
          <div class="hm-map-pills" id="hmPlayerMapPills">
            ${availMaps.map(m => `
              <button type="button" class="hm-map-pill ${m.map === state.mapCode ? 'is-active' : ''}" data-map="${esc(m.map)}">
                <strong>${esc(m.map_name)}</strong>
                <span>${esc(m.map_name_zh)} · ${m.matches}图/${m.rounds}R</span>
              </button>
            `).join('')}
          </div>

          <!-- 控制栏 -->
          <div class="hm-controls">
            <div class="hm-ctrl-grp">
              <span class="hm-ctrl-lbl">阵营</span>
              <div class="hm-seg" data-ctrl="side">
                <button type="button" class="${state.side === 'all' ? 'is-active' : ''}" data-val="all">全部</button>
                <button type="button" class="${state.side === 'ct' ? 'is-active is-ct' : ''}" data-val="ct">CT 防守</button>
                <button type="button" class="${state.side === 't' ? 'is-active is-t' : ''}" data-val="t">T 进攻</button>
              </div>
            </div>

            <div class="hm-ctrl-grp">
              <span class="hm-ctrl-lbl">图层</span>
              <div class="hm-seg" data-ctrl="layer">
                <button type="button" class="${state.layer === 'pos' ? 'is-active' : ''}" data-val="pos">站位热力</button>
                <button type="button" class="${state.layer === 'kills' ? 'is-active' : ''}" data-val="kills">击杀点位</button>
                <button type="button" class="${state.layer === 'deaths' ? 'is-active' : ''}" data-val="deaths">阵亡点位</button>
                <button type="button" class="${state.layer === 'opening' ? 'is-active' : ''}" data-val="opening">首杀对枪</button>
              </div>
            </div>

            ${state.layer === 'pos' ? `
              <div class="hm-ctrl-grp">
                <span class="hm-ctrl-lbl">回合阶段</span>
                <div class="hm-seg" data-ctrl="phase">
                  <button type="button" class="${state.phase === 'all' ? 'is-active' : ''}" data-val="all">全回合</button>
                  <button type="button" class="${state.phase === '0' ? 'is-active' : ''}" data-val="0">开局默认</button>
                  <button type="button" class="${state.phase === '1' ? 'is-active' : ''}" data-val="1">中期控图</button>
                  <button type="button" class="${state.phase === '2' ? 'is-active' : ''}" data-val="2">残局后期</button>
                </div>
              </div>
            ` : `
              <div class="hm-ctrl-grp">
                <label class="hm-chk"><input type="checkbox" id="hmChkVec" ${state.showVectors || state.layer === 'opening' ? 'checked' : ''} ${state.layer === 'opening' ? 'disabled' : ''}/> 显示交火连线</label>
                ${state.layer !== 'opening' ? `<label class="hm-chk"><input type="checkbox" id="hmChkDots" ${state.showDots ? 'checked' : ''}/> 显示精准落点</label>` : ''}
              </div>
            `}
          </div>

          <div class="hm-stage-grid">
            <div class="hm-canvas-col">
              <div class="hm-canvas-wrap">
                <canvas id="hmPlayerCanvas" class="hm-canvas"></canvas>
                <div id="hmPlayerTip" class="hm-tooltip" hidden></div>
              </div>
              <div class="hm-legend" id="hmPlayerLegend"></div>
            </div>
            <div class="hm-side-col" id="hmPlayerHabitMount">
              <div class="txt-muted" style="padding:18px;text-align:center">加载地图习惯分析…</div>
            </div>
          </div>
        </div>
      </div>
    `;

    // Bind controls
    container.querySelectorAll('#hmPlayerMapPills button').forEach(btn => {
      btn.addEventListener('click', () => {
        state.mapCode = btn.dataset.map;
        renderShell();
      });
    });
    container.querySelectorAll('.hm-seg button').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.parentElement.dataset.ctrl;
        state[key] = btn.dataset.val;
        renderShell();
      });
    });
    container.querySelector('#hmChkVec')?.addEventListener('change', e => {
      state.showVectors = Boolean(e.target.checked);
      paint();
    });
    container.querySelector('#hmChkDots')?.addEventListener('change', e => {
      state.showDots = Boolean(e.target.checked);
      paint();
    });

    const paint = async () => {
      try {
        curMapData = await loadMapHeatmap(state.mapCode);
      } catch (e) {
        return;
      }
      const canvas = container.querySelector('#hmPlayerCanvas');
      const tipEl = container.querySelector('#hmPlayerTip');
      const legEl = container.querySelector('#hmPlayerLegend');
      const habEl = container.querySelector('#hmPlayerHabitMount');
      if (!canvas) return;

      curQuery = await drawRadarScene(canvas, curMapData, state);
      attachHoverTooltip(canvas, tipEl, curMapData, () => curQuery);

      const leg = getLegendInfo(state);
      const sampleDesc = state.layer === 'pos'
        ? `热力网格点 ${curQuery.posPts.length} 格`
        : `筛选出 ${curQuery.filteredDuels.length} 次交火`;
      if (legEl) {
        legEl.innerHTML = `
          <span class="hm-leg-lbl">${esc(leg.left)}</span>
          <span class="hm-leg-bar" style="background:${leg.grad}"></span>
          <span class="hm-leg-lbl">${esc(leg.right)}</span>
          <span class="hm-leg-cnt mono">${esc(sampleDesc)}</span>
        `;
      }

      const pMap = (curMapData.players || []).find(x => x.id === player.id);
      if (habEl) {
        habEl.innerHTML = pMap
          ? renderPlayerHabitCard(pMap, curMapData, { showProfileLink: false, team: db.teamById.get(player.team_id) })
          : '<div class="txt-muted" style="padding:16px">该图暂无此选手数据</div>';
      }
    };

    await paint();
  };

  await renderShell();
}

/**
 * 2. 统计数据「2D 地图热力图」全赛事分析台 (#/stats/heatmaps)
 */
export async function mountTournamentHeatmapHub(container, db, { initialMap = null, initialTeam = 'all', initialPlayer = 'all' } = {}) {
  if (!container) return;
  container.innerHTML = '<div class="box"><div class="card-b txt-muted" style="padding:32px;text-align:center">正在加载全赛事 7 图 2D 平面图与空间热力库…</div></div>';

  let idx;
  try {
    idx = await loadHeatmapIndex();
  } catch (err) {
    container.innerHTML = `<div class="box"><div class="card-b txt-bad">加载 2D 热力图索引失败：${esc(err?.message || '')}</div></div>`;
    return;
  }

  const maps = idx.maps || [];
  if (!maps.length) {
    container.innerHTML = '<div class="box"><div class="card-b txt-muted">暂无可用的 2D 热力图数据。</div></div>';
    return;
  }

  const state = {
    mapCode: (initialMap && maps.some(m => m.map === initialMap)) ? initialMap : maps[0].map,
    teamId: initialTeam,
    playerId: initialPlayer,
    side: 'all',
    layer: 'pos',
    phase: 'all',
    showVectors: false,
    showDots: true,
  };

  let curMapData = null;
  let curQuery = null;

  const drawHub = async () => {
    try {
      curMapData = await loadMapHeatmap(state.mapCode);
    } catch (err) {
      container.innerHTML = `<div class="box"><div class="card-b txt-bad">加载地图热力数据失败：${esc(err?.message || '')}</div></div>`;
      return;
    }

    const mapPlayers = (curMapData.players || []).slice().sort((a, b) => (b.k - a.k) || a.name.localeCompare(b.name, 'zh'));
    const teamIdsOnMap = [...new Set(mapPlayers.map(p => p.tid))].filter(Boolean);
    if (state.teamId !== 'all' && !teamIdsOnMap.includes(state.teamId)) state.teamId = 'all';
    const visiblePlayers = state.teamId === 'all' ? mapPlayers : mapPlayers.filter(p => p.tid === state.teamId);
    if (state.playerId !== 'all' && !visiblePlayers.some(p => p.id === state.playerId)) state.playerId = 'all';

    const totalPlants = Math.max(1, curMapData.plants_total || 0);
    const aPlantPct = Math.round(((curMapData.plants_a || 0) / totalPlants) * 100);
    const bPlantPct = 100 - aPlantPct;

    container.innerHTML = `
      <div class="box hm-box">
        <div class="card-h">
          <h3>2D 地图热力图与站位习惯分析台 · Tactical 2D Heatmaps</h3>
          <span class="card-h-sub">已收录 S3 ${idx.demos_count} 张录像 · 精确投影至 7 张官方 2D 平面图</span>
        </div>
        <div class="card-b">
          <!-- 7图切换卡片栏 -->
          <div class="hm-map-cards" id="hmHubMapCards">
            ${maps.map(m => `
              <button type="button" class="hm-map-card ${m.map === state.mapCode ? 'is-active' : ''}" data-map="${esc(m.map)}">
                <img src="${esc(m.radar)}" alt="${esc(m.map_name)}" class="hm-mc-thumb" loading="lazy" />
                <div class="hm-mc-info">
                  <strong>${esc(m.map_name)}</strong>
                  <span>${esc(m.map_name_zh)}</span>
                  <em class="mono">${m.matches}图 · ${m.rounds}R</em>
                </div>
              </button>
            `).join('')}
          </div>

          <!-- 筛选控制栏 -->
          <div class="hm-controls hm-controls-hub">
            <div class="hm-ctrl-grp">
              <span class="hm-ctrl-lbl">战队</span>
              <select id="hmTeamSel" class="hm-select">
                <option value="all" ${state.teamId === 'all' ? 'selected' : ''}>全部战队 (${teamIdsOnMap.length} 队)</option>
                ${teamIdsOnMap.map(tid => {
                  const tm = db.teamById.get(tid);
                  return `<option value="${esc(tid)}" ${state.teamId === tid ? 'selected' : ''}>${esc(tm?.name || tid)}</option>`;
                }).join('')}
              </select>
            </div>

            <div class="hm-ctrl-grp">
              <span class="hm-ctrl-lbl">选手</span>
              <select id="hmPlayerSel" class="hm-select">
                <option value="all" ${state.playerId === 'all' ? 'selected' : ''}>全部出场选手 (${visiblePlayers.length} 人)</option>
                ${visiblePlayers.map(p => {
                  const tm = db.teamById.get(p.tid);
                  return `<option value="${esc(p.id)}" ${state.playerId === p.id ? 'selected' : ''}>${esc(p.name)} (${esc(tm?.tag || p.tid)} · ${p.k}-${p.d})</option>`;
                }).join('')}
              </select>
            </div>

            <div class="hm-ctrl-grp">
              <span class="hm-ctrl-lbl">阵营</span>
              <div class="hm-seg" data-ctrl="side">
                <button type="button" class="${state.side === 'all' ? 'is-active' : ''}" data-val="all">全部</button>
                <button type="button" class="${state.side === 'ct' ? 'is-active is-ct' : ''}" data-val="ct">CT 防守</button>
                <button type="button" class="${state.side === 't' ? 'is-active is-t' : ''}" data-val="t">T 进攻</button>
              </div>
            </div>

            <div class="hm-ctrl-grp">
              <span class="hm-ctrl-lbl">图层</span>
              <div class="hm-seg" data-ctrl="layer">
                <button type="button" class="${state.layer === 'pos' ? 'is-active' : ''}" data-val="pos">站位热力</button>
                <button type="button" class="${state.layer === 'kills' ? 'is-active' : ''}" data-val="kills">击杀热点</button>
                <button type="button" class="${state.layer === 'deaths' ? 'is-active' : ''}" data-val="deaths">阵亡热点</button>
                <button type="button" class="${state.layer === 'opening' ? 'is-active' : ''}" data-val="opening">首杀对枪</button>
                <button type="button" class="${state.layer === 'plants' ? 'is-active' : ''}" data-val="plants">下包点分布</button>
              </div>
            </div>

            ${state.layer === 'pos' ? `
              <div class="hm-ctrl-grp">
                <span class="hm-ctrl-lbl">阶段</span>
                <div class="hm-seg" data-ctrl="phase">
                  <button type="button" class="${state.phase === 'all' ? 'is-active' : ''}" data-val="all">全回合</button>
                  <button type="button" class="${state.phase === '0' ? 'is-active' : ''}" data-val="0">开局默认</button>
                  <button type="button" class="${state.phase === '1' ? 'is-active' : ''}" data-val="1">中期控图</button>
                  <button type="button" class="${state.phase === '2' ? 'is-active' : ''}" data-val="2">残局后期</button>
                </div>
              </div>
            ` : (state.layer !== 'plants' ? `
              <div class="hm-ctrl-grp">
                <label class="hm-chk"><input type="checkbox" id="hmHubVec" ${state.showVectors || state.layer === 'opening' ? 'checked' : ''} ${state.layer === 'opening' ? 'disabled' : ''}/> 显示交火连线</label>
                ${state.layer !== 'opening' ? `<label class="hm-chk"><input type="checkbox" id="hmHubDots" ${state.showDots ? 'checked' : ''}/> 显示精准落点</label>` : ''}
              </div>
            ` : '')}
          </div>

          <div class="hm-stage-grid">
            <!-- 左侧：2D 平面图画布 -->
            <div class="hm-canvas-col">
              <div class="hm-canvas-wrap">
                <canvas id="hmHubCanvas" class="hm-canvas"></canvas>
                <div id="hmHubTip" class="hm-tooltip" hidden></div>
              </div>
              <div class="hm-legend" id="hmHubLegend"></div>
              <div class="hm-kpi-strip">
                <div><span>解析场次</span><strong class="mono">${curMapData.matches} 场 / ${curMapData.rounds}R</strong></div>
                <div><span>图内总击杀</span><strong class="mono">${curMapData.kills_total} 次</strong></div>
                <div><span>A 包点下包</span><strong class="mono txt-t">${curMapData.plants_a} 次 (${aPlantPct}%)</strong></div>
                <div><span>B 包点下包</span><strong class="mono txt-ct">${curMapData.plants_b} 次 (${bPlantPct}%)</strong></div>
              </div>
            </div>

            <!-- 右侧：选中选手习惯卡 OR 全图热点排行 + 选手快捷切换 -->
            <div class="hm-side-col" id="hmHubSideCol">
              ${state.playerId !== 'all'
                ? renderPlayerHabitCard(
                    visiblePlayers.find(x => x.id === state.playerId),
                    curMapData,
                    { showProfileLink: true, team: db.teamById.get(visiblePlayers.find(x => x.id === state.playerId)?.tid) }
                  )
                : `
                  <div class="hm-habit-card">
                    <div class="hm-habit-head">
                      <strong>${esc(curMapData.map_name)} · 高发交火区 TOP 8</strong>
                      <span class="txt-muted" style="font-size:12px">CT vs T 击杀占比</span>
                    </div>
                    <div class="hm-hotspot-list">
                      ${(curMapData.hotspots || []).slice(0, 8).map((hs, i) => {
                        const zlbl = curMapData.zones[hs.z] || '未知';
                        const tPct = (100 - hs.ct_pct).toFixed(1);
                        return `
                          <div class="hm-hs-row">
                            <div class="hm-hs-top">
                              <span class="hm-hs-name"><em class="mono txt-muted">${i + 1}.</em> <strong>${esc(zlbl)}</strong></span>
                              <span class="mono hm-hs-meta">${hs.kills} 杀 (${hs.kill_share}%) · 首杀 ${hs.open_k}</span>
                            </div>
                            <div class="hm-hs-bar">
                              <div class="hm-hs-ct" style="width:${hs.ct_pct}%" title="CT 击杀 ${hs.ct_k} (${hs.ct_pct}%)"></div>
                              <div class="hm-hs-t" style="width:${tPct}%" title="T 击杀 ${hs.t_k} (${tPct}%)"></div>
                            </div>
                          </div>
                        `;
                      }).join('')}
                    </div>

                    <div class="hm-habit-sec" style="margin-top:12px">
                      <div class="hm-habit-sec-t">
                        点击任意选手立即查看 TA 在 ${esc(curMapData.map_name)} 的 2D 热力与站位习惯
                      </div>
                      <div class="hm-player-chips" id="hmQuickPlayers">
                        ${visiblePlayers.slice(0, 16).map(p => {
                          const tm = db.teamById.get(p.tid);
                          const pObj = db.playerById.get(p.id);
                          return `
                            <button type="button" class="hm-pchip" data-pid="${esc(p.id)}" title="${esc(p.sum)}">
                              ${pObj ? playerAvatar(pObj, 'xs', tm?.color) : ''}
                              <span class="hm-pchip-nm">${esc(p.name)}</span>
                              <span class="hm-pchip-tag">${esc(p.ct_tag)}</span>
                              <span class="hm-pchip-kd mono">${p.k}-${p.d}</span>
                            </button>
                          `;
                        }).join('')}
                      </div>
                    </div>
                  </div>
                `
              }
            </div>
          </div>
        </div>
      </div>
    `;

    // Bind events
    container.querySelectorAll('#hmHubMapCards button').forEach(btn => {
      btn.addEventListener('click', () => {
        state.mapCode = btn.dataset.map;
        drawHub();
      });
    });
    container.querySelector('#hmTeamSel')?.addEventListener('change', e => {
      state.teamId = e.target.value;
      state.playerId = 'all';
      drawHub();
    });
    container.querySelector('#hmPlayerSel')?.addEventListener('change', e => {
      state.playerId = e.target.value;
      drawHub();
    });
    container.querySelectorAll('.hm-seg button').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.parentElement.dataset.ctrl;
        state[key] = btn.dataset.val;
        drawHub();
      });
    });
    container.querySelectorAll('#hmQuickPlayers button').forEach(btn => {
      btn.addEventListener('click', () => {
        state.playerId = btn.dataset.pid;
        drawHub();
      });
    });

    const paintCanvas = async () => {
      const canvas = container.querySelector('#hmHubCanvas');
      const tipEl = container.querySelector('#hmHubTip');
      const legEl = container.querySelector('#hmHubLegend');
      if (!canvas) return;
      curQuery = await drawRadarScene(canvas, curMapData, state);
      attachHoverTooltip(canvas, tipEl, curMapData, () => curQuery);
      const leg = getLegendInfo(state);
      const cntTxt = state.layer === 'pos'
        ? `热力网格 ${curQuery.posPts.length} 格`
        : (state.layer === 'plants' ? `下包 ${curQuery.filteredPlants.length} 次` : `交火 ${curQuery.filteredDuels.length} 次`);
      if (legEl) {
        legEl.innerHTML = `
          <span class="hm-leg-lbl">${esc(leg.left)}</span>
          <span class="hm-leg-bar" style="background:${leg.grad}"></span>
          <span class="hm-leg-lbl">${esc(leg.right)}</span>
          <span class="hm-leg-cnt mono">${esc(cntTxt)}</span>
        `;
      }
    };

    container.querySelector('#hmHubVec')?.addEventListener('change', e => {
      state.showVectors = Boolean(e.target.checked);
      paintCanvas();
    });
    container.querySelector('#hmHubDots')?.addEventListener('change', e => {
      state.showDots = Boolean(e.target.checked);
      paintCanvas();
    });

    await paintCanvas();
  };

  await drawHub();
}
