"""
parser_core.py — CS2 .dem 深度解析核心模块（基于 demoparser2）
100% 原生自算：选手全维基础与分阵营数据、KAST、补枪、首杀、残局、多杀、武器、
5v5 对位击杀矩阵、道具投掷与伤害、经济档位与三轨 IGL 战术分类。
"""

import time
from collections import Counter, defaultdict
import numpy as np
import pandas as pd
from demoparser2 import DemoParser
from rating_engine import equip_power, duel_eco_weight, map_side_bias

RIFLES = {"AK-47", "M4A4", "M4A1-S", "SG 553", "AUG", "Galil AR", "FAMAS", "AWP", "SSG 08", "G3SG1", "SCAR-20"}
FULL_RIFLES = {"AK-47", "M4A4", "M4A1-S", "SG 553", "AUG", "AWP"}
SMG_SHOTGUN = {"MAC-10", "MP9", "MP7", "MP5-SD", "UMP-45", "P90", "PP-Bizon", "XM1014", "MAG-7", "Nova", "Sawed-Off"}
UPGRADED_PISTOLS = {"Desert Eagle", "Tec-9", "Five-SeveN", "CZ75-Auto", "Dual Berettas", "P250", "R8 Revolver"}

# 覆盖鱼姚妹JOR 7张正式图池的分区与深区/前压判定
MAP_ZONES = {
    "de_mirage": {
        "A": {"BombsiteA", "PalaceInterior", "PalaceAlley", "TRamp", "Scaffolding", "Stairs", "Jungle"},
        "Mid": {"TopofMid", "Middle", "Catwalk", "Connector", "SnipersNest", "Underpass", "Ladder", "SideAlley"},
        "B": {"BombsiteB", "Apartments", "BackAlley", "House", "Truck", "Shop"},
        "T_Deep_A": {"PalaceInterior", "TRamp", "BombsiteA", "Scaffolding"},
        "T_Deep_B": {"Apartments", "BombsiteB"},
        "T_Deep_Mid": {"Middle", "Catwalk", "Connector", "Underpass"},
        "CT_Aggro_A": {"PalaceInterior", "TRamp", "PalaceAlley"},
        "CT_Aggro_Mid": {"TopofMid", "Middle", "Underpass"},
        "CT_Aggro_B": {"Apartments", "BackAlley", "House"},
    },
    "de_ancient": {
        "A": {"BombsiteA", "MainHall", "Outside", "SideHall"},
        "Mid": {"Middle", "House", "TopofMid", "TSideUpper", "Water", "Tunnel"},
        "B": {"BombsiteB", "Alley", "SideEntrance", "Ramp", "Ruins", "TSideLower"},
        "T_Deep_A": {"MainHall", "BombsiteA", "SideHall"},
        "T_Deep_B": {"Ramp", "SideEntrance", "BombsiteB", "Alley"},
        "T_Deep_Mid": {"Middle", "House", "TopofMid"},
        "CT_Aggro_A": {"MainHall", "Outside"},
        "CT_Aggro_Mid": {"Middle", "TSideUpper", "Water"},
        "CT_Aggro_B": {"Ramp", "Ruins", "TSideLower", "SideEntrance"},
    },
    "de_dust2": {
        "A": {"BombsiteA", "LongA", "LongDoors", "OutsideLong", "Pit", "ARamp", "ExtendedA", "ShortStairs", "UnderA"},
        "Mid": {"TopofMid", "Middle", "MidDoors", "Catwalk", "LowerTunnel"},
        "B": {"BombsiteB", "BDoors", "Hole", "UpperTunnel", "TunnelStairs", "OutsideTunnel", "TRamp"},
        "T_Deep_A": {"LongDoors", "LongA", "Pit", "BombsiteA", "ARamp", "ExtendedA", "ShortStairs"},
        "T_Deep_B": {"UpperTunnel", "BombsiteB"},
        "T_Deep_Mid": {"Middle", "MidDoors", "Catwalk", "LowerTunnel"},
        "CT_Aggro_A": {"LongDoors", "OutsideLong", "Pit"},
        "CT_Aggro_Mid": {"Middle", "LowerTunnel", "TopofMid"},
        "CT_Aggro_B": {"UpperTunnel", "TunnelStairs"},
    },
    "de_anubis": {
        "A": {"BombsiteA", "ARamp", "Main", "Walkway", "Boat"},
        "Mid": {"Middle", "Bridge", "Canal", "Water", "Connector", "DoubleDoors"},
        "B": {"BombsiteB", "Ruins", "Palace", "Street", "Back"},
        "T_Deep_A": {"ARamp", "Main", "BombsiteA"},
        "T_Deep_B": {"Ruins", "Street", "BombsiteB"},
        "T_Deep_Mid": {"Middle", "Bridge", "Canal", "Connector"},
        "CT_Aggro_A": {"Main", "Boat"},
        "CT_Aggro_Mid": {"Bridge", "Canal", "Water"},
        "CT_Aggro_B": {"Ruins", "Street"},
    },
    "de_inferno": {
        "A": {"BombsiteA", "Apartments", "Balcony", "Pit", "Graveyard", "Arch", "Library", "LongA", "ShortA", "Quad"},
        "Mid": {"Middle", "TopofMid", "SecondMid", "AltMid", "Underpass", "Bridge"},
        "B": {"BombsiteB", "Banana", "Logs", "Car", "Ruins", "Construction", "Garden"},
        "T_Deep_A": {"Apartments", "Balcony", "LongA", "ShortA", "BombsiteA"},
        "T_Deep_B": {"Banana", "Logs", "Car", "BombsiteB"},
        "T_Deep_Mid": {"Middle", "TopofMid", "SecondMid"},
        "CT_Aggro_A": {"Apartments", "SecondMid"},
        "CT_Aggro_Mid": {"Middle", "Underpass"},
        "CT_Aggro_B": {"Banana", "Logs"},
    },
    "de_nuke": {
        "A": {"BombsiteA", "Lobby", "Squeaky", "Hut", "Rafters", "Mini", "Heaven"},
        "Mid": {"Outside", "Yard", "Garage", "Secret", "Silo", "Red", "Catwalk"},
        "B": {"BombsiteB", "Ramp", "Trophy", "Radio", "Vents", "Decon", "Control"},
        "T_Deep_A": {"Hut", "Squeaky", "BombsiteA"},
        "T_Deep_B": {"Ramp", "Secret", "BombsiteB"},
        "T_Deep_Mid": {"Outside", "Yard", "Garage"},
        "CT_Aggro_A": {"Lobby", "Squeaky"},
        "CT_Aggro_Mid": {"Outside", "Yard"},
        "CT_Aggro_B": {"Radio", "Trophy"},
    },
    "de_cache": {
        "A": {"BombsiteA", "AMain", "Squeaky", "Forklift", "Quad", "Highway", "Truck"},
        "Mid": {"Middle", "MidGarage", "Boost", "WhiteBox", "Z", "Connector", "Vent"},
        "B": {"BombsiteB", "BMain", "Checkers", "Sunroom", "Heaven", "Tree"},
        "T_Deep_A": {"AMain", "Squeaky", "BombsiteA"},
        "T_Deep_B": {"BMain", "Checkers", "BombsiteB"},
        "T_Deep_Mid": {"Middle", "MidGarage", "WhiteBox"},
        "CT_Aggro_A": {"AMain", "Squeaky"},
        "CT_Aggro_Mid": {"MidGarage", "Middle"},
        "CT_Aggro_B": {"BMain", "Sunroom"},
    },
}


def map_lane(mp: str, place: str, x: float, y: float) -> str:
    p = (place or "").strip()
    mz = MAP_ZONES.get(mp, {})
    if p in mz.get("A", set()):
        return "A"
    if p in mz.get("B", set()):
        return "B"
    if p in mz.get("Mid", set()):
        return "Mid"
    if p in {"TSpawn", "CTSpawn"}:
        return "Spawn"
    if mp == "de_mirage":
        if y < -1150:
            return "A"
        if x < -1250 and y > -500:
            return "B"
        return "Mid"
    if mp == "de_ancient":
        if x < -950:
            return "A"
        if x > 450:
            return "B"
        return "Mid"
    if mp == "de_dust2":
        if x > 350:
            return "A"
        if x < -1000:
            return "B"
        return "Mid"
    if mp == "de_anubis":
        if x > 300:
            return "A"
        if x < -450:
            return "B"
        return "Mid"
    if mp == "de_inferno":
        if x > 1200:
            return "A"
        if y > 1600:
            return "B"
        return "Mid"
    return "Mid"


