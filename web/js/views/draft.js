/**
 * draft.js — MJTV「模拟选人」大板块 (#/draft)
 * 完整收录 2026 鱼姚妹JOR S3：
 *  1) 模拟选人大会 (#/draft)        — 玩家任选 1 位队长模拟选人 + 其余 11 位队长智能 AI 竞拍与顺选
 *  2) 自由组队测算 (#/draft/builder) — 自由搭建 5 人阵容并实时测算阵容总/均 Rating、预算与正赛排名
 *  3) 真实选人复盘 (#/draft/recap)   — 12 支正赛战队真实 5 档阵容矩阵、分档超值之王与结构复盘
 *  4) 队长与正式分档 (#/draft/tiers) — 12 位队长名录、60 人 S/A/B/C/D 官方正式分档墙与完整选人规则
 */
import {
  loadCore, esc, ratingBadge, diffHtml, rankHtml, sortTeamsOfficial,
} from '../store.js';
import { playerAvatar, roleBadge } from '../components/badges.js';
import {
  DRAFT_S3_RULES, TIER_META, PLAYER_TRAIT_GROUPS, PLAYER_TRAITS, PLAYER_TRAIT_MAP,
  TEAM_DIM_BASE, TRAIT_TEAM_SCORES, buildDraftPool,
} from '../data/draftS3.js?v=21';
import {
  renderPlayerCardsTab, unlockCardsWithDynamicCode, purgeCardsLegacyStorage,
  renderFinalProCardHtml, renderFinalMiniCardHtml, renderTraitPillsHtml, renderGroupedTraitsHtml,
  openFinalPlayerCardModal, closeFinalPlayerCardModal,
} from './playerCards.js?v=27';

const SIM_STORAGE_KEY = 'meijor_draft_sim_v2';
const BUILDER_STORAGE_KEY = 'meijor_draft_builder_v1';
const TIERS = DRAFT_S3_RULES.tiers; // ['S','A','B','C','D']
const STAGE_MAP = Object.fromEntries(DRAFT_S3_RULES.stages.map(s => [s.tier, s]));

const EMPTY_CARD_CFG = Object.freeze({ traits: Object.freeze([]), finalized: true, note: '' });

function getCardCfg(pid) {
  return (draftUnlockedCards && draftUnlockedCards[pid]) || EMPTY_CARD_CFG;
}

function cardTooltipText(p) {
  const cfg = getCardCfg(p.id);
  const tr = cfg.traits.map(id => PLAYER_TRAIT_MAP[id]?.label || '').filter(Boolean).join(' / ');
  const parts = [`${p.displayName} · ${p.tier}档#${p.tierRank} · Rating ${p.rating.toFixed(2)}`];
  if (tr) parts.push(`性格：${tr}`);
  if (cfg.note) parts.push(`短评：“${cfg.note}”`);
  return parts.join(' | ');
}

function bindInspectCardClicks(container, pool) {
  const lookup = pool.cardById || pool.byId;
  container.querySelectorAll('[data-inspect-card]').forEach(el => {
    el.addEventListener('click', e => {
      if (e.target.closest('button:not([data-inspect-card]), input, select')) return;
      e.preventDefault();
      const pid = el.dataset.inspectCard;
      const p = lookup.get(pid);
      if (p && draftUnlockedCards) {
        openFinalPlayerCardModal(p, getCardCfg(pid));
      }
    });
  });
}

/* ==================== 队伍三维度评分引擎（纸面数值 / 临场发挥 / 更衣室氛围） ==================== */

function clampDimScore(v) {
  return Math.max(TEAM_DIM_BASE.min, Math.min(TEAM_DIM_BASE.max, Math.round(v)));
}

function dimScoreColor(score) {
  if (score >= 82) return '#34d399';
  if (score >= 70) return '#60a5fa';
  if (score >= 58) return '#fbbf24';
  return '#f87171';
}

function dimGrade(total) {
  if (total >= 82) return 'S+';
  if (total >= 76) return 'S';
  if (total >= 70) return 'A';
  if (total >= 62) return 'B';
  return 'C';
}

function fmtSigned(n) {
  if (!n) return '±0';
  return n > 0 ? `+${n}` : `${n}`;
}

function traitDeltaLabel(dp, dc, dl) {
  const parts = [];
  if (dp) parts.push(`纸${dp > 0 ? '+' : ''}${dp}`);
  if (dc) parts.push(`临${dc > 0 ? '+' : ''}${dc}`);
  if (dl) parts.push(`氛${dl > 0 ? '+' : ''}${dl}`);
  return parts.join(' ');
}

function evaluateRoster3D(players) {
  const list = (players || []).filter(Boolean);
  const cnt = list.length;
  if (!cnt) return null;

  const avgR = list.reduce((s, p) => s + Number(p.rating || 0), 0) / cnt;
  const paperBaseRaw = TEAM_DIM_BASE.paper + (avgR - 1.0) * TEAM_DIM_BASE.paperScale;
  const paperBase = Math.round(paperBaseRaw);
  let dPaper = 0;
  let dClutch = 0;
  let dLocker = 0;
  const traitAgg = new Map();

  for (const p of list) {
    const cfg = getCardCfg(p.id);
    const pName = p.displayName || p.officialName || p.id;
    const seenOnPlayer = new Set();
    for (const tid of (cfg.traits || [])) {
      if (seenOnPlayer.has(tid)) continue;
      seenOnPlayer.add(tid);
      const sc = TRAIT_TEAM_SCORES[tid];
      const meta = PLAYER_TRAIT_MAP[tid];
      if (!sc || !meta) continue;
      dPaper += sc.paper;
      dClutch += sc.clutch;
      dLocker += sc.locker;
      let rec = traitAgg.get(tid);
      if (!rec) {
        rec = { id: tid, meta, count: 0, players: [], dp: 0, dc: 0, dl: 0 };
        traitAgg.set(tid, rec);
      }
      rec.count += 1;
      rec.players.push(pName);
      rec.dp += sc.paper;
      rec.dc += sc.clutch;
      rec.dl += sc.locker;
    }
  }

  const paper = clampDimScore(paperBaseRaw + dPaper);
  const clutch = clampDimScore(TEAM_DIM_BASE.clutch + dClutch);
  const locker = clampDimScore(TEAM_DIM_BASE.locker + dLocker);
  const total = Math.round(
    paper * TEAM_DIM_BASE.weights.paper
    + clutch * TEAM_DIM_BASE.weights.clutch
    + locker * TEAM_DIM_BASE.weights.locker
  );

  const traits = Array.from(traitAgg.values()).sort((a, b) => {
    const aNet = a.dp + a.dc + a.dl;
    const bNet = b.dp + b.dc + b.dl;
    const aPos = aNet >= 0 ? 1 : 0;
    const bPos = bNet >= 0 ? 1 : 0;
    if (aPos !== bPos) return bPos - aPos;
    const aMag = Math.abs(a.dp) + Math.abs(a.dc) + Math.abs(a.dl);
    const bMag = Math.abs(b.dp) + Math.abs(b.dc) + Math.abs(b.dl);
    return bMag - aMag;
  });

  return {
    cnt,
    avgR,
    paperBase,
    dPaper,
    dClutch,
    dLocker,
    paper,
    clutch,
    locker,
    total,
    grade: dimGrade(total),
    traits,
  };
}

function render3DInlineHtml(ev) {
  if (!ev) return '<span class="txt-muted mono">—</span>';
  const tip = [
    `综合三维 ${ev.total}（${ev.grade}）`,
    `纸面数值 ${ev.paper}（Rating基准 ${ev.paperBase}，特质 ${fmtSigned(ev.dPaper)}）`,
    `临场发挥 ${ev.clutch}（基准 ${TEAM_DIM_BASE.clutch}，特质 ${fmtSigned(ev.dClutch)}）`,
    `更衣室氛围 ${ev.locker}（基准 ${TEAM_DIM_BASE.locker}，特质 ${fmtSigned(ev.dLocker)}）`,
    ev.traits.length
      ? `特质明细：${ev.traits.map(t => `${t.meta.label}${t.count > 1 ? '×' + t.count : ''}(${traitDeltaLabel(t.dp, t.dc, t.dl)})`).join('、')}`
      : '',
  ].filter(Boolean).join('\n');
  return `
    <div class="dr-3d-inline mono" title="${esc(tip)}">
      <span class="dr-3d-chip"><i>纸</i><b style="color:${dimScoreColor(ev.paper)}">${ev.paper}</b></span>
      <span class="dr-3d-chip"><i>临</i><b style="color:${dimScoreColor(ev.clutch)}">${ev.clutch}</b></span>
      <span class="dr-3d-chip"><i>氛</i><b style="color:${dimScoreColor(ev.locker)}">${ev.locker}</b></span>
      <span class="dr-3d-tot-pill" style="--d-c:${dimScoreColor(ev.total)}">综 ${ev.total}</span>
    </div>
  `;
}

function render3DRulesTableHtml() {
  const fmtCell = v => {
    if (!v) return '<span class="txt-muted">0</span>';
    return `<strong class="${v > 0 ? 'txt-good' : 'txt-bad'}">${v > 0 ? '+' : ''}${v}</strong>`;
  };
  return `
    <details class="dr-3d-rules-details">
      <summary>📊 查看三维度评分公式 &amp; 22 项特质加减分对照表</summary>
      <div class="dr-3d-rules-body">
        <div class="dr-3d-formula-box">
          <span><strong>纸面数值</strong> = 66 + (队均 Rating − 1.00) × 75 + 特质加减分</span>
          <span><strong>临场发挥</strong> = 70 + 特质加减分</span>
          <span><strong>更衣室氛围</strong> = 72 + 特质加减分</span>
          <span><strong>综合评分</strong> = 纸面×45% + 临场×35% + 更衣室×20%（每项区间 15–100）</span>
        </div>
        <div class="dr-3d-rule-groups">
          ${PLAYER_TRAIT_GROUPS.map(grp => {
            const list = PLAYER_TRAITS.filter(t => t.group === grp.id);
            return `
              <div class="dr-3d-rule-grp">
                <div class="dr-3d-rule-grp-h">${esc(grp.label)}</div>
                <table class="dt dr-3d-rule-tbl">
                  <thead>
                    <tr><th>特质</th><th class="num">纸面</th><th class="num">临场</th><th class="num">氛围</th></tr>
                  </thead>
                  <tbody>
                    ${list.map(t => {
                      const sc = TRAIT_TEAM_SCORES[t.id] || { paper: 0, clutch: 0, locker: 0 };
                      return `
                        <tr title="${esc(t.desc)}">
                          <td><span class="pc-trait-pill is-compact" style="--tr-c:${t.color};--tr-bg:${t.bg};--tr-bd:${t.bd}">${esc(t.label)}</span></td>
                          <td class="num mono">${fmtCell(sc.paper)}</td>
                          <td class="num mono">${fmtCell(sc.clutch)}</td>
                          <td class="num mono">${fmtCell(sc.locker)}</td>
                        </tr>
                      `;
                    }).join('')}
                  </tbody>
                </table>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </details>
  `;
}

function render3DPanelHtml(ev, {
  title = '队伍三维度评分',
  compact = false,
  showBreakdown = true,
  showRuleToggle = false,
  rankText = '',
} = {}) {
  if (!ev) {
    return `
      <div class="dr-3d-panel is-empty ${compact ? 'is-compact' : ''}">
        <div class="dr-3d-head">
          <span class="dr-3d-title">${esc(title)}</span>
          <span class="txt-muted" style="font-size:12px">选入选手后实时计算纸面数值 / 临场发挥 / 更衣室氛围</span>
        </div>
        ${showRuleToggle ? render3DRulesTableHtml() : ''}
      </div>
    `;
  }

  const dims = [
    { key: 'paper', label: '纸面数值', val: ev.paper, sub: `Rating基准 ${ev.paperBase} · 特质 ${fmtSigned(ev.dPaper)}` },
    { key: 'clutch', label: '临场发挥', val: ev.clutch, sub: `基准 ${TEAM_DIM_BASE.clutch} · 特质 ${fmtSigned(ev.dClutch)}` },
    { key: 'locker', label: '更衣室氛围', val: ev.locker, sub: `基准 ${TEAM_DIM_BASE.locker} · 特质 ${fmtSigned(ev.dLocker)}` },
  ];

  const breakdownHtml = showBreakdown && ev.traits.length ? `
    <div class="dr-3d-traits">
      ${ev.traits.map(t => {
        const delta = traitDeltaLabel(t.dp, t.dc, t.dl);
        const tip = `${t.meta.label}（${t.players.join('、')}）\n${t.meta.desc}\n合计影响：${delta || '无变动'}`;
        return `
          <span class="dr-3d-tr-chip ${t.meta.group === 'risk' ? 'is-risk' : ''}" style="--tr-c:${t.meta.color};--tr-bg:${t.meta.bg};--tr-bd:${t.meta.bd}" title="${esc(tip)}">
            <strong>${esc(t.meta.label)}${t.count > 1 ? `×${t.count}` : ''}</strong>
            ${delta ? `<em class="mono">${esc(delta)}</em>` : ''}
          </span>
        `;
      }).join('')}
    </div>
  ` : '';

  return `
    <div class="dr-3d-panel ${compact ? 'is-compact' : ''}">
      <div class="dr-3d-head">
        <div class="dr-3d-head-l">
          <span class="dr-3d-title">${esc(title)}</span>
          ${ev.cnt < 5 ? `<span class="dr-3d-partial">已选 ${ev.cnt}/5 人实时预览</span>` : ''}
          ${rankText ? `<span class="dr-3d-rank mono">${esc(rankText)}</span>` : ''}
        </div>
        <div class="dr-3d-total mono" style="--d-c:${dimScoreColor(ev.total)}">
          <span>综合</span>
          <strong>${ev.total}</strong>
          <em>${ev.grade}</em>
        </div>
      </div>
      <div class="dr-3d-grid">
        ${dims.map(d => {
          const c = dimScoreColor(d.val);
          return `
            <div class="dr-3d-dim">
              <div class="dr-3d-dim-top">
                <span class="dr-3d-dim-lbl">${d.label}</span>
                <strong class="dr-3d-dim-val mono" style="color:${c}">${d.val}</strong>
              </div>
              <div class="dr-3d-bar"><div class="dr-3d-bar-fill" style="width:${d.val}%;background:${c}"></div></div>
              <div class="dr-3d-dim-sub mono">${d.sub}</div>
            </div>
          `;
        }).join('')}
      </div>
      ${breakdownHtml}
      ${showRuleToggle ? render3DRulesTableHtml() : ''}
    </div>
  `;
}

let rulesExpanded = false;

function fmtCoins(n) {
  return Number(n || 0).toLocaleString('en-US');
}

function tierBadge(tier, extra = '') {
  const m = TIER_META[tier] || TIER_META.D;
  return `<span class="dr-tier-pill is-${tier.toLowerCase()}" style="--t-c:${m.color};--t-bg:${m.bg};--t-bd:${m.bd}">${esc(extra || m.label)}</span>`;
}

function shuffleArr(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function renderSubnav(active) {
  const tabs = [
    { key: 'simulator', label: '模拟选人大会', href: '#/draft' },
    { key: 'builder', label: '自由组队测算', href: '#/draft/builder' },
    { key: 'recap', label: '真实选人复盘', href: '#/draft/recap' },
    { key: 'tiers', label: '队长与正式分档', href: '#/draft/tiers' },
    { key: 'cards', label: '最终版队员卡', href: '#/draft/cards' },
  ];
  return `
    <nav class="subnav" aria-label="模拟选人子版块">
      ${tabs.map(t => `<a href="${t.href}" class="${active === t.key ? 'is-active' : ''}">${esc(t.label)}</a>`).join('')}
    </nav>
  `;
}

function renderRuleStrip() {
  return `
    <div class="box dr-rule-box">
      <div class="dr-rule-strip">
        <div class="dr-rule-cell is-budget">
          <span class="dr-rule-k">每队预算</span>
          <strong class="dr-rule-v mono">5,000</strong>
        </div>
        <div class="dr-rule-cell">
          <span class="dr-rule-k">S 明拍</span>
          <strong class="dr-rule-v mono" style="color:${TIER_META.S.color}">1,500</strong>
        </div>
        <div class="dr-rule-cell">
          <span class="dr-rule-k">A 顺选</span>
          <strong class="dr-rule-v" style="color:${TIER_META.A.color}">免费</strong>
        </div>
        <div class="dr-rule-cell">
          <span class="dr-rule-k">B 暗拍</span>
          <strong class="dr-rule-v mono" style="color:${TIER_META.B.color}">500</strong>
        </div>
        <div class="dr-rule-cell">
          <span class="dr-rule-k">C 暗拍</span>
          <strong class="dr-rule-v mono" style="color:${TIER_META.C.color}">100</strong>
        </div>
        <div class="dr-rule-cell">
          <span class="dr-rule-k">D 顺选</span>
          <strong class="dr-rule-v" style="color:${TIER_META.D.color}">免费</strong>
        </div>
        <div class="dr-rule-toggle-wrap">
          <button type="button" class="btn sm" id="drToggleRulesBtn">${rulesExpanded ? '收起规则 ▴' : '选人规则 ▾'}</button>
        </div>
      </div>
      <div class="dr-rule-drawer" id="drRuleDrawer" ${rulesExpanded ? '' : 'hidden'}>
        <div class="dr-rule-stages">
          ${DRAFT_S3_RULES.stages.map((st, idx) => `
            <div class="dr-stage-card">
              <div class="dr-stage-card-h">
                <span class="dr-stage-step">STEP ${idx + 1}</span>
                ${tierBadge(st.tier, st.modeLabel)}
                <span class="mono txt-strong" style="margin-left:auto;font-size:12.5px">${esc(st.summary)}</span>
              </div>
              <p class="dr-stage-desc">${esc(st.desc)}</p>
            </div>
          `).join('')}
        </div>
        <ul class="dr-rule-notes">
          ${DRAFT_S3_RULES.highlights.map(h => `<li>${esc(h)}</li>`).join('')}
        </ul>
      </div>
    </div>
  `;
}

/* ============================================================================
 *  TAB 1: 模拟选人大会（玩家任选 1 位队长 + 其余 11 位队长智能 AI 选人）
 * ============================================================================ */

function loadSimState() {
  try {
    const raw = localStorage.getItem(SIM_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.version === 1 && Array.isArray(parsed.teams) && parsed.teams.length === 12) {
      return parsed;
    }
  } catch { /* ignore */ }
  return null;
}

function saveSimState(sim) {
  try {
    if (!sim) localStorage.removeItem(SIM_STORAGE_KEY);
    else localStorage.setItem(SIM_STORAGE_KEY, JSON.stringify(sim));
  } catch { /* ignore */ }
}

function maxAllowedBid(team, tier) {
  const st = STAGE_MAP[tier];
  if (!st || st.minBid <= 0) return 0;
  return Math.max(st.minBid, team.budget - st.reserveAfter);
}

function computeAiValuation(team, player, tier, styleMode, remainingPlayersCount, remainingTeamsCount) {
  const st = STAGE_MAP[tier];
  const maxB = maxAllowedBid(team, tier);
  if (maxB < st.minBid) return 0;
  const urgency = remainingPlayersCount <= remainingTeamsCount ? 1.12 : 1.0;
  const styleMult = styleMode === 'aggressive' ? 1.14 : (styleMode === 'frugal' ? 0.86 : 1.0);
  const seedJitter = ((team.seed * 37 + player.order * 19) % 11 - 5) / 50; // -0.10 .. +0.10
  const mult = styleMult * urgency * (1 + seedJitter);

  let raw = st.minBid;
  if (tier === 'S') {
    raw = player.estPrice * mult;
    // 保留部分弹性用于 B/C 暗拍
    const softCap = Math.min(maxB, Math.max(st.minBid, team.budget - 900));
    raw = Math.min(styleMode === 'aggressive' ? maxB : softCap + 400, raw);
    raw = Math.round(raw / 100) * 100;
  } else if (tier === 'B') {
    const budgetShare = Math.min(maxB, Math.round((team.budget - 100) * (styleMode === 'frugal' ? 0.52 : 0.72)));
    raw = Math.min(maxB, Math.max(st.minBid, Math.min(budgetShare, player.estPrice * mult)));
    raw = Math.round(raw / 50) * 50;
  } else if (tier === 'C') {
    // 若剩余预算充裕，根据选手实力与保留抢 D 档顺位的意愿权衡出价
    const keepForD = styleMode === 'frugal' ? Math.min(400, Math.floor(team.budget * 0.45)) : 100;
    const spendable = Math.max(st.minBid, team.budget - keepForD);
    raw = Math.min(maxB, Math.max(st.minBid, Math.min(spendable, player.estPrice * mult)));
    raw = Math.round(raw / 50) * 50;
  }
  return Math.max(st.minBid, Math.min(maxB, raw));
}

function createNewSimulation(s3Db, pool, { userTeamId, orderMode = 'random', aiStyle = 'balanced', spectate = false }) {
  const seeds = shuffleArr([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  const teams = s3Db.teams.map((t, idx) => ({
    id: t.id,
    name: t.name,
    captain: t.captain,
    coach: t.coach,
    group: t.group,
    color: t.color,
    seed: seeds[idx],
    isUser: !spectate && t.id === userTeamId,
    budget: DRAFT_S3_RULES.budget,
    picks: { S: null, A: null, B: null, C: null, D: null },
    costs: { S: 0, A: 0, B: 0, C: 0, D: 0 },
  }));

  const makeQueue = tier => {
    const ids = pool.byTier[tier].map(p => p.id);
    return orderMode === 'official' ? ids : shuffleArr(ids);
  };

  const sim = {
    version: 1,
    userTeamId: spectate ? null : userTeamId,
    spectate: Boolean(spectate),
    orderMode,
    aiStyle,
    stage: 'S', // 'S' | 'A' | 'B' | 'C' | 'D' | 'done'
    teams,
    queues: {
      S: makeQueue('S'),
      B: makeQueue('B'),
      C: makeQueue('C'),
    },
    available: {
      A: pool.byTier.A.map(p => p.id),
      D: pool.byTier.D.map(p => p.id),
    },
    cursor: 0, // 当前在 queues[stage] 的下标（S/B/C）或 draftOrder 的下标（A/D）
    draftOrder: [], // A / D 阶段 12 支队伍顺选次序
    // S 档明拍状态
    openAuction: null,
    // B / C 档暗拍开标揭晓缓存
    sealedReveal: null,
    // 最近成交提示条
    lastEvent: null,
    logs: [],
  };

  const uTeam = teams.find(t => t.isUser);
  sim.logs.unshift(
    uTeam
      ? `选人大会开幕！你担任【${uTeam.name}】队长 ${uTeam.captain}（初始预算 5,000 币 · Roll #${uTeam.seed}）。`
      : '选人大会开幕！纯 AI 观战模式已启动（12 支战队初始预算各 5,000 币）。'
  );

  initStageState(sim, pool);
  return sim;
}

