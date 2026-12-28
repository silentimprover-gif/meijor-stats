"""
rating_engine.py — MEI Rating 3.0 (对标 HLTV Rating 3.0 六维经济加权 + Round Swing 评分引擎)
所有公式完全公开透明、纯基于 Demo 原生事件自算，无黑盒、无第三方商标。

核心架构（60% 进攻产出 + 40% 效率/生存稳定性，T/CT 分边 1.00 校准）：
  - Output (60%):
      24% Round Swing (胜率摆动 · 含分地图攻防偏置/经济/人数/安包/补枪分账/败局正向清零)
      15% Kills       (经济修正击杀 eKPR)
      13% Damage      (经济修正有效伤害 eADR · 已剔除溢出伤害)
       8% Multi-Kill  (经济修正多杀强度 eMK)
  - Efficiency & Survival (40%):
      22% Survival    (经济修正阵亡控制 eDPR)
      18% KAST        (经济修正参与率 eKAST · 40+伤害助攻 + 5s补枪 + 保枪折扣)
  - High-End Soft Compression:
      <= 1.50 保持纯线性；> 1.50 平滑双曲正切软压缩 (1.50 + tanh(r - 1.50))，渐近上限 2.50。
"""

import math

# ---------------------------------------------------------------------------
# CS2 MR12 分边基准常量（固定公开常量，确保单场与跨场 Rating 稳定且不漂移）
# ---------------------------------------------------------------------------
BASELINES_V3 = {
    "T": {
        "e_kpr": 0.655,
        "e_dpr": 0.695,
        "e_adr": 72.0,
        "e_kast": 75.0,
        "e_mk_pts": 0.192,
    },
    "CT": {
        "e_kpr": 0.690,
        "e_dpr": 0.655,
        "e_adr": 75.5,
        "e_kast": 75.5,
        "e_mk_pts": 0.206,
    },
}

# 6 项子评分权重（60% 产出 + 40% 生存/效率）
WEIGHTS_V3 = {
    "swing": 0.24,
    "kills": 0.15,
    "damage": 0.13,
    "survival": 0.22,
    "kast": 0.18,
    "multi_kill": 0.08,
}

# 各子评分单标准差归一化尺度（对齐 HLTV 3.0 数值区间：均值 1.00，ZywOo 基准 ≈ 1.27）
SCALES_V3 = {
    "swing": 9.8,
    "kills": 0.34,
    "damage": 36.0,
    "survival": 0.25,
    "kast": 19.5,
    "multi_kill": 0.18,
}

# 高分段平滑软压缩参数（<= 1.50 纯线性；> 1.50 一阶平滑压缩，渐近上限 2.50，防止跨档炸鱼飙出 3.0+ 极端值）
HIGH_SOFT_KNEE = 1.50
HIGH_SOFT_SPAN = 1.00

# CS2 MR12 分地图 T/CT 初始均势 log-odds 偏置（sigmoid(bias) = 5v5 均势 T 胜率）
DEFAULT_MAP_SIDE_BIAS = -0.06  # 通用兜底 (~48.5% T / 51.5% CT)
MAP_SIDE_BIAS = {
    "de_anubis": 0.12,    # ~53.0% T / 47.0% CT（强攻图）
    "de_cache": 0.06,     # ~51.5% T / 48.5% CT（微攻图）
    "de_vertigo": 0.00,   # ~50.0% T / 50.0% CT（均衡图）
    "de_dust2": -0.02,    # ~49.5% T / 50.5% CT（均衡微守）
    "de_inferno": -0.06,  # ~48.5% T / 51.5% CT（微守图）
    "de_ancient": -0.08,  # ~48.0% T / 52.0% CT（中守图）
    "de_mirage": -0.12,   # ~47.0% T / 53.0% CT（偏守图）
    "de_overpass": -0.14, # ~46.5% T / 53.5% CT（偏守图）
    "de_nuke": -0.22,     # ~44.5% T / 55.5% CT（强守图）
    "de_train": -0.22,    # ~44.5% T / 55.5% CT（强守图）
}


def map_side_bias(map_name: str = "") -> float:
    """返回指定 CS2 地图的 5v5 均势 T/CT log-odds 偏置。"""
    return MAP_SIDE_BIAS.get(str(map_name or "").strip().lower(), DEFAULT_MAP_SIDE_BIAS)


