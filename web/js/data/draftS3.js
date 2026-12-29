/**
 * draftS3.js — 2026 鱼姚妹JOR S3 官方 60 人正式五档名单、12 位队长信息与选人大会规则配置
 * 所有实战数据（MEI Rating、ADR、KAST、定位与头像）均动态关联本站实时解析的 S3 正赛数据库。
 */

export const DRAFT_S3_RULES = {
  budget: 5000,
  unit: '币',
  tiers: ['S', 'A', 'B', 'C', 'D'],
  stages: [
    {
      tier: 'S',
      label: 'S 档',
      mode: 'open_auction',
      modeLabel: 'S 明拍',
      modeTag: '明拍竞价',
      minBid: 1500,
      bidStep: 100,
      reserveAfter: 600, // 必留 B(500) + C(100)
      summary: '1,500 起拍',
      desc: '12 位 S 档核心依次上台公开明拍，起拍价 1,500 币、每次加价 ≥ 100 币，价高者得；每队须至少预留 600 币（B 档 500 + C 档 100），单人最高出价上限 4,400 币。',
    },
    {
      tier: 'A',
      label: 'A 档',
      mode: 'free_order',
      modeLabel: 'A 顺选',
      modeTag: '免费顺选',
      minBid: 0,
      bidStep: 0,
      reserveAfter: 600,
      summary: '免费',
      desc: 'A 档选手全部免费（0 币）顺选。按 S 档明拍结束后的剩余预算由高到低排定 1–12 号顺位（同余额按赛前 Roll 点先后），S 档省钱越多，A 档顺位越靠前。',
    },
    {
      tier: 'B',
      label: 'B 档',
      mode: 'sealed_auction',
      modeLabel: 'B 暗拍',
      modeTag: '暗拍盲标',
      minBid: 500,
      bidStep: 50,
      reserveAfter: 100, // 必留 C(100)
      summary: '500 起拍',
      desc: '12 位 B 档选手逐位暗拍，未选 B 档的队长同时秘密报价（≥ 500 币或放弃），同时开标价高者得（同价以剩余预算高/Roll 点靠前者胜）；须至少预留 100 币给 C 档。',
    },
    {
      tier: 'C',
      label: 'C 档',
      mode: 'sealed_auction',
      modeLabel: 'C 暗拍',
      modeTag: '暗拍盲标',
      minBid: 100,
      bidStep: 50,
      reserveAfter: 0,
      summary: '100 起拍',
      desc: '12 位 C 档选手逐位暗拍，起拍价 100 币，出价上限为全部剩余余额。若想在 D 档拿到靠前免费顺位，仍需注意控制 C 档花费留存余额。',
    },
    {
      tier: 'D',
      label: 'D 档',
      mode: 'free_order',
      modeLabel: 'D 顺选',
      modeTag: '免费顺选',
      minBid: 0,
      bidStep: 0,
      reserveAfter: 0,
      summary: '免费',
      desc: 'D 档选手全部免费（0 币）顺选。按前四轮结束后的剩余预算由高到低排定顺位依次挑选，补齐 5 人正赛首发阵容，剩余余额保留不作它用。',
    },
  ],
  highlights: [
    '每队初始预算 5,000 币，需在 S / A / B / C / D 五个正式分档中各签下 1 名选手，组成 5 人正赛阵容。',
    '核心博弈点：S 档明拍花得越省，A 档免费顺位越高；B / C 档暗拍控好预算，D 档可抢下高顺位捡漏王牌。',
    '资金保底红线：S 档竞拍时须保留 ≥ 600 币（B 500 + C 100），B 档暗拍时须保留 ≥ 100 币；当本档仅剩最后 1 队未选时按底价保底成交。',
    '替补说明：PLMM 原选人大会 B 档成员「炸毛南书」因不可抗力于 12 月 17 日赛前退赛，由「蓝色短裙」临时替补 B 档出战正赛。',
  ],
};

