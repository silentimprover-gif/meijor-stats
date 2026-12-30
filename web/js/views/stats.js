/**
 * stats.js — HLTV「统计数据」大板块（完整 7 大子版块）+ 选手个人深度档案页
 * 子版块：数据总览 / 选手数据榜 / 战队数据榜 / 单项排行榜 / 地图统计 / 三轨战术统计 / 算法与合规
 */
import {
  esc, ratingBadge, diffHtml, pctStr, swingHtml, rankHtml, sortTeamsOfficial,
  renderSeasonFilterBar, bindSeasonFilterBar,
} from '../store.js';
import { teamChip, teamMonogram, roleBadge, playerAvatar } from '../components/badges.js';
import { renderRadarSvg, renderSparklineSvg } from '../components/radarChart.js';
import { mountTournamentHeatmapHub } from '../components/mapHeatmap.js?v=hm6';
import { mountTournamentReplayHub } from '../components/matchReplay2d.js?v=rp1';
import { renderAbout } from './about.js';

function renderStatsSubnav(active) {
  const tabs = [
    { key: 'overview', label: '数据总览', href: '#/stats' },
    { key: 'players', label: '选手数据榜', href: '#/stats/players' },
    { key: 'teams', label: '战队数据榜', href: '#/stats/teams' },
    { key: 'leaderboards', label: '单项排行榜', href: '#/stats/leaderboards' },
    { key: 'maps', label: '地图统计', href: '#/stats/maps' },
    { key: 'heatmaps', label: '2D 地图热力图', href: '#/stats/heatmaps' },
    { key: 'replays', label: '2D 战术回放', href: '#/stats/replays' },
    { key: 'tactics', label: '三轨战术统计', href: '#/stats/tactics' },
    { key: 'about', label: '算法与合规', href: '#/stats/about' },
  ];
  return `
    <nav class="subnav" aria-label="统计数据子版块">
      ${tabs.map(t => `<a href="${t.href}" class="${active === t.key ? 'is-active' : ''}">${esc(t.label)}</a>`).join('')}
    </nav>
  `;
}