function initStageState(sim, pool) {
  sim.cursor = 0;
  sim.openAuction = null;
  sim.sealedReveal = null;

  if (sim.stage === 'S') {
    setupNextOpenLot(sim, pool);
  } else if (sim.stage === 'A' || sim.stage === 'D') {
    // 按剩余预算由高到低排定免费顺选顺序，同余额按赛前 Roll 点（seed 小者优先）
    sim.draftOrder = sim.teams
      .slice()
      .sort((a, b) => (b.budget - a.budget) || (a.seed - b.seed))
      .map(t => t.id);
    sim.logs.unshift(`进入 ${sim.stage} 档免费顺选：按当前剩余预算由高到低排定 1–12 号顺位。`);
    advanceFreeOrderUntilUser(sim, pool);
  } else if (sim.stage === 'B' || sim.stage === 'C') {
    sim.logs.unshift(`进入 ${sim.stage} 档暗拍阶段（起拍价 ${STAGE_MAP[sim.stage].minBid} 币）。`);
    if (sim.spectate) {
      resolveRemainingSealedTier(sim, pool);
    }
  }
}

function setupNextOpenLot(sim, pool) {
  const q = sim.queues.S;
  if (sim.cursor >= q.length) {
    sim.stage = 'A';
    initStageState(sim, pool);
    return;
  }
  const pid = q[sim.cursor];
  const player = pool.byId.get(pid);
  const eligible = sim.teams.filter(t => !t.picks.S);

  // 只剩 1 队未选 S 档：按底价 1,500 保底成交
  if (eligible.length === 1) {
    const sole = eligible[0];
    finalizePick(sim, sole, 'S', player, 1500, '唯一未选队保底底价成交');
    sim.cursor += 1;
    setupNextOpenLot(sim, pool);
    return;
  }

  const aiVals = {};
  const remP = q.length - sim.cursor;
  for (const t of eligible) {
    if (!t.isUser) {
      aiVals[t.id] = computeAiValuation(t, player, 'S', sim.aiStyle, remP, eligible.length);
    }
  }

  sim.openAuction = {
    playerId: pid,
    currentBid: 1500,
    highBidder: null,
    userPassed: false,
    aiVals,
    bidHistory: [],
  };

  // 若用户已选完 S 档或纯观战模式，在观战模式下自动推完；用户模式则停在等待按钮（一键完成或逐人看）
  if (sim.spectate) {
    resolveOpenAuctionAiOnly(sim, pool);
  }
}

function finalizePick(sim, team, tier, player, price, note = '') {
  team.picks[tier] = player.id;
  team.costs[tier] = price;
  team.budget -= price;
  const priceTxt = price > 0 ? `${fmtCoins(price)} 币` : '免费顺选';
  const msg = `[${tier}档] ${team.captain}（${team.name}）以 ${priceTxt} 签下 ${player.displayName}（Rating ${player.rating.toFixed(2)}）${note ? ` · ${note}` : ''}`;
  sim.logs.unshift(msg);
  sim.lastEvent = { tier, teamId: team.id, teamName: team.name, captain: team.captain, playerId: player.id, playerName: player.displayName, price, note };
}

function resolveOpenAuctionAiOnly(sim, pool) {
  const lot = sim.openAuction;
  if (!lot) return;
  const player = pool.byId.get(lot.playerId);
  const eligibleAi = sim.teams.filter(t => !t.picks.S && (!t.isUser || lot.userPassed));

  // 若当前领先者已经是 AI 且没有其他 AI 愿意继续抬价，按当前价格成交
  const ranked = eligibleAi
    .map(t => ({ team: t, val: lot.aiVals[t.id] || 1500, maxB: maxAllowedBid(t, 'S') }))
    .sort((a, b) => (b.val - a.val) || (b.team.budget - a.team.budget) || (a.team.seed - b.team.seed));

  const winnerObj = ranked[0];
  if (!winnerObj) {
    // 兜底：若只剩用户，用户 1500 保底
    const fallback = sim.teams.find(t => !t.picks.S);
    if (fallback) finalizePick(sim, fallback, 'S', player, 1500, '保底底价成交');
  } else {
    const secondVal = ranked[1]?.val ?? 1500;
    let finalPrice;
    if (lot.highBidder === winnerObj.team.id) {
      finalPrice = Math.max(lot.currentBid, Math.min(winnerObj.val, secondVal + 100));
    } else {
      finalPrice = Math.max(lot.highBidder ? lot.currentBid + 100 : 1500, Math.min(winnerObj.val, secondVal + 100));
    }
    finalPrice = Math.max(1500, Math.min(winnerObj.maxB, Math.round(finalPrice / 100) * 100));
    finalizePick(sim, winnerObj.team, 'S', player, finalPrice, '明拍落槌');
  }

  sim.cursor += 1;
  setupNextOpenLot(sim, pool);
}

function handleUserOpenBid(sim, pool, amount) {
  const lot = sim.openAuction;
  const uTeam = sim.teams.find(t => t.isUser);
  if (!lot || !uTeam || uTeam.picks.S) return { ok: false, err: '当前无法竞拍' };
  const minNext = lot.highBidder ? lot.currentBid + 100 : 1500;
  const maxB = maxAllowedBid(uTeam, 'S');
  const bid = Math.round(Number(amount) || 0);
  if (bid < minNext) return { ok: false, err: `出价需不低于 ${fmtCoins(minNext)} 币` };
  if (bid > maxB) return { ok: false, err: `最高可出 ${fmtCoins(maxB)} 币（须保留 600 币给 B/C 暗拍）` };

  lot.currentBid = bid;
  lot.highBidder = uTeam.id;
  lot.bidHistory.unshift({ teamId: uTeam.id, captain: uTeam.captain, teamName: uTeam.name, bid, isUser: true });

  // 检查是否有剩余 AI 队长愿意继续跟价
  const eagerAis = sim.teams
    .filter(t => !t.isUser && !t.picks.S)
    .map(t => ({ team: t, val: lot.aiVals[t.id] || 1500, maxB: maxAllowedBid(t, 'S') }))
    .filter(x => x.val >= bid + 100 && x.maxB >= bid + 100)
    .sort((a, b) => (b.val - a.val) || (b.team.budget - a.team.budget));

  if (!eagerAis.length) {
    // 无人再加价，用户直接落槌拍下！
    const player = pool.byId.get(lot.playerId);
    finalizePick(sim, uTeam, 'S', player, bid, '明拍落槌 · 无人跟价');
    sim.cursor += 1;
    setupNextOpenLot(sim, pool);
    return { ok: true, won: true };
  }

  // 最有竞争意愿的 AI 队长跟价
  const rival = eagerAis[0].team;
  const jump = (eagerAis[0].val - bid >= 400 && Math.random() < 0.35) ? 200 : 100;
  const aiBid = Math.min(eagerAis[0].maxB, bid + jump);
  lot.currentBid = aiBid;
  lot.highBidder = rival.id;
  lot.bidHistory.unshift({ teamId: rival.id, captain: rival.captain, teamName: rival.name, bid: aiBid, isUser: false });
  return { ok: true, won: false, rivalBid: aiBid, rivalCaptain: rival.captain };
}

function advanceFreeOrderUntilUser(sim, pool) {
  const tier = sim.stage;
  if (tier !== 'A' && tier !== 'D') return;
  const avail = sim.available[tier];

  while (sim.cursor < sim.draftOrder.length) {
    const tid = sim.draftOrder[sim.cursor];
    const team = sim.teams.find(t => t.id === tid);
    if (!team || team.picks[tier]) {
      sim.cursor += 1;
      continue;
    }
    if (team.isUser) {
      // 轮到玩家顺选，暂停等待点击
      return;
    }
    // AI 顺选：综合实战 Rating 与微小偏好挑选当前池中最佳选手
    const candidates = avail
      .map(pid => pool.byId.get(pid))
      .filter(Boolean)
      .sort((a, b) => {
        const scoreA = a.rating + (((team.seed * 13 + a.order * 7) % 5) - 2) * 0.015;
        const scoreB = b.rating + (((team.seed * 13 + b.order * 7) % 5) - 2) * 0.015;
        return scoreB - scoreA;
      });
    const chosen = candidates[0];
    if (chosen) {
      const idx = avail.indexOf(chosen.id);
      if (idx >= 0) avail.splice(idx, 1);
      finalizePick(sim, team, tier, chosen, 0, `第 ${sim.cursor + 1} 顺位`);
    }
    sim.cursor += 1;
  }

  // 本免费顺选阶段全部结束，自动切入下一阶段
  if (tier === 'A') {
    sim.stage = 'B';
    initStageState(sim, pool);
  } else if (tier === 'D') {
    sim.stage = 'done';
    sim.logs.unshift('全部 60 位选手 5 档选人大会圆满结束！已生成 12 队模拟战力总榜。');
  }
}

function handleUserFreePick(sim, pool, playerId) {
  const tier = sim.stage;
  if (tier !== 'A' && tier !== 'D') return;
  const tid = sim.draftOrder[sim.cursor];
  const team = sim.teams.find(t => t.id === tid && t.isUser);
  if (!team) return;
  const avail = sim.available[tier];
  const idx = avail.indexOf(playerId);
  if (idx < 0) return;
  const player = pool.byId.get(playerId);
  avail.splice(idx, 1);
  finalizePick(sim, team, tier, player, 0, `第 ${sim.cursor + 1} 顺位`);
  sim.cursor += 1;
  advanceFreeOrderUntilUser(sim, pool);
}

function resolveSealedLot(sim, pool, userBidAmount = null) {
  const tier = sim.stage;
  const st = STAGE_MAP[tier];
  const q = sim.queues[tier];
  if (sim.cursor >= q.length) {
    sim.stage = tier === 'B' ? 'C' : 'D';
    initStageState(sim, pool);
    return;
  }
  const pid = q[sim.cursor];
  const player = pool.byId.get(pid);
  const eligible = sim.teams.filter(t => !t.picks[tier]);
  const remP = q.length - sim.cursor;

  const bids = [];
  for (const t of eligible) {
    const maxB = maxAllowedBid(t, tier);
    if (t.isUser) {
      if (eligible.length === 1) {
        bids.push({ team: t, bid: st.minBid, passed: false, forced: true });
      } else if (userBidAmount == null || userBidAmount <= 0) {
        bids.push({ team: t, bid: 0, passed: true, forced: false });
      } else {
        const clamped = Math.max(st.minBid, Math.min(maxB, Math.round(userBidAmount)));
        bids.push({ team: t, bid: clamped, passed: false, forced: false });
      }
    } else {
      if (eligible.length === 1) {
        bids.push({ team: t, bid: st.minBid, passed: false, forced: true });
      } else {
        const val = computeAiValuation(t, player, tier, sim.aiStyle, remP, eligible.length);
        // 若后面还有不少选手且本选手实力偏弱，部分 AI 会选择跳过等待后面
        const skipChance = remP > eligible.length + 1 && player.tierRank >= 9 ? 0.45 : (remP > eligible.length ? 0.18 : 0);
        if (Math.random() < skipChance) {
          bids.push({ team: t, bid: 0, passed: true, forced: false });
        } else {
          // 暗拍报价：估值附近略有策略浮动，并保证符合 50 步长
          const ratio = 0.85 + Math.random() * 0.22;
          const b = Math.max(st.minBid, Math.min(maxB, Math.round((val * ratio) / 50) * 50));
          bids.push({ team: t, bid: b, passed: false, forced: false });
        }
      }
    }
  }

  const activeBids = bids
    .filter(x => !x.passed && x.bid >= st.minBid)
    .sort((a, b) => (b.bid - a.bid) || (b.team.budget - a.team.budget) || (a.team.seed - b.team.seed));

  let winnerEntry = activeBids[0];
  let tieNote = '';
  if (!winnerEntry) {
    // 若全员跳过（流拍），按剩余未选队伍中预算最低（或随机）底价保底指派，确保全部 12 队完赛
    const poolFallback = eligible.slice().sort((a, b) => (a.isUser ? 1 : -1) || (a.budget - b.budget));
    const fbTeam = poolFallback[0];
    winnerEntry = { team: fbTeam, bid: st.minBid, passed: false, forced: true };
    tieNote = '全员未报价 · 底价保底成交';
  } else if (activeBids.length >= 2 && activeBids[0].bid === activeBids[1].bid) {
    tieNote = `同价 ${fmtCoins(winnerEntry.bid)} 币 · 剩余预算/Roll点胜出`;
  } else {
    tieNote = '暗拍开标最高价中标';
  }

  finalizePick(sim, winnerEntry.team, tier, player, winnerEntry.bid, tieNote);

  const revealRows = bids
    .slice()
    .sort((a, b) => (b.bid - a.bid) || (b.team.budget - a.team.budget))
    .map(x => ({
      teamId: x.team.id,
      teamName: x.team.name,
      captain: x.team.captain,
      isUser: x.team.isUser,
      bid: x.bid,
      passed: x.passed,
      won: x.team.id === winnerEntry.team.id,
    }));

  sim.sealedReveal = {
    tier,
    playerId: pid,
    winnerTeamId: winnerEntry.team.id,
    winnerCaptain: winnerEntry.team.captain,
    winnerTeamName: winnerEntry.team.name,
    price: winnerEntry.bid,
    tieNote,
    rows: revealRows,
  };
  sim.cursor += 1;
}

