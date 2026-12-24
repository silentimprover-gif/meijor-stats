/**
 * matchDetail.js — 完全对齐图三 + 图四的 HLTV 已完赛详情页 (#/match/:id)
 * 图三：左侧 Maps（1-7 步 Ban/Pick Veto + 地图视觉条）+ 右侧 Information & Rewatch（含真实 Demo 下载）
 * 图四：Match stats 经典 5 列（K-D | Swing | ADR | KAST | MEI Rating）+ Side (Both/T/CT) + Detailed stats 切换
 */
import { loadMatch, esc, ratingBadge, diffHtml, swingHtml, resolveDemoAction, rankHtml } from '../store.js';
import { teamChip, playerAvatar } from '../components/badges.js';
import { renderRoundTimeline, bindRoundTimeline } from '../components/roundTimeline.js';
import { renderHighlightsSection, bindHighlightsSection } from '../components/highlightPlayer.js';

function msRatingHtml(r) {
  const v = Number(r || 0);
  const cls = v >= 1.10 ? 'hi' : (v <= 0.94 ? 'lo' : 'mid');
  return `<span class="ms-rating-num ${cls} mono">${v.toFixed(2)}</span>`;
}

function renderVetoLines(match, teamA, teamB, tourn) {
  // If official 1-7 veto sequence exists in config/tournament.json, render verbatim
  if (Array.isArray(match.veto) && match.veto.length) {
    return match.veto.map((line, i) => {
      const isPick = /picked|left over|选图|决胜图/i.test(line);
      return `<div class="veto-line ${isPick ? 'is-picked' : ''}"><span class="veto-step-num">${i + 1}.</span><span>${esc(line)}</span></div>`;
    }).join('');
  }

  // Fallback structured 7-map BO1 veto layout (clearly marking unrecorded ban order vs confirmed played map)
  const pool = tourn.map_pool || [];
  const otherMaps = pool.filter(c => c !== match.map).map(c => tourn.map_labels[c] || c);
  const nameA = teamA?.name || 'Team A';
  const nameB = teamB?.name || 'Team B';
  const lines = otherMaps.map((mp, idx) => ({
    step: idx + 1,
    text: `${idx % 2 === 0 ? nameA : nameB} / 对手 禁用 ${mp}（Ban 顺序待补充）`,
    picked: false,
  }));
  lines.push({
    step: lines.length + 1,
    text: `${match.map_name} (${match.map_name_zh}) was left over · 本场决胜图`,
    picked: true,
  });

  return lines.map(l => `
    <div class="veto-line ${l.picked ? 'is-picked' : ''}">
      <span class="veto-step-num">${l.step}.</span>
      <span>${esc(l.text)}</span>
    </div>
  `).join('') + `<div class="txt-muted" style="font-size:12px;margin-top:6px;padding-top:5px;border-top:1px solid var(--border-light)">提示：Demo 录像不含赛前 BP 日志，可在 <code>tournament.json → vetos.${esc(match.id)}</code> 填入官方 1–7 步精确 Ban/Pick 记录。</div>`;
}

