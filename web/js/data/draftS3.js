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
  nonce: "97698d6e849fe7a3c2e1b1fb5eb34ae9",
  mac: "a71661f43307e8c58ffd4f6ae0d9115a7b94ab950ca5b3906f34f12f9144cab7",
  count: 61,
  data:
    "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" +
    "saAjV6QlcihgcAdGcV6M",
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
