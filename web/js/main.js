/**
 * main.js — HLTV 六大板块 + 全子版块 Hash 路由、年份/届次切换器、日/夜主题与全局搜索
 */
import {
  loadCore, loadSeasons, getActiveYearId, getActiveSeasonId,
  getSeasonsForYear, setActiveYearId, setActiveSeasonId,
  esc, ratingBadge,
} from './store.js';
import { teamMonogram, playerAvatar } from './components/badges.js';
import { renderOverview } from './views/overview.js?v=ch1';
import { renderNews, renderNewsArticle } from './views/news.js?v=ch1';
import { renderMatches } from './views/matches.js';
import { renderResults } from './views/results.js';
import { renderMatchDetail } from './views/matchDetail.js?v=wpn1';
import { renderUpcomingMatch } from './views/upcomingMatch.js';
import { renderDemosPage } from './views/demos.js';
import { renderEvents } from './views/events.js?v=ch1';
import { renderPlayersHub } from './views/players.js';
import { renderTeamDetail } from './views/teams.js';
import { renderStatsHub } from './views/stats.js?v=wpn1';
import { mountTournamentReplayHub } from './components/matchReplay2d.js?v=wpn1';
import { renderPlayerDetail } from './views/playerProfile.js?v=hm6';
import { renderDraftHub } from './views/draft.js?v=36';

const root = document.getElementById('appRoot');
const navLinks = document.querySelectorAll('#mainNav a');

function initThemeToggle() {
  const btn = document.getElementById('themeToggleBtn');
  const apply = mode => {
    const isDay = mode === 'day';
    document.body.classList.toggle('theme-day', isDay);
    if (btn) btn.textContent = isDay ? '☾ 夜间' : '☀ 日间';
    try { localStorage.setItem('meijor_theme', mode); } catch { /* ignore */ }
  };
  let saved = 'night';
  try { saved = localStorage.getItem('meijor_theme') || 'night'; } catch { /* ignore */ }
  apply(saved);
  btn?.addEventListener('click', () => {
    apply(document.body.classList.contains('theme-day') ? 'night' : 'day');
  });
}

function syncSeasonSelectors(db) {
  const yearSel = document.getElementById('yearFilterSel');
  const seasonSel = document.getElementById('seasonFilterSel');
  if (!yearSel || !seasonSel || !db?.manifest) return;

  const mf = db.manifest;
  const curYear = getActiveYearId();
  const curSeason = db.seasonId || getActiveSeasonId();
  const visibleSeasons = getSeasonsForYear(curYear);

  yearSel.innerHTML = mf.years
    .map(y => `<option value="${esc(y.id)}" ${y.id === curYear ? 'selected' : ''}>${esc(y.label)}</option>`)
    .join('');

  seasonSel.innerHTML = visibleSeasons
    .map(s => `<option value="${esc(s.id)}" ${s.id === curSeason ? 'selected' : ''}>${esc(s.label)}</option>`)
    .join('');
}

function initSeasonSelectors() {
  const yearSel = document.getElementById('yearFilterSel');
  const seasonSel = document.getElementById('seasonFilterSel');
  yearSel?.addEventListener('change', () => setActiveYearId(yearSel.value));
  seasonSel?.addEventListener('change', () => setActiveSeasonId(seasonSel.value));

  window.addEventListener('meijor:seasonchange', async () => {
    const parts = parseRoute();
    const head = parts[0] || '';
    const sub = parts[1] ? decodeURIComponent(parts[1]) : '';
    const db = await loadCore();

    // 若当前停留在单场/单队/未开赛/文章页且新届次无该 ID，平滑跳回对应列表页
    if (head === 'match' && sub) {
      const hasMatch = (db.overview.schedule || []).some(m => m.match_id === sub);
      if (!hasMatch) { location.hash = '#/results'; return; }
    } else if (head === 'upcoming') {
      const hasUp = (db.overview.schedule || []).some(m => String(m.no) === sub && m.status === 'upcoming');
      if (!hasUp) { location.hash = '#/matches'; return; }
    } else if (head === 'team' && sub) {
      if (!db.teamById.has(sub)) { location.hash = '#/players/teams'; return; }
    } else if (head === 'news' && sub === 'article') {
      const artId = parts[2] ? decodeURIComponent(parts[2]) : '';
      if (!(db.overview.news || []).some(n => n.id === artId)) { location.hash = '#/news'; return; }
    }
    renderCurrentRoute();
  });
}

