/**
 * playerProfile.js — 参照 HLTV 2026 选手个人主页三图深度重构 (#/player/:id)
 * 1. 顶部 Hero 仪表盘：头像档案 + T/CT Rating + 180° 圆弧 MEI Rating 仪表 + 6 维状态刻度槽（支持勾选显示全赛事均值）
 * 2. 7 项能力进度条：Firepower（通栏）+ Entrying / Trading / Opening / Closing / Sniping / Utility（点击可展开原始指标）
 * 3. Similar players：七维正七边形雷达图 + 可滚动相似选手榜（点击任意选手实时叠加双人雷达对比）
 * 4. Featured ratings：5 格情景 Rating 概览卡
 * 5. Teammates：4 名现役同队队友大头像卡片
 * 6. Form in filter：通栏逐场 Rating 趋势大图（含 1.00 基准线与交互点击跳转单场战报）
 */
import { esc, ratingBadge, diffHtml, rankHtml, renderSeasonFilterBar, bindSeasonFilterBar } from '../store.js';
import { teamChip, roleBadge, playerAvatar } from '../components/badges.js';
import { mountPlayerHeatmapPanel } from '../components/mapHeatmap.js?v=hm4';

const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

const SKILL_AXES = [
  { key: 'firepower', en: 'Firepower', zh: '火力输出' },
  { key: 'entrying',  en: 'Entrying',  zh: '首杀突破' },
  { key: 'opening',   en: 'Opening',   zh: '开局对枪' },
  { key: 'utility',   en: 'Utility',   zh: '道具运用' },
  { key: 'sniping',   en: 'Sniping',   zh: '狙击掌控' },
  { key: 'closing',   en: 'Closing',   zh: '残局收割' },
  { key: 'trading',   en: 'Trading',   zh: '补枪协同' },
];

const SKILL_ICONS = {
  firepower: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 8h10M4 12h14M4 16h10"/><circle cx="19" cy="12" r="2" fill="currentColor"/></svg>`,
  entrying:  `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h11M12 7l5 5-5 5"/><rect x="17" y="5" width="3" height="14" rx="1"/></svg>`,
  trading:   `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7l-4 4 4 4M3 11h11"/><path d="M17 17l4-4-4-4M21 13H10"/></svg>`,
  opening:   `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 4 14 11 14 10 22 20 10 13 10 13 2"/></svg>`,
  closing:   `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>`,
  sniping:   `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="7"/><line x1="12" y1="2" x2="12" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/></svg>`,
  utility:   `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3h4v3l2 3v9a3 3 0 0 1-3 3h-2a3 3 0 0 1-3-3V9l2-3V3z"/><line x1="9" y1="12" x2="15" y2="12"/></svg>`,
};

function computeMultiKillPct(p) {
  const mk = p.multi_kills || {};
  const totalMk = (mk.k2 || 0) + (mk.k3 || 0) + (mk.k4 || 0) + (mk.k5 || 0);
  return (totalMk / Math.max(1, p.rounds || 1)) * 100;
}

/**
 * 基于全赛事 60 名选手客观数据，透明计算 HLTV 风格 7 维 0–100 能力分
 */
function computeSevenSkills(p) {
  const r = Math.max(1, p.rounds || 1);
  const mkPct = computeMultiKillPct(p);
  const okPerR = (p.opening_kills || 0) / r;
  const openAtt = (p.opening_kills || 0) + (p.opening_deaths || 0);
  const openWr = openAtt > 0 ? (p.opening_kills / openAtt) * 100 : 50;
  const openAttPerR = openAtt / r;
  const tradeKPerR = (p.trade_kills || 0) / r;
  const tradedPct = p.deaths > 0 ? ((p.traded_deaths || 0) / p.deaths) * 100 : 25;
  const clPerR = (p.clutches_won || 0) / r;
  const clWr = p.clutches_att > 0 ? (p.clutches_won / p.clutches_att) * 100 : 0;
  const awpPerR = (p.awp_kills || 0) / r;
  const awpShare = p.kills > 0 ? ((p.awp_kills || 0) / p.kills) * 100 : 0;
  const ut = p.utility_thrown || {};
  const utilPerR = ((ut.smoke || 0) + (ut.flash || 0) + (ut.molly || 0) + (ut.he || 0)) / r;
  const faPerR = (p.flash_assists || 0) / r;

  const firepower = Math.round(clamp(
    ((p.kpr - 0.36) / 0.85) * 44 +
    ((p.adr - 42) / 82) * 34 +
    (mkPct / 34) * 22,
    4, 100
  ));
  const entrying = Math.round(clamp(
    (okPerR / 0.24) * 62 +
    (openAttPerR / 0.36) * 38,
    4, 100
  ));
  const trading = Math.round(clamp(
    (tradeKPerR / 0.28) * 58 +
    (tradedPct / 42) * 27 +
    (((p.assists || 0) / r) / 0.32) * 15,
    4, 100
  ));
  const opening = Math.round(clamp(
    (openWr / 80) * 58 +
    (((p.fk_diff || 0) / r + 0.14) / 0.30) * 42,
    4, 100
  ));
  const closing = Math.round(clamp(
    (clPerR / 0.095) * 52 +
    (clWr / 75) * 24 +
    ((1 - clamp(p.dpr, 0.30, 0.95)) / 0.65) * 24,
    4, 100
  ));
  const sniping = (p.awp_kills || 0) === 0
    ? 1
    : Math.round(clamp((awpPerR / 0.40) * 65 + (awpShare / 50) * 35, 6, 100));
  const utility = Math.round(clamp(
    ((p.ud_per_round || 0) / 14.5) * 48 +
    (faPerR / 0.12) * 26 +
    (utilPerR / 2.6) * 26,
    4, 100
  ));

  return { firepower, entrying, trading, opening, closing, sniping, utility };
}

