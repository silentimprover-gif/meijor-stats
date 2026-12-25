/**
 * teams.js — 经典 HLTV Ranking 战队排名视图 + 全维战术统计表 + 战队详情档案页
 */
import {
  esc, ratingBadge, diffHtml, pctStr, rankHtml, sortTeamsOfficial,
  renderSeasonFilterBar, bindSeasonFilterBar,
} from '../store.js';
import { teamChip, teamMonogram, roleBadge, playerAvatar } from '../components/badges.js';

export function renderTeams(root, db) {
  let viewMode = 'ranking'; // ranking | table
  let grpFilter = 'all';
  let sortKey = 'pts';
  let sortDir = -1;

  root.innerHTML = `
    <div class="filter-bar">
      <div class="tabs" id="tmViewTabs">
        <button type="button" class="tab-btn is-active" data-v="ranking">HLTV 排名视图</button>
        <button type="button" class="tab-btn" data-v="table">全维战术数据表</button>
      </div>
      <div class="tabs" id="tmGrpTabs">
        <button type="button" class="tab-btn is-active" data-grp="all">全部 ${db.teams.length} 队</button>
        <button type="button" class="tab-btn" data-grp="A">A 组</button>
        <button type="button" class="tab-btn" data-grp="B">B 组</button>
      </div>
      <span class="txt-muted" style="font-size:13px;margin-left:auto">点击战队查看阵容、地图池与攻防战术画像</span>
    </div>
    <div id="tmBodyWrap"></div>
  `;

  const cols = [
    { key: 'name', label: 'Team' },
    { key: 'group', label: 'Group' },
    { key: 'pts', label: 'Pts', num: true },
    { key: 'rd', label: 'RD', num: true },
    { key: 'avg_rating', label: '队均 Rating', num: true },
    { key: 't_win_pct', label: 'T 胜率', num: true },
    { key: 'ct_win_pct', label: 'CT 胜率', num: true },
    { key: 'pistol_pct', label: '手枪局', num: true },
    { key: 'retake_pct', label: '回防率', num: true },
    { key: 'trade_pct', label: '补枪率', num: true },
    { key: 'flash_assists', label: '闪助', num: true },
    { key: 'ct_ud_r', label: 'CT道具/r', num: true },
  ];

  const valOf = (t, k) => {
    if (k === 'retake_pct') return t.tactics?.retake?.pct ?? -1;
    if (k === 'name' || k === 'group') return t[k] || '';
    return t[k] ?? -999;
  };

  const draw = () => {
    const base = db.teams.filter(t => grpFilter === 'all' || t.group === grpFilter).slice();

    if (viewMode === 'ranking') {
      const ranked = sortTeamsOfficial(base, { singleGroup: grpFilter !== 'all' });
      const isS2 = db.seasonId === '2026-s2';
      root.querySelector('#tmBodyWrap').innerHTML = `
        <div class="box">
          <div class="card-h">
            <h2>${esc(db.overview.tournament.name)} 战队排名 · Team Ranking</h2>
            <span class="card-h-sub">${isS2 ? '按 S2 最终淘汰赛名次排序（全胜冠军：頔頔大大）' : '按积分 → 净胜分（净胜回合差）→ 同分同净胜相互胜负关系(H2H)排序'}</span>
          </div>
          <div>
            ${ranked.map((t, i) => `
              <a href="#/team/${encodeURIComponent(t.id)}" class="rank-team-row">
                <div style="display:flex;align-items:center;gap:12px;min-width:0;flex:1">
                  <span class="rank-pos">${rankHtml((grpFilter === 'all' && t.event_rank) ? t.event_rank : (i + 1), { prefix: '#' })}</span>
                  ${teamMonogram(t, 'lg')}
                  <div style="min-width:0">
                    <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap">
                      <strong style="font-size:15.5px;color:var(--text-strong)">${esc(t.name)}</strong>
                      <span class="tag-pill ${t.zone === 'direct' ? 'direct' : 'playin'}">${esc(t.group)}#${t.group_rank}</span>
                      <span class="txt-muted" style="font-size:12.5px">领队：${esc(t.captain || '—')} · 教练：${esc(t.coach || '—')}</span>
                    </div>
                    <div class="rank-roster-line" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:4px">
                      ${(t.roster || []).map(p => `<span class="player-inline" style="gap:4px">${playerAvatar(p, 'xs', t.color)}<span>${esc(p.name)}</span></span>`).join('')}
                    </div>
                  </div>
                </div>
                <div style="display:flex;align-items:center;gap:16px;flex-shrink:0">
                  <div style="text-align:right">
                    <div class="mono" style="font-weight:800;font-size:14.5px">${t.event_rank === 1 ? '🏆 冠军' : `${t.pts} 分`} <span class="txt-muted" style="font-weight:500">(${t.wins}-${t.losses})</span></div>
                    <div class="mono" style="font-size:12.5px">净胜 ${diffHtml(t.rd)}</div>
                  </div>
                  ${ratingBadge(t.avg_rating)}
                </div>
              </a>
            `).join('')}
          </div>
        </div>
      `;
      return;
    }

    base.sort((a, b) => {
      const va = valOf(a, sortKey);
      const vb = valOf(b, sortKey);
      if (typeof va === 'string') return va.localeCompare(vb, 'zh-CN') * sortDir;
      if (vb !== va) return (va - vb) * sortDir;
      return b.rd - a.rd;
    });

    root.querySelector('#tmBodyWrap').innerHTML = `
      <div class="box">
        <div class="card-b flush tbl-wrap">
          <table class="dt">
            <thead>
              <tr>
                <th class="rank-cell">#</th>
                ${cols.map(c => {
                  const cls = [
                    c.num ? 'num' : '',
                    'sortable',
                    sortKey === c.key ? (sortDir > 0 ? 'sort-asc' : 'sort-desc') : '',
                  ].filter(Boolean).join(' ');
                  return `<th class="${cls}" data-sort="${c.key}">${esc(c.label)}</th>`;
                }).join('')}
              </tr>
            </thead>
            <tbody>
              ${base.map((t, i) => `
                <tr class="zone-${t.zone || 'playin'}">
                  <td class="rank-cell">${rankHtml(i + 1)}</td>
                  <td>${teamChip(t)} <span class="txt-muted" style="font-size:12px">(${esc(t.captain)})</span></td>
                  <td><span class="tag-pill">${esc(t.group)}#${t.group_rank || '-'}</span></td>
                  <td class="num"><strong>${t.pts}</strong> <span class="txt-muted">(${t.wins}-${t.losses})</span></td>
                  <td class="num">${diffHtml(t.rd)}</td>
                  <td class="num">${ratingBadge(t.avg_rating)}</td>
                  <td class="num txt-t">${pctStr(t.t_win_pct)}</td>
                  <td class="num txt-ct">${pctStr(t.ct_win_pct)}</td>
                  <td class="num">${t.pistol_w}/${t.pistol_r}</td>
                  <td class="num">${t.tactics.retake.w}/${t.tactics.retake.r} (${pctStr(t.tactics.retake.pct)})</td>
                  <td class="num">${pctStr(t.trade_pct)}</td>
                  <td class="num">${t.flash_assists}</td>
                  <td class="num">${t.ct_ud_r.toFixed(1)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    root.querySelectorAll('#tmBodyWrap th.sortable').forEach(th => {
      th.addEventListener('click', () => {
        const k = th.dataset.sort;
        if (sortKey === k) sortDir *= -1;
        else { sortKey = k; sortDir = k === 'name' || k === 'group' ? 1 : -1; }
        draw();
      });
    });
  };

  root.querySelectorAll('#tmViewTabs .tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('#tmViewTabs .tab-btn').forEach(b => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      viewMode = btn.dataset.v;
      draw();
    });
  });
  root.querySelectorAll('#tmGrpTabs .tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('#tmGrpTabs .tab-btn').forEach(b => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      grpFilter = btn.dataset.grp;
      draw();
    });
  });
  draw();
}

