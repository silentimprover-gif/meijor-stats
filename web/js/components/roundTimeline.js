/**
 * roundTimeline.js — 经典 HLTV 双行胜负图标回合历史图（上行 Team A / 下行 Team B）+ 悬停战术透视器
 */
import { esc } from '../store.js';
import { teamMonogram } from './badges.js';

function reasonIcon(reason, side) {
  const r = String(reason || '').toLowerCase();
  if (r.includes('defuse')) return { ico: '✂', title: 'CT 拆包获胜' };
  if (r.includes('bombed') || r.includes('target_bombed')) return { ico: '💣', title: 'T 爆破获胜' };
  if (r.includes('saved') || r.includes('time')) return { ico: '⏱', title: 'CT 拖时获胜' };
  return { ico: side === 'CT' ? '🛡' : '⚔', title: side === 'CT' ? 'CT 歼灭获胜' : 'T 歼灭获胜' };
}

function bucketShort(b) {
  if (b === 'Pistol') return '手枪';
  if (b === 'Default') return '默认';
  if (b === 'SetStrat') return '既定';
  if (b === 'Force_HalfBuy') return '半强';
  return b || '—';
}

export function renderRoundTimeline(match, teamById) {
  const teamA = teamById.get(match.team_a_id);
  const teamB = teamById.get(match.team_b_id);
  const halves = [
    match.rounds.filter(r => r.half === 1),
    match.rounds.filter(r => r.half === 2),
    match.rounds.filter(r => r.half >= 3),
  ].filter(arr => arr.length > 0);

  const renderHalf = list => `
    <div class="rh-half-block">
      ${list.map(rd => {
        const aWon = rd.winner_team_id === match.team_a_id;
        const { ico, title } = reasonIcon(rd.reason, rd.winner_side);
        const sideCls = rd.winner_side === 'CT' ? 'txt-ct' : 'txt-t';
        return `
          <div class="rh-col" data-round="${rd.round}" role="button" tabindex="0" title="R${rd.round} · ${esc(title)}">
            <div class="rh-slot ${aWon ? sideCls : ''}">${aWon ? ico : ''}</div>
            <div class="rh-mid-line"></div>
            <div class="rh-slot ${!aWon ? sideCls : ''}">${!aWon ? ico : ''}</div>
            <div class="rh-rnum">${rd.round}</div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  return `
    <div class="rh-wrap">
      <div class="rh-board">
        <div class="rh-grid">
          <div class="rh-team-col">
            <div class="rh-team-row">${teamMonogram(teamA, 'sm')}<span>${esc(teamA?.name || 'A')}</span></div>
            <div class="rh-team-row">${teamMonogram(teamB, 'sm')}<span>${esc(teamB?.name || 'B')}</span></div>
            <div class="rh-rnum" style="text-align:right">回合</div>
          </div>
          ${halves.map(renderHalf).join('')}
        </div>
      </div>
      <div class="round-inspector" id="roundInspector">
        ${renderRoundDetail(match.rounds[0], teamById)}
      </div>
    </div>
  `;
}

