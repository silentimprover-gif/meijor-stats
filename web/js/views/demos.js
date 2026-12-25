/**
 * demos.js — 独立 HLTV 风格 Demo 下载中心 (#/demos)
 * 直接通过本地服务 /demos/<filename> 提供 D:\cs地图\demo\妹2 原始 .zip 录像下载，零磁盘冗余。
 */
import { esc, resolveDemoAction, renderSeasonFilterBar, bindSeasonFilterBar, setActiveSeasonId } from '../store.js';
import { teamChip } from '../components/badges.js';

export function renderDemosPage(root, db) {
  const tourn = db.overview.tournament;
  const allCompleted = db.overview.schedule.filter(x => x.status === 'completed').slice().reverse();
  const completed = allCompleted.filter(x => Boolean(x.dem_name));
  const maps = db.overview.maps;
  const totalMb = completed.reduce((acc, m) => acc + (Number(m.source_size_mb) || 0), 0);

  if (!completed.length) {
    root.innerHTML = `
      ${renderSeasonFilterBar(db)}
      <nav class="subnav" aria-label="赛果与录像子版块">
        <a href="#/results"><span>全部完赛赛果</span><span class="subnav-cnt">${allCompleted.length}</span></a>
        <a href="#/results/featured"><span>加时与胶着精选</span></a>
        <a href="#/demos" class="is-active"><span>Demo 下载中心</span><span class="subnav-cnt">0</span></a>
      </nav>
      <div class="box">
        <div class="card-h"><h2>Demo 下载中心 · ${esc(tourn.name)}</h2></div>
        <div class="card-b" style="font-size:14px;line-height:1.7">
          <p style="margin:0 0 10px">本届历史赛事数据来源于公开赛果记录，暂未收录 GOTV <code>.dem</code> 录像包。2026 鱼姚妹JOR S3 已收录全部 30 场小组赛原始 Demo。</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn primary" id="dmGoS3Btn">切换到 2026 妹JOR S3 下载 Demo →</button>
            <a href="#/results" class="btn">查看本届全部完赛赛果</a>
          </div>
        </div>
      </div>
    `;
    bindSeasonFilterBar(root);
    root.querySelector('#dmGoS3Btn')?.addEventListener('click', () => setActiveSeasonId('2026-s3'));
    return;
  }

  root.innerHTML = `
    ${renderSeasonFilterBar(db)}
    <nav class="subnav" aria-label="赛果与录像子版块">
      <a href="#/results"><span>全部完赛赛果</span><span class="subnav-cnt">${allCompleted.length}</span></a>
      <a href="#/results/featured"><span>加时与胶着精选</span></a>
      <a href="#/demos" class="is-active"><span>Demo 下载中心</span><span class="subnav-cnt">${completed.length}</span></a>
    </nav>

    <div class="hltv-stats-layout">
      <aside class="col-stack">
        <div class="box side-filter">
          <div class="card-h"><h3>DEMO FILTERS</h3></div>
          <div class="side-filter-grp">
            <div class="side-filter-lbl">按地图筛选</div>
            <div class="side-filter-list" id="dmMapList">
              <button type="button" class="side-opt is-active" data-map="all"><span>全部地图</span><span>${completed.length}</span></button>
              ${maps.map(m => `<button type="button" class="side-opt" data-map="${esc(m.map)}"><span>${esc(m.map_name)}</span><span>${m.matches}</span></button>`).join('')}
            </div>
          </div>
          <div class="side-filter-grp">
            <div class="side-filter-lbl">按战队筛选</div>
            <select id="dmTeamSel" style="width:100%">
              <option value="all">全部 ${db.teams.length} 支战队</option>
              ${db.teams.map(t => `<option value="${esc(t.id)}">${esc(t.name)}${t.captain ? ` (${esc(t.captain)})` : ''}</option>`).join('')}
            </select>
          </div>
          <div class="side-filter-grp">
            <div class="side-filter-lbl">搜索场次 / 文件名</div>
            <input type="search" id="dmQuery" placeholder="搜战队或 Demo ID…" style="width:100%" />
          </div>
        </div>

        <div class="box">
          <div class="card-h"><h3>CS2 播放 Demo 指南</h3></div>
          <div class="card-b" style="font-size:13px;color:var(--text-secondary);line-height:1.65">
            <div>1. 点击右侧 <strong>下载 Demo</strong> 获取 <code>.zip</code> 压缩包并解压出 <code>.dem</code> 文件；</div>
            <div style="margin-top:4px">2. 将 <code>.dem</code> 放入 CS2 目录：<code>game/csgo/</code>；</div>
            <div style="margin-top:4px">3. 进入 CS2 按 <code>~</code> 打开控制台，输入 <code>playdemo 文件名</code>；</div>
            <div style="margin-top:4px">4. 播放中按 <code>Shift + F2</code> 呼出回放进度条控制面板。</div>
          </div>
        </div>
      </aside>

      <section class="col-stack">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <div>
            <h1 style="margin:0;font-size:17px;font-weight:800;color:var(--text-strong)">Demo 下载中心 · GOTV / Match Demos</h1>
            <div id="dmCount" class="txt-muted" style="font-size:12.5px;margin-top:2px"></div>
          </div>
          <span class="tag-pill mono">共收录 ${completed.length} 场 · 总计 ${totalMb.toFixed(1)} MB</span>
        </div>

        <div class="box">
          <div class="card-b flush tbl-wrap" id="dmTableWrap"></div>
        </div>
      </section>
    </div>
  `;

  bindSeasonFilterBar(root);
  let selMap = 'all';
  const teamSel = root.querySelector('#dmTeamSel');
  const queryEl = root.querySelector('#dmQuery');
  const countEl = root.querySelector('#dmCount');
  const tableWrap = root.querySelector('#dmTableWrap');

  const draw = () => {
    const tid = teamSel.value;
    const q = queryEl.value.trim().toLowerCase();
    const rows = completed.filter(m => {
      if (selMap !== 'all' && m.map !== selMap) return false;
      if (tid !== 'all' && m.home_id !== tid && m.away_id !== tid) return false;
      if (q) {
        const hay = `${m.home_label} ${m.away_label} ${m.map_name} ${m.dem_name} ${m.source_file}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const isLocalHost = ['127.0.0.1', 'localhost', '::1'].includes(location.hostname);
    countEl.textContent = isLocalHost
      ? `显示 ${rows.length} 份完整比赛录像（本地预览模式：直接映射本地 Demo 目录，下载即原档）`
      : (tourn.demo_share_url
        ? `显示 ${rows.length} 份完整比赛录像（公网模式：点击按钮前往云盘获取原始录像${tourn.demo_share_code ? `，提取码 ${tourn.demo_share_code}` : ''}）`
        : `显示 ${rows.length} 份完整比赛录像（公网静态版不包含大体积 .zip 原档，点击右侧可邮件联系获取或等待网盘链接更新）`);
    tableWrap.innerHTML = `
      <table class="dt">
        <thead>
          <tr>
            <th>日期 / 场次</th>
            <th>对阵与比分</th>
            <th>地图</th>
            <th>Demo ID</th>
            <th class="num">大小</th>
            <th class="num">操作</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(m => {
            const ta = db.teamById.get(m.home_id);
            const tb = db.teamById.get(m.away_id);
            const aWin = Boolean(m.winner_id) && m.winner_id === m.home_id;
            const bWin = Boolean(m.winner_id) && m.winner_id === m.away_id;
            const act = resolveDemoAction(m, tourn);
            const btnText = act.kind === 'local' ? '⬇ 下载' : (act.kind === 'external' || act.kind === 'share' ? '☁ 网盘' : '✉ 索取');
            const btnAttrs = act.kind === 'local' ? 'download' : (act.kind === 'external' || act.kind === 'share' ? 'target="_blank" rel="noopener noreferrer"' : '');
            return `
              <tr>
                <td>
                  <div class="mono" style="font-weight:700">${esc(m.date)}</div>
                  <div class="txt-muted" style="font-size:12px">${esc(m.round)}</div>
                </td>
                <td>
                  <a href="#/match/${encodeURIComponent(m.match_id)}" class="inline-link" style="color:var(--text-primary);text-decoration:none">
                    <span class="${bWin ? 'loser-txt' : 'winner-txt'}">${esc(ta?.name || m.home_label)}</span>
                    <strong class="mono" style="margin:0 6px"><span class="${aWin ? 'txt-good' : (bWin ? 'txt-bad' : 'txt-strong')}">${m.score_a}</span>:<span class="${bWin ? 'txt-good' : (aWin ? 'txt-bad' : 'txt-strong')}">${m.score_b}</span></strong>
                    <span class="${aWin ? 'loser-txt' : 'winner-txt'}">${esc(tb?.name || m.away_label)}</span>
                  </a>
                </td>
                <td><span class="tag-pill map">${esc(m.map_name)}</span></td>
                <td class="mono txt-muted" style="font-size:12.5px">${esc(m.dem_name || '—')}</td>
                <td class="num mono">${m.source_size_mb ? `${m.source_size_mb} MB` : '—'}</td>
                <td class="num">
                  <div style="display:inline-flex;gap:5px">
                    <a href="#/match/${encodeURIComponent(m.match_id)}" class="btn">战报</a>
                    <a href="${esc(act.url)}" ${btnAttrs} class="btn primary" title="${esc(act.label)}">${btnText}</a>
                  </div>
                </td>
              </tr>
            `;
          }).join('') || '<tr><td colspan="6" class="txt-muted" style="text-align:center;padding:22px">无匹配的 Demo 文件</td></tr>'}
        </tbody>
      </table>
    `;
  };

  root.querySelectorAll('#dmMapList .side-opt').forEach(btn => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('#dmMapList .side-opt').forEach(b => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      selMap = btn.dataset.map;
      draw();
    });
  });
  [teamSel, queryEl].forEach(el => el.addEventListener('input', draw));
  draw();
}
