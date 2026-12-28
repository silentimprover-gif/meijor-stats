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
 * 队员卡性格与专精词条池（19 项，分三大维度供手动点选定稿）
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
];

export const PLAYER_TRAIT_MAP = Object.fromEntries(PLAYER_TRAITS.map(t => [t.id, t]));

/**
 * 官方最终版队员卡加密固化载荷（全部 61 人已定稿锁定，全站只读不可修改，需输入正确访问密码实时解密）
 */
export const PLAYER_CARDS_LOCKED_FINAL = true;
export const ENCRYPTED_PLAYER_CARDS = Object.freeze({
  v: 2,
  rounds: 2000,
  salt: "mjtv-s3-cards-final-v2::",
  nonce: "fe31d9b1f2fa8a9d321c836170328ab5",
  mac: "db1166dbe7f77707e67768eaca9e1ecc7dc0d2835d221a66aa50151e763e11e5",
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
