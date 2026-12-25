/**
 * matches.js — HLTV「比赛」大板块（全部待赛 / 精选焦点战 / 纯免费作业模拟）
 */
import {
  esc, ratingBadge, diffHtml, renderSeasonFilterBar, bindSeasonFilterBar, setActiveSeasonId,
} from '../store.js';
import { teamChip, teamMonogram } from '../components/badges.js';
import { renderPickem } from './pickem.js';

function renderMatchesSubnav(active, counts) {
  const tabs = [
    { key: 'upcoming', label: '待赛赛程', href: '#/matches', cnt: counts.upcoming },
    { key: 'featured', label: '精选焦点战', href: '#/matches/featured', cnt: counts.featured },
    { key: 'pickem', label: '作业模拟 (Pick\'Em)', href: '#/matches/pickem', cnt: '免费' },
  ];
  return `
    <nav class="subnav" aria-label="比赛子版块">
      ${tabs.map(t => `
        <a href="${t.href}" class="${active === t.key ? 'is-active' : ''}">
          <span>${esc(t.label)}</span>
          <span class="subnav-cnt">${esc(t.cnt)}</span>
        </a>
      `).join('')}
    </nav>
  `;
}

function isMarqueeMatch(m, teamById) {
  if (m.stage === 'playoffs' || m.stage === 'playin') return true;
  const ta = m.home_id ? teamById.get(m.home_id) : null;
  const tb = m.away_id ? teamById.get(m.away_id) : null;
  if (!ta || !tb) return false;
  return (ta.pts + tb.pts >= 9) || (ta.group_rank <= 2 && tb.group_rank <= 2) || (ta.avg_rating + tb.avg_rating >= 2.25);
}

