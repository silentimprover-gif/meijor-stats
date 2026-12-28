/**
 * about.js — MEI Rating 3.0 开源公式透明说明 + 合规与法律免责声明页
 */
import { esc } from '../store.js';

export function renderAbout(root, db) {
  const t = db.overview.tournament;
  root.innerHTML = `
    <div class="grid-2">
      <div class="card">
        <div class="card-h"><h2>MEI Rating 3.0 算法公开说明</h2><span class="tag-pill">对标 HLTV 3.0 · 100% 透明自算</span></div>
        <div class="card-b prose">
          <p>本站采用独立定义并全面对标 HLTV Rating 3.0 理念的 <strong>MEI Rating 3.0</strong> 综合实战评分体系，所有输入指标均直接从比赛录像（<code>.dem</code>）原生事件解析得出，不依赖也不抓取任何第三方数据平台的独创评分。</p>

          <h3>1. 六维子评分与 60/40 权重结构（全赛事基准 = 1.00）</h3>
          <div class="formula-box">
<strong>产出维度（60%）</strong>：<br/>
  24% Round Swing（胜率摆动） + 15% Kills（经济修正 eKPR）<br/>
  + 13% Damage（经济修正有效伤害 eADR） + 8% Multi-Kill（经济修正多杀 eMK）<br/><br/>
<strong>效率与生存维度（40%）</strong>：<br/>
  22% Survival（经济修正阵亡控制 eDPR） + 18% KAST（经济修正参与率 eKAST）<br/><br/>
Sub_i = 1.00 + (经济修正指标 - T/CT 分边基准) / 归一化尺度<br/>
R_raw = Σ (Weight_i × Sub_i)<br/>
MEI Rating 3.0 = R_raw（≤ 1.50）；1.50 + tanh(R_raw - 1.50)（&gt; 1.50 高分段软压缩，渐近上限 2.50）
          </div>

          <h3>2. 六大核心机制（对齐 CS2 MR12 与 HLTV 3.0）</h3>
          <ul>
            <li><strong>六档经济加权对枪（Eco-Adjustment）</strong>：实时读取每次击杀与伤害瞬间的双方装备价值、护甲与持枪档位（初始手枪 / 升级手枪 / 微冲霰弹 / 次级步枪 / 全起长枪 / AWP），手枪局（R1/R13）权重恒为 <code>1.00</code>；全起长枪刷无甲 Eco 权重压低至 <code>~0.47</code>，AWP 对全起长枪轻度平衡至 <code>~0.94</code>，劣势手枪反杀全起最高奖励至 <code>1.48</code>，击杀与阵亡权重零和对称。</li>
            <li><strong>零和全上下文 Round Swing %（含分地图偏置 + 败局正向清零）</strong>：基于双方存活人数、装备战力差、安包状态与<strong>CS2 MR12 分地图 T/CT 均势偏置</strong>（如 Anubis 偏攻 <code>+0.12</code>、Nuke 偏守 <code>-0.22</code>、Mirage <code>-0.12</code>、Ancient <code>-0.08</code>、Inferno <code>-0.06</code>、Dust II <code>-0.02</code>、Cache <code>+0.06</code>）构建胜率模型，追踪每一次击杀、安包、拆包及回合终局结算的胜率变动；伤害贡献 ≥15 HP 及闪光助攻队友最高分享 40% 摆动分账，5 秒内成功补枪返还 20% 阵亡惩罚；<strong>对齐 HLTV 3.0 败局规则：输掉回合的选手单回合净 Swing 封顶为 <code>0.00%</code></strong>（杜绝空砍残局与出口刷人头抬升 Swing，并通过组内按比例缩放保持全赛事均值严格零和 <code>0.00%</code>）。</li>
            <li><strong>高分段平滑软压缩（对标 HLTV 3.0 极值收敛）</strong>：<code>≤ 1.50</code> 保持 100% 纯线性，<code>&gt; 1.50</code> 启用一阶连续平滑双曲正切压缩 <code>1.50 + tanh(R_raw - 1.50)</code>（严格单调递增、渐近上限 <code>2.50</code>），消除社区跨档赛事单图飙出 <code>3.0+</code> 的失真极端分，同时完全不影响常规分段区分度。</li>
            <li><strong>真实非溢出伤害（True ADR）与 40+ 伤害助攻</strong>：按受害者实时剩余血量精确截断击杀溢出伤害（彻底杜绝 AWP 爆头残血虚算 100 伤），并按 HLTV 3.0 标准将对被击杀目标造成 <strong>≥40 有效伤害</strong>及有效闪光助攻计入助攻与 KAST。</li>
            <li><strong>经济修正 KAST 与多杀（eKAST / eMK）</strong>：败局零贡献纯保枪温和折算为 <code>0.75</code> KAST（抑制消极保枪刷分），纯 Eco 局送死给予 <code>0.25</code> 容错；多杀回合（2K/3K/4K/5K）按当回合击杀经济权重折算，杜绝刷 Eco 三杀虚高。</li>
            <li><strong>T / CT 分边独立 1.00 基准</strong>：针对 CS2 MR12 攻防节奏差异分别标定 T 方与 CT 方基准线，总 Rating 严格等于按个人 T/CT 出场回合加权的攻防合成值，避免防守方天然虚高。</li>
            <li><strong>教练席隔离与三轨 IGL 战术分类</strong>：每回合于 <code>freeze_end + 1s</code> 仅纳入 <code>is_alive == true</code> 的 5 名在场选手，结合装备构成、16s/22s 阵型与早期道具落点自动归类战术。</li>
          </ul>
        </div>
      </div>

      <div class="card">
        <div class="card-h"><h2>非官方声明、知识产权与合规说明</h2><span class="tag-pill direct">合规架构</span></div>
        <div class="card-b prose">
          <h3>1. 非官方与非商业定位</h3>
          <p><strong>MJTV · ${esc(t.site_brand || '妹JOR 数据台')}</strong>为 CS2 玩家爱好者独立维护的<strong>第三方、非官方、非商业化</strong>赛事数据统计站。本站与斗鱼直播、亿星传媒（YIXING）及赛事主办方、任何战队或俱乐部均<strong>无隶属、合作、赞助或官方授权关系</strong>。</p>

          <h3>2. 版权与肖像权零搬运原则</h3>
          <ul>
            <li><strong>数据来源说明</strong>：2026 鱼姚妹JOR S3 全部记分板、回合时间轴、对位矩阵与三轨战术数据均基于公开比赛录像（<code>.dem</code>）自主解析生成；2026 妹力对决 S2 历史存档仅收录客观比分、BP 选图、逐回合结果与基础数据统计。</li>
            <li><strong>零搬运第三方美术/定妆照</strong>：本站不存储、不镜像、不二次改编赛事主办方或第三方站点的官方海报、吉祥物、战队队标及棚拍定妆照；左右两侧 CT / T 战术视觉图与 7 张地图横幅均为本站独立生成的原创素材，站内战队采用纯文字名称呈现，选手头像采用比赛账号 Steam 游戏头像。</li>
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
