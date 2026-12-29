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
 * 队员卡性格与专精词条池（22 项，分三大维度）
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

  // 情绪与风险特质
  { id: 'impatient', label: '急躁', group: 'risk', color: '#f97316', bg: 'rgba(249,115,22,0.16)', bd: 'rgba(249,115,22,0.48)', desc: '节奏偏快爱主动找机会前压，手感火热能破局、失误也易掉点' },
  { id: 'arrogant', label: '自负', group: 'risk', color: '#fb7185', bg: 'rgba(251,113,133,0.16)', bd: 'rgba(251,113,133,0.48)', desc: '自信心极强、偏好个人对枪与极限操作，顺风统治力强、逆风易脱节' },
  { id: 'choker', label: '软脚虾', group: 'risk', color: '#f43f5e', bg: 'rgba(244,63,94,0.16)', bd: 'rgba(244,63,94,0.48)', desc: '高压赛点或生死局容易紧张变形，关键回合稳定性有待提升' },
  { id: 'fragile', label: '神经刀', group: 'risk', color: '#e879f9', bg: 'rgba(232,121,249,0.15)', bd: 'rgba(232,121,249,0.46)', desc: '状态上下限极大，手感爆发时能一人接管比赛、低迷时也易连续失准' },
  { id: 'toxic', label: '更衣室隐患', group: 'risk', color: '#ef4444', bg: 'rgba(239,68,68,0.18)', bd: 'rgba(239,68,68,0.52)', desc: '逆风局易上头或给队内沟通施压，考验队长情绪安抚与氛围管理' },
  { id: 'lax', label: '性格散漫', group: 'risk', color: '#fb923c', bg: 'rgba(251,146,60,0.16)', bd: 'rgba(251,146,60,0.48)', desc: '训练与临场节奏偏随性散漫，纪律性与专注度易出现松懈，需要队长及时提醒收紧' },
  { id: 'counter_helix', label: '反击螺旋', group: 'risk', color: '#f472b6', bg: 'rgba(244,114,182,0.16)', bd: 'rgba(244,114,182,0.48)', desc: '起手“我知道”' },
  { id: 'quirky_mind', label: '头脑清奇', group: 'risk', color: '#d946ef', bg: 'rgba(217,70,239,0.16)', bd: 'rgba(217,70,239,0.48)', desc: '脑回路与常人截然不同，常有出人意料的非常规选位与游戏理解，对手队友都猜不透' },
];

export const PLAYER_TRAIT_MAP = Object.fromEntries(PLAYER_TRAITS.map(t => [t.id, t]));

/**
 * 队伍三维度评分基准与 22 项特质加减分矩阵
 * 维度：纸面数值 (paper) · 临场发挥 (clutch) · 更衣室氛围 (locker)
 * 综合评分 = 纸面 × 45% + 临场 × 35% + 更衣室 × 20%（每项限制在 15–100 分）
 */
export const TEAM_DIM_BASE = Object.freeze({
  paper: 66,
  paperScale: 75,
  clutch: 70,
  locker: 72,
  min: 15,
  max: 100,
  weights: Object.freeze({ paper: 0.45, clutch: 0.35, locker: 0.20 }),
});

export const TRAIT_TEAM_SCORES = Object.freeze({
  // 团队与心态性格（正向）
  diligent:      Object.freeze({ paper:  1, clutch:  2, locker:   4 }),
  glue:          Object.freeze({ paper:  0, clutch:  2, locker:  10 }),
  big_heart:     Object.freeze({ paper:  1, clutch:  6, locker:   2 }),
  loyal:         Object.freeze({ paper:  0, clutch:  2, locker:   5 }),
  resilient:     Object.freeze({ paper:  1, clutch:  6, locker:   4 }),
  // 战术风格与武器专精
  midround:      Object.freeze({ paper:  2, clutch:  9, locker:   3 }),
  clutch:        Object.freeze({ paper:  1, clutch:  5, locker:   1 }),
  aggressive:    Object.freeze({ paper:  2, clutch:  1, locker:   0 }),
  passive:       Object.freeze({ paper:  0, clutch:  2, locker:   1 }),
  awp:           Object.freeze({ paper:  3, clutch:  1, locker:   0 }),
  rifle:         Object.freeze({ paper:  1, clutch:  0, locker:   0 }),
  smg:           Object.freeze({ paper:  1, clutch:  1, locker:   0 }),
  pistol:        Object.freeze({ paper:  1, clutch:  1, locker:   0 }),
  shotgun:       Object.freeze({ paper:  1, clutch:  1, locker:   0 }),
  // 情绪与风险特质
  impatient:     Object.freeze({ paper:  0, clutch: -4, locker:  -3 }),
  arrogant:      Object.freeze({ paper:  1, clutch: -3, locker:  -5 }),
  choker:        Object.freeze({ paper:  0, clutch: -5, locker:  -2 }),
  fragile:       Object.freeze({ paper:  2, clutch: -3, locker:  -2 }),
  toxic:         Object.freeze({ paper:  0, clutch: -2, locker: -10 }),
  lax:           Object.freeze({ paper: -2, clutch: -4, locker:  -5 }),
  counter_helix: Object.freeze({ paper:  0, clutch: -3, locker:  -8 }),
  quirky_mind:   Object.freeze({ paper:  0, clutch: -4, locker:  -2 }),
});

/**
 * 官方最终版队员卡加密固化载荷（全部 61 人已定稿锁定，全站只读不可修改，需输入正确访问密码实时解密）
 */
export const PLAYER_CARDS_LOCKED_FINAL = true;
export const ENCRYPTED_PLAYER_CARDS = Object.freeze({
  v: 2,
  rounds: 2000,
  salt: "mjtv-cards-totp-v2::",
  nonce: "507429d5aef5ccef30c2470bc730875e",
  mac: "015e66956e113231b94b3ba707a9c6ce845ad2bbf4a7bdf06a949f0f78f8b612",
  count: 61,
  data:
    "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",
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
