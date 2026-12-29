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
  nonce: "cdd5765f5c9832d43ce06967db37fafe",
  mac: "57362ed2c29ebe1f528730ae87c6e19bb9fc1d1aa72cd610a1fe2ae68f93a4c4",
  count: 61,
  data:
    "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" +
    "gyCGLzNDxPefVH8e9lenl5A3dYsa",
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
