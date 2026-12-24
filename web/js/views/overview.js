/**
 * overview.js — 经典 HLTV.org 四栏紧凑首页布局
 * 左栏(172px): 赛事MVP / 12队实力榜 / 赛事信息
 * 中栏(1fr):   头条视觉卡 / 每日战报新闻流 / A·B组积分榜 / 地图攻防
 * 右栏(202px): 即将开赛 Matches 竖条
 * 最右(192px): 最新赛果 Results 竖条 + 单项榜
 */
import { esc, ratingBadge, diffHtml, rankHtml } from '../store.js';
import { teamChip, teamMonogram, playerAvatar } from '../components/badges.js';

function buildHeroSvg() {
  return `
    <svg class="hltv-hero-art" viewBox="0 0 540 182" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="hBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#1b2a3a"/>
          <stop offset="55%" stop-color="#141e29"/>
          <stop offset="100%" stop-color="#221d16"/>
        </linearGradient>
        <pattern id="hGrid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M24 0H0v24" fill="none" stroke="rgba(115,176,232,0.08)" stroke-width="1"/>
        </pattern>
      </defs>
      <rect width="540" height="182" fill="url(#hBg)"/>
      <rect width="540" height="182" fill="url(#hGrid)"/>
      <circle cx="425" cy="72" r="56" fill="none" stroke="rgba(92,166,235,0.22)" stroke-width="1.2"/>
      <circle cx="425" cy="72" r="34" fill="none" stroke="rgba(92,166,235,0.16)" stroke-dasharray="4 3" stroke-width="1"/>
      <line x1="362" y1="72" x2="488" y2="72" stroke="rgba(92,166,235,0.14)"/>
      <line x1="425" y1="10" x2="425" y2="134" stroke="rgba(92,166,235,0.14)"/>
      <path d="M265 110 Q345 32 425 72 T520 44" fill="none" stroke="#e2a442" stroke-width="1.8" stroke-dasharray="5 4" opacity="0.72"/>
      <circle cx="425" cy="72" r="4.5" fill="#5ca6eb"/>
      <circle cx="358" cy="58" r="3.5" fill="#e2a442"/>
      <circle cx="468" cy="60" r="3.5" fill="#42b862"/>
    </svg>
  `;
}

function buildAutoNews(db) {
  const { overview, teamById } = db;
  const done = overview.schedule.filter(m => m.status === 'completed');
  const upcoming = overview.schedule.filter(m => m.status === 'upcoming');
  const todayItems = [];
  const pastItems = [];

  if (upcoming.length) {
    const nextDate = upcoming[0].date;
    const dayMatches = upcoming.filter(m => m.date === nextDate);
    todayItems.push({
      tag: '前瞻', cls: 'hot',
      text: `${nextDate.slice(5)} 小组赛共 ${dayMatches.length} 场对阵公布：19:10 飞常豪横 vs 玩赖的焦点榜首战`,
      meta: `${dayMatches.length} 场 BO1`,
      href: '#/matches',
    });
  }
  const top1 = overview.highlights.top_rating[0];
  const topCl = overview.highlights.top_clutch[0];
  if (top1) {
    todayItems.push({
      tag: '数据', cls: 'recap',
      text: `首日 MEI Rating 榜：${top1.name} (${top1.rating.toFixed(2)}) 领跑，${topCl?.name || ''} 以 ${topCl?.clutches_won || 0} 次残局获胜居首`,
      meta: `${overview.summary.total_rounds} R`,
      href: '#/stats',
    });
  }

  // Generate recap lines from real parsed matches (prioritize OT, upsets, high-score games)
  const sortedRecaps = done.slice().sort((a, b) => {
    const aTot = (a.score_a || 0) + (a.score_b || 0);
    const bTot = (b.score_a || 0) + (b.score_b || 0);
    return bTot - aTot || b.no - a.no;
  });

  for (const m of sortedRecaps.slice(0, 7)) {
    const ta = teamById.get(m.home_id);
    const tb = teamById.get(m.away_id);
    const aWin = m.winner_id === m.home_id;
    const wName = aWin ? ta?.name : tb?.name;
    const lName = aWin ? tb?.name : ta?.name;
    const wSc = aWin ? m.score_a : m.score_b;
    const lSc = aWin ? m.score_b : m.score_a;
    const otTag = wSc > 13 ? '加时力克' : (wSc - lSc >= 7 ? '大胜' : '击败');
    const mvpTxt = m.mvp ? `，${m.mvp.name} ${m.mvp.rating.toFixed(2)} 当选 MVP` : '';
    pastItems.push({
      tag: '战报', cls: 'recap',
      text: `${wName} ${wSc}-${lSc} ${otTag} ${lName}（${m.map_name}）${mvpTxt}`,
      meta: `${m.round}`,
      href: `#/match/${encodeURIComponent(m.match_id)}`,
    });
  }
  return { todayItems, pastItems };
}

