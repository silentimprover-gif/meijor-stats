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
  salt: "mjtv-cards-totp-v2::",
  nonce: "4f6d84e4c5159950bc25fb943ef70637",
  mac: "6074e9c85bcd2b7b29be0f7178ee0a54e65670218d6f28838b16ac0c7896ba78",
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
