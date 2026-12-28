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
  nonce: "d6790070275deea68ff64bea2107205d",
  mac: "1cd7df1f7eed2d5913c8ee874db5730b6fd9dbd5b9427e4d4324671d57450c10",
  count: 61,
  data:
    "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" +
    "n4ie1Wq9YAHUJ0MGZk0fxiuVl8c=",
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