export const TIER_META = {
  S: { label: 'S 档', full: 'S 档 · 核心王牌', mode: '明拍 1,500起', color: '#f59e0b', bg: 'rgba(245,158,11,0.16)', bd: 'rgba(245,158,11,0.45)' },
  A: { label: 'A 档', full: 'A 档 · 二号主力', mode: '免费顺选', color: '#a78bfa', bg: 'rgba(167,139,250,0.16)', bd: 'rgba(167,139,250,0.45)' },
  B: { label: 'B 档', full: 'B 档 · 中坚火力', mode: '暗拍 500起', color: '#38bdf8', bg: 'rgba(56,189,248,0.16)', bd: 'rgba(56,189,248,0.45)' },
  C: { label: 'C 档', full: 'C 档 · 战术拼图', mode: '暗拍 100起', color: '#34d399', bg: 'rgba(52,211,153,0.16)', bd: 'rgba(52,211,153,0.45)' },
  D: { label: 'D 档', full: 'D 档 · 潜力奇兵', mode: '免费顺选', color: '#94a3b8', bg: 'rgba(148,163,184,0.16)', bd: 'rgba(148,163,184,0.45)' },
};

/**
 * 队员卡性格与专精词条池（21 项，分三大维度）
 */
export const PLAYER_TRAIT_GROUPS = [
  { id: 'mindset', label: '团队与心态性格', sub: '正向职业素养、抗压与团队凝聚力' },
  { id: 'skill', label: '战术风格与武器专精', sub: '攻防风格、残局调度与招牌枪械' },
  { id: 'risk', label: '情绪与风险特质', sub: '双刃剑性格、情绪起伏或抗压隐患' },
];

