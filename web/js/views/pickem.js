/**
 * pickem.js — 纯免费、纯浏览器本地 (localStorage) 作业模拟器
 * 自动锁定已解析的真实官方赛果，支持点选剩余小组赛、附加赛与八强淘汰赛胜负。
 */
import { esc, diffHtml, rankHtml } from '../store.js';
import { teamChip, teamMonogram } from '../components/badges.js';
import { renderPlayoffBracketSvg } from '../components/bracketSvg.js';

const STORAGE_KEY = 'meijor_stats_pickem_v1';

function loadSaved() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function saveState(st) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
  } catch { /* ignore */ }
}

export function renderPickem(root, db) {
  const saved = loadSaved();
  const state = {
    groupPicks: saved.groupPicks || {},   // schedule_no -> winner team_id
    playinPicks: saved.playinPicks || {}, // P1..P4 -> winner team_id
    poPicks: saved.poPicks || {},         // QF1..GF -> winner team_id
    dayFilter: 'all',
  };

  const groupMatches = db.overview.schedule.filter(s => s.stage === 'group');

  const teamWrVal = t => (t && t.played > 0 ? Math.round((t.wins / t.played) * 100) : null);
  const teamWrHtml = t => {
    const wr = teamWrVal(t);
    if (wr === null) return '<span class="pk-wr">—</span>';
    const cls = wr >= 60 ? 'hi' : (wr <= 35 ? 'lo' : '');
    return `<span class="pk-wr ${cls}">${wr}%</span>`;
  };
  const teamWrTip = t => {
    if (!t) return '';
    const wr = teamWrVal(t);
    const totR = (t.rf || 0) + (t.ra || 0);
    const rwr = totR > 0 ? Math.round((t.rf / totR) * 100) : 0;
    return `${t.name}：正赛 ${t.wins}胜${t.losses}负（大场胜率 ${wr ?? 0}% · 回合胜率 ${rwr}% · 队均 Rating ${Number(t.avg_rating || 0).toFixed(2)}）`;
  };

  function computeSimStandings() {
    const map = {};
    for (const t of db.teams) {
      map[t.id] = {
        team: t,
        played: 0, wins: 0, losses: 0, pts: 0,
        rf: 0, ra: 0, rd: 0, h2h: {}, h2h_rd: {}, h2h_rf: {},
      };
    }

    for (const m of groupMatches) {
      const ha = m.home_id, ab = m.away_id;
      if (!ha || !ab) continue;
      let winner = null;
      let rfA = 13, rfB = 9;
      if (m.status === 'completed' && m.winner_id) {
        winner = m.winner_id;
        rfA = m.score_a;
        rfB = m.score_b;
      } else if (state.groupPicks[m.no]) {
        winner = state.groupPicks[m.no];
        rfA = winner === ha ? 13 : 9;
        rfB = winner === ab ? 13 : 9;
      }
      if (!winner) continue;

      const A = map[ha], B = map[ab];
      A.played++; B.played++;
      A.rf += rfA; A.ra += rfB; A.rd = A.rf - A.ra;
      B.rf += rfB; B.ra += rfA; B.rd = B.rf - B.ra;
      A.h2h_rd[ab] = (A.h2h_rd[ab] || 0) + (rfA - rfB);
      B.h2h_rd[ha] = (B.h2h_rd[ha] || 0) + (rfB - rfA);
      A.h2h_rf[ab] = (A.h2h_rf[ab] || 0) + rfA;
      B.h2h_rf[ha] = (B.h2h_rf[ha] || 0) + rfB;
      if (winner === ha) {
        A.wins++; A.pts += 3; B.losses++;
        A.h2h[ab] = (A.h2h[ab] || 0) + 1;
        B.h2h[ha] = (B.h2h[ha] || 0) - 1;
      } else {
        B.wins++; B.pts += 3; A.losses++;
        B.h2h[ha] = (B.h2h[ha] || 0) + 1;
        A.h2h[ab] = (A.h2h[ab] || 0) - 1;
      }
    }

    const resolveH2HTie = (bucket) => {
      if (bucket.length <= 1) return bucket;
      const ids = new Set(bucket.map(x => x.team.id));
      for (const field of ['h2h', 'h2h_rd', 'h2h_rf']) {
        const subMap = new Map();
        for (const x of bucket) {
          let val = 0;
          for (const o of ids) {
            if (o !== x.team.id) val += (x[field][o] || 0);
          }
          if (!subMap.has(val)) subMap.set(val, []);
          subMap.get(val).push(x);
        }
        if (subMap.size > 1) {
          return Array.from(subMap.keys())
            .sort((a, b) => b - a)
            .flatMap(v => resolveH2HTie(subMap.get(v)));
        }
      }
      return bucket.slice().sort((a, b) =>
        (b.rf - a.rf) || ((b.team.avg_rating || 0) - (a.team.avg_rating || 0)) || a.team.slot.localeCompare(b.team.slot)
      );
    };

    const out = {};
    for (const grp of ['A', 'B']) {
      const list = Object.values(map).filter(x => x.team.group === grp);
      const bucketMap = new Map();
      list.forEach(x => {
        const k = `${x.pts}|${x.rd}`;
        if (!bucketMap.has(k)) bucketMap.set(k, { pts: x.pts, rd: x.rd, items: [] });
        bucketMap.get(k).items.push(x);
      });
      const ranked = Array.from(bucketMap.values())
        .sort((a, b) => (b.pts - a.pts) || (b.rd - a.rd))
        .flatMap(g => resolveH2HTie(g.items));
      out[grp] = ranked.map((x, idx) => ({ ...x, rank: idx + 1, zone: idx < 2 ? 'direct' : 'playin' }));
    }
    return out;
  }

  function draw() {
    saveState({ groupPicks: state.groupPicks, playinPicks: state.playinPicks, poPicks: state.poPicks });
    const st = computeSimStandings();
    const sA = st.A, sB = st.B;

    const schedByRound = {};
    (db.overview.schedule || []).forEach(sc => {
      if (sc.stage === 'playin' || sc.stage === 'playoffs') {
        schedByRound[String(sc.round || '').replace(/^S3 · /, '')] = sc;
      }
    });
    const realWinner = rKey => {
      const m = schedByRound[rKey];
      if (m && m.status === 'completed' && m.winner_id && m.series_status !== 'live') {
        return db.teamById.get(m.winner_id) || null;
      }
      return null;
    };

    const piDefs = [
      { id: 'P1', label: '12/25 18:00 · A3 vs B6', a: sA[2]?.team, b: sB[5]?.team },
      { id: 'P2', label: '12/25 21:00 · B3 vs A6', a: sB[2]?.team, b: sA[5]?.team },
      { id: 'P3', label: '12/26 18:00 · A4 vs B5', a: sA[3]?.team, b: sB[4]?.team },
      { id: 'P4', label: '12/26 21:00 · B4 vs A5', a: sB[3]?.team, b: sA[4]?.team },
    ];
    const piWin = {};
    piDefs.forEach(pm => {
      const rw = realWinner(pm.id);
      if (rw) {
        piWin[pm.id] = rw;
        state.playinPicks[pm.id] = rw.id;
        return;
      }
      const pk = state.playinPicks[pm.id];
      if (pk && (pk === pm.a?.id || pk === pm.b?.id)) piWin[pm.id] = db.teamById.get(pk);
    });

    const qfDefs = [
      { id: 'QF1', label: '12/27 18:00 · 上半区', a: (schedByRound.QF1?.home_id ? db.teamById.get(schedByRound.QF1.home_id) : sA[0]?.team), b: (schedByRound.QF1?.away_id ? db.teamById.get(schedByRound.QF1.away_id) : piWin.P4) },
      { id: 'QF2', label: '12/27 21:00 · 上半区', a: (schedByRound.QF2?.home_id ? db.teamById.get(schedByRound.QF2.home_id) : sB[1]?.team), b: (schedByRound.QF2?.away_id ? db.teamById.get(schedByRound.QF2.away_id) : piWin.P2) },
      { id: 'QF3', label: '12/28 18:00 · 下半区', a: (schedByRound.QF3?.home_id ? db.teamById.get(schedByRound.QF3.home_id) : sB[0]?.team), b: (schedByRound.QF3?.away_id ? db.teamById.get(schedByRound.QF3.away_id) : piWin.P3) },
      { id: 'QF4', label: '12/28 21:00 · 下半区', a: (schedByRound.QF4?.home_id ? db.teamById.get(schedByRound.QF4.home_id) : sA[1]?.team), b: (schedByRound.QF4?.away_id ? db.teamById.get(schedByRound.QF4.away_id) : piWin.P1) },
    ];
    const poWin = {}, poLose = {};
    const resolvePair = def => {
      const rw = realWinner(def.id);
      if (rw && def.a && def.b && (rw.id === def.a.id || rw.id === def.b.id)) {
        poWin[def.id] = rw;
        poLose[def.id] = rw.id === def.a.id ? def.b : def.a;
        state.poPicks[def.id] = rw.id;
        return;
      }
      const pk = state.poPicks[def.id];
      if (pk && (pk === def.a?.id || pk === def.b?.id)) {
        poWin[def.id] = db.teamById.get(pk);
        poLose[def.id] = pk === def.a?.id ? def.b : def.a;
      }
    };
    qfDefs.forEach(resolvePair);

    const sfDefs = [
      { id: 'SF1', label: '12/29 18:00 · 半决赛 1', a: poWin.QF1, b: poWin.QF2 },
      { id: 'SF2', label: '12/29 21:00 · 半决赛 2', a: poWin.QF3, b: poWin.QF4 },
    ];
    sfDefs.forEach(resolvePair);

    const finalDefs = [
      { id: '3RD', label: '12/30 18:00 · 季军赛 (BO3)', a: poLose.SF1, b: poLose.SF2 },
      { id: 'GF', label: '12/30 21:00 · 总决赛 (BO5)', a: poWin.SF1, b: poWin.SF2 },
    ];
    finalDefs.forEach(resolvePair);

    const bracketSlots = {
      P1_A: `A3 · ${sA[2]?.team.name}`, P1_B: `B6 · ${sB[5]?.team.name}`,
      P2_A: `B3 · ${sB[2]?.team.name}`, P2_B: `A6 · ${sA[5]?.team.name}`,
      P3_A: `A4 · ${sA[3]?.team.name}`, P3_B: `B5 · ${sB[4]?.team.name}`,
      P4_A: `B4 · ${sB[3]?.team.name}`, P4_B: `A5 · ${sA[4]?.team.name}`,
      QF1_A: `A1 · ${qfDefs[0].a?.name || sA[0]?.team.name}`, QF1_B: qfDefs[0].b?.name || 'P4 胜者',
      QF2_A: `B2 · ${qfDefs[1].a?.name || sB[1]?.team.name}`, QF2_B: qfDefs[1].b?.name || 'P2 胜者',
      QF3_A: `B1 · ${qfDefs[2].a?.name || sB[0]?.team.name}`, QF3_B: qfDefs[2].b?.name || 'P3 胜者',
      QF4_A: `A2 · ${qfDefs[3].a?.name || sA[1]?.team.name}`, QF4_B: qfDefs[3].b?.name || 'P1 胜者',
      SF1_A: poWin.QF1?.name || 'QF1 胜者', SF1_B: poWin.QF2?.name || 'QF2 胜者',
      SF2_A: poWin.QF3?.name || 'QF3 胜者', SF2_B: poWin.QF4?.name || 'QF4 胜者',
      GF_A: poWin.SF1?.name || 'SF1 胜者', GF_B: poWin.SF2?.name || 'SF2 胜者',
      R3_A: poLose.SF1?.name || 'SF1 负者', R3_B: poLose.SF2?.name || 'SF2 负者',
    };

    const filteredGroup = groupMatches.filter(m =>
      state.dayFilter === 'all' ||
      (state.dayFilter === 'remaining' && m.status !== 'completed') ||
      m.date === state.dayFilter
    );

    const renderStandTbl = (grp, rows) => `
      <div class="card">
        <div class="card-h"><h3>模拟 ${grp} 组积分榜</h3><span class="card-h-sub">已锁定真实赛果 · 队名旁为当前真实胜率</span></div>
        <div class="card-b flush tbl-wrap">
          <table class="dt">
            <thead><tr><th class="rank-cell">#</th><th>战队</th><th class="num">胜-负</th><th class="num">模拟胜率</th><th class="num">模拟净胜</th><th class="num">积分</th></tr></thead>
            <tbody>
              ${rows.map(r => {
                const simWr = r.played > 0 ? `${Math.round((r.wins / r.played) * 100)}%` : '—';
                return `
                  <tr class="zone-${r.zone}">
                    <td class="rank-cell">${rankHtml(r.rank)}</td>
                    <td><span style="display:inline-flex;align-items:center;gap:6px">${teamChip(r.team)}${teamWrHtml(r.team)}</span></td>
                    <td class="num">${r.wins}-${r.losses}</td>
                    <td class="num mono txt-sec">${simWr}</td>
                    <td class="num">${diffHtml(r.rd)}</td>
                    <td class="num"><strong>${r.pts}</strong></td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const renderKnockoutCards = (defs, storeMap, kind) => defs.map(d => {
      const picked = storeMap[d.id];
      return `
        <div class="pk-card">
          <div class="pk-meta"><strong>${esc(d.id)}</strong><span>${esc(d.label)}</span></div>
          <div class="pk-btns">
            <button type="button" class="pk-btn ${picked && d.a && picked === d.a.id ? 'is-picked' : ''}" data-kind="${kind}" data-id="${d.id}" data-pick="${d.a?.id || ''}" title="${esc(teamWrTip(d.a))}" ${!d.a ? 'disabled' : ''}>
              ${d.a ? `${teamMonogram(d.a, 'sm')}<span class="pk-tname">${esc(d.a.name)}</span>${teamWrHtml(d.a)}` : '<span class="txt-muted">待定</span>'}
            </button>
            <button type="button" class="pk-btn ${picked && d.b && picked === d.b.id ? 'is-picked' : ''}" data-kind="${kind}" data-id="${d.id}" data-pick="${d.b?.id || ''}" title="${esc(teamWrTip(d.b))}" ${!d.b ? 'disabled' : ''}>
              ${d.b ? `${teamMonogram(d.b, 'sm')}<span class="pk-tname">${esc(d.b.name)}</span>${teamWrHtml(d.b)}` : '<span class="txt-muted">待定</span>'}
            </button>
          </div>
        </div>
      `;
    }).join('');

    root.innerHTML = `
      <div class="filter-bar">
        <div>
          <strong>纯前端免费作业模拟</strong>
          <span class="txt-muted" style="font-size:13.5px;margin-left:8px">仅保存在你的本地浏览器，无任何赌博、赔率或商业功能</span>
        </div>
        <div style="margin-left:auto;display:flex;gap:8px;flex-wrap:wrap">
          ${poWin.GF ? `<span class="tag-pill direct" style="font-size:13.5px;padding:4px 10px">🏆 你的模拟总冠军：${esc(poWin.GF.name)}</span>` : ''}
          <button type="button" class="btn" id="pkReset">重置全部选择</button>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:14px">
        ${renderStandTbl('A', sA)}
        ${renderStandTbl('B', sB)}
      </div>

      <div class="card" style="margin-bottom:14px">
        <div class="card-h">
          <h3>步骤 1：点选剩余小组赛胜负（已完赛场次自动锁定）</h3>
          <div class="tabs" id="pkDayTabs">
            <button type="button" class="tab-btn ${state.dayFilter === 'all' ? 'is-active' : ''}" data-day="all">全部 30 场</button>
            <button type="button" class="tab-btn ${state.dayFilter === 'remaining' ? 'is-active' : ''}" data-day="remaining">仅未打场次</button>
            <button type="button" class="tab-btn ${state.dayFilter === '2026-12-23' ? 'is-active' : ''}" data-day="2026-12-23">12/23 Day2</button>
            <button type="button" class="tab-btn ${state.dayFilter === '2026-12-24' ? 'is-active' : ''}" data-day="2026-12-24">12/24 Day3</button>
          </div>
        </div>
        <div class="card-b">
          <div class="grid-3">
            ${filteredGroup.map(m => {
              const ta = db.teamById.get(m.home_id);
              const tb = db.teamById.get(m.away_id);
              const locked = m.status === 'completed';
              const winId = locked ? m.winner_id : state.groupPicks[m.no];
              return `
                <div class="pk-card ${locked ? 'locked' : ''}">
                  <div class="pk-meta">
                    <span>#${String(m.no).padStart(2, '0')} ${esc(m.date.slice(5))} ${esc(m.time)} · ${esc(m.round)}</span>
                    <span>${locked ? `<strong class="txt-good">已锁 ${m.score_a}:${m.score_b}</strong>` : '点击预测'}</span>
                  </div>
                  <div class="pk-btns">
                    <button type="button" class="pk-btn ${locked && winId === ta?.id ? 'is-locked-win' : (!locked && winId === ta?.id ? 'is-picked' : '')}"
                      data-kind="group" data-id="${m.no}" data-pick="${ta?.id || ''}" title="${esc(teamWrTip(ta))}" ${locked ? 'disabled' : ''}>
                      ${teamMonogram(ta, 'sm')}<span class="pk-tname">${esc(ta?.name || m.home_label)}</span>${teamWrHtml(ta)}
                    </button>
                    <button type="button" class="pk-btn ${locked && winId === tb?.id ? 'is-locked-win' : (!locked && winId === tb?.id ? 'is-picked' : '')}"
                      data-kind="group" data-id="${m.no}" data-pick="${tb?.id || ''}" title="${esc(teamWrTip(tb))}" ${locked ? 'disabled' : ''}>
                      ${teamMonogram(tb, 'sm')}<span class="pk-tname">${esc(tb?.name || m.away_label)}</span>${teamWrHtml(tb)}
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>

      <div class="card" style="margin-bottom:14px">
        <div class="card-h"><h3>步骤 2：附加赛 & 淘汰赛点选推演</h3><span class="card-h-sub">按默认顺位映射，点选胜队自动晋级下一轮</span></div>
        <div class="card-b">
          <div class="kpi-lbl" style="margin-bottom:6px">附加晋级赛（12/25–26 · BO3）</div>
          <div class="grid-4" style="margin-bottom:14px">${renderKnockoutCards(piDefs, state.playinPicks, 'playin')}</div>

          <div class="kpi-lbl" style="margin-bottom:6px">八强赛（12/27–28 · BO3）</div>
          <div class="grid-4" style="margin-bottom:14px">${renderKnockoutCards(qfDefs, state.poPicks, 'po')}</div>

          <div class="grid-2">
            <div>
              <div class="kpi-lbl" style="margin-bottom:6px">半决赛（12/29 · BO3）</div>
              <div class="grid-2">${renderKnockoutCards(sfDefs, state.poPicks, 'po')}</div>
            </div>
            <div>
              <div class="kpi-lbl" style="margin-bottom:6px">决战日（12/30 · 季军 BO3 / 总决赛 BO5）</div>
              <div class="grid-2">${renderKnockoutCards(finalDefs, state.poPicks, 'po')}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-h"><h3>模拟晋级树预览</h3></div>
        <div class="card-b flush">${renderPlayoffBracketSvg(bracketSlots)}</div>
      </div>
    `;

    root.querySelectorAll('#pkDayTabs .tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.dayFilter = btn.dataset.day;
        draw();
      });
    });

    root.querySelectorAll('.pk-btn:not(:disabled)').forEach(btn => {
      btn.addEventListener('click', () => {
        const { kind, id, pick } = btn.dataset;
        if (!pick) return;
        if (kind === 'group') {
          if (state.groupPicks[id] === pick) delete state.groupPicks[id];
          else state.groupPicks[id] = pick;
        } else if (kind === 'playin') {
          if (state.playinPicks[id] === pick) delete state.playinPicks[id];
          else state.playinPicks[id] = pick;
        } else if (kind === 'po') {
          if (state.poPicks[id] === pick) delete state.poPicks[id];
          else state.poPicks[id] = pick;
        }
        draw();
      });
    });

    root.querySelector('#pkReset').addEventListener('click', () => {
      state.groupPicks = {};
      state.playinPicks = {};
      state.poPicks = {};
      draw();
    });
  }

  draw();
}
