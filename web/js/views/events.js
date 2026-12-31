/**
 * events.js — HLTV「赛事活动」大板块（支持多届赛事按年份切换：2026 妹JOR S3 / 2026 妹力对决 S2 / 2026 全年汇总）
 */
import {
  esc, ratingBadge, diffHtml, pctStr, rankHtml, sortTeamsOfficial,
  renderSeasonFilterBar, bindSeasonFilterBar, setActiveSeasonId, getSeasonsForYear, getActiveYearId,
} from '../store.js';
import { teamChip, teamMonogram, roleBadge, playerAvatar } from '../components/badges.js';
import { renderPlayoffBracketSvg } from '../components/bracketSvg.js';

function renderEventDirectory(db) {
  const list = getSeasonsForYear(getActiveYearId());
  if (list.length <= 1) return '';
  return `
    <div class="event-dir-grid" aria-label="历届赛事切换卡片">
      ${list.map(se => {
        const active = se.id === db.seasonId;
        const bCls = se.status === 'live' ? 'is-live' : (se.status === 'archive' ? 'is-all' : 'is-done');
        return `
          <button type="button" class="ev-dir-card ${active ? 'is-active' : ''}" data-ev-switch="${esc(se.id)}">
            <div class="ev-dir-top">
              <span class="ev-dir-title">${esc(se.label)}</span>
              <span class="sf-badge ${bCls}">${esc(se.status_label)}</span>
            </div>
            <div class="ev-dir-meta">
              <span class="mono">${esc(se.dates)}</span>
              <span>${se.matches}/${se.total_scheduled} 场 · ${se.rounds}R</span>
              <span>${esc(se.prize_pool)}</span>
              ${se.champion ? `<span class="txt-good">🏆 ${esc(se.champion)}</span>` : ''}
            </div>
          </button>
        `;
      }).join('')}
    </div>
  `;
}

function renderEventBanner(db) {
  const t = db.overview.tournament;
  const s = db.overview.summary;
  const isS2 = db.seasonId === '2026-s2';
  const isAll = db.seasonId === '2026-all';
  const isDone = isS2 || db.season?.status === 'completed' || Boolean(t.champion_name);
  const pillCls = isAll ? 'pill-live is-all' : (isDone ? 'pill-live is-done' : 'pill-live');
  const pillTxt = isS2 ? '已完赛 · ARCHIVE' : (isAll ? '年度合并 · 2026 ALL' : (isDone ? '已收官 · 冠军诞生' : '进行中 · LIVE'));
  const ctaHtml = isS2
    ? `<a href="#/match/s2_m22" class="btn primary">查看 S2 总决赛战报 →</a>`
    : (isAll
      ? `<a href="#/stats/players" class="btn primary">查看 2026 全年选手榜 →</a>`
      : (isDone
        ? `<a href="#/match/m42" class="btn primary">查看 S3 总决赛战报 →</a>`
        : `<a href="#/matches/pickem" class="btn primary">进入免费作业模拟 →</a>`));

  return `
    <div class="event-hub-banner">
      <div class="ehb-top">
        <div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <span class="${pillCls}">${pillTxt}</span>
            <span class="mono" style="font-size:12.5px;color:#9eb2c6">${esc(t.data_source || 'CS2 线上邀请赛 · 第三方统计专题')}</span>
          </div>
          <h1 class="ehb-title" style="margin-top:4px">${esc(t.name)}</h1>
          <div class="ehb-sub">${esc(t.subtitle || `${s.total_players} 位选手 · ${s.total_teams} 支战队 · 小组赛 BO1 → 附加赛 BO3 → 八强点菜单败 → 总决赛 BO5`)}</div>
        </div>
        ${ctaHtml}
      </div>

      <div class="ehb-facts">
        <div><div class="ehb-fact-lbl">比赛日期</div><div class="ehb-fact-val mono">${esc(t.dates)}</div></div>
        <div><div class="ehb-fact-lbl">比赛形式</div><div class="ehb-fact-val">${esc(t.location)}</div></div>
        <div><div class="ehb-fact-lbl">总奖金池</div><div class="ehb-fact-val mono" style="color:#facc15">${esc(t.prize_pool)}</div></div>
        <div><div class="ehb-fact-lbl">${t.champion_name ? '赛事总冠军' : '参赛规模'}</div><div class="ehb-fact-val">${t.champion_name ? `🏆 ${esc(t.champion_name)}` : `${s.total_teams} 战队 / ${s.total_players} 选手`}</div></div>
        <div><div class="ehb-fact-lbl">收录场次</div><div class="ehb-fact-val mono">${s.parsed_matches} / ${s.total_scheduled} 场 (${s.total_rounds} R)</div></div>
      </div>
    </div>
  `;
}