export const PLAYER_TRAITS = [
  // 正向性格（团队与心态）
  { id: 'diligent', label: '认真负责', group: 'mindset', color: '#34d399', bg: 'rgba(52,211,153,0.16)', bd: 'rgba(52,211,153,0.45)', desc: '训练与执行一丝不苟，补防、道具与战术纪律性极高' },
  { id: 'glue', label: '团队粘合剂', group: 'mindset', color: '#2dd4bf', bg: 'rgba(45,212,191,0.16)', bd: 'rgba(45,212,191,0.45)', desc: '善于调节队内气氛与沟通节奏，是队内氛围的核心支柱' },
  { id: 'big_heart', label: '大心脏', group: 'mindset', color: '#f59e0b', bg: 'rgba(245,158,11,0.18)', bd: 'rgba(245,158,11,0.50)', desc: '越到赛点、加时或绝境越敢打敢拼，关键分从不手软' },
  { id: 'loyal', label: '忠诚可靠', group: 'mindset', color: '#60a5fa', bg: 'rgba(96,165,250,0.16)', bd: 'rgba(96,165,250,0.45)', desc: '服从团队安排，愿打辅助与脏活累活，发挥稳健值得托付' },
  { id: 'resilient', label: '抗压', group: 'mindset', color: '#10b981', bg: 'rgba(16,185,129,0.16)', bd: 'rgba(16,185,129,0.48)', desc: '逆风大比分落后或面对高压舆论/强敌点名时，仍能保持心态稳定发挥' },

  // 战术风格与武器专精
  { id: 'midround', label: '中期调度大师', group: 'skill', color: '#a78bfa', bg: 'rgba(167,139,250,0.16)', bd: 'rgba(167,139,250,0.45)', desc: '局势阅读敏锐，回合中期临场转点与默认决策老道' },
  { id: 'clutch', label: '残局大师', group: 'skill', color: '#fbbf24', bg: 'rgba(251,191,36,0.16)', bd: 'rgba(251,191,36,0.45)', desc: '1vN 残局思路清晰，选位、假拆与时间博弈收割能力强' },
  { id: 'aggressive', label: '风格激进', group: 'skill', color: '#f59e0b', bg: 'rgba(245,158,11,0.15)', bd: 'rgba(245,158,11,0.45)', desc: '主动抢前点、敢于首杀对枪与反推拿信息，善于撕开防线打乱节奏' },
  { id: 'passive', label: '风格保守', group: 'skill', color: '#94a3b8', bg: 'rgba(148,163,184,0.16)', bd: 'rgba(148,163,184,0.45)', desc: '主打稳健架点、保枪控图与后期补防，极少无谓前压白给' },
  { id: 'awp', label: '狙击手专精', group: 'skill', color: '#38bdf8', bg: 'rgba(56,189,248,0.16)', bd: 'rgba(56,189,248,0.45)', desc: 'AWP 大狙架点与中远距离首杀极具威慑力，能改变对手进攻节奏' },
  { id: 'rifle', label: '步枪专精', group: 'skill', color: '#818cf8', bg: 'rgba(129,140,248,0.16)', bd: 'rgba(129,140,248,0.45)', desc: 'AK-47 / M4 长枪正面钢枪、定位与控枪扫射稳定高效' },
  { id: 'smg', label: '吹风机专精', group: 'skill', color: '#22d3ee', bg: 'rgba(34,211,238,0.16)', bd: 'rgba(34,211,238,0.45)', desc: 'MAC-10 / MP9 / P90 等冲锋枪跑打拉枪极凶，反 Eco 与强起近点刷屏效率极高' },
  { id: 'pistol', label: '手枪专精', group: 'skill', color: '#c084fc', bg: 'rgba(192,132,252,0.16)', bd: 'rgba(192,132,252,0.45)', desc: '手枪局与 Eco 翻盘局 USP / Glock / 沙鹰点射爆头亮眼' },
  { id: 'shotgun', label: '散弹枪专精', group: 'skill', color: '#fb923c', bg: 'rgba(251,146,60,0.16)', bd: 'rgba(251,146,60,0.45)', desc: 'XM1014 / MAG-7 / Nova 近点贴脸奇兵，强起与近点守包杀伤力强' },
  { id: 'counter_helix', label: '反击螺旋', group: 'skill', color: '#f472b6', bg: 'rgba(244,114,182,0.16)', bd: 'rgba(244,114,182,0.48)', desc: '遭压制或被贴脸围攻时偶现神奇反击螺旋，越挨打越能冷不丁转出奇袭反杀' },

  // 情绪与风险特质
  { id: 'impatient', label: '急躁', group: 'risk', color: '#f97316', bg: 'rgba(249,115,22,0.16)', bd: 'rgba(249,115,22,0.48)', desc: '节奏偏快爱主动找机会前压，手感火热能破局、失误也易掉点' },
  { id: 'arrogant', label: '自负', group: 'risk', color: '#fb7185', bg: 'rgba(251,113,133,0.16)', bd: 'rgba(251,113,133,0.48)', desc: '自信心极强、偏好个人对枪与极限操作，顺风统治力强、逆风易脱节' },
  { id: 'choker', label: '软脚虾', group: 'risk', color: '#f43f5e', bg: 'rgba(244,63,94,0.16)', bd: 'rgba(244,63,94,0.48)', desc: '高压赛点或生死局容易紧张变形，关键回合稳定性有待提升' },
  { id: 'fragile', label: '神经刀', group: 'risk', color: '#e879f9', bg: 'rgba(232,121,249,0.15)', bd: 'rgba(232,121,249,0.46)', desc: '状态上下限极大，手感爆发时能一人接管比赛、低迷时也易连续失准' },
  { id: 'toxic', label: '更衣室隐患', group: 'risk', color: '#ef4444', bg: 'rgba(239,68,68,0.18)', bd: 'rgba(239,68,68,0.52)', desc: '逆风局易上头或给队内沟通施压，考验队长情绪安抚与氛围管理' },
  { id: 'lax', label: '性格散漫', group: 'risk', color: '#fb923c', bg: 'rgba(251,146,60,0.16)', bd: 'rgba(251,146,60,0.48)', desc: '训练与临场节奏偏随性散漫，纪律性与专注度易出现松懈，需要队长及时提醒收紧' },
];

export const PLAYER_TRAIT_MAP = Object.fromEntries(PLAYER_TRAITS.map(t => [t.id, t]));

/**
 * 官方最终版队员卡加密固化载荷（全部 61 人已定稿锁定，全站只读不可修改，需输入正确访问密码实时解密）
 */
export const PLAYER_CARDS_LOCKED_FINAL = true;
export const ENCRYPTED_PLAYER_CARDS = Object.freeze({
  v: 2,
  rounds: 2000,
  salt: "mjtv-cards-totp-v2::",
  nonce: "ba7ffce9cc1a9766285d069b40b553d0",
  mac: "ec7a178dfc6ae322d2a2797ac5cf5c55732b8348e6e7aa1b66baa3af795a5cf9",
  count: 61,
  data:
    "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" +
    "8JupaQ==",
});

/**
 * 2026 鱼姚妹JOR S3 官方 60 人正式五档名单（严格按官方分档表顺序，12 人 × 5 档 = 60 人）
 */