function renderMiniLbBox(title, rows, valFn, db, moreHref = '#/stats/players') {
  return `
    <div class="box">
      <div class="card-h">
        <h3>${esc(title)}</h3>
        <a href="${moreHref}" class="inline-link" style="font-size:12.5px">全部 →</a>
      </div>
      <div>
        ${rows.map((p, i) => {
          const tm = db.teamById.get(p.team_id);
          return `
            <a href="#/player/${encodeURIComponent(p.id)}" class="mini-rank-row">
              <span class="mini-rank-pos">${rankHtml(i + 1, { suffix: '.' })}</span>
              ${playerAvatar(p, 'xs', tm?.color)}
              ${teamMonogram(tm, 'sm')}
              <span class="team-name" style="flex:1;font-size:13.5px">${esc(p.name)}</span>
              <span class="txt-muted mono" style="font-size:12px">${p.rounds}R</span>
              <strong class="mono" style="min-width:44px;text-align:right;color:var(--accent-link)">${esc(valFn(p))}</strong>
            </a>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function renderStatsOverviewTab(mount, db) {
  const { overview, teams } = db;
  const h = overview.highlights;
  const topTeams = teams.slice().sort((a, b) => (b.avg_rating - a.avg_rating) || (b.rd - a.rd)).slice(0, 5);
  const weapons = overview.weapons || [];
  const maxW = Math.max(1, ...weapons.map(w => w.kills));
  const hasClutch = (h.top_clutch || []).some(p => (p.clutches_won || 0) > 0);

  mount.innerHTML = `
    <div class="grid-2" style="margin-bottom:10px">
      ${renderMiniLbBox('TOP RATED PLAYERS · MEI Rating', h.top_rating, p => p.rating.toFixed(2), db, '#/stats/players')}

      <div class="box">
        <div class="card-h">
          <h3>TOP TEAMS · 队均 Rating</h3>
          <a href="#/stats/teams" class="inline-link" style="font-size:12.5px">全部 ${teams.length} 队 →</a>
        </div>
        <div>
          ${topTeams.map((tm, i) => `
            <a href="#/team/${encodeURIComponent(tm.id)}" class="mini-rank-row">
              <span class="mini-rank-pos">${rankHtml(i + 1, { suffix: '.' })}</span>
              ${teamMonogram(tm, 'sm')}
              <span class="team-name" style="flex:1;font-size:13.5px">${esc(tm.name)}</span>
              <span class="txt-muted mono" style="font-size:12px">${tm.wins}-${tm.losses} (${tm.rd >= 0 ? '+' : ''}${tm.rd})</span>
              ${ratingBadge(tm.avg_rating)}
            </a>
          `).join('')}
        </div>
      </div>

      ${renderMiniLbBox('FIREPOWER · 场均伤害 ADR', h.top_adr, p => p.adr.toFixed(1), db, '#/stats/leaderboards')}
      ${hasClutch
        ? renderMiniLbBox('CLUTCH KINGS · 残局获胜数', h.top_clutch, p => `${p.clutches_won} 次`, db, '#/stats/leaderboards')
        : renderMiniLbBox('CONSISTENCY · 最稳回合参与 KAST%', h.top_kast, p => `${p.kast.toFixed(1)}%`, db, '#/stats/leaderboards')}
    </div>

    <div class="grid-2">
      <div class="box">
        <div class="card-h"><h3>全赛事武器击杀分布 (TOP 10)</h3><span class="card-h-sub">基于全部 ${overview.summary.total_rounds} 回合</span></div>
        <div class="card-b">
          ${weapons.length ? weapons.slice(0, 10).map((w, i) => `
            <div class="bar-row">
              <span class="bar-rank">${rankHtml(i + 1, { suffix: '.' })}</span>
              <span class="bar-lbl">${esc(w.weapon)}</span>
              <div class="bar-track"><div class="bar-fill" style="width:${(w.kills / maxW * 100).toFixed(1)}%"></div></div>
              <span class="bar-val mono">${w.kills} 杀</span>
            </div>
          `).join('') : '<div class="txt-muted" style="font-size:13px;padding:12px 0">本历史届次来源于公开赛果统计，不含原始 Demo 级逐武器击杀明细。</div>'}
        </div>
      </div>

      <div class="box">
        <div class="card-h"><h3>地图池出场与攻防格局</h3><a href="#/stats/maps" class="inline-link" style="font-size:12.5px">完整地图统计 →</a></div>
        <div class="card-b">
          ${overview.maps.map(mp => `
            <div style="margin-bottom:12px">
              <div style="display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:4px">
                <strong>${esc(mp.map_name)} <span class="txt-muted">(${esc(mp.map_name_zh)})</span></strong>
                <span class="mono txt-sec">${mp.matches} 场 · ${mp.rounds} 回合</span>
              </div>
              <div class="split-bar" style="height:9px">
                <div class="split-t" style="width:${mp.t_pct}%"></div>
                <div class="split-ct" style="width:${mp.ct_pct}%"></div>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-top:3px">
                <span class="txt-t">T 进攻 ${mp.t_pct}%${(mp.plant_a || mp.plant_b) ? ` · 下包 ${mp.plant_a + mp.plant_b}` : ''}</span>
                <span class="txt-ct">CT 防守 ${mp.ct_pct}%</span>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;
}

function renderStatsPlayersTab(mount, db) {
  let sideMode = 'ALL';
  let selMap = 'all';
  let detailed = false;
  let sortKey = 'rating';
  let sortDir = -1;
  const maps = db.overview.maps;

  const msRatingHtml = r => {
    const v = Number(r || 0);
    const cls = v >= 1.10 ? 'hi' : (v <= 0.94 ? 'lo' : 'mid');
    return `<span class="ms-rating-num ${cls} mono">${v.toFixed(2)}</span>`;
  };

  mount.innerHTML = `
    <div class="hltv-stats-layout">
      <aside class="col-stack">
        <div class="box side-filter">
          <div class="card-h"><h3>PLAYER FILTERS</h3></div>
          <div class="side-filter-grp">
            <div class="side-filter-lbl">按战队筛选</div>
            <select id="stTeamSel" style="width:100%">
              <option value="all">全部 ${db.teams.length} 支战队</option>
              ${db.teams.map(t => `<option value="${esc(t.id)}">${esc(t.name)}${t.captain ? ` (${esc(t.captain)})` : ''}</option>`).join('')}
            </select>
          </div>
          <div class="side-filter-grp">
            <div class="side-filter-lbl">最少回合数</div>
            <input type="number" id="stMinRnd" value="0" min="0" max="200" style="width:100%" />
          </div>
          <div class="side-filter-grp">
            <div class="side-filter-lbl">搜索选手</div>
            <input type="search" id="stQuery" placeholder="输入昵称…" style="width:100%" />
          </div>
        </div>
        <a href="#/players/compare" class="btn primary" style="justify-content:center">双人雷达对比 →</a>
      </aside>

      <section class="col-stack" style="gap:0">
        <!-- 完全对齐图四顶部控制条：标题 + Side (Both / Terrorist / Counter-Terrorist) -->
        <div class="hltv-ms-top" style="margin-top:0">
          <div>
            <h1 class="hltv-ms-title">Player stats · 选手数据总榜</h1>
            <div id="stCount" class="txt-muted" style="font-size:12.5px;margin-top:1px"></div>
          </div>
          <div class="hltv-ms-controls">
            <span class="txt-muted" style="font-size:13.5px">Side</span>
            <div class="side-seg" id="stSideSeg">
              <button type="button" class="side-seg-btn is-active" data-side="ALL">Both</button>
              <button type="button" class="side-seg-btn" data-side="T">Terrorist</button>
              <button type="button" class="side-seg-btn" data-side="CT">Counter-Terrorist</button>
            </div>
          </div>
        </div>

        <!-- 图四子栏：All maps + 具体地图 Tab + Detailed stats 切换 -->
        <div class="hltv-ms-subbar">
          <div class="hltv-ms-maps" id="stMapTabs">
            <button type="button" class="hltv-ms-map-tab is-active" data-map="all">All maps</button>
            ${maps.map(m => `<button type="button" class="hltv-ms-map-tab" data-map="${esc(m.map)}">${esc(m.map_name)}</button>`).join('')}
          </div>
          <button type="button" class="hltv-ms-map-tab" id="stDetailBtn" style="color:var(--accent-link)">Detailed stats ▾</button>
        </div>

        <div class="tbl-wrap" id="stTableWrap"></div>
      </section>
    </div>
  `;

  const teamSel = mount.querySelector('#stTeamSel');
  const minRndEl = mount.querySelector('#stMinRnd');
  const queryEl = mount.querySelector('#stQuery');
  const countEl = mount.querySelector('#stCount');
  const detailBtn = mount.querySelector('#stDetailBtn');

  const compactCols = [
    { key: 'name', label: 'Player (Team)' },
    { key: 'kills', label: 'K-D' },
    { key: 'swing', label: 'Swing' },
    { key: 'adr', label: 'ADR' },
    { key: 'kast', label: 'KAST' },
    { key: 'rating', label: 'MEI Rating' },
  ];

  const detailedCols = [
    { key: 'name', label: 'Player' },
    { key: 'rounds', label: 'Rnds' },
    { key: 'kills', label: 'K-D' },
    { key: 'diff', label: '+/-' },
    { key: 'swing', label: 'Swing' },
    { key: 'adr', label: 'ADR' },
    { key: 'kast', label: 'KAST' },
    { key: 'hs_pct', label: 'HS%' },
    { key: 'opening_kills', label: 'FK' },
    { key: 'clutches_won', label: 'Cl' },
    { key: 'ud_per_round', label: 'UD/r' },
    { key: 'rating', label: 'MEI Rating' },
  ];

  const projectPlayer = p => {
    if (selMap !== 'all') {
      const mrec = p.maps.find(x => x.map === selMap);
      if (!mrec) return null;
      return {
        ...p, rounds: mrec.rounds, kills: mrec.kills, deaths: mrec.deaths,
        diff: mrec.kills - mrec.deaths,
        kd: mrec.deaths > 0 ? Number((mrec.kills / mrec.deaths).toFixed(2)) : mrec.kills,
        adr: mrec.adr, kast: mrec.kast, rating: mrec.rating,
      };
    }
    if (sideMode === 'T' || sideMode === 'CT') {
      const sd = p.sides?.[sideMode];
      if (!sd || !(sd.rounds > 0)) return null;
      return {
        ...p, rounds: sd.rounds, kills: sd.kills, deaths: sd.deaths,
        diff: sd.kills - sd.deaths, kd: sd.kd, adr: sd.adr, kast: sd.kast,
        swing: sd.swing ?? 0, opening_kills: sd.ok, rating: sd.rating,
      };
    }
    return p;
  };

  const draw = () => {
    const tid = teamSel.value;
    const minR = Math.max(0, Number(minRndEl.value) || 0);
    const q = queryEl.value.trim().toLowerCase();
    const cols = detailed ? detailedCols : compactCols;
    const rows = db.players
      .map(projectPlayer).filter(Boolean)
      .filter(p => (tid === 'all' || p.team_id === tid) && p.rounds >= minR && (!q || p.name.toLowerCase().includes(q)))
      .sort((a, b) => {
        const va = a[sortKey], vb = b[sortKey];
        if (typeof va === 'string') return va.localeCompare(vb, 'zh-CN') * sortDir;
        return vb !== va ? (va - vb) * sortDir : (b.adr - a.adr);
      });

    countEl.textContent = `显示 ${rows.length} 名选手 · 点击表头排序${selMap !== 'all' ? ` · 地图 ${selMap}` : (sideMode !== 'ALL' ? ` · ${sideMode === 'T' ? 'Terrorist' : 'Counter-Terrorist'}` : ' · Both sides')}`;

    mount.querySelector('#stTableWrap').innerHTML = `
      <table class="ms-tbl">
        <thead>
          <tr>
            <th class="rank-col">#</th>
            ${cols.map((c, ci) => {
              const cls = [ci === 0 ? 'player-col' : '', 'sortable', sortKey === c.key ? (sortDir > 0 ? 'sort-asc' : 'sort-desc') : ''].filter(Boolean).join(' ');
              return `<th class="${cls}" data-sort="${c.key}">${esc(c.label)}</th>`;
            }).join('')}
          </tr>
        </thead>
        <tbody>
          ${rows.map((p, i) => {
            const tm = db.teamById.get(p.team_id);
            if (!detailed) {
              return `
                <tr>
                  <td class="rank-col">${rankHtml(i + 1)}</td>
                  <td class="player-col">
                    <a href="#/player/${encodeURIComponent(p.id)}" class="player-inline">${playerAvatar(p, 'xs', tm?.color)}<strong>${esc(p.name)}</strong></a>
                    <span class="txt-muted" style="font-size:12.5px;margin-left:6px">${esc(tm?.name || '')}</span>
                  </td>
                  <td class="mono">${p.kills}-${p.deaths}</td>
                  <td>${swingHtml(p.swing)}</td>
                  <td class="mono">${Number(p.adr).toFixed(1)}</td>
                  <td class="mono">${Number(p.kast).toFixed(1)}%</td>
                  <td>${msRatingHtml(p.rating)}</td>
                </tr>
              `;
            }
            return `
              <tr>
                <td class="rank-col">${rankHtml(i + 1)}</td>
                <td class="player-col">
                  <a href="#/player/${encodeURIComponent(p.id)}" class="player-inline">${playerAvatar(p, 'xs', tm?.color)}<strong>${esc(p.name)}</strong></a>
                  <span class="txt-muted" style="font-size:12px;margin-left:4px">${esc(tm?.name || '')}</span>
                </td>
                <td class="mono txt-sec">${p.rounds}</td>
                <td class="mono">${p.kills}-${p.deaths}</td>
                <td>${diffHtml(p.diff)}</td>
                <td>${swingHtml(p.swing)}</td>
                <td class="mono">${Number(p.adr).toFixed(1)}</td>
                <td class="mono">${Number(p.kast).toFixed(1)}%</td>
                <td class="mono txt-sec">${Number(p.hs_pct).toFixed(0)}%</td>
                <td class="mono">${p.opening_kills}</td>
                <td class="mono ${p.clutches_won > 0 ? 'txt-good' : 'txt-muted'}">${p.clutches_won}</td>
                <td class="mono txt-sec">${Number(p.ud_per_round).toFixed(1)}</td>
                <td>${msRatingHtml(p.rating)}</td>
              </tr>
            `;
          }).join('') || `<tr><td colspan="${cols.length + 1}" class="txt-muted" style="text-align:center;padding:24px">无符合条件的选手</td></tr>`}
        </tbody>
      </table>
    `;
    mount.querySelectorAll('#stTableWrap th.sortable').forEach(th => {
      th.addEventListener('click', () => {
        const k = th.dataset.sort;
        if (sortKey === k) sortDir *= -1;
        else { sortKey = k; sortDir = k === 'name' ? 1 : -1; }
        draw();
      });
    });
  };

  mount.querySelectorAll('#stSideSeg .side-seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      mount.querySelectorAll('#stSideSeg .side-seg-btn').forEach(b => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      sideMode = btn.dataset.side;
      if (sideMode !== 'ALL') {
        selMap = 'all';
        mount.querySelectorAll('#stMapTabs .hltv-ms-map-tab').forEach(b => b.classList.toggle('is-active', b.dataset.map === 'all'));
      }
      draw();
    });
  });

  mount.querySelectorAll('#stMapTabs .hltv-ms-map-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      mount.querySelectorAll('#stMapTabs .hltv-ms-map-tab').forEach(b => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      selMap = btn.dataset.map;
      if (selMap !== 'all') {
        sideMode = 'ALL';
        mount.querySelectorAll('#stSideSeg .side-seg-btn').forEach(b => b.classList.toggle('is-active', b.dataset.side === 'ALL'));
      }
      draw();
    });
  });

  detailBtn?.addEventListener('click', () => {
    detailed = !detailed;
    detailBtn.textContent = detailed ? 'Compact stats ▴' : 'Detailed stats ▾';
    draw();
  });

  [teamSel, minRndEl, queryEl].forEach(el => el.addEventListener('input', draw));
  draw();
}