function resolveRemainingOpenTier(sim, pool) {
  while (sim.stage === 'S' && sim.openAuction) {
    sim.openAuction.userPassed = true;
    resolveOpenAuctionAiOnly(sim, pool);
  }
}

function resolveRemainingSealedTier(sim, pool) {
  const tier = sim.stage;
  if (tier !== 'B' && tier !== 'C') return;
  const q = sim.queues[tier];
  while (sim.stage === tier && sim.cursor < q.length) {
    resolveSealedLot(sim, pool, null);
  }
  sim.sealedReveal = null;
  sim.stage = tier === 'B' ? 'C' : 'D';
  initStageState(sim, pool);
}

function teamSimStats(team, pool) {
  const picked = TIERS.map(t => (team.picks[t] ? pool.byId.get(team.picks[t]) : null)).filter(Boolean);
  const sumR = picked.reduce((s, p) => s + p.rating, 0);
  const avgR = picked.length ? sumR / picked.length : 0;
  const avgAdr = picked.length ? picked.reduce((s, p) => s + p.adr, 0) / picked.length : 0;
  const avgKast = picked.length ? picked.reduce((s, p) => s + p.kast, 0) / picked.length : 0;
  const spent = DRAFT_S3_RULES.budget - team.budget;
  const eval3d = evaluateRoster3D(picked);
  return { count: picked.length, sumR, avgR, avgAdr, avgKast, spent, picked, eval3d };
}

