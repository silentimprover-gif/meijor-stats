/**
 * upcomingMatch.js — HLTV 未开赛对阵前瞻页 (#/upcoming/:no)
 * 参考 HLTV 未开赛比赛页：顶部时间/对阵横幅、左 Maps 赛制与 7 图胜率对比 + 右观赛信息/社区免费投票条、
 * 双方 5 人首发阵容头像栏、近期战绩与球队攻防数据对比。
 */
import { esc, ratingBadge, diffHtml, pctStr } from '../store.js';
import { teamChip, playerAvatar, roleBadge } from '../components/badges.js';

const PICK_STORAGE = 'meijor_match_picks_v1';

function loadPicks() {
  try { return JSON.parse(localStorage.getItem(PICK_STORAGE) || '{}') || {}; }
  catch { return {}; }
}
function savePicks(p) {
  try { localStorage.setItem(PICK_STORAGE, JSON.stringify(p)); } catch { /* ignore */ }
}

function renderLineupCard(team, fallbackLabel) {
  if (!team) {
    return `
      <div class="box">
        <div class="card-h"><h3>${esc(fallbackLabel)} · 首发阵容</h3><span class="card-h-sub">待定 TBC</span></div>
        <div class="card-b txt-muted" style="text-align:center;padding:24px">晋级战队确定后自动加载 5 人首发阵容</div>
      </div>
    `;
  }
  return `
    <div class="box">
      <div class="card-h">
        <h3><a href="#/team/${encodeURIComponent(team.id)}">${esc(team.name)}</a></h3>
        <span class="card-h-sub">教练：${esc(team.coach || '—')} · 队均 ${team.avg_rating.toFixed(2)}</span>
      </div>
      <div class="lineup-5">
        ${team.roster.map(p => `
          <a href="#/player/${encodeURIComponent(p.id)}" class="lineup-p">
            ${playerAvatar(p, 'md', team.color)}
            <span class="lineup-p-name" title="${esc(p.name)}">${esc(p.name)}</span>
            ${ratingBadge(p.rating)}
            <span class="txt-muted mono" style="font-size:11.5px">${p.adr.toFixed(0)} ADR</span>
          </a>
        `).join('')}
      </div>
    </div>
  `;
}

function renderRecentTeamList(team, db) {
  if (!team) return '<div class="card-b txt-muted">战队待定</div>';
  const list = db.overview.schedule.filter(
    s => s.status === 'completed' && (s.home_id === team.id || s.away_id === team.id)
  ).slice().reverse();

  if (!list.length) return '<div class="card-b txt-muted">本届暂无已完赛记录</div>';

  return list.map(m => {
    const isH = m.home_id === team.id;
    const opp = db.teamById.get(isH ? m.away_id : m.home_id);
    const myS = isH ? m.score_a : m.score_b;
    const opS = isH ? m.score_b : m.score_a;
    const win = myS > opS;
    return `
      <a href="#/match/${encodeURIComponent(m.match_id)}" class="mini-rank-row" style="padding:6px 10px">
        <span class="tag-pill ${win ? 'direct' : ''}" style="${win ? '' : 'color:var(--bad);border-color:rgba(220,88,88,0.35)'}">${win ? 'W' : 'L'}</span>
        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">vs <strong>${esc(opp?.name || '—')}</strong></span>
        <span class="tag-pill map">${esc(m.map_name)}</span>
        <strong class="mono ${win ? 'txt-good' : 'txt-bad'}" style="min-width:42px;text-align:right">${myS}:${opS}</strong>
      </a>
    `;
  }).join('');
}

