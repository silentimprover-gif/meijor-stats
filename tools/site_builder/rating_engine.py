"""
rating_engine.py — 原创透明评分引擎 MEI Rating 1.0 + 角色标签与六维雷达计算
所有公式完全公开透明、纯基于 Demo 可观测指标自算，无黑盒、无第三方商标。
"""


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
    """
    MEI Rating 1.0:
      Impact_base = 2.13 * KPR + 0.42 * APR - 0.41
      Impact_adj  = Impact_base + 0.65 * ((OK - OD) / R) + 0.45 * (ClutchesWon / R)
      Rating      = 0.0073 * KAST% + 0.3591 * KPR - 0.5329 * DPR
                  + 0.2372 * Impact_adj + 0.0032 * ADR + 0.1587
    """
    if rounds <= 0:
        return {
            "rating": 0.0,
            "impact": 0.0,
            "kpr": 0.0,
            "dpr": 0.0,
            "apr": 0.0,
            "adr": 0.0,
            "kast": 0.0,
            "kd": 0.0,
        }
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

    firepower = clamp100((adr / 115.0) * 58.0 + (kpr / 1.05) * 42.0)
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