def soft_compress_rating(raw_val: float) -> float:
    """
    高分段平滑软压缩（C1 连续、严格单调）：
      - raw_val <= 1.50：完全保持原线性值，确保常规分段与赛事均值不受影响
      - raw_val >  1.50：1.50 + tanh(raw_val - 1.50)，渐近上限 2.50，对齐 HLTV 3.0 极值观感
    """
    if raw_val <= 0.0:
        return 0.0
    if raw_val <= HIGH_SOFT_KNEE:
        return raw_val
    return HIGH_SOFT_KNEE + HIGH_SOFT_SPAN * math.tanh((raw_val - HIGH_SOFT_KNEE) / HIGH_SOFT_SPAN)

# 6 级装备战力表（用于 Eco-Adjustment 经济加权对枪）
EQUIP_TIER_POWER = {
    1: 0.25,  # 初始手枪 / 无甲纯 Eco
    2: 0.45,  # 升级手枪 / 有甲手枪局
    3: 0.68,  # 微冲 / 霰弹 / 重型强起
    4: 0.86,  # 次级步枪 (FAMAS/Galil/鸟狙/半甲步枪)
    5: 1.00,  # 主力全起长枪 (AK/M4/AUG/SG + 甲 + 道具)
    6: 1.12,  # 全起 AWP 狙击
}

TIER1_RIFLES = {"AK-47", "M4A4", "M4A1-S", "AUG", "SG 553"}
TIER2_RIFLES = {"FAMAS", "Galil AR", "SSG 08", "G3SG1", "SCAR-20"}
SMG_SHOTGUN_SET = {"MP9", "MAC-10", "MP7", "MP5-SD", "UMP-45", "P90", "PP-Bizon", "XM1014", "MAG-7", "Nova", "Sawed-Off", "M249", "Negev"}
UPG_PISTOL_SET = {"Desert Eagle", "Tec-9", "Five-SeveN", "P250", "CZ75-Auto", "Dual Berettas", "R8 Revolver"}


def equip_power(
    equip_val: int,
    active_wpn: str = "",
    start_inv: set | None = None,
    armor: int = 0,
) -> float:
    """将选手交火瞬间的装备价值与武器归入 HLTV 3.0 六档战力 [0.25 .. 1.12]。"""
    inv = start_inv or set()
    eq = max(0, int(equip_val or 0))
    if active_wpn == "AWP" or ("AWP" in inv and eq >= 4750):
        return EQUIP_TIER_POWER[6]
    if (active_wpn in TIER1_RIFLES and eq >= 3400) or eq >= 4100:
        return EQUIP_TIER_POWER[5]
    if active_wpn in TIER1_RIFLES or active_wpn in TIER2_RIFLES or eq >= 3000:
        return EQUIP_TIER_POWER[4]
    if active_wpn in SMG_SHOTGUN_SET or eq >= 1950:
        return EQUIP_TIER_POWER[3]
    if active_wpn in UPG_PISTOL_SET or eq >= 950 or int(armor or 0) >= 50:
        return EQUIP_TIER_POWER[2]
    return EQUIP_TIER_POWER[1]


def duel_eco_weight(p_atk: float, p_vic: float, is_pistol_round: bool = False) -> float:
    """
    计算单次对枪/伤害的经济修正权重（零和对称：击杀权重 == 受害者阵亡权重）：
      - 手枪局（R1/R13）双方均 $800 平等开局，权重恒为 1.00
      - 优势装备击杀劣势装备（如全起 AK 杀无甲 Eco）：权重降至 ~0.47，抑制刷 Eco 虚高
      - AWP 击杀全起长枪：轻度平衡至 ~0.94
      - 劣势装备反杀优势装备（如沙鹰/无甲手枪反杀全起 AK）：最高奖励至 1.48
    """
    if is_pistol_round:
        return 1.0
    ratio = max(0.15, p_vic) / max(0.25, p_atk)
    if ratio <= 1.0:
        w = ratio ** 0.55
    else:
        w = min(1.48, ratio ** 0.42)
    return max(0.40, min(1.48, w))


def _weighted_baseline(side: str, t_rounds: int, ct_rounds: int) -> dict:
    if side == "T":
        return BASELINES_V3["T"]
    if side == "CT":
        return BASELINES_V3["CT"]
    tot = t_rounds + ct_rounds
    if tot <= 0:
        w_t, w_ct = 0.5, 0.5
    else:
        w_t = t_rounds / tot
        w_ct = ct_rounds / tot
    bt, bc = BASELINES_V3["T"], BASELINES_V3["CT"]
    return {k: w_t * bt[k] + w_ct * bc[k] for k in bt}