export function renderRoundDetail(rd, teamById) {
  if (!rd) return '<div class="txt-muted">暂无回合数据</div>';
  const tTeam = teamById.get(rd.t_team_id);
  const ctTeam = teamById.get(rd.ct_team_id);
  const wTeam = teamById.get(rd.winner_team_id);
  const { title } = reasonIcon(rd.reason, rd.winner_side);
  const ok = rd.opening_kill;
  const cw = rd.clutch_win;
  const hasTelemetry = Boolean(rd.t_equip || rd.ct_equip || rd.duration_sec);

  if (!hasTelemetry) {
    return `
      <div class="ri-head">
        <div>
          <strong>第 ${rd.round} 回合</strong>
          <span class="tag-pill" style="margin-left:6px">${rd.half === 1 ? '上半场' : (rd.half === 2 ? '下半场' : '加时')}</span>
          ${rd.round === 1 || rd.round === 13 ? '<span class="tag-pill bo" style="margin-left:4px">手枪局</span>' : ''}
        </div>
        <div>
          胜方：<strong class="${rd.winner_side === 'CT' ? 'txt-ct' : 'txt-t'}">${esc(wTeam?.name || rd.winner_team_id)} (${rd.winner_side})</strong>
          <span class="txt-muted" style="margin-left:6px">${esc(title)}</span>
        </div>
      </div>
      <div class="ri-grid">
        <div class="ri-side t">
          <strong class="txt-t">T 进攻方 · ${esc(tTeam?.name || rd.t_team_id)}</strong>
          <div class="txt-muted" style="margin-top:2px">${rd.winner_side === 'T' ? `本回合取胜（${esc(title)}）` : '本回合落败'}</div>
        </div>
        <div class="ri-side ct">
          <strong class="txt-ct">CT 防守方 · ${esc(ctTeam?.name || rd.ct_team_id)}</strong>
          <div class="txt-muted" style="margin-top:2px">${rd.winner_side === 'CT' ? `本回合取胜（${esc(title)}）` : '本回合落败'}</div>
        </div>
      </div>
    `;
  }

  return `
    <div class="ri-head">
      <div>
        <strong>第 ${rd.round} 回合</strong>
        <span class="tag-pill" style="margin-left:6px">${rd.half === 1 ? '上半场' : (rd.half === 2 ? '下半场' : '加时')}</span>
        <span class="tag-pill" style="margin-left:4px">${rd.duration_sec}s</span>
      </div>
      <div>
        胜方：<strong class="${rd.winner_side === 'CT' ? 'txt-ct' : 'txt-t'}">${esc(wTeam?.name || rd.winner_team_id)} (${rd.winner_side})</strong>
        <span class="txt-muted" style="margin-left:6px">${esc(title)}</span>
      </div>
    </div>

    <div class="ri-grid">
      <div class="ri-side t">
        <div style="display:flex;justify-content:space-between;margin-bottom:3px">
          <strong class="txt-t">T · ${esc(tTeam?.name || rd.t_team_id)}</strong>
          <span class="mono txt-muted">装备 ¥${rd.t_equip}</span>
        </div>
        <div>经济：<strong>${esc(rd.t_buy)}</strong></div>
        <div>三轨战术：<span class="tag-pill">${bucketShort(rd.t_bucket)}</span> ${esc(rd.t_sub)} <span class="txt-muted">(${esc(rd.t_form)})</span></div>
        <div class="txt-muted" style="margin-top:2px">道具伤害：${rd.t_ud}</div>
      </div>

      <div class="ri-side ct">
        <div style="display:flex;justify-content:space-between;margin-bottom:3px">
          <strong class="txt-ct">CT · ${esc(ctTeam?.name || rd.ct_team_id)}</strong>
          <span class="mono txt-muted">装备 ¥${rd.ct_equip}</span>
        </div>
        <div>经济：<strong>${esc(rd.ct_buy)}</strong></div>
        <div>三轨战术：<span class="tag-pill">${bucketShort(rd.ct_bucket)}</span> ${esc(rd.ct_sub)} <span class="txt-muted">(${esc(rd.ct_setup)})</span></div>
        <div class="txt-muted" style="margin-top:2px">道具伤害：${rd.ct_ud}</div>
      </div>
    </div>

    <div class="ri-events">
      ${ok ? `<span>首杀：<strong class="${ok.atk_side === 'CT' ? 'txt-ct' : 'txt-t'}">${esc(ok.atk)}</strong> (${esc(ok.wpn)}${ok.hs ? '·爆头' : ''}) 击杀 ${esc(ok.vic)} · ${ok.sec}s</span>` : '<span>首杀：无</span>'}
      ${rd.plant_site ? `<span>下包：<strong>${esc(rd.plant_site)} 点</strong> (${rd.plant_sec}s)</span>` : '<span>下包：未安放</span>'}
      ${cw ? `<span class="txt-good">残局获胜：${esc(cw.player)} (${cw.side}) 1v${cw.vs}</span>` : ''}
      ${(rd.multi_kills || []).map(mk => `<span class="txt-good">多杀亮点：${esc(mk.player)} ${mk.kills}K</span>`).join('')}
    </div>
  `;
}

export function bindRoundTimeline(container, match, teamById) {
  const cols = container.querySelectorAll('.rh-col');
  const inspector = container.querySelector('#roundInspector');
  if (!cols.length || !inspector) return;
  const byRound = new Map(match.rounds.map(r => [String(r.round), r]));
  cols[0].classList.add('is-selected');
  cols.forEach(el => {
    const show = () => {
      cols.forEach(c => c.classList.remove('is-selected'));
      el.classList.add('is-selected');
      inspector.innerHTML = renderRoundDetail(byRound.get(el.dataset.round), teamById);
    };
    el.addEventListener('click', show);
    el.addEventListener('mouseenter', show);
  });
}
