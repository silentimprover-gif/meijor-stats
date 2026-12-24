/**
 * highlightPlayer.js — 比赛详情页 3K / 4K / 5K 精彩视频集锦板块与内置播放器
 * 支持：
 *   1. B站 BV 号 / 分 P 链接原位内嵌高清播放（<iframe>）
 *   2. 纯净 MP4 / WebM 直链原生播放（<video>，适配 Cloudflare R2 / 腾讯云 COS 等对象存储）
 *   3. 完整 3K / 4K / 5K 逐杀时间线明细 + 一键复制 CS2 控制台跳转命令（playdemo + demo_gototick + spec_player）
 */
import { esc } from '../store.js';
import { playerAvatar } from './badges.js';

function parseVideoSource(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return null;
  const bvMatch = s.match(/(BV[0-9A-Za-z]{8,14})/);
  if (bvMatch) {
    const pMatch = s.match(/[?&]p=(\d+)/i);
    const page = pMatch ? pMatch[1] : '1';
    return {
      kind: 'bilibili',
      bvid: bvMatch[1],
      page,
      embedUrl: `https://player.bilibili.com/player.html?bvid=${encodeURIComponent(bvMatch[1])}&page=${encodeURIComponent(page)}&high_quality=1&danmaku=0&autoplay=0`,
    };
  }
  if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(s)) {
    return { kind: 'video', url: s };
  }
  if (/^https?:\/\//i.test(s)) {
    return { kind: 'iframe', embedUrl: s };
  }
  return null;
}

function killBadgeMeta(k) {
  if (k >= 5) return { text: '5K ACE', cls: 'ace', title: '五杀清场 ACE' };
  if (k === 4) return { text: '4K', cls: 'k4', title: '四杀 QUAD KILL' };
  return { text: '3K', cls: 'k3', title: '三杀 TRIPLE KILL' };
}

function renderVideoEmbed(vid) {
  if (vid.kind === 'video') {
    return `
      <div class="hl-video-wrap">
        <video controls autoplay playsinline preload="metadata" class="hl-video-el">
          <source src="${esc(vid.url)}" />
          您的浏览器暂不支持内嵌视频播放。
        </video>
      </div>
    `;
  }
  return `
    <div class="hl-video-wrap">
      <iframe src="${esc(vid.embedUrl)}" class="hl-iframe-el" allowfullscreen frameborder="0" scrolling="no" referrerpolicy="no-referrer"></iframe>
    </div>
  `;
}

function renderKillTimelineChips(item) {
  const tl = item.kills_timeline || [];
  if (!tl.length) return '';
  return `
    <div class="hl-kf-seq">
      ${tl.map((k, i) => `
        <div class="hl-kf-chip">
          <span class="hl-kf-idx">#${i + 1}</span>
          <span class="mono txt-muted" style="font-size:11.5px">+${Number(k.t).toFixed(1)}s</span>
          <span class="hl-kf-wpn">${esc(k.wpn)}</span>
          ${k.hs ? '<span class="hl-kf-tag hs" title="爆头击杀">爆头</span>' : ''}
          ${k.noscope ? '<span class="hl-kf-tag sp">盲狙</span>' : ''}
          ${k.thrusmoke ? '<span class="hl-kf-tag sp">穿烟</span>' : ''}
          ${k.pen ? '<span class="hl-kf-tag sp">穿墙</span>' : ''}
          <span class="txt-muted">→</span>
          <strong class="${k.vic_side === 'T' ? 'txt-t' : 'txt-ct'}">${esc(k.vic)}</strong>
        </div>
      `).join('')}
    </div>
  `;
}

function renderNoVideoStage(item, match, tm) {
  const bm = killBadgeMeta(item.kills);
  const key = item.clip_key || `${match.id}_r${item.round}`;
  const recCmd = `python tools/highlight_recorder/record_highlights.py --match ${match.id} --round ${item.round}`;
  return `
    <div class="hl-novid-stage">
      <div class="hl-novid-hero">
        <div class="hl-novid-left">
          ${playerAvatar({ name: item.player_name, avatar: item.avatar }, 'md', tm?.color)}
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <span class="hl-kbadge ${bm.cls}">${bm.text}</span>
              <strong style="font-size:17px;color:var(--text-strong)">${esc(item.player_name)}</strong>
              <span class="txt-sec">${esc(tm?.name || '')}</span>
            </div>
            <div class="mono txt-muted" style="font-size:12.5px;margin-top:4px">
              ${esc(match.map_name)} · 第 ${item.round} 回合 (${esc(item.side)} 方) · 耗时 ${item.duration_sec}s · Tick ${item.start_tick} → ${item.end_tick}
            </div>
          </div>
        </div>
        <span class="tag-pill">第一视角视频待上传</span>
      </div>

      <div class="hl-novid-tl-title">逐杀时间线明细（自动提取自官方 Demo）</div>
      ${renderKillTimelineChips(item)}

      <div class="hl-novid-guide">
        <div><strong>本地自动录制该镜头：</strong><code>${esc(recCmd)}</code></div>
        <div><strong>挂载到本页直接播放：</strong>在 <code>tournament.json → highlight_videos.${esc(key)}</code> 填入 <strong>B站 BV 号</strong>（如 <code>BV1xx411c7mD</code>）或 <strong>MP4 直链</strong> 即可原位播放高清第一视角视频。</div>
      </div>
    </div>
  `;
}