export const OFFICIAL_S3_TIERS = [
  // ==================== S 档 (12) ====================
  { tier: 'S', order: 1, officialName: '小悦神', playerId: 's_76561198397558601', teamId: 'mmgg' },
  { tier: 'S', order: 2, officialName: '刀妹', playerId: 's_76561199094190567', teamId: 'wld' },
  { tier: 'S', order: 3, officialName: '超超', playerId: 's_76561199878899502', teamId: 'pero' },
  { tier: 'S', order: 4, officialName: '颜七Ysang', playerId: 's_76561199681471628', teamId: 'fup' },
  { tier: 'S', order: 5, officialName: '瓜妹', playerId: 's_76561198332065719', teamId: 'ycw' },
  { tier: 'S', order: 6, officialName: '薯条', playerId: 's_76561198161751479', teamId: 'sft' },
  { tier: 'S', order: 7, officialName: 'BBT', playerId: 's_76561198392252183', teamId: 'ctg' },
  { tier: 'S', order: 8, officialName: '流星', playerId: 's_76561199056383984', teamId: 'hnyz' },
  { tier: 'S', order: 9, officialName: '秋秋', playerId: 's_76561198412713860', teamId: 'plmm' },
  { tier: 'S', order: 10, officialName: '希文', playerId: 's_76561198330978356', teamId: 'fchh', estPrice: 3200 },
  { tier: 'S', order: 11, officialName: '飞鸟', playerId: 's_76561198868564076', teamId: 'jdnn', estPrice: 2900 },
  { tier: 'S', order: 12, officialName: '张乐欣', playerId: 's_76561199046002977', teamId: 'ndwb' },

  // ==================== A 档 (12) ====================
  { tier: 'A', order: 1, officialName: '地狱小猫', playerId: 's_76561199384682599', teamId: 'plmm' },
  { tier: 'A', order: 2, officialName: '橘子可', playerId: 's_76561198418592079', teamId: 'sft' },
  { tier: 'A', order: 3, officialName: 'KUMO', playerId: 's_76561199090770667', teamId: 'ndwb' },
  { tier: 'A', order: 4, officialName: '童夕', playerId: 's_76561198328690662', teamId: 'fup' },
  { tier: 'A', order: 5, officialName: '圆圆子', playerId: 's_76561198970396712', teamId: 'fchh' },
  { tier: 'A', order: 6, officialName: '零斯几', playerId: 's_76561198317420490', teamId: 'ctg' },
  { tier: 'A', order: 7, officialName: '好运', playerId: 's_76561199416779785', teamId: 'hnyz' },
  { tier: 'A', order: 8, officialName: '肉松', playerId: 's_76561199031784403', teamId: 'jdnn' },
  { tier: 'A', order: 9, officialName: '森宝', playerId: 's_76561198418316784', teamId: 'pero' },
  { tier: 'A', order: 10, officialName: '小青青', playerId: 's_76561199678675152', teamId: 'mmgg' },
  { tier: 'A', order: 11, officialName: '栖月', playerId: 's_76561198808372790', teamId: 'ycw' },
  { tier: 'A', order: 12, officialName: '雪碧', playerId: 's_76561198431087650', teamId: 'wld' },

  // ==================== B 档 (12) ====================
  { tier: 'B', order: 1, officialName: 'Tulip', playerId: 's_76561199089186666', teamId: 'ndwb' },
  { tier: 'B', order: 2, officialName: 'bula', playerId: 's_76561199165837697', teamId: 'ctg' },
  { tier: 'B', order: 3, officialName: '小300TwT', playerId: 's_76561198423101682', teamId: 'mmgg' },
  { tier: 'B', order: 4, officialName: '万万', playerId: 's_76561199151268970', teamId: 'ycw' },
  { tier: 'B', order: 5, officialName: '雪糕', playerId: 's_76561199047612321', teamId: 'hnyz' },
  { tier: 'B', order: 6, officialName: '洛宝', playerId: 's_76561199013608639', teamId: 'sft' },
  { tier: 'B', order: 7, officialName: '喵七七', playerId: 's_76561198951405222', teamId: 'pero' },
  {
    tier: 'B', order: 8, officialName: '南书', playerId: 's2p_cg_pl_manual_735', teamId: 'plmm',
    withdrawnS3: true,
    statsSource: '2026 S2 参考',
    subNote: '原 PLMM 选人大会 B 档成员，因不可抗力于 12 月 17 日赛前退赛；数据参考 2026 妹力对决 S2（9 场 330 回合 1.07 Rating）',
    newsId: 'roster-2026-12-17-nanshu-laseduanqun',
    fallbackStats: {
      name: '南书',
      avatar: 'assets/avatars/silhouette_female.jpg',
      rating: 1.07, adr: 81.5, kast: 78.5, kd: 1.18, hs_pct: 0, swing: 1.52,
      opening_kills: 0, opening_deaths: 0, fk_diff: 0, awp_kills: 0,
      clutches_won: 0, clutches_att: 0, ud_per_round: 0,
      rounds: 330, matches: 9, t_rating: 1.07, ct_rating: 1.07,
      multi_kills: { k2: 0, k3: 0, k4: 0, k5: 0 },
      weapons: [],
      role: { code: 'RIFLE', label: '核心步枪' },
    },
  },
  { tier: 'B', order: 9, officialName: '李多蛋', playerId: 's_76561198620156263', teamId: 'wld' },
  { tier: 'B', order: 10, officialName: '慌慌', playerId: 's_76561198841240375', teamId: 'fup' },
  { tier: 'B', order: 11, officialName: '兔子璐璐', playerId: 's_76561198874016443', teamId: 'fchh' },
  { tier: 'B', order: 12, officialName: '竹宝', playerId: 's_76561199041696011', teamId: 'jdnn' },

  // ==================== C 档 (12) ====================
  { tier: 'C', order: 1, officialName: '古堡龙姬', playerId: 's_76561198862347326', teamId: 'mmgg' },
  { tier: 'C', order: 2, officialName: '柔妹', playerId: 's_76561198430230136', teamId: 'pero' },
  { tier: 'C', order: 3, officialName: '钓钓', playerId: 's_76561198417081493', teamId: 'sft' },
  { tier: 'C', order: 4, officialName: '朵拉', playerId: 's_76561198400455123', teamId: 'fup' },
  { tier: 'C', order: 5, officialName: '滋滋', playerId: 's_76561199007294099', teamId: 'plmm' },
  { tier: 'C', order: 6, officialName: '立花花', playerId: 's_76561198816199109', teamId: 'jdnn' },
  { tier: 'C', order: 7, officialName: '小龟', playerId: 's_76561199089281109', teamId: 'ndwb' },
  { tier: 'C', order: 8, officialName: '噗噗', playerId: 's_76561199008456224', teamId: 'fchh' },
  { tier: 'C', order: 9, officialName: '憨憨', playerId: 's_76561199042097833', teamId: 'wld' },
  { tier: 'C', order: 10, officialName: '爆米花', playerId: 's_76561198957570367', teamId: 'ycw' },
  { tier: 'C', order: 11, officialName: '毛毛菜', playerId: 's_76561199261281750', teamId: 'ctg' },
  { tier: 'C', order: 12, officialName: '小笨蛋', playerId: 's_76561199182212849', teamId: 'hnyz' },

  // ==================== D 档 (12) ====================
  { tier: 'D', order: 1, officialName: '永恒娘', playerId: 's_76561199227517354', teamId: 'pero' },
  { tier: 'D', order: 2, officialName: '电饭宝', playerId: 's_76561199039451434', teamId: 'jdnn' },
  { tier: 'D', order: 3, officialName: '小欣欣', playerId: 's_76561198767229622', teamId: 'mmgg' },
  { tier: 'D', order: 4, officialName: '全智梨', playerId: 's_76561198970803755', teamId: 'plmm' },
  { tier: 'D', order: 5, officialName: '三吃', playerId: 's_76561198967738542', teamId: 'wld' },
  { tier: 'D', order: 6, officialName: '毛毛ma', playerId: 's_76561198764163920', teamId: 'fchh' },
  { tier: 'D', order: 7, officialName: '小鱼', playerId: 's_76561198430888946', teamId: 'ctg' },
  { tier: 'D', order: 8, officialName: '绵绵', playerId: 's_76561198827255590', teamId: 'sft' },
  { tier: 'D', order: 9, officialName: '少侠29', playerId: 's_76561198393827791', teamId: 'hnyz' },
  { tier: 'D', order: 10, officialName: '甜瓜', playerId: 's_76561198435302155', teamId: 'fup' },
  { tier: 'D', order: 11, officialName: '李逵', playerId: 's_76561198940249662', teamId: 'ndwb' },
  { tier: 'D', order: 12, officialName: '酸甜酱', playerId: 's_76561198433327649', teamId: 'ycw' },
];