export function renderUpcomingMatch(root, db, noStr) {
  const no = Number(noStr);
  const item = db.overview.schedule.find(s => s.no === no);
  if (!item) {
    root.innerHTML = '<div class="box"><div class="card-b">未找到该场次。<a href="#/matches" class="inline-link">返回赛程列表</a></div></div>';
    return;
  }
  // If match is already completed, jump smoothly to completed match page
  if (item.status === 'completed' && item.match_id) {
    location.hash = `#/match/${encodeURIComponent(item.match_id)}`;
    return;
  }

  const teamA = item.home_id ? db.teamById.get(item.home_id) : null;
  const teamB = item.away_id ? db.teamById.get(item.away_id) : null;
  const tourn = db.overview.tournament;
  const mapPool = tourn.map_pool || [];

  // Data-driven reference win probability based on current MEI avg_rating (purely statistical, zero gambling)
  let estA = 50, estB = 50;
  if (teamA && teamB && teamA.avg_rating > 0 && teamB.avg_rating > 0) {
    const diff = (teamA.avg_rating - teamB.avg_rating) * 4.2 + (teamA.rd - teamB.rd) * 0.03;
    estA = Math.round(Math.max(18, Math.min(82, (1 / (1 + Math.exp(-diff))) * 100)));
    estB = 100 - estA;
  }

  const picks = loadPicks();
  const chosen = picks[item.no] || null;

  const mapStatOf = (team, code) => {
    if (!team) return null;
    return (team.maps || []).find(m => m.map === code) || null;
  };

  const starA = teamA?.roster?.[0];
  const starB = teamB?.roster?.[0];

  root.innerHTML = `
    <div style="margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
      <div style="display:flex;gap:6px">
        <a href="#/matches" class="btn">← 返回比赛列表</a>
        <a href="#/events/matches" class="btn">赛事 42 场赛程</a>
      </div>
      <span class="tag-pill">场次 #${String(item.no).padStart(2, '0')} · 未开赛前瞻</span>
    </div>

    <!-- 顶部 HLTV 标准未开赛 Match Box -->
    <div class="match-hero">
      <div class="match-hero-top">
        <div>
          <a href="#/events" class="inline-link" style="font-weight:700">${esc(tourn.name)}</a>
          <span class="txt-muted"> · ${esc(item.stage_label)} ${esc(item.round)}</span>
        </div>
        <div class="mono">${esc(tourn.location)} · ${esc(item.bo)}</div>
      </div>

      <div class="match-hero-main">
        <div class="hero-team left">
          <div>
            <div class="hero-team-name">
              ${teamA ? `<a href="#/team/${encodeURIComponent(teamA.id)}">${esc(teamA.name)}</a>` : esc(item.home_label)}
            </div>
            <div class="hero-team-sub">
              ${teamA ? `${teamA.group}组第${teamA.group_rank} · ${teamA.wins}胜${teamA.losses}负 (${teamA.pts}分) · 教练 ${esc(teamA.coach || '—')}` : '待小组赛/附加赛产生'}
            </div>
          </div>
        </div>

        <div class="hero-score" style="min-width:168px">
          <div class="hero-score-big mono" style="font-size:24px;letter-spacing:1px">${esc(item.time)}</div>
          <div class="hero-halves mono">${esc(item.date)} CST</div>
          <div style="margin-top:3px"><span class="tag-pill bo">${esc(item.bo)} · 待开赛</span></div>
        </div>

        <div class="hero-team">
          <div>
            <div class="hero-team-name">
              ${teamB ? `<a href="#/team/${encodeURIComponent(teamB.id)}">${esc(teamB.name)}</a>` : esc(item.away_label)}
            </div>
            <div class="hero-team-sub">
              ${teamB ? `${teamB.group}组第${teamB.group_rank} · ${teamB.wins}胜${teamB.losses}负 (${teamB.pts}分) · 教练 ${esc(teamB.coach || '—')}` : '待小组赛/附加赛产生'}
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 上半区双栏：左 Maps & Veto 参考 + 右观赛信息与纯免费本地支持率 -->
    <div class="match-upper-grid">
      <div class="box">
        <div class="card-h">
          <h3>Maps · 赛制与 7 图战绩参考</h3>
          <span class="tag-pill bo">${esc(item.bo)} (Online)</span>
        </div>
        <div class="card-b flush">
          <div style="padding:7px 10px;background:var(--bg-box-alt);border-bottom:1px solid var(--border-light);font-size:13px;color:var(--text-secondary)">
            ${item.bo === 'BO1' ? '小组赛单局决胜（BO1），赛前双方轮流 Ban 图至剩余 1 张比赛图。' : (item.bo === 'BO5' ? '总决赛五局三胜（BO5），赛前双方各 Ban 1 图并依次选图。' : '三局两胜（BO3），赛前双方 Ban-Pick 决定三张图顺序。')}
          </div>
          <table class="dt">
            <thead>
              <tr>
                <th class="num">${esc(teamA?.name || item.home_label)}</th>
                <th style="text-align:center">正式图池</th>
                <th>${esc(teamB?.name || item.away_label)}</th>
              </tr>
            </thead>
            <tbody>
              ${mapPool.map(code => {
                const ma = mapStatOf(teamA, code);
                const mb = mapStatOf(teamB, code);
                const fa = ma ? `${ma.wins}-${ma.played - ma.wins} (${pctStr(ma.win_pct)})` : '—';
                const fb = mb ? `${mb.wins}-${mb.played - mb.wins} (${pctStr(mb.win_pct)})` : '—';
                return `
                  <tr>
                    <td class="num mono ${ma && ma.win_pct >= 50 ? 'txt-good' : 'txt-muted'}">${esc(fa)}</td>
                    <td style="text-align:center"><strong>${esc(tourn.map_labels[code] || code)}</strong></td>
                    <td class="mono ${mb && mb.win_pct >= 50 ? 'txt-good' : 'txt-muted'}">${esc(fb)}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="col-stack">
        <div class="box">
          <div class="card-h">
            <h3>Match Info · 观赛与直播通道</h3>
            <span class="card-h-sub">北京时间顺延</span>
          </div>
          <div class="card-b">
            <div class="kv-list">
              <div class="kv-row"><span class="kv-k">赛事阶段</span><span class="kv-v">${esc(tourn.name)} · ${esc(item.stage_label)} (${esc(item.round)})</span></div>
              <div class="kv-row"><span class="kv-k">办赛形式</span><span class="kv-v">${esc(tourn.location)}</span></div>
              <div class="kv-row"><span class="kv-k">主转播平台</span><span class="kv-v">斗鱼直播（官方主房间 63136 / 各领队第一视角）</span></div>
              <div class="kv-row"><span class="kv-k">纯数据模型参考</span><span class="kv-v mono">${esc(teamA?.name || item.home_label)} ${estA}% — ${estB}% ${esc(teamB?.name || item.away_label)}</span></div>
            </div>
          </div>
        </div>

        <div class="box">
          <div class="card-h">
            <h3>Pick a Winner · 本地免费胜负预测</h3>
            <span class="card-h-sub">纯娱乐记录 · 无博彩赔率</span>
          </div>
          <div class="card-b">
            <div class="split-bar" style="height:9px">
              <div style="width:${estA}%;background:var(--ct-color)"></div>
              <div style="width:${estB}%;background:var(--t-color)"></div>
            </div>
            <div class="pick-bar-btns" id="upPickBtns">
              <button type="button" class="pick-vote-btn ${chosen === 'A' ? 'is-chosen' : ''}" data-pick="A">
                <span>${esc(teamA?.name || item.home_label)}</span>
                <span class="mono">${chosen === 'A' ? '✓ 已选' : `${estA}%`}</span>
              </button>
              <button type="button" class="pick-vote-btn ${chosen === 'B' ? 'is-chosen' : ''}" data-pick="B">
                <span>${esc(teamB?.name || item.away_label)}</span>
                <span class="mono">${chosen === 'B' ? '✓ 已选' : `${estB}%`}</span>
              </button>
            </div>
            ${starA && starB ? `
              <div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--border-light);display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13px">
                <span class="txt-muted">王牌对决：<strong>${esc(starA.name)}</strong> (${starA.rating.toFixed(2)}) vs <strong>${esc(starB.name)}</strong> (${starB.rating.toFixed(2)})</span>
                <a href="#/players/compare/${encodeURIComponent(starA.id)}/${encodeURIComponent(starB.id)}" class="inline-link">雷达对比 →</a>
              </div>
            ` : ''}
          </div>
        </div>
      </div>
    </div>

    <!-- HLTV 标准 Lineups 双队 5 人首发阵容头像栏 -->
    <div class="col-heading" style="margin-top:6px"><span>LINEUPS · 预计 5 人首发阵容</span></div>
    <div class="lineups-grid">
      ${renderLineupCard(teamA, item.home_label)}
      ${renderLineupCard(teamB, item.away_label)}
    </div>

    <!-- 战力横评 + 双方近期战绩 -->
    <div class="grid-2">
      <div class="box">
        <div class="card-h"><h3>双方本届数据对比</h3><span class="card-h-sub">基于已解析 Demo</span></div>
        <div class="card-b flush">
          ${teamA && teamB ? `
            <table class="dt">
              <thead><tr><th class="num">${esc(teamA.name)}</th><th style="text-align:center">指标</th><th>${esc(teamB.name)}</th></tr></thead>
              <tbody>
                <tr><td class="num mono">${teamA.wins}-${teamA.losses} (${teamA.pts}分)</td><td style="text-align:center" class="txt-muted">正赛战绩</td><td class="mono">${teamB.wins}-${teamB.losses} (${teamB.pts}分)</td></tr>
                <tr><td class="num">${diffHtml(teamA.rd)}</td><td style="text-align:center" class="txt-muted">净胜回合</td><td>${diffHtml(teamB.rd)}</td></tr>
                <tr><td class="num">${ratingBadge(teamA.avg_rating)}</td><td style="text-align:center" class="txt-muted">队均 Rating</td><td>${ratingBadge(teamB.avg_rating)}</td></tr>
                <tr><td class="num txt-t">${pctStr(teamA.t_win_pct)}</td><td style="text-align:center" class="txt-muted">T 进攻胜率</td><td class="txt-t">${pctStr(teamB.t_win_pct)}</td></tr>
                <tr><td class="num txt-ct">${pctStr(teamA.ct_win_pct)}</td><td style="text-align:center" class="txt-muted">CT 防守胜率</td><td class="txt-ct">${pctStr(teamB.ct_win_pct)}</td></tr>
                <tr><td class="num mono">${teamA.pistol_w}/${teamA.pistol_r} (${pctStr(teamA.pistol_pct)})</td><td style="text-align:center" class="txt-muted">手枪局</td><td class="mono">${teamB.pistol_w}/${teamB.pistol_r} (${pctStr(teamB.pistol_pct)})</td></tr>
                <tr><td class="num mono">${pctStr(teamA.tactics.retake.pct)}</td><td style="text-align:center" class="txt-muted">CT 回防率</td><td class="mono">${pctStr(teamB.tactics.retake.pct)}</td></tr>
                <tr><td class="num mono">${pctStr(teamA.trade_pct)}</td><td style="text-align:center" class="txt-muted">补枪率</td><td class="mono">${pctStr(teamB.trade_pct)}</td></tr>
                <tr><td class="num mono">${teamA.t_ud_r} / ${teamA.ct_ud_r}</td><td style="text-align:center" class="txt-muted">道具伤 T/CT</td><td class="mono">${teamB.t_ud_r} / ${teamB.ct_ud_r}</td></tr>
              </tbody>
            </table>
          ` : '<div class="card-b txt-muted">待晋级战队落位后自动生成双方数据横评</div>'}
        </div>
      </div>

      <div class="col-stack">
        <div class="box">
          <div class="card-h"><h3>${esc(teamA?.name || item.home_label)} · 近期战绩</h3></div>
          <div>${renderRecentTeamList(teamA, db)}</div>
        </div>
        <div class="box">
          <div class="card-h"><h3>${esc(teamB?.name || item.away_label)} · 近期战绩</h3></div>
          <div>${renderRecentTeamList(teamB, db)}</div>
        </div>
      </div>
    </div>
  `;

  root.querySelectorAll('#upPickBtns .pick-vote-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = loadPicks();
      const val = btn.dataset.pick;
      if (p[item.no] === val) delete p[item.no];
      else p[item.no] = val;
      savePicks(p);
      renderUpcomingMatch(root, db, noStr);
    });
  });
}