function renderMiniStandings(grp, rows) {
  return `
    <div class="box">
      <div class="card-h">
        <h3>${grp} 组积分榜</h3>
        <span class="card-h-sub">前2直晋 · 3-6附加</span>
      </div>
      <div class="card-b flush">
        <table class="dt">
          <thead>
            <tr>
              <th class="rank-cell">#</th>
              <th>战队</th>
              <th class="num">胜负</th>
              <th class="num">净胜</th>
              <th class="num">分</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(r => `
              <tr class="zone-${r.zone}">
                <td class="rank-cell">${rankHtml(r.rank)}</td>
                <td>${teamChip({ id: r.team_id, name: r.name, tag: r.tag, color: r.color }, { size: 'sm' })}</td>
                <td class="num">${r.wins}-${r.losses}</td>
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

export function renderOverview(root, db) {
  const { overview, teams, teamById } = db;
  const s = overview.summary;
  const top1 = overview.highlights.top_rating[0];
  const top1Team = top1 ? teamById.get(top1.team_id) : null;

  // Power ranking list for left rail (#1..#12)
  const rankedTeams = teams.slice().sort((a, b) =>
    (b.pts - a.pts) || (b.rd - a.rd) || (b.avg_rating - a.avg_rating)
  );

  const upcoming = overview.schedule.filter(x => x.status === 'upcoming').slice(0, 10);
  const completed = overview.schedule.filter(x => x.status === 'completed').slice().reverse();
  const allNews = overview.news || [];
  const headline = allNews.find(n => n.featured) || allNews[0] || null;
  const todayDate = headline?.date || allNews[0]?.date || '2026-12-24';
  const todayItems = allNews.filter(n => n.date === todayDate).slice(0, 4);
  const pastItems = allNews.filter(n => n.date !== todayDate).slice(0, 7);

  // Featured hero links to the pinned headline article (fallback to top match)
  const heroMatch = completed.slice().sort((a, b) => ((b.score_a + b.score_b) - (a.score_a + a.score_b)))[0];
  const heroHref = headline ? `#/news/article/${encodeURIComponent(headline.id)}` : (heroMatch ? `#/match/${encodeURIComponent(heroMatch.match_id)}` : '#/matches');
  const topA = overview.standings.A[0];
  const topB = overview.standings.B[0];

  const catTabs = [
    { key: 'top_rating', label: 'Rating', val: p => p.rating.toFixed(2) },
    { key: 'top_adr', label: 'ADR', val: p => p.adr.toFixed(1) },
    { key: 'top_clutch', label: '残局', val: p => `${p.clutches_won}` },
    { key: 'top_utility', label: '道具', val: p => p.ud_per_round.toFixed(1) },
  ];

  root.innerHTML = `
    <div class="hltv-4col">
      <!-- ==================== 第 1 栏（左窄栏 172px）：MVP + 战队榜 + 赛事信息 ==================== -->
      <aside class="col-stack">
        <div>
          <div class="col-heading"><span>PLAYER OF THE EVENT</span></div>
          <div class="box">
            ${top1 ? `
              <a href="#/player/${encodeURIComponent(top1.id)}" class="potw-card">
                <div style="display:flex;justify-content:center">${playerAvatar(top1, 'lg', top1Team?.color || '#5ca6eb')}</div>
                <div class="potw-name">${esc(top1.name)}</div>
                <div class="potw-team" style="display:flex;align-items:center;justify-content:center;gap:4px">${teamMonogram(top1Team, 'sm')}<span>${esc(top1Team?.name || '')} · ${top1.rounds}R</span></div>
                <div class="potw-stat-row">
                  <div><div class="potw-s-val txt-good">${top1.rating.toFixed(2)}</div><div class="potw-s-lbl">Rating</div></div>
                  <div><div class="potw-s-val">${top1.adr.toFixed(1)}</div><div class="potw-s-lbl">ADR</div></div>
                  <div><div class="potw-s-val">${top1.kast.toFixed(0)}%</div><div class="potw-s-lbl">KAST</div></div>
                </div>
              </a>
            ` : '<div class="card-b txt-muted">暂无数据</div>'}
          </div>
        </div>

        <div>
          <div class="col-heading">
            <span>RANKING</span>
            <a href="#/players/teams">完整榜单</a>
          </div>
          <div class="box">
            ${rankedTeams.map((t, i) => `
              <a href="#/team/${encodeURIComponent(t.id)}" class="mini-rank-row">
                <span class="mini-rank-pos">${rankHtml(i + 1, { suffix: '.' })}</span>
                ${teamMonogram(t, 'sm')}
                <span class="team-name" style="flex:1;font-size:13px">${esc(t.name)}</span>
                <span class="mono txt-muted" style="font-size:12px">${t.wins}-${t.losses}</span>
              </a>
            `).join('')}
          </div>
        </div>

        <div>
          <div class="col-heading"><span>EVENT INFO</span><a href="#/events">专题页</a></div>
          <div class="box">
            <div class="card-b" style="font-size:13px;display:flex;flex-direction:column;gap:5px">
              <div style="display:flex;justify-content:space-between"><span class="txt-muted">赛事</span><strong>鱼姚妹JOR S3</strong></div>
              <div style="display:flex;justify-content:space-between"><span class="txt-muted">日期</span><span class="mono">12/22–12/30</span></div>
              <div style="display:flex;justify-content:space-between"><span class="txt-muted">形式</span><span>线上赛 (Online)</span></div>
              <div style="display:flex;justify-content:space-between"><span class="txt-muted">奖金</span><span class="mono">¥200,000</span></div>
              <div style="display:flex;justify-content:space-between"><span class="txt-muted">已解析</span><span class="mono">${s.parsed_matches}/${s.total_scheduled} 场</span></div>
              <div style="margin-top:4px;padding-top:6px;border-top:1px solid var(--border-light)">
                <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:3px">
                  <span class="txt-t">T ${s.t_win_pct}%</span>
                  <span class="txt-ct">CT ${s.ct_win_pct}%</span>
                </div>
                <div class="split-bar">
                  <div class="split-t" style="width:${s.t_win_pct}%"></div>
                  <div class="split-ct" style="width:${s.ct_win_pct}%"></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </aside>

      <!-- ==================== 第 2 栏（主内容 1fr）：头条卡 + 新闻流 + AB分组 + 地图 ==================== -->
      <section class="col-stack">
        <a href="${heroHref}" class="hltv-hero-card">
          ${buildHeroSvg()}
          <div class="hltv-hero-topmeta">
            <div class="mono" style="color:#73b0e8;font-weight:700">MEIJOR S3 · LIVE TELEMETRY · ${s.parsed_matches}/${s.total_scheduled} 场 · ${s.total_rounds} 回合</div>
            <div class="mono" style="color:rgba(255,255,255,0.62);margin-top:2px">A组领跑：${esc(topA?.name || '—')} (${topA?.pts ?? 0}分) · B组领跑：${esc(topB?.name || '—')} (${topB?.pts ?? 0}分)</div>
          </div>
          <div class="hltv-hero-overlay">
            <span class="hltv-hero-kicker">${esc(headline?.kicker || `鱼姚妹JOR S3 · ${headline?.category_label || '赛事头条'}`)}</span>
            <h1 class="hltv-hero-title">${esc(headline?.title || '鱼姚妹JOR S3 小组赛激战正酣')}</h1>
            <div class="hltv-hero-sub">${esc(headline?.hero_sub || headline?.summary || `已解析 ${s.parsed_matches} 场 / ${s.total_rounds} 回合 Demo · 点击查看最新头条 →`)}</div>
          </div>
        </a>

        <div class="box">
          <div class="news-date-hdr" style="display:flex;justify-content:space-between;align-items:center">
            <span>今日焦点 · TODAY (${esc(todayDate.slice(5))})</span>
            <a href="#/news" class="inline-link" style="font-size:12px;font-weight:600;text-transform:none">全部新闻 →</a>
          </div>
          ${todayItems.map(n => `
            <a href="#/news/article/${encodeURIComponent(n.id)}" class="news-row">
              <span class="news-tag ${n.category === 'announcement' || n.category === 'preview' ? 'hot' : 'recap'}">${esc(n.category_label)}</span>
              <span class="news-text">${esc(n.title)}</span>
              <span class="news-meta mono">${esc((n.tags || [])[0] || '')}</span>
            </a>
          `).join('')}
          <div class="news-date-hdr">往期赛况速递 · RECENT NEWS</div>
          ${pastItems.map(n => `
            <a href="#/news/article/${encodeURIComponent(n.id)}" class="news-row">
              <span class="news-tag ${n.category === 'announcement' ? 'hot' : 'recap'}">${esc(n.category_label)}</span>
              <span class="news-text">${esc(n.title)}</span>
              <span class="news-meta">${esc((n.tags || [])[0] || '')}</span>
            </a>
          `).join('')}
        </div>

        <div class="grid-2">
          ${renderMiniStandings('A', overview.standings.A)}
          ${renderMiniStandings('B', overview.standings.B)}
        </div>

        <div class="box">
          <div class="card-h">
            <h3>地图攻防统计</h3>
            <a href="#/stats/maps" class="inline-link" style="font-size:12.5px">地图深度统计 →</a>
          </div>
          <div class="card-b">
            <div class="grid-3">
              ${overview.maps.map(mp => `
                <div style="background:var(--bg-box-alt);border:1px solid var(--border-light);padding:7px 9px;border-radius:2px">
                  <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px">
                    <strong>${esc(mp.map_name)}</strong>
                    <span class="txt-muted mono">${mp.matches}场 · ${mp.rounds}R</span>
                  </div>
                  <div class="split-bar">
                    <div class="split-t" style="width:${mp.t_pct}%"></div>
                    <div class="split-ct" style="width:${mp.ct_pct}%"></div>
                  </div>
                  <div style="display:flex;justify-content:space-between;font-size:12px;margin-top:3px">
                    <span class="txt-t">T ${mp.t_pct}%</span>
                    <span class="txt-ct">CT ${mp.ct_pct}%</span>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </section>

      <!-- ==================== 第 3 栏（202px）：HLTV 经典 MATCHES 赛程竖条 ==================== -->
      <aside class="col-stack">
        <div>
          <div class="col-heading">
            <span>MATCHES</span>
            <a href="#/matches">全部 42 场</a>
          </div>
          <div class="box">
            ${upcoming.map(m => {
              const ta = m.home_id ? teamById.get(m.home_id) : null;
              const tb = m.away_id ? teamById.get(m.away_id) : null;
              const isMarquee = ta && tb && (ta.pts + tb.pts >= 9);
              return `
                <a href="#/upcoming/${m.no}" class="ticker-box">
                  <div class="ticker-line">
                    <span class="ticker-team">${teamMonogram(ta, 'sm')}<span class="tname">${esc(ta?.name || m.home_label)}</span></span>
                    <span class="ticker-right mono txt-sec">${esc(m.time)}</span>
                  </div>
                  <div class="ticker-line">
                    <span class="ticker-team">${teamMonogram(tb, 'sm')}<span class="tname">${esc(tb?.name || m.away_label)}</span></span>
                    <span class="ticker-right" style="color:${isMarquee ? 'var(--star)' : 'var(--text-muted)'}">${isMarquee ? '★★' : esc(m.bo)}</span>
                  </div>
                  <div class="ticker-foot">
                    <span>${esc(m.date.slice(5))} · ${esc(m.round)}</span>
                    <span>${esc(m.stage_label)}</span>
                  </div>
                </a>
              `;
            }).join('') || '<div class="card-b txt-muted">全部赛程已完赛</div>'}
          </div>
        </div>
      </aside>

      <!-- ==================== 第 4 栏（192px）：HLTV 经典 RESULTS 赛果竖条 + 单项榜 ==================== -->
      <aside class="col-stack col-results">
        <div>
          <div class="col-heading">
            <span>RESULTS</span>
            <a href="#/results">全部赛果</a>
          </div>
          <div class="box">
            ${completed.slice(0, 8).map(m => {
              const ta = teamById.get(m.home_id);
              const tb = teamById.get(m.away_id);
              const aWin = m.winner_id === m.home_id;
              return `
                <a href="#/match/${encodeURIComponent(m.match_id)}" class="ticker-box">
                  <div class="ticker-line">
                    <span class="ticker-team">${teamMonogram(ta, 'sm')}<span class="tname ${aWin ? 'winner-txt' : 'loser-txt'}">${esc(ta?.name || m.home_label)}</span></span>
                    <span class="ticker-right mono ${aWin ? 'txt-good' : 'txt-muted'}">${m.score_a}</span>
                  </div>
                  <div class="ticker-line">
                    <span class="ticker-team">${teamMonogram(tb, 'sm')}<span class="tname ${!aWin ? 'winner-txt' : 'loser-txt'}">${esc(tb?.name || m.away_label)}</span></span>
                    <span class="ticker-right mono ${!aWin ? 'txt-good' : 'txt-muted'}">${m.score_b}</span>
                  </div>
                  <div class="ticker-foot">
                    <span>${esc(m.map_name)}${m.ruling_badge ? ` · <span class="txt-t">${esc(m.ruling_badge)}</span>` : ''}</span>
                    <span>${esc(m.round)}</span>
                  </div>
                </a>
              `;
            }).join('')}
          </div>
        </div>

        <div>
          <div class="col-heading">
            <span>TOP STATS</span>
            <a href="#/stats/leaderboards">单项榜</a>
          </div>
          <div class="box">
            <div style="padding:6px 6px 4px;border-bottom:1px solid var(--border-light)">
              <div class="tabs" id="ovCatTabs" style="width:100%;display:grid;grid-template-columns:repeat(4,1fr)">
                ${catTabs.map((c, i) => `<button type="button" class="tab-btn ${i === 0 ? 'is-active' : ''}" data-cat="${c.key}" style="padding:3px 2px;font-size:12px">${esc(c.label)}</button>`).join('')}
              </div>
            </div>
            <div id="ovCatList"></div>
          </div>
        </div>
      </aside>
    </div>
  `;

  const catListEl = root.querySelector('#ovCatList');
  const drawCat = key => {
    const meta = catTabs.find(c => c.key === key) || catTabs[0];
    const rows = overview.highlights[meta.key] || [];
    catListEl.innerHTML = rows.map((p, idx) => {
      const tm = teamById.get(p.team_id);
      return `
        <a href="#/player/${encodeURIComponent(p.id)}" class="mini-rank-row">
          <span class="mini-rank-pos">${rankHtml(idx + 1, { suffix: '.' })}</span>
          ${playerAvatar(p, 'xs', tm?.color)}
          <span class="team-name" style="flex:1;font-size:13px">${esc(p.name)}</span>
          <strong class="mono" style="font-size:13px;color:var(--accent-link)">${esc(meta.val(p))}</strong>
        </a>
      `;
    }).join('');
  };
  drawCat(catTabs[0].key);

  root.querySelectorAll('#ovCatTabs .tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('#ovCatTabs .tab-btn').forEach(b => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      drawCat(btn.dataset.cat);
    });
  });
}
