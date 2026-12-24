/**
 * compare.js — 双人六维能力雷达叠加对比 + 关键指标差值 + 直接对枪账 (H2H)
 */
import { esc, ratingBadge, rankHtml } from '../store.js';
import { teamChip, roleBadge, playerAvatar } from '../components/badges.js';
import { renderRadarSvg } from '../components/radarChart.js';

export function renderCompare(root, db, initA = '', initB = '') {
  const players = db.players;
  const rankedPlayers = players.slice().sort((a, b) => (b.rating - a.rating) || (b.adr - a.adr));
  const rankById = new Map(rankedPlayers.map((p, idx) => [p.id, idx + 1]));
  let idA = db.playerById.has(initA) ? initA : (players[0]?.id || '');
  let idB = db.playerById.has(initB) ? initB : (players.find(p => p.id !== idA)?.id || players[0]?.id || '');

  const makeOpts = sel => rankedPlayers.map(p => {
    const tm = db.teamById.get(p.team_id);
    const rk = rankById.get(p.id);
    return `<option value="${esc(p.id)}" ${p.id === sel ? 'selected' : ''}>[#${rk}] ${esc(p.name)} — ${esc(tm?.name || '')} (${p.rating.toFixed(2)})</option>`;
  }).join('');

  root.innerHTML = `
    <div class="filter-bar">
      <strong style="color:var(--ct-color)">选手 A：</strong>
      <select id="cmpSelA" style="min-width:210px">${makeOpts(idA)}</select>
      <button type="button" class="btn" id="cmpSwap">⇄ 互换</button>
      <strong style="color:var(--t-color)">选手 B：</strong>
      <select id="cmpSelB" style="min-width:210px">${makeOpts(idB)}</select>
    </div>
    <div id="cmpBody"></div>
  `;

  const selA = root.querySelector('#cmpSelA');
  const selB = root.querySelector('#cmpSelB');
  const body = root.querySelector('#cmpBody');

  const draw = () => {
    const a = db.playerById.get(selA.value);
    const b = db.playerById.get(selB.value);
    if (!a || !b) return;
    const tA = db.teamById.get(a.team_id);
    const tB = db.teamById.get(b.team_id);
    const h2h = a.h2h?.[b.id] || [0, 0];

    const metrics = [
      ['MEI Rating', a.rating, b.rating, v => v.toFixed(2)],
      ['场均伤害 ADR', a.adr, b.adr, v => v.toFixed(1)],
      ['回合贡献 KAST%', a.kast, b.kast, v => `${v.toFixed(1)}%`],
      ['K/D 比值', a.kd, b.kd, v => v.toFixed(2)],
      ['回合影响力 Impact', a.impact, b.impact, v => v.toFixed(2)],
      ['T 方评分', a.sides.T.rating, b.sides.T.rating, v => v.toFixed(2)],
      ['CT 方评分', a.sides.CT.rating, b.sides.CT.rating, v => v.toFixed(2)],
      ['爆头率 HS%', a.hs_pct, b.hs_pct, v => `${v.toFixed(1)}%`],
      ['首杀数 FK', a.opening_kills, b.opening_kills, v => `${v}`],
      ['残局获胜', a.clutches_won, b.clutches_won, v => `${v}`],
      ['闪光助攻', a.flash_assists, b.flash_assists, v => `${v}`],
      ['场均道具伤害 UD/r', a.ud_per_round, b.ud_per_round, v => v.toFixed(1)],
      ['AWP 击杀', a.awp_kills, b.awp_kills, v => `${v}`],
    ];

    body.innerHTML = `
      <div class="grid-2" style="margin-bottom:14px">
        <div class="card" style="border-top:3px solid var(--ct-color)">
          <div class="card-b" style="display:flex;align-items:center;justify-content:space-between;gap:12px">
            <div style="display:flex;align-items:center;gap:10px">
              ${playerAvatar(a, 'lg', '#5da9e9')}
              <div>
                <a href="#/player/${encodeURIComponent(a.id)}" style="font-size:19px;font-weight:800">${esc(a.name)}</a>
                <div style="display:flex;align-items:center;gap:6px;margin-top:3px;flex-wrap:wrap"><span class="tag-pill" title="全赛事 MEI Rating 第 ${rankById.get(a.id)} 名">排名 ${rankHtml(rankById.get(a.id), { prefix: '#' })}</span>${teamChip(tA, { size: 'sm' })} ${roleBadge(a.role)}</div>
              </div>
            </div>
            <div style="text-align:right">
              ${ratingBadge(a.rating)}
              <div class="txt-muted mono" style="font-size:12.5px;margin-top:4px">${a.matches}场 · ${a.rounds}R</div>
            </div>
          </div>
        </div>

        <div class="card" style="border-top:3px solid var(--t-color)">
          <div class="card-b" style="display:flex;align-items:center;justify-content:space-between;gap:12px">
            <div style="display:flex;align-items:center;gap:10px">
              ${playerAvatar(b, 'lg', '#e5a443')}
              <div>
                <a href="#/player/${encodeURIComponent(b.id)}" style="font-size:19px;font-weight:800">${esc(b.name)}</a>
                <div style="display:flex;align-items:center;gap:6px;margin-top:3px;flex-wrap:wrap"><span class="tag-pill" title="全赛事 MEI Rating 第 ${rankById.get(b.id)} 名">排名 ${rankHtml(rankById.get(b.id), { prefix: '#' })}</span>${teamChip(tB, { size: 'sm' })} ${roleBadge(b.role)}</div>
              </div>
            </div>
            <div style="text-align:right">
              ${ratingBadge(b.rating)}
              <div class="txt-muted mono" style="font-size:12.5px;margin-top:4px">${b.matches}场 · ${b.rounds}R</div>
            </div>
          </div>
        </div>
      </div>

      <div class="card" style="margin-bottom:14px">
        <div class="card-b" style="display:flex;align-items:center;justify-content:center;gap:16px;flex-wrap:wrap">
          <span class="txt-sec">本届直接交手对枪账（H2H）：</span>
          ${(h2h[0] || h2h[1]) ? `
            <strong class="txt-ct">${esc(a.name)} ${h2h[0]}</strong>
            <span class="txt-muted">:</span>
            <strong class="txt-t">${h2h[1]} ${esc(b.name)}</strong>
          ` : '<span class="txt-muted">两位选手在已解析对局中尚未直接对位击杀</span>'}
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-h">
            <h3>六维能力叠加雷达图</h3>
            <div style="font-size:13px;display:flex;gap:10px">
              <span class="txt-ct">● ${esc(a.name)}</span>
              <span class="txt-t">● ${esc(b.name)}</span>
            </div>
          </div>
          <div class="card-b">
            ${renderRadarSvg([
              { radar: a.radar, fill: 'rgba(93,169,233,0.22)', stroke: '#5da9e9' },
              { radar: b.radar, fill: 'rgba(229,164,67,0.20)', stroke: '#e5a443' },
            ], 290)}
          </div>
        </div>

        <div class="card">
          <div class="card-h"><h3>全维度指标逐项对比</h3></div>
          <div class="card-b flush tbl-wrap">
            <table class="dt">
              <thead>
                <tr>
                  <th class="num" style="color:var(--ct-color)">${esc(a.name)}</th>
                  <th style="text-align:center">指标维度</th>
                  <th style="color:var(--t-color)">${esc(b.name)}</th>
                </tr>
              </thead>
              <tbody>
                ${metrics.map(([lbl, va, vb, fmt]) => {
                  const aBetter = va > vb;
                  const bBetter = vb > va;
                  return `
                    <tr>
                      <td class="num mono ${aBetter ? 'txt-good' : 'txt-sec'}">${esc(fmt(va))}</td>
                      <td style="text-align:center" class="txt-muted">${esc(lbl)}</td>
                      <td class="mono ${bBetter ? 'txt-good' : 'txt-sec'}">${esc(fmt(vb))}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  };

  selA.addEventListener('change', draw);
  selB.addEventListener('change', draw);
  root.querySelector('#cmpSwap').addEventListener('click', () => {
    const tmp = selA.value;
    selA.value = selB.value;
    selB.value = tmp;
    draw();
  });
  draw();
}