/**
 * 渲染 3K / 4K / 5K 集锦骨架 HTML
 */
export function renderHighlightsSection(match, teamById) {
  const list = match.highlights || [];
  if (!list.length) {
    return `
      <div class="box" style="margin-bottom:10px">
        <div class="card-h">
          <h3>HIGHLIGHTS · 3K / 4K / 5K 精彩视频集锦</h3>
          <span class="card-h-sub">本场暂无三杀及以上多杀回合</span>
        </div>
      </div>
    `;
  }

  const c5 = list.filter(x => x.kills >= 5).length;
  const c4 = list.filter(x => x.kills === 4).length;
  const c3 = list.filter(x => x.kills === 3).length;
  const cVid = list.filter(x => Boolean(parseVideoSource(x.video_url))).length;

  return `
    <div class="box hl-section-box" id="mdHighlightsBox" style="margin-bottom:10px">
      <div class="card-h" style="flex-wrap:wrap;gap:8px">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <h3>HIGHLIGHTS · 3K / 4K / 5K 精彩视频集锦</h3>
          <span class="card-h-sub">${cVid > 0 ? `已上线 ${cVid} / ${list.length} 段高清视频 · 点击即可原地播放` : `已自动定位 ${list.length} 段多杀 · 点击查看逐杀时间线、CS2 视角定位或播放已绑定视频`}</span>
        </div>
        <div class="tabs" id="hlFilterTabs">
          <button type="button" class="tab-btn is-active" data-k="all">全部 (${list.length})</button>
          ${cVid ? `<button type="button" class="tab-btn" data-k="vid">🎬 有视频 (${cVid})</button>` : ''}
          ${c5 ? `<button type="button" class="tab-btn" data-k="5">5K ACE (${c5})</button>` : ''}
          ${c4 ? `<button type="button" class="tab-btn" data-k="4">4K (${c4})</button>` : ''}
          ${c3 ? `<button type="button" class="tab-btn" data-k="3">3K (${c3})</button>` : ''}
        </div>
      </div>

      <div class="card-b">
        <!-- 原地展开的集锦视频/明细舞台 -->
        <div id="hlStageMount" hidden></div>
        <!-- 3K / 4K / 5K 高光卡片网格 -->
        <div class="hl-cards-grid" id="hlCardsGrid"></div>
      </div>
    </div>
  `;
}

/**
 * 绑定高光集锦交互：卡片筛选、原位 B站 / MP4 视频播放、逐杀明细展示、一键复制 CS2 跳转命令
 */
