/**
 * store.js — 轻量数据加载、内存缓存与共享格式化工具
 */

const cache = {
  overview: null,
  teams: null,
  players: null,
  matches: new Map(),
};

async function fetchJson(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`加载失败 (${res.status}): ${url}`);
  return res.json();
}

export async function loadCore() {
  if (!cache.overview || !cache.teams || !cache.players) {
    const [ov, tm, pl] = await Promise.all([
      fetchJson('data/overview.json'),
      fetchJson('data/teams.json'),
      fetchJson('data/players.json'),
    ]);
    cache.overview = ov;
    cache.teams = tm.teams;
    cache.players = pl.players;
    cache.teamById = new Map(tm.teams.map(t => [t.id, t]));
    cache.playerById = new Map(pl.players.map(p => [p.id, p]));
  }
  return cache;
}

export async function loadMatch(matchId) {
  await loadCore();
  if (!cache.matches.has(matchId)) {
    const data = await fetchJson(`data/matches/${encodeURIComponent(matchId)}.json`);
    cache.matches.set(matchId, data);
  }
  return cache.matches.get(matchId);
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
    return (b.pts - a.pts)
      || ((a.group_rank ?? 99) - (b.group_rank ?? 99))
      || (b.rd - a.rd)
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