function renderEventSubnav(active, db) {
  const s = db.overview.summary;
  const t = db.overview.tournament;
  const tabs = [
    { key: 'overview', label: '赛事总览', href: '#/events' },
    { key: 'brackets', label: '对阵与淘汰赛树', href: '#/events/brackets' },
    { key: 'teams', label: `参赛战队 (${db.teams.length})`, href: '#/events/teams' },
    { key: 'matches', label: `赛程与赛果 (${s.total_scheduled})`, href: '#/events/matches' },
    { key: 'prizes', label: `奖金分配 (${t.prize_pool})`, href: '#/events/prizes' },
    { key: 'stats', label: '赛事数据 & MVP', href: '#/events/stats' },
  ];
  return `
    <nav class="subnav" aria-label="赛事活动子版块">
      ${tabs.map(tb => `<a href="${tb.href}" class="${active === tb.key ? 'is-active' : ''}">${esc(tb.label)}</a>`).join('')}
    </nav>
  `;
}

function renderStandTable(grp, rows, subText = '前2直晋八强 · 3-6进附加赛') {
  return `
    <div class="box">
      <div class="card-h"><h3>${grp} 组积分榜</h3><span class="card-h-sub">${esc(subText)}</span></div>
      <div class="card-b flush tbl-wrap">
        <table class="dt">
          <thead><tr><th class="rank-cell">#</th><th>Team</th><th class="num">W-L</th><th class="num">回合</th><th class="num">净胜</th><th class="num">Pts</th></tr></thead>
          <tbody>
            ${rows.map(r => `
              <tr class="zone-${r.zone}">
                <td class="rank-cell">${rankHtml(r.rank)}</td>
                <td>${teamChip({ id: r.team_id, name: r.name, tag: r.tag, color: r.color }, { size: 'sm' })}</td>
                <td class="num">${r.wins}-${r.losses}</td>
                <td class="num mono txt-sec">${r.rf}:${r.ra}</td>
                <td class="num">${diffHtml(r.rd)}</td>
                <td class="num"><strong>${r.pts}</strong></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderS2PlayoffBracket(db) {
  const byId = new Map((db.overview.schedule || []).filter(m => m.match_id).map(m => [m.match_id, m]));
  const card = (mid, title, isGf = false) => {
    const m = byId.get(mid);
    if (!m) return '';
    const aWin = m.winner_id === m.home_id;
    return `
      <a href="#/match/${encodeURIComponent(mid)}" class="s2-br-card ${isGf ? 'is-gf' : ''}">
        <div class="s2-br-card-h"><span>${esc(title)}</span><span class="mono">${esc(m.date.slice(5))} · ${esc(m.bo)}</span></div>
        <div class="s2-br-row ${aWin ? 'is-win' : 'is-lose'}">
          <span>${esc(m.home_label)}</span>
          <span class="s2-br-score ${aWin ? 'txt-good' : ''}">${m.score_a}</span>
        </div>
        <div class="s2-br-row ${!aWin ? 'is-win' : 'is-lose'}">
          <span>${esc(m.away_label)}</span>
          <span class="s2-br-score ${!aWin ? 'txt-good' : ''}">${m.score_b}</span>
        </div>
      </a>
    `;
  };

  return `
    <div class="box" style="margin-bottom:10px">
      <div class="card-h">
        <h2>CS2 妹力对决 S2 · 六强双败淘汰赛完整对阵树</h2>
        <span class="card-h-sub">全程 BO3 双败 · 点击任意场次查看逐图比分、BP 与选手数据</span>
      </div>
      <div class="s2-br-section">
        <div class="s2-br-lane-title">UPPER BRACKET · 胜者组 & 总决赛</div>
        <div class="s2-br-grid">
          <div class="s2-br-col">
            <div class="s2-br-col-h">胜者组首轮 (UB R1)</div>
            ${card('s2_m13', '胜者组首轮 #1')}
            ${card('s2_m14', '胜者组首轮 #2')}
          </div>
          <div class="s2-br-col">
            <div class="s2-br-col-h">胜者组半决赛 (UB SF)</div>
            ${card('s2_m15', '胜者组半决赛 #1')}
            ${card('s2_m16', '胜者组半决赛 #2')}
          </div>
          <div class="s2-br-col">
            <div class="s2-br-col-h">胜者组决赛 (UB Final)</div>
            ${card('s2_m19', '胜者组决赛')}
          </div>
          <div class="s2-br-col">
            <div class="s2-br-col-h">总决赛 (Grand Final)</div>
            ${card('s2_m22', '🏆 S2 总决赛', true)}
            <div class="s2-br-champ">
              <div class="s2-br-champ-lbl">S2 CHAMPION · 全胜夺冠</div>
              <div class="s2-br-champ-name">🏆 頔頔大大 (6-0)</div>
              <div class="txt-muted" style="font-size:12px;margin-top:2px">教练 diyy · 奖金 ¥40,000</div>
            </div>
          </div>
        </div>

        <div class="s2-br-lane-title lower">LOWER BRACKET · 败者组突围路径</div>
        <div class="s2-br-grid">
          <div class="s2-br-col">
            <div class="s2-br-col-h">败者组首轮 (LB R1)</div>
            ${card('s2_m17', '败者组首轮 #1')}
            ${card('s2_m18', '败者组首轮 #2')}
          </div>
          <div class="s2-br-col">
            <div class="s2-br-col-h">败者组半决赛 (LB SF)</div>
            ${card('s2_m20', '败者组半决赛')}
          </div>
          <div class="s2-br-col">
            <div class="s2-br-col-h">败者组决赛 (LB Final)</div>
            ${card('s2_m21', '败者组决赛 · 晋级总决赛')}
          </div>
          <div class="s2-br-col">
            <div class="s2-br-col-h">最终四强名次</div>
            <div class="box">
              <div class="card-b" style="font-size:13px;display:flex;flex-direction:column;gap:5px">
                <div>🥇 <strong>冠军</strong>：頔頔大大 (¥40,000)</div>
                <div>🥈 <strong>亚军</strong>：尼孩妹jor冠军 (¥30,000)</div>
                <div>🥉 <strong>季军</strong>：豪色闪光 (¥20,000)</div>
                <div>4️⃣ <strong>殿军</strong>：喵喵队 (¥10,000)</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

export function renderEvents(root, db, sub = 'overview') {
  const active = ['overview', 'brackets', 'teams', 'matches', 'prizes', 'stats'].includes(sub) ? sub : 'overview';
  const { overview, teams, players, teamById } = db;
  const t = overview.tournament;
  const isS2 = db.seasonId === '2026-s2';
  const isAll = db.seasonId === '2026-all';
  const stA = overview.standings?.A || [];
  const stB = overview.standings?.B || [];
  const standSub = isS2 ? '第1直进胜者半决 · 第2-3胜者首轮 · 第4淘汰' : '前2直晋八强 · 3-6进附加赛';

  let bodyHtml = '';

  if (active === 'overview') {
    const stages = t.format_stages || [];
    const stageCols = stages.length === 3 ? 'grid-3' : 'grid-4';
    bodyHtml = `
      <div class="${stageCols}" style="margin-bottom:10px">
        ${stages.map((st, idx) => `
          <div class="box">
            <div class="card-h"><h3>${idx + 1}. ${esc(st.name)}</h3><span class="tag-pill">${esc(st.matches)}</span></div>
            <div class="card-b" style="font-size:13px">
              <div class="mono" style="color:var(--accent-link);font-weight:700;margin-bottom:4px">${esc(st.dates)}</div>
              <div class="txt-sec">${esc(st.format)}</div>
            </div>
          </div>
        `).join('')}
      </div>

      ${(stA.length || stB.length) ? `
        <div class="grid-2" style="margin-bottom:10px">
          ${renderStandTable(isAll ? 'S3 A' : 'A', stA, standSub)}
          ${renderStandTable(isAll ? 'S3 B' : 'B', stB, standSub)}
        </div>
      ` : ''}

      <div class="box">
        <div class="card-h"><h3>正式比赛地图池（${(t.map_pool || []).length} 图）</h3><a href="#/stats/maps" class="inline-link" style="font-size:13px">查看完整地图攻防拆解 →</a></div>
        <div class="card-b">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(115px,1fr));gap:6px">
            ${(t.map_pool || []).map(code => {
              const mpStat = overview.maps.find(m => m.map === code);
              const slug = code.replace('de_', '');
              return `
                <div style="background:var(--bg-box-alt);border:1px solid var(--border);border-radius:2px;overflow:hidden;text-align:center">
                  <div class="map-strip-banner compact map-${esc(slug)}"><span>${esc(t.map_labels[code] || code)}</span></div>
                  <div style="padding:5px 4px">
                    <div class="txt-muted" style="font-size:11.5px">${esc(t.map_labels_zh[code] || '')}</div>
                    <div class="mono" style="font-size:12px;margin-top:2px;color:${mpStat ? 'var(--accent-link)' : 'var(--text-muted)'}">
                      ${mpStat ? `${mpStat.matches} 场 (${mpStat.rounds}R)` : '未出场'}
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  } else if (active === 'brackets') {
    if (isS2) {
      bodyHtml = `
        ${renderS2PlayoffBracket(db)}
        <div class="box">
          <div class="card-h"><h3>妹力对决 S2 赛制规则速查</h3></div>
          <div class="card-b prose">
            <ul>
              <li><strong>小组赛（06/22–23）</strong>：8 支战队分为 A/B 两组，每组 4 队进行 BO1 单循环（共 12 场），每组第 4 名淘汰，前 3 名晋级六强双败淘汰赛。</li>
              <li><strong>六强双败淘汰赛（06/24–27）</strong>：全程采用 BO3 赛制（含胜者组首轮、胜者组半决赛、胜者组决赛、败者组首轮/半决赛/决赛及总决赛，共 10 场 BO3 / 23 张地图）。</li>
              <li><strong>最终结果</strong>：頔頔大大从小组赛 3-0 到胜者组全胜，总决赛 2-0（Inferno 13:4 / Ancient 13:6）战胜败者组突围的尼孩妹jor冠军，以 6-0 不败战绩夺得 S2 总冠军。</li>
            </ul>
          </div>
        </div>
      `;
    } else {
      const schedByRound = {};
      (overview.schedule || []).forEach(sc => {
        if (sc.stage === 'playin' || sc.stage === 'playoffs') {
          const rKey = String(sc.round || '').replace(/^S3 · /, '');
          schedByRound[rKey] = sc;
        }
      });
      const winName = rKey => {
        const m = schedByRound[rKey];
        if (!m || m.status !== 'completed' || !m.winner_id || m.series_status === 'live') return null;
        return teamById.get(m.winner_id)?.name || null;
      };
      const loseName = rKey => {
        const m = schedByRound[rKey];
        if (!m || m.status !== 'completed' || !m.winner_id || m.series_status === 'live') return null;
        const lid = m.winner_id === m.home_id ? m.away_id : m.home_id;
        return teamById.get(lid)?.name || null;
      };
      const slotTeam = (rKey, side, prefix, fallback) => {
        const m = schedByRound[rKey];
        const tid = side === 'home' ? m?.home_id : m?.away_id;
        const name = tid ? (teamById.get(tid)?.name || (side === 'home' ? m?.home_label : m?.away_label)) : null;
        if (name) return prefix ? `${prefix} · ${name}` : name;
        return fallback;
      };
      const liveSlots = {
        P1_A: `A3 · ${stA[2]?.name || '待定'}`, P1_B: `B6 · ${stB[5]?.name || '待定'}`,
        P2_A: `B3 · ${stB[2]?.name || '待定'}`, P2_B: `A6 · ${stA[5]?.name || '待定'}`,
        P3_A: `A4 · ${stA[3]?.name || '待定'}`, P3_B: `B5 · ${stB[4]?.name || '待定'}`,
        P4_A: `B4 · ${stB[3]?.name || '待定'}`, P4_B: `A5 · ${stA[4]?.name || '待定'}`,
        QF1_A: slotTeam('QF1', 'home', 'A1', `A1 · ${stA[0]?.name || '待定'}`),
        QF1_B: slotTeam('QF1', 'away', 'P4胜', winName('P4') ? `P4胜 · ${winName('P4')}` : '点菜对手'),
        QF2_A: slotTeam('QF2', 'home', 'B2', `B2 · ${stB[1]?.name || '待定'}`),
        QF2_B: slotTeam('QF2', 'away', 'P2胜', winName('P2') ? `P2胜 · ${winName('P2')}` : '点菜对手'),
        QF3_A: slotTeam('QF3', 'home', 'B1', `B1 · ${stB[0]?.name || '待定'}`),
        QF3_B: slotTeam('QF3', 'away', 'P3胜', winName('P3') ? `P3胜 · ${winName('P3')}` : '点菜对手'),
        QF4_A: slotTeam('QF4', 'home', 'A2', `A2 · ${stA[1]?.name || '待定'}`),
        QF4_B: slotTeam('QF4', 'away', 'P1胜', winName('P1') ? `P1胜 · ${winName('P1')}` : '点菜对手'),
        SF1_A: slotTeam('SF1', 'home', '', winName('QF1') || 'QF1 胜者'),
        SF1_B: slotTeam('SF1', 'away', '', winName('QF2') || 'QF2 胜者'),
        SF2_A: slotTeam('SF2', 'home', '', winName('QF3') || 'QF3 胜者'),
        SF2_B: slotTeam('SF2', 'away', '', winName('QF4') || 'QF4 胜者'),
        GF_A: slotTeam('GF', 'home', '', winName('SF1') || 'SF1 胜者'),
        GF_B: slotTeam('GF', 'away', '', winName('SF2') || 'SF2 胜者'),
        R3_A: slotTeam('3RD', 'home', '', loseName('SF1') || 'SF1 负者'),
        R3_B: slotTeam('3RD', 'away', '', loseName('SF2') || 'SF2 负者'),
      };
      bodyHtml = `
        <div class="box" style="margin-bottom:10px">
          <div class="card-h">
            <h2>附加赛 & 八强单败淘汰赛晋级树（实时积分映射）</h2>
            <a href="#/matches/pickem" class="btn primary">手动推演晋级路径 →</a>
          </div>
          <div class="card-b flush">${renderPlayoffBracketSvg(liveSlots, schedByRound)}</div>
        </div>
        <div class="box">
          <div class="card-h"><h3>晋级与「点菜」抽签规则速查</h3></div>
          <div class="card-b prose">
            <ul>
              <li><strong>小组赛（12/22–24）</strong>：A/B 组各 6 队单循环 BO1，胜 3 分负 0 分；同分先按净胜分（净胜回合差）排序，若净胜分仍相同再按相互胜负关系（H2H）排先后。</li>
              <li><strong>附加晋级赛（12/25–26）</strong>：每组第 3–6 名跨组两两进行 BO3（A3vB6、B3vA6、A4vB5、B4vA5），决出 4 支晋级八强的战队。</li>
              <li><strong>八强 Roll 点“点菜”机制（12/27–30）</strong>：小组前 2（先 A1/B1 Roll 点，再 A2/B2 Roll 点）依次挑选附加赛胜队作为八强对手；半区锁定为 <strong>上半区（A1、B2）</strong> 与 <strong>下半区（B1、A2）</strong>，八强/半决赛/季军赛 BO3，总决赛 BO5。</li>
            </ul>
          </div>
        </div>
      `;
    }
  } else if (active === 'teams') {
    const ordered = sortTeamsOfficial(teams);
    bodyHtml = `
      <div class="grid-3">
        ${ordered.map(tm => `
          <div class="box">
            <div class="card-h">
              <a href="#/team/${encodeURIComponent(tm.id)}" class="team-chip">${teamMonogram(tm, 'sm')}<span class="team-name">${esc(tm.name)}</span></a>
              <span class="tag-pill ${tm.zone === 'direct' ? 'direct' : 'playin'}">${tm.event_rank ? `#${tm.event_rank}` : esc(tm.slot)} · ${tm.wins}-${tm.losses}</span>
            </div>
            <div class="card-b" style="padding:8px 10px">
              <div class="txt-muted" style="font-size:12.5px;margin-bottom:6px;display:flex;justify-content:space-between">
                <span>领队：${esc(tm.captain || '—')}</span>
                <span>教练：${esc(tm.coach || '—')}</span>
              </div>
              ${(tm.roster || []).map(p => `
                <a href="#/player/${encodeURIComponent(p.id)}" style="display:flex;align-items:center;justify-content:space-between;padding:4px 2px;border-top:1px solid var(--border-light);font-size:13.5px">
                  <span style="display:flex;align-items:center;gap:6px;min-width:0">
                    ${playerAvatar(p, 'xs', tm.color)}
                    <strong style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.name)}</strong>
                    ${roleBadge(p.role)}
                  </span>
                  ${ratingBadge(p.rating)}
                </a>
              `).join('')}
            </div>
          </div>
        `).join('')}
      </div>
    `;
  } else if (active === 'matches') {
    const totalSched = overview.summary.total_scheduled;
    const rem = Math.max(0, totalSched - overview.summary.parsed_matches);
    bodyHtml = `
      <div class="box">
        <div class="card-h">
          <h2>本赛事全部 ${totalSched} 场赛程与结果总表</h2>
          <div class="tabs" id="evMatchTabs">
            <button type="button" class="tab-btn is-active" data-st="all">全部 ${totalSched} 场</button>
            <button type="button" class="tab-btn" data-st="completed">已完赛 (${overview.summary.parsed_matches})</button>
            ${rem > 0 ? `<button type="button" class="tab-btn" data-st="upcoming">未开赛 (${rem})</button>` : ''}
          </div>
        </div>
        <div class="card-b flush" id="evMatchBody"></div>
      </div>
    `;
  } else if (active === 'prizes') {
    const pb = t.prize_breakdown || { team: [], mvp: [], coach: [] };
    const hasNotes = pb.team.some(r => r.note);
    bodyHtml = `
      <div class="box" style="margin-bottom:10px">
        <div class="card-h"><h2>总奖金池：${esc(t.prize_pool)}</h2><span class="card-h-sub">${esc(pb.note || '')}</span></div>
        <div class="card-b flush tbl-wrap">
          <table class="dt">
            <thead>
              <tr>
                <th class="rank-cell">#</th>
                <th>战队名次</th>
                <th class="num">奖金 (CNY)</th>
                ${hasNotes ? '<th>备注</th>' : '<th class="num">名额</th><th class="num">小计 (CNY)</th>'}
              </tr>
            </thead>
            <tbody>
              ${pb.team.map((r, i) => {
                const cnt = r.count ?? 1;
                const amt = Number(r.amount || 0);
                return `
                  <tr>
                    <td class="rank-cell">${rankHtml(i + 1)}</td>
                    <td><strong>${esc(r.rank)}</strong></td>
                    <td class="num mono" style="color:${amt > 0 ? 'var(--t-color)' : 'var(--text-muted)'};font-weight:700">${amt > 0 ? `¥${amt.toLocaleString()}` : '—'} ${r.unit ? `(${esc(r.unit)})` : ''}</td>
                    ${hasNotes
                      ? `<td class="txt-sec">${esc(r.note || '—')}</td>`
                      : `<td class="num">${cnt} 队</td><td class="num mono">¥${(amt * cnt).toLocaleString()}</td>`}
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>

      ${(pb.mvp?.length || pb.coach?.length) ? `
        <div class="grid-2">
          ${pb.mvp?.length ? `
            <div class="box">
              <div class="card-h"><h3>选手 MVP 个人奖金（¥10,000）</h3><span class="card-h-sub">按场均评分排名</span></div>
              <div class="card-b flush">
                <table class="dt">
                  <thead><tr><th class="rank-cell">#</th><th>奖项</th><th class="num">奖金 (CNY)</th></tr></thead>
                  <tbody>
                    ${pb.mvp.map((r, i) => `<tr><td class="rank-cell">${rankHtml(i + 1)}</td><td><strong>${esc(r.rank)}</strong></td><td class="num mono txt-good">¥${Number(r.amount || 0).toLocaleString()}</td></tr>`).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          ` : ''}
          ${pb.coach?.length ? `
            <div class="box">
              <div class="card-h"><h3>教练席奖金（¥34,000）</h3><span class="card-h-sub">按战队名次对应</span></div>
              <div class="card-b flush">
                <table class="dt">
                  <thead><tr><th class="rank-cell">#</th><th>奖项</th><th class="num">奖金 (CNY)</th></tr></thead>
                  <tbody>
                    ${pb.coach.map((r, i) => `<tr><td class="rank-cell">${rankHtml(i + 1)}</td><td><strong>${esc(r.rank)}</strong></td><td class="num mono" style="color:var(--accent-link)">¥${Number(r.amount || 0).toLocaleString()} ${r.unit ? `(${esc(r.unit)})` : ''}</td></tr>`).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          ` : ''}
        </div>
      ` : ''}
    `;
  } else if (active === 'stats') {
    const mvpTop10 = players.filter(p => p.rounds >= 15).slice(0, 10);
    const teamTop = teams.slice().sort((a, b) => b.avg_rating - a.avg_rating).slice(0, 6);
    bodyHtml = `
      <div class="grid-2">
        <div class="box">
          <div class="card-h"><h3>赛事 MVP 榜 (TOP 10)</h3><a href="#/stats/players" class="inline-link" style="font-size:12.5px">完整 ${players.length} 人榜 →</a></div>
          <div class="card-b flush tbl-wrap">
            <table class="dt">
              <thead><tr><th class="rank-cell">#</th><th>Player</th><th>Team</th><th class="num">ADR</th><th class="num">KAST</th><th class="num">Rating</th></tr></thead>
              <tbody>
                ${mvpTop10.map((p, i) => `
                  <tr>
                    <td class="rank-cell">${rankHtml(i + 1)}</td>
                    <td><a href="#/player/${encodeURIComponent(p.id)}" class="player-inline">${playerAvatar(p, 'xs', teamById.get(p.team_id)?.color)}<strong>${esc(p.name)}</strong></a></td>
                    <td>${teamChip(teamById.get(p.team_id), { size: 'sm' })}</td>
                    <td class="num">${p.adr.toFixed(1)}</td>
                    <td class="num">${p.kast.toFixed(1)}%</td>
                    <td class="num">${ratingBadge(p.rating)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="col-stack">
          <div class="box">
            <div class="card-h"><h3>队均 Rating TOP 6</h3><a href="#/stats/teams" class="inline-link" style="font-size:12.5px">全部 ${teams.length} 队 →</a></div>
            <div class="card-b flush tbl-wrap">
              <table class="dt">
                <thead><tr><th class="rank-cell">#</th><th>Team</th><th class="num">T% / CT%</th><th class="num">回防率</th><th class="num">队均Rating</th></tr></thead>
                <tbody>
                  ${teamTop.map((tm, i) => `
                    <tr>
                      <td class="rank-cell">${rankHtml(i + 1)}</td>
                      <td>${teamChip(tm, { size: 'sm' })}</td>
                      <td class="num mono"><span class="txt-t">${pctStr(tm.t_win_pct)}</span> / <span class="txt-ct">${pctStr(tm.ct_win_pct)}</span></td>
                      <td class="num">${pctStr(tm.tactics?.retake?.pct)}</td>
                      <td class="num">${ratingBadge(tm.avg_rating)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <div class="box">
            <div class="card-h"><h3>赛事已出场地图</h3><a href="#/stats/maps" class="inline-link" style="font-size:12.5px">地图深度统计 →</a></div>
            <div class="card-b flush tbl-wrap">
              <table class="dt">
                <thead><tr><th>Map</th><th class="num">场次</th><th class="num">T%</th><th class="num">CT%</th><th>单图MVP</th></tr></thead>
                <tbody>
                  ${overview.maps.map(mp => `
                    <tr>
                      <td><strong>${esc(mp.map_name)}</strong></td>
                      <td class="num">${mp.matches} (${mp.rounds}R)</td>
                      <td class="num txt-t">${mp.t_pct}%</td>
                      <td class="num txt-ct">${mp.ct_pct}%</td>
                      <td>${mp.top_player ? `<a href="#/player/${encodeURIComponent(mp.top_player.id)}" class="player-inline">${playerAvatar(mp.top_player, 'xs')}<strong>${esc(mp.top_player.name)}</strong></a> (${mp.top_player.rating.toFixed(2)})` : '—'}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  root.innerHTML = `${renderSeasonFilterBar(db)}${renderEventDirectory(db)}${renderEventBanner(db)}${renderEventSubnav(active, db)}${bodyHtml}`;
  bindSeasonFilterBar(root);
  root.querySelectorAll('[data-ev-switch]').forEach(btn => {
    btn.addEventListener('click', () => setActiveSeasonId(btn.dataset.evSwitch));
  });

  if (active === 'matches') {
    const bodyEl = root.querySelector('#evMatchBody');
    const drawEvMatches = st => {
      const rows = overview.schedule.filter(x => st === 'all' || x.status === st);
      bodyEl.innerHTML = rows.map(item => {
        const ta = item.home_id ? teamById.get(item.home_id) : null;
        const tb = item.away_id ? teamById.get(item.away_id) : null;
        const done = item.status === 'completed';
        const aWin = done && Boolean(item.winner_id) && item.winner_id === item.home_id;
        const bWin = done && Boolean(item.winner_id) && item.winner_id === item.away_id;
        const inner = `
          <div class="match-time"><div class="mono"><strong>${esc(item.date.slice(5))} ${esc(item.time)}</strong></div><div>#${String(item.no).padStart(2, '0')} · ${esc(item.round)}</div></div>
          <div class="match-side-a">${teamChip(ta, { reverse: true, bold: aWin || (done && !bWin), muted: bWin, noLink: true, fallback: item.home_label })}</div>
          <div class="match-score-box ${done ? '' : 'upcoming'}">${done ? `<span class="${aWin ? 'txt-good' : (bWin ? 'txt-muted' : 'txt-strong')}">${item.score_a}</span> - <span class="${bWin ? 'txt-good' : (aWin ? 'txt-muted' : 'txt-strong')}">${item.score_b}</span>` : esc(item.bo)}</div>
          <div class="match-side-b">${teamChip(tb, { bold: bWin || (done && !aWin), muted: aWin, noLink: true, fallback: item.away_label })}</div>
          <div class="match-meta-end">${done ? `<span class="tag-pill map">${esc(item.map_name)}</span>` : `<span class="tag-pill">${esc(item.stage_label)}</span>`}<span>${done ? '查看战报 →' : esc(item.bo)}</span></div>
        `;
        return done && item.match_id
          ? `<a href="#/match/${encodeURIComponent(item.match_id)}" class="match-row clickable">${inner}</a>`
          : `<a href="#/upcoming/${item.no}" class="match-row clickable">${inner}</a>`;
      }).join('');
    };
    drawEvMatches('all');
    root.querySelectorAll('#evMatchTabs .tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        root.querySelectorAll('#evMatchTabs .tab-btn').forEach(b => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        drawEvMatches(btn.dataset.st);
      });
    });
  }
}
