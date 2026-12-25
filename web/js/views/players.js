/**
 * players.js — HLTV「选手」大板块（60人选手图鉴名录 / 战队排名榜 / 双人雷达对比）
 */
import { esc, ratingBadge, rankHtml, renderSeasonFilterBar, bindSeasonFilterBar } from '../store.js';
import { teamChip, roleBadge, playerAvatar } from '../components/badges.js';
import { renderTeams } from './teams.js';
import { renderCompare } from './compare.js';

function renderPlayersSubnav(active, db) {
  const tabs = [
    { key: 'directory', label: '选手图鉴名录', href: '#/players', cnt: db.players.length },
    { key: 'teams', label: '战队排名与阵容', href: '#/players/teams', cnt: db.teams.length },
    { key: 'compare', label: '双人对比 (H2H)', href: '#/players/compare', cnt: '雷达' },
  ];
  return `
    <nav class="subnav" aria-label="选手子版块">
      ${tabs.map(t => `
        <a href="${t.href}" class="${active === t.key ? 'is-active' : ''}">
          <span>${esc(t.label)}</span>
          <span class="subnav-cnt">${esc(t.cnt)}</span>
        </a>
      `).join('')}
    </nav>
  `;
}

export function renderPlayersHub(root, db, sub = 'directory', arg1 = '', arg2 = '') {
  const active = ['directory', 'teams', 'compare'].includes(sub) ? sub : 'directory';

  if (active === 'teams') {
    root.innerHTML = `${renderSeasonFilterBar(db)}${renderPlayersSubnav('teams', db)}<div id="plTeamsMount"></div>`;
    bindSeasonFilterBar(root);
    renderTeams(root.querySelector('#plTeamsMount'), db);
    return;
  }

  if (active === 'compare') {
    root.innerHTML = `${renderSeasonFilterBar(db)}${renderPlayersSubnav('compare', db)}<div id="plCmpMount"></div>`;
    bindSeasonFilterBar(root);
    renderCompare(root.querySelector('#plCmpMount'), db, arg1, arg2);
    return;
  }

  // Default: player directory with role/team/search/sort filters
  const roleCodes = [
    { code: 'all', label: '全部角色' },
    { code: 'AWP', label: '主狙手 (AWP)' },
    { code: 'ENTRY', label: '首杀突破' },
    { code: 'SUP', label: '道具辅助' },
    { code: 'CLUTCH', label: '残局自由人' },
    { code: 'RIFLE', label: '核心步枪' },
  ];

  root.innerHTML = `
    ${renderSeasonFilterBar(db)}
    ${renderPlayersSubnav('directory', db)}

    <div class="hltv-stats-layout">
      <aside class="col-stack">
        <div class="box side-filter">
          <div class="card-h"><h3>PLAYER DIRECTORY</h3></div>
          <div class="side-filter-grp">
            <div class="side-filter-lbl">按自动识别角色</div>
            <div class="side-filter-list" id="pdRoleList">
              ${roleCodes.map((r, i) => {
                const cnt = r.code === 'all' ? db.players.length : db.players.filter(p => p.role.code === r.code).length;
                return `<button type="button" class="side-opt ${i === 0 ? 'is-active' : ''}" data-role="${r.code}"><span>${esc(r.label)}</span><span>${cnt}</span></button>`;
              }).join('')}
            </div>
          </div>
          <div class="side-filter-grp">
            <div class="side-filter-lbl">按所属战队</div>
            <select id="pdTeamSel" style="width:100%">
              <option value="all">全部 ${db.teams.length} 支战队</option>
              ${db.teams.map(t => `<option value="${esc(t.id)}">${esc(t.group)}组 · ${esc(t.name)}${t.captain ? ` (${esc(t.captain)})` : ''}</option>`).join('')}
            </select>
          </div>
          <div class="side-filter-grp">
            <div class="side-filter-lbl">排序方式</div>
            <select id="pdSortSel" style="width:100%">
              <option value="rating">按 MEI Rating 从高到低</option>
              <option value="adr">按场均伤害 ADR</option>
              <option value="kast">按回合贡献 KAST%</option>
              <option value="kills">按总击杀数</option>
              <option value="clutches_won">按残局获胜数</option>
              <option value="ud_per_round">按场均道具伤害</option>
            </select>
          </div>
          <div class="side-filter-grp">
            <div class="side-filter-lbl">搜索昵称</div>
            <input type="search" id="pdSearch" placeholder="输入选手名…" style="width:100%" />
          </div>
        </div>
      </aside>

      <section class="col-stack">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
          <h1 style="margin:0;font-size:17px;font-weight:800;color:var(--text-strong)">选手图鉴与名录 · ${db.players.length} Players</h1>
          <span id="pdCount" class="txt-muted" style="font-size:13px"></span>
        </div>
        <div class="pdir-grid" id="pdGrid"></div>
      </section>
    </div>
  `;

  bindSeasonFilterBar(root);

  let roleFilter = 'all';
  const teamSel = root.querySelector('#pdTeamSel');
  const sortSel = root.querySelector('#pdSortSel');
  const searchEl = root.querySelector('#pdSearch');
  const gridEl = root.querySelector('#pdGrid');
  const countEl = root.querySelector('#pdCount');

  const draw = () => {
    const tid = teamSel.value;
    const sk = sortSel.value;
    const q = searchEl.value.trim().toLowerCase();
    const list = db.players
      .filter(p => (roleFilter === 'all' || p.role.code === roleFilter) && (tid === 'all' || p.team_id === tid) && (!q || p.name.toLowerCase().includes(q)))
      .slice()
      .sort((a, b) => (b[sk] - a[sk]) || (b.rating - a.rating));

    countEl.textContent = `共匹配 ${list.length} 名选手 · 点击名片查看 6 维雷达与完整战绩`;
    gridEl.innerHTML = list.map((p, i) => {
      const tm = db.teamById.get(p.team_id);
      return `
        <a href="#/player/${encodeURIComponent(p.id)}" class="pdir-card">
          <div class="pdir-top">
            <div style="display:flex;align-items:center;gap:8px;min-width:0">
              <span class="pdir-rank">${rankHtml(i + 1, { prefix: '#' })}</span>
              ${playerAvatar(p, 'md', tm?.color || '#5ca6eb')}
              <div style="min-width:0">
                <div style="font-weight:800;font-size:14.5px;color:var(--text-strong);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.name)}</div>
                <div style="margin-top:2px;display:flex;align-items:center;gap:4px;flex-wrap:wrap">
                  ${teamChip(tm, { size: 'sm', noLink: true })}
                </div>
              </div>
            </div>
            <div style="text-align:right;flex-shrink:0">
              ${ratingBadge(p.rating)}
              <div style="margin-top:3px">${roleBadge(p.role)}</div>
            </div>
          </div>
          <div class="pdir-metrics">
            <div><div class="pdir-m-v">${p.adr.toFixed(1)}</div><div class="pdir-m-l">ADR</div></div>
            <div><div class="pdir-m-v">${p.kast.toFixed(0)}%</div><div class="pdir-m-l">KAST</div></div>
            <div><div class="pdir-m-v">${p.kills}-${p.deaths}</div><div class="pdir-m-l">K-D</div></div>
            <div><div class="pdir-m-v">${p.clutches_won} / ${p.opening_kills}</div><div class="pdir-m-l">残局/首杀</div></div>
          </div>
        </a>
      `;
    }).join('') || '<div class="box" style="grid-column:1/-1"><div class="card-b txt-muted">无符合条件的选手</div></div>';
  };

  root.querySelectorAll('#pdRoleList .side-opt').forEach(btn => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('#pdRoleList .side-opt').forEach(b => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      roleFilter = btn.dataset.role;
      draw();
    });
  });
  [teamSel, sortSel, searchEl].forEach(el => el.addEventListener('input', draw));
  draw();
}