def compute_mei_rating_3(
    rounds: int,
    kills: int,
    deaths: int,
    assists: int,
    damage: float,
    kast_rounds: float,
    swing_sum: float,
    eco_kills: float | None = None,
    eco_deaths: float | None = None,
    eco_damage: float | None = None,
    eco_kast: float | None = None,
    mk_rounds: int = 0,
    eco_mk_rounds: float | None = None,
    eco_mk_pts: float | None = None,
    side: str = "ALL",
    t_rounds: int = 0,
    ct_rounds: int = 0,
) -> dict:
    """
    MEI Rating 3.0：对标 HLTV Rating 3.0 六大子评分体系（经济加权 + Round Swing + T/CT 分边校准）。
    保证 Overall Rating 严格等于按 T/CT 回合数加权的 T Rating 与 CT Rating 线性合成。
    """
    if rounds <= 0:
        return {
            "rating": 0.0,
            "impact": 0.0,
            "swing": 0.0,
            "kpr": 0.0,
            "dpr": 0.0,
            "apr": 0.0,
            "adr": 0.0,
            "kast": 0.0,
            "mk_pct": 0.0,
            "kd": 0.0,
            "eco": {"kpr": 0.0, "dpr": 0.0, "adr": 0.0, "kast": 0.0, "mk_pct": 0.0},
            "sub_ratings": {"swing": 1.0, "kills": 1.0, "damage": 1.0, "survival": 1.0, "kast": 1.0, "multi_kill": 1.0},
        }

    # Raw rates
    kpr = kills / rounds
    dpr = deaths / rounds
    apr = assists / rounds
    adr = damage / rounds
    kast = (kast_rounds / rounds) * 100.0
    mk_pct = (mk_rounds / rounds) * 100.0
    swing = swing_sum / rounds

    # Eco-adjusted rates (graceful fallback to raw if legacy data)
    e_kpr = (eco_kills / rounds) if eco_kills is not None else kpr
    e_dpr = (eco_deaths / rounds) if eco_deaths is not None else dpr
    e_adr = (eco_damage / rounds) if eco_damage is not None else adr
    e_kast = ((eco_kast / rounds) * 100.0) if eco_kast is not None else kast
    e_mk_pct = ((eco_mk_rounds / rounds) * 100.0) if eco_mk_rounds is not None else mk_pct
    e_mk_pts_r = (eco_mk_pts / rounds) if eco_mk_pts is not None else (mk_rounds * 1.15 / rounds)

    base = _weighted_baseline(side, t_rounds, ct_rounds)

    sub_swing = 1.0 + swing / SCALES_V3["swing"]
    sub_kills = 1.0 + (e_kpr - base["e_kpr"]) / SCALES_V3["kills"]
    sub_damage = 1.0 + (e_adr - base["e_adr"]) / SCALES_V3["damage"]
    sub_survival = 1.0 + (base["e_dpr"] - e_dpr) / SCALES_V3["survival"]
    sub_kast = 1.0 + (e_kast - base["e_kast"]) / SCALES_V3["kast"]
    sub_mk = 1.0 + (e_mk_pts_r - base["e_mk_pts"]) / SCALES_V3["multi_kill"]

    rating_raw = (
        WEIGHTS_V3["swing"] * sub_swing
        + WEIGHTS_V3["kills"] * sub_kills
        + WEIGHTS_V3["damage"] * sub_damage
        + WEIGHTS_V3["survival"] * sub_survival
        + WEIGHTS_V3["kast"] * sub_kast
        + WEIGHTS_V3["multi_kill"] * sub_mk
    )
    rating_final = soft_compress_rating(rating_raw)
    # Impact 兼容指标：由 Round Swing (65%) + Multi-Kill (35%) 合成（同步高分段软压缩）
    impact_v3 = soft_compress_rating(0.65 * sub_swing + 0.35 * sub_mk)
    kd = kills / deaths if deaths > 0 else float(kills)

    return {
        "rating": round(rating_final, 2),
        "impact": round(impact_v3, 2),
        "swing": round(swing, 2),
        "kpr": round(kpr, 2),
        "dpr": round(dpr, 2),
        "apr": round(apr, 2),
        "adr": round(adr, 1),
        "kast": round(kast, 1),
        "mk_pct": round(mk_pct, 1),
        "kd": round(kd, 2),
        "eco": {
            "kpr": round(e_kpr, 2),
            "dpr": round(e_dpr, 2),
            "adr": round(e_adr, 1),
            "kast": round(e_kast, 1),
            "mk_pct": round(e_mk_pct, 1),
        },
        "sub_ratings": {
            "swing": round(sub_swing, 2),
            "kills": round(sub_kills, 2),
            "damage": round(sub_damage, 2),
            "survival": round(sub_survival, 2),
            "kast": round(sub_kast, 2),
            "multi_kill": round(sub_mk, 2),
        },
    }