function renderStatsTeamsTab(mount, db) {
  let grp = 'all';
  let sortKey = 'avg_rating';
  let sortDir = -1;

  const cntA = db.teams.filter(t => t.group === 'A').length;
  const cntB = db.teams.filter(t => t.group === 'B').length;

  mount.innerHTML = `
    <div class="hltv-stats-layout">
      <aside class="col-stack">
        <div class="box side-filter">
          <div class="card-h"><h3>TEAM FILTERS</h3></div>
          <div class="side-filter-grp">
            <div class="side-filter-lbl">分组筛选</div>
            <div class="side-filter-list" id="stTmGrp">
              <button type="button" class="side-opt is-active" data-grp="all"><span>全部 ${db.teams.length} 支战队</span><span>${db.teams.length}</span></button>
              <button type="button" class="side-opt" data-grp="A"><span>仅 A 组</span><span>${cntA}</span></button>
              <button type="button" class="side-opt" data-grp="B"><span>仅 B 组</span><span>${cntB}</span></button>
            </div>
          </div>
        </div>
      </aside>
      <section class="col-stack">
        <h1 style="margin:0;font-size:17px;font-weight:800;color:var(--text-strong)">战队数据榜 · Team Statistics</h1>
        <div class="box"><div class="card-b flush tbl-wrap" id="stTmWrap"></div></div>
      </section>
    </div>
  `;

  const cols = [
    { key: 'name', label: 'Team' },
    { key: 'pts', label: 'W-L (Pts)', num: true },
    { key: 'rd', label: 'RD', num: true },
    { key: 'kd', label: 'Team K/D', num: true },
    { key: 't_win_pct', label: 'T%', num: true },
    { key: 'ct_win_pct', label: 'CT%', num: true },
    { key: 'pistol_pct', label: '手枪局', num: true },
    { key: 'retake_pct', label: '回防率', num: true },
    { key: 'trade_pct', label: '补枪率', num: true },
    { key: 'flash_assists', label: '闪助', num: true },
    { key: 't_ud_r', label: 'T道具/r', num: true },
    { key: 'ct_ud_r', label: 'CT道具/r', num: true },
    { key: 'avg_rating', label: '队均Rating', num: true },
  ];
  const valOf = (t, k) => k === 'retake_pct' ? (t.tactics?.retake?.pct ?? -1) : (t[k] ?? -999);

  const draw = () => {
    const list = db.teams.filter(t => grp === 'all' || t.group === grp).slice().sort((a, b) => {
      const va = valOf(a, sortKey), vb = valOf(b, sortKey);
      if (typeof va === 'string') return va.localeCompare(vb, 'zh-CN') * sortDir;
      return vb !== va ? (va - vb) * sortDir : (b.rd - a.rd);
    });
    mount.querySelector('#stTmWrap').innerHTML = `
      <table class="dt">
        <thead>
          <tr>
            <th class="rank-cell">#</th>
            ${cols.map(c => {
              const cls = [c.num ? 'num' : '', 'sortable', sortKey === c.key ? (sortDir > 0 ? 'sort-asc' : 'sort-desc') : ''].filter(Boolean).join(' ');
              return `<th class="${cls}" data-sort="${c.key}">${esc(c.label)}</th>`;
            }).join('')}
          </tr>
        </thead>
        <tbody>
          ${list.map((t, i) => `
            <tr class="zone-${t.zone || 'playin'}">
              <td class="rank-cell">${rankHtml(i + 1)}</td>
              <td>${teamChip(t, { size: 'sm' })}</td>
              <td class="num">${t.wins}-${t.losses} <strong>(${t.pts})</strong></td>
              <td class="num">${diffHtml(t.rd)}</td>
              <td class="num mono">${t.kd.toFixed(2)}</td>
              <td class="num txt-t">${pctStr(t.t_win_pct)}</td>
              <td class="num txt-ct">${pctStr(t.ct_win_pct)}</td>
              <td class="num">${t.pistol_w}/${t.pistol_r}</td>
              <td class="num">${pctStr(t.tactics.retake.pct)}</td>
              <td class="num">${pctStr(t.trade_pct)}</td>
              <td class="num">${t.flash_assists}</td>
              <td class="num">${t.t_ud_r.toFixed(1)}</td>
              <td class="num">${t.ct_ud_r.toFixed(1)}</td>
              <td class="num">${ratingBadge(t.avg_rating)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
    mount.querySelectorAll('#stTmWrap th.sortable').forEach(th => {
      th.addEventListener('click', () => {
        const k = th.dataset.sort;
        if (sortKey === k) sortDir *= -1;
        else { sortKey = k; sortDir = k === 'name' ? 1 : -1; }
        draw();
      });
    });
  };
  mount.querySelectorAll('#stTmGrp .side-opt').forEach(btn => {
    btn.addEventListener('click', () => {
      mount.querySelectorAll('#stTmGrp .side-opt').forEach(b => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      grp = btn.dataset.grp;
      draw();
    });
  });
  draw();
}

function renderLeaderboardsTab(mount, db) {
  const h = db.overview.highlights;
  const allBoards = [
    ['MEI Rating · 综合评分王', h.top_rating, p => p.rating.toFixed(2), p => p.rating > 0],
    ['ADR · 场均伤害王', h.top_adr, p => p.adr.toFixed(1), p => p.adr > 0],
    ['KAST% · 最稳回合贡献', h.top_kast, p => `${p.kast.toFixed(1)}%`, p => p.kast > 0],
    ['Impact · 关键影响力', h.top_impact, p => p.impact.toFixed(2), p => p.impact > 0],
    ['HS% · 爆头精准榜', h.top_hs, p => `${p.hs_pct.toFixed(1)}%`, p => p.hs_pct > 0],
    ['Opening Kills · 首杀先锋', h.top_opening, p => `${p.opening_kills} (${p.fk_diff >= 0 ? '+' : ''}${p.fk_diff})`, p => p.opening_kills > 0],
    ['Clutches · 残局大师', h.top_clutch, p => `${p.clutches_won} 胜`, p => p.clutches_won > 0],
    ['Flash Assists · 闪光助攻王', h.top_flash, p => `${p.flash_assists} 次`, p => p.flash_assists > 0],
    ['Utility Damage · 道具大师', h.top_utility, p => `${p.ud_per_round.toFixed(1)} /r`, p => p.ud_per_round > 0],
    ['AWP Kills · 狙击之王', h.top_awp, p => `${p.awp_kills} 杀`, p => p.awp_kills > 0],
    ['Multi-Kills · 3K+ 收割榜', h.top_multikill, p => `${p.mk3_plus} 次`, p => p.mk3_plus > 0],
  ];
  const boards = allBoards.filter(([, rows, , check]) => (rows || []).some(check));
  mount.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px">
      <h1 style="margin:0;font-size:17px;font-weight:800;color:var(--text-strong)">单项数据排行榜 · Leaderboards</h1>
      <span class="txt-muted" style="font-size:13px">入榜门槛：≥ 15 有效回合 · 全部客观正向维度</span>
    </div>
    <div class="lb-grid">
      ${boards.map(([title, rows, fn]) => renderMiniLbBox(title, rows || [], fn, db)).join('')}
    </div>
  `;
}

function renderMapsTab(mount, db) {
  const maps = db.overview.maps;
  mount.innerHTML = `
    <h1 style="margin:0 0 8px;font-size:17px;font-weight:800;color:var(--text-strong)">地图深度统计 · Maps Statistics</h1>
    <div class="box" style="margin-bottom:10px">
      <div class="card-h"><h3>已出场地图攻防与包点总表</h3><span class="card-h-sub">含手枪局、下包守包率、场均道具伤与单图最强队/选手</span></div>
      <div class="card-b flush tbl-wrap">
        <table class="dt">
          <thead>
            <tr>
              <th class="rank-cell">#</th>
              <th>Map</th>
              <th class="num">场次 (回合)</th>
              <th class="num">T% / CT%</th>
              <th class="num">手枪 T/CT</th>
              <th class="num">A 包点 (T胜%)</th>
              <th class="num">B 包点 (T胜%)</th>
              <th class="num">道具伤 T/CT</th>
              <th>最强战队</th>
              <th>单图 MVP</th>
            </tr>
          </thead>
          <tbody>
            ${maps.map((mp, i) => `
              <tr>
                <td class="rank-cell">${rankHtml(i + 1)}</td>
                <td><strong>${esc(mp.map_name)}</strong> <span class="txt-muted">(${esc(mp.map_name_zh)})</span></td>
                <td class="num mono">${mp.matches} (${mp.rounds}R)</td>
                <td class="num mono"><span class="txt-t">${mp.t_pct}%</span> / <span class="txt-ct">${mp.ct_pct}%</span></td>
                <td class="num mono"><span class="txt-t">${pctStr(mp.pistol_t_pct)}</span> / <span class="txt-ct">${pctStr(mp.pistol_ct_pct)}</span></td>
                <td class="num mono">${mp.plant_a} (${pctStr(mp.plant_a_pct)})</td>
                <td class="num mono">${mp.plant_b} (${pctStr(mp.plant_b_pct)})</td>
                <td class="num mono">${mp.t_ud_r} / ${mp.ct_ud_r}</td>
                <td>${mp.top_team ? `${teamChip(mp.top_team, { size: 'sm' })} <span class="txt-muted">(${mp.top_team.wins}-${mp.top_team.played - mp.top_team.wins})</span>` : '—'}</td>
                <td>${mp.top_player ? `<a href="#/player/${encodeURIComponent(mp.top_player.id)}" class="player-inline">${playerAvatar(mp.top_player, 'xs')}<strong>${esc(mp.top_player.name)}</strong></a> ${ratingBadge(mp.top_player.rating)}` : '—'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div class="grid-3">
      ${maps.map(mp => {
        const slug = String(mp.map || '').replace('de_', '');
        return `
        <div class="box">
          <div class="map-strip-banner map-${esc(slug)}"><span>${esc(mp.map_name)} · ${esc(mp.map_name_zh)}</span></div>
          <div class="card-b">
            <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px">
              <span class="txt-t">T 进攻 ${mp.t_pct}%</span>
              <span class="txt-muted mono">${mp.matches} 场 · ${mp.rounds} R</span>
              <span class="txt-ct">CT 防守 ${mp.ct_pct}%</span>
            </div>
            <div class="split-bar" style="height:10px;margin-bottom:10px">
              <div class="split-t" style="width:${mp.t_pct}%"></div>
              <div class="split-ct" style="width:${mp.ct_pct}%"></div>
            </div>
            <div style="font-size:13px;display:flex;flex-direction:column;gap:4px">
              <div style="display:flex;justify-content:space-between"><span class="txt-muted">T 默认开局胜率</span><span class="mono">${mp.t_tactics.Default.w}/${mp.t_tactics.Default.r} (${pctStr(mp.t_tactics.Default.pct)})</span></div>
              <div style="display:flex;justify-content:space-between"><span class="txt-muted">T 既定战术胜率</span><span class="mono">${mp.t_tactics.SetStrat.w}/${mp.t_tactics.SetStrat.r} (${pctStr(mp.t_tactics.SetStrat.pct)})</span></div>
              <div style="display:flex;justify-content:space-between"><span class="txt-muted">CT 默认防守胜率</span><span class="mono">${mp.ct_tactics.Default.w}/${mp.ct_tactics.Default.r} (${pctStr(mp.ct_tactics.Default.pct)})</span></div>
              <div style="display:flex;justify-content:space-between"><span class="txt-muted">CT 既定前压/赌点</span><span class="mono">${mp.ct_tactics.SetStrat.w}/${mp.ct_tactics.SetStrat.r} (${pctStr(mp.ct_tactics.SetStrat.pct)})</span></div>
            </div>
            <div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--border);text-align:right">
              <a href="#/stats/heatmaps/${encodeURIComponent(mp.map)}" class="inline-link" style="font-size:12.5px;font-weight:700">查看 2D 平面图热力与站位 →</a>
            </div>
          </div>
        </div>
      `;
      }).join('')}
    </div>
  `;
}

function renderTacticsTab(mount, db) {
  const tg = db.overview.tactics;
  const rowsMeta = [
    ['Pistol', '手枪局 (Pistol)'],
    ['Default', '默认开局 (Default)'],
    ['SetStrat', '既定战术 (Set Strat)'],
    ['Force_HalfBuy', '半起 / 强起 / Eco'],
  ];
  const cell = o => o && o.r > 0 ? `${o.w}/${o.r} (${o.pct}%)` : '—';

  mount.innerHTML = `
    <h1 style="margin:0 0 8px;font-size:17px;font-weight:800;color:var(--text-strong)">三轨 IGL 战术统计矩阵 · Tactical Analytics</h1>
    <div class="grid-2" style="margin-bottom:10px">
      <div class="box">
        <div class="card-h"><h3>T 进攻方三轨战术总览</h3><span class="card-h-sub">全部 ${db.overview.summary.total_rounds} 回合</span></div>
        <div class="card-b">
          ${rowsMeta.map(([k, lbl]) => {
            const o = tg.T[k];
            return `
              <div class="bar-row">
                <span class="bar-lbl">${esc(lbl)}</span>
                <div class="bar-track"><div class="bar-fill" style="width:${o.pct ?? 0}%;background:var(--t-color)"></div></div>
                <span class="bar-val mono">${cell(o)}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="box">
        <div class="card-h"><h3>CT 防守方三轨战术总览</h3><span class="card-h-sub">全部 ${db.overview.summary.total_rounds} 回合</span></div>
        <div class="card-b">
          ${rowsMeta.map(([k, lbl]) => {
            const o = tg.CT[k];
            return `
              <div class="bar-row">
                <span class="bar-lbl">${esc(lbl)}</span>
                <div class="bar-track"><div class="bar-fill" style="width:${o.pct ?? 0}%;background:var(--ct-color)"></div></div>
                <span class="bar-val mono">${cell(o)}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>

    <div class="box">
      <div class="card-h"><h3>${db.teams.length} 支战队攻防与三轨战术对比表</h3><span class="card-h-sub">点击战队查看单队详细战术画像</span></div>
      <div class="card-b flush tbl-wrap">
        <table class="dt">
          <thead>
            <tr>
              <th class="rank-cell">#</th>
              <th>Team</th>
              <th class="num">手枪局</th>
              <th class="num">T 默认</th>
              <th class="num">T 既定</th>
              <th class="num">T 半强</th>
              <th class="num">CT 默认</th>
              <th class="num">CT 既定</th>
              <th class="num">CT 半强</th>
              <th class="num">A 守包</th>
              <th class="num">B 守包</th>
              <th class="num">CT 回防</th>
            </tr>
          </thead>
          <tbody>
            ${sortTeamsOfficial(db.teams).map((t, i) => {
              const tc = t.tactics;
              const f = o => o.r > 0 ? `${o.w}/${o.r}` : '—';
              return `
                <tr>
                  <td class="rank-cell">${rankHtml(i + 1)}</td>
                  <td>${teamChip(t, { size: 'sm' })}</td>
                  <td class="num mono">${t.pistol_w}/${t.pistol_r}</td>
                  <td class="num mono txt-t">${f(tc.t_default)}</td>
                  <td class="num mono txt-t">${f(tc.t_set)}</td>
                  <td class="num mono txt-sec">${f(tc.t_force)}</td>
                  <td class="num mono txt-ct">${f(tc.ct_default)}</td>
                  <td class="num mono txt-ct">${f(tc.ct_set)}</td>
                  <td class="num mono txt-sec">${f(tc.ct_force)}</td>
                  <td class="num mono">${f(tc.post_a)}</td>
                  <td class="num mono">${f(tc.post_b)}</td>
                  <td class="num mono">${f(tc.retake)}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function renderStatsHub(root, db, sub = 'overview', arg = '') {
  const valid = ['overview', 'players', 'teams', 'leaderboards', 'maps', 'heatmaps', 'replays', 'tactics', 'about'];
  const active = valid.includes(sub) ? sub : 'overview';

  root.innerHTML = `${renderSeasonFilterBar(db)}${renderStatsSubnav(active)}<div id="statsHubMount"></div>`;
  bindSeasonFilterBar(root);
  const mount = root.querySelector('#statsHubMount');

  if (active === 'overview') renderStatsOverviewTab(mount, db);
  else if (active === 'players') renderStatsPlayersTab(mount, db);
  else if (active === 'teams') renderStatsTeamsTab(mount, db);
  else if (active === 'leaderboards') renderLeaderboardsTab(mount, db);
  else if (active === 'maps') renderMapsTab(mount, db);
  else if (active === 'heatmaps') mountTournamentHeatmapHub(mount, db, { initialMap: arg || null });
  else if (active === 'replays') mountTournamentReplayHub(mount, db, { initialReplayId: arg || null });
  else if (active === 'tactics') renderTacticsTab(mount, db);
  else renderAbout(mount, db);
}

export function renderPlayerDetail(root, db, playerId) {
  const p = db.playerById.get(playerId);
  if (!p) {
    root.innerHTML = '<div class="box"><div class="card-b">未找到该选手档案。<a href="#/players" class="inline-link">返回选手名录</a></div></div>';
    return;
  }
  const team = db.teamById.get(p.team_id);
  const maxWpn = Math.max(1, ...(p.weapons || []).map(w => w.kills));
  const clParts = Object.entries(p.clutch_breakdown || {})
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `${k}×${v}`)
    .join(' · ') || '暂无';

  const barColor = (val, goodT, badT, invert = false) => {
    if (invert) return val <= goodT ? 'var(--good)' : (val >= badT ? 'var(--bad)' : 'var(--accent-link)');
    return val >= goodT ? 'var(--good)' : (val <= badT ? 'var(--bad)' : 'var(--accent-link)');
  };
  const clamp = v => Math.max(8, Math.min(100, v)).toFixed(0);
  const sixStats = [
    { lbl: 'MEI Rating', val: p.rating.toFixed(2), pct: clamp((p.rating / 1.8) * 100), col: barColor(p.rating, 1.15, 0.85) },
    { lbl: 'DPR 场均阵亡', val: p.dpr.toFixed(2), pct: clamp((1 - Math.min(1, p.dpr)) * 130), col: barColor(p.dpr, 0.60, 0.78, true) },
    { lbl: 'KAST', val: `${p.kast.toFixed(1)}%`, pct: clamp(p.kast), col: barColor(p.kast, 72, 62) },
    { lbl: 'Impact 影响', val: p.impact.toFixed(2), pct: clamp(((p.impact + 0.3) / 2.2) * 100), col: barColor(p.impact, 1.15, 0.85) },
    { lbl: 'ADR 场均伤', val: p.adr.toFixed(1), pct: clamp((p.adr / 130) * 100), col: barColor(p.adr, 82, 65) },
    { lbl: 'KPR 场均杀', val: p.kpr.toFixed(2), pct: clamp((p.kpr / 1.15) * 100), col: barColor(p.kpr, 0.75, 0.58) },
  ];

  // H2H ledger sorted by total duels
  const h2hRows = Object.entries(p.h2h || {})
    .map(([oid, [myK, opK]]) => ({ opp: db.playerById.get(oid), myK, opK, tot: myK + opK }))
    .filter(x => x.opp && x.tot > 0)
    .sort((a, b) => b.tot - a.tot || (b.myK - b.opK) - (a.myK - a.opK));

  const leftStatsKv = [
    ['Total kills · 总击杀', `${p.kills}`],
    ['Headshot % · 爆头率', `${p.hs_pct.toFixed(1)}% (${p.hs_kills})`],
    ['Total deaths · 总阵亡', `${p.deaths}`],
    ['K/D Ratio · 击杀阵亡比', `${p.kd.toFixed(2)} (${p.diff >= 0 ? '+' : ''}${p.diff})`],
    ['Damage / Round · 场均伤害', `${p.adr.toFixed(1)}`],
    ['Round Swing · 回合胜率贡献', `${(p.swing || 0) >= 0 ? '+' : ''}${Number(p.swing || 0).toFixed(2)}%`],
    ['Grenade dmg / Round · 场均道具伤', `${p.ud_per_round.toFixed(1)} (${p.util_damage})`],
    ['Maps / Rounds · 场次 / 回合', `${p.matches} 场 / ${p.rounds} R`],
  ];
  const rightStatsKv = [
    ['T / CT Rating · 攻防评分', `<span class="txt-t">${p.sides.T.rating.toFixed(2)}</span> / <span class="txt-ct">${p.sides.CT.rating.toFixed(2)}</span>`],
    ['Opening K-D · 首杀/首死', `${p.opening_kills} - ${p.opening_deaths} (${diffHtml(p.fk_diff)})`],
    ['Assists / Flash · 助攻(闪助)', `${p.assists} (${p.flash_assists})`],
    ['Trade Kills / Traded · 补枪/被补', `${p.trade_kills} / ${p.traded_deaths}`],
    ['AWP Kills · 狙击击杀', `${p.awp_kills}`],
    ['Clutches · 残局胜/尝试', `${p.clutches_won} / ${p.clutches_att} (${esc(clParts)})`],
    ['Multi-kills · 多杀分布', `2K:${p.multi_kills.k2} · 3K:${p.multi_kills.k3} · 4K+:${p.multi_kills.k4 + p.multi_kills.k5}`],
  ];

  let activeTab = 'overview';

  const renderTabContent = () => {
    if (activeTab === 'matches') {
      return `
        <div class="box">
          <div class="card-h"><h3>全部历史比赛记录</h3><span class="card-h-sub">点击场次进入单场战报</span></div>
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

    if (activeTab === 'maps') {
      return `
        <div class="box">
          <div class="card-h"><h3>按地图详细表现</h3><span class="card-h-sub">共出场 ${p.maps.length} 张地图</span></div>
          <div class="card-b flush tbl-wrap">
            <table class="dt">
              <thead><tr><th>Map</th><th class="num">Matches</th><th class="num">Wins</th><th class="num">Rounds</th><th class="num">K-D</th><th class="num">ADR</th><th class="num">KAST</th><th class="num">MEI Rating</th></tr></thead>
              <tbody>
                ${p.maps.map(m => `
                  <tr>
                    <td><strong>${esc(m.map_name)}</strong></td>
                    <td class="num">${m.matches}</td>
                    <td class="num">${m.wins} (${Math.round(m.wins / Math.max(1, m.matches) * 100)}%)</td>
                    <td class="num">${m.rounds}</td>
                    <td class="num mono">${m.kills}-${m.deaths}</td>
                    <td class="num">${m.adr.toFixed(1)}</td>
                    <td class="num">${m.kast.toFixed(1)}%</td>
                    <td class="num">${ratingBadge(m.rating)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    if (activeTab === 'h2h') {
      return `
        <div class="box">
          <div class="card-h"><h3>直接对枪账 · Head-to-Head Duels</h3><span class="card-h-sub">按交手总次数排序</span></div>
          <div class="card-b flush tbl-wrap">
            <table class="dt">
              <thead><tr><th>Opponent</th><th>Team</th><th class="num">击杀对方</th><th class="num">被对方击杀</th><th class="num">净胜</th><th class="num">对比</th></tr></thead>
              <tbody>
                ${h2hRows.map(r => {
                  const ot = db.teamById.get(r.opp.team_id);
                  return `
                    <tr>
                      <td><a href="#/player/${encodeURIComponent(r.opp.id)}" class="player-inline">${playerAvatar(r.opp, 'xs', ot?.color)}<strong>${esc(r.opp.name)}</strong></a></td>
                      <td>${teamChip(ot, { size: 'sm' })}</td>
                      <td class="num mono txt-good">${r.myK}</td>
                      <td class="num mono txt-bad">${r.opK}</td>
                      <td class="num">${diffHtml(r.myK - r.opK)}</td>
                      <td class="num"><a href="#/players/compare/${encodeURIComponent(p.id)}/${encodeURIComponent(r.opp.id)}" class="inline-link">雷达对比 →</a></td>
                    </tr>
                  `;
                }).join('') || '<tr><td colspan="6" class="txt-muted" style="text-align:center;padding:18px">暂无直接对位记录</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    // Default: Overview (exact HLTV Player Profile body)
    return `
      <div class="hltv-stat-strip">
        ${sixStats.map(st => `
          <div class="hltv-stat-box">
            <div class="hsb-lbl">${esc(st.lbl)}</div>
            <div class="hsb-val">${esc(st.val)}</div>
            <div class="hsb-bar"><div class="hsb-fill" style="width:${st.pct}%;background:${st.col}"></div></div>
          </div>
        `).join('')}
      </div>

      <!-- HLTV 经典双栏键值详细统计盒 -->
      <div class="box" style="margin-bottom:10px">
        <div class="card-h"><h3>Statistics · 核心数据明细</h3><span class="card-h-sub">鱼姚妹JOR S3 全部已解析录像</span></div>
        <div class="card-b">
          <div class="grid-2" style="gap:18px">
            <div class="kv-list">
              ${leftStatsKv.map(([k, v]) => `<div class="kv-row"><span class="kv-k">${esc(k)}</span><span class="kv-v mono">${esc(v)}</span></div>`).join('')}
            </div>
            <div class="kv-list">
              ${rightStatsKv.map(([k, v]) => `<div class="kv-row"><span class="kv-k">${esc(k)}</span><span class="kv-v mono">${v}</span></div>`).join('')}
            </div>
          </div>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:10px">
        <div class="box">
          <div class="card-h"><h3>六维实战能力雷达</h3><span class="card-h-sub">0–100 客观标准化</span></div>
          <div class="card-b">${renderRadarSvg([{ radar: p.radar, fill: 'rgba(92,166,235,0.22)', stroke: '#5ca6eb' }], 255)}</div>
        </div>

        <div class="box">
          <div class="card-h"><h3>武器击杀分布 & 逐场走势</h3><span class="card-h-sub">AWP ${p.awp_kills} 杀</span></div>
          <div class="card-b">
            ${(p.weapons || []).map(w => `
              <div class="bar-row">
                <span class="bar-lbl">${esc(w.weapon)}</span>
                <div class="bar-track"><div class="bar-fill" style="width:${(w.kills / maxWpn * 100).toFixed(1)}%"></div></div>
                <span class="bar-val mono">${w.kills} 杀</span>
              </div>
            `).join('') || '<div class="txt-muted">暂无武器数据</div>'}
            <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border-light)">
              <div class="kpi-lbl" style="margin-bottom:4px">逐场 MEI Rating 走势</div>
              ${renderSparklineSvg(p.history)}
            </div>
          </div>
        </div>
      </div>

      <div class="grid-2">
        <div class="box">
          <div class="card-h"><h3>Recent Matches · 近期比赛</h3><span class="card-h-sub">点击进战报</span></div>
          <div class="card-b flush tbl-wrap">
            <table class="dt">
              <thead><tr><th>Date / Opp</th><th>Map</th><th class="num">Score</th><th class="num">K-D</th><th class="num">Rating</th></tr></thead>
              <tbody>
                ${p.history.map(h => {
                  const opp = db.teamById.get(h.opp_id);
                  return `
                    <tr style="cursor:pointer" onclick="location.hash='#/match/${encodeURIComponent(h.match_id)}'">
                      <td><span class="txt-muted mono">${esc(h.date.slice(5))}</span> vs <strong>${esc(opp?.name || h.opp_id)}</strong></td>
                      <td><span class="tag-pill map">${esc(h.map_name)}</span></td>
                      <td class="num mono ${h.won ? 'txt-good' : 'txt-bad'}">${esc(h.score)}</td>
                      <td class="num mono">${h.kills}-${h.deaths}</td>
                      <td class="num">${ratingBadge(h.rating)}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="box">
          <div class="card-h"><h3>Maps · 分图统计</h3></div>
          <div class="card-b flush tbl-wrap">
            <table class="dt">
              <thead><tr><th>Map</th><th class="num">场次</th><th class="num">K-D</th><th class="num">ADR</th><th class="num">Rating</th></tr></thead>
              <tbody>
                ${p.maps.map(m => `
                  <tr>
                    <td><strong>${esc(m.map_name)}</strong></td>
                    <td class="num">${m.matches} (${m.wins}胜)</td>
                    <td class="num mono">${m.kills}-${m.deaths}</td>
                    <td class="num">${m.adr.toFixed(1)}</td>
                    <td class="num">${ratingBadge(m.rating)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  };

  const draw = () => {
    root.innerHTML = `
      <div style="margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <div style="display:flex;gap:6px">
          <a href="#/players" class="btn">← 选手图鉴</a>
          <a href="#/stats/players" class="btn">选手数据榜</a>
        </div>
        <a href="#/players/compare/${encodeURIComponent(p.id)}" class="btn primary">对比此选手 (Compare) →</a>
      </div>

      <!-- HLTV 标准选手档案顶部 Hero Card (116px 游戏头像 + 键值档案) -->
      <div class="box" style="margin-bottom:10px">
        <div class="card-b">
          <div class="player-hero-grid">
            <div>
              ${p.avatar ? `<img class="player-portrait-xl" src="${esc(p.avatar)}" alt="${esc(p.name)}" />` : playerAvatar(p, 'lg', team?.color)}
            </div>
            <div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px">
                <h1 style="margin:0;font-size:24px;font-weight:900;color:var(--text-strong)">${esc(p.name)}</h1>
                ${roleBadge(p.role)}
              </div>
              <div class="kv-list">
                <div class="kv-row"><span class="kv-k">Current team · 所属战队</span><span class="kv-v">${teamChip(team)}</span></div>
                <div class="kv-row"><span class="kv-k">Event record · 本届战绩</span><span class="kv-v mono">${p.matches} 场 (${p.wins}胜 ${p.matches - p.wins}负) · ${p.rounds} 回合</span></div>
                <div class="kv-row"><span class="kv-k">SteamID64</span><span class="kv-v mono txt-muted">${esc(p.steamid || '—')}</span></div>
              </div>
            </div>
            <div style="text-align:center;padding:8px 14px;background:var(--bg-box-alt);border:1px solid var(--border);border-radius:2px;min-width:110px">
              <div class="kpi-lbl">MEI Rating</div>
              <div class="mono" style="font-size:28px;font-weight:900;margin:2px 0;color:${p.rating >= 1.15 ? 'var(--good)' : (p.rating <= 0.85 ? 'var(--bad)' : 'var(--text-strong)')}">${p.rating.toFixed(2)}</div>
              <div class="txt-muted mono" style="font-size:12px">ADR ${p.adr.toFixed(1)}</div>
            </div>
          </div>
        </div>
      </div>

      <!-- HLTV 选手页内二级导航条 -->
      <nav class="subnav" id="plProfileSubnav">
        <button type="button" class="${activeTab === 'overview' ? 'is-active' : ''}" data-tab="overview">概览 & 数据 (Info)</button>
        <button type="button" class="${activeTab === 'matches' ? 'is-active' : ''}" data-tab="matches">比赛记录 <span class="subnav-cnt">${p.history.length}</span></button>
        <button type="button" class="${activeTab === 'maps' ? 'is-active' : ''}" data-tab="maps">地图表现 <span class="subnav-cnt">${p.maps.length}</span></button>
        <button type="button" class="${activeTab === 'h2h' ? 'is-active' : ''}" data-tab="h2h">对枪账 <span class="subnav-cnt">${h2hRows.length}</span></button>
      </nav>

      <div id="plProfileBody">${renderTabContent()}</div>
    `;

    root.querySelectorAll('#plProfileSubnav button').forEach(btn => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.tab;
        draw();
      });
    });
  };

  draw();
}