export function renderTeamDetail(root, db, teamId) {
  const team = db.teamById.get(teamId);
  if (!team) {
    root.innerHTML = '<div class="box"><div class="card-b">未找到该战队。<a href="#/players/teams" class="inline-link">返回战队榜</a></div></div>';
    return;
  }

  // Compute global event rank among all 12 teams (respecting official group H2H rank)
  const rankedAll = sortTeamsOfficial(db.teams);
  const eventRank = rankedAll.findIndex(t => t.id === team.id) + 1;

  const fullRoster = team.roster.map(r => db.playerById.get(r.id) || r);
  const completedMatches = db.overview.schedule.filter(
    s => s.status === 'completed' && (s.home_id === team.id || s.away_id === team.id)
  ).slice().reverse();
  const upcomingMatches = db.overview.schedule.filter(
    s => s.status === 'upcoming' && (s.home_id === team.id || s.away_id === team.id)
  );
  const tourn = db.overview.tournament;
  const tc = team.tactics;

  const barRow = (lbl, obj, color = 'var(--accent-link)') => {
    const pct = obj.pct ?? 0;
    return `
      <div class="bar-row">
        <span class="bar-lbl">${esc(lbl)}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${color}"></div></div>
        <span class="bar-val mono">${obj.r > 0 ? `${obj.w}/${obj.r} (${pct.toFixed(0)}%)` : '—'}</span>
      </div>
    `;
  };

  const renderUpcomingRows = list => list.map(item => {
    const isH = item.home_id === team.id;
    const opp = db.teamById.get(isH ? item.away_id : item.home_id);
    return `
      <a href="#/upcoming/${item.no}" class="mini-rank-row" style="padding:7px 10px">
        <span class="mono txt-muted" style="width:74px;font-size:12.5px">${esc(item.date.slice(5))} ${esc(item.time)}</span>
        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">vs <strong>${esc(opp?.name || (isH ? item.away_label : item.home_label))}</strong></span>
        <span class="tag-pill">${esc(item.round)}</span>
        <span class="tag-pill bo">${esc(item.bo)}</span>
      </a>
    `;
  }).join('') || '<div class="card-b txt-muted">当前无固定待赛场次（视小组出线进入附加赛/八强）</div>';

  const renderCompletedRows = list => list.map(item => {
    const isH = item.home_id === team.id;
    const opp = db.teamById.get(isH ? item.away_id : item.home_id);
    const myS = isH ? item.score_a : item.score_b;
    const opS = isH ? item.score_b : item.score_a;
    const won = myS > opS;
    return `
      <a href="#/match/${encodeURIComponent(item.match_id)}" class="mini-rank-row" style="padding:7px 10px">
        <span class="mono txt-muted" style="width:44px;font-size:12.5px">${esc(item.date.slice(5))}</span>
        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">vs <strong>${esc(opp?.name || '—')}</strong></span>
        <span class="tag-pill map">${esc(item.map_name)}</span>
        <strong class="mono ${won ? 'txt-good' : 'txt-bad'}" style="min-width:44px;text-align:right">${myS}:${opS}</strong>
      </a>
    `;
  }).join('') || '<div class="card-b txt-muted">暂无完赛记录</div>';

  const renderRosterTable = () => `
    <div class="box">
      <div class="card-h"><h3>Active Roster · 活跃阵容全维数据</h3><span class="card-h-sub">教练席：${esc(team.coach || '—')}</span></div>
      <div class="card-b flush tbl-wrap">
        <table class="dt">
          <thead>
            <tr>
              <th class="rank-cell">#</th>
              <th>Player</th>
              <th>Role</th>
              <th class="num">Rnds</th>
              <th class="num">K-D</th>
              <th class="num">ADR</th>
              <th class="num">KAST%</th>
              <th class="num">HS%</th>
              <th class="num">FK-FD</th>
              <th class="num">Clutches</th>
              <th class="num">MEI Rating</th>
            </tr>
          </thead>
          <tbody>
            ${fullRoster.map((p, i) => `
              <tr>
                <td class="rank-cell">${rankHtml(i + 1)}</td>
                <td><a href="#/player/${encodeURIComponent(p.id)}" class="player-inline">${playerAvatar(p, 'sm', team.color)}<strong>${esc(p.name)}</strong></a></td>
                <td>${roleBadge(p.role)}</td>
                <td class="num txt-sec">${p.rounds ?? '—'}</td>
                <td class="num mono">${p.kills != null ? `${p.kills}-${p.deaths}` : '—'}</td>
                <td class="num">${Number(p.adr || 0).toFixed(1)}</td>
                <td class="num">${Number(p.kast || 0).toFixed(1)}%</td>
                <td class="num txt-sec">${p.hs_pct != null ? `${p.hs_pct.toFixed(0)}%` : '—'}</td>
                <td class="num">${p.opening_kills != null ? `${p.opening_kills}-${p.opening_deaths}` : '—'}</td>
                <td class="num ${p.clutches_won > 0 ? 'txt-good' : 'txt-muted'}">${p.clutches_won ?? 0}</td>
                <td class="num">${ratingBadge(p.rating)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  const renderMapsBox = () => `
    <div class="box">
      <div class="card-h"><h3>Map Pool · 7 图战绩分布</h3><span class="card-h-sub">T胜率 ${pctStr(team.t_win_pct)} · CT胜率 ${pctStr(team.ct_win_pct)}</span></div>
      <div class="card-b flush tbl-wrap">
        <table class="dt">
          <thead><tr><th>Map</th><th class="num">Played</th><th class="num">W-L</th><th class="num">Win %</th><th class="num">Rounds</th><th class="num">Diff</th></tr></thead>
          <tbody>
            ${(tourn.map_pool || []).map(code => {
              const mp = team.maps.find(m => m.map === code);
              return `
                <tr>
                  <td><strong>${esc(tourn.map_labels[code] || code)}</strong> <span class="txt-muted">(${esc(tourn.map_labels_zh[code] || '')})</span></td>
                  <td class="num">${mp ? mp.played : 0}</td>
                  <td class="num mono">${mp ? `${mp.wins}-${mp.played - mp.wins}` : '—'}</td>
                  <td class="num ${mp && mp.win_pct >= 50 ? 'txt-good' : 'txt-muted'}">${mp ? pctStr(mp.win_pct) : '—'}</td>
                  <td class="num mono txt-sec">${mp ? `${mp.rf}:${mp.ra}` : '—'}</td>
                  <td class="num">${mp ? diffHtml(mp.rd) : '—'}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  const renderTacticsBox = () => `
    <div class="box">
      <div class="card-h">
        <h3>三轨战术画像（Demo 自主统计）</h3>
        <span class="card-h-sub">手枪 ${team.pistol_w}/${team.pistol_r} (${pctStr(team.pistol_pct)}) · 补枪 ${pctStr(team.trade_pct)} · 闪助 ${team.flash_assists}</span>
      </div>
      <div class="card-b">
        ${barRow('T 默认开局', tc.t_default, 'var(--t-color)')}
        ${barRow('T 既定战术', tc.t_set, 'var(--t-color)')}
        ${barRow('T 半起 / Eco', tc.t_force, '#c27b14')}
        ${barRow('CT 默认防守', tc.ct_default, 'var(--ct-color)')}
        ${barRow('CT 既定前压/赌点', tc.ct_set, 'var(--ct-color)')}
        ${barRow('CT 半起 / 强起', tc.ct_force, '#2d6ea3')}
        ${barRow('A 点下包守包', tc.post_a, 'var(--good)')}
        ${barRow('B 点下包守包', tc.post_b, 'var(--good)')}
        ${barRow('CT 回防成功', tc.retake, 'var(--accent-link)')}
      </div>
    </div>
  `;

  let activeTab = 'overview';

  const draw = () => {
    let tabHtml = '';
    if (activeTab === 'matches') {
      tabHtml = `
        <div class="grid-2">
          <div class="box">
            <div class="card-h"><h3>Upcoming Matches · 待赛赛程 (${upcomingMatches.length})</h3></div>
            <div>${renderUpcomingRows(upcomingMatches)}</div>
          </div>
          <div class="box">
            <div class="card-h"><h3>Recent Results · 历史赛果 (${completedMatches.length})</h3></div>
            <div>${renderCompletedRows(completedMatches)}</div>
          </div>
        </div>
      `;
    } else if (activeTab === 'maps') {
      tabHtml = renderMapsBox();
    } else if (activeTab === 'tactics') {
      tabHtml = renderTacticsBox();
    } else if (activeTab === 'roster') {
      tabHtml = renderRosterTable();
    } else {
      // Exact HLTV Team Overview: Upcoming + Recent side-by-side -> Roster -> Maps & Tactics
      tabHtml = `
        <div class="grid-2" style="margin-bottom:10px">
          <div class="box">
            <div class="card-h"><h3>Upcoming Matches · 接下来赛程</h3><span class="card-h-sub">点击进赛前前瞻</span></div>
            <div>${renderUpcomingRows(upcomingMatches)}</div>
          </div>
          <div class="box">
            <div class="card-h"><h3>Recent Results · 近期战果</h3><span class="card-h-sub">点击进单场战报</span></div>
            <div>${renderCompletedRows(completedMatches)}</div>
          </div>
        </div>
        ${renderRosterTable()}
        <div class="grid-2" style="margin-top:10px">
          ${renderTacticsBox()}
          ${renderMapsBox()}
        </div>
      `;
    }

    const winPct = team.played > 0 ? Math.round((team.wins / team.played) * 100) : 0;
    const statusBadgeText = team.event_rank
      ? `${team.event_rank === 1 ? '🏆 总冠军 · ' : ''}最终名次 #${team.event_rank} · ${team.group}组 #${team.group_rank}`
      : `${team.group}组第 ${team.group_rank} 名 · ${team.zone === 'direct' ? '直晋八强区' : '附加赛区'}`;

    root.innerHTML = `
      ${renderSeasonFilterBar(db)}
      <div style="margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <a href="#/players/teams" class="btn">← 返回战队排名</a>
        <span class="tag-pill ${team.zone === 'direct' || team.event_rank <= 2 ? 'direct' : 'playin'}">${esc(statusBadgeText)}</span>
      </div>

      <!-- 1. HLTV 经典战队顶部 5 人横排选手展示墙 (bodyshot-team) -->
      <div class="team-bodyshot-grid">
        ${fullRoster.map(p => `
          <a href="#/player/${encodeURIComponent(p.id)}" class="bodyshot-card">
            ${p.avatar ? `<img class="bodyshot-avatar" src="${esc(p.avatar)}" alt="${esc(p.name)}" />` : playerAvatar(p, 'lg', team.color)}
            <div class="bodyshot-name" title="${esc(p.name)}">${esc(p.name)}</div>
            <div class="bodyshot-meta">
              ${roleBadge(p.role)}
              ${ratingBadge(p.rating)}
            </div>
          </a>
        `).join('')}
      </div>

      <!-- 2. HLTV 战队核心信息横幅 -->
      <div class="box" style="margin-bottom:10px">
        <div class="card-b">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
            <div>
              <h1 style="margin:0;font-size:24px;font-weight:900;color:var(--text-strong)">${esc(team.name)}</h1>
              <div class="txt-sec" style="font-size:13.5px;margin-top:2px">
                ${esc(tourn.name)} · 签位 ${esc(team.slot || '—')} · 领队：${esc(team.captain || '—')} · 教练：${esc(team.coach || '—')}
              </div>
            </div>
            <div style="display:flex;gap:8px;align-items:center">
              <span class="tag-pill">${esc(team.group)} 组</span>
              ${ratingBadge(team.avg_rating)}
            </div>
          </div>

          <div class="team-info-bar">
            <div class="tib-item"><div class="tib-lbl">Event Ranking</div><div class="tib-val">${rankHtml(team.event_rank || eventRank, { prefix: '#' })}</div></div>
            <div class="tib-item"><div class="tib-lbl">Group Standings</div><div class="tib-val">${esc(team.group)}#${team.group_rank} (${team.pts}分)</div></div>
            <div class="tib-item"><div class="tib-lbl">Win Rate</div><div class="tib-val">${winPct}% <span class="txt-muted" style="font-size:12.5px">(${team.wins}-${team.losses})</span></div></div>
            <div class="tib-item"><div class="tib-lbl">Round Diff</div><div class="tib-val">${diffHtml(team.rd)} <span class="txt-muted" style="font-size:12.5px">(${team.rf}:${team.ra})</span></div></div>
            <div class="tib-item"><div class="tib-lbl">Coach</div><div class="tib-val" style="font-size:15px">${esc(team.coach || '—')}</div></div>
          </div>
        </div>
      </div>

      <!-- 3. HLTV 战队页内二级导航条 -->
      <nav class="subnav" id="tmDetailSubnav">
        <button type="button" class="${activeTab === 'overview' ? 'is-active' : ''}" data-tab="overview">总览 (Overview)</button>
        <button type="button" class="${activeTab === 'matches' ? 'is-active' : ''}" data-tab="matches">赛程与赛果 <span class="subnav-cnt">${upcomingMatches.length + completedMatches.length}</span></button>
        <button type="button" class="${activeTab === 'maps' ? 'is-active' : ''}" data-tab="maps">地图池 (${(tourn.map_pool || []).length})</button>
        <button type="button" class="${activeTab === 'tactics' ? 'is-active' : ''}" data-tab="tactics">攻防战术</button>
        <button type="button" class="${activeTab === 'roster' ? 'is-active' : ''}" data-tab="roster">阵容数据 (${fullRoster.length})</button>
      </nav>

      <div>${tabHtml}</div>
    `;

    bindSeasonFilterBar(root);

    root.querySelectorAll('#tmDetailSubnav button').forEach(btn => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.tab;
        draw();
      });
    });
  };

  draw();
}