function computeTournamentAverages(players) {
  const valid = (players || []).filter(x => (x.rounds || 0) > 0);
  const totR = valid.reduce((s, x) => s + x.rounds, 0) || 1;
  return {
    rating: valid.reduce((s, x) => s + x.rating * x.rounds, 0) / totR,
    swing: 0.0,
    dpr: valid.reduce((s, x) => s + x.deaths, 0) / totR,
    kast: valid.reduce((s, x) => s + x.kast * x.rounds, 0) / totR,
    mkPct: valid.reduce((s, x) => s + computeMultiKillPct(x) * x.rounds, 0) / totR,
    adr: valid.reduce((s, x) => s + x.adr * x.rounds, 0) / totR,
    kpr: valid.reduce((s, x) => s + x.kills, 0) / totR,
    eco: {
      dpr: valid.reduce((s, x) => s + (x.eco?.dpr ?? x.dpr) * x.rounds, 0) / totR,
      kast: valid.reduce((s, x) => s + (x.eco?.kast ?? x.kast) * x.rounds, 0) / totR,
      mkPct: valid.reduce((s, x) => s + (x.eco?.mk_pct ?? computeMultiKillPct(x)) * x.rounds, 0) / totR,
      adr: valid.reduce((s, x) => s + (x.eco?.adr ?? x.adr) * x.rounds, 0) / totR,
      kpr: valid.reduce((s, x) => s + (x.eco?.kpr ?? x.kpr) * x.rounds, 0) / totR,
    },
  };
}

function tierInfo(val, goodT, poorT, invert = false) {
  if (invert) {
    if (val <= goodT) return { label: 'GOOD', cls: 'good', color: '#42b862' };
    if (val >= poorT) return { label: 'POOR', cls: 'poor', color: '#dc5858' };
    return { label: 'OKAY', cls: 'okay', color: '#e2a442' };
  }
  if (val >= goodT) return { label: 'GOOD', cls: 'good', color: '#42b862' };
  if (val <= poorT) return { label: 'POOR', cls: 'poor', color: '#dc5858' };
  return { label: 'OKAY', cls: 'okay', color: '#e2a442' };
}

function renderRatingGaugeSvg(rating, tRating, ctRating) {
  const tier = tierInfo(rating, 1.15, 0.90);
  // 180-degree semicircle from left (180°) to right (0°), radius 64, center (84, 78)
  const r = 64, cx = 84, cy = 78;
  const halfCirc = Math.PI * r; // ~201.06
  const ratio = clamp((rating - 0.45) / (1.85 - 0.45), 0.06, 1.0);
  const dash = (ratio * halfCirc).toFixed(1);

  return `
    <div class="pp-gauge-row">
      <div class="pp-side-stat is-t" title="进攻方 (T) MEI Rating 3.0">
        <div class="pp-side-val">${Number(tRating || 0).toFixed(2)}</div>
        <div class="pp-side-lbl">T RATING</div>
      </div>

      <div class="pp-arc-wrap">
        <svg viewBox="0 0 168 96" class="pp-arc-svg" role="img" aria-label="MEI Rating 3.0 ${rating.toFixed(2)}">
          <path d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="rgba(146,162,179,0.28)" stroke-width="6.5" stroke-linecap="round"/>
          <path d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="${tier.color}" stroke-width="6.5" stroke-linecap="round" stroke-dasharray="${dash} ${halfCirc.toFixed(1)}"/>
        </svg>
        <div class="pp-arc-center">
          <div class="pp-arc-tier ${tier.cls}">${tier.label}</div>
          <div class="pp-arc-num mono">${rating.toFixed(2)}</div>
          <div class="pp-arc-sub">MEI RATING 3.0</div>
        </div>
      </div>

      <div class="pp-side-stat is-ct" title="防守方 (CT) MEI Rating 3.0">
        <div class="pp-side-val">${Number(ctRating || 0).toFixed(2)}</div>
        <div class="pp-side-lbl">CT RATING</div>
      </div>
    </div>
  `;
}

function renderSpectrumMetric(m, showAvg) {
  const posPct = clamp(m.pos, 4, 96);
  const avgPct = clamp(m.avgPos, 8, 92);
  const segLeft = Math.min(posPct, avgPct);
  const segW = Math.max(8, Math.abs(posPct - avgPct));

  return `
    <div class="pp-spec-cell" title="${esc(m.tip)}">
      <div class="pp-spec-val mono">${esc(m.num)}<span class="pp-spec-unit">${esc(m.unit || '')}</span></div>
      <div class="pp-spec-lbl">${esc(m.label)}</div>
      <div class="pp-spec-bar">
        <div class="pp-spec-track"></div>
        <div class="pp-spec-glow ${m.tier.cls}" style="left:${segLeft.toFixed(1)}%;width:${segW.toFixed(1)}%"></div>
        ${showAvg ? `<div class="pp-spec-avg-tick" style="left:${avgPct.toFixed(1)}%" title="赛事均值：${esc(m.avgText)}"></div>` : ''}
        <div class="pp-spec-marker ${m.tier.cls}" style="left:${posPct.toFixed(1)}%"></div>
      </div>
      <div class="pp-spec-tier ${m.tier.cls}">${m.tier.label}${showAvg ? ` <span class="pp-spec-avg-txt">· 均 ${esc(m.avgText)}</span>` : ''}</div>
    </div>
  `;
}