/**
 * 赛前替补选手：不进入 60 人选人大会池，但保留在「队员卡」卡池（61 人）及「真实选人复盘」正赛实打阵容中
 */
export const EXTRA_CARD_PLAYERS = [
  {
    tier: 'B', order: 13, officialName: '蓝色短裙', playerId: 's_76561199062742698', teamId: 'plmm',
    inDraft: false,
    isSub: true,
    subFor: '南书',
    subNote: 'S3 赛前临时替补（顶替退赛的 B 档「炸毛南书」代表 PLMM 出战正赛）',
    newsId: 'roster-2026-12-17-nanshu-laseduanqun',
  },
];

function hydrateEntry(row, s3Db) {
  const live = s3Db.playerById.get(row.playerId) || null;
  const fb = row.fallbackStats || null;
  const src = live || fb;
  const team = s3Db.teamById.get(row.teamId);
  return {
    ...row,
    inDraft: row.inDraft !== false,
    id: row.playerId,
    name: src?.name || row.officialName,
    displayName: row.officialName,
    gameName: src?.name || row.officialName,
    avatar: src?.avatar || null,
    team,
    teamName: team?.name || row.teamId,
    teamColor: team?.color || '#5ca6eb',
    captain: team?.captain || '',
    rating: Number(src?.rating ?? 0.9),
    adr: Number(src?.adr ?? 70),
    kast: Number(src?.kast ?? 70),
    kd: Number(src?.kd ?? 0.9),
    hs_pct: Number(src?.hs_pct ?? 0),
    swing: Number(src?.swing ?? 0),
    opening_kills: Number(src?.opening_kills ?? 0),
    opening_deaths: Number(src?.opening_deaths ?? 0),
    fk_diff: Number(src?.fk_diff ?? 0),
    awp_kills: Number(src?.awp_kills ?? 0),
    clutches_won: Number(src?.clutches_won ?? 0),
    clutches_att: Number(src?.clutches_att ?? 0),
    multi_kills: src?.multi_kills || { k2: 0, k3: 0, k4: 0, k5: 0 },
    weapons: Array.isArray(src?.weapons) ? src.weapons : [],
    ud_per_round: Number(src?.ud_per_round ?? 0),
    t_rating: Number(src?.sides?.T?.rating ?? src?.t_rating ?? src?.rating ?? 0.9),
    ct_rating: Number(src?.sides?.CT?.rating ?? src?.ct_rating ?? src?.rating ?? 0.9),
    rounds: Number(src?.rounds ?? 0),
    matches: Number(src?.matches ?? 0),
    role: src?.role || { code: 'RIFLE', label: '核心步枪' },
    live,
    hasS3Profile: Boolean(live),
    profileHref: live
      ? `#/player/${encodeURIComponent(row.playerId)}`
      : (row.newsId ? `#/news/article/${encodeURIComponent(row.newsId)}` : '#/draft/cards'),
  };
}