def det_site_zone(mp: str, x: float, y: float, z: float) -> str:
    if mp == "de_mirage":
        if y < -1200:
            if x < -800 and y < -1700:
                return "A_CT"
            if x < -750:
                return "A_Jungle"
            if x > 200 and y < -1750:
                return "A_Palace"
            if x > 200:
                return "A_Ramp"
            return "A_Site"
        if x < -1200 and y > -600:
            if y < -150:
                return "B_Market"
            if x > -1650 and y > 400:
                return "B_Apps"
            return "B_Site"
        if -1350 <= x <= -950 and -1000 <= y <= -450:
            return "Mid_Window"
        if -850 <= x <= -450 and -1300 <= y <= -850:
            return "Mid_Connector"
        if -1000 <= x <= -550 and -450 <= y <= 250:
            return "Mid_Catwalk"
        return "Mid_Main"
    if mp == "de_ancient":
        if x < -950 and y > 150:
            if x > -1350:
                return "A_Donut"
            if y > 1050:
                return "A_Temple"
            return "A_Site"
        if x < -1100 and y <= 150:
            return "A_Main"
        if x > 450:
            if y < -400:
                return "B_Ramp"
            if x < 750 and -350 <= y <= 250:
                return "B_Cave"
            if y > 550:
                return "B_Lane"
            return "B_Site"
        if y > 350:
            return "Mid_House"
        return "Mid_Main"
    if mp == "de_dust2":
        if x > 350:
            if y < 1200:
                return "A_LongDoors"
            if y < 2000 and x > 900:
                return "A_Long"
            if x < 750 and y > 1500:
                return "A_Short"
            return "A_Site"
        if x < -1000:
            if y < 1600:
                return "B_Tunnel"
            if x > -1350 and y > 2100:
                return "B_Doors"
            return "B_Site"
        if y > 1750:
            return "Mid_Doors"
        if y > 1050 and x > -250:
            return "Mid_Catwalk"
        return "Mid_Main"
    ln = map_lane(mp, "", x, y)
    return f"{ln}_Zone"


def infer_plant_site(mp: str, place: str, x: float, y: float) -> str:
    p = (place or "")
    if "BombsiteA" in p:
        return "A"
    if "BombsiteB" in p:
        return "B"
    if mp == "de_mirage":
        return "A" if y < -900 else "B"
    if mp == "de_ancient":
        return "A" if x < 0 else "B"
    if mp == "de_dust2":
        return "A" if x > 0 else "B"
    if mp == "de_anubis":
        return "A" if x > 0 else "B"
    if mp == "de_inferno":
        return "A" if x > 1200 else "B"
    return "A"


def normalize_weapon(w: str) -> str:
    wl = (w or "").lower().replace("weapon_", "")
    mapping = {
        "ak47": "AK-47",
        "m4a1_silencer": "M4A1-S",
        "m4a1_silencer_off": "M4A1-S",
        "m4a1": "M4A4",
        "awp": "AWP",
        "deagle": "Desert Eagle",
        "usp_silencer": "USP-S",
        "usp_silencer_off": "USP-S",
        "glock": "Glock-18",
        "hkp2000": "P2000",
        "p250": "P250",
        "tec9": "Tec-9",
        "fiveseven": "Five-SeveN",
        "elite": "Dual Berettas",
        "cz75a": "CZ75-Auto",
        "mp9": "MP9",
        "mac10": "MAC-10",
        "mp7": "MP7",
        "mp5sd": "MP5-SD",
        "ump45": "UMP-45",
        "p90": "P90",
        "galilar": "Galil AR",
        "famas": "FAMAS",
        "sg556": "SG 553",
        "aug": "AUG",
        "ssg08": "SSG 08",
        "xm1014": "XM1014",
        "mag7": "MAG-7",
        "nova": "Nova",
        "hegrenade": "HE Grenade",
        "inferno": "Molotov/Incendiary",
        "molotov": "Molotov/Incendiary",
        "incgrenade": "Molotov/Incendiary",
        "taser": "Zeus x27",
    }
    if wl.startswith("knife") or wl == "bayonet":
        return "Knife"
    return mapping.get(wl, w or "Other")


def classify_buy(players_info: list, round_num: int, prev_lost_pistol: bool, prev_won_pistol: bool) -> dict:
    total_eq = sum(p["equip"] for p in players_info)
    n_full_rifle = 0
    n_any_rifle = 0
    n_awp = 0
    n_smg = 0
    n_deagle = 0
    n_upg_pistol = 0
    for p in players_info:
        inv = set(p["inv"])
        if "AWP" in inv:
            n_awp += 1
            n_full_rifle += 1
            n_any_rifle += 1
        elif inv & FULL_RIFLES:
            n_full_rifle += 1
            n_any_rifle += 1
        elif inv & RIFLES:
            n_any_rifle += 1
        elif inv & SMG_SHOTGUN:
            n_smg += 1
        elif "Desert Eagle" in inv:
            n_deagle += 1
            n_upg_pistol += 1
        elif inv & UPGRADED_PISTOLS:
            n_upg_pistol += 1

    if round_num in (1, 13):
        tier, sub = "Pistol", "手枪局"
    elif round_num >= 25:
        tier, sub = "FullBuy", "加时长枪局"
    elif n_any_rifle >= 4 or (n_full_rifle >= 3 and total_eq >= 19500):
        tier = "FullBuy"
        sub = "全起长枪+AWP" if n_awp > 0 else "全起长枪"
    elif prev_won_pistol and round_num in (2, 14):
        tier, sub = "AntiEco", "赢手枪第2局"
    elif total_eq < 6500 and n_any_rifle == 0 and n_smg == 0:
        tier = "Eco"
        sub = "沙鹰Eco" if n_deagle >= 2 else "纯Eco保钱"
    else:
        tier = "ForceHalf"
        if n_any_rifle in (1, 2) and (n_smg + n_upg_pistol >= 2 or total_eq < 17000):
            sub = "英雄枪半起"
        elif n_smg >= 3 and n_any_rifle <= 1:
            sub = "微冲强起"
        elif n_deagle >= 2:
            sub = "多沙鹰强起"
        elif n_any_rifle == 3:
            sub = "半长枪混起"
        else:
            sub = "手枪+道具半起"

    return {
        "tier": tier,
        "sub": sub,
        "total_equip": total_eq,
        "rifles": n_any_rifle,
        "awp": n_awp,
        "smg": n_smg,
        "deagle": n_deagle,
        "after_pistol_loss": prev_lost_pistol,
    }


def _new_pstat():
    return {
        "steamid": "",
        "name": "",
        "team": "",
        "rounds": 0,
        "t_rounds": 0,
        "ct_rounds": 0,
        "kills": 0,
        "t_kills": 0,
        "ct_kills": 0,
        "deaths": 0,
        "t_deaths": 0,
        "ct_deaths": 0,
        "assists": 0,
        "t_assists": 0,
        "ct_assists": 0,
        "flash_assists": 0,
        "hs_kills": 0,
        "damage": 0,
        "t_damage": 0,
        "ct_damage": 0,
        "util_damage": 0,
        "opening_kills": 0,
        "opening_deaths": 0,
        "t_ok": 0,
        "t_od": 0,
        "ct_ok": 0,
        "ct_od": 0,
        "awp_kills": 0,
        "traded_deaths": 0,
        "trade_kills": 0,
        "clutches_won": 0,
        "t_clutches_won": 0,
        "ct_clutches_won": 0,
        "clutches_att": 0,
        "clutch_1v1": 0,
        "clutch_1v2": 0,
        "clutch_1v3": 0,
        "clutch_1v4": 0,
        "clutch_1v5": 0,
        "k2": 0,
        "k3": 0,
        "k4": 0,
        "k5": 0,
        "mk_rounds": 0,
        "t_mk_rounds": 0,
        "ct_mk_rounds": 0,
        "kast_rounds": 0,
        "t_kast_rounds": 0,
        "ct_kast_rounds": 0,
        "eco_kills": 0.0,
        "t_eco_kills": 0.0,
        "ct_eco_kills": 0.0,
        "eco_deaths": 0.0,
        "t_eco_deaths": 0.0,
        "ct_eco_deaths": 0.0,
        "eco_damage": 0.0,
        "t_eco_damage": 0.0,
        "ct_eco_damage": 0.0,
        "eco_kast": 0.0,
        "t_eco_kast": 0.0,
        "ct_eco_kast": 0.0,
        "eco_mk_rounds": 0.0,
        "t_eco_mk_rounds": 0.0,
        "ct_eco_mk_rounds": 0.0,
        "eco_mk_pts": 0.0,
        "t_eco_mk_pts": 0.0,
        "ct_eco_mk_pts": 0.0,
        "swing_sum": 0.0,
        "t_swing_sum": 0.0,
        "ct_swing_sum": 0.0,
        "smokes": 0,
        "flashes": 0,
        "mollies": 0,
        "hes": 0,
        "weapons": Counter(),
        "ct_spots": Counter(),
        "t_spots": Counter(),
    }