function renderHeptagonRadarSvg(mySkills, cmpSkills, size = 340) {
  const cx = size / 2;
  const cy = size / 2 + 4;
  const rMax = size * 0.31;
  const levels = [20, 40, 60, 80, 100];

  const pt = (idx, val) => {
    const angle = (-Math.PI / 2) + (idx * 2 * Math.PI) / SKILL_AXES.length;
    const r = (clamp(val, 0, 100) / 100) * rMax;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  };
  const ptLbl = (idx, scale = 1.28) => {
    const angle = (-Math.PI / 2) + (idx * 2 * Math.PI) / SKILL_AXES.length;
    const r = rMax * scale;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  };

  let grid = '';
  for (const lv of levels) {
    const pts = SKILL_AXES.map((_, i) => pt(i, lv).map(n => n.toFixed(1)).join(',')).join(' ');
    grid += `<polygon points="${pts}" fill="none" stroke="rgba(146,162,179,0.22)" stroke-width="1"/>`;
  }
  for (let i = 0; i < SKILL_AXES.length; i++) {
    const [x2, y2] = pt(i, 100);
    const [lx, ly] = ptLbl(i, i === 0 ? 1.24 : 1.32);
    const a = SKILL_AXES[i];
    const v = mySkills[a.key] ?? 0;
    const cv = cmpSkills ? (cmpSkills[a.key] ?? 0) : null;
    grid += `<line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="rgba(146,162,179,0.20)" stroke-width="1"/>`;
    grid += `
      <text x="${lx.toFixed(1)}" y="${(ly - 4).toFixed(1)}" text-anchor="middle" fill="var(--text-secondary)" font-size="11.5" font-weight="600">${esc(a.en)}</text>
      <text x="${lx.toFixed(1)}" y="${(ly + 11).toFixed(1)}" text-anchor="middle" fill="var(--text-strong)" font-size="12.5" font-weight="800">${v}${cv !== null ? ` / ${cv}` : ''}</text>
    `;
  }

  const myPts = SKILL_AXES.map((a, i) => pt(i, mySkills[a.key] ?? 0).map(n => n.toFixed(1)).join(',')).join(' ');
  let polys = `<polygon points="${myPts}" fill="rgba(220,232,245,0.24)" stroke="#f2f5f8" stroke-width="2.2" stroke-linejoin="round"/>`;

  if (cmpSkills) {
    const cPts = SKILL_AXES.map((a, i) => pt(i, cmpSkills[a.key] ?? 0).map(n => n.toFixed(1)).join(',')).join(' ');
    polys += `<polygon points="${cPts}" fill="rgba(92,166,235,0.24)" stroke="#5ca6eb" stroke-width="2.2" stroke-linejoin="round"/>`;
  }

  return `
    <svg viewBox="0 0 ${size} ${size}" class="pp-radar-svg" role="img" aria-label="七维风格对比雷达图">
      ${grid}
      ${polys}
    </svg>
  `;
}

function renderFormChartSvg(history, teamById) {
  if (!history || !history.length) {
    return '<div class="txt-muted" style="padding:28px;text-align:center">暂无足够比赛绘制状态曲线</div>';
  }
  const W = 920, H = 232;
  const padL = 68, padR = 68, padT = 24, padB = 42;
  const vals = history.map(h => Number(h.rating || 0));
  const rawMin = Math.min(0.70, ...vals);
  const rawMax = Math.max(1.30, ...vals);
  const yMin = Math.floor((rawMin - 0.08) * 20) / 20;
  const yMax = Math.ceil((rawMax + 0.12) * 20) / 20;
  const ySpan = Math.max(0.4, yMax - yMin);

  const xAt = i => history.length === 1
    ? padL + (W - padL - padR) / 2
    : padL + (i / (history.length - 1)) * (W - padL - padR);
  const yAt = v => H - padB - ((v - yMin) / ySpan) * (H - padT - padB);

  // Horizontal gridlines (5 evenly spaced ticks)
  const ticks = 5;
  let gridHtml = '';
  for (let i = 0; i <= ticks; i++) {
    const v = yMin + (i / ticks) * ySpan;
    const y = yAt(v);
    gridHtml += `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="rgba(146,162,179,0.16)" stroke-width="1"/>
      <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="var(--text-muted)" font-size="11" font-family="var(--font-mono)">${v.toFixed(2)}</text>
    `;
  }
  // 1.00 reference line
  if (1.0 >= yMin && 1.0 <= yMax) {
    const yOne = yAt(1.0);
    gridHtml += `<line x1="${padL}" y1="${yOne.toFixed(1)}" x2="${W - padR}" y2="${yOne.toFixed(1)}" stroke="rgba(115,176,232,0.42)" stroke-width="1.2" stroke-dasharray="4 4"/>`;
  }

  const coords = history.map((h, i) => [xAt(i), yAt(h.rating)]);
  const linePts = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const areaPts = `${coords[0][0].toFixed(1)},${H - padB} ${linePts} ${coords[coords.length - 1][0].toFixed(1)},${H - padB}`;

  const nodesHtml = history.map((h, i) => {
    const [cx, cy] = coords[i];
    const opp = teamById.get(h.opp_id);
    const oppName = opp?.name || h.opp_id;
    const dotCol = h.rating >= 1.15 ? '#42b862' : (h.rating <= 0.85 ? '#dc5858' : '#e2a442');
    const shortOpp = oppName.length > 5 ? oppName.slice(0, 5) : oppName;
    return `
      <g class="pp-form-node" style="cursor:pointer" onclick="location.hash='#/match/${encodeURIComponent(h.match_id)}'">
        <title>${esc(h.date)} · ${esc(h.map_name)} vs ${esc(oppName)} (${esc(h.score)}) · K-D ${h.kills}-${h.deaths} · ADR ${h.adr.toFixed(1)} · MEI Rating ${h.rating.toFixed(2)}</title>
        <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="5" fill="${dotCol}" stroke="var(--bg-box)" stroke-width="2"/>
        <text x="${cx.toFixed(1)}" y="${(cy - 11).toFixed(1)}" text-anchor="middle" fill="var(--text-strong)" font-size="11.5" font-weight="800" font-family="var(--font-mono)">${h.rating.toFixed(2)}</text>
        <text x="${cx.toFixed(1)}" y="${H - padB + 16}" text-anchor="middle" fill="var(--text-secondary)" font-size="10.5">${esc(h.date.slice(5))} ${esc(h.map_name)}</text>
        <text x="${cx.toFixed(1)}" y="${H - padB + 31}" text-anchor="middle" fill="var(--text-muted)" font-size="10">vs ${esc(shortOpp)} (${esc(h.score)})</text>
      </g>
    `;
  }).join('');

  return `
    <svg viewBox="0 0 ${W} ${H}" class="pp-form-svg" role="img" aria-label="选手逐场 MEI Rating 状态走势图">
      <defs>
        <linearGradient id="ppFormArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#8fa3b8" stop-opacity="0.24"/>
          <stop offset="100%" stop-color="#8fa3b8" stop-opacity="0.01"/>
        </linearGradient>
      </defs>
      ${gridHtml}
      ${history.length > 1 ? `<polygon points="${areaPts}" fill="url(#ppFormArea)"/>` : ''}
      ${history.length > 1 ? `<polyline points="${linePts}" fill="none" stroke="#9db0c4" stroke-width="2.4" stroke-linejoin="round"/>` : ''}
      ${nodesHtml}
    </svg>
  `;
}