export function bindHighlightsSection(container, match, teamById) {
  if (!container) return;
  const list = match.highlights || [];
  if (!list.length) return;

  const gridEl = container.querySelector('#hlCardsGrid');
  const stageEl = container.querySelector('#hlStageMount');
  const filterBtns = container.querySelectorAll('#hlFilterTabs .tab-btn');

  let filterK = 'all';
  let activeId = null;

  const renderCards = () => {
    const shown = list.filter(h => {
      if (filterK === 'vid') return Boolean(parseVideoSource(h.video_url));
      if (filterK === '5') return h.kills >= 5;
      if (filterK === '4') return h.kills === 4;
      if (filterK === '3') return h.kills === 3;
      return true;
    });

    gridEl.innerHTML = shown.map(h => {
      const tm = teamById.get(h.team_id);
      const bm = killBadgeMeta(h.kills);
      const hasVid = Boolean(parseVideoSource(h.video_url));
      const isAct = activeId === h.id;
      const tags = [];
      if (h.is_clutch && h.clutch_vs) tags.push(`1v${h.clutch_vs} 残局`);
      if (h.hs_count >= h.kills) tags.push('全爆头');
      else if (h.hs_count >= 2) tags.push(`${h.hs_count} 爆头`);
      if (h.noscope_count > 0) tags.push('盲狙');
      if (h.thrusmoke_count > 0) tags.push('穿烟');
      if (h.pen_count > 0) tags.push('穿墙');

      return `
        <button type="button" class="hl-clip-card ${isAct ? 'is-active' : ''}" data-hl-id="${esc(h.id)}">
          <div class="hl-clip-top">
            <span class="hl-kbadge ${bm.cls}">${bm.text}</span>
            <span class="mono txt-muted" style="font-size:12px">R${h.round} · <span class="${h.side === 'T' ? 'txt-t' : 'txt-ct'}">${h.side}</span> · ${h.duration_sec}s</span>
            <span class="hl-mode-pill ${hasVid ? 'has-vid' : ''}">${hasVid ? '▶ 播放视频' : '🎬 集锦定位'}</span>
          </div>
          <div class="hl-clip-mid">
            ${playerAvatar({ name: h.player_name, avatar: h.avatar }, 'sm', tm?.color)}
            <div class="hl-clip-info">
              <div class="hl-clip-pname">${esc(h.player_name)} <span class="hl-clip-tname">${esc(tm?.name || '')}</span></div>
              <div class="hl-clip-wpn">${esc((h.weapons || []).slice(0, 3).join(' · ') || '多杀')}${tags.length ? ` · <span class="txt-t">${esc(tags.slice(0, 2).join(' / '))}</span>` : ''}</div>
            </div>
          </div>
        </button>
      `;
    }).join('');

    gridEl.querySelectorAll('.hl-clip-card').forEach(btn => {
      btn.addEventListener('click', () => {
        const hid = btn.dataset.hlId;
        const item = list.find(x => x.id === hid);
        if (!item) return;
        if (activeId === hid) {
          activeId = null;
          stageEl.hidden = true;
          stageEl.innerHTML = '';
          renderCards();
          return;
        }
        activeId = hid;
        renderCards();
        openStage(item);
      });
    });
  };

  function openStage(item) {
    const tm = teamById.get(item.team_id);
    const bm = killBadgeMeta(item.kills);
    const vid = parseVideoSource(item.video_url);
    const specTarget = item.raw_name || item.player_name;
    const cs2Cmd = `playdemo ${match.dem_name}; demo_gototick ${item.start_tick}; spec_mode 1; spec_player "${specTarget}"`;

    stageEl.hidden = false;
    stageEl.innerHTML = `
      <div class="hl-stage">
        <div class="hl-stage-head">
          <div class="hl-stage-title">
            <span class="hl-kbadge ${bm.cls}">${bm.text}</span>
            <strong>${esc(item.player_name)}</strong>
            <span class="txt-muted">(${esc(tm?.name || '')}) · 第 ${item.round} 回合 · ${esc(match.map_name)} · ${esc((item.weapons || []).join(' / '))}</span>
          </div>
          <div class="hl-stage-actions">
            ${vid ? `<span class="tag-pill direct">🎬 ${vid.kind === 'bilibili' ? `B站高清 · ${esc(vid.bvid)}` : '高清 MP4 第一视角'}</span>` : ''}
            <button type="button" class="btn" id="hlCloseBtn">✕ 收起</button>
          </div>
        </div>

        <div class="hl-stage-body">
          ${vid
            ? `${renderVideoEmbed(vid)}<div class="hl-vid-tl-bar">${renderKillTimelineChips(item)}</div>`
            : renderNoVideoStage(item, match, tm)}
        </div>

        <div class="hl-stage-foot">
          <div class="hl-cmd-wrap">
            <span class="txt-muted" style="font-size:12px;flex-shrink:0">CS2 游戏内视角定位：</span>
            <code class="hl-cmd-code" title="进入 CS2 控制台粘贴即可直接跳转到本波多杀前 4 秒">${esc(cs2Cmd)}</code>
            <button type="button" class="btn" id="hlCopyCmdBtn">📋 复制命令</button>
          </div>
        </div>
      </div>
    `;

    stageEl.querySelector('#hlCloseBtn')?.addEventListener('click', () => {
      activeId = null;
      stageEl.hidden = true;
      stageEl.innerHTML = '';
      renderCards();
    });

    const copyBtn = stageEl.querySelector('#hlCopyCmdBtn');
    copyBtn?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(cs2Cmd);
        copyBtn.textContent = '✓ 已复制';
        setTimeout(() => { copyBtn.textContent = '📋 复制命令'; }, 1600);
      } catch {
        copyBtn.textContent = '请手动复制左侧命令';
      }
    });
  }

  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      filterBtns.forEach(b => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      filterK = btn.dataset.k;
      renderCards();
    });
  });

  // 如果本场已有绑定好的第一视角视频，自动展开排名第 1 的有视频高光供访客即看
  const firstWithVid = list.find(x => Boolean(parseVideoSource(x.video_url)));
  if (firstWithVid) {
    activeId = firstWithVid.id;
    renderCards();
    openStage(firstWithVid);
  } else {
    renderCards();
  }
}