# Empirical CS2 MR12 T-side round win probability by (alive equipment powers, bomb_planted, map_name)
def _t_win_prob_v3(t_powers, ct_powers, planted: bool, map_name: str = "") -> float:
    t_n = len(t_powers)
    ct_n = len(ct_powers)
    if t_n <= 0 and ct_n <= 0:
        return 1.0 if planted else 0.0
    if t_n <= 0:
        if not planted:
            return 0.0
        return 0.22 if ct_n == 1 else 0.08
    if ct_n <= 0:
        return 1.0
    t_mean = sum(t_powers) / t_n
    ct_mean = sum(ct_powers) / ct_n
    man_diff = t_n - ct_n
    scale = 1.12 if (t_n + ct_n) <= 4 else 0.90
    side_bias = map_side_bias(map_name)
    eq_shift = (t_mean - ct_mean) * 2.35
    base = 1.0 / (1.0 + np.exp(-(side_bias + man_diff * scale + eq_shift)))
    if planted:
        base = min(0.97, base + 0.20 * (1.0 - base) + 0.05)
    return float(base)


def parse_demo_file(dem_path: str, dem_name: str, source_file: str = "") -> dict:
    """Parse a single CS2 .dem file into structured match telemetry."""
    t0 = time.time()
    parser = DemoParser(dem_path)
    hdr = parser.parse_header()
    mp = hdr.get("map_name", "unknown")
    mz = MAP_ZONES.get(mp, {})

    re_ev = parser.parse_event("round_end", other=["total_rounds_played", "team_rounds_total"])
    rfe_ev = parser.parse_event("round_freeze_end", other=["total_rounds_played"])

    re_df = re_ev.dropna(subset=["winner", "reason"]).copy()
    re_df = re_df[re_df["winner"].isin(["T", "CT"]) & (re_df["total_rounds_played"] > 0)].copy()
    re_df = (
        re_df.sort_values("tick")
        .drop_duplicates(subset=["total_rounds_played"], keep="last")
        .sort_values("total_rounds_played")
        .reset_index(drop=True)
    )
    fe_ticks = sorted(rfe_ev["tick"].astype(int).tolist())

    rounds_meta = []
    prev_end = 0
    for _, row in re_df.iterrows():
        et = int(row["tick"])
        rnum = int(row["total_rounds_played"])
        cands = [t for t in fe_ticks if prev_end < t < et]
        fe = cands[-1] if cands else max(prev_end + 1, et - 64 * 60)
        rounds_meta.append({
            "round": rnum,
            "fe": fe,
            "et": et,
            "winner": str(row["winner"]),
            "reason": str(row["reason"]),
        })
        prev_end = et

    deaths = parser.parse_event(
        "player_death",
        player=["team_num", "last_place_name", "X", "Y", "Z", "current_equip_value", "active_weapon_name", "armor_value"],
    )
    hurts = parser.parse_event(
        "player_hurt",
        player=["team_num", "last_place_name", "current_equip_value", "active_weapon_name", "armor_value", "health"],
    )
    plants = parser.parse_event("bomb_planted", player=["team_num", "last_place_name", "X", "Y", "Z"])
    defuses = parser.parse_event("bomb_defused", player=["team_num"])
    smokes = parser.parse_event("smokegrenade_detonate", player=["team_num", "last_place_name", "X", "Y", "Z"])
    infernos = parser.parse_event("inferno_startburn", player=["team_num", "last_place_name", "X", "Y", "Z"])
    hes = parser.parse_event("hegrenade_detonate", player=["team_num", "last_place_name", "X", "Y", "Z"])
    flashes = parser.parse_event("flashbang_detonate", player=["team_num", "last_place_name", "X", "Y", "Z"])

    plant_by_r = {}
    defuse_by_r = {}
    for rm in rounds_meta:
        pr = plants[(plants["tick"] >= rm["fe"]) & (plants["tick"] <= rm["et"])]
        if len(pr) > 0:
            plant_by_r[rm["round"]] = pr.iloc[0]
        if len(defuses) > 0:
            dr_df = defuses[(defuses["tick"] >= rm["fe"]) & (defuses["tick"] <= rm["et"])]
            if len(dr_df) > 0:
                defuse_by_r[rm["round"]] = dr_df.iloc[0]

    offsets = [1, 16, 22]
    tick_set = set()
    for rm in rounds_meta:
        for s in offsets:
            tk = rm["fe"] + 64 * s
            if tk <= rm["et"]:
                tick_set.add(tk)
        if rm["round"] in plant_by_r:
            tick_set.add(int(plant_by_r[rm["round"]]["tick"]))

    props = ["X", "Y", "Z", "team_num", "team_clan_name", "last_place_name", "is_alive", "current_equip_value", "armor_value", "inventory"]
    tdf = parser.parse_ticks(props, ticks=sorted(tick_set))
    tdf_by_tick = {tk: grp for tk, grp in tdf.groupby("tick")}

    # Identify active players vs coaches + capture SteamID64
    alive_counts = Counter()
    seen_team_by_player = defaultdict(Counter)
    steamid_by_name = {}
    for rm in rounds_meta:
        df1 = tdf_by_tick.get(rm["fe"] + 64, pd.DataFrame())
        for _, pr in df1.iterrows():
            tn = pr["team_num"]
            if tn not in (2, 3):
                continue
            nm = str(pr["name"]).strip()
            sid = str(pr.get("steamid", "") or "").strip()
            if sid and sid != "0":
                steamid_by_name[nm] = sid
            clan = str(pr["team_clan_name"] or "").strip()
            if clan:
                seen_team_by_player[nm][clan] += 1
            if bool(pr["is_alive"]):
                alive_counts[nm] += 1

    coaches = {}
    active_players_by_team = defaultdict(set)
    player_team_map = {}
    for nm, c_cnt in seen_team_by_player.items():
        clan = c_cnt.most_common(1)[0][0]
        player_team_map[nm] = clan
        if alive_counts[nm] == 0:
            coaches[clan] = nm
        else:
            active_players_by_team[clan].add(nm)

    team_scores = Counter()
    half_scores = {1: Counter(), 2: Counter(), 3: Counter()}
    prev_pistol_winner = {}
    player_stats = defaultdict(_new_pstat)
    kill_matrix = defaultdict(lambda: defaultdict(int))  # atk -> vic -> count

    rounds_out = []
    highlights_3k = []
    for rm in rounds_meta:
        rnum = rm["round"]
        fe, et = rm["fe"], rm["et"]
        df1 = tdf_by_tick.get(fe + 64, pd.DataFrame())

        t_clans, ct_clans = Counter(), Counter()
        t_buy_list, ct_buy_list = [], []
        t_alive_start, ct_alive_start = set(), set()
        start_inv_map = {}
        start_equip_map = {}
        start_power_map = {}

        for _, pr in df1.iterrows():
            tn = pr["team_num"]
            if tn not in (2, 3) or not bool(pr["is_alive"]):
                continue
            nm = str(pr["name"]).strip()
            clan = str(pr["team_clan_name"] or "").strip() or player_team_map.get(nm, f"Team_{tn}")
            inv_raw = pr["inventory"]
            inv_list = list(inv_raw) if isinstance(inv_raw, (list, np.ndarray)) else []
            eq_v = int(pr["current_equip_value"] or 0)
            arm_v = int(pr["armor_value"] or 0) if "armor_value" in pr and pd.notna(pr["armor_value"]) else 0
            pinfo = {"name": nm, "equip": eq_v, "inv": inv_list}
            start_inv_map[nm] = set(inv_list)
            start_equip_map[nm] = eq_v
            start_power_map[nm] = equip_power(eq_v, "", start_inv_map[nm], arm_v)
            if tn == 2:
                t_clans[clan] += 1
                t_buy_list.append(pinfo)
                t_alive_start.add(nm)
            else:
                ct_clans[clan] += 1
                ct_buy_list.append(pinfo)
                ct_alive_start.add(nm)

        t_team = t_clans.most_common(1)[0][0] if t_clans else "T"
        ct_team = ct_clans.most_common(1)[0][0] if ct_clans else "CT"
        winner_team = t_team if rm["winner"] == "T" else ct_team
        team_scores.setdefault(t_team, 0)
        team_scores.setdefault(ct_team, 0)
        team_scores[winner_team] += 1
        h_bucket = 1 if rnum <= 12 else (2 if rnum <= 24 else 3)
        half_scores[h_bucket].setdefault(t_team, 0)
        half_scores[h_bucket].setdefault(ct_team, 0)
        half_scores[h_bucket][winner_team] += 1

        for nm in t_alive_start:
            ps = player_stats[nm]
            ps["name"] = nm
            ps["steamid"] = steamid_by_name.get(nm, "")
            ps["team"] = t_team
            ps["rounds"] += 1
            ps["t_rounds"] += 1
        for nm in ct_alive_start:
            ps = player_stats[nm]
            ps["name"] = nm
            ps["steamid"] = steamid_by_name.get(nm, "")
            ps["team"] = ct_team
            ps["rounds"] += 1
            ps["ct_rounds"] += 1

        if rnum in (1, 13):
            prev_pistol_winner[h_bucket] = winner_team
        t_lost_p = (rnum in (2, 14)) and (prev_pistol_winner.get(h_bucket) == ct_team)
        t_won_p = (rnum in (2, 14)) and (prev_pistol_winner.get(h_bucket) == t_team)
        ct_lost_p = (rnum in (2, 14)) and (prev_pistol_winner.get(h_bucket) == t_team)
        ct_won_p = (rnum in (2, 14)) and (prev_pistol_winner.get(h_bucket) == ct_team)

        t_buy = classify_buy(t_buy_list, rnum, t_lost_p, t_won_p)
        ct_buy = classify_buy(ct_buy_list, rnum, ct_lost_p, ct_won_p)

        def snap(sec: int):
            df_s = tdf_by_tick.get(fe + 64 * sec)
            tl, ctl = Counter(), Counter()
            tp, ctp = [], []
            if df_s is not None and len(df_s) > 0:
                for _, pr in df_s[df_s["is_alive"] == True].iterrows():
                    nm = str(pr["name"]).strip()
                    pl = str(pr["last_place_name"] or "").strip() or "Other"
                    ln = map_lane(mp, pl, float(pr["X"]), float(pr["Y"]))
                    if pr["team_num"] == 2:
                        tl[ln] += 1
                        tp.append((nm, pl, ln))
                    elif pr["team_num"] == 3:
                        ctl[ln] += 1
                        ctp.append((nm, pl, ln))
            return tl, ctl, tp, ctp

        t_l16, ct_l16, t_p16, ct_p16 = snap(16)
        t_l22, ct_l22, t_p22, ct_p22 = snap(22)
        for nm, pl, _ in ct_p22:
            player_stats[nm]["ct_spots"][pl] += 1
        for nm, pl, _ in t_p22:
            player_stats[nm]["t_spots"][pl] += 1

        plant_site, plant_sec = None, None
        if rnum in plant_by_r:
            pr = plant_by_r[rnum]
            plant_site = infer_plant_site(mp, str(pr["user_last_place_name"] or ""), float(pr["user_X"]), float(pr["user_Y"]))
            plant_sec = round((int(pr["tick"]) - fe) / 64.0, 1)

        r_utils = []
        for u_df, utype, pfield in [
            (smokes, "smoke", "smokes"),
            (infernos, "molly", "mollies"),
            (hes, "he", "hes"),
            (flashes, "flash", "flashes"),
        ]:
            sub = u_df[(u_df["tick"] >= fe) & (u_df["tick"] <= et)]
            for _, ur in sub.iterrows():
                side = "T" if ur["user_team_num"] == 2 else ("CT" if ur["user_team_num"] == 3 else "")
                if not side:
                    continue
                unm = str(ur["user_name"] or "").strip()
                if unm in (t_alive_start | ct_alive_start):
                    player_stats[unm][pfield] += 1
                r_utils.append({
                    "sec": round((int(ur["tick"]) - fe) / 64.0, 1),
                    "side": side,
                    "type": utype,
                    "zone": det_site_zone(mp, float(ur["x"]), float(ur["y"]), float(ur["z"])),
                })

        # ------------------------------------------------------------------
        # Step A: Exact Non-Overkill Effective Damage + Eco-Adjusted Damage
        #         + Per-Victim Damage Ledger (for HLTV 3.0 40+ dmg assists & Swing credit)
        # ------------------------------------------------------------------
        is_pistol_round = rnum in (1, 13)
        all_start_players = t_alive_start | ct_alive_start
        r_hurts = hurts[(hurts["tick"] >= fe) & (hurts["tick"] <= et)].sort_values("tick")
        hp_track = {nm: 100 for nm in all_start_players}
        dmg_to_victim = defaultdict(lambda: defaultdict(int))  # vic -> atk -> eff_dmg
        rnd_dmg_by_p = Counter()
        t_ud, ct_ud = 0, 0

        for _, hr in r_hurts.iterrows():
            vic = str(hr["user_name"] or "").strip()
            atk = str(hr["attacker_name"] or "").strip()
            atn, vtn = hr["attacker_team_num"], hr["user_team_num"]
            new_hp = max(0, int(hr["health"] or 0)) if pd.notna(hr["health"]) else 0
            raw_dh = max(0, int(hr["dmg_health"] or 0)) if pd.notna(hr["dmg_health"]) else 0
            cur_hp = hp_track.get(vic, 100)
            eff_dmg = max(0, min(cur_hp - new_hp, raw_dh))
            if vic:
                hp_track[vic] = new_hp
            if not atk or atk == vic or atn == vtn or atn not in (2, 3) or eff_dmg <= 0:
                continue
            a_eq = int(hr["attacker_current_equip_value"] or 0) if pd.notna(hr.get("attacker_current_equip_value")) else start_equip_map.get(atk, 0)
            v_eq = int(hr["user_current_equip_value"] or 0) if pd.notna(hr.get("user_current_equip_value")) else start_equip_map.get(vic, 0)
            a_awpn = normalize_weapon(str(hr.get("attacker_active_weapon_name") or ""))
            v_awpn = normalize_weapon(str(hr.get("user_active_weapon_name") or ""))
            a_arm = int(hr["attacker_armor_value"] or 0) if pd.notna(hr.get("attacker_armor_value")) else 0
            v_arm = int(hr["user_armor_value"] or 0) if pd.notna(hr.get("user_armor_value")) else 0
            p_a = equip_power(a_eq, a_awpn, start_inv_map.get(atk), a_arm)
            p_v = equip_power(v_eq, v_awpn, start_inv_map.get(vic), v_arm)
            w_dmg = duel_eco_weight(p_a, p_v, is_pistol_round)

            ps_a = player_stats[atk]
            ps_a["damage"] += eff_dmg
            ps_a["eco_damage"] += eff_dmg * w_dmg
            if atn == 2:
                ps_a["t_damage"] += eff_dmg
                ps_a["t_eco_damage"] += eff_dmg * w_dmg
            else:
                ps_a["ct_damage"] += eff_dmg
                ps_a["ct_eco_damage"] += eff_dmg * w_dmg

            dmg_to_victim[vic][atk] += eff_dmg
            rnd_dmg_by_p[atk] += eff_dmg

            wpn_l = str(hr["weapon"] or "").lower()
            if wpn_l in ("hegrenade", "inferno", "molotov", "incgrenade"):
                ps_a["util_damage"] += eff_dmg
                if atn == 2:
                    t_ud += eff_dmg
                else:
                    ct_ud += eff_dmg

        # ------------------------------------------------------------------
        # Step B: Chronological Kills, Bomb Plant/Defuse, Zero-Sum Eco-Aware Round Swing,
        #         Eco-Adjusted Kills/Deaths/Multi-Kills, 40+ Damage Assists, Trades & KAST
        # ------------------------------------------------------------------
        r_deaths = deaths[(deaths["tick"] >= fe) & (deaths["tick"] <= et)].sort_values("tick")
        plant_tick = int(plant_by_r[rnum]["tick"]) if rnum in plant_by_r else None
        planter_name = str(plant_by_r[rnum]["user_name"] or "").strip() if rnum in plant_by_r else ""
        defuse_tick = int(defuse_by_r[rnum]["tick"]) if rnum in defuse_by_r else None
        defuser_name = str(defuse_by_r[rnum]["user_name"] or "").strip() if rnum in defuse_by_r else ""

        # Round-local swing ledger (enables HLTV 3.0 lost-round positive swing suppression with exact zero-sum conservation)
        rnd_swing = {nm: 0.0 for nm in all_start_players}

        def add_swing(nm: str, delta: float):
            if not nm or nm not in all_start_players or abs(delta) < 1e-12:
                return
            rnd_swing[nm] += delta

        t_live_pow = {nm: start_power_map.get(nm, 0.5) for nm in t_alive_start}
        ct_live_pow = {nm: start_power_map.get(nm, 0.5) for nm in ct_alive_start}
        is_planted_now = False
        p_cur = _t_win_prob_v3(t_live_pow.values(), ct_live_pow.values(), False, mp)

        # Build unified chronological event list: (tick, prio, kind, payload)
        timeline = []
        for idx, dr in r_deaths.iterrows():
            timeline.append((int(dr["tick"]), 0, "death", dr))
        if plant_tick is not None:
            timeline.append((plant_tick, 1, "plant", planter_name))
        if defuse_tick is not None:
            timeline.append((defuse_tick, 2, "defuse", defuser_name))
        timeline.sort(key=lambda x: (x[0], x[1]))

        r_kills = []
        rnd_kills_by_p = Counter()
        rnd_kill_weights = defaultdict(list)
        rnd_kat = set()  # K, A, or T (excludes pure passive S)
        died_set = set()
        t_alive = set(t_alive_start)
        ct_alive = set(ct_alive_start)
        clutch_t, clutch_ct = None, None

        for ev_tick, _, ev_kind, payload in timeline:
            if ev_kind == "plant":
                is_planted_now = True
                p_after = _t_win_prob_v3(t_live_pow.values(), ct_live_pow.values(), True, mp)
                delta_p = (p_after - p_cur) * 100.0
                if abs(delta_p) > 1e-9:
                    # Planter gets 60%, alive teammates share 40%
                    if payload in t_live_pow and len(t_live_pow) > 1:
                        add_swing(payload, delta_p * 0.60)
                        others = [x for x in t_live_pow if x != payload]
                        for x in others:
                            add_swing(x, (delta_p * 0.40) / len(others))
                    elif payload in t_alive_start:
                        add_swing(payload, delta_p)
                    elif t_live_pow:
                        for x in t_live_pow:
                            add_swing(x, delta_p / len(t_live_pow))
                    # Alive CTs absorb negative plant swing equally
                    ct_pool = list(ct_live_pow) or list(ct_alive_start)
                    for x in ct_pool:
                        add_swing(x, -delta_p / len(ct_pool))
                p_cur = p_after
                continue

            if ev_kind == "defuse":
                delta_ct = p_cur * 100.0  # CT wins remaining T prob
                if abs(delta_ct) > 1e-9:
                    if payload in ct_live_pow and len(ct_live_pow) > 1:
                        add_swing(payload, delta_ct * 0.60)
                        others = [x for x in ct_live_pow if x != payload]
                        for x in others:
                            add_swing(x, (delta_ct * 0.40) / len(others))
                    elif payload in ct_alive_start:
                        add_swing(payload, delta_ct)
                    elif ct_live_pow:
                        for x in ct_live_pow:
                            add_swing(x, delta_ct / len(ct_live_pow))
                    # Surviving Ts (or planter / all Ts if none alive) absorb -delta_ct
                    if t_live_pow:
                        for x in t_live_pow:
                            add_swing(x, -delta_ct / len(t_live_pow))
                    else:
                        t_pool = list(t_alive_start)
                        for x in t_pool:
                            add_swing(x, -delta_ct / len(t_pool))
                p_cur = 0.0
                continue

            # ev_kind == "death"
            dr = payload
            atk = str(dr["attacker_name"] or "").strip()
            vic = str(dr["user_name"] or "").strip()
            asst = str(dr["assister_name"] or "").strip() if pd.notna(dr["assister_name"]) else ""
            atk_side = "T" if dr["attacker_team_num"] == 2 else ("CT" if dr["attacker_team_num"] == 3 else "")
            vic_side = "T" if dr["user_team_num"] == 2 else ("CT" if dr["user_team_num"] == 3 else "")
            wpn_raw = str(dr["weapon"] or "")
            wpn = normalize_weapon(wpn_raw)
            hs = bool(dr["headshot"]) if pd.notna(dr["headshot"]) else False
            afl = bool(dr["assistedflash"]) if pd.notna(dr["assistedflash"]) else False
            vic_pl = str(dr["user_last_place_name"] or "").strip() if pd.notna(dr["user_last_place_name"]) else ""
            tk = int(dr["tick"])

            # Live duel equipment power for Eco-Adjustment
            a_eq = int(dr["attacker_current_equip_value"] or 0) if pd.notna(dr.get("attacker_current_equip_value")) else start_equip_map.get(atk, 0)
            v_eq = int(dr["user_current_equip_value"] or 0) if pd.notna(dr.get("user_current_equip_value")) else start_equip_map.get(vic, 0)
            a_awpn = normalize_weapon(str(dr.get("attacker_active_weapon_name") or wpn_raw))
            v_awpn = normalize_weapon(str(dr.get("user_active_weapon_name") or ""))
            a_arm = int(dr["attacker_armor_value"] or 0) if pd.notna(dr.get("attacker_armor_value")) else 0
            v_arm = int(dr["user_armor_value"] or 0) if pd.notna(dr.get("user_armor_value")) else 0
            p_a = equip_power(a_eq, a_awpn, start_inv_map.get(atk), a_arm)
            p_v = equip_power(v_eq, v_awpn, start_inv_map.get(vic), v_arm)
            if atk in t_live_pow:
                t_live_pow[atk] = p_a
            elif atk in ct_live_pow:
                ct_live_pow[atk] = p_a

            valid_enemy_kill = bool(atk and atk != vic and atk_side in ("T", "CT") and atk_side != vic_side)
            w_duel = duel_eco_weight(p_a, p_v, is_pistol_round) if valid_enemy_kill else 1.0

            if valid_enemy_kill:
                ps = player_stats[atk]
                ps["kills"] += 1
                ps["eco_kills"] += w_duel
                if atk_side == "T":
                    ps["t_kills"] += 1
                    ps["t_eco_kills"] += w_duel
                else:
                    ps["ct_kills"] += 1
                    ps["ct_eco_kills"] += w_duel
                ps["weapons"][wpn] += 1
                rnd_kills_by_p[atk] += 1
                rnd_kill_weights[atk].append(w_duel)
                rnd_kat.add(atk)
                if hs:
                    ps["hs_kills"] += 1
                if wpn == "AWP":
                    ps["awp_kills"] += 1
                if vic:
                    kill_matrix[atk][vic] += 1

            if vic and vic_side in ("T", "CT"):
                psv = player_stats[vic]
                psv["deaths"] += 1
                psv["eco_deaths"] += w_duel
                if vic_side == "T":
                    psv["t_deaths"] += 1
                    psv["t_eco_deaths"] += w_duel
                    t_alive.discard(vic)
                    t_live_pow.pop(vic, None)
                else:
                    psv["ct_deaths"] += 1
                    psv["ct_eco_deaths"] += w_duel
                    ct_alive.discard(vic)
                    ct_live_pow.pop(vic, None)
                died_set.add(vic)

            p_after = _t_win_prob_v3(t_live_pow.values(), ct_live_pow.values(), is_planted_now, mp)
            delta_t = (p_after - p_cur) * 100.0
            p_cur = p_after

            killer_sw_given = 0.0
            if valid_enemy_kill:
                sw = delta_t if atk_side == "T" else -delta_t
                # HLTV 3.0 Shared Swing Credit: split up to 40% to teammates who dealt >=15 dmg or flash-assisted
                atk_team_set = t_alive_start if atk_side == "T" else ct_alive_start
                helpers = {}
                for tm in atk_team_set:
                    if tm == atk:
                        continue
                    hw = 0.0
                    d_tm = dmg_to_victim[vic].get(tm, 0)
                    if d_tm >= 15:
                        hw += d_tm / 100.0
                    if afl and tm == asst:
                        hw += 0.30
                    if hw > 0:
                        helpers[tm] = hw
                if helpers:
                    tot_hw = sum(helpers.values())
                    helper_share = min(0.40, tot_hw * 0.45)
                    killer_sw_given = sw * (1.0 - helper_share)
                    add_swing(atk, killer_sw_given)
                    for tm, hw in helpers.items():
                        add_swing(tm, sw * helper_share * (hw / tot_hw))
                else:
                    killer_sw_given = sw
                    add_swing(atk, killer_sw_given)
                if vic in all_start_players:
                    add_swing(vic, -sw)
            elif vic and vic_side in ("T", "CT"):
                # Suicide / teamkill / bomb self-death: zero-sum redistribution to opponent
                v_sw = delta_t if vic_side == "T" else -delta_t
                add_swing(vic, v_sw)
                opp_pool = list(ct_live_pow if vic_side == "T" else t_live_pow) or list(ct_alive_start if vic_side == "T" else t_alive_start)
                for x in opp_pool:
                    add_swing(x, -v_sw / len(opp_pool))

            # Assists: native scoreboard assist + HLTV 3.0 40+ effective damage assist rule
            credited_assts = set()
            if asst and asst != atk and asst in all_start_players:
                credited_assts.add(asst)
                psa = player_stats[asst]
                psa["assists"] += 1
                if asst in t_alive_start:
                    psa["t_assists"] += 1
                else:
                    psa["ct_assists"] += 1
                rnd_kat.add(asst)
                if afl:
                    psa["flash_assists"] += 1
            if valid_enemy_kill:
                atk_team_set = t_alive_start if atk_side == "T" else ct_alive_start
                for tm, d_tm in dmg_to_victim[vic].items():
                    if tm != atk and tm in atk_team_set and d_tm >= 40 and tm not in credited_assts:
                        credited_assts.add(tm)
                        psa = player_stats[tm]
                        psa["assists"] += 1
                        if tm in t_alive_start:
                            psa["t_assists"] += 1
                        else:
                            psa["ct_assists"] += 1
                        rnd_kat.add(tm)

            if len(t_alive) == 1 and len(ct_alive) >= 1 and clutch_t is None:
                clutch_t = (next(iter(t_alive)), len(ct_alive))
            if len(ct_alive) == 1 and len(t_alive) >= 1 and clutch_ct is None:
                clutch_ct = (next(iter(ct_alive)), len(t_alive))

            r_kills.append({
                "tick": tk,
                "sec": round((tk - fe) / 64.0, 1),
                "atk": atk,
                "atk_side": atk_side,
                "vic": vic,
                "vic_side": vic_side,
                "wpn": wpn,
                "hs": hs,
                "flash_assist": afl,
                "killer_sw": killer_sw_given,
                "noscope": bool(dr["noscope"]) if "noscope" in dr and pd.notna(dr["noscope"]) else False,
                "thrusmoke": bool(dr["thrusmoke"]) if "thrusmoke" in dr and pd.notna(dr["thrusmoke"]) else False,
                "pen": bool(dr["penetrated"]) if "penetrated" in dr and pd.notna(dr["penetrated"]) else False,
                "ax": round(float(dr["attacker_X"]), 1) if "attacker_X" in dr and pd.notna(dr["attacker_X"]) else None,
                "ay": round(float(dr["attacker_Y"]), 1) if "attacker_Y" in dr and pd.notna(dr["attacker_Y"]) else None,
                "vx": round(float(dr["user_X"]), 1) if "user_X" in dr and pd.notna(dr["user_X"]) else None,
                "vy": round(float(dr["user_Y"]), 1) if "user_Y" in dr and pd.notna(dr["user_Y"]) else None,
                "place": vic_pl,
            })

        # Round-End Conservation (Bomb Explosion / Time Expired): neutralizes exit-frag & save inflation
        w_final = 1.0 if rm["winner"] == "T" else 0.0
        rem_t = (w_final - p_cur) * 100.0
        if abs(rem_t) > 1e-6:
            if rm["winner"] == "T":
                # T won (e.g. bomb exploded while CTs saved)
                if planter_name in t_alive_start and t_live_pow:
                    add_swing(planter_name, rem_t * 0.40)
                    for x in t_live_pow:
                        add_swing(x, (rem_t * 0.60) / len(t_live_pow))
                elif planter_name in t_alive_start:
                    add_swing(planter_name, rem_t)
                else:
                    t_pool = list(t_live_pow) or list(t_alive_start)
                    for x in t_pool:
                        add_swing(x, rem_t / len(t_pool))
                ct_losers = list(ct_live_pow) or list(ct_alive_start)
                for x in ct_losers:
                    add_swing(x, -rem_t / len(ct_losers))
            else:
                # CT won (e.g. time ran out while Ts saved)
                ct_winners = list(ct_live_pow) or list(ct_alive_start)
                for x in ct_winners:
                    add_swing(x, (-rem_t) / len(ct_winners))
                t_losers = list(t_live_pow) or list(t_alive_start)
                for x in t_losers:
                    add_swing(x, rem_t / len(t_losers))

        # Trade detection (<= 5s = 320 ticks) + HLTV 3.0 20% trade-swing refund
        for i, d1 in enumerate(r_kills):
            for d2 in r_kills[i + 1:]:
                if d2["tick"] - d1["tick"] > 320:
                    break
                if d2["vic"] == d1["atk"] and d2["atk_side"] == d1["vic_side"]:
                    if d1["vic"]:
                        player_stats[d1["vic"]]["traded_deaths"] += 1
                        rnd_kat.add(d1["vic"])
                    if d2["atk"]:
                        player_stats[d2["atk"]]["trade_kills"] += 1
                    if d1["vic"] and d2["atk"] and d2["killer_sw"] > 0:
                        refund = d2["killer_sw"] * 0.20
                        add_swing(d1["vic"], refund)
                        add_swing(d2["atk"], -refund)
                    break

        # HLTV 3.0 Lost-Round Positive Swing Suppression (with exact zero-sum team conservation):
        # On a lost round, individual net Swing cannot be positive (capped at 0.0%), preventing
        # empty 1v3 multi-kill / exit-frag Swing inflation while keeping exact round-level zero-sum.
        losers_set = ct_alive_start if rm["winner"] == "T" else t_alive_start
        if losers_set and any(rnd_swing.get(x, 0.0) > 1e-12 for x in losers_set):
            l_sum = sum(rnd_swing.get(x, 0.0) for x in losers_set)
            for x in losers_set:
                if rnd_swing.get(x, 0.0) > 0.0:
                    rnd_swing[x] = 0.0
            n_sum = sum(rnd_swing.get(x, 0.0) for x in losers_set)
            if l_sum < -1e-9 and n_sum < -1e-9:
                scale_l = l_sum / n_sum
                for x in losers_set:
                    if rnd_swing.get(x, 0.0) < 0.0:
                        rnd_swing[x] *= scale_l

        # Commit round-local swings to player cumulative totals
        for nm, delta in rnd_swing.items():
            if abs(delta) < 1e-12:
                continue
            player_stats[nm]["swing_sum"] += delta
            if nm in t_alive_start:
                player_stats[nm]["t_swing_sum"] += delta
            elif nm in ct_alive_start:
                player_stats[nm]["ct_swing_sum"] += delta

        # KAST (Raw + Eco-Adjusted: passive lost-round save discount & pure-eco rush grace)
        t_start_avg_p = (sum(start_power_map.get(x, 0.5) for x in t_alive_start) / len(t_alive_start)) if t_alive_start else 0.5
        ct_start_avg_p = (sum(start_power_map.get(x, 0.5) for x in ct_alive_start) / len(ct_alive_start)) if ct_alive_start else 0.5
        for nm in all_start_players:
            is_t = nm in t_alive_start
            won_rnd = (rm["winner"] == "T") if is_t else (rm["winner"] == "CT")
            survived = nm not in died_set
            has_kat = nm in rnd_kat
            if has_kat or survived:
                player_stats[nm]["kast_rounds"] += 1
                player_stats[nm]["t_kast_rounds" if is_t else "ct_kast_rounds"] += 1

            if has_kat:
                ek = 1.0
            elif survived:
                if won_rnd:
                    ek = 1.0
                else:
                    ek = 0.90 if rnd_dmg_by_p.get(nm, 0) >= 40 else 0.75
            else:
                opp_avg_p = ct_start_avg_p if is_t else t_start_avg_p
                ek = 0.25 if (not is_pistol_round and start_power_map.get(nm, 0.5) <= 0.30 and opp_avg_p >= 0.80) else 0.0
            player_stats[nm]["eco_kast"] += ek
            player_stats[nm]["t_eco_kast" if is_t else "ct_eco_kast"] += ek

        # Multi-kills (Raw + Eco-Adjusted Multi-Kill rounds & intensity points)
        multi_highlights = []
        mk_pts_tbl = {2: 1.0, 3: 1.75, 4: 2.6, 5: 3.5}
        for nm, kc in rnd_kills_by_p.items():
            if kc >= 2:
                is_t = nm in t_alive_start
                kw = rnd_kill_weights.get(nm, [1.0] * kc)
                mean_w = max(0.35, min(1.35, sum(kw) / max(1, len(kw))))
                pts = mean_w * mk_pts_tbl[min(kc, 5)]
                player_stats[nm]["mk_rounds"] += 1
                player_stats[nm]["t_mk_rounds" if is_t else "ct_mk_rounds"] += 1
                player_stats[nm]["eco_mk_rounds"] += mean_w
                player_stats[nm]["t_eco_mk_rounds" if is_t else "ct_eco_mk_rounds"] += mean_w
                player_stats[nm]["eco_mk_pts"] += pts
                player_stats[nm]["t_eco_mk_pts" if is_t else "ct_eco_mk_pts"] += pts
            if kc == 2:
                player_stats[nm]["k2"] += 1
            elif kc == 3:
                player_stats[nm]["k3"] += 1
                multi_highlights.append({"player": nm, "kills": 3})
            elif kc == 4:
                player_stats[nm]["k4"] += 1
                multi_highlights.append({"player": nm, "kills": 4})
            elif kc >= 5:
                player_stats[nm]["k5"] += 1
                multi_highlights.append({"player": nm, "kills": kc})

        opening_kill = None
        if r_kills and r_kills[0]["atk_side"] in ("T", "CT") and r_kills[0]["atk"] != r_kills[0]["vic"]:
            ok = r_kills[0]
            opening_kill = {k: v for k, v in ok.items() if k not in ("tick", "killer_sw")}
            player_stats[ok["atk"]]["opening_kills"] += 1
            if ok["atk_side"] == "T":
                player_stats[ok["atk"]]["t_ok"] += 1
            else:
                player_stats[ok["atk"]]["ct_ok"] += 1
            if ok["vic"]:
                player_stats[ok["vic"]]["opening_deaths"] += 1
                if ok["vic_side"] == "T":
                    player_stats[ok["vic"]]["t_od"] += 1
                else:
                    player_stats[ok["vic"]]["ct_od"] += 1

        clutch_win_info = None
        for side_lbl, cl in [("T", clutch_t), ("CT", clutch_ct)]:
            if not cl:
                continue
            cnm, cnt = cl
            player_stats[cnm]["clutches_att"] += 1
            if rm["winner"] == side_lbl:
                player_stats[cnm]["clutches_won"] += 1
                player_stats[cnm]["t_clutches_won" if side_lbl == "T" else "ct_clutches_won"] += 1
                ck = f"clutch_1v{min(cnt, 5)}"
                player_stats[cnm][ck] += 1
                clutch_win_info = {"player": cnm, "side": side_lbl, "vs": cnt}

        # Three-track IGL tactical classification
        t_deep_a = sum(1 for _, pl, _ in t_p22 if pl in mz.get("T_Deep_A", set()))
        t_deep_b = sum(1 for _, pl, _ in t_p22 if pl in mz.get("T_Deep_B", set()))
        t_deep_m = sum(1 for _, pl, _ in t_p22 if pl in mz.get("T_Deep_Mid", set()))
        t_early_u = [u for u in r_utils if u["side"] == "T" and u["sec"] <= 28.0 and u["type"] in ("smoke", "molly", "flash")]
        t_early_a_u = sum(1 for u in t_early_u if u["zone"].startswith("A_"))
        t_early_b_u = sum(1 for u in t_early_u if u["zone"].startswith("B_"))
        t_early_m_u = sum(1 for u in t_early_u if u["zone"].startswith("Mid_"))
        active_t_lanes = {ln for ln, c in t_l16.items() if ln != "Spawn" and c > 0}
        t_form_16 = f"{t_l16['A']}A-{t_l16['Mid']}M-{t_l16['B']}B"

        t_mid_a_sm = sum(1 for u in r_utils if u["side"] == "T" and u["type"] in ("smoke", "molly") and u["zone"].startswith("A_") and 15 <= u["sec"] <= 75)
        t_mid_b_sm = sum(1 for u in r_utils if u["side"] == "T" and u["type"] in ("smoke", "molly") and u["zone"].startswith("B_") and 15 <= u["sec"] <= 75)
        is_fake = (plant_site == "B" and t_mid_a_sm >= 2 and t_l22["A"] <= 2) or (plant_site == "A" and t_mid_b_sm >= 2 and t_l22["B"] <= 2)

        if t_buy["tier"] == "Pistol":
            t_bucket = "Pistol"
            if t_l16["B"] >= 3 or t_deep_b >= 3 or (plant_site == "B" and (plant_sec or 99) < 42):
                t_sub = "手枪局提速打B"
            elif t_l16["A"] >= 3 or t_deep_a >= 3 or (plant_site == "A" and (plant_sec or 99) < 42):
                t_sub = "手枪局提速打A"
            elif t_l16["Mid"] >= 3:
                t_sub = "手枪局抢中路"
            else:
                t_sub = "手枪局默认控图"
        elif t_buy["tier"] in ("ForceHalf", "Eco"):
            t_bucket = "Force_HalfBuy"
            px = "Eco" if t_buy["tier"] == "Eco" else ("二局强起" if t_buy["after_pistol_loss"] else "半起强起")
            if t_deep_b >= 3 or t_l16["B"] >= 3:
                t_sub = f"{px}·快提B点"
            elif t_deep_a >= 3 or t_l16["A"] >= 3:
                t_sub = f"{px}·快提A点"
            elif t_l16["Mid"] >= 3 or t_deep_m >= 3:
                t_sub = f"{px}·强吃中路"
            else:
                t_sub = f"{px}·分散控图"
        else:
            if (t_deep_b >= 3 or t_l16["B"] >= 4) or (plant_site == "B" and (plant_sec or 99) <= 42 and t_early_b_u >= 2):
                t_bucket, t_sub = "SetStrat", "既定快攻/早期B爆弹"
            elif (t_deep_a >= 3 or t_l16["A"] >= 4) or (plant_site == "A" and (plant_sec or 99) <= 42 and t_early_a_u >= 2):
                t_bucket, t_sub = "SetStrat", "既定快攻/早期A爆弹"
            elif (t_deep_m >= 3 and t_early_m_u >= 2) or (t_l16["Mid"] >= 4):
                t_bucket, t_sub = "SetStrat", "既定重兵抢中路"
            elif is_fake:
                t_bucket, t_sub = "SetStrat", f"既定假打转{plant_site}"
            elif len(active_t_lanes) == 1:
                t_bucket, t_sub = "SetStrat", f"既定单线抱团({next(iter(active_t_lanes))})"
            else:
                t_bucket = "Default"
                dfm = "三线默认" if len(active_t_lanes) >= 3 else "双线控图"
                t_sub = f"{dfm}→转{plant_site}" if plant_site else f"{dfm}→控图交火"

        ct_setup_16 = f"{ct_l16['A']}A-{ct_l16['Mid']}M-{ct_l16['B']}B"
        ct_ag_a = sum(1 for _, pl, _ in ct_p16 + ct_p22 if pl in mz.get("CT_Aggro_A", set()))
        ct_ag_m = sum(1 for _, pl, _ in ct_p16 + ct_p22 if pl in mz.get("CT_Aggro_Mid", set()))
        ct_ag_b = sum(1 for _, pl, _ in ct_p16 + ct_p22 if pl in mz.get("CT_Aggro_B", set()))

        if ct_buy["tier"] == "Pistol":
            ct_bucket = "Pistol"
            if ct_l16["A"] >= 3:
                ct_sub = "手枪局重防A"
            elif ct_l16["B"] >= 3:
                ct_sub = "手枪局重防B"
            elif ct_l16["Mid"] >= 3:
                ct_sub = "手枪局重防中路"
            else:
                ct_sub = "手枪局均衡站位"
        elif ct_buy["tier"] in ("ForceHalf", "Eco"):
            ct_bucket = "Force_HalfBuy"
            px = "Eco" if ct_buy["tier"] == "Eco" else ("二局强起" if ct_buy["after_pistol_loss"] else "半起强起")
            if ct_l16["A"] >= 3:
                ct_sub = f"{px}·赌防A点"
            elif ct_l16["B"] >= 3:
                ct_sub = f"{px}·赌防B点"
            elif ct_ag_a + ct_ag_m + ct_ag_b >= 2:
                ct_sub = f"{px}·前压反清"
            else:
                ct_sub = f"{px}·常规架近点"
        else:
            if ct_ag_m >= 2:
                ct_bucket, ct_sub = "SetStrat", "既定反推/强控中路"
            elif ct_ag_a >= 2:
                ct_bucket, ct_sub = "SetStrat", "既定双人前压A路"
            elif ct_ag_b >= 2:
                ct_bucket, ct_sub = "SetStrat", "既定前压B路"
            elif ct_l16["A"] >= 3 or ct_l16["B"] >= 3:
                ct_bucket, ct_sub = "SetStrat", f"既定重兵赌点({ct_setup_16})"
            else:
                ct_bucket, ct_sub = "Default", f"默认防守({ct_setup_16})"

        rounds_out.append({
            "round": rnum,
            "half": h_bucket,
            "t_team": t_team,
            "ct_team": ct_team,
            "winner_side": rm["winner"],
            "winner_team": winner_team,
            "reason": rm["reason"],
            "duration_sec": round((et - fe) / 64.0, 1),
            "t_buy": t_buy,
            "ct_buy": ct_buy,
            "t_bucket": t_bucket,
            "t_sub": t_sub,
            "t_form_16": t_form_16,
            "ct_bucket": ct_bucket,
            "ct_sub": ct_sub,
            "ct_setup_16": ct_setup_16,
            "plant_site": plant_site,
            "plant_sec": plant_sec,
            "t_ud": t_ud,
            "ct_ud": ct_ud,
            "t_flashes": sum(1 for u in r_utils if u["side"] == "T" and u["type"] == "flash"),
            "ct_flashes": sum(1 for u in r_utils if u["side"] == "CT" and u["type"] == "flash"),
            "t_smokes": sum(1 for u in r_utils if u["side"] == "T" and u["type"] == "smoke"),
            "ct_smokes": sum(1 for u in r_utils if u["side"] == "CT" and u["type"] == "smoke"),
            "t_mollies": sum(1 for u in r_utils if u["side"] == "T" and u["type"] == "molly"),
            "ct_mollies": sum(1 for u in r_utils if u["side"] == "CT" and u["type"] == "molly"),
            "opening_kill": opening_kill,
            "clutch_win": clutch_win_info,
            "multi_kills": multi_highlights,
        })

        # Extract 3K / 4K / 5K highlight metadata & kill timeline (for web player + local CS2 recorder)
        for mh in multi_highlights:
            h_nm = mh["player"]
            h_kc = mh["kills"]
            pkills = [k for k in r_kills if k["atk"] == h_nm and k["atk"] != k["vic"] and k["atk_side"] != k["vic_side"]]
            if len(pkills) < 3:
                continue
            first_tk = pkills[0]["tick"]
            last_tk = pkills[-1]["tick"]
            win_start = max(fe, first_tk - 4 * 64)
            win_end = min(et, last_tk + 2 * 64)

            wpns_ordered = []
            for k in pkills:
                if k["wpn"] not in wpns_ordered:
                    wpns_ordered.append(k["wpn"])

            kills_timeline = [
                {
                    "t": round((k["tick"] - win_start) / 64.0, 1),
                    "vic": k["vic"],
                    "vic_side": k["vic_side"],
                    "wpn": k["wpn"],
                    "hs": k["hs"],
                    "noscope": k["noscope"],
                    "thrusmoke": k["thrusmoke"],
                    "pen": k["pen"],
                }
                for k in pkills
            ]

            highlights_3k.append({
                "round": rnum,
                "player": h_nm,
                "steamid": steamid_by_name.get(h_nm, ""),
                "team_raw": t_team if h_nm in t_alive_start else ct_team,
                "side": "T" if h_nm in t_alive_start else "CT",
                "kills": h_kc,
                "weapons": wpns_ordered,
                "hs_count": sum(1 for k in pkills if k["hs"]),
                "noscope_count": sum(1 for k in pkills if k["noscope"]),
                "thrusmoke_count": sum(1 for k in pkills if k["thrusmoke"]),
                "pen_count": sum(1 for k in pkills if k["pen"]),
                "is_clutch": bool(clutch_win_info and clutch_win_info["player"] == h_nm),
                "clutch_vs": clutch_win_info["vs"] if (clutch_win_info and clutch_win_info["player"] == h_nm) else 0,
                "start_tick": win_start,
                "end_tick": win_end,
                "duration_sec": round((win_end - win_start) / 64.0, 1),
                "kills_timeline": kills_timeline,
            })

    pstats_clean = {}
    float_flds = (
        "eco_kills", "t_eco_kills", "ct_eco_kills",
        "eco_deaths", "t_eco_deaths", "ct_eco_deaths",
        "eco_damage", "t_eco_damage", "ct_eco_damage",
        "eco_kast", "t_eco_kast", "ct_eco_kast",
        "eco_mk_rounds", "t_eco_mk_rounds", "ct_eco_mk_rounds",
        "eco_mk_pts", "t_eco_mk_pts", "ct_eco_mk_pts",
        "swing_sum", "t_swing_sum", "ct_swing_sum",
    )
    for nm, st in player_stats.items():
        if st["rounds"] == 0:
            continue
        d = dict(st)
        for ff in float_flds:
            if ff in d:
                d[ff] = round(float(d[ff]), 4)
        d["weapons"] = dict(st["weapons"].most_common(8))
        d["ct_spots"] = dict(st["ct_spots"].most_common(4))
        d["t_spots"] = dict(st["t_spots"].most_common(4))
        pstats_clean[nm] = d

    km_clean = {a: dict(v) for a, v in kill_matrix.items()}

    return {
        "schema_ver": 7,
        "dem_name": dem_name,
        "source_file": source_file,
        "map": mp,
        "patch": hdr.get("patch_version", ""),
        "total_rounds": len(rounds_out),
        "teams": dict(team_scores),
        "half_scores": {str(k): dict(v) for k, v in half_scores.items() if v},
        "coaches": coaches,
        "rosters": {k: sorted(v) for k, v in active_players_by_team.items()},
        "rounds": rounds_out,
        "player_stats": pstats_clean,
        "kill_matrix": km_clean,
        "highlights_3k": highlights_3k,
        "parse_sec": round(time.time() - t0, 2),
    }