export function renderPlayerDetail(root, db, playerId) {
  const p = db.playerById.get(playerId);
  if (!p) {
    root.innerHTML = `
      ${renderSeasonFilterBar(db, { note: '切换届次可查看同一选手在不同赛事的表现' })}
      <div class="box">
        <div class="card-h"><h2>未在当前届次找到该选手</h2></div>
        <div class="card-b" style="font-size:14px;line-height:1.7">
          <p style="margin:0 0 8px">该选手未参加 <strong>${esc(db.overview.tournament.name)}</strong>，可通过上方年份/届次筛选器切换回其他届次查看，或浏览本届选手名录。</p>
          <a href="#/players" class="btn primary">返回本届选手名录 →</a>
        </div>
      </div>
    `;
    bindSeasonFilterBar(root);
    return;
  }

  const team = db.teamById.get(p.team_id);
  const avgs = computeTournamentAverages(db.players);
  const mySkills = computeSevenSkills(p);
  const mkPct = computeMultiKillPct(p);
  const ut = p.utility_thrown || {};
  const maxWpn = Math.max(1, ...(p.weapons || []).map(w => w.kills));

  // Precompute 7-axis skills for all 60 players to rank similar players
  const allSkillEntries = db.players
    .filter(x => x.id !== p.id)
    .map(x => {
      const sk = computeSevenSkills(x);
      const sqSum = SKILL_AXES.reduce((s, a) => s + Math.pow((mySkills[a.key] || 0) - (sk[a.key] || 0), 2), 0);
      const rmsd = Math.sqrt(sqSum / SKILL_AXES.length);
      const sim = Math.round(clamp(100 - rmsd * 1.15, 20, 99));
      return { player: x, skills: sk, sim };
    })
    .sort((a, b) => b.sim - a.sim || b.player.rating - a.player.rating);

  // Teammates (4 other players on same team)
  const teammates = db.players
    .filter(x => x.team_id === p.team_id && x.id !== p.id)
    .sort((a, b) => b.rating - a.rating);

  // Featured ratings (5 context cards echoing Fig 2 bottom)
  const avgHist = arr => arr.length ? arr.reduce((s, h) => s + h.rating, 0) / arr.length : null;
  const directIds = new Set(db.teams.filter(t => t.zone === 'direct').map(t => t.id));
  const upperIds = new Set(db.teams.filter(t => t.played > 0 && (t.wins / t.played) >= 0.5).map(t => t.id));
  const winHist = p.history.filter(h => h.won);
  const lossHist = p.history.filter(h => !h.won);
  const directHist = p.history.filter(h => directIds.has(h.opp_id));
  const upperHist = p.history.filter(h => upperIds.has(h.opp_id));

  const featuredCards = [
    { val: avgHist(directHist), title: 'vs 小组前二强队', maps: directHist.length },
    { val: avgHist(upperHist),  title: 'vs 胜率≥50% 对手', maps: upperHist.length },
    { val: avgHist(winHist),    title: '获胜场次均值',     maps: winHist.length },
    { val: avgHist(lossHist),   title: '失利场次均值',     maps: lossHist.length },
    { val: p.rating,            title: '全赛事综合 Rating', maps: p.matches },
  ];

  // H2H ledger
  const h2hRows = Object.entries(p.h2h || {})
    .map(([oid, [myK, opK]]) => ({ opp: db.playerById.get(oid), myK, opK, tot: myK + opK }))
    .filter(x => x.opp && x.tot > 0)
    .sort((a, b) => b.tot - a.tot || (b.myK - b.opK) - (a.myK - a.opK));

  // 7 Skill breakdown detail strings for accordion expansion
  const openAtt = (p.opening_kills || 0) + (p.opening_deaths || 0);
  const openWr = openAtt > 0 ? Math.round((p.opening_kills / openAtt) * 100) : 0;
  const clParts = Object.entries(p.clutch_breakdown || {}).filter(([, v]) => v > 0).map(([k, v]) => `${k}×${v}`).join(' / ') || '暂无';

  const skillDetails = {
    firepower: [
      ['KPR 场均击杀', p.kpr.toFixed(2)],
      ['ADR 场均伤害', p.adr.toFixed(1)],
      ['多杀回合率', `${mkPct.toFixed(1)}%`],
      ['多杀明细', `2K:${p.multi_kills.k2} · 3K:${p.multi_kills.k3} · 4K+:${p.multi_kills.k4 + p.multi_kills.k5}`],
    ],
    entrying: [
      ['首杀总数', `${p.opening_kills} 次`],
      ['首死总数', `${p.opening_deaths} 次`],
      ['首杀参与率', `${((openAtt / Math.max(1, p.rounds)) * 100).toFixed(1)}%`],
    ],
    trading: [
      ['补枪击杀', `${p.trade_kills} 次`],
      ['阵亡被补枪', `${p.traded_deaths} 次 (${p.deaths ? Math.round(p.traded_deaths / p.deaths * 100) : 0}%)`],
      ['助攻 / 闪助', `${p.assists} (${p.flash_assists})`],
    ],
    opening: [
      ['开局对枪胜率', `${openWr}% (${p.opening_kills}-${p.opening_deaths})`],
      ['首杀净胜差', `${p.fk_diff >= 0 ? '+' : ''}${p.fk_diff}`],
      ['Impact 影响力', p.impact.toFixed(2)],
    ],
    closing: [
      ['残局获胜/尝试', `${p.clutches_won} / ${p.clutches_att}`],
      ['残局明细', clParts],
      ['回合生存率', `${((1 - p.dpr) * 100).toFixed(1)}%`],
    ],
    sniping: [
      ['AWP 击杀数', `${p.awp_kills} 杀`],
      ['AWP 击杀占比', `${p.kills ? ((p.awp_kills / p.kills) * 100).toFixed(1) : '0.0'}%`],
      ['回合均狙杀', `${(p.awp_kills / Math.max(1, p.rounds)).toFixed(2)}`],
    ],
    utility: [
      ['场均道具伤', `${p.ud_per_round.toFixed(1)} (总 ${p.util_damage})`],
      ['有效闪光助攻', `${p.flash_assists} 次`],
      ['烟 / 闪 / 火 / 雷', `${ut.smoke || 0} / ${ut.flash || 0} / ${ut.molly || 0} / ${ut.he || 0}`],
    ],
  };

  // Interactive UI state
  let activeTab = 'overview';
  let heatmapMapCode = null;
  let showAvg = false;
  let ecoAdjust = false;
  let simFilter = 'all'; // 'all' | 'role'
  let cmpPlayerId = null;
  const openSkills = new Set();

  const buildSixSpectrum = () => {
    const sub = p.sub_ratings || {};
    const useEco = ecoAdjust && Boolean(p.eco);
    const vDpr = useEco ? p.eco.dpr : p.dpr;
    const vKast = useEco ? p.eco.kast : p.kast;
    const vMk = useEco ? p.eco.mk_pct : mkPct;
    const vAdr = useEco ? p.eco.adr : p.adr;
    const vKpr = useEco ? p.eco.kpr : p.kpr;
    const aRef = useEco ? avgs.eco : avgs;
    const tag = useEco ? '（经济修正）' : '（原始）';

    return [
      {
        label: 'ROUND SWING',
        num: `${(p.swing || 0) >= 0 ? '+' : ''}${Number(p.swing || 0).toFixed(2)}`,
        unit: '%',
        pos: ((Number(p.swing || 0) + 10) / 20) * 100,
        avgPos: 50,
        avgText: '0.00%',
        tier: tierInfo(Number(p.swing || 0), 1.8, -1.8),
        tip: `每回合胜率贡献均值（已内置经济/人数/安包权重）：${(p.swing || 0) >= 0 ? '+' : ''}${Number(p.swing || 0).toFixed(2)}% · 子评分 ${sub.swing != null ? sub.swing.toFixed(2) : '—'}`,
      },
      {
        label: useEco ? 'eDPR' : 'DPR',
        num: vDpr.toFixed(2),
        unit: '',
        pos: ((0.96 - vDpr) / 0.62) * 100,
        avgPos: ((0.96 - aRef.dpr) / 0.62) * 100,
        avgText: aRef.dpr.toFixed(2),
        tier: tierInfo(vDpr, useEco ? 0.60 : 0.63, useEco ? 0.72 : 0.75, true),
        tip: `回合均阵亡${tag}：${vDpr.toFixed(2)}（越低越优，赛事均值 ${aRef.dpr.toFixed(2)} · 生存子评分 ${sub.survival != null ? sub.survival.toFixed(2) : '—'}）`,
      },
      {
        label: useEco ? 'eKAST' : 'KAST',
        num: vKast.toFixed(1),
        unit: '%',
        pos: ((vKast - 50) / 42) * 100,
        avgPos: ((aRef.kast - 50) / 42) * 100,
        avgText: `${aRef.kast.toFixed(1)}%`,
        tier: tierInfo(vKast, 75, 65),
        tip: `回合参与率 KAST${tag}：${vKast.toFixed(1)}%（赛事均值 ${aRef.kast.toFixed(1)}% · KAST 子评分 ${sub.kast != null ? sub.kast.toFixed(2) : '—'}）`,
      },
      {
        label: useEco ? 'eMULTI-KILL' : 'MULTI-KILL',
        num: vMk.toFixed(1),
        unit: '%',
        pos: (vMk / 36) * 100,
        avgPos: (aRef.mkPct / 36) * 100,
        avgText: `${aRef.mkPct.toFixed(1)}%`,
        tier: tierInfo(vMk, useEco ? 19.0 : 20.5, useEco ? 11.5 : 12.5),
        tip: `多杀回合占比 (2K+)${tag}：${vMk.toFixed(1)}%（赛事均值 ${aRef.mkPct.toFixed(1)}% · 多杀子评分 ${sub.multi_kill != null ? sub.multi_kill.toFixed(2) : '—'}）`,
      },
      {
        label: useEco ? 'eADR' : 'ADR',
        num: vAdr.toFixed(1),
        unit: '',
        pos: ((vAdr - 38) / 94) * 100,
        avgPos: ((aRef.adr - 38) / 94) * 100,
        avgText: aRef.adr.toFixed(1),
        tier: tierInfo(vAdr, useEco ? 78 : 83, useEco ? 60 : 64),
        tip: `回合均有效伤害${tag}：${vAdr.toFixed(1)}（已剔除溢出伤害，赛事均值 ${aRef.adr.toFixed(1)} · 伤害子评分 ${sub.damage != null ? sub.damage.toFixed(2) : '—'}）`,
      },
      {
        label: useEco ? 'eKPR' : 'KPR',
        num: vKpr.toFixed(2),
        unit: '',
        pos: ((vKpr - 0.32) / 0.88) * 100,
        avgPos: ((aRef.kpr - 0.32) / 0.88) * 100,
        avgText: aRef.kpr.toFixed(2),
        tier: tierInfo(vKpr, useEco ? 0.74 : 0.78, useEco ? 0.54 : 0.58),
        tip: `回合均击杀${tag}：${vKpr.toFixed(2)}（赛事均值 ${aRef.kpr.toFixed(2)} · 击杀子评分 ${sub.kills != null ? sub.kills.toFixed(2) : '—'}）`,
      },
    ];
  };

  const renderSkillCard = (key, title, extraNote = '') => {
    const val = mySkills[key] ?? 0;
    const isOpen = openSkills.has(key);
    const details = skillDetails[key] || [];
    return `
      <div class="pp-skill-card ${isOpen ? 'is-open' : ''}" data-skill="${key}">
        <div class="pp-skill-top">
          <div class="pp-skill-left">
            <span class="pp-skill-ico">${SKILL_ICONS[key] || ''}</span>
            <span class="pp-skill-name">${esc(title)}</span>
            ${extraNote ? `<span class="pp-skill-note">${esc(extraNote)}</span>` : ''}
          </div>
          <div class="pp-skill-right">
            <span class="pp-skill-score mono"><strong>${val}</strong><span class="txt-muted">/100</span></span>
            <span class="pp-skill-caret">${isOpen ? '▴' : '▾'}</span>
          </div>
        </div>
        <div class="pp-skill-track">
          <div class="pp-skill-fill" style="width:${val}%"></div>
        </div>
        ${isOpen ? `
          <div class="pp-skill-detail">
            ${details.map(([k, v]) => `<div class="pp-sd-row"><span>${esc(k)}</span><strong class="mono">${esc(v)}</strong></div>`).join('')}
          </div>
        ` : ''}
      </div>
    `;
  };

  const renderTabBody = () => {
    if (activeTab === 'matches') {
      return `
        <div class="box">
          <div class="card-h"><h3>全部历史比赛记录</h3><span class="card-h-sub">点击任意行跳转单场战报</span></div>
          <div class="card-b flush tbl-wrap">
            <table class="dt">
              <thead><tr><th>Date</th><th>Opponent</th><th>Map</th><th class="num">Result</th><th class="num">K-D</th><th class="num">ADR</th><th class="num">KAST</th><th class="num">Rating</th></tr></thead>
              <tbody>
                ${p.history.map(h => {
                  const opp = db.teamById.get(h.opp_id);
                  return `
                    <tr style="cursor:pointer" onclick="location.hash='#/match/${encodeURIComponent(h.match_id)}'">
                      <td class="mono txt-muted">${esc(h.date)}</td>
                      <td>vs <strong>${esc(opp?.name || h.opp_id)}</strong></td>
                      <td><span class="tag-pill map">${esc(h.map_name)}</span></td>
                      <td class="num mono ${h.won ? 'txt-good' : 'txt-bad'}">${esc(h.score)} (${h.won ? 'W' : 'L'})</td>
                      <td class="num mono">${h.kills}-${h.deaths}</td>
                      <td class="num">${h.adr.toFixed(1)}</td>
                      <td class="num">${h.kast.toFixed(1)}%</td>
                      <td class="num">${ratingBadge(h.rating)}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    if (activeTab === 'heatmaps') {
      return `<div id="ppHeatmapMount"></div>`;
    }

    if (activeTab === 'maps') {
      return `
        <div class="box" style="margin-bottom:12px">
          <div class="card-h"><h3>分图详细表现</h3><span class="card-h-sub">共出场 ${p.maps.length} 张地图 · 点击任意地图查看 2D 热力与站位习惯</span></div>
          <div class="card-b flush tbl-wrap">
            <table class="dt">
              <thead><tr><th>Map</th><th class="num">Matches</th><th class="num">Wins</th><th class="num">Rounds</th><th class="num">K-D</th><th class="num">ADR</th><th class="num">KAST</th><th class="num">MEI Rating</th><th class="num">2D 热力</th></tr></thead>
              <tbody>
                ${p.maps.map(m => `
                  <tr class="pp-map-row-hm" data-map="${esc(m.map)}" style="cursor:pointer">
                    <td><strong>${esc(m.map_name)}</strong></td>
                    <td class="num">${m.matches}</td>
                    <td class="num">${m.wins} (${Math.round(m.wins / Math.max(1, m.matches) * 100)}%)</td>
                    <td class="num">${m.rounds}</td>
                    <td class="num mono">${m.kills}-${m.deaths}</td>
                    <td class="num">${m.adr.toFixed(1)}</td>
                    <td class="num">${m.kast.toFixed(1)}%</td>
                    <td class="num">${ratingBadge(m.rating)}</td>
                    <td class="num"><button type="button" class="btn pp-open-hm-btn" data-map="${esc(m.map)}" style="padding:3px 8px;font-size:12px">热力图 →</button></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
        <div id="ppHeatmapMount"></div>
      `;
    }

    if (activeTab === 'h2h') {
      return `
        <div class="box">
          <div class="card-h"><h3>直接对枪账 · Head-to-Head Duels</h3><span class="card-h-sub">按交手总次数排序</span></div>
          <div class="card-b flush tbl-wrap">
            <table class="dt">
              <thead><tr><th class="rank-cell">#</th><th>Opponent</th><th>Team</th><th class="num">击杀对方</th><th class="num">被对方击杀</th><th class="num">净胜</th><th class="num">对比</th></tr></thead>
              <tbody>
                ${h2hRows.map((r, i) => {
                  const ot = db.teamById.get(r.opp.team_id);
                  return `
                    <tr>
                      <td class="rank-cell">${rankHtml(i + 1)}</td>
                      <td><a href="#/player/${encodeURIComponent(r.opp.id)}" class="player-inline">${playerAvatar(r.opp, 'xs', ot?.color)}<strong>${esc(r.opp.name)}</strong></a></td>
                      <td>${teamChip(ot, { size: 'sm' })}</td>
                      <td class="num mono txt-good">${r.myK}</td>
                      <td class="num mono txt-bad">${r.opK}</td>
                      <td class="num">${diffHtml(r.myK - r.opK)}</td>
                      <td class="num"><a href="#/players/compare/${encodeURIComponent(p.id)}/${encodeURIComponent(r.opp.id)}" class="inline-link">双人对比 →</a></td>
                    </tr>
                  `;
                }).join('') || '<tr><td colspan="7" class="txt-muted" style="text-align:center;padding:18px">暂无直接对位记录</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    // ==================== 默认概览页（完全复刻三张参考图结构） ====================
    const simList = simFilter === 'role'
      ? allSkillEntries.filter(x => x.player.role?.code === p.role?.code)
      : allSkillEntries;
    const cmpEntry = cmpPlayerId ? allSkillEntries.find(x => x.player.id === cmpPlayerId) : null;

    return `
      <!-- 图一上：HLTV 2026 Hero Dashboard（左头像档案 + 右 T/Rating弧/CT + 6 维刻度槽） -->
      <div class="pp-hero-box">
        <div class="pp-hero-left">
          <div class="pp-hero-portrait-wrap">
            ${p.avatar
              ? `<img src="${esc(p.avatar)}" alt="${esc(p.name)}" class="pp-hero-img" />`
              : `<div class="pp-hero-fallback">${esc((p.name || '?').slice(0, 1).toUpperCase())}</div>`}
            <div class="pp-hero-vignette"></div>
          </div>
          <div class="pp-hero-identity">
            <h1 class="pp-hero-name">${esc(p.name)}</h1>
            <div class="pp-hero-meta">
              <a href="#/team/${encodeURIComponent(p.team_id)}" class="inline-link">${esc(team?.name || '')}</a>
              <span> · ${esc(p.role?.label || '核心步枪')}</span>
            </div>
            <div class="pp-hero-actions">
              <a href="#/team/${encodeURIComponent(p.team_id)}" class="pp-profile-btn">战队档案</a>
              <a href="#/players/compare/${encodeURIComponent(p.id)}" class="pp-profile-btn primary">双人对比</a>
            </div>
          </div>
        </div>

        <div class="pp-hero-right">
          <div class="pp-hero-topbar">
            <span class="mono txt-sec">${p.matches} maps · ${p.rounds} rounds</span>
            <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
              <label class="pp-avg-toggle" title="在下方 6 维刻度槽中标出全赛事 ${db.players.length} 人均值刻度线">
                <span>Show player average</span>
                <input type="checkbox" id="ppShowAvgChk" ${showAvg ? 'checked' : ''} />
              </label>
              ${p.eco ? `
                <label class="pp-avg-toggle" title="切换显示经济修正后的 eDPR / eKAST / eMULTI-KILL / eADR / eKPR（Rating 3.0 底层计算口径）">
                  <span>Eco-adjust stats</span>
                  <input type="checkbox" id="ppEcoAdjChk" ${ecoAdjust ? 'checked' : ''} />
                </label>
              ` : ''}
            </div>
          </div>

          ${renderRatingGaugeSvg(p.rating, p.sides?.T?.rating, p.sides?.CT?.rating)}

          <div class="pp-spec-grid">
            ${buildSixSpectrum().map(m => renderSpectrumMetric(m, showAvg)).join('')}
          </div>
        </div>
      </div>

      <!-- 图一下：7 项能力进度条（Firepower 通栏 + 下方 6 项双栏，点击可展开原始指标） -->
      <div class="pp-skills-wrap">
        <div class="pp-skills-top">
          ${renderSkillCard('firepower', 'Firepower · 火力')}
        </div>
        <div class="pp-skills-grid">
          ${renderSkillCard('entrying', 'Entrying · 首杀突破')}
          ${renderSkillCard('trading', 'Trading · 补枪协同')}
          ${renderSkillCard('opening', 'Opening · 开局对枪')}
          ${renderSkillCard('closing', 'Closing · 残局收割')}
          ${renderSkillCard('sniping', 'Sniping · 狙击掌控', 'Compared to everyone')}
          ${renderSkillCard('utility', 'Utility · 道具运用')}
        </div>
      </div>

      <!-- 图二上：Similar players（左 7 维雷达 + 右可滚动相似选手榜，点击叠加对比） -->
      <div class="pp-sec-head">
        <span class="pp-sec-title">Similar players</span>
        <span class="pp-sec-sub">基于 7 维数据风格计算最接近的参赛选手 · 点击右侧任意选手叠加对比</span>
      </div>
      <div class="pp-sim-box">
        <div class="pp-sim-left">
          <div class="pp-sim-seg" id="ppSimFilter">
            <button type="button" class="${simFilter === 'all' ? 'is-active' : ''}" data-filter="all">全赛事 ${db.players.length} 人</button>
            <button type="button" class="${simFilter === 'role' ? 'is-active' : ''}" data-filter="role">同角色 (${esc(p.role?.label || '')})</button>
          </div>

          <div class="pp-radar-stage">
            ${renderHeptagonRadarSvg(mySkills, cmpEntry ? cmpEntry.skills : null, 340)}
          </div>

          <div class="pp-radar-legend">
            <span class="pp-leg-item"><i class="pp-leg-sq me"></i><strong>${esc(p.name)}</strong></span>
            ${cmpEntry
              ? `<span class="pp-leg-item"><i class="pp-leg-sq cmp"></i><strong>${esc(cmpEntry.player.name)}</strong> <a href="#/player/${encodeURIComponent(cmpEntry.player.id)}" class="inline-link" style="margin-left:4px">看档案 →</a></span>`
              : '<span class="txt-muted">Click a player on the right to compare</span>'}
          </div>
        </div>

        <div class="pp-sim-right">
          ${simList.slice(0, 14).map(item => {
            const ot = db.teamById.get(item.player.team_id);
            const active = cmpPlayerId === item.player.id;
            return `
              <div class="pp-sim-row ${active ? 'is-selected' : ''}" data-cmp-id="${esc(item.player.id)}">
                <div class="pp-sim-p">
                  ${playerAvatar(item.player, 'sm', ot?.color)}
                  <div class="pp-sim-pinfo">
                    <a href="#/player/${encodeURIComponent(item.player.id)}" class="pp-sim-pname" onclick="event.stopPropagation()">${esc(item.player.name)}</a>
                    <div class="pp-sim-tname">${esc(ot?.name || '')} · ${esc(item.player.role?.label || '')}</div>
                  </div>
                </div>
                <div class="pp-sim-score">
                  <div class="pp-sim-pct mono">${item.sim}%</div>
                  <div class="pp-sim-sub">Similar</div>
                </div>
                <span class="pp-sim-radio ${active ? 'is-on' : ''}" aria-hidden="true"></span>
              </div>
            `;
          }).join('') || '<div class="txt-muted" style="padding:20px;text-align:center">同角色暂无其他选手</div>'}
        </div>
      </div>

      <!-- 图二下：Featured ratings（5 格情景 Rating 卡片） -->
      <div class="pp-sec-head">
        <div>
          <span class="pp-sec-title">Featured ratings</span>
          <span class="pp-sec-sub" style="margin-left:8px">MEI Rating 3.0</span>
        </div>
      </div>
      <div class="pp-feat-grid">
        ${featuredCards.map(fc => `
          <div class="pp-feat-card">
            <div class="pp-feat-val mono ${fc.val != null ? (fc.val >= 1.15 ? 'txt-good' : (fc.val <= 0.90 ? 'txt-bad' : '')) : 'txt-muted'}">
              ${fc.val != null ? fc.val.toFixed(2) : '—'}
            </div>
            <div class="pp-feat-lbl">${esc(fc.title)}</div>
            <div class="pp-feat-maps">(${fc.maps} maps)</div>
          </div>
        `).join('')}
      </div>

      <!-- 图三上：Teammates（4 名现役同队队友大头像卡片） -->
      <div class="pp-sec-head">
        <span class="pp-sec-title">Teammates</span>
        <a href="#/team/${encodeURIComponent(p.team_id)}" class="inline-link" style="font-size:13px">${esc(team?.name || '')} 完整战队页 →</a>
      </div>
      <div class="pp-mates-grid">
        ${teammates.map(tm => `
          <a href="#/player/${encodeURIComponent(tm.id)}" class="pp-mate-card">
            <div class="pp-mate-photo">
              ${tm.avatar
                ? `<img src="${esc(tm.avatar)}" alt="${esc(tm.name)}" loading="lazy" />`
                : `<span class="hltv-f1-fallback">${esc((tm.name || '?').slice(0, 1).toUpperCase())}</span>`}
            </div>
            <div class="pp-mate-foot">
              <div class="pp-mate-name" title="${esc(tm.name)}">${esc(tm.name)}</div>
              <div class="pp-mate-rt mono">${tm.rating.toFixed(2)}</div>
            </div>
          </a>
        `).join('')}
      </div>

      <!-- 图三下：Form in filter（通栏逐场 Rating 趋势大图） -->
      <div class="pp-sec-head">
        <span class="pp-sec-title">Form in filter</span>
        <span class="pp-sec-sub">点击曲线上任意比赛节点可直接查看该场完整战报</span>
      </div>
      <div class="box" style="margin-bottom:12px">
        <div class="card-h">
          <h3>${esc(db.overview.tournament.name)} 逐场 MEI Rating 3.0 走势曲线</h3>
          <span class="card-h-sub">共 ${p.history.length} 场 · K-D ${p.kills}-${p.deaths} (${p.diff >= 0 ? '+' : ''}${p.diff})</span>
        </div>
        <div class="card-b" style="background:var(--bg-box-alt);padding:12px 10px">
          ${renderFormChartSvg(p.history, db.teamById)}
        </div>
      </div>

      <!-- 2D 地图热力图与站位习惯面板 -->
      <div class="pp-sec-head">
        <span class="pp-sec-title">2D Map Heatmaps &amp; Habits</span>
        <span class="pp-sec-sub">基于 S3 真实 Demo 逐回合投影至 2D 平面图 · 站位热力 / 击杀 / 阵亡 / 首杀对枪</span>
      </div>
      <div id="ppHeatmapMount" style="margin-bottom:12px"></div>

      <!-- 常用武器击杀分布（保留实用明细） -->
      <div class="box">
        <div class="card-h"><h3>武器击杀分布 · Top Weapons</h3><span class="card-h-sub">总击杀 ${p.kills} · 爆头率 ${p.hs_pct.toFixed(1)}% · AWP ${p.awp_kills} 杀</span></div>
        <div class="card-b">
          <div class="grid-2" style="gap:10px 22px">
            ${(p.weapons || []).map((w, i) => `
              <div class="bar-row" style="margin-bottom:0">
                <span class="bar-rank">${rankHtml(i + 1, { suffix: '.' })}</span>
                <span class="bar-lbl">${esc(w.weapon)}</span>
                <div class="bar-track"><div class="bar-fill" style="width:${(w.kills / maxWpn * 100).toFixed(1)}%"></div></div>
                <span class="bar-val mono">${w.kills} 杀</span>
              </div>
            `).join('') || '<div class="txt-muted">暂无武器数据</div>'}
          </div>
        </div>
      </div>
    `;
  };

  const draw = () => {
    root.innerHTML = `
      ${renderSeasonFilterBar(db, { note: '切换届次可对比同一选手在 S2 / S3 / 2026 全年数据' })}
      <div style="margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <div style="display:flex;gap:6px">
          <a href="#/players" class="btn">← 选手图鉴</a>
          <a href="#/stats/players" class="btn">选手数据榜</a>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <span class="tag-pill" title="全赛事 MEI Rating 总排名">赛事总榜 ${rankHtml(db.players.slice().sort((a, b) => (b.rating - a.rating) || (b.adr - a.adr)).findIndex(x => x.id === p.id) + 1, { prefix: '#' })} / ${db.players.length}</span>
          <span class="txt-muted mono" style="font-size:12.5px">SteamID64: ${esc(p.steamid || '—')}</span>
        </div>
      </div>

      <nav class="subnav" id="plProfileSubnav">
        <button type="button" class="${activeTab === 'overview' ? 'is-active' : ''}" data-tab="overview">数据总览 (Stats)</button>
        <button type="button" class="${activeTab === 'heatmaps' ? 'is-active' : ''}" data-tab="heatmaps">2D 热力图与习惯</button>
        <button type="button" class="${activeTab === 'matches' ? 'is-active' : ''}" data-tab="matches">比赛记录 <span class="subnav-cnt">${p.history.length}</span></button>
        <button type="button" class="${activeTab === 'maps' ? 'is-active' : ''}" data-tab="maps">地图表现 <span class="subnav-cnt">${p.maps.length}</span></button>
        <button type="button" class="${activeTab === 'h2h' ? 'is-active' : ''}" data-tab="h2h">对枪账 <span class="subnav-cnt">${h2hRows.length}</span></button>
      </nav>

      <div id="plProfileBody">${renderTabBody()}</div>
    `;

    bindSeasonFilterBar(root);

    root.querySelectorAll('#plProfileSubnav button').forEach(btn => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.tab;
        draw();
      });
    });

    root.querySelector('#ppShowAvgChk')?.addEventListener('change', e => {
      showAvg = Boolean(e.target.checked);
      draw();
    });

    root.querySelector('#ppEcoAdjChk')?.addEventListener('change', e => {
      ecoAdjust = Boolean(e.target.checked);
      draw();
    });

    root.querySelectorAll('.pp-skill-card').forEach(card => {
      card.addEventListener('click', () => {
        const key = card.dataset.skill;
        if (openSkills.has(key)) openSkills.delete(key);
        else openSkills.add(key);
        draw();
      });
    });

    root.querySelectorAll('#ppSimFilter button').forEach(btn => {
      btn.addEventListener('click', () => {
        simFilter = btn.dataset.filter;
        draw();
      });
    });

    root.querySelectorAll('.pp-sim-row').forEach(row => {
      row.addEventListener('click', () => {
        const cid = row.dataset.cmpId;
        cmpPlayerId = cmpPlayerId === cid ? null : cid;
        draw();
      });
    });

    root.querySelectorAll('.pp-map-row-hm, .pp-open-hm-btn').forEach(el => {
      el.addEventListener('click', e => {
        e.stopPropagation();
        heatmapMapCode = el.dataset.map;
        activeTab = 'heatmaps';
        draw();
      });
    });

    const hmMount = root.querySelector('#ppHeatmapMount');
    if (hmMount) {
      mountPlayerHeatmapPanel(hmMount, db, p, { initialMap: heatmapMapCode });
    }
  };

  draw();
}