function renderFig4Scoreboard(team, rows, coachName, sideMode, detailed) {
  const proj = p => {
    if (sideMode === 'T' || sideMode === 'CT') {
      const s = p.sides?.[sideMode] || {};
      return {
        ...p,
        kills: s.kills ?? 0,
        deaths: s.deaths ?? 0,
        diff: s.diff ?? 0,
        adr: s.adr ?? 0,
        kast: s.kast ?? 0,
        swing: s.swing ?? 0,
        rating: s.rating ?? 0,
        opening_kills: s.ok ?? 0,
        opening_deaths: s.od ?? 0,
      };
    }
    return p;
  };

  const displayRows = rows.map(proj).sort((a, b) => (b.rating - a.rating) || (b.kills - a.kills));

  if (!detailed) {
    // Exact 图四 5-column HLTV Match stats table: Team | K-D | Swing | ADR | KAST | MEI Rating
    return `
      <table class="ms-tbl" style="margin-bottom:8px">
        <thead>
          <tr>
            <th class="rank-col">#</th>
            <th class="player-col">
              <a href="#/team/${encodeURIComponent(team?.id || '')}">${esc(team?.name || 'Team')}</a>
              <span class="txt-muted" style="font-size:12.5px;font-weight:500;margin-left:8px">教练：${esc(coachName || '—')}</span>
            </th>
            <th style="width:92px">K-D</th>
            <th style="width:96px" title="每回合胜率贡献均值 (Round Swing)">Swing</th>
            <th style="width:86px">ADR</th>
            <th style="width:86px">KAST</th>
            <th style="width:92px">MEI Rating<div style="font-size:10.5px;font-weight:500;color:var(--text-muted)">3.0</div></th>
          </tr>
        </thead>
        <tbody>
          ${displayRows.map((p, i) => `
            <tr>
              <td class="rank-col">${rankHtml(i + 1)}</td>
              <td class="player-col"><a href="#/player/${encodeURIComponent(p.id)}" class="player-inline">${playerAvatar(p, 'xs', team?.color)}<strong>${esc(p.name)}</strong></a></td>
              <td class="mono">${p.kills}-${p.deaths}</td>
              <td>${swingHtml(p.swing)}</td>
              <td class="mono">${Number(p.adr).toFixed(1)}</td>
              <td class="mono">${Number(p.kast).toFixed(1)}%</td>
              <td>${msRatingHtml(p.rating)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }

  // Detailed stats expanded table (Duels + Utility + KAST + Swing + Rating)
  return `
    <div class="tbl-wrap" style="margin-bottom:8px">
      <table class="ms-tbl">
        <thead>
          <tr>
            <th class="rank-col">#</th>
            <th class="player-col"><a href="#/team/${encodeURIComponent(team?.id || '')}">${esc(team?.name || 'Team')}</a></th>
            <th>K-D</th>
            <th>+/-</th>
            <th>Swing</th>
            <th>ADR</th>
            <th>KAST</th>
            <th>HS%</th>
            <th>FK-FD</th>
            <th>补枪</th>
            <th>闪助</th>
            <th>道具/r</th>
            <th>残局</th>
            <th>MEI Rating</th>
          </tr>
        </thead>
        <tbody>
          ${displayRows.map((p, i) => `
            <tr>
              <td class="rank-col">${rankHtml(i + 1)}</td>
              <td class="player-col"><a href="#/player/${encodeURIComponent(p.id)}" class="player-inline">${playerAvatar(p, 'xs', team?.color)}<strong>${esc(p.name)}</strong></a></td>
              <td class="mono">${p.kills}-${p.deaths}</td>
              <td>${diffHtml(p.kills - p.deaths)}</td>
              <td>${swingHtml(p.swing)}</td>
              <td class="mono">${Number(p.adr).toFixed(1)}</td>
              <td class="mono">${Number(p.kast).toFixed(1)}%</td>
              <td class="mono txt-sec">${p.hs_pct.toFixed(0)}%</td>
              <td class="mono">${p.opening_kills}-${p.opening_deaths}</td>
              <td class="mono">${p.trade_kills}</td>
              <td class="mono txt-ct">${p.flash_assists}</td>
              <td class="mono">${p.ud_per_round.toFixed(1)}</td>
              <td class="mono ${p.clutches_won > 0 ? 'txt-good' : 'txt-muted'}">${p.clutches_won}/${p.clutches_att}</td>
              <td>${msRatingHtml(p.rating)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderKillMatrix(teamA, teamB, rowsA, rowsB, km) {
  return `
    <div class="box">
      <div class="card-h">
        <h3>5v5 对位击杀矩阵</h3>
        <span class="card-h-sub">左队 : 上队（绿优 / 红劣）</span>
      </div>
      <div class="card-b flush tbl-wrap">
        <table class="km">
          <thead>
            <tr>
              <th style="text-align:left;padding-left:8px">${esc(teamA?.name || 'A')} \\ ${esc(teamB?.name || 'B')}</th>
              ${rowsB.map(pb => `<th><a href="#/player/${encodeURIComponent(pb.id)}">${esc(pb.name)}</a></th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${rowsA.map(pa => `
              <tr>
                <td class="km-row-h"><a href="#/player/${encodeURIComponent(pa.id)}">${esc(pa.name)}</a></td>
                ${rowsB.map(pb => {
                  const [ab, ba] = km?.[pa.id]?.[pb.id] || [0, 0];
                  const cls = ab > ba ? 'km-win' : (ab < ba ? 'km-lose' : 'km-even');
                  return `<td class="${cls}">${ab}:${ba}</td>`;
                }).join('')}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderTacticalSummary(match, teamA, teamB) {
  const ta = match.tactics[match.team_a_id];
  const tb = match.tactics[match.team_b_id];
  const fmt = (w, r) => r > 0 ? `${w}/${r} (${Math.round(w / r * 100)}%)` : '—';

  const metrics = [
    ['手枪局胜率', fmt(ta.pistol_w, ta.pistol_r), fmt(tb.pistol_w, tb.pistol_r)],
    ['T 方总胜率', fmt(ta.t_w, ta.t_r), fmt(tb.t_w, tb.t_r)],
    ['CT 方总胜率', fmt(ta.ct_w, ta.ct_r), fmt(tb.ct_w, tb.ct_r)],
    ['T 默认开局', fmt(ta.t_def_w, ta.t_def_r), fmt(tb.t_def_w, tb.t_def_r)],
    ['T 既定战术', fmt(ta.t_set_w, ta.t_set_r), fmt(tb.t_set_w, tb.t_set_r)],
    ['T 半起 / Eco', fmt(ta.t_frc_w, ta.t_frc_r), fmt(tb.t_frc_w, tb.t_frc_r)],
    ['CT 默认防守', fmt(ta.ct_def_w, ta.ct_def_r), fmt(tb.ct_def_w, tb.ct_def_r)],
    ['CT 既定反推/赌点', fmt(ta.ct_set_w, ta.ct_set_r), fmt(tb.ct_set_w, tb.ct_set_r)],
    ['CT 半起 / 强起', fmt(ta.ct_frc_w, ta.ct_frc_r), fmt(tb.ct_frc_w, tb.ct_frc_r)],
    ['A / B 守包', `${ta.plant_a_w}/${ta.plant_a} · ${ta.plant_b_w}/${ta.plant_b}`, `${tb.plant_a_w}/${tb.plant_a} · ${tb.plant_b_w}/${tb.plant_b}`],
    ['CT 回防成功率', fmt(ta.retake_w, ta.retake_att), fmt(tb.retake_w, tb.retake_att)],
    ['道具总伤 T/CT', `${ta.t_ud} / ${ta.ct_ud}`, `${tb.t_ud} / ${tb.ct_ud}`],
  ];

  return `
    <div class="box">
      <div class="card-h">
        <h3>战术分析</h3>
        <span class="card-h-sub">16s/22s 阵型与道具自动分类</span>
      </div>
      <div class="card-b flush tbl-wrap">
        <table class="dt">
          <thead>
            <tr>
              <th style="width:40%">维度</th>
              <th class="num" style="width:30%">${esc(teamA?.name || 'A')}</th>
              <th class="num" style="width:30%">${esc(teamB?.name || 'B')}</th>
            </tr>
          </thead>
          <tbody>
            ${metrics.map(([lbl, va, vb]) => `
              <tr>
                <td class="txt-sec">${esc(lbl)}</td>
                <td class="num mono">${esc(va)}</td>
                <td class="num mono">${esc(vb)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

const ICO_STAR = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>`;
const ICO_CROWN = `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M3 18h18v2H3v-2zm0-2L2 7l5.5 4L12 4l4.5 7L22 7l-1 9H3z"/></svg>`;

function computeTeamOverallRanks(teams) {
  const sorted = (teams || []).slice().sort((a, b) =>
    (b.pts - a.pts) || (b.rd - a.rd) || (b.avg_rating - a.avg_rating)
  );
  const rankMap = new Map();
  sorted.forEach((t, idx) => rankMap.set(t.id, idx + 1));
  return rankMap;
}

function renderFig1LineupCard(team, rows, coachName, overallRank) {
  const sortedRows = rows.slice().sort((a, b) => (b.rating - a.rating) || (b.kills - a.kills));
  // 绿色准星：本场队内评分第 1（核心火力 / 狙击核心）；蓝色皇冠：其余 4 人中协助与 KAST 最高的队内枢纽
  const starId = sortedRows[0]?.id;
  const leaderCandidate = sortedRows
    .filter(p => p.id !== starId)
    .sort((a, b) =>
      ((b.assists + b.flash_assists + b.trade_kills) - (a.assists + a.flash_assists + a.trade_kills)) ||
      (b.kast - a.kast)
    )[0];
  const crownId = leaderCandidate?.id;

  const tiles = rows.map(p => {
    const rt = Number(p.rating || 0);
    const rtCls = rt >= 1.10 ? 'hi' : (rt <= 0.94 ? 'lo' : 'mid');
    const badgeHtml = p.id === starId
      ? `<span class="hltv-role-ico star" title="本场队内最高评分火力（${rt.toFixed(2)} Rating）">${ICO_STAR}</span>`
      : (p.id === crownId
        ? `<span class="hltv-role-ico crown" title="本场队内协防与支援核心（${p.assists} 助 · ${p.trade_kills} 补枪 · ${Number(p.kast).toFixed(0)}% KAST）">${ICO_CROWN}</span>`
        : '');
    const photoHtml = p.avatar
      ? `<img src="${esc(p.avatar)}" alt="${esc(p.name)}" loading="lazy" />`
      : `<span class="hltv-f1-fallback">${esc((p.name || '?').slice(0, 1).toUpperCase())}</span>`;

    return `
      <a href="#/player/${encodeURIComponent(p.id)}" class="hltv-f1-player">
        <div class="hltv-f1-photo">
          ${badgeHtml}
          ${photoHtml}
        </div>
        <div class="hltv-f1-namebar">
          <span class="hltv-f1-pname" title="${esc(p.name)}">${esc(p.name)}</span>
          <span class="hltv-f1-rt ${rtCls}">${rt.toFixed(2)}</span>
        </div>
      </a>
    `;
  }).join('');

  return `
    <div class="hltv-f1-team-box">
      <div class="hltv-f1-team-head">
        <div class="hltv-f1-team-left">
          <a href="#/team/${encodeURIComponent(team?.id || '')}" class="hltv-f1-team-name">${esc(team?.name || '')}</a>
          <span class="txt-muted" style="font-size:12.5px">领队：${esc(team?.captain || '—')} · 教练：${esc(coachName || '—')}</span>
        </div>
        <div class="hltv-f1-rank-pills">
          ${overallRank ? `<span class="hltv-rank-pill slate" title="全部 12 支战队综合排名">MEI: #${overallRank}</span>` : ''}
          ${team?.group && team?.group_rank ? `<span class="hltv-rank-pill amber" title="${esc(team.group)} 组实时积分榜排名">${esc(team.group)}组: #${team.group_rank}</span>` : ''}
        </div>
      </div>
      <div class="hltv-f1-players">${tiles}</div>
    </div>
  `;
}

function renderFig1Potm(match, mvpFull, mvpTeam, db) {
  if (!mvpFull) return '';
  const rounds = Math.max(1, Number(mvpFull.rounds || match.total_rounds || 1));
  const kpr = mvpFull.kills / rounds;
  const dpr = mvpFull.deaths / rounds;
  const kast = Number(mvpFull.kast || 0);
  const impact = Number(mvpFull.impact || 0);
  const swing = Number(mvpFull.swing || 0);
  const adr = Number(mvpFull.adr || 0);
  const rating = Number(mvpFull.rating || 0);

  // 从全赛事 60 名选手计算真实加权均值作为 Avg 基准线
  const allP = (db.players || []).filter(p => (p.rounds || 0) > 0);
  const totR = allP.reduce((s, p) => s + p.rounds, 0) || 1;
  const avgKpr = allP.length ? allP.reduce((s, p) => s + p.kills, 0) / totR : 0.70;
  const avgDpr = allP.length ? allP.reduce((s, p) => s + p.deaths, 0) / totR : 0.70;
  const avgKast = allP.length ? allP.reduce((s, p) => s + p.kast * p.rounds, 0) / totR : 72.0;
  const avgImpact = allP.length ? allP.reduce((s, p) => s + p.impact * p.rounds, 0) / totR : 1.05;
  const avgSwing = 0.0;
  const avgAdr = allP.length ? allP.reduce((s, p) => s + p.adr * p.rounds, 0) / totR : 80.0;
  const avgRating = allP.length ? allP.reduce((s, p) => s + p.rating * p.rounds, 0) / totR : 1.05;

  // 图表像素坐标系：barMax = 136px，Avg 线位于 68px（正中）
  const barPx = (val, avg, spread, invert = false) => {
    const delta = invert ? (avg - val) : (val - avg);
    const ratio = 0.5 + (delta / spread) * 0.44;
    const clamped = Math.max(0.14, Math.min(0.96, ratio));
    return Math.round(clamped * 136);
  };

  const bars = [
    { label: 'KPR', valText: kpr.toFixed(2), h: barPx(kpr, avgKpr, 0.52), tip: `回合均击杀：${kpr.toFixed(2)}（赛事均值 ${avgKpr.toFixed(2)}）` },
    { label: 'DPR', valText: dpr.toFixed(2), h: barPx(dpr, avgDpr, 0.40, true), tip: `回合均阵亡：${dpr.toFixed(2)}（越低越优，赛事均值 ${avgDpr.toFixed(2)}）` },
    { label: 'KAST', valText: `${kast.toFixed(1)}%`, h: barPx(kast, avgKast, 22), tip: `KAST 参与率：${kast.toFixed(1)}%（赛事均值 ${avgKast.toFixed(1)}%）` },
    { label: 'Impact', valText: impact.toFixed(2), h: barPx(impact, avgImpact, 1.35), tip: `多杀与首杀影响力：${impact.toFixed(2)}（赛事均值 ${avgImpact.toFixed(2)}）` },
    { label: 'Swing', valText: `${swing >= 0 ? '+' : ''}${swing.toFixed(2)}%`, h: barPx(swing, avgSwing, 15), tip: `每回合胜率贡献：${swing >= 0 ? '+' : ''}${swing.toFixed(2)}%（基准 0.00%）` },
    { label: 'ADR', valText: adr.toFixed(1), h: barPx(adr, avgAdr, 56), tip: `回合均伤害：${adr.toFixed(1)}（赛事均值 ${avgAdr.toFixed(1)}）` },
    { label: 'MEI Rating', valText: rating.toFixed(2), h: barPx(rating, avgRating, 0.90), isRating: true, tip: `MEI Rating 3.0：${rating.toFixed(2)}（赛事均值 ${avgRating.toFixed(2)}）` },
  ];

  const portraitHtml = mvpFull.avatar
    ? `<img src="${esc(mvpFull.avatar)}" alt="${esc(mvpFull.name)}" />`
    : `<span class="hltv-f1-fallback" style="font-size:64px">${esc((mvpFull.name || '?').slice(0, 1).toUpperCase())}</span>`;

  return `
    <div class="hltv-f1-section">
      <div class="hltv-f1-sec-head">
        <div>
          <span class="hltv-f1-sec-title">Player of the match</span>
          <span class="hltv-f1-sec-sub" style="margin-left:8px">本场数据综合最佳 · 基于 MEI Rating 3.0 评定</span>
        </div>
      </div>

      <div class="hltv-potm-card">
        <div class="hltv-potm-head">
          <div>
            <a href="#/player/${encodeURIComponent(mvpFull.id)}" class="hltv-potm-player-link">${esc(mvpFull.name)}</a>
            <span class="txt-muted" style="font-size:13.5px;font-weight:600;margin-left:6px">${esc(mvpTeam?.name || '')}</span>
          </div>
          <span class="txt-muted mono" style="font-size:13px">(1 map · ${esc(match.map_name)} · ${match.total_rounds} R)</span>
        </div>

        <div class="hltv-potm-body">
          <a href="#/player/${encodeURIComponent(mvpFull.id)}" class="hltv-potm-left" title="查看 ${esc(mvpFull.name)} 个人数据主页">
            ${portraitHtml}
          </a>

          <div class="hltv-potm-right">
            <div class="hltv-potm-plot">
              <div class="hltv-potm-avg-line"></div>
              <span class="hltv-potm-avg-lbl">Avg</span>
              ${bars.map(b => `
                <div class="hltv-potm-col" title="${esc(b.tip)}">
                  <div class="hltv-potm-val">${esc(b.valText)}</div>
                  <div class="hltv-potm-bar ${b.isRating ? 'is-rating' : ''}" style="height:${b.h}px"></div>
                </div>
              `).join('')}
            </div>
            <div class="hltv-potm-labels">
              ${bars.map(b => `<div class="hltv-potm-lbl">${esc(b.label)}</div>`).join('')}
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

export async function renderMatchDetail(root, db, matchId) {
  root.innerHTML = '<div class="loading-box">正在加载单场战报与回合数据…</div>';
  const match = await loadMatch(matchId);
  const { teamById } = db;
  const tourn = db.overview.tournament;
  const teamA = teamById.get(match.team_a_id);
  const teamB = teamById.get(match.team_b_id);
  const aWin = match.winner_id === match.team_a_id;
  const rowsA = match.players[match.team_a_id] || [];
  const rowsB = match.players[match.team_b_id] || [];
  const allRows = [...rowsA, ...rowsB];

  const mvpFull = allRows.find(r => r.id === match.mvp?.id) || allRows[0];
  const mvpTeam = mvpFull ? teamById.get(mvpFull.team_id) : null;
  const topKills = allRows.slice().sort((a, b) => b.kills - a.kills)[0];
  const topAdr = allRows.slice().sort((a, b) => b.adr - a.adr)[0];
  const topSwing = allRows.slice().sort((a, b) => (b.swing || 0) - (a.swing || 0))[0];
  const topFk = allRows.slice().sort((a, b) => b.opening_kills - a.opening_kills || b.fk_diff - a.fk_diff)[0];

  const hsParts = [];
  if (match.half_scores['1']) hsParts.push(`${match.half_scores['1'].a}:${match.half_scores['1'].b}`);
  if (match.half_scores['2']) hsParts.push(`${match.half_scores['2'].a}:${match.half_scores['2'].b}`);
  if (match.half_scores['3']) hsParts.push(`OT ${match.half_scores['3'].a}:${match.half_scores['3'].b}`);

  const mapSlug = String(match.map || '').replace('de_', '');
  const demoAct = resolveDemoAction(match, tourn);
  const overallRanks = computeTeamOverallRanks(db.teams);

  root.innerHTML = `
    <div style="margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
      <div style="display:flex;gap:6px">
        <a href="#/results" class="btn">← 返回赛果</a>
        <a href="#/demos" class="btn">Demo 下载中心</a>
      </div>
      <span class="txt-muted mono" style="font-size:12.5px">Demo: ${esc(match.dem_name)} · ${match.total_rounds} 回合</span>
    </div>

    <!-- 1. 顶栏大比分 Match Box（图三顶部风格） -->
    <div class="match-hero">
      <div class="match-hero-top">
        <div>
          <a href="#/events" class="inline-link" style="font-weight:700">${esc(tourn.name)}</a>
          <span class="txt-muted"> · ${esc(match.stage_label)} ${esc(match.round_label)}</span>
        </div>
        <div class="mono">${esc(match.date)} ${esc(match.time)} CST · Match over</div>
      </div>

      <div class="match-hero-main">
        <a href="#/team/${encodeURIComponent(match.team_a_id)}" class="hero-team left">
          <div>
            <div class="hero-team-name ${aWin ? '' : 'txt-muted'}">${esc(teamA?.name || match.team_a_id)}</div>
            <div class="hero-team-sub">领队：${esc(teamA?.captain || '—')} · 教练：${esc(match.coaches?.[match.team_a_id] || '—')}</div>
          </div>
        </a>

        <div class="hero-score" style="min-width:154px">
          <div class="hero-score-big">
            <span class="${aWin ? 'txt-good' : 'txt-bad'}">${match.score_a}</span>
            <span class="txt-muted">:</span>
            <span class="${!aWin ? 'txt-good' : 'txt-bad'}">${match.score_b}</span>
          </div>
          <div class="hero-halves mono">(${esc(hsParts.join('; '))})</div>
          <div class="txt-muted" style="font-size:12px;margin-top:2px">Match over · ${esc(match.bo)}${match.ruling_badge ? ` · <span class="txt-t" style="font-weight:700">${esc(match.ruling_badge)}</span>` : ''}</div>
          ${match.raw_score_a != null ? `<div class="txt-muted mono" style="font-size:11px;margin-top:2px">原录像局分 ${match.raw_score_a}:${match.raw_score_b}</div>` : ''}
        </div>

        <a href="#/team/${encodeURIComponent(match.team_b_id)}" class="hero-team">
          <div>
            <div class="hero-team-name ${!aWin ? '' : 'txt-muted'}">${esc(teamB?.name || match.team_b_id)}</div>
            <div class="hero-team-sub">领队：${esc(teamB?.captain || '—')} · 教练：${esc(match.coaches?.[match.team_b_id] || '—')}</div>
          </div>
        </a>
      </div>
    </div>

    ${match.ruling_note ? `
      <div class="box" style="margin-bottom:10px;border-left:3px solid var(--t-color)">
        <div class="card-b" style="font-size:13.5px;line-height:1.7;display:flex;align-items:flex-start;gap:10px;flex-wrap:wrap">
          <span class="tag-pill bo" style="flex-shrink:0;margin-top:2px">⚖ ${esc(match.ruling_badge || '赛事裁定')}</span>
          <div style="flex:1;min-width:240px;color:var(--text-primary)">${esc(match.ruling_note)}</div>
        </div>
      </div>
    ` : ''}

    <!-- 2. 完全对齐图三：左 Maps (Ban/Pick Veto + 地图视觉比分条) + 右 Information & Rewatch (Demo Download) -->
    <div class="match-upper-grid">
      <div class="col-stack">
        <div>
          <div class="col-heading"><span>MAPS · Ban / Pick 选图情况</span></div>
          <div class="veto-box">
            ${renderVetoLines(match, teamA, teamB, tourn)}
          </div>

          <div class="map-strip-card">
            <div class="map-strip-banner map-${esc(mapSlug)}"><span>${esc(match.map_name)}</span></div>
            <div class="map-strip-body">
              <div class="map-strip-side">
                <strong class="${aWin ? 'txt-strong' : 'txt-muted'}">${esc(teamA?.name)}</strong>
                <span class="mono ${aWin ? 'txt-good' : 'txt-bad'}" style="font-size:16.5px;font-weight:800">${match.score_a}</span>
              </div>
              <div class="map-strip-center">
                <a href="#mdStatsAnchor" class="map-stats-pill" id="jumpStatsBtn">STATS</a>
                <div class="mono txt-sec" style="font-size:12.5px;margin-top:3px">(${esc(hsParts.join('; '))})</div>
              </div>
              <div class="map-strip-side right">
                <strong class="${!aWin ? 'txt-strong' : 'txt-muted'}">${esc(teamB?.name)}</strong>
                <span class="mono ${!aWin ? 'txt-good' : 'txt-bad'}" style="font-size:16.5px;font-weight:800">${match.score_b}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="col-stack">
        <div>
          <div class="col-heading"><span>INFORMATION · 赛事信息</span></div>
          <div class="box">
            <div class="card-b" style="font-size:13.5px;line-height:1.75">
              <div><strong>${match.bo === 'BO1' ? 'Best of 1' : (match.bo === 'BO5' ? 'Best of 5' : 'Best of 3')} (Online)</strong></div>
              <div class="txt-sec">* ${esc(match.stage_label)} · ${esc(match.round_label)} · ${esc(tourn.name)}（${esc(tourn.location)}）</div>
              <div class="txt-sec">* 完赛地图：${esc(match.map_name)} (${esc(match.map_name_zh)}) · 有效回合 ${match.total_rounds} R</div>
            </div>
          </div>
        </div>

        <div>
          <div class="col-heading"><span>REWATCH · 录像与 Demo 下载</span><a href="#/demos">全部 Demo →</a></div>
          <div class="rewatch-list">
            <a href="${esc(demoAct.url)}" ${demoAct.kind === 'local' ? 'download' : (demoAct.kind === 'external' || demoAct.kind === 'share' ? 'target="_blank" rel="noopener noreferrer"' : '')} class="rewatch-row primary-dl">
              <span>${esc(demoAct.label)}</span>
              <span class="mono txt-sec" style="font-size:12.5px">${match.source_size_mb ? `${match.source_size_mb} MB · .zip` : esc(match.dem_name || '')}</span>
            </a>
            <a href="#/demos" class="rewatch-row">
              <span>📁 前往 Demo 下载中心（含 CS2 回放命令指南）</span>
              <span class="mono txt-muted" style="font-size:12.5px">${esc(match.dem_name)}</span>
            </a>
          </div>
        </div>

        <div>
          <div class="col-heading"><span>HIGHLIGHTS · 单场最佳与极值</span></div>
          <div class="box">
            ${mvpFull ? `
              <a href="#/player/${encodeURIComponent(mvpFull.id)}" class="potm-box" style="padding:9px 11px">
                ${mvpFull.avatar ? `<img class="potm-avatar" style="width:54px;height:54px" src="${esc(mvpFull.avatar)}" alt="${esc(mvpFull.name)}" />` : playerAvatar(mvpFull, 'md', mvpTeam?.color)}
                <div style="flex:1;min-width:0">
                  <div style="font-size:15.5px;font-weight:800;color:var(--text-strong)">${esc(mvpFull.name)} <span class="tag-pill direct" style="margin-left:4px">MVP</span></div>
                  <div class="txt-muted mono" style="font-size:12.5px;margin-top:2px">${esc(mvpTeam?.name || '')} · K-D ${mvpFull.kills}-${mvpFull.deaths} · ADR ${mvpFull.adr.toFixed(1)} · Swing ${mvpFull.swing >= 0 ? '+' : ''}${mvpFull.swing.toFixed(2)}%</div>
                </div>
                <div class="mono" style="font-size:22px;font-weight:900;color:var(--good)">${mvpFull.rating.toFixed(2)}</div>
              </a>
            ` : ''}
            <div class="hl-mini-grid">
              ${topKills ? `<div class="hl-mini-cell"><span class="txt-muted">最高击杀</span><strong>${esc(topKills.name)} (${topKills.kills})</strong></div>` : ''}
              ${topSwing ? `<div class="hl-mini-cell"><span class="txt-muted">最高 Swing</span><strong>${esc(topSwing.name)} (${topSwing.swing >= 0 ? '+' : ''}${topSwing.swing.toFixed(2)}%)</strong></div>` : ''}
              ${topAdr ? `<div class="hl-mini-cell"><span class="txt-muted">最高 ADR</span><strong>${esc(topAdr.name)} (${topAdr.adr.toFixed(1)})</strong></div>` : ''}
              ${topFk ? `<div class="hl-mini-cell"><span class="txt-muted">最多首杀</span><strong>${esc(topFk.name)} (${topFk.opening_kills})</strong></div>` : ''}
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 2.5 本场 3K / 4K / 5K 精彩视频集锦（支持 B站 BV 号 / MP4 直链原位播放 + CS2 视角定位） -->
    ${renderHighlightsSection(match, teamById)}

    <!-- 3. HLTV 双行胜负图标 Round History -->
    <div class="box" style="margin-bottom:10px">
      <div class="card-h">
        <h3>Round History · 逐回合历史图 <span class="card-h-sub">悬停或点击任意回合查看经济、首杀与三轨战术</span></h3>
        <div style="font-size:12.5px;display:flex;gap:10px">
          <span class="txt-ct">■ CT 胜</span>
          <span class="txt-t">■ T 胜</span>
        </div>
      </div>
      <div class="card-b flush" id="mdTimelineBox">
        ${renderRoundTimeline(match, teamById)}
      </div>
    </div>

    <!-- 4. 完全对齐图四：Match stats (Side: Both/Terrorist/Counter-Terrorist + Detailed stats + K-D | Swing | ADR | KAST | MEI Rating) -->
    <div id="mdStatsAnchor" class="hltv-ms-top">
      <h2 class="hltv-ms-title">Match stats</h2>
      <div class="hltv-ms-controls">
        <span class="txt-muted" style="font-size:13.5px">Side</span>
        <div class="side-seg" id="mdSideSeg">
          <button type="button" class="side-seg-btn is-active" data-side="Both">Both</button>
          <button type="button" class="side-seg-btn" data-side="T">Terrorist</button>
          <button type="button" class="side-seg-btn" data-side="CT">Counter-Terrorist</button>
        </div>
      </div>
    </div>

    <div class="hltv-ms-subbar">
      <div class="hltv-ms-maps">
        <span class="hltv-ms-map-tab is-active">All maps</span>
        <span class="hltv-ms-map-tab">${esc(match.map_name)}</span>
      </div>
      <button type="button" class="hltv-ms-map-tab" id="mdDetailToggle" style="color:var(--accent-link)">Detailed stats (展开全部细节) ▾</button>
    </div>

    <div id="mdBoardsWrap"></div>

    <!-- 5. 5v5 对位击杀矩阵 & 战术分析 -->
    <div class="grid-2" style="margin-top:10px">
      ${renderKillMatrix(teamA, teamB, rowsA, rowsB, match.kill_matrix)}
      ${renderTacticalSummary(match, teamA, teamB)}
    </div>

    <!-- 6. 图一样式：赛果页面底部 Lineups（双队独立大头像陈列）+ Player of the match（MVP 七柱均值对比图） -->
    <div class="hltv-f1-section">
      <div class="hltv-f1-sec-head">
        <span class="hltv-f1-sec-title">Lineups</span>
        <span class="hltv-f1-sec-sub">绿标：队内核心火力 · 蓝冠：协防支援核心</span>
      </div>
      ${renderFig1LineupCard(teamA, rowsA, match.coaches?.[match.team_a_id], overallRanks.get(teamA?.id))}
      ${renderFig1LineupCard(teamB, rowsB, match.coaches?.[match.team_b_id], overallRanks.get(teamB?.id))}
    </div>

    ${renderFig1Potm(match, mvpFull, mvpTeam, db)}
  `;

  bindRoundTimeline(root.querySelector('#mdTimelineBox'), match, teamById);
  bindHighlightsSection(root.querySelector('#mdHighlightsBox'), match, teamById);

  const jumpBtn = root.querySelector('#jumpStatsBtn');
  jumpBtn?.addEventListener('click', e => {
    e.preventDefault();
    root.querySelector('#mdStatsAnchor')?.scrollIntoView({ behavior: 'smooth' });
  });

  let sideMode = 'Both';
  let detailed = false;
  const boardsWrap = root.querySelector('#mdBoardsWrap');
  const detailBtn = root.querySelector('#mdDetailToggle');

  const drawBoards = () => {
    boardsWrap.innerHTML =
      renderFig4Scoreboard(teamA, rowsA, match.coaches?.[match.team_a_id], sideMode, detailed) +
      renderFig4Scoreboard(teamB, rowsB, match.coaches?.[match.team_b_id], sideMode, detailed);
  };
  drawBoards();

  root.querySelectorAll('#mdSideSeg .side-seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('#mdSideSeg .side-seg-btn').forEach(b => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      sideMode = btn.dataset.side;
      drawBoards();
    });
  });

  detailBtn?.addEventListener('click', () => {
    detailed = !detailed;
    detailBtn.textContent = detailed ? 'Compact stats (返回图四精简列) ▴' : 'Detailed stats (展开全部细节) ▾';
    drawBoards();
  });
}