function setActiveNav(key) {
  let activeEl = null;
  navLinks.forEach(a => {
    const isAct = a.dataset.route === key;
    a.classList.toggle('is-active', isAct);
    if (isAct) activeEl = a;
  });
  if (activeEl && window.innerWidth <= 900) {
    try { activeEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); } catch { /* ignore */ }
  }
}

function parseRoute() {
  const raw = (location.hash || '#/').replace(/^#/, '');
  const [pathPart] = raw.split('?');
  return pathPart.split('/').filter(Boolean);
}

async function renderCurrentRoute() {
  const parts = parseRoute();
  const head = parts[0] || '';
  const sub = parts[1] ? decodeURIComponent(parts[1]) : '';
  const arg = parts[2] ? decodeURIComponent(parts[2]) : '';
  const arg2 = parts[3] ? decodeURIComponent(parts[3]) : '';

  try {
    await loadSeasons();
    const db = await loadCore();
    updateTopStrip(db);
    syncSeasonSelectors(db);

    const isReplayTheater = head === 'replays' || (head === 'stats' && sub === 'replays');
    document.body.classList.toggle('is-replay-theater', isReplayTheater);

    if (!head) {
      setActiveNav('');
      renderOverview(root, db);
    } else if (head === 'news') {
      setActiveNav('news');
      if (sub === 'article' && arg) {
        await renderNewsArticle(root, db, arg);
      } else {
        renderNews(root, db, sub || 'all');
      }
    } else if (head === 'matches') {
      setActiveNav('matches');
      renderMatches(root, db, sub || 'upcoming');
    } else if (head === 'upcoming' && sub) {
      setActiveNav('matches');
      renderUpcomingMatch(root, db, sub);
    } else if (head === 'pickem') {
      setActiveNav('matches');
      renderMatches(root, db, 'pickem');
    } else if (head === 'results') {
      setActiveNav('results');
      renderResults(root, db, sub || 'all');
    } else if (head === 'demos') {
      setActiveNav('results');
      renderDemosPage(root, db);
    } else if (head === 'match' && sub) {
      setActiveNav('results');
      await renderMatchDetail(root, db, sub);
    } else if (head === 'events') {
      setActiveNav('events');
      renderEvents(root, db, sub || 'overview');
    } else if (head === 'players') {
      setActiveNav('players');
      renderPlayersHub(root, db, sub || 'directory', arg, arg2);
    } else if (head === 'teams') {
      setActiveNav('players');
      renderPlayersHub(root, db, 'teams');
    } else if (head === 'compare') {
      setActiveNav('players');
      renderPlayersHub(root, db, 'compare', sub, arg);
    } else if (head === 'player' && sub) {
      setActiveNav('players');
      renderPlayerDetail(root, db, sub);
    } else if (head === 'team' && sub) {
      setActiveNav('players');
      renderTeamDetail(root, db, sub);
    } else if (head === 'replays') {
      setActiveNav('replays');
      await mountTournamentReplayHub(root, db, { initialReplayId: sub || null, standalone: true });
    } else if (head === 'stats') {
      if (sub === 'replays') {
        setActiveNav('replays');
        await mountTournamentReplayHub(root, db, { initialReplayId: arg || null, standalone: true });
      } else {
        setActiveNav('stats');
        renderStatsHub(root, db, sub || 'overview', arg);
      }
    } else if (head === 'draft') {
      setActiveNav('draft');
      await renderDraftHub(root, db, sub || 'recap');
    } else if (head === 'about') {
      setActiveNav('stats');
      renderStatsHub(root, db, 'about');
    } else {
      setActiveNav('');
      renderOverview(root, db);
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (window.innerWidth <= 900) {
      const subAct = root.querySelector('.subnav .is-active');
      if (subAct) {
        try { subAct.scrollIntoView({ behavior: 'instant', inline: 'center', block: 'nearest' }); } catch { /* ignore */ }
      }
    }
  } catch (err) {
    root.innerHTML = `
      <div class="box">
        <div class="card-h"><h2>页面加载异常</h2></div>
        <div class="card-b">
          <p class="txt-bad">${esc(err?.message || String(err))}</p>
          <p class="txt-muted">请通过本地 HTTP 服务打开本页（双击 <code>更新赛事数据并预览网站.bat</code>）。</p>
          <a href="#/" class="btn primary" style="margin-top:6px">返回首页</a>
        </div>
      </div>
    `;
  }
}

function updateTopStrip(db) {
  const s = db.overview.summary;
  const t = db.overview.tournament;
  const pillEl = document.getElementById('stripPill');
  const metaEl = document.getElementById('stripMeta');
  const updEl = document.getElementById('stripUpdated');
  const ctEl = document.getElementById('wingCtStat');
  const tEl = document.getElementById('wingTStat');
  if (pillEl) {
    pillEl.textContent = db.season?.short || t.name;
    pillEl.className = `pill-live ${db.season?.status === 'completed' ? 'is-done' : (db.season?.status === 'archive' ? 'is-all' : '')}`;
  }
  if (metaEl) {
    metaEl.textContent = `${t.dates} · ${s.parsed_matches}/${s.total_scheduled} 场 (${s.total_rounds} R) · T ${s.t_win_pct}% / CT ${s.ct_win_pct}%`;
  }
  if (updEl) {
    updEl.textContent = `构建 ${db.overview.generated_at}`;
  }
  if (ctEl && s.ct_win_pct != null) ctEl.textContent = `胜率 ${s.ct_win_pct}%`;
  if (tEl && s.t_win_pct != null) tEl.textContent = `胜率 ${s.t_win_pct}%`;
}

function initGlobalSearch() {
  const input = document.getElementById('globalSearchInput');
  const dd = document.getElementById('globalSearchDropdown');
  if (!input || !dd) return;

  const renderHits = async () => {
    const q = input.value.trim().toLowerCase();
    if (!q) { dd.hidden = true; return; }
    const db = await loadCore();
    const tHits = db.teams.filter(t =>
      t.name.toLowerCase().includes(q) || t.tag.toLowerCase().includes(q) || t.captain.toLowerCase().includes(q)
    ).slice(0, 4);
    const pHits = db.players.filter(p => p.name.toLowerCase().includes(q)).slice(0, 6);
    const nHits = (db.overview.news || []).filter(n => n.title.toLowerCase().includes(q)).slice(0, 3);

    if (!tHits.length && !pHits.length && !nHits.length) {
      dd.innerHTML = '<div class="txt-muted" style="padding:8px;text-align:center;font-size:13px">未找到匹配战队、选手或战报</div>';
      dd.hidden = false;
      return;
    }

    let html = '';
    if (tHits.length) {
      html += '<div class="search-grp-lbl">Teams · 战队</div>';
      html += tHits.map(t => `
        <a href="#/team/${encodeURIComponent(t.id)}" class="search-item">
          <span class="team-chip">${teamMonogram(t, 'sm')}<span class="team-name">${esc(t.name)}</span></span>
          <span class="txt-muted" style="font-size:12.5px">${t.group}组 · ${t.wins}-${t.losses}</span>
        </a>
      `).join('');
    }
    if (pHits.length) {
      html += '<div class="search-grp-lbl" style="margin-top:4px">Players · 选手</div>';
      html += pHits.map(p => {
        const tm = db.teamById.get(p.team_id);
        return `
          <a href="#/player/${encodeURIComponent(p.id)}" class="search-item">
            <span class="player-inline">${playerAvatar(p, 'xs', tm?.color)}${teamMonogram(tm, 'sm')}<span class="team-name">${esc(p.name)}</span></span>
            ${ratingBadge(p.rating)}
          </a>
        `;
      }).join('');
    }
    if (nHits.length) {
      html += '<div class="search-grp-lbl" style="margin-top:4px">News · 战报</div>';
      html += nHits.map(n => `
        <a href="#/news/article/${encodeURIComponent(n.id)}" class="search-item">
          <span class="team-name" style="font-size:13px">${esc(n.title)}</span>
        </a>
      `).join('');
    }
    dd.innerHTML = html;
    dd.hidden = false;
  };

  input.addEventListener('input', renderHits);
  input.addEventListener('focus', renderHits);
  document.addEventListener('click', e => {
    if (!document.getElementById('globalSearchBox')?.contains(e.target)) dd.hidden = true;
  });
  dd.addEventListener('click', () => { dd.hidden = true; input.value = ''; });
}

const WING_GALLERY = [
  'assets/wings/gallery-01.jpg',
  'assets/wings/gallery-02.jpg',
  'assets/wings/gallery-03.jpg',
  'assets/wings/gallery-04.jpg',
  'assets/wings/gallery-05.jpg',
  'assets/wings/gallery-06.jpg',
  'assets/wings/gallery-07.jpg',
  'assets/wings/gallery-08.jpg',
  'assets/wings/gallery-09.jpg',
  'assets/wings/gallery-10.jpg',
  'assets/wings/gallery-11.jpg',
  'assets/wings/gallery-12.jpg',
  'assets/wings/gallery-13.jpg',
  'assets/wings/gallery-14.jpg',
  'assets/wings/gallery-15.jpg',
  'assets/wings/gallery-16.jpg',
  'assets/wings/gallery-17.jpg',
  'assets/wings/gallery-18.jpg',
  'assets/wings/gallery-19.jpg',
  'assets/wings/gallery-20.jpg',
  'assets/wings/gallery-21.jpg',
  'assets/wings/gallery-22.jpg',
  'assets/wings/gallery-23.jpg',
  'assets/wings/gallery-24.jpg',
  'assets/wings/gallery-25.jpg',
  'assets/wings/gallery-26.jpg',
  'assets/wings/gallery-27.jpg',
  'assets/wings/gallery-28.jpg',
  'assets/wings/gallery-29.jpg',
  'assets/wings/gallery-30.jpg',
  'assets/wings/gallery-31.jpg',
  'assets/wings/gallery-32.jpg',
  'assets/wings/gallery-33.jpg',
  'assets/wings/gallery-34.jpg',
  'assets/wings/gallery-35.jpg',
  'assets/wings/gallery-36.jpg',
  'assets/wings/gallery-37.jpg',
  'assets/wings/gallery-38.jpg',
  'assets/wings/gallery-39.jpg',
  'assets/wings/gallery-40.jpg',
  'assets/wings/gallery-41.jpg',
  'assets/wings/gallery-42.jpg',
  'assets/wings/gallery-43.jpg',
  'assets/wings/gallery-44.jpg',
  'assets/wings/gallery-45.jpg',
  'assets/wings/gallery-46.jpg',
  'assets/wings/gallery-47.jpg',
  'assets/wings/gallery-48.jpg',
  'assets/wings/gallery-49.jpg',
  'assets/wings/gallery-50.jpg',
  'assets/wings/gallery-51.jpg',
  'assets/wings/gallery-52.jpg',
  'assets/wings/gallery-53.jpg',
  'assets/wings/gallery-54.jpg',
  'assets/wings/gallery-55.jpg',
  'assets/wings/gallery-56.jpg',
  'assets/wings/gallery-57.jpg',
  'assets/wings/gallery-58.jpg',
  'assets/wings/gallery-59.jpg',
  'assets/wings/gallery-60.jpg',
  'assets/wings/gallery-61.jpg',
  'assets/wings/gallery-62.jpg',
  'assets/wings/gallery-63.jpg',
  'assets/wings/gallery-64.jpg',
  'assets/wings/gallery-65.jpg',
  'assets/wings/gallery-66.jpg',
  'assets/wings/gallery-67.jpg',
  'assets/wings/gallery-68.jpg',
  'assets/wings/gallery-69.jpg',
  'assets/wings/gallery-70.jpg',
  'assets/wings/gallery-71.jpg',
  'assets/wings/gallery-72.jpg',
  'assets/wings/gallery-73.jpg',
  'assets/wings/gallery-74.jpg',
  'assets/wings/gallery-75.jpg',
  'assets/wings/gallery-76.jpg',
  'assets/wings/gallery-77.jpg',
  'assets/wings/gallery-78.jpg',
  'assets/wings/gallery-79.jpg',
  'assets/wings/gallery-80.jpg',
  'assets/wings/gallery-81.jpg',
  'assets/wings/gallery-82.jpg',
  'assets/wings/gallery-83.jpg',
  'assets/wings/gallery-84.jpg',
  'assets/wings/gallery-85.jpg',
  'assets/wings/gallery-86.jpg',
  'assets/wings/gallery-87.jpg',
  'assets/wings/gallery-88.jpg',
  'assets/wings/gallery-89.jpg',
  'assets/wings/gallery-90.jpg',
  'assets/wings/gallery-91.jpg',
  'assets/wings/gallery-92.jpg',
  'assets/wings/gallery-93.jpg',
  'assets/wings/gallery-94.jpg',
  'assets/wings/gallery-95.jpg',
  'assets/wings/gallery-96.jpg',
  'assets/wings/gallery-97.jpg',
  'assets/wings/gallery-98.jpg',
  'assets/wings/gallery-99.jpg',
  'assets/wings/gallery-100.jpg',
  'assets/wings/gallery-101.jpg',
  'assets/wings/gallery-102.jpg',
  'assets/wings/gallery-103.jpg',
  'assets/wings/gallery-104.jpg',
  'assets/wings/gallery-105.jpg',
  'assets/wings/gallery-106.jpg',
  'assets/wings/gallery-107.jpg',
  'assets/wings/gallery-108.jpg',
  'assets/wings/gallery-109.jpg',
  'assets/wings/gallery-110.jpg',
  'assets/wings/gallery-111.jpg',
  'assets/wings/gallery-112.jpg',
  'assets/wings/gallery-113.jpg',
  'assets/wings/gallery-114.jpg',
  'assets/wings/gallery-115.jpg',
  'assets/wings/gallery-116.jpg',
  'assets/wings/gallery-117.jpg',
  'assets/wings/gallery-118.jpg',
  'assets/wings/gallery-119.jpg',
  'assets/wings/gallery-120.jpg',
  'assets/wings/gallery-121.jpg',
  'assets/wings/gallery-122.jpg',
  'assets/wings/gallery-123.jpg',
  'assets/wings/gallery-124.jpg',
  'assets/wings/gallery-125.jpg',
  'assets/wings/gallery-126.jpg',
  'assets/wings/gallery-127.jpg',
  'assets/wings/gallery-128.jpg',
  'assets/wings/gallery-129.jpg',
  'assets/wings/gallery-130.jpg',
  'assets/wings/gallery-131.jpg',
  'assets/wings/gallery-132.jpg',
  'assets/wings/gallery-133.jpg',
  'assets/wings/gallery-134.jpg',
  'assets/wings/gallery-135.jpg',
  'assets/wings/gallery-136.jpg',
  'assets/wings/gallery-137.jpg',
  'assets/wings/gallery-138.jpg',
  'assets/wings/gallery-139.jpg',
  'assets/wings/gallery-140.jpg',
  'assets/wings/gallery-141.jpg',
  'assets/wings/gallery-142.jpg',
  'assets/wings/gallery-143.jpg',
  'assets/wings/gallery-144.jpg',
  'assets/wings/gallery-145.jpg',
  'assets/wings/gallery-146.jpg',
  'assets/wings/gallery-147.jpg',
  'assets/wings/gallery-148.jpg',
  'assets/wings/gallery-149.jpg',
  'assets/wings/gallery-150.jpg',
  'assets/wings/gallery-151.jpg',
  'assets/wings/gallery-152.jpg',
  'assets/wings/gallery-153.jpg',
  'assets/wings/gallery-154.jpg',
  'assets/wings/gallery-155.jpg',
  'assets/wings/gallery-156.jpg',
  'assets/wings/gallery-157.jpg',
  'assets/wings/gallery-158.jpg',
  'assets/wings/gallery-159.jpg',
  'assets/wings/gallery-160.jpg',
  'assets/wings/gallery-161.jpg',
  'assets/wings/gallery-162.jpg',
  'assets/wings/gallery-163.jpg',
  'assets/wings/gallery-164.jpg',
  'assets/wings/gallery-165.jpg',
  'assets/wings/gallery-166.jpg',
  'assets/wings/gallery-167.jpg',
  'assets/wings/gallery-168.jpg',
  'assets/wings/gallery-169.jpg',
  'assets/wings/gallery-170.jpg',
  'assets/wings/gallery-171.jpg',
  'assets/wings/gallery-172.jpg',
  'assets/wings/gallery-173.jpg',
  'assets/wings/gallery-174.jpg',
  'assets/wings/gallery-175.jpg',
  'assets/wings/gallery-176.jpg',
  'assets/wings/gallery-177.jpg',
  'assets/wings/gallery-178.jpg',
  'assets/wings/gallery-179.jpg',
  'assets/wings/gallery-180.jpg',
  'assets/wings/gallery-181.jpg',
  'assets/wings/gallery-182.jpg',
  'assets/wings/gallery-183.jpg',
  'assets/wings/gallery-184.jpg',
  'assets/wings/gallery-185.jpg',
  'assets/wings/gallery-186.jpg',
  'assets/wings/gallery-187.jpg',
  'assets/wings/gallery-188.jpg',
  'assets/wings/gallery-189.jpg',
  'assets/wings/gallery-190.jpg',
  'assets/wings/gallery-191.jpg',
  'assets/wings/gallery-192.jpg',
  'assets/wings/gallery-193.jpg',
  'assets/wings/gallery-194.jpg',
  'assets/wings/gallery-195.jpg',
  'assets/wings/gallery-196.jpg',
  'assets/wings/gallery-197.jpg',
  'assets/wings/gallery-198.jpg',
  'assets/wings/gallery-199.jpg',
  'assets/wings/gallery-200.jpg',
  'assets/wings/gallery-201.jpg',
  'assets/wings/gallery-202.jpg',
  'assets/wings/gallery-203.jpg',
  'assets/wings/gallery-204.jpg',
  'assets/wings/gallery-205.jpg',
  'assets/wings/gallery-206.jpg',
  'assets/wings/gallery-207.jpg',
  'assets/wings/gallery-208.jpg',
  'assets/wings/gallery-209.jpg',
  'assets/wings/gallery-210.jpg',
  'assets/wings/gallery-211.jpg',
  'assets/wings/gallery-212.jpg',
  'assets/wings/gallery-213.jpg',
  'assets/wings/gallery-214.jpg',
  'assets/wings/gallery-215.jpg',
  'assets/wings/gallery-216.jpg',
  'assets/wings/gallery-217.jpg',
  'assets/wings/gallery-218.jpg',
  'assets/wings/gallery-219.jpg',
  'assets/wings/gallery-220.jpg',
  'assets/wings/gallery-221.jpg',
  'assets/wings/gallery-222.jpg',
  'assets/wings/gallery-223.jpg',
  'assets/wings/gallery-224.jpg',
  'assets/wings/gallery-225.jpg',
  'assets/wings/gallery-226.jpg',
  'assets/wings/gallery-227.jpg',
  'assets/wings/gallery-228.jpg',
  'assets/wings/gallery-229.jpg',
  'assets/wings/gallery-230.jpg',
  'assets/wings/gallery-231.jpg',
  'assets/wings/gallery-232.jpg',
  'assets/wings/gallery-233.jpg',
  'assets/wings/gallery-234.jpg',
  'assets/wings/gallery-235.jpg',
  'assets/wings/gallery-236.jpg',
  'assets/wings/gallery-237.jpg',
  'assets/wings/gallery-238.jpg',
  'assets/wings/gallery-239.jpg',
  'assets/wings/gallery-240.jpg',
  'assets/wings/gallery-241.jpg',
  'assets/wings/gallery-242.jpg',
  'assets/wings/gallery-243.jpg',
  'assets/wings/gallery-244.jpg',
  'assets/wings/gallery-245.jpg',
  'assets/wings/gallery-246.jpg',
  'assets/wings/gallery-247.jpg',
  'assets/wings/gallery-248.jpg',
  'assets/wings/gallery-249.jpg',
  'assets/wings/gallery-250.jpg',
  'assets/wings/gallery-251.jpg',
  'assets/wings/gallery-252.jpg',
  'assets/wings/gallery-253.jpg',
  'assets/wings/gallery-254.jpg',
  'assets/wings/gallery-255.jpg',
  'assets/wings/gallery-256.jpg',
  'assets/wings/gallery-257.jpg',
  'assets/wings/gallery-258.jpg',
  'assets/wings/gallery-259.jpg',
  'assets/wings/gallery-260.jpg',
  'assets/wings/gallery-261.jpg',
  'assets/wings/gallery-262.jpg',
  'assets/wings/gallery-263.jpg',
  'assets/wings/gallery-264.jpg',
  'assets/wings/gallery-265.jpg',
  'assets/wings/gallery-266.jpg',
  'assets/wings/gallery-267.jpg',
  'assets/wings/gallery-268.jpg',
  'assets/wings/gallery-269.jpg',
  'assets/wings/gallery-270.jpg',
  'assets/wings/gallery-271.jpg',
  'assets/wings/gallery-272.jpg',
  'assets/wings/gallery-273.jpg',
  'assets/wings/gallery-274.jpg',
  'assets/wings/gallery-275.jpg',
  'assets/wings/gallery-276.jpg',
  'assets/wings/gallery-277.jpg',
  'assets/wings/gallery-278.jpg',
  'assets/wings/gallery-279.jpg',
  'assets/wings/gallery-280.jpg',
  'assets/wings/gallery-281.jpg',
  'assets/wings/gallery-282.jpg',
  'assets/wings/gallery-283.jpg',
  'assets/wings/gallery-284.jpg',
  'assets/wings/gallery-285.jpg',
  'assets/wings/gallery-286.jpg',
  'assets/wings/gallery-287.jpg',
  'assets/wings/gallery-288.jpg',
  'assets/wings/gallery-289.jpg',
  'assets/wings/gallery-290.jpg',
  'assets/wings/gallery-291.jpg',
  'assets/wings/gallery-292.jpg',
  'assets/wings/gallery-293.jpg',
  'assets/wings/gallery-294.jpg',
  'assets/wings/gallery-295.jpg',
  'assets/wings/gallery-296.jpg',
  'assets/wings/gallery-297.jpg',
  'assets/wings/gallery-298.jpg',
  'assets/wings/gallery-299.jpg',
  'assets/wings/gallery-300.jpg',
  'assets/wings/gallery-301.jpg',
  'assets/wings/gallery-302.jpg',
  'assets/wings/gallery-303.jpg',
  'assets/wings/gallery-304.jpg',
  'assets/wings/gallery-305.jpg',
  'assets/wings/gallery-306.jpg',
  'assets/wings/gallery-307.jpg',
  'assets/wings/gallery-308.jpg',
  'assets/wings/gallery-309.jpg',
  'assets/wings/gallery-310.jpg',
  'assets/wings/gallery-311.jpg',
  'assets/wings/gallery-312.jpg',
  'assets/wings/gallery-313.jpg',
  'assets/wings/gallery-314.jpg',
  'assets/wings/gallery-315.jpg',
  'assets/wings/gallery-316.jpg',
  'assets/wings/gallery-317.jpg',
  'assets/wings/gallery-318.jpg',
  'assets/wings/gallery-319.jpg',
  'assets/wings/gallery-320.jpg',
  'assets/wings/gallery-321.jpg',
  'assets/wings/gallery-322.jpg',
  'assets/wings/gallery-323.jpg',
  'assets/wings/gallery-324.jpg',
  'assets/wings/gallery-325.jpg',
];

function initWingGallery() {
  const leftEl = document.getElementById('sideWingLeft');
  const rightEl = document.getElementById('sideWingRight');
  if (!leftEl || !rightEl || WING_GALLERY.length < 2) return;

  const WING_VER = '?v=nw1';
  const withVer = src => (src.includes('?') ? src : `${src}${WING_VER}`);
  const preload = src => {
    const pre = new Image();
    pre.src = withVer(src);
  };

  const swapWing = (wingEl, src) => {
    const verSrc = withVer(src);
    const imgs = wingEl.querySelectorAll('img.wing-img');
    if (imgs.length < 2) return;
    const activeIdx = imgs[0].classList.contains('is-active') ? 0 : 1;
    const nextIdx = activeIdx === 0 ? 1 : 0;
    const nextImg = imgs[nextIdx];
    const prevImg = imgs[activeIdx];

    const reveal = () => {
      nextImg.classList.add('is-active');
      prevImg.classList.remove('is-active');
    };

    if (nextImg.getAttribute('src') === verSrc && nextImg.complete) {
      reveal();
      return;
    }
    nextImg.onload = () => {
      nextImg.onload = null;
      reveal();
    };
    nextImg.setAttribute('src', verSrc);
    if (nextImg.complete) {
      nextImg.onload = null;
      reveal();
    }
  };

  const pickDistinctPair = (prevL, prevR) => {
    const n = WING_GALLERY.length;
    const leftPool = [];
    for (let i = 0; i < n; i++) {
      if (i !== prevL) leftPool.push(i);
    }
    const nextL = leftPool[Math.floor(Math.random() * leftPool.length)];
    const rightPool = [];
    for (let i = 0; i < n; i++) {
      if (i !== nextL && i !== prevR) rightPool.push(i);
    }
    const fallbackRight = rightPool.length ? rightPool : Array.from({ length: n }, (_, i) => i).filter(i => i !== nextL);
    const nextR = fallbackRight[Math.floor(Math.random() * fallbackRight.length)];
    return [nextL, nextR];
  };

  let [curL, curR] = pickDistinctPair(-1, -1);
  let [queuedL, queuedR] = pickDistinctPair(curL, curR);
  swapWing(leftEl, WING_GALLERY[curL]);
  swapWing(rightEl, WING_GALLERY[curR]);
  preload(WING_GALLERY[queuedL]);
  preload(WING_GALLERY[queuedR]);

  window.setInterval(() => {
    if (document.hidden) return;
    curL = queuedL;
    curR = queuedR;
    swapWing(leftEl, WING_GALLERY[curL]);
    swapWing(rightEl, WING_GALLERY[curR]);
    [queuedL, queuedR] = pickDistinctPair(curL, curR);
    preload(WING_GALLERY[queuedL]);
    preload(WING_GALLERY[queuedR]);
  }, 5000);
}

initThemeToggle();
initWingGallery();
initSeasonSelectors();
window.addEventListener('hashchange', renderCurrentRoute);
initGlobalSearch();
renderCurrentRoute();
