/**
 * news.js — HLTV「新闻」大板块（全部 / 战报速递 / 数据专栏 / 赛程前瞻 + 新闻正文详情页）
 */
import {
  loadMatch, loadCore, inferMatchSeasonId, esc, ratingBadge, rankHtml,
  renderSeasonFilterBar, bindSeasonFilterBar,
} from '../store.js';
import { teamChip, teamMonogram, playerAvatar } from '../components/badges.js';

function renderNewsSubnav(active, counts) {
  const tabs = [
    { key: 'all', label: '全部新闻', href: '#/news', cnt: counts.all },
    ...(counts.announcement ? [{ key: 'announcement', label: '赛事公告', href: '#/news/announcement', cnt: counts.announcement }] : []),
    { key: 'recap', label: '战报速递', href: '#/news/recap', cnt: counts.recap },
    { key: 'stats', label: '数据专栏', href: '#/news/stats', cnt: counts.stats },
    { key: 'preview', label: '赛程前瞻', href: '#/news/preview', cnt: counts.preview },
  ];
  return `
    <nav class="subnav" aria-label="新闻子版块">
      ${tabs.map(t => `
        <a href="${t.href}" class="${active === t.key ? 'is-active' : ''}">
          <span>${esc(t.label)}</span>
          <span class="subnav-cnt">${t.cnt}</span>
        </a>
      `).join('')}
    </nav>
  `;
}

