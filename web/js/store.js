/**
 * store.js — 多赛季/年份数据加载、内存缓存与共享格式化工具
 */

const SEASON_STORAGE_KEY = 'meijor_active_season_v1';
const YEAR_STORAGE_KEY = 'meijor_active_year_v1';

const FALLBACK_MANIFEST = {
  default_season: '2026-s3',
  years: [
    { id: 'all', label: '全部年份' },
    { id: '2026', label: '2026 年' },
  ],
  seasons: [
    {
      id: '2026-s3',
      year: '2026',
      label: '2026 · 鱼姚妹JOR S3 (12月)',
      short: '2026 S3',
      dates: '2026.12.22 – 2026.12.30',
      prize_pool: 'RMB 200,000',
      status: 'live',
      status_label: '进行中',
      data_prefix: 'data',
    },
  ],
};

let manifestPromise = null;
let manifestCache = null;
const seasonCache = new Map();
const matchCache = new Map();

let activeYearId = 'all';
let activeSeasonId = null;

try {
  activeYearId = localStorage.getItem(YEAR_STORAGE_KEY) || 'all';
  activeSeasonId = localStorage.getItem(SEASON_STORAGE_KEY) || null;
} catch { /* ignore */ }

async function fetchJson(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`加载失败 (${res.status}): ${url}`);
  return res.json();
}

export async function loadSeasons() {
  if (manifestCache) return manifestCache;
  if (!manifestPromise) {
    manifestPromise = fetchJson('data/seasons.json')
      .then(data => {
        manifestCache = data;
        return data;
      })
      .catch(() => {
        manifestCache = FALLBACK_MANIFEST;
        return FALLBACK_MANIFEST;
      });
  }
  const mf = await manifestPromise;

  // Allow URL hash query override (?season=... or ?year=...)
  try {
    const rawHash = location.hash || '';
    const qIdx = rawHash.indexOf('?');
    if (qIdx >= 0) {
      const sp = new URLSearchParams(rawHash.slice(qIdx + 1));
      const qs = sp.get('season');
      const qy = sp.get('year');
      if (qy && mf.years.some(y => y.id === qy)) activeYearId = qy;
      if (qs && mf.seasons.some(s => s.id === qs)) activeSeasonId = qs;
    }
  } catch { /* ignore */ }

  if (!activeSeasonId || !mf.seasons.some(s => s.id === activeSeasonId)) {
    activeSeasonId = mf.default_season || mf.seasons[0]?.id || '2026-s3';
  }
  if (!mf.years.some(y => y.id === activeYearId)) {
    activeYearId = 'all';
  }
  return mf;
}

export function getManifest() {
  return manifestCache || FALLBACK_MANIFEST;
}

export function getActiveYearId() {
  return activeYearId;
}

export function getActiveSeasonId() {
  const mf = getManifest();
  if (activeSeasonId && mf.seasons.some(s => s.id === activeSeasonId)) return activeSeasonId;
  return mf.default_season || mf.seasons[0]?.id || '2026-s3';
}

export function getSeasonsForYear(yearId = activeYearId) {
  const mf = getManifest();
  if (!yearId || yearId === 'all') return mf.seasons;
  return mf.seasons.filter(s => String(s.year) === String(yearId));
}

export function setActiveSeasonId(sid, { silent = false } = {}) {
  const mf = getManifest();
  const target = mf.seasons.find(s => s.id === sid);
  if (!target) return;
  const changed = activeSeasonId !== sid;
  activeSeasonId = sid;
  if (activeYearId !== 'all' && String(target.year) !== String(activeYearId)) {
    activeYearId = String(target.year);
  }
  try {
    localStorage.setItem(SEASON_STORAGE_KEY, activeSeasonId);
    localStorage.setItem(YEAR_STORAGE_KEY, activeYearId);
  } catch { /* ignore */ }
  if (changed && !silent) {
    window.dispatchEvent(new CustomEvent('meijor:seasonchange', {
      detail: { seasonId: activeSeasonId, yearId: activeYearId },
    }));
  }
}

