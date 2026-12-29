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
  nonce: "efce2ff1fe47b83854b4b3d555ceb839",
  mac: "56579a5e6240e8365d0c732dd8ba62cd290ff832bf8a571de4e42e1e4eb2c4f2",
  count: 61,
  data:
    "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" +
    "271BaOAC9/pnH0fuZR1MKZIvIzqFAwoetqPtXg==",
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