export function renderNews(root, db, activeCat = 'all') {
  const allNews = db.overview.news || [];
  const counts = {
    all: allNews.length,
    announcement: allNews.filter(n => n.category === 'announcement').length,
    recap: allNews.filter(n => n.category === 'recap').length,
    stats: allNews.filter(n => n.category === 'stats').length,
    preview: allNews.filter(n => n.category === 'preview').length,
  };
  const validCat = ['all', 'announcement', 'recap', 'stats', 'preview'].includes(activeCat) ? activeCat : 'all';
  const byDateDesc = (a, b) => String(b.date || '').localeCompare(String(a.date || ''));
  const list = (validCat === 'all' ? allNews : allNews.filter(n => n.category === validCat)).slice().sort(byDateDesc);

  const pinnedList = (validCat === 'all' || validCat === 'announcement')
    ? list.filter(n => n.featured)
    : [];
  const pinnedIds = new Set(pinnedList.map(n => n.id));
  const regularList = list.filter(n => !pinnedIds.has(n.id));

  const byDate = new Map();
  regularList.forEach(n => {
    if (!byDate.has(n.date)) byDate.set(n.date, []);
    byDate.get(n.date).push(n);
  });

  const recentDone = db.overview.schedule.filter(m => m.status === 'completed').slice().reverse().slice(0, 6);

  root.innerHTML = `
    ${renderSeasonFilterBar(db)}
    ${renderNewsSubnav(validCat, counts)}

    <div style="display:grid;grid-template-columns:minmax(0,1fr) 240px;gap:12px;align-items:start" class="news-grid-resp">
      <div class="col-stack">
        ${pinnedList.length ? `
          <div class="box" style="border-left:3px solid var(--accent-link)">
            <div class="news-date-hdr">置顶头条 · HEADLINES（按时间倒序 · ${pinnedList.length} 条）</div>
            <div>
              ${pinnedList.map(n => `
                <a href="#/news/article/${encodeURIComponent(n.id)}" class="news-row ${n.is_champion ? 'is-champ-row' : ''}" style="padding:10px 12px;align-items:flex-start">
                  <span class="news-tag ${n.is_champion ? 'champ' : 'hot'}" style="margin-top:2px">${esc(n.category_label)}</span>
                  <div style="flex:1;min-width:0">
                    <div style="font-weight:800;font-size:15px;color:var(--text-strong);line-height:1.4">${esc(n.title)}</div>
                    <div class="txt-sec" style="font-size:13px;margin-top:3px;line-height:1.5">${esc(n.summary)}</div>
                  </div>
                  <span class="news-meta mono" style="flex-shrink:0;margin-top:2px">${esc(n.date)}</span>
                </a>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${[...byDate.entries()].map(([dt, items]) => `
          <div class="box">
            <div class="news-date-hdr">新闻归档 · ${esc(dt)} (${items.length} 篇)</div>
            <div>
              ${items.map(n => `
                <a href="#/news/article/${encodeURIComponent(n.id)}" class="news-row">
                  <span class="news-tag ${n.category === 'announcement' || n.category === 'preview' ? 'hot' : 'recap'}">${esc(n.category_label)}</span>
                  <span class="news-text">${esc(n.title)}</span>
                  <span class="news-meta">${(n.tags || []).slice(0, 2).map(esc).join(' · ')}</span>
                </a>
              `).join('')}
            </div>
          </div>
        `).join('') || (pinnedList.length ? '' : '<div class="box"><div class="card-b txt-muted">该分类暂无新闻条目</div></div>')}
      </div>

      <aside class="col-stack">
        <div>
          <div class="col-heading"><span>LATEST RESULTS</span><a href="#/results">全部</a></div>
          <div class="box">
            ${recentDone.map(m => {
              const ta = db.teamById.get(m.home_id);
              const tb = db.teamById.get(m.away_id);
              const aWin = Boolean(m.winner_id) && m.winner_id === m.home_id;
              const bWin = Boolean(m.winner_id) && m.winner_id === m.away_id;
              return `
                <a href="#/match/${encodeURIComponent(m.match_id)}" class="ticker-box">
                  <div class="ticker-line">
                    <span class="ticker-team">${teamMonogram(ta, 'sm')}<span class="tname ${bWin ? 'loser-txt' : 'winner-txt'}">${esc(ta?.name)}</span></span>
                    <span class="ticker-right mono ${aWin ? 'txt-good' : (bWin ? 'txt-muted' : 'txt-strong')}">${m.score_a}</span>
                  </div>
                  <div class="ticker-line">
                    <span class="ticker-team">${teamMonogram(tb, 'sm')}<span class="tname ${aWin ? 'loser-txt' : 'winner-txt'}">${esc(tb?.name)}</span></span>
                    <span class="ticker-right mono ${bWin ? 'txt-good' : (aWin ? 'txt-muted' : 'txt-strong')}">${m.score_b}</span>
                  </div>
                  <div class="ticker-foot"><span>${esc(m.map_name)}</span><span>${esc(m.round)}</span></div>
                </a>
              `;
            }).join('')}
          </div>
        </div>

        <div>
          <div class="col-heading"><span>TOP RATING</span><a href="#/stats/players">总榜</a></div>
          <div class="box">
            ${db.overview.highlights.top_rating.map((p, i) => {
              const tm = db.teamById.get(p.team_id);
              return `
                <a href="#/player/${encodeURIComponent(p.id)}" class="mini-rank-row">
                  <span class="mini-rank-pos">${rankHtml(i + 1, { suffix: '.' })}</span>
                  ${playerAvatar(p, 'xs', tm?.color)}
                  <span class="team-name" style="flex:1;font-size:13px">${esc(p.name)}</span>
                  ${ratingBadge(p.rating)}
                </a>
              `;
            }).join('')}
          </div>
        </div>
      </aside>
    </div>
  `;
  bindSeasonFilterBar(root);
}

export async function renderNewsArticle(root, db, articleId) {
  const allNews = db.overview.news || [];
  const art = allNews.find(n => n.id === articleId);
  const counts = {
    all: allNews.length,
    announcement: allNews.filter(n => n.category === 'announcement').length,
    recap: allNews.filter(n => n.category === 'recap').length,
    stats: allNews.filter(n => n.category === 'stats').length,
    preview: allNews.filter(n => n.category === 'preview').length,
  };

  if (!art) {
    root.innerHTML = `${renderNewsSubnav('all', counts)}<div class="box"><div class="card-b">未找到该新闻条目。<a href="#/news" class="inline-link">返回新闻列表</a></div></div>`;
    return;
  }

  let matchCardHtml = '';
  if (art.match_id) {
    try {
      const m = await loadMatch(art.match_id);
      const mOwner = m.season_id || inferMatchSeasonId(art.match_id);
      const mDb = db.seasonId === mOwner ? db : await loadCore(mOwner);
      const ta = mDb.teamById.get(m.team_a_id);
      const tb = mDb.teamById.get(m.team_b_id);
      const aWin = Boolean(m.winner_id) && m.winner_id === m.team_a_id;
      const bWin = Boolean(m.winner_id) && m.winner_id === m.team_b_id;
      const topA = (m.players[m.team_a_id] || [])[0];
      const topB = (m.players[m.team_b_id] || [])[0];
      matchCardHtml = `
        <div class="box" style="margin:12px 0;border-left:3px solid var(--accent-link)">
          <div class="card-h">
            <h3>关联对局数据卡片 · ${esc(m.round_label)} (${esc(m.map_name)})${m.ruling_badge ? ` · ${esc(m.ruling_badge)}` : ''}</h3>
            <a href="#/match/${encodeURIComponent(m.id)}" class="btn primary">查看完整战报与回合轴 →</a>
          </div>
          <div class="card-b">
            <div class="feat-match-teams">
              <div style="text-align:right">
                ${teamChip(ta, { reverse: true, bold: aWin || !bWin })}
                ${topA ? `<div class="txt-muted" style="font-size:12.5px;margin-top:3px">队内最高：${esc(topA.name)} (${topA.kills}-${topA.deaths} · ${topA.rating.toFixed(2)})</div>` : ''}
              </div>
              <div class="match-score-box" style="font-size:20px;padding:4px 12px">
                <span class="${aWin ? 'txt-good' : (bWin ? 'txt-muted' : 'txt-strong')}">${m.score_a}</span> : <span class="${bWin ? 'txt-good' : (aWin ? 'txt-muted' : 'txt-strong')}">${m.score_b}</span>
              </div>
              <div>
                ${teamChip(tb, { bold: bWin || !aWin })}
                ${topB ? `<div class="txt-muted" style="font-size:12.5px;margin-top:3px">队内最高：${esc(topB.name)} (${topB.kills}-${topB.deaths} · ${topB.rating.toFixed(2)})</div>` : ''}
              </div>
            </div>
          </div>
        </div>
      `;
    } catch { /* ignore */ }
  }

  const related = allNews.filter(n => n.id !== art.id).slice(0, 5);

  root.innerHTML = `
    ${renderNewsSubnav(art.category, counts)}

    <div class="article-wrap">
      <div style="margin-bottom:8px"><a href="#/news" class="btn">← 返回新闻频道</a></div>
      <article class="box">
        <div class="card-b" style="padding:16px 18px">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <span class="tag-pill ${art.is_champion ? 'champ' : 'map'}">${esc(art.category_label)}</span>
            <span class="mono txt-muted" style="font-size:13px">${esc(art.date)}</span>
            ${(art.tags || []).map(tg => `<span class="tag-pill">${esc(tg)}</span>`).join('')}
          </div>
          <h1 class="article-title">${esc(art.title)}</h1>
          <div class="prose" style="padding-top:8px;border-top:1px solid var(--border-light)">
            ${(art.paragraphs || []).map(p => `<p>${esc(p)}</p>`).join('')}
          </div>
          ${art.image ? `
            <figure style="margin:12px 0;padding:8px;background:var(--bg-box-alt);border:1px solid var(--border);border-radius:3px">
              <img src="${esc(art.image)}" alt="${esc(art.image_caption || art.title)}" style="display:block;max-width:100%;height:auto;border-radius:2px;margin:0 auto" />
              ${art.image_caption ? `<figcaption class="txt-muted" style="font-size:12px;text-align:center;margin-top:6px">${esc(art.image_caption)}</figcaption>` : ''}
            </figure>
          ` : ''}
          ${matchCardHtml}
          <div class="txt-muted" style="font-size:12.5px;margin-top:12px;padding-top:8px;border-top:1px solid var(--border-light)">
            ${art.category === 'announcement'
              ? '说明：本篇赛事公告由 妹JOR 数据台 依据公开赛事动态与队伍信息整理收录，仅供客观赛况参考。'
              : '说明：本篇赛况速报由 妹JOR 数据台 基于公开比赛 Demo 数据自动汇总生成，仅供客观赛况参考。'}
          </div>
        </div>
      </article>

      <div class="box" style="margin-top:10px">
        <div class="news-date-hdr">更多赛事新闻</div>
        ${related.map(n => `
          <a href="#/news/article/${encodeURIComponent(n.id)}" class="news-row">
            <span class="news-tag ${n.category === 'preview' ? 'hot' : 'recap'}">${esc(n.category_label)}</span>
            <span class="news-text">${esc(n.title)}</span>
            <span class="news-meta mono">${esc(n.date.slice(5))}</span>
          </a>
        `).join('')}
      </div>
    </div>
  `;
}
