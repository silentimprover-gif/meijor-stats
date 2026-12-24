/**
 * about.js — MEI Rating 1.0 开源公式透明说明 + 合规与法律免责声明页
 */
import { esc } from '../store.js';

export function renderAbout(root, db) {
  const t = db.overview.tournament;
  root.innerHTML = `
    <div class="grid-2">
      <div class="card">
        <div class="card-h"><h2>MEI Rating 1.0 算法公开说明</h2><span class="tag-pill">100% 透明自算</span></div>
        <div class="card-b prose">
          <p>本站采用独立定义的 <strong>MEI Rating 1.0</strong> 综合实战评分体系，所有输入指标均直接从比赛录像（<code>.dem</code>）原生事件解析得出，不依赖也不抓取任何第三方数据平台的独创评分。</p>

          <h3>1. 综合评分线性公式（基准值 ≈ 1.00）</h3>
          <div class="formula-box">
Impact = 2.13 × KPR + 0.42 × APR - 0.41<br/>
       + 0.65 × ((OpeningKills - OpeningDeaths) / Rounds)<br/>
       + 0.45 × (ClutchesWon / Rounds)<br/><br/>
MEI Rating = 0.0073 × KAST% + 0.3591 × KPR - 0.5329 × DPR<br/>
           + 0.2372 × Impact + 0.0032 × ADR + 0.1587
          </div>

          <h3>2. 核心口径说明</h3>
          <ul>
            <li><strong>教练席隔离</strong>：每回合于 <code>freeze_end + 1s</code> 仅纳入 <code>is_alive == true</code> 的 5 名在场选手，自动剥离旁观教练，避免经济与场均数据失真。</li>
            <li><strong>KAST% 与补枪窗口</strong>：单回合达成击杀（Kill）、助攻/有效闪光助攻（Assist）、存活（Survive）或阵亡后 <strong>5 秒（320 ticks）内</strong>队友击杀凶手（Traded）均计入 KAST。</li>
            <li><strong>回合胜率波动（Round Swing %）</strong>：基于击杀发生瞬间双方存活人数与安包状态构建客观胜率状态函数，累计每次击杀/助攻/阵亡引起的本方回合胜率变化并按出场回合平均（正数为正向拉升，负数为负向拉低）。</li>
            <li><strong>有效伤害 ADR</strong>：单次伤害按 CS2 竞技惯例封顶 100 HP（扣除溢出伤害），仅统计敌对阵营伤害。</li>
            <li><strong>三轨 IGL 战术分类</strong>：综合冻结结束后 1s 装备构成（手枪 / Eco / 半起强起 / 全起长枪）、16s 与 22s 阵型分区与早期道具落点，自动归类为「默认开局 / 既定战术 / 半起强起 / 手枪局」。</li>
          </ul>
        </div>
      </div>

      <div class="card">
        <div class="card-h"><h2>非官方声明、知识产权与合规说明</h2><span class="tag-pill direct">合规架构</span></div>
        <div class="card-b prose">
          <h3>1. 非官方与非商业定位</h3>
          <p><strong>${esc(t.site_brand)}（${esc(t.site_brand_en)}）</strong>为 CS2 玩家爱好者独立维护的<strong>第三方、非官方、非商业化</strong>赛事数据统计站。本站与斗鱼直播、亿星传媒（YIXING）及「鱼姚妹JOR」赛事主办方、任何战队或俱乐部均<strong>无隶属、合作、赞助或官方授权关系</strong>。</p>

          <h3>2. 版权与肖像权零搬运原则</h3>
          <ul>
            <li><strong>数据自源</strong>：本站全部记分板、回合时间轴、对位矩阵与战术数据均基于公开比赛录像（<code>.dem</code>）自主解析生成，不爬取第三方网站数据库或独创榜单。</li>
            <li><strong>零搬运第三方美术/定妆照</strong>：本站不存储、不镜像、不二次改编赛事主办方或第三方站点的官方海报、吉祥物、战队队标及棚拍定妆照；左右两侧 CT / T 战术视觉图与 7 张地图横幅均为本站独立生成的原创素材，站内战队采用纯文字名称呈现，选手头像统一采用 Steam 游戏内公开二次元/图标头像，并已对真人人像照片采用女性阴影头像进行匿名化替代。</li>
            <li><strong>客观中性原则</strong>：本站仅展示可复核的客观赛场指标与正向/中性维度统计，不对任何选手或战队作出主观负面定性，不设匿名评论区。</li>
            <li><strong>严禁涉赌与商业竞猜</strong>：本站不含任何博彩外链、赔率信息或付费/兑现竞猜；作业模拟页仅为纯免费本地浏览器前端推演。</li>
          </ul>

          <h3>3. 游戏商标归属</h3>
          <p>Counter-Strike 2（CS2）及相关地图名称、武器名称归 <strong>Valve Corporation</strong> 所有。</p>

          <h3>4. 权利人联系与 24 小时快速删除通道</h3>
          <p>如任何赛事主办方、战队或参赛选手认为本站页面存在信息误差、肖像/著作权争议或其他不妥内容，请通过以下邮箱联系站长，核实后将于 <strong>24 小时内</strong> 完成修正或下架：</p>
          <div class="formula-box">联系邮箱：<a href="mailto:${esc(t.contact_email)}" class="inline-link">${esc(t.contact_email)}</a></div>
          <p class="txt-muted" style="font-size:13.5px">请在邮件标题注明涉及的选手 ID / 页面链接与诉求，核实后将于 24 小时内完成处理。</p>
        </div>
      </div>
    </div>
  `;
}