def compute_mei_rating(
    rounds: int,
    kills: int,
    deaths: int,
    assists: int,
    damage: int,
    kast_rounds: int,
    opening_kills: int = 0,
    opening_deaths: int = 0,
    clutches_won: int = 0,
) -> dict:
    """Legacy MEI Rating 1.0 (保留以便对比验证)."""
    if rounds <= 0:
        return {"rating": 0.0, "impact": 0.0, "kpr": 0.0, "dpr": 0.0, "apr": 0.0, "adr": 0.0, "kast": 0.0, "kd": 0.0}
    kpr = kills / rounds
    dpr = deaths / rounds
    apr = assists / rounds
    adr = damage / rounds
    kast = (kast_rounds / rounds) * 100.0
    impact = (
        2.13 * kpr
        + 0.42 * apr
        - 0.41
        + 0.65 * ((opening_kills - opening_deaths) / rounds)
        + 0.45 * (clutches_won / rounds)
    )
    rating = (
        0.0073 * kast
        + 0.3591 * kpr
        - 0.5329 * dpr
        + 0.2372 * impact
        + 0.0032 * adr
        + 0.1587
    )
    kd = kills / deaths if deaths > 0 else float(kills)
    return {
        "rating": round(max(0.0, rating), 2),
        "impact": round(impact, 2),
        "kpr": round(kpr, 2),
        "dpr": round(dpr, 2),
        "apr": round(apr, 2),
        "adr": round(adr, 1),
        "kast": round(kast, 1),
        "kd": round(kd, 2),
    }


def infer_role(p: dict) -> dict:
    """Infer an objective tactical role icon/label purely from match telemetry."""
    r = max(1, p["rounds"])
    k = max(1, p["kills"])
    awp_share = p["awp_kills"] / k
    ok_rate = p["opening_kills"] / r
    fa_rate = p["flash_assists"] / r
    ud_r = p["util_damage"] / r
    clutch_rate = p["clutches_won"] / r

    if awp_share >= 0.28 and p["awp_kills"] >= 4:
        return {"code": "AWP", "label": "主狙手"}
    if ok_rate >= 0.14:
        return {"code": "ENTRY", "label": "首杀突破"}
    if fa_rate >= 0.10 or ud_r >= 9.0:
        return {"code": "SUP", "label": "道具辅助"}
    if clutch_rate >= 0.08 or (p["clutches_won"] >= 2 and p["t_rounds"] > 0):
        return {"code": "CLUTCH", "label": "残局自由人"}
    return {"code": "RIFLE", "label": "核心步枪"}


def compute_radar_6(p: dict) -> dict:
    """
    Compute 0..100 normalized 6-axis radar scores purely from objective demo stats:
      firepower (ADR + KPR), survival (KAST + low DPR), opening (FK rate + FK win%),
      clutch (clutch wins + multi-kills), utility (UD/r + flash assists/r), sniping (AWP kills/r + share).
    """
    r = max(1, p["rounds"])
    k = max(1, p["kills"])
    adr = p["damage"] / r
    kpr = p["kills"] / r
    dpr = p["deaths"] / r
    kast = (p["kast_rounds"] / r) * 100.0
    ok_r = p["opening_kills"] / r
    od_r = p["opening_deaths"] / r
    fk_att = p["opening_kills"] + p["opening_deaths"]
    fk_wr = (p["opening_kills"] / fk_att) if fk_att > 0 else 0.5
    ud_r = p["util_damage"] / r
    fa_r = p["flash_assists"] / r
    awp_r = p["awp_kills"] / r
    awp_share = p["awp_kills"] / k
    cl_r = p["clutches_won"] / r
    mk_r = (p["k2"] * 1.0 + p["k3"] * 2.2 + p["k4"] * 3.8 + p["k5"] * 5.5) / r

    def clamp100(x: float) -> int:
        return int(round(max(8.0, min(100.0, x))))

    firepower = clamp100((adr / 100.0) * 58.0 + (kpr / 1.00) * 42.0)
    survival = clamp100(((kast - 42.0) / 42.0) * 65.0 + ((1.0 - min(1.0, dpr)) / 0.55) * 35.0)
    opening = clamp100((ok_r / 0.22) * 65.0 + fk_wr * 35.0 - max(0.0, od_r - ok_r) * 60.0)
    clutch = clamp100((cl_r / 0.14) * 55.0 + (mk_r / 0.42) * 45.0)
    utility = clamp100((ud_r / 15.0) * 60.0 + (fa_r / 0.18) * 40.0)
    sniping = clamp100((awp_r / 0.42) * 65.0 + (awp_share / 0.55) * 35.0) if p["awp_kills"] > 0 else 10

    return {
        "firepower": firepower,
        "survival": survival,
        "opening": opening,
        "clutch": clutch,
        "utility": utility,
        "sniping": sniping,
    }