function renderSimulatorTab(mount, s3Db, pool, initialCaptainId = null) {
  let sim = loadSimState();
  let setupOrderMode = 'random';
  let setupAiStyle = 'balanced';
  let resultSortKey = 'avgR';

  if (initialCaptainId && s3Db.teamById.has(initialCaptainId)) {
    sim = createNewSimulation(s3Db, pool, { userTeamId: initialCaptainId, orderMode: setupOrderMode, aiStyle: setupAiStyle });
    saveSimState(sim);
    try { history.replaceState(null, '', '#/draft'); } catch { /* ignore */ }
  }

  function render() {
    saveSimState(sim);
    if (!sim) {
      renderCaptainSelect();
      return;
    }
    if (sim.stage === 'done') {
      renderSimDone();
      return;
    }
    renderSimArena();
  }

  function renderCaptainSelect() {
    const sortedTeams = sortTeamsOfficial(s3Db.teams);
    mount.innerHTML = `
      <div class="box">
        <div class="card-h">
          <h3>选择你要扮演的队长 · 开启 2026 鱼姚妹JOR S3 模拟选人大会</h3>
          <span class="card-h-sub">任选 1 位队长亲自操盘 · 其余 11 位队长由 AI 智能竞价与顺选</span>
        </div>
        <div class="card-b">
          <div class="dr-setup-bar">
            <div class="dr-setup-grp">
              <span class="dr-setup-lbl">上台顺序</span>
              <div class="seg" id="drOrderSeg">
                <button type="button" class="${setupOrderMode === 'random' ? 'is-active' : ''}" data-order="random">随机上台（更刺激）</button>
                <button type="button" class="${setupOrderMode === 'official' ? 'is-active' : ''}" data-order="official">官方分档顺序</button>
              </div>
            </div>
            <div class="dr-setup-grp">
              <span class="dr-setup-lbl">AI 队长风格</span>
              <div class="seg" id="drStyleSeg">
                <button type="button" class="${setupAiStyle === 'balanced' ? 'is-active' : ''}" data-style="balanced">均衡竞技</button>
                <button type="button" class="${setupAiStyle === 'aggressive' ? 'is-active' : ''}" data-style="aggressive">激进抢核</button>
                <button type="button" class="${setupAiStyle === 'frugal' ? 'is-active' : ''}" data-style="frugal">精明省钱</button>
              </div>
            </div>
            <button type="button" class="btn primary" id="drSpectateBtn" style="margin-left:auto">⚡ 纯 AI 一键速推 12 队</button>
          </div>

          <div class="dr-cap-grid">
            ${sortedTeams.map(tm => {
              const sPlayer = pool.byTeamTier[tm.id]?.S;
              return `
                <button type="button" class="dr-cap-card" data-pick-captain="${esc(tm.id)}">
                  <div class="dr-cap-top">
                    <span class="dr-cap-name">${esc(tm.captain)}</span>
                    <span class="dr-grp-tag">${esc(tm.group)}组 · ${tm.wins}胜${tm.losses}负</span>
                  </div>
                  <div class="dr-cap-team">${esc(tm.name)} <span class="txt-muted" style="font-weight:400;font-size:12px">· 教练 ${esc(tm.coach)}</span></div>
                  <div class="dr-cap-meta">
                    <span class="txt-sec">真实 S 核：<strong>${esc(sPlayer?.displayName || '—')}</strong></span>
                    <span class="mono" style="color:var(--accent-link)">队均 ${Number(tm.avg_rating || 0).toFixed(2)}</span>
                  </div>
                  <div class="dr-cap-cta">扮演 ${esc(tm.captain)} 开始选人 →</div>
                </button>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;

    mount.querySelectorAll('#drOrderSeg button').forEach(btn => {
      btn.addEventListener('click', () => { setupOrderMode = btn.dataset.order; render(); });
    });
    mount.querySelectorAll('#drStyleSeg button').forEach(btn => {
      btn.addEventListener('click', () => { setupAiStyle = btn.dataset.style; render(); });
    });
    mount.querySelector('#drSpectateBtn')?.addEventListener('click', () => {
      sim = createNewSimulation(s3Db, pool, { userTeamId: null, orderMode: setupOrderMode, aiStyle: setupAiStyle, spectate: true });
      render();
    });
    mount.querySelectorAll('[data-pick-captain]').forEach(btn => {
      btn.addEventListener('click', () => {
        sim = createNewSimulation(s3Db, pool, { userTeamId: btn.dataset.pickCaptain, orderMode: setupOrderMode, aiStyle: setupAiStyle });
        render();
      });
    });
  }

  function renderStageStepper() {
    const curIdx = TIERS.indexOf(sim.stage);
    return `
      <div class="dr-stepper">
        ${DRAFT_S3_RULES.stages.map((st, idx) => {
          const stateCls = idx < curIdx ? 'is-done' : (idx === curIdx ? 'is-active' : '');
          return `
            <div class="dr-step ${stateCls}">
              <span class="dr-step-num">${idx < curIdx ? '✓' : idx + 1}</span>
              <div class="dr-step-txt">
                <strong>${esc(st.modeLabel)}</strong>
                <span>${esc(st.summary)}</span>
              </div>
            </div>
          `;
        }).join('')}
        <button type="button" class="btn sm" id="drResetSimBtn" style="margin-left:auto">↺ 重新选队长</button>
      </div>
    `;
  }

  function renderSidebar() {
    const uTeam = sim.teams.find(t => t.isUser);
    const uSt = uTeam ? teamSimStats(uTeam, pool) : null;
    const teamsSorted = sim.teams.slice().sort((a, b) => (b.budget - a.budget) || (a.seed - b.seed));

    return `
      <aside class="col-stack">
        ${uTeam ? `
          <div class="box dr-my-box">
            <div class="card-h">
              <h3>我的战队 · ${esc(uTeam.name)}</h3>
              <span class="card-h-sub">队长 ${esc(uTeam.captain)} · Roll #${uTeam.seed}</span>
            </div>
            <div class="card-b">
              <div class="dr-budget-head">
                <div>
                  <div class="txt-muted" style="font-size:12px">当前剩余预算</div>
                  <div class="dr-budget-num mono">${fmtCoins(uTeam.budget)} <span style="font-size:12px;font-weight:500">/ 5,000</span></div>
                </div>
                <div style="text-align:right">
                  <div class="txt-muted" style="font-size:12px">已选均 Rating</div>
                  <div style="margin-top:2px">${uSt.count ? ratingBadge(uSt.avgR) : '<span class="txt-muted mono">—</span>'}</div>
                </div>
              </div>
              <div class="dr-budget-bar"><div class="dr-budget-fill" style="width:${Math.max(0, Math.min(100, (uTeam.budget / DRAFT_S3_RULES.budget) * 100)).toFixed(1)}%"></div></div>
              <div class="dr-my-slots">
                ${TIERS.map(t => {
                  const pid = uTeam.picks[t];
                  const p = pid ? pool.byId.get(pid) : null;
                  const cost = uTeam.costs[t];
                  return `
                    <div class="dr-my-slot ${p ? 'is-filled is-clickable' : ''}" ${p ? `data-inspect-card="${esc(p.id)}" title="${esc(cardTooltipText(p))}"` : ''}>
                      ${tierBadge(t, t)}
                      ${p ? `
                        ${playerAvatar(p, 'xs', p.teamColor)}
                        <span class="dr-my-slot-name">${esc(p.displayName)}</span>
                        <span class="mono txt-sec" style="font-size:12px">${cost > 0 ? fmtCoins(cost) : '免费'}</span>
                        ${ratingBadge(p.rating)}
                      ` : `<span class="txt-muted" style="font-size:12.5px;flex:1">待选 ${t} 档（${STAGE_MAP[t].summary}）</span>`}
                    </div>
                  `;
                }).join('')}
              </div>
              ${render3DPanelHtml(uSt.eval3d, { title: '当前三维度评估', compact: true, showBreakdown: true })}
            </div>
          </div>
        ` : ''}

        <div class="box">
          <div class="card-h">
            <h3>12 队实时余额榜</h3>
            <span class="card-h-sub">余额越高 A/D 顺位越靠前</span>
          </div>
          <div class="card-b flush">
            <table class="dt dr-mini-tbl">
              <thead><tr><th>队长 / 战队</th><th class="num">已选</th><th class="num">余额</th></tr></thead>
              <tbody>
                ${teamsSorted.map(t => {
                  const cnt = TIERS.filter(k => t.picks[k]).length;
                  const pickedCur = Boolean(t.picks[sim.stage]);
                  return `
                    <tr class="${t.isUser ? 'dr-row-user' : ''}">
                      <td>
                        <div style="display:flex;align-items:center;gap:5px">
                          <strong>${esc(t.captain)}</strong>
                          <span class="txt-muted" style="font-size:12px">${esc(t.name)}</span>
                          ${pickedCur ? '<span class="dr-chk-dot" title="本档已选完">✓</span>' : ''}
                        </div>
                      </td>
                      <td class="num mono txt-sec">${cnt}/5</td>
                      <td class="num mono"><strong>${fmtCoins(t.budget)}</strong></td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="box">
          <div class="card-h"><h3>选人大会实况播报</h3><span class="card-h-sub">最新 ${Math.min(12, sim.logs.length)} 条</span></div>
          <div class="card-b dr-log-list">
            ${sim.logs.slice(0, 12).map(line => `<div class="dr-log-item">${esc(line)}</div>`).join('')}
          </div>
        </div>
      </aside>
    `;
  }

  function renderArenaLeft() {
    const uTeam = sim.teams.find(t => t.isUser);
    const stage = sim.stage;
    const st = STAGE_MAP[stage];

    const lastBanner = sim.lastEvent ? `
      <div class="dr-toast">
        <span class="dr-toast-dot"></span>
        <span>上一笔成交：<strong>${esc(sim.lastEvent.captain)}（${esc(sim.lastEvent.teamName)}）</strong> ${sim.lastEvent.price > 0 ? `以 <strong class="mono">${fmtCoins(sim.lastEvent.price)}</strong> 币` : '免费顺选'}签下 <strong>${esc(sim.lastEvent.playerName)}</strong>${sim.lastEvent.note ? `（${esc(sim.lastEvent.note)}）` : ''}</span>
      </div>
    ` : '';

    // ---------- STAGE S: 明拍 ----------
    if (stage === 'S') {
      const lot = sim.openAuction;
      if (!lot) return '';
      const p = pool.byId.get(lot.playerId);
      const q = sim.queues.S;
      const remTeams = sim.teams.filter(t => !t.picks.S);
      const userDoneS = Boolean(uTeam?.picks.S);
      const leaderTeam = lot.highBidder ? sim.teams.find(t => t.id === lot.highBidder) : null;
      const minNext = lot.highBidder ? lot.currentBid + 100 : 1500;
      const maxB = uTeam ? maxAllowedBid(uTeam, 'S') : 0;
      const canUserBid = uTeam && !userDoneS && minNext <= maxB;
      const upcomingPills = q.slice(sim.cursor + 1).map(id => pool.byId.get(id)).filter(Boolean);

      return `
        ${lastBanner}
        <div class="box dr-arena-box">
          <div class="card-h">
            <h3>① S 档公开明拍 · 第 ${sim.cursor + 1} / 12 位上台</h3>
            <span class="card-h-sub">尚有 ${remTeams.length} 支队伍待签 S 档核心 · 起拍价 1,500 币</span>
          </div>
          <div class="card-b">
            <div class="dr-auction-stage-grid">
              <div class="dr-auction-card-col">
                ${renderFinalProCardHtml(p, getCardCfg(p.id), { compact: true })}
                <button type="button" class="btn sm dr-card-inspect-btn" data-inspect-card="${esc(p.id)}">🔍 查看高清最终版队员卡 / 下载 PNG</button>
              </div>
              <div class="dr-auction-controls">
                <div class="dr-bid-board">
                  <div class="dr-bid-stat">
                    <span class="txt-muted">当前叫价</span>
                    <strong class="dr-bid-price mono">${fmtCoins(lot.currentBid)} <small>币</small></strong>
                  </div>
                  <div class="dr-bid-stat">
                    <span class="txt-muted">当前领跑队长</span>
                    <strong>${leaderTeam ? `${esc(leaderTeam.captain)}（${esc(leaderTeam.name)}）` : '等待首位队长举牌（1,500 起拍）'}</strong>
                  </div>
                  ${uTeam && !userDoneS ? `
                    <div class="dr-bid-stat">
                      <span class="txt-muted">你的最高可出价</span>
                      <strong class="mono" style="color:var(--accent-link)">${fmtCoins(maxB)} 币</strong>
                      <span class="txt-muted" style="font-size:11.5px">（已自动预留 B500+C100）</span>
                    </div>
                  ` : ''}
                </div>

                ${userDoneS ? `
                  <div class="dr-done-tier-bar">
                    <div>
                      <strong>你已签下 S 档核心「${esc(pool.byId.get(uTeam.picks.S)?.displayName || '')}」</strong>
                      <span class="txt-sec">（成交价 ${fmtCoins(uTeam.costs.S)} 币 · 剩余 ${fmtCoins(uTeam.budget)} 币）</span>
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap">
                      <button type="button" class="btn" id="drStepOpenAiBtn">观看下一位 AI 竞拍</button>
                      <button type="button" class="btn primary" id="drFastOpenBtn">⚡ 一键模拟剩余 S 档 → 进入 A 档顺选</button>
                    </div>
                  </div>
                ` : `
                  <div class="dr-action-panel">
                    <div class="dr-quick-bids">
                      ${!lot.highBidder ? `
                        <button type="button" class="btn primary" data-open-bid="1500" ${1500 > maxB ? 'disabled' : ''}>举牌 1,500（起拍）</button>
                        <button type="button" class="btn" data-open-bid="1800" ${1800 > maxB ? 'disabled' : ''}>直接叫 1,800</button>
                        <button type="button" class="btn" data-open-bid="2200" ${2200 > maxB ? 'disabled' : ''}>直接叫 2,200</button>
                        <button type="button" class="btn" data-open-bid="2600" ${2600 > maxB ? 'disabled' : ''}>直接叫 2,600</button>
                      ` : `
                        <button type="button" class="btn primary" data-open-bid="${minNext}" ${!canUserBid ? 'disabled' : ''}>跟价 +100（${fmtCoins(minNext)}）</button>
                        <button type="button" class="btn" data-open-bid="${lot.currentBid + 200}" ${lot.currentBid + 200 > maxB ? 'disabled' : ''}>加价 +200（${fmtCoins(lot.currentBid + 200)}）</button>
                        <button type="button" class="btn" data-open-bid="${lot.currentBid + 500}" ${lot.currentBid + 500 > maxB ? 'disabled' : ''}>强压 +500（${fmtCoins(lot.currentBid + 500)}）</button>
                      `}
                    </div>
                    <div class="dr-custom-bid-row">
                      <input type="number" id="drOpenBidInput" min="${minNext}" max="${maxB}" step="100" value="${Math.min(maxB, minNext)}" ${!canUserBid ? 'disabled' : ''} />
                      <button type="button" class="btn primary" id="drOpenBidSubmit" ${!canUserBid ? 'disabled' : ''}>确认出价</button>
                      <button type="button" class="btn dr-btn-pass" id="drOpenPassBtn">放弃本轮（让 AI 决出）</button>
                    </div>
                    ${!canUserBid ? `<div class="txt-bad" style="font-size:12.5px;margin-top:6px">当前叫价已超出你的可用预算上限（${fmtCoins(maxB)} 币），请点击「放弃本轮」。</div>` : ''}
                    ${lot.bidHistory.length ? `
                      <div class="dr-bid-feed">
                        ${lot.bidHistory.slice(0, 6).map(h => `
                          <span class="dr-bid-chip ${h.isUser ? 'is-user' : ''}">${esc(h.captain)} ${fmtCoins(h.bid)}</span>
                        `).join('')}
                      </div>
                    ` : ''}
                  </div>
                `}
              </div>
            </div>

            ${upcomingPills.length ? `
              <div class="dr-deck-preview">
                <div class="dr-deck-lbl">后续待拍 S 档（${upcomingPills.length} 人 · 点击可提前查看最终版队员卡）</div>
                <div class="dr-deck-chips">
                  ${upcomingPills.map(up => `<button type="button" class="dr-deck-chip is-clickable" data-inspect-card="${esc(up.id)}" title="${esc(cardTooltipText(up))}">${esc(up.displayName)} <em class="mono">${up.rating.toFixed(2)}</em></button>`).join('')}
                </div>
              </div>
            ` : ''}
          </div>
        </div>
      `;
    }

    // ---------- STAGE A / D: 免费顺选 ----------
    if (stage === 'A' || stage === 'D') {
      const availPlayers = sim.available[stage]
        .map(id => pool.byId.get(id))
        .filter(Boolean)
        .sort((a, b) => (b.rating - a.rating) || (b.adr - a.adr));
      const userPickSlot = sim.draftOrder.indexOf(sim.userTeamId) + 1;

      return `
        ${lastBanner}
        <div class="box dr-arena-box">
          <div class="card-h">
            <h3>${stage === 'A' ? '② A 档免费顺选' : '⑤ D 档免费顺选'} · 轮到你的第 ${userPickSlot} 顺位！</h3>
            <span class="card-h-sub">按当前剩余预算由高到低顺选（0 币免费 · 剩余 ${availPlayers.length} 人可选）</span>
          </div>
          <div class="card-b">
            <div class="dr-order-strip">
              ${sim.draftOrder.map((tid, idx) => {
                const tm = sim.teams.find(t => t.id === tid);
                const picked = tm.picks[stage] ? pool.byId.get(tm.picks[stage]) : null;
                const isCur = idx === sim.cursor;
                return `
                  <div class="dr-order-item ${isCur ? 'is-current' : ''} ${picked ? 'is-picked' : ''} ${tm.isUser ? 'is-user' : ''}">
                    <div class="dr-order-no">#${idx + 1} · ${esc(tm.captain)}</div>
                    <div class="dr-order-sub mono">余 ${fmtCoins(tm.budget)}</div>
                    <div class="dr-order-pick">${picked ? esc(picked.displayName) : (isCur ? '正在挑选…' : '等待中')}</div>
                  </div>
                `;
              }).join('')}
            </div>

            <div class="dr-pick-grid">
              ${availPlayers.map(p => renderFinalMiniCardHtml(p, getCardCfg(p.id), {
                extraClass: 'dr-pick-final-card',
                dataAttr: `data-inspect-card="${esc(p.id)}"`,
                actionHtml: `
                  <button type="button" class="btn sm" data-inspect-card="${esc(p.id)}">🔍 球员卡</button>
                  <button type="button" class="btn primary sm" data-free-pick="${esc(p.id)}" style="flex:1;justify-content:center">免费顺选（0 币）</button>
                `,
              })).join('')}
            </div>
          </div>
        </div>
      `;
    }

    // ---------- STAGE B / C: 暗拍 ----------
    if (stage === 'B' || stage === 'C') {
      const q = sim.queues[stage];
      const userDone = Boolean(uTeam?.picks[stage]);
      const reveal = sim.sealedReveal;

      if (reveal) {
        const rp = pool.byId.get(reveal.playerId);
        const hasMore = sim.cursor < q.length;
        return `
          <div class="box dr-arena-box">
            <div class="card-h">
              <h3>${stage === 'B' ? '③ B 档暗拍开标结果' : '④ C 档暗拍开标结果'} · ${esc(rp.displayName)}</h3>
              <span class="card-h-sub">${esc(reveal.tieNote)}</span>
            </div>
            <div class="card-b">
              <div class="dr-reveal-hero">
                ${playerAvatar(rp, 'md', rp.teamColor)}
                <div style="flex:1;min-width:200px">
                  <div style="font-size:15px"><strong>${esc(reveal.winnerCaptain)}（${esc(reveal.winnerTeamName)}）</strong> 以 <strong class="mono" style="color:var(--good)">${fmtCoins(reveal.price)} 币</strong> 暗拍中标 <strong>${esc(rp.displayName)}</strong></div>
                  <div class="txt-sec" style="font-size:12.5px;margin-top:2px">${esc(reveal.tieNote)} · 选手实战 Rating ${rp.rating.toFixed(2)}</div>
                  ${(() => {
                    const rcfg = getCardCfg(rp.id);
                    const trHtml = rcfg.traits.length ? `<div class="pc-mc-traits" style="margin-top:5px">${renderTraitPillsHtml(rcfg.traits, { compact: true })}</div>` : '';
                    const ntHtml = rcfg.note ? `<div class="txt-sec" style="font-size:12px;font-style:italic;margin-top:4px">“${esc(rcfg.note)}”</div>` : '';
                    return trHtml + ntHtml;
                  })()}
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap">
                  <button type="button" class="btn sm" data-inspect-card="${esc(rp.id)}">🔍 球员卡</button>
                  ${userDone && hasMore ? `<button type="button" class="btn primary" id="drFastSealedBtn">⚡ 一键完成剩余 ${stage} 档</button>` : ''}
                  <button type="button" class="btn ${userDone && hasMore ? '' : 'primary'}" id="drNextSealedBtn">${hasMore ? `下一位选手 (${sim.cursor + 1}/12) →` : `进入 ${stage === 'B' ? 'C 档暗拍' : 'D 档免费顺选'} →`}</button>
                </div>
              </div>

              <div class="tbl-wrap" style="margin-top:10px">
                <table class="dt">
                  <thead><tr><th>竞标队长 / 战队</th><th class="num">暗拍报价</th><th class="num">开标结果</th></tr></thead>
                  <tbody>
                    ${reveal.rows.map(r => `
                      <tr class="${r.won ? 'dr-row-win' : (r.isUser ? 'dr-row-user' : '')}">
                        <td><strong>${esc(r.captain)}</strong> <span class="txt-muted">${esc(r.teamName)}</span> ${r.isUser ? '<span class="dr-you-tag">你</span>' : ''}</td>
                        <td class="num mono">${r.passed ? '<span class="txt-muted">放弃</span>' : `<strong>${fmtCoins(r.bid)} 币</strong>`}</td>
                        <td class="num">${r.won ? '<span class="txt-good">★ 中标</span>' : (r.passed ? '<span class="txt-muted">—</span>' : '<span class="txt-sec">未中标</span>')}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        `;
      }

      const p = pool.byId.get(q[sim.cursor]);
      const remTeams = sim.teams.filter(t => !t.picks[stage]);
      const maxB = uTeam ? maxAllowedBid(uTeam, stage) : st.minBid;
      const isSoleUser = uTeam && !userDone && remTeams.length === 1 && remTeams[0].id === uTeam.id;
      const upcomingPills = q.slice(sim.cursor + 1).map(id => pool.byId.get(id)).filter(Boolean);
      const presets = stage === 'B'
        ? [500, 700, 1000, 1300, maxB].filter((v, i, arr) => v >= 500 && v <= maxB && arr.indexOf(v) === i)
        : [100, 300, 500, 800, maxB].filter((v, i, arr) => v >= 100 && v <= maxB && arr.indexOf(v) === i);

      return `
        ${lastBanner}
        <div class="box dr-arena-box">
          <div class="card-h">
            <h3>${stage === 'B' ? '③ B 档秘密暗拍' : '④ C 档秘密暗拍'} · 第 ${sim.cursor + 1} / 12 位上台</h3>
            <span class="card-h-sub">尚有 ${remTeams.length} 支队伍待签 ${stage} 档 · 起拍价 ${st.minBid} 币 · 同时亮牌价高者得</span>
          </div>
          <div class="card-b">
            <div class="dr-auction-stage-grid">
              <div class="dr-auction-card-col">
                ${renderFinalProCardHtml(p, getCardCfg(p.id), { compact: true })}
                ${p.subNote ? `<div class="txt-muted" style="font-size:11.5px;margin-top:4px">注：${esc(p.subNote)}</div>` : ''}
                <button type="button" class="btn sm dr-card-inspect-btn" data-inspect-card="${esc(p.id)}">🔍 查看高清最终版队员卡 / 下载 PNG</button>
              </div>
              <div class="dr-auction-controls">
                ${userDone ? `
                  <div class="dr-done-tier-bar">
                    <div>
                      <strong>你已完成 ${stage} 档暗拍，签下「${esc(pool.byId.get(uTeam.picks[stage])?.displayName || '')}」</strong>
                      <span class="txt-sec">（${fmtCoins(uTeam.costs[stage])} 币 · 剩余 ${fmtCoins(uTeam.budget)} 币）</span>
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap">
                      <button type="button" class="btn" id="drStepSealedAiBtn">开标查看下 1 位</button>
                      <button type="button" class="btn primary" id="drFastSealedBtn">⚡ 一键完成剩余 ${stage} 档</button>
                    </div>
                  </div>
                ` : `
                  <div class="dr-action-panel">
                    <div class="dr-bid-board" style="margin-bottom:10px">
                      <div class="dr-bid-stat">
                        <span class="txt-muted">暗拍起拍价</span>
                        <strong class="mono">${fmtCoins(st.minBid)} 币</strong>
                      </div>
                      <div class="dr-bid-stat">
                        <span class="txt-muted">你的最高可出价</span>
                        <strong class="mono" style="color:var(--accent-link)">${fmtCoins(maxB)} 币</strong>
                        ${stage === 'B' ? '<span class="txt-muted" style="font-size:11.5px">（须预留 100 给 C 档）</span>' : '<span class="txt-muted" style="font-size:11.5px">（留钱可抢 D 档高顺位）</span>'}
                      </div>
                    </div>
                    ${isSoleUser ? `
                      <div class="dr-done-tier-bar">
                        <span>你是唯一尚未签下 ${stage} 档选手的队长，本位选手将以底价 <strong>${fmtCoins(st.minBid)} 币</strong>保底签下。</span>
                        <button type="button" class="btn primary" id="drSealedConfirmFloor">以 ${fmtCoins(st.minBid)} 币保底签下</button>
                      </div>
                    ` : `
                      <div class="dr-quick-bids">
                        ${presets.map(v => `<button type="button" class="btn sm" data-sealed-preset="${v}">${v === maxB && v > st.minBid ? `上限 ${fmtCoins(v)}` : `${fmtCoins(v)} 币`}</button>`).join('')}
                      </div>
                      <div class="dr-custom-bid-row">
                        <input type="number" id="drSealedInput" min="${st.minBid}" max="${maxB}" step="50" value="${Math.min(maxB, Math.max(st.minBid, p.estPrice))}" />
                        <button type="button" class="btn primary" id="drSealedSubmitBtn">提交暗拍并开标</button>
                        <button type="button" class="btn dr-btn-pass" id="drSealedPassBtn">放弃本轮（跳过）</button>
                      </div>
                    `}
                  </div>
                `}
              </div>
            </div>

            ${upcomingPills.length ? `
              <div class="dr-deck-preview">
                <div class="dr-deck-lbl">后续待拍 ${stage} 档（${upcomingPills.length} 人 · 点击可提前查看最终版队员卡）</div>
                <div class="dr-deck-chips">
                  ${upcomingPills.map(up => `<button type="button" class="dr-deck-chip is-clickable" data-inspect-card="${esc(up.id)}" title="${esc(cardTooltipText(up))}">${esc(up.displayName)} <em class="mono">${up.rating.toFixed(2)}</em></button>`).join('')}
                </div>
              </div>
            ` : ''}
          </div>
        </div>
      `;
    }

    return '';
  }

  function renderSimArena() {
    mount.innerHTML = `
      ${renderStageStepper()}
      <div class="dr-sim-layout">
        <div class="col-stack">${renderArenaLeft()}</div>
        ${renderSidebar()}
      </div>
    `;

    mount.querySelector('#drResetSimBtn')?.addEventListener('click', () => {
      sim = null;
      saveSimState(null);
      render();
    });

    // S 档事件
    mount.querySelectorAll('[data-open-bid]').forEach(btn => {
      btn.addEventListener('click', () => {
        const res = handleUserOpenBid(sim, pool, Number(btn.dataset.openBid));
        if (!res.ok) alert(res.err);
        render();
      });
    });
    mount.querySelector('#drOpenBidSubmit')?.addEventListener('click', () => {
      const val = Number(mount.querySelector('#drOpenBidInput')?.value || 0);
      const res = handleUserOpenBid(sim, pool, val);
      if (!res.ok) alert(res.err);
      render();
    });
    mount.querySelector('#drOpenPassBtn')?.addEventListener('click', () => {
      if (sim.openAuction) {
        sim.openAuction.userPassed = true;
        resolveOpenAuctionAiOnly(sim, pool);
        render();
      }
    });
    mount.querySelector('#drStepOpenAiBtn')?.addEventListener('click', () => {
      if (sim.openAuction) {
        sim.openAuction.userPassed = true;
        resolveOpenAuctionAiOnly(sim, pool);
        render();
      }
    });
    mount.querySelector('#drFastOpenBtn')?.addEventListener('click', () => {
      resolveRemainingOpenTier(sim, pool);
      render();
    });

    // A / D 免费顺选事件
    mount.querySelectorAll('[data-free-pick]').forEach(btn => {
      btn.addEventListener('click', () => {
        handleUserFreePick(sim, pool, btn.dataset.freePick);
        render();
      });
    });

    // B / C 暗拍事件
    mount.querySelectorAll('[data-sealed-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        const inp = mount.querySelector('#drSealedInput');
        if (inp) inp.value = btn.dataset.sealedPreset;
      });
    });
    mount.querySelector('#drSealedSubmitBtn')?.addEventListener('click', () => {
      const inp = mount.querySelector('#drSealedInput');
      const val = Number(inp?.value || 0);
      const uTeam = sim.teams.find(t => t.isUser);
      const st = STAGE_MAP[sim.stage];
      const maxB = maxAllowedBid(uTeam, sim.stage);
      if (val < st.minBid || val > maxB) {
        alert(`报价需在 ${fmtCoins(st.minBid)} – ${fmtCoins(maxB)} 币之间`);
        return;
      }
      resolveSealedLot(sim, pool, val);
      render();
    });
    mount.querySelector('#drSealedPassBtn')?.addEventListener('click', () => {
      resolveSealedLot(sim, pool, 0);
      render();
    });
    mount.querySelector('#drSealedConfirmFloor')?.addEventListener('click', () => {
      resolveSealedLot(sim, pool, STAGE_MAP[sim.stage].minBid);
      render();
    });
    mount.querySelector('#drStepSealedAiBtn')?.addEventListener('click', () => {
      resolveSealedLot(sim, pool, null);
      render();
    });
    mount.querySelector('#drNextSealedBtn')?.addEventListener('click', () => {
      sim.sealedReveal = null;
      const tier = sim.stage;
      if (sim.cursor >= sim.queues[tier].length) {
        sim.stage = tier === 'B' ? 'C' : 'D';
        initStageState(sim, pool);
      }
      render();
    });
    mount.querySelector('#drFastSealedBtn')?.addEventListener('click', () => {
      resolveRemainingSealedTier(sim, pool);
      render();
    });

    bindInspectCardClicks(mount, pool);
  }

  function renderSimDone() {
    const rows = sim.teams.map(t => ({ team: t, stats: teamSimStats(t, pool) }));
    const byPower = rows.slice().sort((a, b) => (b.stats.avgR - a.stats.avgR) || (b.stats.avgAdr - a.stats.avgAdr));
    const powerRank = new Map(byPower.map((r, i) => [r.team.id, i + 1]));
    const by3d = rows.slice().sort((a, b) =>
      ((b.stats.eval3d?.total || 0) - (a.stats.eval3d?.total || 0))
      || ((b.stats.eval3d?.paper || 0) - (a.stats.eval3d?.paper || 0))
      || (b.stats.avgR - a.stats.avgR)
    );
    const rank3dMap = new Map(by3d.map((r, i) => [r.team.id, i + 1]));

    const sortedRows = rows.slice().sort((a, b) => {
      if (resultSortKey === 'total3d') return ((b.stats.eval3d?.total || 0) - (a.stats.eval3d?.total || 0)) || (b.stats.avgR - a.stats.avgR);
      if (resultSortKey === 'paper') return ((b.stats.eval3d?.paper || 0) - (a.stats.eval3d?.paper || 0)) || ((b.stats.eval3d?.total || 0) - (a.stats.eval3d?.total || 0));
      if (resultSortKey === 'clutch') return ((b.stats.eval3d?.clutch || 0) - (a.stats.eval3d?.clutch || 0)) || ((b.stats.eval3d?.total || 0) - (a.stats.eval3d?.total || 0));
      if (resultSortKey === 'locker') return ((b.stats.eval3d?.locker || 0) - (a.stats.eval3d?.locker || 0)) || ((b.stats.eval3d?.total || 0) - (a.stats.eval3d?.total || 0));
      if (resultSortKey === 'budget') return b.team.budget - a.team.budget;
      if (resultSortKey === 'spent') return b.stats.spent - a.stats.spent;
      return (b.stats.avgR - a.stats.avgR) || (b.stats.avgAdr - a.stats.avgAdr);
    });

    const uRow = rows.find(r => r.team.isUser);
    const uRealTeam = uRow ? s3Db.teamById.get(uRow.team.id) : null;
    const uRealPlayers = uRealTeam ? TIERS.map(t => pool.recapByTeamTier[uRealTeam.id]?.[t]).filter(Boolean) : [];
    const uRealAvg = uRealPlayers.length ? uRealPlayers.reduce((s, p) => s + p.rating, 0) / uRealPlayers.length : 0;
    const uRealEval = uRealPlayers.length ? evaluateRoster3D(uRealPlayers) : null;
    const uRank = uRow ? powerRank.get(uRow.team.id) : null;
    const u3dRank = uRow ? rank3dMap.get(uRow.team.id) : null;
    const grade = uRank <= 2 ? 'S+' : (uRank <= 4 ? 'S' : (uRank <= 7 ? 'A' : 'B'));

    mount.innerHTML = `
      <div class="box dr-done-hero">
        <div class="card-h">
          <h3>2026 鱼姚妹JOR S3 模拟选人大会 · 最终成队战力榜单</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${uRow ? '<button type="button" class="btn" id="drImportBuilderBtn">导入自由组队微调 →</button>' : ''}
            <button type="button" class="btn" id="drCopySummaryBtn">复制选人战报</button>
            <button type="button" class="btn primary" id="drRestartBtn">↺ 重新开启一局</button>
          </div>
        </div>
        ${uRow ? `
          <div class="card-b">
            <div class="grid-2">
              <div class="dr-compare-card is-sim">
                <div class="dr-cmp-h">
                  <div>
                    <span class="dr-you-tag">你的模拟阵容</span>
                    <strong style="font-size:15px;margin-left:6px">${esc(uRow.team.captain)} · ${esc(uRow.team.name)}</strong>
                  </div>
                  <span class="dr-grade-badge">Rating #${uRank}/12 · 三维 #${u3dRank}/12 (${grade})</span>
                </div>
                <div class="dr-cmp-kpis">
                  <div><span>总 Rating</span><strong class="mono">${uRow.stats.sumR.toFixed(2)}</strong></div>
                  <div><span>队均 Rating</span>${ratingBadge(uRow.stats.avgR)}</div>
                  <div><span>总花费 / 余额</span><strong class="mono">${fmtCoins(uRow.stats.spent)} / 余 ${fmtCoins(uRow.team.budget)}</strong></div>
                </div>
                ${render3DPanelHtml(uRow.stats.eval3d, { title: '模拟阵容三维度评分', compact: true, showBreakdown: true })}
                <div class="dr-cmp-roster">
                  ${TIERS.map(t => {
                    const p = pool.byId.get(uRow.team.picks[t]);
                    const cost = uRow.team.costs[t];
                    const cfg = getCardCfg(p.id);
                    return `
                      <a href="#/draft/cards" class="dr-cmp-p" data-inspect-card="${esc(p.id)}" title="${esc(cardTooltipText(p))}">
                        ${tierBadge(t, t)}
                        ${playerAvatar(p, 'xs', p.teamColor)}
                        <div class="dr-cmp-p-mid">
                          <div class="dr-cmp-pname">${esc(p.displayName)}</div>
                          ${cfg.traits.length || cfg.note ? `<div class="dr-cmp-p-meta">${renderTraitPillsHtml(cfg.traits, { compact: true, max: 3 })}${cfg.note ? `<span class="dr-cmp-p-note">“${esc(cfg.note)}”</span>` : ''}</div>` : ''}
                        </div>
                        <span class="mono txt-muted" style="font-size:12px">${cost > 0 ? fmtCoins(cost) : '免费'}</span>
                        ${ratingBadge(p.rating)}
                      </a>
                    `;
                  }).join('')}
                </div>
              </div>

              <div class="dr-compare-card">
                <div class="dr-cmp-h">
                  <div>
                    <span class="dr-real-tag">S3 真实正赛阵容</span>
                    <strong style="font-size:15px;margin-left:6px">${esc(uRealTeam.captain)} · ${esc(uRealTeam.name)}</strong>
                  </div>
                  <span class="txt-sec" style="font-size:12.5px">正赛 ${uRealTeam.wins}胜${uRealTeam.losses}负</span>
                </div>
                <div class="dr-cmp-kpis">
                  <div><span>总 Rating</span><strong class="mono">${uRealPlayers.reduce((s, p) => s + p.rating, 0).toFixed(2)}</strong></div>
                  <div><span>队均 Rating</span>${ratingBadge(uRealAvg)}</div>
                  <div><span>模拟 vs 真实</span><strong class="mono ${uRow.stats.avgR >= uRealAvg ? 'txt-good' : 'txt-bad'}">${uRow.stats.avgR >= uRealAvg ? '+' : ''}${(uRow.stats.avgR - uRealAvg).toFixed(2)}</strong></div>
                </div>
                ${render3DPanelHtml(uRealEval, { title: '真实阵容三维度评分', compact: true, showBreakdown: true })}
                <div class="dr-cmp-roster">
                  ${TIERS.map(t => {
                    const p = pool.recapByTeamTier[uRealTeam.id][t];
                    const cfg = getCardCfg(p.id);
                    return `
                      <a href="#/draft/cards" class="dr-cmp-p" data-inspect-card="${esc(p.id)}" title="${esc(cardTooltipText(p))}">
                        ${tierBadge(t, t)}
                        ${playerAvatar(p, 'xs', p.teamColor)}
                        <div class="dr-cmp-p-mid">
                          <div class="dr-cmp-pname">${esc(p.displayName)}${p.isSub ? '<em class="dr-sub-badge">替</em>' : ''}</div>
                          ${cfg.traits.length || cfg.note ? `<div class="dr-cmp-p-meta">${renderTraitPillsHtml(cfg.traits, { compact: true, max: 3 })}${cfg.note ? `<span class="dr-cmp-p-note">“${esc(cfg.note)}”</span>` : ''}</div>` : ''}
                        </div>
                        <span class="mono txt-muted" style="font-size:12px">${t}#${p.tierRank}</span>
                        ${ratingBadge(p.rating)}
                      </a>
                    `;
                  }).join('')}
                </div>
              </div>
            </div>
          </div>
        ` : ''}
      </div>

      <div class="box" style="margin-top:10px">
        <div class="card-h">
          <h3>全部 12 支模拟战队 5 档成队总览</h3>
          <div class="seg" id="drResSortSeg">
            <button type="button" class="${resultSortKey === 'avgR' ? 'is-active' : ''}" data-rsort="avgR">按队均 Rating</button>
            <button type="button" class="${resultSortKey === 'total3d' ? 'is-active' : ''}" data-rsort="total3d">按综合三维</button>
            <button type="button" class="${resultSortKey === 'paper' ? 'is-active' : ''}" data-rsort="paper">按纸面数值</button>
            <button type="button" class="${resultSortKey === 'clutch' ? 'is-active' : ''}" data-rsort="clutch">按临场发挥</button>
            <button type="button" class="${resultSortKey === 'locker' ? 'is-active' : ''}" data-rsort="locker">按更衣室氛围</button>
            <button type="button" class="${resultSortKey === 'spent' ? 'is-active' : ''}" data-rsort="spent">按总花费</button>
            <button type="button" class="${resultSortKey === 'budget' ? 'is-active' : ''}" data-rsort="budget">按剩余预算</button>
          </div>
        </div>
        <div class="card-b flush tbl-wrap">
          <table class="dt dr-matrix-tbl">
            <thead>
              <tr>
                <th class="rank-cell">#</th>
                <th>队长 / 战队</th>
                <th>S 档（明拍）</th>
                <th>A 档（顺选）</th>
                <th>B 档（暗拍）</th>
                <th>C 档（暗拍）</th>
                <th>D 档（顺选）</th>
                <th class="num">花费 / 余</th>
                <th class="num">队均 Rating</th>
                <th class="num">三维评分（纸/临/氛 · 综）</th>
              </tr>
            </thead>
            <tbody>
              ${sortedRows.map(({ team, stats }, idx) => `
                <tr class="dr-matrix-main-row ${team.isUser ? 'dr-row-user' : ''}">
                  <td class="rank-cell">${rankHtml(idx + 1)}</td>
                  <td>
                    <strong>${esc(team.captain)}</strong> ${team.isUser ? '<span class="dr-you-tag">你</span>' : ''}
                    <div class="txt-muted" style="font-size:12px">${esc(team.name)}</div>
                  </td>
                  ${TIERS.map(t => {
                    const p = pool.byId.get(team.picks[t]);
                    const cost = team.costs[t];
                    return `
                      <td>
                        <a href="#/draft/cards" class="dr-cell-p" data-inspect-card="${esc(p.id)}" title="${esc(cardTooltipText(p))}">
                          <span class="dr-cell-name">${esc(p.displayName)}</span>
                          <span class="dr-cell-sub mono">${cost > 0 ? `${fmtCoins(cost)} · ` : ''}${p.rating.toFixed(2)}</span>
                        </a>
                      </td>
                    `;
                  }).join('')}
                  <td class="num mono"><span class="txt-strong">${fmtCoins(stats.spent)}</span><div class="txt-muted" style="font-size:11.5px">余 ${fmtCoins(team.budget)}</div></td>
                  <td class="num">${ratingBadge(stats.avgR)}<div class="txt-muted mono" style="font-size:11.5px">总 ${stats.sumR.toFixed(2)}</div></td>
                  <td class="num">${render3DInlineHtml(stats.eval3d)}</td>
                </tr>
                <tr class="dr-matrix-3d-row ${team.isUser ? 'dr-row-user' : ''}">
                  <td colspan="10">
                    ${render3DPanelHtml(stats.eval3d, {
                      title: '阵容三维度战力评估（纸面数值 · 临场发挥 · 更衣室氛围）',
                      showBreakdown: true,
                      rankText: `模拟综合三维 #${rank3dMap.get(team.id)} / 12`,
                    })}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <div class="card-b" style="padding-top:8px;padding-bottom:10px;border-top:1px solid var(--border-light)">
          ${render3DRulesTableHtml()}
        </div>
      </div>
    `;

    mount.querySelector('#drRestartBtn')?.addEventListener('click', () => {
      sim = null;
      saveSimState(null);
      render();
    });
    mount.querySelectorAll('#drResSortSeg button').forEach(btn => {
      btn.addEventListener('click', () => { resultSortKey = btn.dataset.rsort; render(); });
    });
    mount.querySelector('#drImportBuilderBtn')?.addEventListener('click', () => {
      if (!uRow) return;
      const bState = {
        mode: 'standard',
        slots: TIERS.map(t => ({ tier: t, playerId: uRow.team.picks[t], price: uRow.team.costs[t] })),
        savedBuilds: loadBuilderState(pool).savedBuilds || [],
      };
      saveBuilderState(bState);
      location.hash = '#/draft/builder';
    });
    mount.querySelector('#drCopySummaryBtn')?.addEventListener('click', async e => {
      const btnEl = e.currentTarget;
      const target = uRow || byPower[0];
      const ev = target.stats.eval3d;
      const lines = [
        `【MJTV 鱼姚妹JOR S3 模拟选人战报】`,
        `队长：${target.team.captain}（${target.team.name}） | Rating 战力 #${powerRank.get(target.team.id)}/12 | 综合三维 #${rank3dMap.get(target.team.id)}/12`,
        ...TIERS.map(t => {
          const p = pool.byId.get(target.team.picks[t]);
          const c = target.team.costs[t];
          return `${t}档：${p.displayName}（Rating ${p.rating.toFixed(2)} · ${c > 0 ? c + '币' : '免费顺选'}）`;
        }),
        `总花费：${target.stats.spent} / 5,000 币 | 阵容总 Rating：${target.stats.sumR.toFixed(2)}（队均 ${target.stats.avgR.toFixed(2)}）`,
        ev ? `三维评分：综合 ${ev.total}（${ev.grade}） · 纸面数值 ${ev.paper} / 临场发挥 ${ev.clutch} / 更衣室氛围 ${ev.locker}` : '',
      ].filter(Boolean).join('\n');
      try {
        await navigator.clipboard.writeText(lines);
        if (btnEl) {
          btnEl.textContent = '✓ 已复制战报';
          setTimeout(() => { btnEl.textContent = '复制选人战报'; }, 1800);
        }
      } catch {
        alert(lines);
      }
    });

    bindInspectCardClicks(mount, pool);
  }

  render();
}