function enrichTierStats(listByTier, allList) {
  const tierStats = {};
  for (const t of DRAFT_S3_RULES.tiers) {
    const list = listByTier[t];
    const sorted = list.slice().sort((a, b) => (b.rating - a.rating) || (b.adr - a.adr));
    const minR = sorted[sorted.length - 1]?.rating ?? 0.5;
    const maxR = sorted[0]?.rating ?? 1.5;
    const avgR = list.reduce((s, p) => s + p.rating, 0) / Math.max(1, list.length);
    const avgAdr = list.reduce((s, p) => s + p.adr, 0) / Math.max(1, list.length);
    tierStats[t] = { avgRating: avgR, avgAdr, minRating: minR, maxRating: maxR };

    sorted.forEach((p, idx) => {
      p.tierRank = idx + 1;
      p.vsTierAvg = Number((p.rating - avgR).toFixed(2));
      const norm = maxR > minR ? (p.rating - minR) / (maxR - minR) : 0.5;
      if (typeof p.estPrice === 'number' && Number.isFinite(p.estPrice)) {
        // 保留自定义估值
      } else if (t === 'S') {
        p.estPrice = Math.round((1500 + norm * 2100) / 100) * 100;
      } else if (t === 'B') {
        p.estPrice = Math.round((500 + norm * 1100) / 50) * 50;
      } else if (t === 'C') {
        p.estPrice = Math.round((100 + norm * 750) / 50) * 50;
      } else {
        p.estPrice = 0;
      }
    });
  }

  const prevTierMap = { A: 'S', B: 'A', C: 'B', D: 'C' };
  for (const p of allList) {
    const upper = prevTierMap[p.tier];
    p.crossTier = Boolean(upper && Number(p.rating.toFixed(2)) >= Number(tierStats[upper].avgRating.toFixed(2)));
  }
  return tierStats;
}