export function setActiveYearId(yearId, { silent = false } = {}) {
  const mf = getManifest();
  if (!mf.years.some(y => y.id === yearId)) return;
  const prevYear = activeYearId;
  const prevSeason = activeSeasonId;
  activeYearId = yearId;
  const candidates = getSeasonsForYear(yearId);
  if (candidates.length && !candidates.some(s => s.id === activeSeasonId)) {
    activeSeasonId = candidates[0].id;
  }
  try {
    localStorage.setItem(YEAR_STORAGE_KEY, activeYearId);
    localStorage.setItem(SEASON_STORAGE_KEY, activeSeasonId);
  } catch { /* ignore */ }
  if ((prevYear !== activeYearId || prevSeason !== activeSeasonId) && !silent) {
    window.dispatchEvent(new CustomEvent('meijor:seasonchange', {
      detail: { seasonId: activeSeasonId, yearId: activeYearId },
    }));
  }
}

export async function loadCore(seasonIdOverride = null) {
  const mf = await loadSeasons();
  const sid = seasonIdOverride || getActiveSeasonId();
  const season = mf.seasons.find(s => s.id === sid) || mf.seasons[0];
  const key = season.id;

  if (!seasonCache.has(key)) {
    const prefix = season.data_prefix || 'data';
    const [ov, tm, pl] = await Promise.all([
      fetchJson(`${prefix}/overview.json`),
      fetchJson(`${prefix}/teams.json`),
      fetchJson(`${prefix}/players.json`),
    ]);
    seasonCache.set(key, {
      seasonId: key,
      season,
      manifest: mf,
      overview: ov,
      teams: tm.teams,
      players: pl.players,
      teamById: new Map(tm.teams.map(t => [t.id, t])),
      playerById: new Map(pl.players.map(p => [p.id, p])),
    });
  }
  return seasonCache.get(key);
}

export function inferMatchSeasonId(matchId) {
  if (String(matchId || '').startsWith('s2_')) return '2026-s2';
  return '2026-s3';
}

export async function loadMatch(matchId) {
  const mf = await loadSeasons();
  if (!matchCache.has(matchId)) {
    const ownerSid = inferMatchSeasonId(matchId);
    const ownerSeason = mf.seasons.find(s => s.id === ownerSid);
    const prefix = ownerSeason?.data_prefix || 'data';
    const data = await fetchJson(`${prefix}/matches/${encodeURIComponent(matchId)}.json`);
    matchCache.set(matchId, data);
  }
  return matchCache.get(matchId);
}