export function renderMatches(root, db, sub = 'upcoming') {
  const { overview, teams, teamById } = db;
  const upcomingAll = overview.schedule.filter(x => x.status === 'upcoming');
  const featuredList = upcomingAll.filter(m => isMarqueeMatch(m, teamById));
  const counts = { upcoming: upcomingAll.length, featured: featuredList.length };
  const active = ['upcoming', 'featured', 'pickem'].includes(sub) ? sub : 'upcoming';

  if (active === 'pickem') {
    if (db.seasonId === '2026-s2' || db.seasonId === '2026-all') {
      root.innerHTML = `
        ${renderSeasonFilterBar(db)}
        ${renderMatchesSubnav('pickem', counts)}
        <div class="box">
          <div class="card-h"><h2>作业模拟 (Pick'Em) 仅适用于进行中的 2026 妹JOR S3</h2></div>
          <div class="card-b" style="font-size:14px;line-height:1.7">
            <p style="margin:0 0 10px">当前处于 <strong>${esc(overview.tournament.name)}</strong> 视图。${db.seasonId === '2026-s2' ? '妹力对决 S2 已全部完赛（总冠军：🏆 頔頔大大）。' : '请切换回单届 2026 S3 进行附加赛与八强作业推演。'}</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn primary" id="pkGoS3Btn">切回 2026 妹JOR S3 作业模拟 →</button>
              <a href="#/events/brackets" class="btn">查看本届淘汰赛对阵树</a>
              <a href="#/results" class="btn">查看全部完赛赛果</a>
            </div>
          </div>
        </div>
      `;
      bindSeasonFilterBar(root);
      root.querySelector('#pkGoS3Btn')?.addEventListener('click', () => setActiveSeasonId('2026-s3'));
      return;
    }
    root.innerHTML = `${renderSeasonFilterBar(db)}${renderMatchesSubnav('pickem', counts)}<div id="pkMount"></div>`;
    bindSeasonFilterBar(root);
    renderPickem(root.querySelector('#pkMount'), db);
    return;
  }

  if (active === 'featured') {
    root.innerHTML = `
      ${renderSeasonFilterBar(db)}
      ${renderMatchesSubnav('featured', counts)}
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:8px">
        <h1 style="margin:0;font-size:17px;font-weight:800;color:var(--text-strong)">精选焦点战 · Featured Matches</h1>
        <span class="txt-muted" style="font-size:13px">筛选标准：小组前二强强对话 / 队均 Rating 居前焦点对决 / 附加赛与淘汰赛关键场</span>
      </div>
      <div class="grid-2">
        ${featuredList.map(m => {
          const ta = m.home_id ? teamById.get(m.home_id) : null;
          const tb = m.away_id ? teamById.get(m.away_id) : null;
          const starA = ta?.roster?.[0];
          const starB = tb?.roster?.[0];
          return `
            <a href="#/upcoming/${m.no}" class="feat-match-card" style="display:flex">
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px">
                <div>
                  <span class="tag-pill bo">${esc(m.bo)}</span>
                  <span class="tag-pill" style="margin-left:4px">${esc(m.stage_label)} · ${esc(m.round)}</span>
                </div>
                <span class="mono txt-sec">${esc(m.date)} ${esc(m.time)} CST</span>
              </div>
              <div class="feat-match-teams">
                <div style="text-align:right">
                  ${teamChip(ta, { reverse: true, size: 'sm', noLink: true, fallback: m.home_label })}
                  ${ta ? `<div class="txt-muted mono" style="font-size:12px;margin-top:3px">${ta.wins}-${ta.losses} (${ta.pts}分) · 队均 ${ta.avg_rating.toFixed(2)}</div>` : ''}
                  ${starA ? `<div class="txt-sec" style="font-size:12px">核心：${esc(starA.name)} (${starA.rating.toFixed(2)})</div>` : ''}
                </div>
                <div style="text-align:center">
                  <div style="font-size:14.5px;font-weight:800;color:var(--star)">★★ VS</div>
                  <div class="txt-muted" style="font-size:11.5px">${esc(m.bo)}</div>
                </div>
                <div>
                  ${teamChip(tb, { size: 'sm', noLink: true, fallback: m.away_label })}
                  ${tb ? `<div class="txt-muted mono" style="font-size:12px;margin-top:3px">${tb.wins}-${tb.losses} (${tb.pts}分) · 队均 ${tb.avg_rating.toFixed(2)}</div>` : ''}
                  ${starB ? `<div class="txt-sec" style="font-size:12px">核心：${esc(starB.name)} (${starB.rating.toFixed(2)})</div>` : ''}
                </div>
              </div>
              <div style="font-size:12.5px;color:var(--accent-link);text-align:right;border-top:1px solid var(--border-light);padding-top:4px">进入赛前对阵前瞻页 →</div>
            </a>
          `;
        }).join('') || `<div class="box" style="grid-column:1/-1"><div class="card-b txt-muted">当前届次（${esc(overview.tournament.name)}）无待开赛场次。<a href="#/results" class="inline-link" style="margin-left:6px">查看完赛赛果 →</a></div></div>`}
      </div>
    `;
    bindSeasonFilterBar(root);
    return;
  }

  // Default: HLTV /matches 左侧筛选栏 + 按日分组待赛列表
  const dates = [...new Set(upcomingAll.map(x => x.date))];

  root.innerHTML = `
    ${renderSeasonFilterBar(db)}
    ${renderMatchesSubnav('upcoming', counts)}

    <div class="hltv-stats-layout">
      <aside class="col-stack">
        <div class="box side-filter">
          <div class="card-h"><h3>MATCH FILTERS</h3></div>
          <div class="side-filter-grp">
            <div class="side-filter-lbl">比赛阶段</div>
            <div class="side-filter-list" id="msStageList">
              <button type="button" class="side-opt is-active" data-stage="all"><span>全部待赛</span><span>${upcomingAll.length}</span></button>
              <button type="button" class="side-opt" data-stage="group"><span>小组赛 (BO1)</span><span>${upcomingAll.filter(x => x.stage === 'group').length}</span></button>
              <button type="button" class="side-opt" data-stage="playin"><span>附加晋级赛 (BO3)</span><span>${upcomingAll.filter(x => x.stage === 'playin').length}</span></button>
              <button type="button" class="side-opt" data-stage="playoffs"><span>八强淘汰赛</span><span>${upcomingAll.filter(x => x.stage === 'playoffs').length}</span></button>
            </div>
          </div>
          <div class="side-filter-grp">
            <div class="side-filter-lbl">比赛日期</div>
            <select id="msDateSel" style="width:100%">
              <option value="all">全部日期</option>
              ${dates.map(d => `<option value="${esc(d)}">${esc(d)}</option>`).join('')}
            </select>
          </div>
          <div class="side-filter-grp">
            <div class="side-filter-lbl">按战队</div>
            <select id="msTeamSel" style="width:100%">
              <option value="all">全部 ${teams.length} 支战队</option>
              ${teams.map(t => `<option value="${esc(t.id)}">${esc(t.group)}组 · ${esc(t.name)}${t.captain ? ` (${esc(t.captain)})` : ''}</option>`).join('')}
            </select>
          </div>
          <div class="side-filter-grp">
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:13.5px">
              <input type="checkbox" id="msStarOnly" />
              <span>仅看焦点战 (★★)</span>
            </label>
          </div>
        </div>
        <a href="#/events/brackets" class="btn primary" style="justify-content:center">查看淘汰赛对阵树 →</a>
      </aside>

      <section class="col-stack">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <h1 style="margin:0;font-size:17px;font-weight:800;color:var(--text-strong)">即将开赛 · Upcoming Matches</h1>
          <span id="msCount" class="txt-muted" style="font-size:13px"></span>
        </div>
        <div id="msListWrap"></div>
      </section>
    </div>
  `;

  bindSeasonFilterBar(root);

  let stage = 'all';
  const dateSel = root.querySelector('#msDateSel');
  const teamSel = root.querySelector('#msTeamSel');
  const starChk = root.querySelector('#msStarOnly');
  const listWrap = root.querySelector('#msListWrap');
  const countEl = root.querySelector('#msCount');

  const draw = () => {
    const dt = dateSel.value;
    const tid = teamSel.value;
    const onlyStar = starChk.checked;
    const rows = upcomingAll.filter(x => {
      if (stage !== 'all' && x.stage !== stage) return false;
      if (dt !== 'all' && x.date !== dt) return false;
      if (tid !== 'all' && x.home_id !== tid && x.away_id !== tid) return false;
      if (onlyStar && !isMarqueeMatch(x, teamById)) return false;
      return true;
    });
    countEl.textContent = `共 ${rows.length} 场待赛（均为北京时间，首场后顺延）`;

    if (!rows.length) {
      listWrap.innerHTML = upcomingAll.length === 0
        ? `<div class="box"><div class="card-b" style="font-size:14px;line-height:1.7">
            <div style="margin-bottom:8px"><strong>${esc(overview.tournament.name)}</strong> 全部赛程均已完赛。</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <a href="#/results" class="btn primary">查看本届全部完赛赛果 →</a>
              <a href="#/events/brackets" class="btn">查看淘汰赛对阵树</a>
              <button type="button" class="btn" id="msGoS3Btn">切换到 2026 妹JOR S3 待赛赛程</button>
            </div>
          </div></div>`
        : '<div class="box"><div class="card-b txt-muted">无符合条件的待赛场次</div></div>';
      listWrap.querySelector('#msGoS3Btn')?.addEventListener('click', () => setActiveSeasonId('2026-s3'));
      return;
    }

    const byDate = new Map();
    rows.forEach(r => {
      if (!byDate.has(r.date)) byDate.set(r.date, []);
      byDate.get(r.date).push(r);
    });

    listWrap.innerHTML = [...byDate.entries()].map(([d, list]) => `
      <div class="box">
        <div class="news-date-hdr">${esc(d)} · ${esc(list[0].stage_label)} (${list.length} 场)</div>
        <div>
          ${list.map(item => {
            const ta = item.home_id ? teamById.get(item.home_id) : null;
            const tb = item.away_id ? teamById.get(item.away_id) : null;
            const star = isMarqueeMatch(item, teamById);
            return `
              <a href="#/upcoming/${item.no}" class="match-row clickable">
                <div class="match-time">
                  <div class="mono"><strong>${esc(item.time)}</strong></div>
                  <div>#${String(item.no).padStart(2, '0')} · ${esc(item.round)}</div>
                </div>
                <div class="match-side-a">${teamChip(ta, { reverse: true, noLink: true, fallback: item.home_label })}</div>
                <div class="match-score-box upcoming">${esc(item.bo)}</div>
                <div class="match-side-b">${teamChip(tb, { noLink: true, fallback: item.away_label })}</div>
                <div class="match-meta-end">
                  <span class="tag-pill">${esc(item.stage_label)}</span>
                  <span style="color:${star ? 'var(--star)' : 'var(--accent-link)'}">${star ? '★★ 焦点战' : '赛前前瞻 →'}</span>
                </div>
              </a>
            `;
          }).join('')}
        </div>
      </div>
    `).join('');
  };

  root.querySelectorAll('#msStageList .side-opt').forEach(btn => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('#msStageList .side-opt').forEach(b => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      stage = btn.dataset.stage;
      draw();
    });
  });
  [dateSel, teamSel, starChk].forEach(el => el.addEventListener('change', draw));
  draw();
}
