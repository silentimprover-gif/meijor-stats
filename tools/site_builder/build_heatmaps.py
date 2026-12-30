#!/usr/bin/env python3
"""
build_heatmaps.py — CS2 2D 地图热力图与选手站位习惯增量解析生成器
从 Demo (.zip/.dem) 提取精确投影到 7 张 2000×2000 平面图 (web/assets/radars/de_*.jpg) 的：
  - 分阵营 (CT/T) × 分阶段 (开局默认 / 中期控图 / 残局后期) 站位网格热力
  - 逐次击杀 / 阵亡 / 首杀 / AWP 狙杀坐标与交火向量
  - 下包点位分布 (A/B)
  - 每位选手在各张地图上的 CT/T 站位习惯标签、常驻区域 Top 4、高产/高危点位与中文习惯总结

增量缓存存放于 tools/site_builder/cache_spatial/（支持双电脑 Git 合并，绝不影响主缓存 schema_ver=7）。
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import tempfile
import time
import zipfile
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor, as_completed
from datetime import datetime

import numpy as np
import pandas as pd
from demoparser2 import DemoParser

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(BASE_DIR, "..", ".."))
DEFAULT_CONFIG = os.path.join(BASE_DIR, "config", "tournament.json")
DEFAULT_DEMO_DIR = os.path.join(PROJECT_ROOT, "demo", "妹2")
DEFAULT_SPATIAL_CACHE = os.path.join(BASE_DIR, "cache_spatial")
DEFAULT_WEB_DATA = os.path.join(PROJECT_ROOT, "web", "data")
DEFAULT_OUT_DIR = os.path.join(DEFAULT_WEB_DATA, "heatmaps")

SPATIAL_SCHEMA_VER = 3
GRID_STEP = 8  # 8/1000 => 125x125 cells across 2000x2000 radar (16px cell)

# Verified pixel-exact calibration parameters against the 7 uploaded 2000x2000 radar floor plans
# Normalized u,v in [0, 1000]:
#   u = ((world_x - pos_x) / scale) / 1024.0 * 1000.0
#   v = ((pos_y - world_y) / scale) / 1024.0 * 1000.0
RADAR_CFG = {
    "de_mirage":  {"pos_x": -3230.0, "pos_y": 1713.0, "scale": 5.0},
    "de_inferno": {"pos_x": -2087.0, "pos_y": 3870.0, "scale": 4.9},
    "de_dust2":   {"pos_x": -2476.0, "pos_y": 3239.0, "scale": 4.4},
    "de_ancient": {"pos_x": -2953.0, "pos_y": 2164.0, "scale": 5.0},
    "de_anubis":  {"pos_x": -2796.0, "pos_y": 3328.0, "scale": 5.22},
    "de_cache":   {"pos_x": -2000.0, "pos_y": 3250.0, "scale": 5.5},
    "de_nuke": {
        "pos_x": -3393.7,
        "pos_y": 4109.1,
        "scale": 7.04,
        "z_split": -495.0,
        "lower": {"pos_x": -838.1, "pos_y": 1831.1, "scale": 7.04},
    },
}

MAP_ORDER = [
    "de_mirage",
    "de_dust2",
    "de_ancient",
    "de_inferno",
    "de_anubis",
    "de_nuke",
    "de_cache",
]

# Clean Chinese + English CS2 callout translation dictionary
CALLOUT_ZH = {
    # Shared
    "BombsiteA": "A包点 (A Site)",
    "BombsiteB": "B包点 (B Site)",
    "CTSpawn": "警家 (CT Spawn)",
    "TSpawn": "匪家 (T Spawn)",
    "Middle": "中路 (Mid)",
    "Mid": "中路 (Mid)",
    "TopofMid": "中路顶部 (Top Mid)",
    "Connector": "连接 (Connector)",
    "Underpass": "下水道 (Underpass)",
    "Catwalk": "小道/拱门 (Catwalk)",
    "Short": "小道 (Short)",
    "Apartments": "二楼/公寓 (Apps)",
    "Balcony": "阳台 (Balcony)",
    "Stairs": "楼梯 (Stairs)",
    "Ramp": "斜坡 (Ramp)",
    "Lobby": "大厅 (Lobby)",
    "Outside": "外场 (Outside)",
    "Alley": "小巷 (Alley)",
    "Ruins": "遗迹/废墟 (Ruins)",
    "Bridge": "桥 (Bridge)",
    "Canal": "运河/水下 (Canal)",
    "Water": "水下 (Water)",
    "Tunnel": "地道 (Tunnel)",
    "Back": "后点 (Back)",
    "Street": "街道 (Street)",
    "Main": "主通道 (Main)",
    "Side": "侧道 (Side)",
    # Mirage
    "PalaceInterior": "A二楼 (Palace)",
    "PalaceAlley": "A二楼外 (Palace Alley)",
    "TRamp": "A坡 (A Ramp)",
    "Scaffolding": "A点跳台/脚手架",
    "Jungle": "拱门/丛林 (Jungle)",
    "SnipersNest": "VIP (Window)",
    "Ladder": "梯子房 (Ladder)",
    "SideAlley": "匪中侧道 (Side Alley)",
    "BackAlley": "B小巷 (Back Alley)",
    "House": "B二楼房 (House)",
    "Truck": "B小货车 (Van)",
    "Shop": "B超市 (Market)",
    "TicketBooth": "警亭 (Ticket)",
    # Dust2
    "LongA": "A大 (Long A)",
    "LongDoors": "A门 (Long Doors)",
    "OutsideLong": "A门外 (Outside Long)",
    "Pit": "大坑 (Pit)",
    "ARamp": "A坡 (A Ramp)",
    "ExtendedA": "A平台延伸",
    "ShortStairs": "A小楼梯 (Short)",
    "UnderA": "A小下 (Under A)",
    "BDoors": "B门 (B Doors)",
    "Hole": "狗洞 (Window)",
    "UpperTunnel": "B洞上层 (Upper Tunnels)",
    "LowerTunnel": "B洞下层 (Lower Tunnels)",
    "TunnelStairs": "B洞楼梯",
    "OutsideTunnel": "B洞外",
    "MidDoors": "中门 (Mid Doors)",
    "Suicide": "中路狙位 (Suicide)",
    "CTMid": "警中 (CT Mid)",
    "TopOfMid": "匪中 (Top Mid)",
    "Goose": "鹅位 (Goose)",
    # Inferno
    "Banana": "香蕉道 (Banana)",
    "Logs": "木堆 (Logs)",
    "Car": "汽车位 (Car)",
    "Construction": "教堂/花园 (Church)",
    "Garden": "花园 (Garden)",
    "Graveyard": "墓地 (Graveyard)",
    "Arch": "A1拱门 (Arch)",
    "Library": "书房 (Library)",
    "LongA_inf": "A长道",
    "ShortA": "A连接 (Short)",
    "Quad": "死点/四箱 (Quad)",
    "SecondMid": "二中 (Second Mid)",
    "Bridge_inf": "二楼桥",
    "TStairs": "匪家楼梯 (T Stairs)",
    "Boiler": "锅炉房 (Boiler)",
    "Speedway": "警家通道 (Speedway)",
    "BackAlley_inf": "侧道",
    # Ancient
    "MainHall": "A大厅 (A Main)",
    "SideHall": "甜甜圈 (Donut)",
    "SideEntrance": "黑屋/B小 (Cave)",
    "TSideLower": "B坡下/水下",
    "TSideUpper": "匪坡上",
    "TunnelA": "神庙 (Temple)",
    "Courtyard": "中路广场 (Mid)",
    "House_anc": "B长屋",
    "Storage": "仓库/长廊",
    # Anubis
    "Walkway": "中桥/通道 (Walkway)",
    "Boat": "水下船位 (Boat)",
    "Palace": "神殿/B后点 (Palace)",
    "Pillar": "柱子 (Pillar)",
    "MidDoors_anu": "中门",
    "BMain": "B大厅 (B Main)",
    "AMain": "A大厅 (A Main)",
    "Heaven": "二楼/天堂 (Heaven)",
    "Connector_anu": "水下连接 (Conn)",
    # Nuke
    "Squeaky": "铁门 (Squeaky)",
    "Hut": "黄房 (Hut)",
    "Rafters": "A二楼横梁 (Rafters)",
    "Mini": "正门/蓝屋 (Main/Mini)",
    "Yard": "外场院子 (Yard)",
    "Garage": "外场车库 (Garage)",
    "Secret": "K1秘密通道 (Secret)",
    "Silo": "大仓/筒仓 (Silo)",
    "Red": "红箱 (Red)",
    "Radio": "无线电房 (Radio)",
    "Trophy": "奖杯房 (Trophy)",
    "Control": "控制室 (Control)",
    "Decon": "消毒室/死点 (Decon)",
    "Vents": "管道 (Vents)",
    "Hell": "地狱/铁梯下 (Hell)",
    "Tunnels": "B通道 (Tunnels)",
    "Toxic": "毒气室 (Toxic)",
    "RampRoom": "铁板 (Ramp)",
    "Roof": "屋顶 (Roof)",
    # Cache
    "Forklift": "叉车 (Forklift)",
    "Highway": "A高坡/高速 (Highway)",
    "MidGarage": "中路车库 (Garage)",
    "Boost": "双架位 (Boost)",
    "WhiteBox": "白箱 (White Box)",
    "Z": "Z字连接 (Z)",
    "Vent": "管道 (Vent)",
    "Checkers": "棋盘/红屋 (Checkers)",
    "Sunroom": "阳光房 (Sunroom)",
    "Tree": "树位/B小 (Tree)",
    "Dumpster": "垃圾箱 (Dumpster)",
    "Warehouse": "仓库 (Warehouse)",
    "Corner": "角落位 (Corner)",
    "TreeRoom": "树房/B小 (Tree Room)",
    "BHalls": "B大厅 (B Halls)",
    "AHalls": "A大厅 (A Halls)",
    "CTLane": "CT通道 (CT Lane)",
    "ForkLift": "叉车 (Forklift)",
    "Sandbags": "沙袋位 (Sandbags)",
    "Headshot": "爆头位 (Headshot)",
    "BackHall": "后厅 (Back Hall)",
    "ElectricalBox": "电箱 (Electrical)",
    "ABoost": "A点双架位 (A Boost)",
    "SunRoom": "阳光房 (Sunroom)",
    "Useless": "死角位 (Useless)",
    "OutsideA": "A外通道 (Outside A)",
    "OutsideB": "B外通道 (Outside B)",
    "AStairs": "A楼梯 (A Stairs)",
    "Cubby": "凹槽死点 (Cubby)",
    "Bear": "熊位/A近点 (Bear)",
    "Lockers": "储物柜/死点 (Lockers)",
    "TYard": "匪家广场 (T Yard)",
    "BusStop": "站台/中门外 (Bus Stop)",
    # Anubis / Inferno / Nuke extras
    "BackofB": "B后点 (Back of B)",
    "Fountain": "喷泉 (Fountain)",
    "Bricks": "砖墙/中路 (Bricks)",
    "CTSideUpper": "CT高台 (CT Upper)",
    "LowerMid": "中路下段 (Lower Mid)",
    "Admin": "控制室/办公区 (Admin)",
    "Vending": "自动售货机 (Vending)",
    "Observation": "观察室 (Observation)",
    "Crane": "吊车/高架 (Crane)",
    "HutRoof": "黄房顶 (Hut Roof)",
}

# Per-map override when the same CS2 callout name has a map-specific Chinese term
MAP_CALLOUT_ZH = {
    "de_ancient": {
        "House": "黑屋/B长屋 (House)",
        "Outside": "匪家A外 (A Outside)",
        "Ramp": "B坡 (B Ramp)",
        "Alley": "B小道 (Lane/Alley)",
    },
    "de_inferno": {
        "TRamp": "匪坡 (T Ramp)",
        "Apartments": "A二楼 (Apts)",
        "Ruins": "棺材/废墟 (Coffins/Ruins)",
    },
    "de_dust2": {
        "TRamp": "匪坡 (T Ramp)",
    },
    "de_anubis": {
        "OutsideLong": "A大门外 (Outside A)",
        "Palace": "神殿/B后 (Palace)",
        "PalaceInterior": "B后神殿 (Palace)",
        "Bridge": "中路桥 (Bridge)",
    },
    "de_nuke": {
        "Ramp": "铁板 (Ramp)",
    },
}

SPAWN_PLACES = {"CTSpawn", "TSpawn", ""}

MAP_LANE_RULES = {
    "de_mirage": {
        "A": {"BombsiteA", "PalaceInterior", "PalaceAlley", "TRamp", "Scaffolding", "Stairs", "Jungle", "TicketBooth"},
        "B": {"BombsiteB", "Apartments", "BackAlley", "House", "Truck", "Shop"},
        "Mid": {"TopofMid", "Middle", "Catwalk", "Connector", "SnipersNest", "Underpass", "Ladder", "SideAlley"},
    },
    "de_dust2": {
        "A": {"BombsiteA", "LongA", "LongDoors", "OutsideLong", "Pit", "ARamp", "ExtendedA", "ShortStairs", "UnderA", "Goose"},
        "B": {"BombsiteB", "BDoors", "Hole", "UpperTunnel", "TunnelStairs", "OutsideTunnel"},
        "Mid": {"Middle", "MidDoors", "TopofMid", "TopOfMid", "Suicide", "CTMid", "Catwalk", "LowerTunnel"},
    },
    "de_ancient": {
        "A": {"BombsiteA", "MainHall", "SideHall", "TunnelA", "Outside"},
        "B": {"BombsiteB", "Alley", "SideEntrance", "Ramp", "Ruins", "TSideLower"},
        "Mid": {"Middle", "Courtyard", "Water", "TopofMid"},
    },
    "de_inferno": {
        "A": {"BombsiteA", "Apartments", "Balcony", "Pit", "Graveyard", "Arch", "Library", "LongA", "ShortA", "Quad", "Boiler"},
        "B": {"BombsiteB", "Banana", "Logs", "Car", "Ruins", "Construction", "Garden"},
        "Mid": {"Middle", "SecondMid", "TopofMid", "Bridge", "TStairs", "Speedway"},
    },
    "de_anubis": {
        "A": {"BombsiteA", "ARamp", "Main", "AMain", "Walkway", "Boat", "Heaven"},
        "B": {"BombsiteB", "Ruins", "Palace", "Street", "Back", "BMain", "Connector"},
        "Mid": {"Middle", "Bridge", "Water", "Canal", "Alley", "Pillar"},
    },
    "de_nuke": {
        "A": {"BombsiteA", "Lobby", "Squeaky", "Hut", "Rafters", "Mini", "Heaven", "Roof"},
        "B": {"BombsiteB", "Ramp", "RampRoom", "Radio", "Trophy", "Control", "Decon", "Vents", "Tunnels", "Toxic", "Hell"},
        "Mid": {"Outside", "Yard", "Garage", "Secret", "Silo", "Red", "Catwalk"},
    },
    "de_cache": {
        "A": {"BombsiteA", "AMain", "Squeaky", "Forklift", "Quad", "Highway", "Truck"},
        "B": {"BombsiteB", "BMain", "Checkers", "Sunroom", "Heaven", "Tree"},
        "Mid": {"Middle", "MidGarage", "Boost", "WhiteBox", "Z", "Connector", "Vent"},
    },
}


def file_sha256_fast(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while True:
            chunk = f.read(1024 * 1024)
            if not chunk:
                break
            h.update(chunk)
    return h.hexdigest()[:16]


def world_to_uv(mp: str, x: float, y: float, z: float) -> tuple[int, int]:
    cfg = RADAR_CFG.get(mp)
    if not cfg:
        return 500, 500
    if "lower" in cfg and z < cfg["z_split"]:
        c = cfg["lower"]
    else:
        c = cfg
    u = ((x - c["pos_x"]) / c["scale"]) / 1024.0 * 1000.0
    v = ((c["pos_y"] - y) / c["scale"]) / 1024.0 * 1000.0
    return int(max(0, min(1000, round(u)))), int(max(0, min(1000, round(v))))


def clean_place(mp: str, raw_place: str, x: float, y: float, z: float) -> str:
    p = str(raw_place or "").strip()
    if p and p != "None" and p != "nan":
        return p
    # Geometric fallback when CS2 demo place string is empty
    if mp == "de_nuke":
        if z < -495.0:
            return "BombsiteB"
        return "Outside" if y < -1400 else "BombsiteA"
    return "Other"


def place_label(mp: str, p: str) -> str:
    if not p or p == "Other":
        return "其他区域"
    mp_ov = MAP_CALLOUT_ZH.get(mp)
    if mp_ov and p in mp_ov:
        return mp_ov[p]
    if p in CALLOUT_ZH:
        return CALLOUT_ZH[p]
    return p


def place_lane(mp: str, p: str) -> str:
    rules = MAP_LANE_RULES.get(mp, {})
    for lane in ("A", "B", "Mid"):
        if p in rules.get(lane, set()):
            return lane
    if p in SPAWN_PLACES:
        return "Spawn"
    return "Other"


def extract_demo_spatial(dem_path: str, dem_name: str, source_file: str) -> dict:
    """Extract compact spatial position grid, kill duels, and bomb plants from one CS2 demo."""
    t0 = time.time()
    parser = DemoParser(dem_path)
    hdr = parser.parse_header()
    mp = hdr.get("map_name", "unknown")

    re_ev = parser.parse_event("round_end", other=["total_rounds_played"])
    rfe_ev = parser.parse_event("round_freeze_end", other=["total_rounds_played"])

    re_df = re_ev.dropna(subset=["winner", "reason"]).copy()
    re_df = re_df[re_df["winner"].isin(["T", "CT"]) & (re_df["total_rounds_played"] > 0)].copy()
    re_df = (
        re_df.sort_values("tick")
        .drop_duplicates(subset=["total_rounds_played"], keep="last")
        .sort_values("total_rounds_played")
        .reset_index(drop=True)
    )
    fe_ticks = sorted(rfe_ev["tick"].astype(int).tolist()) if len(rfe_ev) else []

    rounds_meta = []
    prev_end = 0
    for _, row in re_df.iterrows():
        et = int(row["tick"])
        rnum = int(row["total_rounds_played"])
        cands = [t for t in fe_ticks if prev_end < t < et]
        fe = cands[-1] if cands else max(prev_end + 1, et - 64 * 60)
        rounds_meta.append({"round": rnum, "fe": fe, "et": et})
        prev_end = et

    deaths = parser.parse_event(
        "player_death",
        player=["team_num", "last_place_name", "X", "Y", "Z"],
    )
    plants_ev = parser.parse_event(
        "bomb_planted",
        player=["team_num", "last_place_name", "X", "Y", "Z"],
    )

    plant_tick_by_r = {}
    plants_out = []
    for rm in rounds_meta:
        pr = plants_ev[(plants_ev["tick"] >= rm["fe"]) & (plants_ev["tick"] <= rm["et"])] if len(plants_ev) else pd.DataFrame()
        if len(pr) > 0:
            row = pr.iloc[0]
            ptk = int(row["tick"])
            plant_tick_by_r[rm["round"]] = ptk
            px, py, pz = row.get("user_X"), row.get("user_Y"), row.get("user_Z")
            if pd.notna(px) and pd.notna(py) and pd.notna(pz):
                u, v = world_to_uv(mp, float(px), float(py), float(pz))
                pl_name = str(row.get("user_last_place_name") or "").strip()
                site_idx = 0 if "A" in pl_name else (1 if "B" in pl_name else (0 if (mp == "de_nuke" and float(pz) >= -495) else 1))
                psid = str(row.get("user_steamid") or "").strip()
                pnm = str(row.get("user_name") or "").strip()
                plants_out.append([u, v, site_idx, psid, pnm])

    # Sample alive player coordinates every 2.5s (160 ticks) from freeze_end + 3s to round_end
    sample_tick_meta = {}  # tick -> (round_num, phase)
    id_ticks = set()
    for rm in rounds_meta:
        fe, et, rnum = rm["fe"], rm["et"], rm["round"]
        ptk = plant_tick_by_r.get(rnum)
        id_tk = fe + 64
        if id_tk <= et:
            id_ticks.add(id_tk)
        tk = fe + 64 * 3
        while tk <= et:
            sec = (tk - fe) / 64.0
            if (ptk is not None and tk >= ptk) or sec >= 60.0:
                ph = 2
            elif sec < 25.0:
                ph = 0
            else:
                ph = 1
            sample_tick_meta[tk] = (rnum, ph)
            tk += 160  # every 2.5 seconds

    all_ticks = sorted(id_ticks | set(sample_tick_meta.keys()))
    props = ["X", "Y", "Z", "team_num", "team_clan_name", "last_place_name", "is_alive"]
    tdf = parser.parse_ticks(props, ticks=all_ticks) if all_ticks else pd.DataFrame()

    # Map player steamid -> name, clan, rounds played per side
    players_meta = {}  # sid -> {"name": ..., "clan": ..., "ct_r": set, "t_r": set}
    pos_bins = defaultdict(Counter)       # sid -> Counter[(ub, vb, side, phase)]
    place_counts = defaultdict(lambda: {"ct": Counter(), "t": Counter(), "ct_early": Counter(), "t_early": Counter()})

    if len(tdf) > 0:
        for _, pr in tdf.iterrows():
            tn = pr.get("team_num")
            if tn not in (2, 3) or not bool(pr.get("is_alive")):
                continue
            sid = str(pr.get("steamid") or "").strip()
            nm = str(pr.get("name") or "").strip()
            if not sid or sid == "0":
                sid = f"n_{nm}"
            clan = str(pr.get("team_clan_name") or "").strip()
            side = 1 if tn == 3 else 0
            tk = int(pr["tick"])

            pm = players_meta.get(sid)
            if pm is None:
                pm = {"name": nm, "clan": Counter(), "ct_r": set(), "t_r": set()}
                players_meta[sid] = pm
            if nm:
                pm["name"] = nm
            if clan:
                pm["clan"][clan] += 1

            meta_tk = sample_tick_meta.get(tk)
            if meta_tk is None:
                continue
            rnum, ph = meta_tk
            if side == 1:
                pm["ct_r"].add(rnum)
            else:
                pm["t_r"].add(rnum)

            x, y, z = pr.get("X"), pr.get("Y"), pr.get("Z")
            if pd.isna(x) or pd.isna(y) or pd.isna(z):
                continue
            fx, fy, fz = float(x), float(y), float(z)
            u, v = world_to_uv(mp, fx, fy, fz)
            ub = min(996, (u // GRID_STEP) * GRID_STEP + GRID_STEP // 2)
            vb = min(996, (v // GRID_STEP) * GRID_STEP + GRID_STEP // 2)
            pl = clean_place(mp, pr.get("last_place_name"), fx, fy, fz)
            pos_bins[sid][(ub, vb, side, ph, pl)] += 1

            sk = "ct" if side == 1 else "t"
            place_counts[sid][sk][pl] += 1
            if ph == 0:
                place_counts[sid][f"{sk}_early"][pl] += 1

    # Extract duels (kill events) per live round (flags bits: 0=open,1=hs,2=awp,3=smoke/wall/blind,4..5=phase 0/1/2)
    duels_out = []
    for rm in rounds_meta:
        fe, et, rnum = rm["fe"], rm["et"], rm["round"]
        ptk = plant_tick_by_r.get(rnum)
        kd = deaths[(deaths["tick"] >= fe) & (deaths["tick"] <= et)] if len(deaths) else pd.DataFrame()
        if len(kd) == 0:
            continue
        kd = kd.sort_values("tick")
        first_valid = True
        for _, row in kd.iterrows():
            atk_sid = str(row.get("attacker_steamid") or "").strip()
            vic_sid = str(row.get("user_steamid") or "").strip()
            atk_tn = row.get("attacker_team_num")
            vic_tn = row.get("user_team_num")
            if not atk_sid or atk_sid == "0" or atk_sid == vic_sid:
                continue
            if atk_tn not in (2, 3) or vic_tn not in (2, 3) or atk_tn == vic_tn:
                continue
            ax, ay, az = row.get("attacker_X"), row.get("attacker_Y"), row.get("attacker_Z")
            vx, vy, vz = row.get("user_X"), row.get("user_Y"), row.get("user_Z")
            if any(pd.isna(val) for val in (ax, ay, az, vx, vy, vz)):
                continue
            ku, kv = world_to_uv(mp, float(ax), float(ay), float(az))
            vu, vv = world_to_uv(mp, float(vx), float(vy), float(vz))
            k_side = 1 if int(atk_tn) == 3 else 0
            wpn = str(row.get("weapon") or "").lower()
            flags = 0
            if first_valid:
                flags |= 1
                first_valid = False
            if bool(row.get("headshot")):
                flags |= 2
            if wpn in ("awp", "ssg08", "scar20", "g3sg1"):
                flags |= 4
            if bool(row.get("thrusmoke")) or bool(row.get("attackerblind")) or int(row.get("penetrated") or 0) > 0:
                flags |= 8
            tk_k = int(row["tick"])
            sec_k = (tk_k - fe) / 64.0
            if (ptk is not None and tk_k >= ptk) or sec_k >= 60.0:
                d_ph = 2
            elif sec_k < 25.0:
                d_ph = 0
            else:
                d_ph = 1
            flags |= (d_ph << 4)
            k_pl = clean_place(mp, row.get("attacker_last_place_name"), float(ax), float(ay), float(az))
            v_pl = clean_place(mp, row.get("user_last_place_name"), float(vx), float(vy), float(vz))
            duels_out.append([ku, kv, vu, vv, k_side, atk_sid, vic_sid, flags, k_pl, v_pl])

    players_ser = {}
    for sid, pm in players_meta.items():
        clan = pm["clan"].most_common(1)[0][0] if pm["clan"] else ""
        bins_list = [[ub, vb, side, ph, cnt, pl] for (ub, vb, side, ph, pl), cnt in pos_bins[sid].items()]
        players_ser[sid] = {
            "name": pm["name"],
            "clan": clan,
            "ct_r": len(pm["ct_r"]),
            "t_r": len(pm["t_r"]),
            "bins": bins_list,
            "places": {
                "ct": dict(place_counts[sid]["ct"]),
                "t": dict(place_counts[sid]["t"]),
                "ct_early": dict(place_counts[sid]["ct_early"]),
                "t_early": dict(place_counts[sid]["t_early"]),
            },
        }

    return {
        "schema_ver": SPATIAL_SCHEMA_VER,
        "dem_name": dem_name,
        "source_file": source_file,
        "map": mp,
        "rounds": len(rounds_meta),
        "players": players_ser,
        "duels": duels_out,
        "plants": plants_out,
        "parse_sec": round(time.time() - t0, 2),
    }


def discover_spatial_items(demo_dir: str, cache_dir: str) -> list:
    items = []
    seen_keys = {}
    seen_dems = {}

    if os.path.isdir(demo_dir):
        for fn in sorted(os.listdir(demo_dir)):
            full = os.path.join(demo_dir, fn)
            if not os.path.isfile(full):
                continue
            low = fn.lower()
            if low.endswith(".zip"):
                try:
                    with zipfile.ZipFile(full, "r") as zf:
                        for zi in zf.infolist():
                            if not zi.filename.lower().endswith(".dem"):
                                continue
                            dem_base = os.path.basename(zi.filename)
                            key = f"{dem_base}_{zi.CRC:08x}_{zi.file_size}"
                            if key in seen_keys or dem_base in seen_dems:
                                continue
                            seen_keys[key] = fn
                            seen_dems[dem_base] = fn
                            items.append({
                                "cache_key": key,
                                "kind": "zip",
                                "source_path": full,
                                "source_file": fn,
                                "zip_member": zi.filename,
                                "dem_name": dem_base,
                            })
                except zipfile.BadZipFile:
                    continue
            elif low.endswith(".dem"):
                sha = file_sha256_fast(full)
                key = f"{fn}_{sha}"
                if key in seen_keys or fn in seen_dems:
                    continue
                seen_keys[key] = fn
                seen_dems[fn] = fn
                items.append({
                    "cache_key": key,
                    "kind": "dem",
                    "source_path": full,
                    "source_file": fn,
                    "zip_member": None,
                    "dem_name": fn,
                })

    # Merge Git-synced spatial cache JSONs from other PCs
    if os.path.isdir(cache_dir):
        for fn in sorted(os.listdir(cache_dir)):
            if not fn.lower().endswith(".json"):
                continue
            key = fn[:-5]
            if key in seen_keys:
                continue
            cpath = os.path.join(cache_dir, fn)
            try:
                with open(cpath, "r", encoding="utf-8") as f:
                    cached = json.load(f)
                if cached.get("schema_ver") != SPATIAL_SCHEMA_VER:
                    continue
                dem_base = str(cached.get("dem_name") or "").strip()
                if not dem_base or dem_base in seen_dems:
                    continue
                seen_keys[key] = f"cache_spatial/{fn}"
                seen_dems[dem_base] = f"cache_spatial/{fn}"
                items.append({
                    "cache_key": key,
                    "kind": "cache",
                    "source_path": cpath,
                    "source_file": cached.get("source_file", ""),
                    "zip_member": None,
                    "dem_name": dem_base,
                })
            except Exception:
                continue

    return items


def _spatial_job(item: dict, cache_dir: str) -> dict:
    if item["kind"] == "cache":
        with open(item["source_path"], "r", encoding="utf-8") as f:
            cached = json.load(f)
        cached["_tag"] = "GIT-CACHE"
        return cached

    cpath = os.path.join(cache_dir, f"{item['cache_key']}.json")
    if os.path.isfile(cpath):
        try:
            with open(cpath, "r", encoding="utf-8") as f:
                cached = json.load(f)
            if cached.get("schema_ver") == SPATIAL_SCHEMA_VER:
                cached["_tag"] = "CACHE"
                return cached
        except Exception:
            pass

    if item["kind"] == "zip":
        tmp_dir = tempfile.mkdtemp(prefix="meijor_sp_")
        try:
            with zipfile.ZipFile(item["source_path"], "r") as zf:
                extracted = zf.extract(item["zip_member"], tmp_dir)
            parsed = extract_demo_spatial(extracted, item["dem_name"], item["source_file"])
        finally:
            shutil.rmtree(tmp_dir, ignore_errors=True)
    else:
        parsed = extract_demo_spatial(item["source_path"], item["dem_name"], item["source_file"])

    os.makedirs(cache_dir, exist_ok=True)
    with open(cpath, "w", encoding="utf-8") as f:
        json.dump(parsed, f, ensure_ascii=False, separators=(",", ":"))
    parsed["_tag"] = f"PARSE {parsed['parse_sec']}s"
    return parsed


def infer_role_tag(mp: str, side: str, early_counter: Counter, all_counter: Counter) -> str:
    """Derive concise tactical role tag on this map for CT or T side."""
    src = Counter({k: v for k, v in early_counter.items() if k not in SPAWN_PLACES and k != "Other"})
    if sum(src.values()) < 5:
        src = Counter({k: v for k, v in all_counter.items() if k not in SPAWN_PLACES and k != "Other"})
    total = sum(src.values())
    if total <= 0:
        return "待积累样本"

    lane_cnt = Counter()
    for pl, cnt in src.items():
        ln = place_lane(mp, pl)
        if ln in ("A", "B", "Mid"):
            lane_cnt[ln] += cnt
    ltot = sum(lane_cnt.values()) or 1
    a_pct = lane_cnt["A"] / ltot * 100
    b_pct = lane_cnt["B"] / ltot * 100
    m_pct = lane_cnt["Mid"] / ltot * 100

    if side == "ct":
        if mp == "de_nuke" and m_pct >= 36:
            return "外场主防"
        if a_pct >= 52:
            return "A 区主守"
        if b_pct >= 52:
            return "B 区主守"
        if m_pct >= 42:
            return "中路/VIP 主控"
        if a_pct >= 35 and m_pct >= 28:
            return "A/中路协防"
        if b_pct >= 35 and m_pct >= 28:
            return "B/中路协防"
        return "灵活游走补防"
    else:
        if mp == "de_nuke" and m_pct >= 36:
            return "外场施压/K1"
        if a_pct >= 50:
            return "A 区主攻"
        if b_pct >= 50:
            return "B 区突破"
        if m_pct >= 40:
            return "中路控图/断后"
        if a_pct >= 35 and m_pct >= 25:
            return "A/中夹击"
        if b_pct >= 35 and m_pct >= 25:
            return "B/中夹击"
        return "多点默认转点"


def build_habit_summary(
    mp_zh: str,
    ct_tag: str,
    t_tag: str,
    ct_top: list,
    t_top: list,
    best_kz: tuple | None,
    risk_dz: tuple | None,
    open_k: int,
    open_d: int,
    open_z_lbl: str,
) -> str:
    parts = []
    if ct_top:
        ct_names = "、".join(z[0].split(" (")[0] for z in ct_top[:2])
        parts.append(f"CT 方定位「{ct_tag}」，开局高频落位 {ct_names}（占 {ct_top[0][1]}%）")
    if t_top:
        t_names = "、".join(z[0].split(" (")[0] for z in t_top[:2])
        parts.append(f"T 方侧重「{t_tag}」，常规推进/默认聚集于 {t_names}（占 {t_top[0][1]}%）")
    if best_kz and best_kz[1] >= 2:
        parts.append(f"最强火力点在 {best_kz[0].split(' (')[0]}（{best_kz[1]} 杀 {best_kz[2]} 死）")
    if risk_dz and risk_dz[2] >= 3 and (not best_kz or risk_dz[0] != best_kz[0]):
        parts.append(f"需警惕 {risk_dz[0].split(' (')[0]} 易遭反清（{risk_dz[2]} 死）")
    if open_k + open_d >= 3:
        wr = round(open_k / (open_k + open_d) * 100)
        z_hint = f"（多发于 {open_z_lbl.split(' (')[0]}）" if open_z_lbl else ""
        parts.append(f"首杀对枪 {open_k} 胜 {open_d} 负（胜率 {wr}%）{z_hint}")
    return "；".join(parts) + "。" if parts else f"已在 {mp_zh} 留下实战站位样本，可切换上方图层查看具体落点分布。"


def main():
    ap = argparse.ArgumentParser(description="Build 2D map heatmap & player habit JSONs for MJTV")
    ap.add_argument("--config", default=DEFAULT_CONFIG)
    ap.add_argument("--demo-dir", default=DEFAULT_DEMO_DIR)
    ap.add_argument("--cache-dir", default=DEFAULT_SPATIAL_CACHE)
    ap.add_argument("--web-data-dir", default=DEFAULT_WEB_DATA)
    ap.add_argument("--out-dir", default=DEFAULT_OUT_DIR)
    args = ap.parse_args()

    t_start = time.time()
    with open(args.config, "r", encoding="utf-8") as f:
        cfg = json.load(f)

    tourn = cfg["tournament"]
    map_labels = tourn.get("map_labels", {})
    map_labels_zh = tourn.get("map_labels_zh", {})
    teams_cfg = cfg["teams"]
    alias_to_id = {}
    for t in teams_cfg:
        alias_to_id[t["id"].lower()] = t["id"]
        alias_to_id[t["name"].lower()] = t["id"]
        for al in t.get("aliases", []):
            alias_to_id[al.lower()] = t["id"]

    # Load canonical player lookup from web/data/players.json if available
    canonical_players = {}  # pid -> {name, team_id, rating, avatar}
    players_json_path = os.path.join(args.web_data_dir, "players.json")
    if os.path.isfile(players_json_path):
        with open(players_json_path, "r", encoding="utf-8") as f:
            for p in json.load(f).get("players", []):
                canonical_players[p["id"]] = {
                    "name": p["name"],
                    "team_id": p["team_id"],
                    "rating": p.get("rating", 1.0),
                    "avatar": p.get("avatar", ""),
                }

    def resolve_tid(raw: str) -> str:
        low = (raw or "").strip().lower()
        if low in alias_to_id:
            return alias_to_id[low]
        for al, tid in alias_to_id.items():
            if al and (al in low or low in al):
                return tid
        return low or "unknown"

    def to_pid(sid: str, fallback_name: str = "") -> str:
        s = str(sid or "").strip()
        if s.startswith("s_") or s.startswith("n_"):
            return s
        return f"s_{s}" if s and s.isdigit() else f"n_{fallback_name}"

    items = discover_spatial_items(args.demo_dir, args.cache_dir)
    n_local = sum(1 for it in items if it["kind"] != "cache")
    n_git = sum(1 for it in items if it["kind"] == "cache")
    print(f"[HEATMAP] 发现 {len(items)} 场空间录像（本机 {n_local} + Git缓存 {n_git}），开始增量提取...")

    parsed_list = []
    if items:
        workers = min(6, max(1, len(items)))
        with ProcessPoolExecutor(max_workers=workers) as ex:
            futs = {ex.submit(_spatial_job, it, args.cache_dir): it for it in items}
            for fut in as_completed(futs):
                res = fut.result()
                tag = res.pop("_tag", "OK")
                if not tag.startswith("CACHE") and tag != "GIT-CACHE":
                    print(f"  [{tag}] {res['dem_name']} | {res['map']} | {res['rounds']}R | {len(res['duels'])} duels")
                parsed_list.append(res)

    by_map = defaultdict(list)
    for res in parsed_list:
        mp = res.get("map")
        if mp in RADAR_CFG:
            by_map[mp].append(res)

    os.makedirs(args.out_dir, exist_ok=True)
    index_maps = []
    player_maps_index = defaultdict(list)

    for mp in MAP_ORDER:
        demos = by_map.get(mp, [])
        if not demos:
            continue

        mp_name = map_labels.get(mp, mp)
        mp_zh = map_labels_zh.get(mp, mp_name)

        # Zone dictionary for this map
        zone_to_idx = {}
        zones_list = []

        def zidx(raw_place: str) -> int:
            lbl = place_label(mp, raw_place)
            if lbl not in zone_to_idx:
                zone_to_idx[lbl] = len(zones_list)
                zones_list.append(lbl)
            return zone_to_idx[lbl]

        # Aggregate per-player spatial bins, place counters, duels, and plants
        p_bins = defaultdict(Counter)
        p_ct_r = Counter()
        p_t_r = Counter()
        p_matches = Counter()
        p_places = defaultdict(lambda: {"ct": Counter(), "t": Counter(), "ct_early": Counter(), "t_early": Counter()})
        p_info = {}  # pid -> {name, tid}
        p_kz = defaultdict(Counter)
        p_dz = defaultdict(Counter)
        p_open_k = Counter()
        p_open_d = Counter()
        p_open_z = defaultdict(Counter)

        # Map-wide zone combat stats
        map_z_kills = Counter()
        map_z_ct_k = Counter()
        map_z_t_k = Counter()
        map_z_open = Counter()
        map_z_pres = Counter()

        raw_duels = []
        raw_plants = []
        total_rounds = 0

        for d in demos:
            total_rounds += int(d.get("rounds") or 0)
            sid_to_pid = {}
            for sid, pdata in d.get("players", {}).items():
                pid = to_pid(sid, pdata.get("name", ""))
                sid_to_pid[sid] = pid
                cp = canonical_players.get(pid)
                nm = cp["name"] if cp else (pdata.get("name") or pid)
                tid = cp["team_id"] if cp else resolve_tid(pdata.get("clan", ""))
                p_info[pid] = {"name": nm, "tid": tid}
                p_ct_r[pid] += int(pdata.get("ct_r") or 0)
                p_t_r[pid] += int(pdata.get("t_r") or 0)
                p_matches[pid] += 1
                for item_bin in pdata.get("bins", []):
                    ub, vb, side, ph, cnt = item_bin[:5]
                    b_pl = item_bin[5] if len(item_bin) > 5 else "Other"
                    p_bins[pid][(int(ub), int(vb), int(side), int(ph), zidx(b_pl))] += int(cnt)
                pls = pdata.get("places", {})
                for key in ("ct", "t", "ct_early", "t_early"):
                    for pl, cnt in (pls.get(key) or {}).items():
                        p_places[pid][key][pl] += int(cnt)
                        if key in ("ct", "t") and pl not in SPAWN_PLACES and pl != "Other":
                            map_z_pres[pl] += int(cnt)

            for du in d.get("duels", []):
                ku, kv, vu, vv, k_side, atk_sid, vic_sid, flags, k_pl, v_pl = du
                k_pid = sid_to_pid.get(atk_sid) or to_pid(atk_sid)
                v_pid = sid_to_pid.get(vic_sid) or to_pid(vic_sid)
                if k_pid not in p_info and k_pid in canonical_players:
                    p_info[k_pid] = {"name": canonical_players[k_pid]["name"], "tid": canonical_players[k_pid]["team_id"]}
                if v_pid not in p_info and v_pid in canonical_players:
                    p_info[v_pid] = {"name": canonical_players[v_pid]["name"], "tid": canonical_players[v_pid]["team_id"]}
                if k_pid not in p_info or v_pid not in p_info:
                    continue
                kz = zidx(k_pl)
                vz = zidx(v_pl)
                raw_duels.append((int(ku), int(kv), int(vu), int(vv), int(k_side), k_pid, v_pid, int(flags), kz, vz))

                p_kz[k_pid][k_pl] += 1
                p_dz[v_pid][v_pl] += 1
                if k_pl not in SPAWN_PLACES and k_pl != "Other":
                    map_z_kills[k_pl] += 1
                    if k_side == 1:
                        map_z_ct_k[k_pl] += 1
                    else:
                        map_z_t_k[k_pl] += 1
                    if flags & 1:
                        map_z_open[k_pl] += 1
                if flags & 1:
                    p_open_k[k_pid] += 1
                    p_open_d[v_pid] += 1
                    if k_pl not in SPAWN_PLACES and k_pl != "Other":
                        p_open_z[k_pid][k_pl] += 1
                    if v_pl not in SPAWN_PLACES and v_pl != "Other":
                        p_open_z[v_pid][v_pl] += 1

            for pl_ev in d.get("plants", []):
                u, v, site_idx, psid, pnm = pl_ev
                ppid = sid_to_pid.get(psid) or to_pid(psid, pnm)
                tid = p_info.get(ppid, {}).get("tid") or (canonical_players.get(ppid, {}).get("team_id", "unknown"))
                raw_plants.append((int(u), int(v), int(site_idx), ppid, tid))

        # Build compact indexed player table for this map
        pids_ordered = sorted(p_info.keys(), key=lambda x: (p_info[x]["tid"], p_info[x]["name"]))
        pid_to_idx = {pid: idx for idx, pid in enumerate(pids_ordered)}

        players_out = []
        for pid in pids_ordered:
            info = p_info[pid]
            pls = p_places[pid]

            def top_zones(early_c: Counter, all_c: Counter):
                use = Counter({k: v for k, v in early_c.items() if k not in SPAWN_PLACES and k != "Other"})
                if sum(use.values()) < 4:
                    use = Counter({k: v for k, v in all_c.items() if k not in SPAWN_PLACES and k != "Other"})
                tot = sum(use.values())
                if tot <= 0:
                    return []
                out = []
                for pl, cnt in use.most_common(5):
                    out.append([zidx(pl), round(cnt / tot * 100.0, 1), place_label(mp, pl)])
                return out

            ct_top_full = top_zones(pls["ct_early"], pls["ct"])
            t_top_full = top_zones(pls["t_early"], pls["t"])
            ct_tag = infer_role_tag(mp, "ct", pls["ct_early"], pls["ct"])
            t_tag = infer_role_tag(mp, "t", pls["t_early"], pls["t"])

            # Kill / death hotspots per zone
            all_combat_pl = set(p_kz[pid].keys()) | set(p_dz[pid].keys())
            combat_rows = []
            for pl in all_combat_pl:
                if pl in SPAWN_PLACES or pl == "Other":
                    continue
                k_c = p_kz[pid][pl]
                d_c = p_dz[pid][pl]
                combat_rows.append((place_label(mp, pl), k_c, d_c, zidx(pl)))
            combat_rows_k = sorted(combat_rows, key=lambda r: (r[1], r[1] - r[2]), reverse=True)
            combat_rows_d = sorted(combat_rows, key=lambda r: (r[2], r[2] - r[1]), reverse=True)
            best_kz = combat_rows_k[0] if combat_rows_k and combat_rows_k[0][1] > 0 else None
            risk_dz = combat_rows_d[0] if combat_rows_d and combat_rows_d[0][2] > 0 else None

            open_z_lbl = ""
            if p_open_z[pid]:
                open_z_lbl = place_label(mp, p_open_z[pid].most_common(1)[0][0])

            summary = build_habit_summary(
                mp_zh=mp_zh,
                ct_tag=ct_tag,
                t_tag=t_tag,
                ct_top=[(x[2], x[1]) for x in ct_top_full],
                t_top=[(x[2], x[1]) for x in t_top_full],
                best_kz=best_kz,
                risk_dz=risk_dz,
                open_k=p_open_k[pid],
                open_d=p_open_d[pid],
                open_z_lbl=open_z_lbl,
            )

            # Compact bins: [ub, vb, side, ph, count, z_idx]
            bins_compact = [[ub, vb, side, ph, cnt, bzi] for (ub, vb, side, ph, bzi), cnt in p_bins[pid].items()]
            kills_tot = sum(p_kz[pid].values())
            deaths_tot = sum(p_dz[pid].values())

            players_out.append({
                "id": pid,
                "name": info["name"],
                "tid": info["tid"],
                "m": p_matches[pid],
                "ct_r": p_ct_r[pid],
                "t_r": p_t_r[pid],
                "k": kills_tot,
                "d": deaths_tot,
                "ok": p_open_k[pid],
                "od": p_open_d[pid],
                "oz": open_z_lbl,
                "ct_tag": ct_tag,
                "t_tag": t_tag,
                "ct_z": [[x[0], x[1]] for x in ct_top_full],
                "t_z": [[x[0], x[1]] for x in t_top_full],
                "kz": [[r[3], r[1], r[2]] for r in sorted(combat_rows, key=lambda r: (r[1] + r[2], r[1]), reverse=True)[:6]],
                "sum": summary,
                "pos": bins_compact,
            })

            player_maps_index[pid].append({
                "map": mp,
                "map_name": mp_name,
                "map_name_zh": mp_zh,
                "matches": p_matches[pid],
                "rounds": p_ct_r[pid] + p_t_r[pid],
                "k": kills_tot,
                "d": deaths_tot,
                "ct_tag": ct_tag,
                "t_tag": t_tag,
            })

        duels_compact = [
            [ku, kv, vu, vv, ks, pid_to_idx[kp], pid_to_idx[vp], fl, kz, vz]
            for (ku, kv, vu, vv, ks, kp, vp, fl, kz, vz) in raw_duels
            if kp in pid_to_idx and vp in pid_to_idx
        ]
        plants_compact = [
            [u, v, si, pid_to_idx.get(ppid, -1), tid]
            for (u, v, si, ppid, tid) in raw_plants
        ]

        # Tournament-wide hotspots on this map
        tot_pres = sum(map_z_pres.values()) or 1
        tot_zk = sum(map_z_kills.values()) or 1
        hotspots = []
        for pl, kcnt in map_z_kills.most_common(10):
            ctk = map_z_ct_k[pl]
            tk = map_z_t_k[pl]
            hotspots.append({
                "z": zidx(pl),
                "kills": kcnt,
                "kill_share": round(kcnt / tot_zk * 100.0, 1),
                "ct_k": ctk,
                "t_k": tk,
                "ct_pct": round(ctk / kcnt * 100.0, 1) if kcnt else 50.0,
                "open_k": map_z_open[pl],
                "pres_pct": round(map_z_pres[pl] / tot_pres * 100.0, 1),
            })

        a_plants = sum(1 for p in plants_compact if p[2] == 0)
        b_plants = sum(1 for p in plants_compact if p[2] == 1)

        map_payload = {
            "map": mp,
            "map_name": mp_name,
            "map_name_zh": mp_zh,
            "radar": f"assets/radars/{mp}.jpg",
            "dual_level": mp == "de_nuke",
            "matches": len(demos),
            "rounds": total_rounds,
            "kills_total": len(duels_compact),
            "plants_total": len(plants_compact),
            "plants_a": a_plants,
            "plants_b": b_plants,
            "zones": zones_list,
            "hotspots": hotspots,
            "players": players_out,
            "duels": duels_compact,
            "plants": plants_compact,
        }

        out_path = os.path.join(args.out_dir, f"{mp}.json")
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(map_payload, f, ensure_ascii=False, separators=(",", ":"))
        kb = os.path.getsize(out_path) / 1024.0
        print(f"  [MAP] {mp:10s} -> {len(demos):2d} 图 / {total_rounds:3d}R / {len(duels_compact):4d} 击杀 / {len(plants_compact):3d} 下包 / {len(players_out):2d} 人 ({kb:.1f} KB)")

        index_maps.append({
            "map": mp,
            "map_name": mp_name,
            "map_name_zh": mp_zh,
            "radar": f"assets/radars/{mp}.jpg",
            "dual_level": mp == "de_nuke",
            "matches": len(demos),
            "rounds": total_rounds,
            "kills": len(duels_compact),
            "plants": len(plants_compact),
            "plants_a": a_plants,
            "plants_b": b_plants,
        })

    # Sort each player's maps by rounds desc
    for pid in player_maps_index:
        player_maps_index[pid].sort(key=lambda x: (x["rounds"], x["matches"]), reverse=True)

    index_payload = {
        "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "demos_count": len(parsed_list),
        "maps": index_maps,
        "player_maps": dict(player_maps_index),
    }
    idx_path = os.path.join(args.out_dir, "index.json")
    with open(idx_path, "w", encoding="utf-8") as f:
        json.dump(index_payload, f, ensure_ascii=False, separators=(",", ":"))

    print(
        f"[HEATMAP DONE] 已生成 {len(index_maps)} 张地图 2D 热力图数据 -> {args.out_dir}\n"
        f"  覆盖 {len(parsed_list)} 张录像 | {len(player_maps_index)} 位选手 | 耗时 {time.time() - t_start:.1f}s"
    )


if __name__ == "__main__":
    main()