export function renderSeasonFilterBar(db, { note = '' } = {}) {
  const mf = db.manifest || getManifest();
  const curYear = getActiveYearId();
  const curSeason = db.seasonId || getActiveSeasonId();
  const visibleSeasons = getSeasonsForYear(curYear);

  return `
    <div class="season-filter-bar" role="region" aria-label="按年份与赛事届次筛选">
      <div class="sf-group">
        <span class="sf-lbl">年份</span>
        <div class="sf-pills">
          ${mf.years.map(y => `
            <button type="button" class="sf-pill ${curYear === y.id ? 'is-active' : ''}" data-set-year="${esc(y.id)}">${esc(y.label)}</button>
          `).join('')}
        </div>
      </div>
      <div class="sf-divider"></div>
      <div class="sf-group" style="flex:1;min-width:0">
        <span class="sf-lbl">赛事</span>
        <div class="sf-pills">
          ${visibleSeasons.map(s => {
            const bCls = s.status === 'live' ? 'is-live' : (s.status === 'archive' ? 'is-all' : 'is-done');
            return `
              <button type="button" class="sf-pill ${curSeason === s.id ? 'is-active' : ''}" data-set-season="${esc(s.id)}" title="${esc(s.dates)} · ${s.matches || 0} 场 / ${s.rounds || 0} 回合">
                <span class="sf-badge ${bCls}">${esc(s.status_label || '')}</span>
                <span>${esc(s.label)}</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>
      ${note ? `<span class="sf-note txt-muted">${esc(note)}</span>` : ''}
    </div>
  `;
}

export function bindSeasonFilterBar(container) {
  if (!container) return;
  container.querySelectorAll('[data-set-year]').forEach(btn => {
    btn.addEventListener('click', () => setActiveYearId(btn.dataset.setYear));
  });
  container.querySelectorAll('[data-set-season]').forEach(btn => {
    btn.addEventListener('click', () => setActiveSeasonId(btn.dataset.setSeason));
  });
}

export function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function ratingClass(r) {
  if (r >= 1.15) return 'rt-high';
  if (r <= 0.85) return 'rt-low';
  return 'rt-mid';
}

export function ratingBadge(r) {
  const val = Number(r || 0).toFixed(2);
  return `<span class="rt-badge ${ratingClass(r)}">${val}</span>`;
}

export function diffHtml(d) {
  if (d > 0) return `<span class="txt-good">+${d}</span>`;
  if (d < 0) return `<span class="txt-bad">${d}</span>`;
  return `<span class="txt-muted">0</span>`;
}

export function swingHtml(sw) {
  const v = Number(sw || 0);
  const sign = v > 0 ? '+' : '';
  const cls = v > 0.15 ? 'txt-good' : (v < -0.15 ? 'txt-bad' : 'txt-sec');
  return `<span class="${cls} mono">${sign}${v.toFixed(2)}%</span>`;
}

export function pctStr(v, fallback = '—') {
  return v == null ? fallback : `${Number(v).toFixed(1)}%`;
}

export function rankHtml(rank, { prefix = '', suffix = '', extraClass = '' } = {}) {
  const n = Math.floor(Number(rank));
  if (!Number.isFinite(n) || n <= 0) return '<span class="rank-num">—</span>';
  const medal = n === 1 ? 'r-gold' : (n === 2 ? 'r-silver' : (n === 3 ? 'r-bronze' : ''));
  const cls = ['rank-num', medal, extraClass].filter(Boolean).join(' ');
  return `<span class="${cls}" title="第 ${n} 名">${prefix}${n}${suffix}</span>`;
}

export function sortTeamsOfficial(teams, { singleGroup = false } = {}) {
  return (teams || []).slice().sort((a, b) => {
    if (singleGroup) {
      return ((a.group_rank ?? 99) - (b.group_rank ?? 99))
        || (b.pts - a.pts)
        || (b.rd - a.rd)
        || (b.avg_rating - a.avg_rating);
    }
    if (a.event_rank != null || b.event_rank != null) {
      return ((a.event_rank ?? 99) - (b.event_rank ?? 99))
        || (b.wins - a.wins)
        || (b.rd - a.rd);
    }
    return (b.pts - a.pts)
      || (b.rd - a.rd)
      || ((a.group_rank ?? 99) - (b.group_rank ?? 99))
      || (b.avg_rating - a.avg_rating);
  });
}

export function resolveDemoAction(matchLike, tourn) {
  const host = typeof location !== 'undefined' ? location.hostname : '';
  const isLocal = host === '127.0.0.1' || host === 'localhost' || host === '::1';
  if (matchLike?.demo_url) {
    return { kind: 'external', url: matchLike.demo_url, label: '⬇ 下载 Demo（云盘外链）' };
  }
  if (isLocal && matchLike?.source_file) {
    return { kind: 'local', url: `/demos/${encodeURIComponent(matchLike.source_file)}`, label: '⬇ Demo download（原始比赛录像压缩包）' };
  }
  if (tourn?.demo_share_url) {
    const code = tourn.demo_share_code ? ` · 提取码 ${tourn.demo_share_code}` : '';
    return { kind: 'share', url: tourn.demo_share_url, label: `☁ 前往网盘获取 Demo${code}` };
  }
  const email = tourn?.contact_email || 'silentimprover@163.com';
  const subj = encodeURIComponent(`获取比赛录像 Demo：${matchLike?.dem_name || matchLike?.match_id || matchLike?.id || ''}`);
  return { kind: 'mail', url: `mailto:${email}?subject=${subj}`, label: `✉ 邮件索取原始 Demo（${email}）` };
}