/**
 * 结合实时 S3 正赛数据，构建三套清晰分离的视图池：
 *  - all / byTier / byId / byTeamTier: 60 人官方选人池（含南书，不含蓝色短裙）
 *  - cardAll / cardById: 61 人队员卡池（含南书 + 保留替补蓝色短裙）
 *  - recapAll / recapByTier / recapByTeamTier / recapTierStats: 60 人 S3 正赛实打复盘池（PLMM B 档为实际出战的蓝色短裙）
 */
export function buildDraftPool(s3Db) {
  const byTier = { S: [], A: [], B: [], C: [], D: [] };
  const all = [];
  for (const row of OFFICIAL_S3_TIERS) {
    const item = hydrateEntry(row, s3Db);
    byTier[row.tier].push(item);
    all.push(item);
  }
  const tierStats = enrichTierStats(byTier, all);

  // 额外队员卡池成员（如 S3 正赛替补 蓝色短裙）
  const extraCards = EXTRA_CARD_PLAYERS.map(row => {
    const item = hydrateEntry(row, s3Db);
    const ts = tierStats[row.tier];
    const norm = ts && ts.maxRating > ts.minRating
      ? Math.max(0, Math.min(1, (item.rating - ts.minRating) / (ts.maxRating - ts.minRating)))
      : 0.5;
    if (typeof item.estPrice !== 'number') {
      item.estPrice = row.tier === 'B' ? Math.round((500 + norm * 1100) / 50) * 50 : 0;
    }
    const betterCnt = byTier[row.tier].filter(x => x.rating > item.rating).length;
    item.tierRank = betterCnt + 1;
    item.vsTierAvg = ts ? Number((item.rating - ts.avgRating).toFixed(2)) : 0;
    item.crossTier = false;
    return item;
  });

  // 真实正赛复盘池：将赛前退赛的南书替换为实际出战的蓝色短裙，确保 S3 战绩与队均 Rating 100% 准确
  const recapByTier = { S: [], A: [], B: [], C: [], D: [] };
  const recapAll = [];
  const subByTeamTier = new Map(EXTRA_CARD_PLAYERS.map(r => [`${r.teamId}|${r.tier}`, r]));
  for (const row of OFFICIAL_S3_TIERS) {
    const useRow = (row.withdrawnS3 && subByTeamTier.has(`${row.teamId}|${row.tier}`))
      ? { ...subByTeamTier.get(`${row.teamId}|${row.tier}`), order: row.order }
      : row;
    const item = hydrateEntry(useRow, s3Db);
    recapByTier[useRow.tier].push(item);
    recapAll.push(item);
  }
  const recapTierStats = enrichTierStats(recapByTier, recapAll);

  const byId = new Map(all.map(p => [p.id, p]));
  const byTeamTier = {};
  for (const p of all) {
    if (!byTeamTier[p.teamId]) byTeamTier[p.teamId] = {};
    byTeamTier[p.teamId][p.tier] = p;
  }

  const recapByTeamTier = {};
  for (const p of recapAll) {
    if (!recapByTeamTier[p.teamId]) recapByTeamTier[p.teamId] = {};
    recapByTeamTier[p.teamId][p.tier] = p;
  }

  // 队员卡池（61 人）：将蓝色短裙紧邻 PLMM / B 档呈现
  const cardAll = [...all, ...extraCards];
  const cardById = new Map(cardAll.map(p => [p.id, p]));

  return {
    all, byTier, byId, byTeamTier, tierStats,
    extraCards, cardAll, cardById,
    recapAll, recapByTier, recapByTeamTier, recapTierStats,
  };
}
