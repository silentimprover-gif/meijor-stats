/**
 * results.js — HLTV「赛果」大板块（全部完赛赛果 / 胶着与加时精选）
 */
import { esc } from '../store.js';
import { teamChip } from '../components/badges.js';

function renderResultsSubnav(active, counts) {
  const tabs = [
    { key: 'all', label: '全部完赛赛果', href: '#/results', cnt: counts.all },
    { key: 'featured', label: '加时与胶着精选', href: '#/results/featured', cnt: counts.featured },
    { key: 'demos', label: 'Demo 下载中心', href: '#/demos', cnt: counts.all },
  ];
  return `
    <nav class="subnav" aria-label="赛果子版块">
      ${tabs.map(t => `
        <a href="${t.href}" class="${active === t.key ? 'is-active' : ''}">
          <span>${esc(t.label)}</span>
          <span class="subnav-cnt">${t.cnt}</span>
        </a>
      `).join('')}
    </nav>
  `;
}

export function renderResults(root, db, sub = 'all') {
  const completed = db.overview.schedule.filter(x => x.status === 'completed').slice().reverse();
  const featured = completed.filter(m => Math.max(m.score_a || 0, m.score_b || 0) > 13 || Math.abs((m.score_a || 0) - (m.score_b || 0)) <= 2);
  const counts = { all: completed.length, featured: featured.length };
  const active = sub === 'featured' ? 'featured' : 'all';

  if (active === 'featured') {
    root.innerHTML = `
      ${renderResultsSubnav('featured', counts)}
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:8px">
        <h1 style="margin:0;font-size:17px;font-weight:800;color:var(--text-strong)">精选焦灼与加时赛果 · Featured Results</h1>
        <span class="txt-muted" style="font-size:13px">自动收录加时赛与 2 分以内决胜场次，点击直达回合轴战报</span>
      </div>
      <div class="grid-2">
        ${featured.map(m => {
          const ta = db.teamById.get(m.home_id);
          const tb = db.teamById.get(m.away_id);
          const aWin = m.winner_id === m.home_id;
          const isOT = Math.max(m.score_a, m.score_b) > 13;
          return `
            <a href="#/match/${encodeURIComponent(m.match_id)}" class="feat-match-card" style="border-left-color:${isOT ? 'var(--t-color)' : 'var(--accent-link)'}">
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px">
                <div>
                  <span class="tag-pill ${isOT ? 'bo' : 'map'}">${isOT ? '加时大战 OT' : '2分焦灼战'}</span>
                  ${m.ruling_badge ? `<span class="tag-pill bo" style="margin-left:4px">${esc(m.ruling_badge)}</span>` : ''}
                  <span class="tag-pill map" style="margin-left:4px">${esc(m.map_name)}</span>
                  <span class="txt-muted" style="margin-left:4px">${esc(m.round)}</span>
                </div>
                <span class="mono txt-muted">${esc(m.date)}</span>
              </div>
              <div class="feat-match-teams">
                <div style="text-align:right">${teamChip(ta, { reverse: true, bold: aWin, muted: !aWin, noLink: true })}</div>
                <div class="match-score-box" style="font-size:17.5px;padding:3px 10px">
                  <span class="${aWin ? 'txt-good' : 'txt-bad'}">${m.score_a}</span> - <span class="${!aWin ? 'txt-good' : 'txt-bad'}">${m.score_b}</span>
                </div>
                <div>${teamChip(tb, { bold: !aWin, muted: aWin, noLink: true })}</div>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:12.5px;color:var(--text-muted);padding-top:4px;border-top:1px solid var(--border-light)">
                <span>${m.mvp ? `单场 MVP：${esc(m.mvp.name)} (${m.mvp.rating.toFixed(2)})` : ''}</span>
                <span class="inline-link">查看回合轴与 5v5 矩阵 →</span>
              </div>
            </a>
          `;
        }).join('') || '<div class="box"><div class="card-b txt-muted">暂无加时或 2 分内胶着赛果</div></div>'}
      </div>
    `;
    return;
  }

  const maps = db.overview.maps;
  root.innerHTML = `
    ${renderResultsSubnav('all', counts)}

    <div class="hltv-stats-layout">
      <div class="col-stack">
        <div class="box side-filter">
          <div class="card-h"><h3>RESULT FILTERS</h3></div>
          <div class="side-filter-grp">
            <div class="side-filter-lbl">按地图</div>
            <div class="side-filter-list" id="resMapList">
              <button type="button" class="side-opt is-active" data-map="all"><span>全部地图</span><span>${completed.length}</span></button>
              ${maps.map(m => `<button type="button" class="side-opt" data-map="${esc(m.map)}"><span>${esc(m.map_name)}</span><span>${m.matches}</span></button>`).join('')}
            </div>
          </div>
          <div class="side-filter-grp">
            <div class="side-filter-lbl">按战队</div>
            <select id="resTeamSel" style="width:100%">
              <option value="all">全部 12 支战队</option>
              ${db.teams.map(t => `<option value="${esc(t.id)}">${esc(t.name)} (${esc(t.captain)})</option>`).join('')}
            </select>
          </div>
          <div class="side-filter-grp">
            <div class="side-filter-lbl">按分组</div>
            <div class="side-filter-list" id="resGrpList">
              <button type="button" class="side-opt is-active" data-grp="all"><span>全部分组</span></button>
              <button type="button" class="side-opt" data-grp="A"><span>仅 A 组</span></button>
              <button type="button" class="side-opt" data-grp="B"><span>仅 B 组</span></button>
            </div>
          </div>
        </div>
      </div>

      <div class="col-stack">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px">
          <h1 style="margin:0;font-size:17px;font-weight:800;color:var(--text-strong)">比赛赛果 · Results</h1>
          <span id="resCount" class="txt-muted" style="font-size:13px"></span>
        </div>
        <div id="resListWrap"></div>
      </div>
    </div>
  `;

  let selMap = 'all';
  let selGrp = 'all';
  const teamSel = root.querySelector('#resTeamSel');
  const listWrap = root.querySelector('#resListWrap');
  const countEl = root.querySelector('#resCount');

  const draw = () => {
    const tid = teamSel.value;
    const rows = completed.filter(m => {
      if (selMap !== 'all' && m.map !== selMap) return false;
      if (selGrp !== 'all' && m.group !== selGrp) return false;
      if (tid !== 'all' && m.home_id !== tid && m.away_id !== tid) return false;
      return true;
    });
    countEl.textContent = `共 ${rows.length} 场已解析赛果（点击任一场次看回合轴与 5v5 矩阵）`;

    if (!rows.length) {
      listWrap.innerHTML = '<div class="box"><div class="card-b txt-muted">没有匹配的完赛记录</div></div>';
      return;
    }

    const byDate = new Map();
    rows.forEach(r => {
      if (!byDate.has(r.date)) byDate.set(r.date, []);
      byDate.get(r.date).push(r);
    });

    listWrap.innerHTML = [...byDate.entries()].map(([date, list]) => `
      <div class="box">
        <div class="news-date-hdr">Results for ${esc(date)} · 共 ${list.length} 场</div>
        <div>
          ${list.map(item => {
            const ta = db.teamById.get(item.home_id);
            const tb = db.teamById.get(item.away_id);
            const aWin = item.winner_id === item.home_id;
            return `
              <a href="#/match/${encodeURIComponent(item.match_id)}" class="match-row clickable">
                <div class="match-time">
                  <div class="mono"><strong>${esc(item.time)}</strong></div>
                  <div>${esc(item.round)}</div>
                </div>
                <div class="match-side-a">${teamChip(ta, { reverse: true, bold: aWin, muted: !aWin, noLink: true })}</div>
                <div class="match-score-box">
                  <span class="${aWin ? 'txt-good' : 'txt-bad'}">${item.score_a}</span> - <span class="${!aWin ? 'txt-good' : 'txt-bad'}">${item.score_b}</span>
                </div>
                <div class="match-side-b">${teamChip(tb, { bold: !aWin, muted: aWin, noLink: true })}</div>
                <div class="match-meta-end">
                  <span class="tag-pill map">${esc(item.map_name)}</span>
                  <span>${item.ruling_badge ? `<span class="txt-t" style="font-weight:700">${esc(item.ruling_badge)}</span>` : (item.mvp ? `MVP ${esc(item.mvp.name)}` : esc(item.bo))}</span>
                </div>
              </a>
            `;
          }).join('')}
        </div>
      </div>
    `).join('');
  };

  root.querySelectorAll('#resMapList .side-opt').forEach(btn => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('#resMapList .side-opt').forEach(b => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      selMap = btn.dataset.map;
      draw();
    });
  });
  root.querySelectorAll('#resGrpList .side-opt').forEach(btn => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('#resGrpList .side-opt').forEach(b => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      selGrp = btn.dataset.grp;
      draw();
    });
  });
  teamSel.addEventListener('change', draw);
  draw();
}
