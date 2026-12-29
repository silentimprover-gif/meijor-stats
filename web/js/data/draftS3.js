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
  nonce: "bbf21750b95d76f991c05bbd8087a189",
  mac: "cd047ad1d533b580ea13956c6d13d2b61220ef167d0cabedbe0ba2299f97e774",
  count: 61,
  data:
    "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" +
    "qKMld7ub7w==",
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
