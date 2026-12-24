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
        "kast_rounds": 0,
        "t_kast_rounds": 0,
        "ct_kast_rounds": 0,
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


# Empirical CS2 T-side round win probability by (t_alive, ct_alive, bomb_planted)
def _t_win_prob(t_n: int, ct_n: int, planted: bool) -> float:
    if t_n <= 0:
        return 0.0 if not planted else 0.20
    if ct_n <= 0:
        return 1.0
    # Baseline manpower advantage model + post-plant T bonus
    diff = t_n - ct_n
    scale = 1.15 if (t_n + ct_n) <= 4 else 0.92
    base = 1.0 / (1.0 + np.exp(-diff * scale))
    if planted:
        base = min(0.97, base + 0.16 * (1.0 - base) + 0.06)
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

    deaths = parser.parse_event("player_death", player=["team_num", "last_place_name", "X", "Y", "Z"])
    hurts = parser.parse_event("player_hurt", player=["team_num", "last_place_name"])
    plants = parser.parse_event("bomb_planted", player=["team_num", "last_place_name", "X", "Y", "Z"])
    smokes = parser.parse_event("smokegrenade_detonate", player=["team_num", "last_place_name", "X", "Y", "Z"])
    infernos = parser.parse_event("inferno_startburn", player=["team_num", "last_place_name", "X", "Y", "Z"])
    hes = parser.parse_event("hegrenade_detonate", player=["team_num", "last_place_name", "X", "Y", "Z"])
    flashes = parser.parse_event("flashbang_detonate", player=["team_num", "last_place_name", "X", "Y", "Z"])

    plant_by_r = {}
    for rm in rounds_meta:
        pr = plants[(plants["tick"] >= rm["fe"]) & (plants["tick"] <= rm["et"])]
        if len(pr) > 0:
            plant_by_r[rm["round"]] = pr.iloc[0]

    offsets = [1, 16, 22]
    tick_set = set()
    for rm in rounds_meta:
        for s in offsets:
            tk = rm["fe"] + 64 * s
            if tk <= rm["et"]:
                tick_set.add(tk)
        if rm["round"] in plant_by_r:
            tick_set.add(int(plant_by_r[rm["round"]]["tick"]))

    props = ["X", "Y", "Z", "team_num", "team_clan_name", "last_place_name", "is_alive", "current_equip_value", "inventory"]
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

        for _, pr in df1.iterrows():
            tn = pr["team_num"]
            if tn not in (2, 3) or not bool(pr["is_alive"]):
                continue
            nm = str(pr["name"]).strip()
            clan = str(pr["team_clan_name"] or "").strip() or player_team_map.get(nm, f"Team_{tn}")
            inv_raw = pr["inventory"]
            inv_list = list(inv_raw) if isinstance(inv_raw, (list, np.ndarray)) else []
            pinfo = {"name": nm, "equip": int(pr["current_equip_value"] or 0), "inv": inv_list}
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
        team_scores[winner_team] += 1
        h_bucket = 1 if rnum <= 12 else (2 if rnum <= 24 else 3)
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

        # Kills, Trades, KAST, Clutches, Multi-kills, Kill Matrix, Round Swing %
        r_deaths = deaths[(deaths["tick"] >= fe) & (deaths["tick"] <= et)].sort_values("tick")
        plant_tick = int(plant_by_r[rnum]["tick"]) if rnum in plant_by_r else None
        r_kills = []
        rnd_kills_by_p = Counter()
        rnd_kast = set()
        died_set = set()
        t_alive = set(t_alive_start)
        ct_alive = set(ct_alive_start)
        clutch_t, clutch_ct = None, None

        for _, dr in r_deaths.iterrows():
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
            is_planted_now = (plant_tick is not None and tk >= plant_tick)
            p_before = _t_win_prob(len(t_alive), len(ct_alive), is_planted_now)

            if atk and atk != vic and atk_side in ("T", "CT") and atk_side != vic_side:
                ps = player_stats[atk]
                ps["kills"] += 1
                if atk_side == "T":
                    ps["t_kills"] += 1
                else:
                    ps["ct_kills"] += 1
                ps["weapons"][wpn] += 1
                rnd_kills_by_p[atk] += 1
                rnd_kast.add(atk)
                if hs:
                    ps["hs_kills"] += 1
                if wpn == "AWP":
                    ps["awp_kills"] += 1
                if vic:
                    kill_matrix[atk][vic] += 1
            if vic and vic_side in ("T", "CT"):
                psv = player_stats[vic]
                psv["deaths"] += 1
                if vic_side == "T":
                    psv["t_deaths"] += 1
                else:
                    psv["ct_deaths"] += 1
                died_set.add(vic)
                if vic_side == "T":
                    t_alive.discard(vic)
                else:
                    ct_alive.discard(vic)

            p_after = _t_win_prob(len(t_alive), len(ct_alive), is_planted_now)
            delta_t = (p_after - p_before) * 100.0  # in percentage points
            if atk and atk != vic and atk_side in ("T", "CT") and atk_side != vic_side:
                sw = delta_t if atk_side == "T" else -delta_t
                # Split 20% credit to assister when present
                if asst and asst != atk and asst in (t_alive_start | ct_alive_start):
                    player_stats[atk]["swing_sum"] += sw * 0.80
                    player_stats[asst]["swing_sum"] += sw * 0.20
                    if atk_side == "T":
                        player_stats[atk]["t_swing_sum"] += sw * 0.80
                        player_stats[asst]["t_swing_sum"] += sw * 0.20
                    else:
                        player_stats[atk]["ct_swing_sum"] += sw * 0.80
                        player_stats[asst]["ct_swing_sum"] += sw * 0.20
                else:
                    player_stats[atk]["swing_sum"] += sw
                    if atk_side == "T":
                        player_stats[atk]["t_swing_sum"] += sw
                    else:
                        player_stats[atk]["ct_swing_sum"] += sw
            if vic and vic_side in ("T", "CT"):
                v_sw = delta_t if vic_side == "T" else -delta_t  # negative when victim's team loses prob
                player_stats[vic]["swing_sum"] += v_sw
                if vic_side == "T":
                    player_stats[vic]["t_swing_sum"] += v_sw
                else:
                    player_stats[vic]["ct_swing_sum"] += v_sw
            if asst and asst != atk and asst in (t_alive_start | ct_alive_start):
                psa = player_stats[asst]
                psa["assists"] += 1
                if asst in t_alive_start:
                    psa["t_assists"] += 1
                else:
                    psa["ct_assists"] += 1
                rnd_kast.add(asst)
                if afl:
                    psa["flash_assists"] += 1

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
                "noscope": bool(dr["noscope"]) if "noscope" in dr and pd.notna(dr["noscope"]) else False,
                "thrusmoke": bool(dr["thrusmoke"]) if "thrusmoke" in dr and pd.notna(dr["thrusmoke"]) else False,
                "pen": bool(dr["penetrated"]) if "penetrated" in dr and pd.notna(dr["penetrated"]) else False,
                "ax": round(float(dr["attacker_X"]), 1) if "attacker_X" in dr and pd.notna(dr["attacker_X"]) else None,
                "ay": round(float(dr["attacker_Y"]), 1) if "attacker_Y" in dr and pd.notna(dr["attacker_Y"]) else None,
                "vx": round(float(dr["user_X"]), 1) if "user_X" in dr and pd.notna(dr["user_X"]) else None,
                "vy": round(float(dr["user_Y"]), 1) if "user_Y" in dr and pd.notna(dr["user_Y"]) else None,
                "place": vic_pl,
            })

        for nm in (t_alive_start | ct_alive_start) - died_set:
            rnd_kast.add(nm)

        # Trade detection (<= 5s = 320 ticks)
        for i, d1 in enumerate(r_kills):
            for d2 in r_kills[i + 1:]:
                if d2["tick"] - d1["tick"] > 320:
                    break
                if d2["vic"] == d1["atk"] and d2["atk_side"] == d1["vic_side"]:
                    if d1["vic"]:
                        player_stats[d1["vic"]]["traded_deaths"] += 1
                        rnd_kast.add(d1["vic"])
                    if d2["atk"]:
                        player_stats[d2["atk"]]["trade_kills"] += 1
                    break

        for nm in rnd_kast:
            if nm in t_alive_start:
                player_stats[nm]["kast_rounds"] += 1
                player_stats[nm]["t_kast_rounds"] += 1
            elif nm in ct_alive_start:
                player_stats[nm]["kast_rounds"] += 1
                player_stats[nm]["ct_kast_rounds"] += 1

        multi_highlights = []
        for nm, kc in rnd_kills_by_p.items():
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
            opening_kill = {k: v for k, v in ok.items() if k != "tick"}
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
                ck = f"clutch_1v{min(cnt, 5)}"
                player_stats[cnm][ck] += 1
                clutch_win_info = {"player": cnm, "side": side_lbl, "vs": cnt}

        # Damage & Utility Damage
        r_hurts = hurts[(hurts["tick"] >= fe) & (hurts["tick"] <= et)]
        t_ud, ct_ud = 0, 0
        for _, hr in r_hurts.iterrows():
            atk = str(hr["attacker_name"] or "").strip()
            atn, vtn = hr["attacker_team_num"], hr["user_team_num"]
            if not atk or atn == vtn or atn not in (2, 3):
                continue
            dmg = min(int(hr["dmg_health"] or 0), 100)
            wpn_l = str(hr["weapon"] or "").lower()
            player_stats[atk]["damage"] += dmg
            if atn == 2:
                player_stats[atk]["t_damage"] += dmg
            else:
                player_stats[atk]["ct_damage"] += dmg
            if wpn_l in ("hegrenade", "inferno", "molotov", "incgrenade"):
                player_stats[atk]["util_damage"] += dmg
                if atn == 2:
                    t_ud += dmg
                else:
                    ct_ud += dmg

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
    for nm, st in player_stats.items():
        if st["rounds"] == 0:
            continue
        d = dict(st)
        d["weapons"] = dict(st["weapons"].most_common(8))
        d["ct_spots"] = dict(st["ct_spots"].most_common(4))
        d["t_spots"] = dict(st["t_spots"].most_common(4))
        pstats_clean[nm] = d

    km_clean = {a: dict(v) for a, v in kill_matrix.items()}

    return {
        "schema_ver": 5,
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