/* ============================================================================
 *  TAB 2: 自由组队与战力测算（自由搭建 5 人阵容并测算总/均 Rating 与预算）
 * ============================================================================ */

function defaultBuilderState(pool) {
  return {
    mode: 'standard', // 'standard' | 'free'
    slots: TIERS.map(t => ({ tier: t, playerId: null, price: 0 })),
    savedBuilds: [],
  };
}

function loadBuilderState(pool) {
  try {
    const raw = localStorage.getItem(BUILDER_STORAGE_KEY);
    if (raw) {
      const st = JSON.parse(raw);
      if (st && Array.isArray(st.slots) && st.slots.length === 5) {
        st.slots = st.slots.map(sl => (sl.playerId && !pool.byId.has(sl.playerId) ? { ...sl, playerId: null, price: 0 } : sl));
        return st;
      }
    }
  } catch { /* ignore */ }
  return defaultBuilderState(pool);
}

function saveBuilderState(st) {
  try { localStorage.setItem(BUILDER_STORAGE_KEY, JSON.stringify(st)); } catch { /* ignore */ }
}

function solveOptimal5000Roster(pool) {
  // A / D 免费，直接取实战 Rating 最高者；S / B / C 穷举 12×12×12 = 1728 种组合，求总参考价 ≤ 5,000 下总 Rating 最大解
  const bestA = pool.byTier.A.slice().sort((a, b) => b.rating - a.rating)[0];
  const bestD = pool.byTier.D.slice().sort((a, b) => b.rating - a.rating)[0];
  let best = null;
  for (const s of pool.byTier.S) {
    for (const b of pool.byTier.B) {
      for (const c of pool.byTier.C) {
        const cost = s.estPrice + b.estPrice + c.estPrice;
        if (cost > DRAFT_S3_RULES.budget) continue;
        const score = s.rating + bestA.rating + b.rating + c.rating + bestD.rating;
        if (!best || score > best.score || (score === best.score && cost < best.cost)) {
          best = { score, cost, picks: { S: s, A: bestA, B: b, C: c, D: bestD } };
        }
      }
    }
  }
  return best?.picks || null;
}

function renderBuilderTab(mount, s3Db, pool) {
  let st = loadBuilderState(pool);
  let filterTier = 'ALL';
  let sortKey = 'rating';
  let searchQ = '';

  const realTeamAvgs = s3Db.teams.map(t => {
    const ps = TIERS.map(k => pool.recapByTeamTier[t.id]?.[k]).filter(Boolean);
    const avg = ps.length ? ps.reduce((s, p) => s + p.rating, 0) / ps.length : 0;
    const eval3d = evaluateRoster3D(ps);
    return { id: t.id, name: t.name, captain: t.captain, avg, eval3d };
  }).sort((a, b) => b.avg - a.avg);

  function computeRosterMetrics() {
    const filled = st.slots.map(sl => ({
      ...sl,
      player: sl.playerId ? pool.byId.get(sl.playerId) : null,
    }));
    const players = filled.map(x => x.player).filter(Boolean);
    const cnt = players.length;
    const sumR = players.reduce((s, p) => s + p.rating, 0);
    const avgR = cnt ? sumR / cnt : 0;
    const avgAdr = cnt ? players.reduce((s, p) => s + p.adr, 0) / cnt : 0;
    const avgKast = cnt ? players.reduce((s, p) => s + p.kast, 0) / cnt : 0;
    const sumFk = players.reduce((s, p) => s + p.fk_diff, 0);
    const avgUd = cnt ? players.reduce((s, p) => s + p.ud_per_round, 0) / cnt : 0;
    const avgT = cnt ? players.reduce((s, p) => s + p.t_rating, 0) / cnt : 0;
    const avgCt = cnt ? players.reduce((s, p) => s + p.ct_rating, 0) / cnt : 0;
    const totalCost = filled.reduce((s, x) => s + (x.player ? Number(x.price || 0) : 0), 0);
    const remaining = DRAFT_S3_RULES.budget - totalCost;
    const simRank = cnt ? realTeamAvgs.filter(t => t.avg > avgR).length + 1 : null;
    const eval3d = evaluateRoster3D(players);
    const rank3d = eval3d ? realTeamAvgs.filter(t => (t.eval3d?.total || 0) > eval3d.total).length + 1 : null;
    const roles = {};
    players.forEach(p => { roles[p.role.label] = (roles[p.role.label] || 0) + 1; });
    return { filled, players, cnt, sumR, avgR, avgAdr, avgKast, sumFk, avgUd, avgT, avgCt, totalCost, remaining, simRank, eval3d, rank3d, roles };
  }

  function addPlayerToRoster(pid) {
    const p = pool.byId.get(pid);
    if (!p) return;
    if (st.slots.some(sl => sl.playerId === pid)) return;
    if (st.mode === 'standard') {
      const idx = TIERS.indexOf(p.tier);
      if (idx >= 0) {
        st.slots[idx] = { tier: p.tier, playerId: pid, price: p.estPrice };
      }
    } else {
      const emptyIdx = st.slots.findIndex(sl => !sl.playerId);
      const targetIdx = emptyIdx >= 0 ? emptyIdx : 4;
      st.slots[targetIdx] = { tier: p.tier, playerId: pid, price: p.estPrice };
    }
    saveBuilderState(st);
    render();
  }

  function render() {
    saveBuilderState(st);
    const m = computeRosterMetrics();
    const chosenIds = new Set(st.slots.map(sl => sl.playerId).filter(Boolean));

    const q = searchQ.trim().toLowerCase();
    const poolRows = pool.all
      .filter(p => (filterTier === 'ALL' || p.tier === filterTier))
      .filter(p => {
        if (!q) return true;
        const cfg = getCardCfg(p.id);
        const traitText = cfg.traits.map(id => PLAYER_TRAIT_MAP[id]?.label || '').join(' ');
        return (
          p.displayName.toLowerCase().includes(q)
          || p.gameName.toLowerCase().includes(q)
          || p.teamName.toLowerCase().includes(q)
          || p.captain.toLowerCase().includes(q)
          || traitText.toLowerCase().includes(q)
          || cfg.note.toLowerCase().includes(q)
        );
      })
      .slice()
      .sort((a, b) => {
        if (sortKey === 'adr') return b.adr - a.adr;
        if (sortKey === 'kast') return b.kast - a.kast;
        if (sortKey === 'price') return (b.estPrice - a.estPrice) || (b.rating - a.rating);
        return (b.rating - a.rating) || (b.adr - a.adr);
      });

    mount.innerHTML = `
      <div class="box">
        <div class="card-h">
          <h3>自由组队与战力 / 预算测算器</h3>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <div class="seg" id="drBModeSeg">
              <button type="button" class="${st.mode === 'standard' ? 'is-active' : ''}" data-bmode="standard">标准五档 (S+A+B+C+D)</button>
              <button type="button" class="${st.mode === 'free' ? 'is-active' : ''}" data-bmode="free">无限制梦之队</button>
            </div>
          </div>
        </div>
        <div class="card-b">
          <div class="dr-preset-bar">
            <select id="drLoadRealSel">
              <option value="">一键载入 S3 真实战队…</option>
              ${s3Db.teams.map(t => `<option value="${esc(t.id)}">${esc(t.name)}（队长 ${esc(t.captain)} · 均 ${Number(t.avg_rating || 0).toFixed(2)}）</option>`).join('')}
            </select>
            <button type="button" class="btn primary sm" id="drOpt5000Btn">★ 5,000 预算最优解</button>
            <button type="button" class="btn sm" id="drMaxStarBtn">⚡ 各档 #1 银河战舰</button>
            <button type="button" class="btn sm" id="drSaveBuildBtn" ${m.cnt < 5 ? 'disabled' : ''}>＋ 保存当前方案</button>
            <button type="button" class="btn sm" id="drClearBuildBtn" style="margin-left:auto">清空阵容</button>
          </div>

          <!-- 5 人阵容卡槽（最终版队员卡风格） -->
          <div class="dr-builder-slots">
            ${m.filled.map((sl, idx) => {
              const p = sl.player;
              const slotTier = st.mode === 'standard' ? TIERS[idx] : (p?.tier || 'FREE');
              const isFreeTier = st.mode === 'standard' && (slotTier === 'A' || slotTier === 'D');
              const tm = p ? (TIER_META[p.tier] || TIER_META.D) : null;
              const cfg = p ? getCardCfg(p.id) : null;
              return `
                <div class="dr-bslot ${p ? 'is-filled is-final-slot' : ''}" ${p ? `style="--t-c:${tm.color};--t-bg:${tm.bg};--t-bd:${tm.bd}"` : ''}>
                  <div class="dr-bslot-top">
                    ${st.mode === 'standard' ? tierBadge(slotTier) : (p ? tierBadge(p.tier) : '<span class="dr-tier-pill">自由位 #' + (idx + 1) + '</span>')}
                    ${p ? '<span class="pc-mc-final">✓ 最终版</span>' : ''}
                    ${p ? `<button type="button" class="dr-bslot-rm" data-rm-slot="${idx}" title="移除">✕</button>` : '<span class="txt-muted" style="font-size:11.5px">待选</span>'}
                  </div>
                  ${p ? `
                    <div class="dr-bslot-body is-clickable" data-inspect-card="${esc(p.id)}" title="${esc(cardTooltipText(p))}">
                      ${playerAvatar(p, 'md', p.teamColor)}
                      <span class="dr-bslot-name">${esc(p.displayName)}</span>
                      <div class="dr-bslot-sub">${esc(p.role.label)} · ${esc(p.teamName)}${p.statsSource ? ` · ${esc(p.statsSource)}` : ''}</div>
                      <div class="dr-bslot-rt">${ratingBadge(p.rating)} <span class="mono dr-bslot-adr">ADR ${p.adr.toFixed(0)}</span></div>
                      ${renderGroupedTraitsHtml(cfg.traits, { compact: true, showEmpty: true })}
                      ${cfg.note ? `<div class="dr-bslot-note" title="${esc(cfg.note)}">“${esc(cfg.note)}”</div>` : ''}
                    </div>
                    <div class="dr-bslot-price">
                      <span>预估价</span>
                      ${isFreeTier
                        ? '<strong class="mono txt-good">免费 0</strong>'
                        : `<input type="number" class="dr-price-inp mono" data-slot-price="${idx}" value="${sl.price}" min="0" max="5000" step="50" />`}
                    </div>
                  ` : `
                    <div class="dr-bslot-empty">
                      <div class="txt-muted" style="font-size:12.5px">点击下方${st.mode === 'standard' ? ` ${slotTier} 档` : ''}最终版队员卡填入</div>
                      ${st.mode === 'standard' ? `<button type="button" class="btn sm" data-focus-tier="${slotTier}" style="margin-top:6px">筛选 ${slotTier} 档</button>` : ''}
                    </div>
                  `}
                </div>
              `;
            }).join('')}
          </div>

          <!-- 实时战力与预算测算看板 -->
          <div class="dr-metrics-grid">
            <div class="dr-kpi-card">
              <div class="dr-kpi-lbl">阵容总 MEI Rating（${m.cnt}/5 人）</div>
              <div class="dr-kpi-val mono">${m.sumR.toFixed(2)}</div>
              <div class="dr-kpi-sub">队均 Rating：${m.cnt ? ratingBadge(m.avgR) : '—'}</div>
            </div>
            <div class="dr-kpi-card">
              <div class="dr-kpi-lbl">模拟预算花费（总上限 5,000）</div>
              <div class="dr-kpi-val mono ${m.remaining < 0 ? 'txt-bad' : 'txt-good'}">${fmtCoins(m.totalCost)} <small>币</small></div>
              <div class="dr-kpi-sub">${m.remaining >= 0 ? `剩余可用 ${fmtCoins(m.remaining)} 币` : `超出预算 ${fmtCoins(-m.remaining)} 币！`}</div>
            </div>
            <div class="dr-kpi-card">
              <div class="dr-kpi-lbl">代入 S3 纸面战力排名</div>
              <div class="dr-kpi-val mono">${m.simRank ? `#${m.simRank} / 13` : '—'}</div>
              <div class="dr-kpi-sub">${m.simRank ? (m.simRank === 1 ? '超越全部 12 支正赛战队！' : `仅次于 ${esc(realTeamAvgs[m.simRank - 2]?.name || '')}（${realTeamAvgs[m.simRank - 2]?.avg.toFixed(2)}）`) : '选入选手后自动对比'}</div>
            </div>
            <div class="dr-kpi-card">
              <div class="dr-kpi-lbl">综合攻防与协同均值</div>
              <div class="dr-kpi-val mono" style="font-size:17px">${m.avgAdr.toFixed(1)} <small>ADR</small> · ${m.avgKast.toFixed(1)}% <small>KAST</small></div>
              <div class="dr-kpi-sub mono">T ${m.avgT.toFixed(2)} / CT ${m.avgCt.toFixed(2)} · 道具 ${m.avgUd.toFixed(1)}/r</div>
            </div>
          </div>

          <!-- 实时三维度战力评估（纸面数值 / 临场发挥 / 更衣室氛围） -->
          ${render3DPanelHtml(m.eval3d, {
            title: '阵容三维度战力评估（纸面数值 · 临场发挥 · 更衣室氛围）',
            showBreakdown: true,
            showRuleToggle: true,
            rankText: m.rank3d ? `代入 S3 综合三维 #${m.rank3d} / 13` : '',
          })}

          ${m.cnt ? `
            <div class="dr-role-bar">
              <span class="txt-sec" style="font-size:12.5px">位置构成：</span>
              ${Object.entries(m.roles).map(([lbl, c]) => `<span class="role-pill">${esc(lbl)} × ${c}</span>`).join('')}
              <span class="txt-muted" style="margin-left:auto;font-size:12px">首杀总净胜：${diffHtml(m.sumFk)}</span>
            </div>
          ` : ''}
        </div>
      </div>

      ${st.savedBuilds?.length ? `
        <div class="box" style="margin-top:10px">
          <div class="card-h"><h3>已保存方案对比（${st.savedBuilds.length}/6）</h3><span class="card-h-sub">本地浏览器保存 · 点击可快速载入或删除</span></div>
          <div class="card-b flush tbl-wrap">
            <table class="dt">
              <thead><tr><th>方案名称</th><th>5 人阵容</th><th class="num">总花费</th><th class="num">队均 Rating</th><th class="num">三维评分（纸/临/氛 · 综）</th><th class="num">操作</th></tr></thead>
              <tbody>
                ${st.savedBuilds.map((b, i) => {
                  const bPlayers = (b.slots || []).map(sl => (sl.playerId ? pool.byId.get(sl.playerId) : null)).filter(Boolean);
                  const bEval = evaluateRoster3D(bPlayers);
                  return `
                  <tr>
                    <td><strong>${esc(b.label)}</strong></td>
                    <td class="txt-sec" style="font-size:12.5px">${b.names.map(n => esc(n)).join(' · ')}</td>
                    <td class="num mono ${b.totalCost > 5000 ? 'txt-bad' : ''}">${fmtCoins(b.totalCost)}</td>
                    <td class="num">${ratingBadge(b.avgR)}<div class="txt-muted mono" style="font-size:11px">总 ${b.sumR.toFixed(2)}</div></td>
                    <td class="num">${render3DInlineHtml(bEval)}</td>
                    <td class="num">
                      <button type="button" class="btn sm" data-load-saved="${i}">载入</button>
                      <button type="button" class="btn sm" data-del-saved="${i}">删</button>
                    </td>
                  </tr>
                `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      ` : ''}

      <!-- 60 人最终版队员卡挑选池 -->
      <div class="box" style="margin-top:10px">
        <div class="card-h">
          <h3>60 人最终版队员卡挑选池（${poolRows.length}/60 · 点击加入阵容或查看高清卡）</h3>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <div class="seg" id="drPoolTierSeg">
              <button type="button" class="${filterTier === 'ALL' ? 'is-active' : ''}" data-ftier="ALL">全部 (60)</button>
              ${TIERS.map(t => `<button type="button" class="${filterTier === t ? 'is-active' : ''}" data-ftier="${t}">${t} 档</button>`).join('')}
            </div>
            <select id="drPoolSortSel" style="height:26px">
              <option value="rating" ${sortKey === 'rating' ? 'selected' : ''}>按 MEI Rating</option>
              <option value="adr" ${sortKey === 'adr' ? 'selected' : ''}>按 ADR</option>
              <option value="kast" ${sortKey === 'kast' ? 'selected' : ''}>按 KAST%</option>
              <option value="price" ${sortKey === 'price' ? 'selected' : ''}>按参考身价</option>
            </select>
            <input type="search" id="drPoolSearch" value="${esc(searchQ)}" placeholder="搜索选手 / 战队 / 性格 / 短评…" style="width:170px;height:26px" />
          </div>
        </div>
        <div class="card-b">
          <div class="pc-cards-grid">
            ${poolRows.map(p => {
              const inTeam = chosenIds.has(p.id);
              return renderFinalMiniCardHtml(p, getCardCfg(p.id), {
                showPrice: true,
                extraClass: inTeam ? 'is-in-roster' : '',
                dataAttr: `data-inspect-card="${esc(p.id)}"`,
                actionHtml: `
                  <button type="button" class="btn sm" data-inspect-card="${esc(p.id)}">🔍 卡面</button>
                  <button type="button" class="btn ${inTeam ? 'sm' : 'primary sm'}" data-add-player="${esc(p.id)}" ${inTeam ? 'disabled' : ''} style="flex:1;justify-content:center">${inTeam ? '✓ 已在阵容' : '＋ 加入阵容'}</button>
                `,
              });
            }).join('')}
          </div>
        </div>
      </div>
    `;

    // 绑定事件
    mount.querySelectorAll('#drBModeSeg button').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.bmode;
        if (nextMode !== st.mode) {
          st.mode = nextMode;
          if (nextMode === 'standard') {
            // 将已有选手归位到各自官方档位槽
            const nextSlots = TIERS.map(t => ({ tier: t, playerId: null, price: 0 }));
            for (const sl of st.slots) {
              const p = sl.playerId ? pool.byId.get(sl.playerId) : null;
              if (p) {
                const idx = TIERS.indexOf(p.tier);
                if (idx >= 0 && !nextSlots[idx].playerId) {
                  nextSlots[idx] = { tier: p.tier, playerId: p.id, price: (p.tier === 'A' || p.tier === 'D') ? 0 : sl.price };
                }
              }
            }
            st.slots = nextSlots;
          }
          render();
        }
      });
    });

    mount.querySelector('#drLoadRealSel')?.addEventListener('change', e => {
      const tid = e.target.value;
      if (!tid) return;
      st.mode = 'standard';
      st.slots = TIERS.map(t => {
        const p = pool.byTeamTier[tid]?.[t];
        return { tier: t, playerId: p?.id || null, price: p?.estPrice || 0 };
      });
      render();
    });

    mount.querySelector('#drOpt5000Btn')?.addEventListener('click', () => {
      const best = solveOptimal5000Roster(pool);
      if (!best) return;
      st.mode = 'standard';
      st.slots = TIERS.map(t => ({ tier: t, playerId: best[t].id, price: best[t].estPrice }));
      render();
    });

    mount.querySelector('#drMaxStarBtn')?.addEventListener('click', () => {
      st.mode = 'standard';
      st.slots = TIERS.map(t => {
        const top = pool.byTier[t].slice().sort((a, b) => b.rating - a.rating)[0];
        return { tier: t, playerId: top.id, price: top.estPrice };
      });
      render();
    });

    mount.querySelector('#drClearBuildBtn')?.addEventListener('click', () => {
      st.slots = TIERS.map(t => ({ tier: t, playerId: null, price: 0 }));
      render();
    });

    mount.querySelector('#drSaveBuildBtn')?.addEventListener('click', () => {
      const curM = computeRosterMetrics();
      if (curM.cnt < 5) return;
      const list = Array.isArray(st.savedBuilds) ? st.savedBuilds.slice() : [];
      list.unshift({
        label: `方案 #${list.length + 1} (${st.mode === 'standard' ? '标准五档' : '自由'})`,
        mode: st.mode,
        slots: st.slots.map(s => ({ ...s })),
        names: curM.players.map(p => p.displayName),
        totalCost: curM.totalCost,
        sumR: curM.sumR,
        avgR: curM.avgR,
      });
      st.savedBuilds = list.slice(0, 6);
      render();
    });

    mount.querySelectorAll('[data-rm-slot]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.rmSlot);
        st.slots[idx] = { tier: TIERS[idx], playerId: null, price: 0 };
        render();
      });
    });

    mount.querySelectorAll('[data-slot-price]').forEach(inp => {
      inp.addEventListener('change', () => {
        const idx = Number(inp.dataset.slotPrice);
        st.slots[idx].price = Math.max(0, Math.min(5000, Math.round(Number(inp.value) || 0)));
        render();
      });
    });

    mount.querySelectorAll('[data-focus-tier]').forEach(btn => {
      btn.addEventListener('click', () => { filterTier = btn.dataset.focusTier; render(); });
    });
    mount.querySelectorAll('#drPoolTierSeg button').forEach(btn => {
      btn.addEventListener('click', () => { filterTier = btn.dataset.ftier; render(); });
    });
    mount.querySelector('#drPoolSortSel')?.addEventListener('change', e => { sortKey = e.target.value; render(); });
    mount.querySelector('#drPoolSearch')?.addEventListener('input', e => {
      searchQ = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const nextInp = mount.querySelector('#drPoolSearch');
      if (nextInp) { nextInp.focus(); nextInp.setSelectionRange(pos, pos); }
    });
    mount.querySelectorAll('[data-add-player]').forEach(btn => {
      btn.addEventListener('click', () => addPlayerToRoster(btn.dataset.addPlayer));
    });
    mount.querySelectorAll('[data-load-saved]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = st.savedBuilds[Number(btn.dataset.loadSaved)];
        if (!item) return;
        st.mode = item.mode;
        st.slots = item.slots.map(s => ({ ...s }));
        render();
      });
    });
    mount.querySelectorAll('[data-del-saved]').forEach(btn => {
      btn.addEventListener('click', () => {
        st.savedBuilds.splice(Number(btn.dataset.delSaved), 1);
        render();
      });
    });

    bindInspectCardClicks(mount, pool);
  }

  render();
}

/* ============================================================================
 *  TAB 3: 真实选人结果复盘（12 队真实 5 档阵容矩阵 + 各档超值之王 + 结构对比）
 * ============================================================================ */

function renderRecapTab(mount, s3Db, pool) {
  let sortBy = 'official';
  let dimBoardSort = 'total';

  const teamRecaps = s3Db.teams.map(tm => {
    const byT = pool.recapByTeamTier[tm.id] || {};
    const ps = TIERS.map(t => byT[t]).filter(Boolean);
    const avgAll = ps.length ? ps.reduce((s, p) => s + p.rating, 0) / ps.length : 0;
    const avgSA = (byT.S && byT.A) ? (byT.S.rating + byT.A.rating) / 2 : 0;
    const avgBCD = (byT.B && byT.C && byT.D) ? (byT.B.rating + byT.C.rating + byT.D.rating) / 3 : 0;
    const avgTierRank = ps.length ? ps.reduce((s, p) => s + p.tierRank, 0) / ps.length : 6.5;
    const eval3d = evaluateRoster3D(ps);
    return { team: tm, byT, avgAll, avgSA, avgBCD, avgTierRank, eval3d };
  });

  const bestSA = teamRecaps.slice().sort((a, b) => b.avgSA - a.avgSA).slice(0, 3);
  const bestBCD = teamRecaps.slice().sort((a, b) => b.avgBCD - a.avgBCD).slice(0, 3);
  const breakouts = pool.recapAll.filter(p => p.crossTier).sort((a, b) => b.vsTierAvg - a.vsTierAvg);

  const by3dTotal = teamRecaps.slice().sort((a, b) => (b.eval3d.total - a.eval3d.total) || (b.eval3d.paper - a.eval3d.paper));
  const rank3dMap = new Map(by3dTotal.map((r, i) => [r.team.id, i + 1]));
  const top3dTotal = by3dTotal[0];
  const top3dPaper = teamRecaps.slice().sort((a, b) => (b.eval3d.paper - a.eval3d.paper) || (b.eval3d.total - a.eval3d.total))[0];
  const top3dClutch = teamRecaps.slice().sort((a, b) => (b.eval3d.clutch - a.eval3d.clutch) || (b.eval3d.total - a.eval3d.total))[0];
  const top3dLocker = teamRecaps.slice().sort((a, b) => (b.eval3d.locker - a.eval3d.locker) || (b.eval3d.total - a.eval3d.total))[0];

  function render() {
    const sorted = teamRecaps.slice().sort((a, b) => {
      if (sortBy === 'total3d') return (b.eval3d.total - a.eval3d.total) || (b.eval3d.paper - a.eval3d.paper);
      if (sortBy === 'paper') return (b.eval3d.paper - a.eval3d.paper) || (b.eval3d.total - a.eval3d.total);
      if (sortBy === 'clutch') return (b.eval3d.clutch - a.eval3d.clutch) || (b.eval3d.total - a.eval3d.total);
      if (sortBy === 'locker') return (b.eval3d.locker - a.eval3d.locker) || (b.eval3d.total - a.eval3d.total);
      if (sortBy === 'avgAll') return b.avgAll - a.avgAll;
      if (sortBy === 'avgSA') return b.avgSA - a.avgSA;
      if (sortBy === 'avgBCD') return b.avgBCD - a.avgBCD;
      if (sortBy === 'group') return a.team.slot.localeCompare(b.team.slot);
      return (b.team.wins - a.team.wins) || (b.team.rd - a.team.rd) || (b.avgAll - a.avgAll);
    });

    const sorted3dBoard = teamRecaps.slice().sort((a, b) => {
      if (dimBoardSort === 'paper') return (b.eval3d.paper - a.eval3d.paper) || (b.eval3d.total - a.eval3d.total);
      if (dimBoardSort === 'clutch') return (b.eval3d.clutch - a.eval3d.clutch) || (b.eval3d.total - a.eval3d.total);
      if (dimBoardSort === 'locker') return (b.eval3d.locker - a.eval3d.locker) || (b.eval3d.total - a.eval3d.total);
      return (b.eval3d.total - a.eval3d.total) || (b.eval3d.paper - a.eval3d.paper);
    });

    mount.innerHTML = `
      <!-- 五档实战之王 Top 3 -->
      <div class="box">
        <div class="card-h">
          <h3>各正式分档实战之王（TOP 3 · 基于 S3 正赛最新数据实时结算）</h3>
          <span class="card-h-sub">直观检验 12 位队长在 S / A / B / C / D 各档位的选人眼光</span>
        </div>
        <div class="card-b">
          <div class="dr-tier-kings">
            ${TIERS.map(t => {
              const top3 = pool.recapByTier[t].slice().sort((a, b) => (b.rating - a.rating) || (b.adr - a.adr)).slice(0, 3);
              const tAvg = pool.recapTierStats[t].avgRating;
              return `
                <div class="dr-king-col">
                  <div class="dr-king-h">
                    ${tierBadge(t)}
                    <span class="txt-muted mono" style="font-size:12px">档均 ${tAvg.toFixed(2)}</span>
                  </div>
                  ${top3.map((p, idx) => `
                    <a href="#/draft/cards" class="dr-king-row" data-inspect-card="${esc(p.id)}" title="${esc(cardTooltipText(p))}">
                      <span class="dr-king-pos">${rankHtml(idx + 1)}</span>
                      ${playerAvatar(p, 'xs', p.teamColor)}
                      <div style="flex:1;min-width:0">
                        <div class="dr-king-name">${esc(p.displayName)}</div>
                        <div class="txt-muted" style="font-size:11px">${esc(p.teamName)} · ${esc(p.captain)}</div>
                      </div>
                      ${ratingBadge(p.rating)}
                    </a>
                  `).join('')}
                </div>
              `;
            }).join('')}
          </div>
          ${breakouts.length ? `
            <div class="dr-breakout-strip">
              <span class="dr-hot-tag">跨档爆发 · 实战达到上一档均值</span>
              ${breakouts.map(p => `
                <a href="#/draft/cards" class="dr-breakout-chip" data-inspect-card="${esc(p.id)}" title="${esc(cardTooltipText(p))}">
                  ${tierBadge(p.tier, p.tier)} <strong>${esc(p.displayName)}</strong>
                  <span class="mono" style="color:var(--good)">${p.rating.toFixed(2)}</span>
                  <span class="txt-muted">(${esc(p.teamName)})</span>
                </a>
              `).join('')}
            </div>
          ` : ''}
        </div>
      </div>

      <!-- 12 支正赛战队真实 5 档成队矩阵 -->
      <div class="box" style="margin-top:10px">
        <div class="card-h">
          <h3>12 支正赛战队真实选人结果矩阵（附档位内实战排名 &amp; 三维评分）</h3>
          <div class="seg" id="drRecapSortSeg">
            <button type="button" class="${sortBy === 'official' ? 'is-active' : ''}" data-rcsort="official">按正赛战绩</button>
            <button type="button" class="${sortBy === 'total3d' ? 'is-active' : ''}" data-rcsort="total3d">按综合三维</button>
            <button type="button" class="${sortBy === 'paper' ? 'is-active' : ''}" data-rcsort="paper">按纸面数值</button>
            <button type="button" class="${sortBy === 'clutch' ? 'is-active' : ''}" data-rcsort="clutch">按临场发挥</button>
            <button type="button" class="${sortBy === 'locker' ? 'is-active' : ''}" data-rcsort="locker">按更衣室氛围</button>
            <button type="button" class="${sortBy === 'avgAll' ? 'is-active' : ''}" data-rcsort="avgAll">按队均 Rating</button>
            <button type="button" class="${sortBy === 'avgSA' ? 'is-active' : ''}" data-rcsort="avgSA">按 S+A 双核</button>
            <button type="button" class="${sortBy === 'avgBCD' ? 'is-active' : ''}" data-rcsort="avgBCD">按 B+C+D 拼图</button>
            <button type="button" class="${sortBy === 'group' ? 'is-active' : ''}" data-rcsort="group">按 A/B 分组</button>
          </div>
        </div>
        <div class="card-b flush tbl-wrap">
          <table class="dt dr-matrix-tbl">
            <thead>
              <tr>
                <th class="rank-cell">#</th>
                <th>战队 &amp; 队长</th>
                <th class="num">正赛战绩</th>
                <th>S 档（明拍）</th>
                <th>A 档（顺选）</th>
                <th>B 档（暗拍）</th>
                <th>C 档（暗拍）</th>
                <th>D 档（顺选）</th>
                <th class="num">队均 Rating</th>
                <th class="num">三维评分（纸/临/氛 · 综）</th>
              </tr>
            </thead>
            <tbody>
              ${sorted.map((r, i) => `
                <tr class="dr-matrix-main-row">
                  <td class="rank-cell">${rankHtml(i + 1)}</td>
                  <td>
                    <a href="#/team/${encodeURIComponent(r.team.id)}" style="font-weight:700;color:var(--text-strong)">${esc(r.team.name)}</a>
                    <div class="txt-muted" style="font-size:11.5px">${esc(r.team.group)}组 · 队长 ${esc(r.team.captain)}</div>
                  </td>
                  <td class="num mono">
                    <strong>${r.team.wins}-${r.team.losses}</strong>
                    <div style="font-size:11.5px">${diffHtml(r.team.rd)}</div>
                  </td>
                  ${TIERS.map(t => {
                    const p = r.byT[t];
                    const trCls = p.tierRank <= 3 ? 'is-top' : (p.tierRank >= 10 ? 'is-bot' : '');
                    return `
                      <td>
                        <a href="#/draft/cards" class="dr-cell-p" data-inspect-card="${esc(p.id)}" title="${esc(cardTooltipText(p))}">
                          <span class="dr-cell-name">${esc(p.officialName)}${p.isSub ? '<em class="dr-sub-badge">替</em>' : ''}</span>
                          <span class="dr-cell-sub mono">
                            <strong>${p.rating.toFixed(2)}</strong>
                            <span class="dr-trank ${trCls}">${t}#${p.tierRank}</span>
                          </span>
                        </a>
                      </td>
                    `;
                  }).join('')}
                  <td class="num">${ratingBadge(r.avgAll)}<div class="txt-muted mono" style="font-size:11px">下3 ${r.avgBCD.toFixed(2)}</div></td>
                  <td class="num">${render3DInlineHtml(r.eval3d)}</td>
                </tr>
                <tr class="dr-matrix-3d-row">
                  <td colspan="10">
                    ${render3DPanelHtml(r.eval3d, {
                      title: '阵容三维度战力评估（纸面数值 · 临场发挥 · 更衣室氛围）',
                      showBreakdown: true,
                      rankText: `S3 综合三维 #${rank3dMap.get(r.team.id)} / 12`,
                    })}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <div class="card-b" style="padding-top:8px;padding-bottom:8px;border-top:1px solid var(--border-light);font-size:12.5px;color:var(--text-muted)">
          注：<span class="dr-sub-badge" style="margin-right:4px">替</span>PLMM 原选人大会 B 档「炸毛南书」因不可抗力赛前退赛，由「蓝色短裙」临时替补出战正赛（<a href="#/news/article/roster-2026-12-17-nanshu-laseduanqun" class="inline-link">查看阵容变动公告 →</a>）。每格内 <code>S#1</code> 等标签表示该选手在本档 12 人中的正赛实战 MEI Rating 排名。
        </div>
      </div>

      <!-- 12 支正赛战队三维度战力评估专榜 -->
      <div class="box" style="margin-top:10px">
        <div class="card-h">
          <h3>12 支正赛战队三维度评估榜（纸面数值 · 临场发挥 · 更衣室氛围）</h3>
          <div class="seg" id="drDimBoardSortSeg">
            <button type="button" class="${dimBoardSort === 'total' ? 'is-active' : ''}" data-dsort="total">综合三维</button>
            <button type="button" class="${dimBoardSort === 'paper' ? 'is-active' : ''}" data-dsort="paper">纸面数值</button>
            <button type="button" class="${dimBoardSort === 'clutch' ? 'is-active' : ''}" data-dsort="clutch">临场发挥</button>
            <button type="button" class="${dimBoardSort === 'locker' ? 'is-active' : ''}" data-dsort="locker">更衣室氛围</button>
          </div>
        </div>
        <div class="card-b">
          <div class="dr-3d-hl-grid">
            <div class="dr-3d-hl-card">
              <div class="dr-3d-hl-lbl">🏆 综合三维榜首</div>
              <div class="dr-3d-hl-main">
                <a href="#/team/${encodeURIComponent(top3dTotal.team.id)}" class="inline-link"><strong>${esc(top3dTotal.team.name)}</strong></a>
                <span class="mono dr-3d-hl-num" style="color:${dimScoreColor(top3dTotal.eval3d.total)}">${top3dTotal.eval3d.total}</span>
              </div>
              <div class="txt-muted mono" style="font-size:11.5px">纸 ${top3dTotal.eval3d.paper} · 临 ${top3dTotal.eval3d.clutch} · 氛 ${top3dTotal.eval3d.locker}</div>
            </div>
            <div class="dr-3d-hl-card">
              <div class="dr-3d-hl-lbl">🎯 最强纸面数值</div>
              <div class="dr-3d-hl-main">
                <a href="#/team/${encodeURIComponent(top3dPaper.team.id)}" class="inline-link"><strong>${esc(top3dPaper.team.name)}</strong></a>
                <span class="mono dr-3d-hl-num" style="color:${dimScoreColor(top3dPaper.eval3d.paper)}">${top3dPaper.eval3d.paper}</span>
              </div>
              <div class="txt-muted mono" style="font-size:11.5px">队均 Rating ${top3dPaper.avgAll.toFixed(2)} · 特质 ${fmtSigned(top3dPaper.eval3d.dPaper)}</div>
            </div>
            <div class="dr-3d-hl-card">
              <div class="dr-3d-hl-lbl">🧠 最佳临场发挥</div>
              <div class="dr-3d-hl-main">
                <a href="#/team/${encodeURIComponent(top3dClutch.team.id)}" class="inline-link"><strong>${esc(top3dClutch.team.name)}</strong></a>
                <span class="mono dr-3d-hl-num" style="color:${dimScoreColor(top3dClutch.eval3d.clutch)}">${top3dClutch.eval3d.clutch}</span>
              </div>
              <div class="txt-muted mono" style="font-size:11.5px">基准 70 · 特质 ${fmtSigned(top3dClutch.eval3d.dClutch)}</div>
            </div>
            <div class="dr-3d-hl-card">
              <div class="dr-3d-hl-lbl">🤝 最佳更衣室氛围</div>
              <div class="dr-3d-hl-main">
                <a href="#/team/${encodeURIComponent(top3dLocker.team.id)}" class="inline-link"><strong>${esc(top3dLocker.team.name)}</strong></a>
                <span class="mono dr-3d-hl-num" style="color:${dimScoreColor(top3dLocker.eval3d.locker)}">${top3dLocker.eval3d.locker}</span>
              </div>
              <div class="txt-muted mono" style="font-size:11.5px">基准 72 · 特质 ${fmtSigned(top3dLocker.eval3d.dLocker)}</div>
            </div>
          </div>

          <div class="tbl-wrap" style="margin-top:10px">
            <table class="dt dr-3d-board-tbl">
              <thead>
                <tr>
                  <th class="rank-cell">#</th>
                  <th>战队 / 正赛战绩</th>
                  <th>纸面数值</th>
                  <th>临场发挥</th>
                  <th>更衣室氛围</th>
                  <th class="num">综合评分</th>
                  <th>核心影响特质（悬停查看归属选手）</th>
                </tr>
              </thead>
              <tbody>
                ${sorted3dBoard.map((r, i) => {
                  const ev = r.eval3d;
                  const topTraits = ev.traits.slice(0, 5);
                  const moreCnt = Math.max(0, ev.traits.length - topTraits.length);
                  const barCell = (val, delta) => `
                    <div class="dr-3d-cell-bar">
                      <div class="dr-3d-cell-bar-top mono">
                        <strong style="color:${dimScoreColor(val)}">${val}</strong>
                        <span class="txt-muted">${fmtSigned(delta)}</span>
                      </div>
                      <div class="dr-3d-bar"><div class="dr-3d-bar-fill" style="width:${val}%;background:${dimScoreColor(val)}"></div></div>
                    </div>
                  `;
                  return `
                    <tr>
                      <td class="rank-cell">${rankHtml(i + 1)}</td>
                      <td>
                        <a href="#/team/${encodeURIComponent(r.team.id)}" style="font-weight:700;color:var(--text-strong)">${esc(r.team.name)}</a>
                        <div class="txt-muted mono" style="font-size:11.5px">${esc(r.team.captain)} · ${r.team.wins}-${r.team.losses}</div>
                      </td>
                      <td>${barCell(ev.paper, ev.dPaper)}</td>
                      <td>${barCell(ev.clutch, ev.dClutch)}</td>
                      <td>${barCell(ev.locker, ev.dLocker)}</td>
                      <td class="num">
                        <span class="dr-3d-tot-pill is-lg mono" style="--d-c:${dimScoreColor(ev.total)}">${ev.total} <em>${ev.grade}</em></span>
                      </td>
                      <td>
                        <div class="dr-3d-traits is-tight">
                          ${topTraits.map(t => {
                            const delta = traitDeltaLabel(t.dp, t.dc, t.dl);
                            const tip = `${t.meta.label}（${t.players.join('、')}）\n${t.meta.desc}\n合计影响：${delta || '无变动'}`;
                            return `<span class="dr-3d-tr-chip ${t.meta.group === 'risk' ? 'is-risk' : ''}" style="--tr-c:${t.meta.color};--tr-bg:${t.meta.bg};--tr-bd:${t.meta.bd}" title="${esc(tip)}"><strong>${esc(t.meta.label)}${t.count > 1 ? `×${t.count}` : ''}</strong>${delta ? `<em class="mono">${esc(delta)}</em>` : ''}</span>`;
                          }).join('')}
                          ${moreCnt > 0 ? `<span class="pc-trait-more" title="${esc(ev.traits.slice(5).map(t => `${t.meta.label}${t.count > 1 ? '×' + t.count : ''}(${t.players.join('、')})`).join(' / '))}">+${moreCnt}</span>` : ''}
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>

          <div style="margin-top:10px">${render3DRulesTableHtml()}</div>
        </div>
      </div>

      <!-- 纸面结构复盘：五档实力阶梯 + 最强双核 / 最强中下档 -->
      <div class="grid-2" style="margin-top:10px">
        <div class="box">
          <div class="card-h"><h3>官方五档实力阶梯验证</h3><span class="card-h-sub">各档 12 人正赛均值 vs 区间</span></div>
          <div class="card-b">
            ${TIERS.map(t => {
              const s = pool.recapTierStats[t];
              const pct = Math.min(100, Math.max(10, (s.avgRating / 2.0) * 100));
              return `
                <div style="margin-bottom:10px">
                  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:3px;font-size:13px">
                    <span>${tierBadge(t)} <span class="txt-sec" style="margin-left:4px">${STAGE_MAP[t].modeLabel}</span></span>
                    <span class="mono"><strong>均值 ${s.avgRating.toFixed(2)}</strong> <span class="txt-muted">（${s.minRating.toFixed(2)} – ${s.maxRating.toFixed(2)} · 均 ADR ${s.avgAdr.toFixed(1)}）</span></span>
                  </div>
                  <div class="bar-track" style="height:8px"><div class="bar-fill" style="width:${pct.toFixed(1)}%;background:${TIER_META[t].color}"></div></div>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <div class="box">
          <div class="card-h"><h3>选人结构之最：双核火力 vs 中下档厚度</h3><span class="card-h-sub">两种建队思路对比</span></div>
          <div class="card-b">
            <div class="dr-insight-blk">
              <div class="dr-insight-h">最强 S + A 双核（TOP 3）</div>
              ${bestSA.map((r, i) => `
                <div class="dr-insight-row">
                  <span>${rankHtml(i + 1)} <a href="#/team/${encodeURIComponent(r.team.id)}" class="inline-link"><strong>${esc(r.team.name)}</strong></a> <span class="txt-muted">(${esc(r.byT.S.displayName)} + ${esc(r.byT.A.displayName)})</span></span>
                  <span class="mono"><strong>${r.avgSA.toFixed(2)}</strong></span>
                </div>
              `).join('')}
            </div>
            <div class="dr-insight-blk" style="margin-top:12px">
              <div class="dr-insight-h">最强 B + C + D 下半区拼图（TOP 3）</div>
              ${bestBCD.map((r, i) => `
                <div class="dr-insight-row">
                  <span>${rankHtml(i + 1)} <a href="#/team/${encodeURIComponent(r.team.id)}" class="inline-link"><strong>${esc(r.team.name)}</strong></a> <span class="txt-muted">(${esc(r.byT.B.officialName)} / ${esc(r.byT.C.officialName)} / ${esc(r.byT.D.officialName)})</span></span>
                  <span class="mono"><strong>${r.avgBCD.toFixed(2)}</strong></span>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    mount.querySelectorAll('#drRecapSortSeg button').forEach(btn => {
      btn.addEventListener('click', () => { sortBy = btn.dataset.rcsort; render(); });
    });
    mount.querySelectorAll('#drDimBoardSortSeg button').forEach(btn => {
      btn.addEventListener('click', () => { dimBoardSort = btn.dataset.dsort; render(); });
    });

    bindInspectCardClicks(mount, pool);
  }

  render();
}

/* ============================================================================
 *  TAB 4: 队长与 60 人正式分档总览（完全对应 12 队长 + S/A/B/C/D 五列分档墙 + 规则）
 * ============================================================================ */

function renderTiersTab(mount, s3Db, pool) {
  let sortMode = 'official'; // 'official' | 'rating'
  let onlyBreakout = false;
  let searchQ = '';

  function render() {
    const q = searchQ.trim().toLowerCase();
    const teamsOrdered = s3Db.teams.slice().sort((a, b) => a.slot.localeCompare(b.slot));

    mount.innerHTML = `
      <!-- 12 位正赛队长 & 教练名录 -->
      <div class="box">
        <div class="card-h">
          <h3>2026 鱼姚妹JOR S3 · 12 位正赛战队队长</h3>
          <span class="card-h-sub">每队初始预算 5,000 币 · 点击任一队长可直接进入模拟选人</span>
        </div>
        <div class="card-b">
          <div class="dr-captains-wall">
            ${teamsOrdered.map(tm => {
              const sP = pool.byTeamTier[tm.id]?.S;
              return `
                <div class="dr-cap-tile">
                  <div class="dr-cap-tile-h">
                    <span class="dr-cap-tile-who">${esc(tm.captain)}</span>
                    <span class="dr-grp-tag">${esc(tm.slot)}</span>
                  </div>
                  <div class="dr-cap-tile-team">
                    <a href="#/team/${encodeURIComponent(tm.id)}" class="inline-link"><strong>${esc(tm.name)}</strong></a>
                    <span class="txt-muted">· 教练 ${esc(tm.coach)}</span>
                  </div>
                  <div class="dr-cap-tile-ft">
                    <span class="txt-sec" style="font-size:12px">S 档：${esc(sP?.displayName || '—')}</span>
                    <a href="#/draft/simulator?captain=${encodeURIComponent(tm.id)}" class="dr-cap-go">选TA模拟 →</a>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>

      <!-- 60 人正式五档墙（5 列 × 12 人） -->
      <div class="box" style="margin-top:10px">
        <div class="card-h">
          <h3>选手正式分档总览（60 人 · S / A / B / C / D 五档）</h3>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <div class="seg" id="drTierSortSeg">
              <button type="button" class="${sortMode === 'official' ? 'is-active' : ''}" data-tsort="official">官方原序</button>
              <button type="button" class="${sortMode === 'rating' ? 'is-active' : ''}" data-tsort="rating">按实战 Rating</button>
            </div>
            <label class="dr-chk-lbl"><input type="checkbox" id="drBreakoutChk" ${onlyBreakout ? 'checked' : ''} /> 仅高亮跨档爆发</label>
            <input type="search" id="drTierSearch" value="${esc(searchQ)}" placeholder="搜索选手 / 战队 / 性格 / 短评…" style="width:170px;height:26px" />
          </div>
        </div>
        <div class="card-b">
          <div class="dr-five-cols">
            ${TIERS.map(t => {
              const st = STAGE_MAP[t];
              const list = pool.byTier[t].slice().sort((a, b) =>
                sortMode === 'rating' ? ((b.rating - a.rating) || (b.adr - a.adr)) : (a.order - b.order)
              );
              return `
                <div class="dr-tier-col is-${t.toLowerCase()}" style="--t-c:${TIER_META[t].color}">
                  <div class="dr-tier-col-h">
                    <strong>${TIER_META[t].label}</strong>
                    <span class="txt-muted" style="font-size:11.5px">${TIER_META[t].mode}</span>
                    <span class="mono txt-sec" style="margin-left:auto;font-size:12px">12</span>
                  </div>
                  <div class="dr-tier-col-list">
                    ${list.map(p => {
                      const cfg = getCardCfg(p.id);
                      const traitText = cfg.traits.map(id => PLAYER_TRAIT_MAP[id]?.label || '').join(' ');
                      const matched = !q
                        || p.officialName.toLowerCase().includes(q)
                        || p.displayName.toLowerCase().includes(q)
                        || p.gameName.toLowerCase().includes(q)
                        || p.teamName.toLowerCase().includes(q)
                        || p.captain.toLowerCase().includes(q)
                        || traitText.toLowerCase().includes(q)
                        || cfg.note.toLowerCase().includes(q);
                      const dimCls = (!matched || (onlyBreakout && !p.crossTier)) ? 'is-dim' : '';
                      return `
                        <a href="#/draft/cards" class="dr-tier-player ${dimCls} ${p.crossTier ? 'is-breakout' : ''}" data-inspect-card="${esc(p.id)}" title="${esc(cardTooltipText(p))}">
                          ${playerAvatar(p, 'xs', p.teamColor)}
                          <div class="dr-tp-mid">
                            <div class="dr-tp-name">${esc(p.officialName)}${p.withdrawnS3 ? '<span class="dr-sub-badge" title="S3赛前退赛 · 数据参考2026 S2">S2参</span>' : ''}</div>
                            <div class="dr-tp-sub">${esc(p.teamName)}${p.withdrawnS3 ? ' · 赛前退赛' : ''}</div>
                            ${cfg.traits.length ? `<div class="dr-tp-traits">${renderTraitPillsHtml(cfg.traits, { compact: true, max: 2 })}</div>` : ''}
                            ${cfg.note ? `<div class="dr-tp-note">“${esc(cfg.note)}”</div>` : ''}
                          </div>
                          <span class="dr-tp-rt mono ${p.rating >= 1.15 ? 'txt-good' : (p.rating <= 0.85 ? 'txt-bad' : 'txt-sec')}">${p.rating.toFixed(2)}</span>
                        </a>
                      `;
                    }).join('')}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>

      <!-- 完整选人规则卡 -->
      <div class="box" style="margin-top:10px">
        <div class="card-h">
          <h3>2026 鱼姚妹JOR S3 官方选人规则详解</h3>
          <span class="card-h-sub">每队 5,000 币 · 明拍 + 暗拍 + 余额顺选五阶段</span>
        </div>
        <div class="card-b">
          <div class="dr-rule-stages">
            ${DRAFT_S3_RULES.stages.map((st, idx) => `
              <div class="dr-stage-card">
                <div class="dr-stage-card-h">
                  <span class="dr-stage-step">阶段 ${idx + 1}</span>
                  ${tierBadge(st.tier, st.modeLabel)}
                  <span class="mono txt-strong" style="margin-left:auto;font-size:12.5px">${esc(st.summary)}</span>
                </div>
                <p class="dr-stage-desc">${esc(st.desc)}</p>
              </div>
            `).join('')}
          </div>
          <ul class="dr-rule-notes" style="margin-top:10px">
            ${DRAFT_S3_RULES.highlights.map(h => `<li>${esc(h)}</li>`).join('')}
          </ul>
        </div>
      </div>
    `;

    mount.querySelectorAll('#drTierSortSeg button').forEach(btn => {
      btn.addEventListener('click', () => { sortMode = btn.dataset.tsort; render(); });
    });
    mount.querySelector('#drBreakoutChk')?.addEventListener('change', e => {
      onlyBreakout = e.target.checked;
      render();
    });
    mount.querySelector('#drTierSearch')?.addEventListener('input', e => {
      searchQ = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const nextInp = mount.querySelector('#drTierSearch');
      if (nextInp) { nextInp.focus(); nextInp.setSelectionRange(pos, pos); }
    });

    bindInspectCardClicks(mount, pool);
  }

  render();
}

/* ============================================================================
 *  WHOLE-HUB PASSWORD LOCK GATE: 整个「模拟选人」大板块严格访问加密（永不记忆免密）
 * ============================================================================ */

let draftUnlockedCards = null; // 仅驻留内存；站内切换其他板块保持解锁，刷新/关闭页面或手动点击锁定时立即清空
let activeDraftCtx = null;
let draftGuardsBound = false;

function isDraftHash() {
  return /^#\/draft(\/|$|\?)/.test(location.hash || '');
}

function lockDraftHub({ rerender = false } = {}) {
  draftUnlockedCards = null;
  closeFinalPlayerCardModal();
  purgeCardsLegacyStorage();
  if (rerender && activeDraftCtx && activeDraftCtx.root?.isConnected && isDraftHash()) {
    renderDraftLockGate(activeDraftCtx.root, activeDraftCtx.db, activeDraftCtx.subTab);
  }
}

function ensureDraftGuards() {
  if (draftGuardsBound || typeof window === 'undefined' || typeof document === 'undefined') return;
  draftGuardsBound = true;
  // 站内切往其他板块时仅关闭弹窗，不清空解锁态（返回模拟选人无需重新输入密码）
  window.addEventListener('hashchange', () => {
    if (!isDraftHash()) {
      activeDraftCtx = null;
      closeFinalPlayerCardModal();
    }
  });
  window.addEventListener('pagehide', () => {
    activeDraftCtx = null;
    lockDraftHub({ rerender: false });
  });
}

function renderDraftLockGate(root, db, subTab) {
  root.innerHTML = `
    <div class="pc-lock-wrap">
      <div class="box pc-lock-card" id="drLockCard">
        <div class="pc-lock-icon" aria-hidden="true">🔐</div>
        <h2 class="pc-lock-title">模拟选人中心 · 手机动态密码验证</h2>
        <p class="pc-lock-desc">
          联系作者输入6位动态密码解锁
        </p>
        <form class="pc-lock-form" id="drLockForm" autocomplete="off">
          <div class="pc-lock-input-row">
            <input
              type="text"
              id="drLockInput"
              class="pc-lock-input mono"
              inputmode="numeric"
              autocomplete="one-time-code"
              placeholder="请输入 6 位动态密码…"
              maxlength="24"
              required
            />
            <button type="button" class="btn sm pc-lock-eye" id="drLockEyeBtn" title="隐藏 / 显示输入" aria-label="隐藏或显示输入">🙈</button>
          </div>
          <div class="pc-lock-err" id="drLockErr" role="alert" aria-live="polite"></div>
          <button type="submit" class="btn primary pc-lock-submit" id="drLockSubmitBtn">🔓 验证动态密码并进入模拟选人</button>
        </form>
        <div class="pc-lock-foot">
          <span class="txt-muted">云端动态口令校验 · 站内切换板块保持解锁 · 刷新或关闭页面自动上锁</span>
          <a href="#/" class="inline-link">← 返回赛事首页</a>
        </div>
      </div>
    </div>
  `;

  const form = root.querySelector('#drLockForm');
  const inp = root.querySelector('#drLockInput');
  const errEl = root.querySelector('#drLockErr');
  const cardEl = root.querySelector('#drLockCard');
  const eyeBtn = root.querySelector('#drLockEyeBtn');
  const submitBtn = root.querySelector('#drLockSubmitBtn');
  let submitting = false;

  if (inp) setTimeout(() => inp.focus(), 30);

  eyeBtn?.addEventListener('click', () => {
    if (!inp) return;
    const mask = inp.type !== 'password';
    inp.type = mask ? 'password' : 'text';
    eyeBtn.textContent = mask ? '👁' : '🙈';
    inp.focus();
  });

  inp?.addEventListener('input', () => {
    if (errEl) errEl.textContent = '';
  });

  form?.addEventListener('submit', async e => {
    e.preventDefault();
    if (submitting) return;
    const val = inp ? inp.value.trim() : '';
    if (!val) {
      if (errEl) errEl.textContent = '请输入 6 位手机动态密码';
      inp?.focus();
      return;
    }
    submitting = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = '⏳ 云端校验中…';
    }
    const res = await unlockCardsWithDynamicCode(val);
    submitting = false;
    if (res.ok && res.cards) {
      draftUnlockedCards = res.cards;
      renderDraftHub(root, db, subTab);
    } else {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = '🔓 验证动态密码并进入模拟选人';
      }
      if (errEl) errEl.textContent = res.error || '动态密码错误或已过期，请重新输入';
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

/* ============================================================================
 *  MAIN ENTRYPOINT: renderDraftHub(root, db, subTab)
 * ============================================================================ */

export async function renderDraftHub(root, db, subTab = 'simulator') {
  ensureDraftGuards();
  purgeCardsLegacyStorage();

  const active = ['simulator', 'builder', 'recap', 'tiers', 'cards'].includes(subTab) ? subTab : 'simulator';
  activeDraftCtx = { root, db, subTab: active };

  // 未通过本次密码验证时，整个「模拟选人」界面完全上锁，不渲染任何内部板块
  if (!draftUnlockedCards) {
    renderDraftLockGate(root, db, active);
    return;
  }

  const s3Db = db.seasonId === '2026-s3' ? db : await loadCore('2026-s3');
  if (!draftUnlockedCards || !isDraftHash()) {
    if (isDraftHash()) renderDraftLockGate(root, db, active);
    return;
  }
  const pool = buildDraftPool(s3Db);

  // 支持从队长墙直接跳转 #/draft/simulator?captain=xxx
  let initialCaptainId = null;
  try {
    const qIdx = (location.hash || '').indexOf('?');
    if (qIdx >= 0) {
      const sp = new URLSearchParams(location.hash.slice(qIdx + 1));
      initialCaptainId = sp.get('captain');
    }
  } catch { /* ignore */ }

  root.innerHTML = `
    <div class="dr-hub">
      <div class="dr-header-bar">
        <div>
          <h1 class="dr-page-title">鱼姚妹JOR S3 · 模拟选人中心</h1>
          <div class="txt-muted" style="font-size:12.5px">12 位队长 · 60 人正式五档 · 5,000 币明拍 / 暗拍 / 免费顺选全流程模拟（实时关联 S3 正赛 ${s3Db.overview.summary.parsed_matches} 场实测数据）</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          ${db.seasonId !== '2026-s3' ? '<span class="dr-s3-note">当前展示 2026 鱼姚妹JOR S3 选人数据</span>' : ''}
          <button type="button" class="btn sm" id="drLockNowBtn" title="立即锁定模拟选人中心，再次进入需重新输入密码">🔒 立即锁定</button>
        </div>
      </div>
      ${renderSubnav(active)}
      ${renderRuleStrip()}
      <div id="draftMount"></div>
    </div>
  `;

  root.querySelector('#drLockNowBtn')?.addEventListener('click', () => {
    lockDraftHub({ rerender: true });
  });

  // 规则折叠条交互
  const toggleBtn = root.querySelector('#drToggleRulesBtn');
  const drawer = root.querySelector('#drRuleDrawer');
  toggleBtn?.addEventListener('click', () => {
    rulesExpanded = !rulesExpanded;
    if (drawer) drawer.hidden = !rulesExpanded;
    toggleBtn.textContent = rulesExpanded ? '收起规则 ▴' : '选人规则 ▾';
  });

  const mount = root.querySelector('#draftMount');
  if (active === 'builder') {
    renderBuilderTab(mount, s3Db, pool);
  } else if (active === 'recap') {
    renderRecapTab(mount, s3Db, pool);
  } else if (active === 'tiers') {
    renderTiersTab(mount, s3Db, pool);
  } else if (active === 'cards') {
    renderPlayerCardsTab(mount, s3Db, pool, {
      unlockedConfigs: draftUnlockedCards,
      onLockNow: () => lockDraftHub({ rerender: true }),
    });
  } else {
    renderSimulatorTab(mount, s3Db, pool, initialCaptainId);
  }
}
