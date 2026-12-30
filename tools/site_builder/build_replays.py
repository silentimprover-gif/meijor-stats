#!/usr/bin/env python3
"""
build_replays.py — CS2 2D 回合动态回放增量解析生成器 (MJTV)
从 Demo (.zip/.dem) 提取每场每图逐回合 2D 战术回放数据 -> web/data/replays/<match_id>_m<map_no>.json + index.json

涵盖：
  - 4Hz 逐帧全员位置、朝向 (yaw)、HP、当前持枪、经济、护甲、钳子、C4、致盲/拆包/开镜状态与实时道具库存（前端 60fps 平滑插值）
  - 精确击杀事件（交火线 + 阵亡红叉 + 爆头/狙杀/穿烟/盲杀/穿墙标记）与开火闪光脉冲
  - 全部投掷物真实 3D 反弹飞行轨迹 + 爆开与消散时间戳（烟雾弹 / 手雷 / 闪光弹 / 诱饵弹 / 燃烧瓶）
  - 官方回合计时、下包/拆包/爆炸时间、C4 掉落与拾取
  - CT / T 战术暂停与技术暂停精确识别（含暂停方与持续时长）
  - de_nuke 上下层双平面图自动分流投影（z < -495.0 映射至 LOWER，z >= -495.0 映射至 UPPER）
"""
from __future__ import annotations

import argparse
import glob
import json
import math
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

from build_heatmaps import RADAR_CFG, MAP_ORDER, world_to_uv

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(BASE_DIR, "..", ".."))
DEFAULT_CONFIG = os.path.join(BASE_DIR, "config", "tournament.json")
DEFAULT_DEMO_DIR = os.path.join(PROJECT_ROOT, "demo", "妹2")
DEFAULT_WEB_DATA = os.path.join(PROJECT_ROOT, "web", "data")
DEFAULT_OUT_DIR = os.path.join(DEFAULT_WEB_DATA, "replays")

REPLAY_SCHEMA_VER = 2
TICK_RATE = 64.0
FRAME_STEP_TICKS = 20  # 0.3125s = 3.2 Hz (silky 60fps lerp on canvas, 3.5x smaller JSON)

SHORT_WEAPON = {
    "AK-47": "AK-47",
    "M4A1-S": "M4A1-S",
    "M4A4": "M4A4",
    "AWP": "AWP",
    "SSG 08": "SSG08",
    "Desert Eagle": "Deagle",
    "USP-S": "USP-S",
    "Glock-18": "Glock",
    "P250": "P250",
    "P2000": "P2000",
    "Tec-9": "Tec-9",
    "Five-SeveN": "5-7",
    "CZ75-Auto": "CZ75",
    "Dual Berettas": "Dualies",
    "R8 Revolver": "R8",
    "Galil AR": "Galil",
    "FAMAS": "FAMAS",
    "AUG": "AUG",
    "SG 553": "SG553",
    "MP9": "MP9",
    "MAC-10": "MAC-10",
    "MP7": "MP7",
    "MP5-SD": "MP5-SD",
    "UMP-45": "UMP-45",
    "P90": "P90",
    "PP-Bizon": "Bizon",
    "XM1014": "XM1014",
    "MAG-7": "MAG-7",
    "Nova": "Nova",
    "Sawed-Off": "Sawed-Off",
    "Negev": "Negev",
    "M249": "M249",
    "G3SG1": "G3SG1",
    "SCAR-20": "SCAR-20",
    "Zeus x27": "Zeus",
    "C4 Explosive": "C4",
    "High Explosive Grenade": "HE",
    "Smoke Grenade": "Smoke",
    "Flashbang": "Flash",
    "Molotov": "Molotov",
    "Incendiary Grenade": "Incendiary",
    "Decoy Grenade": "Decoy",
}

PRIMARY_SET = {
    "AK-47", "M4A1-S", "M4A4", "AWP", "SSG08", "Galil", "FAMAS", "AUG", "SG553",
    "MP9", "MAC-10", "MP7", "MP5-SD", "UMP-45", "P90", "Bizon",
    "XM1014", "MAG-7", "Nova", "Sawed-Off", "Negev", "M249", "G3SG1", "SCAR-20",
}
PISTOL_SET = {"Deagle", "USP-S", "Glock", "P250", "P2000", "Tec-9", "5-7", "CZ75", "Dualies", "R8"}

KILL_WPN_MAP = {
    "ak47": "AK-47", "m4a1_silencer": "M4A1-S", "m4a1": "M4A4", "awp": "AWP",
    "ssg08": "SSG08", "deagle": "Deagle", "usp_silencer": "USP-S", "glock": "Glock",
    "p250": "P250", "hkp2000": "P2000", "tec9": "Tec-9", "fiveseven": "5-7",
    "cz75a": "CZ75", "elite": "Dualies", "revolver": "R8", "galilar": "Galil",
    "famas": "FAMAS", "aug": "AUG", "sg556": "SG553", "mp9": "MP9",
    "mac10": "MAC-10", "mp7": "MP7", "mp5sd": "MP5-SD", "ump45": "UMP-45",
    "p90": "P90", "bizon": "Bizon", "xm1014": "XM1014", "mag7": "MAG-7",
    "nova": "Nova", "sawedoff": "Sawed-Off", "negev": "Negev", "m249": "M249",
    "g3sg1": "G3SG1", "scar20": "SCAR-20", "taser": "Zeus", "hegrenade": "HE",
    "inferno": "Molotov", "molotov": "Molotov", "incgrenade": "Incendiary",
    "flashbang": "Flash", "smokegrenade": "Smoke", "decoy": "Decoy", "knife": "Knife",
}

PROJ_TYPE_MAP = {
    "CSmokeGrenadeProjectile": "smoke",
    "CHEGrenadeProjectile": "he",
    "CFlashbangProjectile": "flash",
    "CMolotovProjectile": "molo",
    "CIncendiaryProjectile": "molo",
    "CDecoyProjectile": "decoy",
}


def norm_wpn(raw: str) -> str:
    if not raw:
        return ""
    s = str(raw).strip()
    if s in SHORT_WEAPON:
        return SHORT_WEAPON[s]
    low = s.lower().replace("weapon_", "")
    if "knife" in low or "bayonet" in low or "karambit" in low or "daggers" in low:
        return "Knife"
    if low in KILL_WPN_MAP:
        return KILL_WPN_MAP[low]
    return s


def parse_inventory_summary(inv) -> tuple[str, str, int, bool]:
    """Return (primary_wpn, pistol_wpn, util_mask, has_c4).
    util_mask bits: 1=smoke, 2=flash1, 4=flash2, 8=he, 16=molo/inc, 32=decoy
    """
    primary = ""
    pistol = ""
    um = 0
    has_c4 = False
    flashes = 0
    if isinstance(inv, (list, tuple, np.ndarray)):
        for raw in inv:
            s = str(raw or "").strip()
            if not s:
                continue
            low = s.lower()
            if "c4" in low:
                has_c4 = True
            elif "smoke" in low:
                um |= 1
            elif "flashbang" in low:
                flashes += 1
            elif "high explosive" in low or low == "hegrenade":
                um |= 8
            elif "molotov" in low or "incendiary" in low:
                um |= 16
            elif "decoy" in low:
                um |= 32
            else:
                w = norm_wpn(s)
                if w in PRIMARY_SET and not primary:
                    primary = w
                elif w in PISTOL_SET and not pistol:
                    pistol = w
    if flashes >= 1:
        um |= 2
    if flashes >= 2:
        um |= 4
    return primary, pistol, um, has_c4


def map_level(mp: str, z: float) -> int:
    if mp == "de_nuke":
        return 1 if z < -495.0 else 0
    return 0


def map_reason(raw_reason: str) -> str:
    r = str(raw_reason or "").lower()
    if "defus" in r:
        return "defuse"
    if "target_bombed" in r or "bombed" in r or "explod" in r:
        return "bomb"
    if "saved" in r or "time" in r:
        return "time"
    return "elim"


def to_pid(sid: str, fallback_name: str = "") -> str:
    s = str(sid or "").strip()
    if s.startswith("s_") or s.startswith("n_"):
        return s
    return f"s_{s}" if s and s.isdigit() else f"n_{fallback_name}"


def load_match_lookup(web_data_dir: str, cfg: dict) -> tuple[dict, dict, dict]:
    """Return (dem_to_meta, canonical_players, teams_by_id)."""
    teams_by_id = {}
    for t in cfg.get("teams", []):
        teams_by_id[t["id"]] = {
            "id": t["id"],
            "name": t["name"],
            "tag": t.get("tag") or t["id"].upper(),
            "color": t.get("color") or "#5ca6eb",
        }

    players_by_id = {}
    pj = os.path.join(web_data_dir, "players.json")
    if os.path.isfile(pj):
        with open(pj, "r", encoding="utf-8") as f:
            for p in json.load(f).get("players", []):
                players_by_id[p["id"]] = {
                    "id": p["id"],
                    "name": p["name"],
                    "team_id": p.get("team_id", ""),
                    "avatar": p.get("avatar", ""),
                }

    dem_to_meta = {}
    for mfp in sorted(glob.glob(os.path.join(web_data_dir, "matches", "m*.json"))):
        with open(mfp, "r", encoding="utf-8") as f:
            m = json.load(f)
        mid = m["id"]
        ta = m.get("team_a_id", "")
        tb = m.get("team_b_id", "")
        base_info = {
            "match_id": mid,
            "date": m.get("date", ""),
            "stage": m.get("stage", ""),
            "stage_label": m.get("stage_label", m.get("stage", "")),
            "bo": m.get("bo", "BO1"),
            "team_a_id": ta,
            "team_b_id": tb,
        }
        mds = m.get("maps_detail") or []
        if mds:
            for idx, md in enumerate(mds):
                dn = str(md.get("dem_name") or "").strip()
                if not dn:
                    continue
                dem_to_meta[dn] = {
                    **base_info,
                    "map_no": int(md.get("map_no") or (idx + 1)),
                    "maps_total": len(mds),
                    "score_a": int(md.get("score_a") or 0),
                    "score_b": int(md.get("score_b") or 0),
                }
        else:
            dn = str(m.get("dem_name") or "").strip()
            if dn:
                dem_to_meta[dn] = {
                    **base_info,
                    "map_no": 1,
                    "maps_total": 1,
                    "score_a": int(m.get("score_a") or 0),
                    "score_b": int(m.get("score_b") or 0),
                }

    return dem_to_meta, players_by_id, teams_by_id


def extract_replay_from_demo(
    dem_path: str,
    dem_name: str,
    meta: dict,
    players_by_id: dict,
    teams_by_id: dict,
    map_labels: dict,
    map_labels_zh: dict,
) -> dict:
    t0 = time.time()
    parser = DemoParser(dem_path)
    hdr = parser.parse_header()
    mp = hdr.get("map_name", "unknown")
    if mp not in RADAR_CFG:
        raise ValueError(f"Unsupported map: {mp}")

    # 1. Round boundaries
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
    for idx_r, row in re_df.iterrows():
        et = int(row["tick"])
        rnum = int(row["total_rounds_played"])
        cands = [t for t in fe_ticks if prev_end < t < et]
        fe = cands[-1] if cands else max(prev_end + 1, et - int(TICK_RATE * 60))
        rounds_meta.append({
            "idx": idx_r,
            "round": rnum,
            "prev_end": prev_end,
            "fe": fe,
            "et": et,
            "winner": str(row["winner"]),
            "reason": map_reason(row["reason"]),
        })
        prev_end = et

    if not rounds_meta:
        raise ValueError("No valid rounds found")

    # 2. Parse core events
    def safe_ev(name, **kwargs):
        try:
            df = parser.parse_event(name, **kwargs)
            return df if df is not None else pd.DataFrame()
        except Exception:
            return pd.DataFrame()

    deaths_df = safe_ev("player_death", player=["team_num", "X", "Y", "Z"])
    fire_df = safe_ev("weapon_fire", player=["team_num"])
    plants_df = safe_ev("bomb_planted", player=["X", "Y", "Z", "last_place_name"])
    defused_df = safe_ev("bomb_defused")
    exploded_df = safe_ev("bomb_exploded")
    bdrop_df = safe_ev("bomb_dropped", player=["X", "Y", "Z"])
    bpick_df = safe_ev("bomb_pickup")

    smoke_det_df = safe_ev("smokegrenade_detonate")
    smoke_exp_df = safe_ev("smokegrenade_expired")
    he_det_df = safe_ev("hegrenade_detonate")
    flash_det_df = safe_ev("flashbang_detonate")
    decoy_start_df = safe_ev("decoy_started")
    decoy_det_df = safe_ev("decoy_detonate")
    inf_start_df = safe_ev("inferno_startburn")
    inf_exp_df = safe_ev("inferno_expire")

    # 3. Parse grenade projectile trajectories (filter to *Projectile only)
    try:
        gdf = parser.parse_grenades()
        if gdf is not None and len(gdf):
            gdf = gdf[gdf["grenade_type"].isin(PROJ_TYPE_MAP.keys())].copy()
        else:
            gdf = pd.DataFrame()
    except Exception:
        gdf = pd.DataFrame()

    # 4. Build tick lists:
    #    a) Live playback ticks (every 16 ticks = 0.25s from fe to min(et + 192, next_fe - 16))
    #    b) Pre-round freeze probe ticks (every 128 ticks = 2.0s during prev_end..fe to detect exact CT/T/tech timeouts!)
    live_ticks_by_r = {}
    freeze_probe_ticks = set()
    all_live_ticks = set()

    for i, rm in enumerate(rounds_meta):
        fe, et, pe = rm["fe"], rm["et"], rm["prev_end"]
        next_fe = rounds_meta[i + 1]["fe"] if i + 1 < len(rounds_meta) else (et + int(TICK_RATE * 5))
        end_vis = min(et + int(TICK_RATE * 2.5), next_fe - 16)
        r_ticks = list(range(fe, max(fe + 1, end_vis + 1), FRAME_STEP_TICKS))
        if not r_ticks or r_ticks[-1] < et:
            r_ticks.append(et)
        live_ticks_by_r[rm["round"]] = r_ticks
        all_live_ticks.update(r_ticks)

        # Sample freeze gap if gap > 22s (or always 2 samples before fe)
        if i > 0 and (fe - pe) > int(TICK_RATE * 20):
            # Walk from pe + 7s to fe - 1s every 2s
            t_p = pe + int(TICK_RATE * 7)
            while t_p < fe - 32:
                freeze_probe_ticks.add(t_p)
                t_p += int(TICK_RATE * 2)
        if fe - 64 > pe:
            freeze_probe_ticks.add(fe - 64)

    # Query timeout gamerules on freeze probe ticks + sparse live ticks (every 3s for technical mid-round pauses)
    sparse_live = set()
    for rm in rounds_meta:
        tk = rm["fe"] + int(TICK_RATE * 3)
        while tk < rm["et"]:
            sparse_live.add(tk)
            tk += int(TICK_RATE * 3)

    timeout_ticks = sorted(freeze_probe_ticks | sparse_live)
    to_df = pd.DataFrame()
    if timeout_ticks:
        try:
            to_df = parser.parse_ticks(
                [
                    "is_ct_timeout",
                    "is_terrorist_timeout",
                    "is_technical_timeout",
                    "is_waiting_for_resume",
                    "ct_timeout_remaining",
                    "terrorist_timeout_remaining",
                ],
                ticks=timeout_ticks,
            )
            if len(to_df):
                to_df = to_df.drop_duplicates(subset=["tick"]).set_index("tick")
        except Exception:
            to_df = pd.DataFrame()

    # Query player state across all live ticks in ONE vectorized parse_ticks call
    p_props = [
        "X", "Y", "Z", "yaw", "health", "is_alive", "team_num",
        "balance", "current_equip_value", "armor_value", "has_helmet",
        "has_defuser", "active_weapon_name", "inventory",
        "flash_duration", "is_defusing", "is_scoped",
    ]
    tdf = parser.parse_ticks(p_props, ticks=sorted(all_live_ticks))

    # 5. Identify the 10 active playing players (strictly is_alive == True so coaches are NEVER included!)
    ta_id = meta["team_a_id"]
    tb_id = meta["team_b_id"]
    ta_info = teams_by_id.get(ta_id, {"id": ta_id, "name": ta_id or "Team A", "tag": (ta_id or "A").upper(), "color": "#5ca6eb"})
    tb_info = teams_by_id.get(tb_id, {"id": tb_id, "name": tb_id or "Team B", "tag": (tb_id or "B").upper(), "color": "#e2a442"})

    sid_stats = defaultdict(lambda: {"name": "", "r1_tn": 0, "cnt": 0})
    r1_fe = rounds_meta[0]["fe"]
    alive_df = tdf[tdf["team_num"].isin([2, 3]) & (tdf["is_alive"] == True)] if len(tdf) else pd.DataFrame()
    if len(alive_df):
        r1_rows = alive_df[alive_df["tick"] == r1_fe]
        for _, r in r1_rows.iterrows():
            sid = str(r.get("steamid") or "").strip()
            if not sid or sid == "0":
                continue
            sid_stats[sid]["name"] = str(r.get("name") or "").strip()
            sid_stats[sid]["r1_tn"] = int(r["team_num"])
        for sid, grp in alive_df.groupby("steamid"):
            s = str(sid or "").strip()
            if not s or s == "0":
                continue
            sid_stats[s]["cnt"] += len(grp)
            if not sid_stats[s]["name"]:
                sid_stats[s]["name"] = str(grp["name"].iloc[0] or "").strip()
            if sid_stats[s]["r1_tn"] == 0:
                sid_stats[s]["r1_tn"] = int(grp["team_num"].iloc[0])

    # Keep top 10 alive players (5 vs 5)
    top_sids = [s for s, _ in sorted(sid_stats.items(), key=lambda kv: -kv[1]["cnt"])[:10]]

    # Determine which side (team_num 3=CT or 2=T in R1) belongs to Team A vs Team B using canonical players_by_id
    votes_tn3_is_a = 0
    for s in top_sids:
        pid = to_pid(s, sid_stats[s]["name"])
        cp = players_by_id.get(pid)
        tn = sid_stats[s]["r1_tn"]
        if cp and tn in (2, 3):
            if cp["team_id"] == ta_id:
                votes_tn3_is_a += (1 if tn == 3 else -1)
            elif cp["team_id"] == tb_id:
                votes_tn3_is_a += (-1 if tn == 3 else 1)

    r1_ct_is_a = votes_tn3_is_a >= 0

    players_list = []
    sid_to_pidx = {}
    for s in top_sids:
        pid = to_pid(s, sid_stats[s]["name"])
        cp = players_by_id.get(pid)
        nm = cp["name"] if cp else (sid_stats[s]["name"] or pid)
        av = cp["avatar"] if cp else ""
        if cp and cp["team_id"] == ta_id:
            t_idx = 0
        elif cp and cp["team_id"] == tb_id:
            t_idx = 1
        else:
            tn = sid_stats[s]["r1_tn"]
            t_idx = (0 if r1_ct_is_a else 1) if tn == 3 else (1 if r1_ct_is_a else 0)
        players_list.append({"sid": s, "id": pid, "name": nm, "team": t_idx, "avatar": av})

    # Order Team A players first (0..4), Team B players second (5..9), sorted cleanly by name
    players_list.sort(key=lambda x: (x["team"], x["name"]))
    for idx, p in enumerate(players_list):
        sid_to_pidx[p["sid"]] = idx

    # Weapon dictionary (index 0 = "")
    wpn_to_idx = {"": 0}
    weapons_dict = [""]

    def widx(name: str) -> int:
        if not name:
            return 0
        if name not in wpn_to_idx:
            wpn_to_idx[name] = len(weapons_dict)
            weapons_dict.append(name)
        return wpn_to_idx[name]

    # Index tick DataFrame by tick for fast O(1) lookup per frame
    tdf_by_tick = {}
    if len(tdf):
        for tk, grp in tdf.groupby("tick", sort=False):
            tdf_by_tick[int(tk)] = grp

    # Split recycled Source 2 entity IDs whenever consecutive ticks jump by > 256 ticks (4s)
    proj_instances = []
    if len(gdf):
        for eid, grp in gdf.groupby("grenade_entity_id", sort=False):
            grp_s = grp.sort_values("tick")
            tks_all = grp_s["tick"].to_numpy(dtype=np.int64)
            splits = np.where(np.diff(tks_all) > 256)[0] + 1
            starts = np.concatenate(([0], splits))
            ends = np.concatenate((splits, [len(tks_all)]))
            types_arr = grp_s["grenade_type"].to_numpy()
            sids_arr = grp_s["steamid"].to_numpy()
            xs_all = grp_s["x"].to_numpy(dtype=np.float64)
            ys_all = grp_s["y"].to_numpy(dtype=np.float64)
            zs_all = grp_s["z"].to_numpy(dtype=np.float64)
            for s0, s1 in zip(starts, ends):
                gtype = PROJ_TYPE_MAP.get(str(types_arr[s0]))
                if not gtype:
                    continue
                proj_instances.append({
                    "eid": int(eid),
                    "type": gtype,
                    "sid": str(sids_arr[s0] or "").strip(),
                    "t_min": int(tks_all[s0]),
                    "t_max": int(tks_all[s1 - 1]),
                    "ticks": tks_all[s0:s1],
                    "xs": xs_all[s0:s1],
                    "ys": ys_all[s0:s1],
                    "zs": zs_all[s0:s1],
                })

    # 6. Build per-round structured replay timelines
    rounds_out = []
    score_a = 0
    score_b = 0

    for i_r, rm in enumerate(rounds_meta):
        rnum = rm["round"]
        fe, et, pe = rm["fe"], rm["et"], rm["prev_end"]
        r_ticks = live_ticks_by_r[rnum]
        end_vis = r_ticks[-1]

        # Determine which team (0=A, 1=B) is CT in this round using fe tick
        fe_grp = tdf_by_tick.get(fe)
        ct_votes_a = 0
        p_side_this_round = {}
        if fe_grp is not None:
            for _, row in fe_grp.iterrows():
                sid = str(row.get("steamid") or "").strip()
                if sid not in sid_to_pidx:
                    continue
                pi = sid_to_pidx[sid]
                tn = row.get("team_num")
                if tn in (2, 3):
                    s_flag = 1 if int(tn) == 3 else 0
                    p_side_this_round[pi] = s_flag
                    if players_list[pi]["team"] == 0:
                        ct_votes_a += (1 if s_flag == 1 else -1)
                    else:
                        ct_votes_a += (-1 if s_flag == 1 else 1)
        ct_team = 0 if ct_votes_a >= 0 else 1
        t_team = 1 - ct_team

        # Fill missing sides from ct_team
        for pi, p in enumerate(players_list):
            if pi not in p_side_this_round:
                p_side_this_round[pi] = 1 if p["team"] == ct_team else 0

        sc_ct_before = score_a if ct_team == 0 else score_b
        sc_t_before = score_b if ct_team == 0 else score_a

        if rm["winner"] == "CT":
            if ct_team == 0:
                score_a += 1
            else:
                score_b += 1
        else:
            if t_team == 0:
                score_a += 1
            else:
                score_b += 1

        sc_ct_after = score_a if ct_team == 0 else score_b
        sc_t_after = score_b if ct_team == 0 else score_a

        # Detect pre-round tactical / technical timeout
        pause_info = None
        fz_gap_s = round((fe - pe) / TICK_RATE, 1) if i_r > 0 else 15.0
        if i_r > 0 and len(to_df):
            sub_to = to_df[(to_df.index > pe) & (to_df.index < fe)]
            if len(sub_to):
                ct_to = bool(sub_to["is_ct_timeout"].any())
                t_to = bool(sub_to["is_terrorist_timeout"].any())
                tech_to = bool(sub_to["is_technical_timeout"].any())
                wait_to = bool(sub_to["is_waiting_for_resume"].any())
                if ct_to or t_to or tech_to or wait_to:
                    # Estimate exact pause duration
                    if ct_to:
                        p_kind = "ct"
                        caller_team = ta_info if ct_team == 0 else tb_info
                        p_dur = int(round(max(20.0, float(sub_to.loc[sub_to["is_ct_timeout"], "ct_timeout_remaining"].max()))))
                    elif t_to:
                        p_kind = "t"
                        caller_team = ta_info if t_team == 0 else tb_info
                        p_dur = int(round(max(20.0, float(sub_to.loc[sub_to["is_terrorist_timeout"], "terrorist_timeout_remaining"].max()))))
                    else:
                        p_kind = "tech"
                        caller_team = None
                        p_dur = int(max(15, round(fz_gap_s - 25.0)))
                    pause_info = {
                        "kind": p_kind,
                        "dur": p_dur,
                        "team": caller_team["name"] if caller_team else "裁判/服务器",
                    }
        # Fallback if huge freeze gap (> 38s, excluding normal halftime intermission ~80s)
        if pause_info is None and i_r > 0:
            is_half = (rnum == 13 or (rnum > 24 and (rnum - 25) % 3 == 0))
            if (not is_half and fz_gap_s >= 38.0) or (is_half and fz_gap_s >= 96.0):
                pause_info = {
                    "kind": "tech",
                    "dur": int(round(fz_gap_s - (80.0 if is_half else 25.0))),
                    "team": "战术/技术暂停",
                }

        # Check mid-round technical pauses (during live play)
        mid_pauses = []
        if len(to_df):
            sub_live_to = to_df[(to_df.index >= fe) & (to_df.index <= et)]
            if len(sub_live_to):
                p_rows = sub_live_to[sub_live_to["is_technical_timeout"] | sub_live_to["is_waiting_for_resume"]]
                if len(p_rows):
                    t_start_p = round((int(p_rows.index[0]) - fe) / TICK_RATE, 1)
                    t_dur_p = max(5, int(round((int(p_rows.index[-1]) - int(p_rows.index[0])) / TICK_RATE)))
                    mid_pauses.append({"t": t_start_p, "dur": t_dur_p, "kind": "tech"})

        # Initial player state at freeze_end
        p_start = []
        ct_eq_sum = 0
        t_eq_sum = 0
        ct_bal_sum = 0
        t_bal_sum = 0
        bomber_init = -1

        fe_map = {}
        if fe_grp is not None:
            for _, row in fe_grp.iterrows():
                sid = str(row.get("steamid") or "").strip()
                if sid in sid_to_pidx:
                    fe_map[sid_to_pidx[sid]] = row

        for pi in range(len(players_list)):
            sd = p_side_this_round[pi]
            row = fe_map.get(pi)
            if row is not None:
                bal = int(row.get("balance") or 0)
                eq = int(row.get("current_equip_value") or 0)
                arm = int(row.get("armor_value") or 0)
                hlm = 1 if bool(row.get("has_helmet")) else 0
                kit = 1 if bool(row.get("has_defuser")) else 0
                pri, pis, um, has_c4 = parse_inventory_summary(row.get("inventory"))
                if not pri and not pis:
                    act = norm_wpn(row.get("active_weapon_name"))
                    if act in PRIMARY_SET:
                        pri = act
                    elif act in PISTOL_SET:
                        pis = act
                if has_c4:
                    bomber_init = pi
            else:
                bal = eq = arm = hlm = kit = um = 0
                pri = pis = ""
            if sd == 1:
                ct_eq_sum += eq
                ct_bal_sum += bal
            else:
                t_eq_sum += eq
                t_bal_sum += bal
            p_start.append([pi, sd, bal, eq, arm, hlm, kit, widx(pri), widx(pis), um])

        # Build compact 3.2Hz position frames [u, v, yaw_half, hp] + change-only gear_ev [f_idx, pi, disp_wpn, act_wpn, fl, bal_q, arm, um]
        frames = []
        gear_ev = []
        last_gear = {}
        for f_idx, tk in enumerate(r_ticks):
            grp = tdf_by_tick.get(tk)
            row_by_pi = {}
            if grp is not None:
                for _, row in grp.iterrows():
                    sid = str(row.get("steamid") or "").strip()
                    if sid in sid_to_pidx:
                        row_by_pi[sid_to_pidx[sid]] = row
            f_players = []
            for pi in range(len(players_list)):
                row = row_by_pi.get(pi)
                if row is None or not bool(row.get("is_alive")):
                    f_players.append(0)
                    continue
                x, y, z = row.get("X"), row.get("Y"), row.get("Z")
                if pd.isna(x) or pd.isna(y) or pd.isna(z):
                    f_players.append(0)
                    continue
                fx, fy, fz = float(x), float(y), float(z)
                u, v = world_to_uv(mp, fx, fy, fz)
                yaw_h = int(round((float(row.get("yaw") or 0.0) % 360.0) / 2.0)) % 180
                hp = int(max(1, min(100, int(row.get("health") or 0))))
                pri, pis, um, has_c4 = parse_inventory_summary(row.get("inventory"))
                act = norm_wpn(row.get("active_weapon_name"))
                disp_wpn = pri if pri else (pis if pis else act)
                fl = 0
                if bool(row.get("is_scoped")):
                    fl |= 1
                if bool(row.get("is_defusing")):
                    fl |= 2
                if float(row.get("flash_duration") or 0.0) > 0.35:
                    fl |= 4
                if has_c4:
                    fl |= 8
                if bool(row.get("has_helmet")):
                    fl |= 16
                if bool(row.get("has_defuser")):
                    fl |= 32
                if map_level(mp, fz) == 1:
                    fl |= 64
                bal_q = int(round(float(row.get("balance") or 0) / 50.0))
                arm = int(row.get("armor_value") or 0)
                g_tuple = (widx(disp_wpn), widx(act), fl, bal_q, arm, um)
                if last_gear.get(pi) != g_tuple:
                    last_gear[pi] = g_tuple
                    gear_ev.append([f_idx, pi, g_tuple[0], g_tuple[1], g_tuple[2], g_tuple[3], g_tuple[4], g_tuple[5]])
                f_players.append([u, v, yaw_h, hp])
            frames.append(f_players)

        # Bomb plant / defuse / explode / drops
        plant_t = None
        plant_uv = None
        plant_site = None
        defuse_t = None
        explode_t = None
        if len(plants_df):
            pr = plants_df[(plants_df["tick"] >= fe) & (plants_df["tick"] <= end_vis)]
            if len(pr):
                prow = pr.iloc[0]
                plant_t = round((int(prow["tick"]) - fe) / TICK_RATE, 2)
                px, py, pz = prow.get("user_X"), prow.get("user_Y"), prow.get("user_Z")
                if pd.notna(px) and pd.notna(py) and pd.notna(pz):
                    pu, pv = world_to_uv(mp, float(px), float(py), float(pz))
                    plant_uv = [pu, pv, map_level(mp, float(pz))]
                pl_nm = str(prow.get("user_last_place_name") or "")
                plant_site = "A" if "A" in pl_nm else ("B" if "B" in pl_nm else ("A" if (mp == "de_nuke" and pd.notna(pz) and float(pz) >= -495.0) else "B"))
        if len(defused_df):
            dr = defused_df[(defused_df["tick"] >= fe) & (defused_df["tick"] <= end_vis)]
            if len(dr):
                defuse_t = round((int(dr.iloc[0]["tick"]) - fe) / TICK_RATE, 2)
        if len(exploded_df):
            er = exploded_df[(exploded_df["tick"] >= fe) & (exploded_df["tick"] <= end_vis)]
            if len(er):
                explode_t = round((int(er.iloc[0]["tick"]) - fe) / TICK_RATE, 2)

        c4_events = []
        if len(bdrop_df):
            bd = bdrop_df[(bdrop_df["tick"] >= fe) & (bdrop_df["tick"] <= end_vis)]
            for _, r in bd.iterrows():
                bx, by, bz = r.get("user_X"), r.get("user_Y"), r.get("user_Z")
                if pd.notna(bx) and pd.notna(by) and pd.notna(bz):
                    bu, bv = world_to_uv(mp, float(bx), float(by), float(bz))
                    c4_events.append([round((int(r["tick"]) - fe) / TICK_RATE, 2), 0, bu, bv, map_level(mp, float(bz))])
        if len(bpick_df):
            bp = bpick_df[(bpick_df["tick"] >= fe) & (bpick_df["tick"] <= end_vis)]
            for _, r in bp.iterrows():
                pi = sid_to_pidx.get(str(r.get("user_steamid") or "").strip(), -1)
                c4_events.append([round((int(r["tick"]) - fe) / TICK_RATE, 2), 1, pi])
        c4_events.sort(key=lambda x: x[0])

        # Kills (exact timestamp, killer->victim coordinates, weapon, flags)
        kills_out = []
        if len(deaths_df):
            kd = deaths_df[(deaths_df["tick"] >= fe) & (deaths_df["tick"] <= end_vis)].sort_values("tick")
            for _, row in kd.iterrows():
                a_sid = str(row.get("attacker_steamid") or "").strip()
                v_sid = str(row.get("user_steamid") or "").strip()
                ki = sid_to_pidx.get(a_sid, -1)
                vi = sid_to_pidx.get(v_sid, -1)
                if vi < 0:
                    continue
                ax, ay, az = row.get("attacker_X"), row.get("attacker_Y"), row.get("attacker_Z")
                vx, vy, vz = row.get("user_X"), row.get("user_Y"), row.get("user_Z")
                if any(pd.isna(val) for val in (vx, vy, vz)):
                    continue
                vu, vv = world_to_uv(mp, float(vx), float(vy), float(vz))
                vlv = map_level(mp, float(vz))
                if ki >= 0 and not any(pd.isna(val) for val in (ax, ay, az)):
                    ku, kv = world_to_uv(mp, float(ax), float(ay), float(az))
                    klv = map_level(mp, float(az))
                else:
                    ku, kv, klv = vu, vv, vlv
                wpn = norm_wpn(row.get("weapon"))
                kfl = 0
                if bool(row.get("headshot")):
                    kfl |= 1
                if int(row.get("penetrated") or 0) > 0:
                    kfl |= 2
                if bool(row.get("thrusmoke")):
                    kfl |= 4
                if bool(row.get("attackerblind")):
                    kfl |= 8
                if bool(row.get("noscope")):
                    kfl |= 16
                kt = round((int(row["tick"]) - fe) / TICK_RATE, 2)
                kills_out.append([kt, ku, kv, klv, vu, vv, vlv, ki, vi, widx(wpn), kfl])

        # Throttled gunfire pulses (for real-time muzzle flashes while shooting!)
        shots_out = []
        if len(fire_df):
            fd = fire_df[(fire_df["tick"] >= fe) & (fire_df["tick"] <= end_vis)].sort_values("tick")
            last_shot_t = {}
            for _, row in fd.iterrows():
                w_raw = str(row.get("weapon") or "").lower()
                if any(skip in w_raw for skip in ("knife", "grenade", "flash", "smoke", "molotov", "inc", "decoy", "c4", "bayonet", "karambit")):
                    continue
                pi = sid_to_pidx.get(str(row.get("user_steamid") or "").strip(), -1)
                if pi < 0:
                    continue
                st = round((int(row["tick"]) - fe) / TICK_RATE, 2)
                if st - last_shot_t.get(pi, -9.0) >= 0.22:
                    last_shot_t[pi] = st
                    shots_out.append([st, pi])

        # Grenades: combine real bouncing trajectories with detonation & expire events!
        def ev_in_round(df):
            if not len(df):
                return pd.DataFrame()
            return df[(df["tick"] >= fe - 16) & (df["tick"] <= end_vis + 64)]

        r_sm_det = ev_in_round(smoke_det_df)
        r_sm_exp = ev_in_round(smoke_exp_df)
        r_he_det = ev_in_round(he_det_df)
        r_fl_det = ev_in_round(flash_det_df)
        r_dc_st = ev_in_round(decoy_start_df)
        r_dc_dt = ev_in_round(decoy_det_df)
        r_inf_st = ev_in_round(inf_start_df)
        r_inf_ex = ev_in_round(inf_exp_df)

        # Build event lookup maps by entityid
        def build_eid_map(df):
            m = {}
            if len(df) and "entityid" in df.columns:
                for _, row in df.iterrows():
                    eid = int(row["entityid"])
                    m[eid] = {
                        "tick": int(row["tick"]),
                        "x": float(row.get("x", np.nan)),
                        "y": float(row.get("y", np.nan)),
                        "z": float(row.get("z", np.nan)),
                        "sid": str(row.get("user_steamid") or "").strip(),
                    }
            return m

        sm_det_map = build_eid_map(r_sm_det)
        sm_exp_map = build_eid_map(r_sm_exp)
        he_det_map = build_eid_map(r_he_det)
        fl_det_map = build_eid_map(r_fl_det)
        dc_st_map = build_eid_map(r_dc_st)
        dc_dt_map = build_eid_map(r_dc_dt)
        inf_st_list = list(build_eid_map(r_inf_st).values())
        inf_ex_map = build_eid_map(r_inf_ex)

        nades_out = []
        used_eids = set()

        # Match every projectile instance whose throw falls inside this round
        for prj in proj_instances:
            if prj["t_min"] < fe - 16 or prj["t_min"] > end_vis:
                continue
            eid = prj["eid"]
            gtype = prj["type"]
            tks = prj["ticks"]
            xs, ys, zs = prj["xs"], prj["ys"], prj["zs"]

            # Subsample trajectory every 8 ticks (0.125s) + start & end
            t0_s = round(max(0.0, (int(tks[0]) - fe) / TICK_RATE), 2)
            det_tk = int(tks[-1])
            det_x, det_y, det_z = float(xs[-1]), float(ys[-1]), float(zs[-1])
            exp_s = None

            if gtype == "smoke" and eid in sm_det_map:
                d = sm_det_map[eid]
                det_tk = d["tick"]
                if not math.isnan(d["x"]):
                    det_x, det_y, det_z = d["x"], d["y"], d["z"]
                exp_tk = sm_exp_map[eid]["tick"] if eid in sm_exp_map else det_tk + int(TICK_RATE * 18.0)
                exp_s = round((exp_tk - fe) / TICK_RATE, 2)
                used_eids.add(("smoke", eid))
            elif gtype == "he" and eid in he_det_map:
                d = he_det_map[eid]
                det_tk = d["tick"]
                if not math.isnan(d["x"]):
                    det_x, det_y, det_z = d["x"], d["y"], d["z"]
                exp_s = round((det_tk - fe) / TICK_RATE + 1.3, 2)
                used_eids.add(("he", eid))
            elif gtype == "flash" and eid in fl_det_map:
                d = fl_det_map[eid]
                det_tk = d["tick"]
                if not math.isnan(d["x"]):
                    det_x, det_y, det_z = d["x"], d["y"], d["z"]
                exp_s = round((det_tk - fe) / TICK_RATE + 1.1, 2)
                used_eids.add(("flash", eid))
            elif gtype == "decoy":
                if eid in dc_st_map:
                    d = dc_st_map[eid]
                    det_tk = d["tick"]
                    if not math.isnan(d["x"]):
                        det_x, det_y, det_z = d["x"], d["y"], d["z"]
                    used_eids.add(("decoy", eid))
                exp_tk = dc_dt_map[eid]["tick"] if eid in dc_dt_map else det_tk + int(TICK_RATE * 15.0)
                exp_s = round((exp_tk - fe) / TICK_RATE, 2)
            elif gtype == "molo":
                # Match nearest inferno_startburn within 1.5s & 220 units
                best_inf = None
                best_d = 1e9
                for inf in inf_st_list:
                    if abs(inf["tick"] - det_tk) <= int(TICK_RATE * 1.8) and not math.isnan(inf["x"]):
                        dd = math.hypot(inf["x"] - det_x, inf["y"] - det_y)
                        if dd < 240 and dd < best_d:
                            best_d = dd
                            best_inf = inf
                if best_inf is not None:
                    det_tk = best_inf["tick"]
                    det_x, det_y, det_z = best_inf["x"], best_inf["y"], best_inf["z"]
                exp_s = round((det_tk - fe) / TICK_RATE + 7.0, 2)

            t1_s = round(max(t0_s + 0.05, (det_tk - fe) / TICK_RATE), 2)
            if exp_s is None:
                default_durs = {"smoke": 18.0, "molo": 7.0, "decoy": 15.0, "he": 1.3, "flash": 1.1}
                exp_s = round(t1_s + default_durs.get(gtype, 1.5), 2)

            # Build compact flight path up to det_tk
            path = []
            last_ptk = -999999
            for k in range(len(tks)):
                tk_k = int(tks[k])
                if tk_k > det_tk:
                    break
                if k == 0 or tk_k - last_ptk >= 8:
                    u_k, v_k = world_to_uv(mp, float(xs[k]), float(ys[k]), float(zs[k]))
                    lv_k = map_level(mp, float(zs[k]))
                    t_k = round(max(0.0, (tk_k - fe) / TICK_RATE), 2)
                    if not path or path[-1][1] != u_k or path[-1][2] != v_k:
                        path.append([t_k, u_k, v_k, lv_k])
                    last_ptk = tk_k

            eu, ev = world_to_uv(mp, det_x, det_y, det_z)
            elv = map_level(mp, det_z)
            if not path or path[-1][1] != eu or path[-1][2] != ev:
                path.append([t1_s, eu, ev, elv])

            pi = sid_to_pidx.get(prj["sid"], -1)
            sd = p_side_this_round.get(pi, 1)
            nades_out.append({
                "tp": gtype,
                "p": pi,
                "sd": sd,
                "t0": t0_s,
                "t1": t1_s,
                "t2": exp_s,
                "path": path,
                "end": [eu, ev, elv],
            })

        # Fallback: add any detonation events missed by projectile tracking (e.g., instant bounce)
        for gtype, dmap, exp_map, def_dur in [
            ("smoke", sm_det_map, sm_exp_map, 18.0),
            ("he", he_det_map, {}, 1.3),
            ("flash", fl_det_map, {}, 1.1),
            ("decoy", dc_st_map, dc_dt_map, 15.0),
        ]:
            for eid, d in dmap.items():
                if (gtype, eid) in used_eids or math.isnan(d["x"]):
                    continue
                t1_s = round(max(0.0, (d["tick"] - fe) / TICK_RATE), 2)
                t0_s = round(max(0.0, t1_s - 0.9), 2)
                exp_s = round((exp_map[eid]["tick"] - fe) / TICK_RATE, 2) if eid in exp_map else round(t1_s + def_dur, 2)
                eu, ev = world_to_uv(mp, d["x"], d["y"], d["z"])
                elv = map_level(mp, d["z"])
                pi = sid_to_pidx.get(d["sid"], -1)
                nades_out.append({
                    "tp": gtype,
                    "p": pi,
                    "sd": p_side_this_round.get(pi, 1),
                    "t0": t0_s,
                    "t1": t1_s,
                    "t2": exp_s,
                    "path": [[t1_s, eu, ev, elv]],
                    "end": [eu, ev, elv],
                })

        nades_out.sort(key=lambda x: x["t0"])

        rounds_out.append({
            "r": rnum,
            "ct_team": ct_team,
            "sc": [sc_ct_before, sc_t_before],
            "sc_after": [sc_ct_after, sc_t_after],
            "win": rm["winner"],
            "reason": rm["reason"],
            "dur": round((et - fe) / TICK_RATE, 2),
            "vis_dur": round((end_vis - fe) / TICK_RATE, 2),
            "fz": fz_gap_s,
            "pause": pause_info,
            "mid_pauses": mid_pauses,
            "plant_t": plant_t,
            "plant_uv": plant_uv,
            "plant_site": plant_site,
            "defuse_t": defuse_t,
            "explode_t": explode_t,
            "bomber": bomber_init,
            "eq": [ct_eq_sum, t_eq_sum],
            "bal": [ct_bal_sum, t_bal_sum],
            "p_start": p_start,
            "frames": frames,
            "gear_ev": gear_ev,
            "kills": kills_out,
            "shots": shots_out,
            "nades": nades_out,
            "c4": c4_events,
        })

    return {
        "ver": REPLAY_SCHEMA_VER,
        "replay_id": f"{meta['match_id']}_m{meta['map_no']}",
        "match_id": meta["match_id"],
        "map_no": meta["map_no"],
        "maps_total": meta["maps_total"],
        "date": meta["date"],
        "stage": meta["stage"],
        "stage_label": meta["stage_label"],
        "bo": meta["bo"],
        "dem_name": dem_name,
        "map": mp,
        "map_name": map_labels.get(mp, mp),
        "map_name_zh": map_labels_zh.get(mp, mp),
        "radar": f"assets/radars/{mp}.jpg",
        "dual_level": mp == "de_nuke",
        "dt": FRAME_STEP_TICKS / TICK_RATE,
        "team_a": ta_info,
        "team_b": tb_info,
        "score_a": score_a,
        "score_b": score_b,
        "players": [{"id": p["id"], "name": p["name"], "team": p["team"], "avatar": p["avatar"]} for p in players_list],
        "weapons": weapons_dict,
        "rounds": rounds_out,
        "parse_sec": round(time.time() - t0, 2),
    }


def _worker_job(job: dict) -> dict:
    out_fp = job["out_fp"]
    if not job["force"] and os.path.isfile(out_fp):
        try:
            with open(out_fp, "r", encoding="utf-8") as f:
                ex = json.load(f)
            if ex.get("ver") == REPLAY_SCHEMA_VER and ex.get("dem_name") == job["dem_name"]:
                n_pauses = sum(1 for r in ex.get("rounds", []) if r.get("pause"))
                n_nades = sum(len(r.get("nades", [])) for r in ex.get("rounds", []))
                return {
                    "status": "CACHE",
                    "replay_id": ex["replay_id"],
                    "match_id": ex["match_id"],
                    "map_no": ex["map_no"],
                    "maps_total": ex.get("maps_total", 1),
                    "date": ex.get("date", ""),
                    "stage_label": ex.get("stage_label", ""),
                    "bo": ex.get("bo", "BO1"),
                    "map": ex["map"],
                    "map_name": ex["map_name"],
                    "map_name_zh": ex["map_name_zh"],
                    "radar": ex["radar"],
                    "team_a": ex["team_a"],
                    "team_b": ex["team_b"],
                    "score_a": ex["score_a"],
                    "score_b": ex["score_b"],
                    "rounds_count": len(ex.get("rounds", [])),
                    "pauses_count": n_pauses,
                    "nades_count": n_nades,
                    "size_kb": round(os.path.getsize(out_fp) / 1024.0, 1),
                }
        except Exception:
            pass

    td = None
    try:
        if job["kind"] == "zip":
            td = tempfile.mkdtemp(prefix="mj_rep_")
            with zipfile.ZipFile(job["source_path"], "r") as zf:
                dem_fp = zf.extract(job["zip_member"], td)
        else:
            dem_fp = job["source_path"]

        data = extract_replay_from_demo(
            dem_fp,
            job["dem_name"],
            job["meta"],
            job["players_by_id"],
            job["teams_by_id"],
            job["map_labels"],
            job["map_labels_zh"],
        )
    finally:
        if td:
            shutil.rmtree(td, ignore_errors=True)

    os.makedirs(os.path.dirname(out_fp), exist_ok=True)
    with open(out_fp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))

    n_pauses = sum(1 for r in data["rounds"] if r.get("pause"))
    n_nades = sum(len(r.get("nades", [])) for r in data["rounds"])
    return {
        "status": f"PARSE {data['parse_sec']}s",
        "replay_id": data["replay_id"],
        "match_id": data["match_id"],
        "map_no": data["map_no"],
        "maps_total": data["maps_total"],
        "date": data["date"],
        "stage_label": data["stage_label"],
        "bo": data["bo"],
        "map": data["map"],
        "map_name": data["map_name"],
        "map_name_zh": data["map_name_zh"],
        "radar": data["radar"],
        "team_a": data["team_a"],
        "team_b": data["team_b"],
        "score_a": data["score_a"],
        "score_b": data["score_b"],
        "rounds_count": len(data["rounds"]),
        "pauses_count": n_pauses,
        "nades_count": n_nades,
        "size_kb": round(os.path.getsize(out_fp) / 1024.0, 1),
    }


def main():
    ap = argparse.ArgumentParser(description="Build 2D animated match replays for MJTV")
    ap.add_argument("--config", default=DEFAULT_CONFIG)
    ap.add_argument("--demo-dir", default=DEFAULT_DEMO_DIR)
    ap.add_argument("--web-data-dir", default=DEFAULT_WEB_DATA)
    ap.add_argument("--out-dir", default=DEFAULT_OUT_DIR)
    ap.add_argument("--only", nargs="*", default=None, help="Optional filter replay IDs e.g. m39_m1 m40_m1")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--workers", type=int, default=4)
    args = ap.parse_args()

    t_start = time.time()
    with open(args.config, "r", encoding="utf-8") as f:
        cfg = json.load(f)
    tourn = cfg["tournament"]
    map_labels = tourn.get("map_labels", {})
    map_labels_zh = tourn.get("map_labels_zh", {})

    dem_to_meta, players_by_id, teams_by_id = load_match_lookup(args.web_data_dir, cfg)

    # Discover all local demo files and match to official match_id + map_no
    jobs = []
    seen_ids = set()
    if os.path.isdir(args.demo_dir):
        for fn in sorted(os.listdir(args.demo_dir)):
            full = os.path.join(args.demo_dir, fn)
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
                            meta = dem_to_meta.get(dem_base)
                            if not meta:
                                continue
                            rid = f"{meta['match_id']}_m{meta['map_no']}"
                            if rid in seen_ids:
                                continue
                            if args.only and rid not in args.only:
                                continue
                            seen_ids.add(rid)
                            jobs.append({
                                "kind": "zip",
                                "source_path": full,
                                "zip_member": zi.filename,
                                "dem_name": dem_base,
                                "meta": meta,
                                "out_fp": os.path.join(args.out_dir, f"{rid}.json"),
                                "players_by_id": players_by_id,
                                "teams_by_id": teams_by_id,
                                "map_labels": map_labels,
                                "map_labels_zh": map_labels_zh,
                                "force": args.force,
                            })
                except zipfile.BadZipFile:
                    continue
            elif low.endswith(".dem"):
                meta = dem_to_meta.get(fn)
                if not meta:
                    continue
                rid = f"{meta['match_id']}_m{meta['map_no']}"
                if rid in seen_ids:
                    continue
                if args.only and rid not in args.only:
                    continue
                seen_ids.add(rid)
                jobs.append({
                    "kind": "dem",
                    "source_path": full,
                    "zip_member": None,
                    "dem_name": fn,
                    "meta": meta,
                    "out_fp": os.path.join(args.out_dir, f"{rid}.json"),
                    "players_by_id": players_by_id,
                    "teams_by_id": teams_by_id,
                    "map_labels": map_labels,
                    "map_labels_zh": map_labels_zh,
                    "force": args.force,
                })

    print(f"[REPLAY] 匹配到 {len(jobs)} 张可解析 2D 动态回放地图，开始增量构建...")
    entries = []
    if jobs:
        workers = min(args.workers, max(1, len(jobs)))
        with ProcessPoolExecutor(max_workers=workers) as ex:
            futs = {ex.submit(_worker_job, j): j for j in jobs}
            for fut in as_completed(futs):
                res = fut.result()
                st = res.pop("status", "OK")
                print(
                    f"  [{st:11s}] {res['replay_id']:8s} | {res['map']:10s} | "
                    f"{res['team_a']['name']} {res['score_a']}:{res['score_b']} {res['team_b']['name']} | "
                    f"{res['rounds_count']:2d}R | 暂停 {res['pauses_count']} | 道具 {res['nades_count']:3d} | {res['size_kb']:6.1f} KB"
                )
                entries.append(res)

    # Also include any already-existing replay JSONs in out_dir (for --only runs or multi-PC merges)
    if args.only and os.path.isdir(args.out_dir):
        known = {e["replay_id"] for e in entries}
        for fp in sorted(glob.glob(os.path.join(args.out_dir, "m*_m*.json"))):
            try:
                with open(fp, "r", encoding="utf-8") as f:
                    ex = json.load(f)
                rid = ex.get("replay_id")
                if rid and rid not in known:
                    entries.append({
                        "replay_id": rid,
                        "match_id": ex["match_id"],
                        "map_no": ex["map_no"],
                        "maps_total": ex.get("maps_total", 1),
                        "date": ex.get("date", ""),
                        "stage_label": ex.get("stage_label", ""),
                        "bo": ex.get("bo", "BO1"),
                        "map": ex["map"],
                        "map_name": ex["map_name"],
                        "map_name_zh": ex["map_name_zh"],
                        "radar": ex["radar"],
                        "team_a": ex["team_a"],
                        "team_b": ex["team_b"],
                        "score_a": ex["score_a"],
                        "score_b": ex["score_b"],
                        "rounds_count": len(ex.get("rounds", [])),
                        "pauses_count": sum(1 for r in ex.get("rounds", []) if r.get("pause")),
                        "nades_count": sum(len(r.get("nades", [])) for r in ex.get("rounds", [])),
                        "size_kb": round(os.path.getsize(fp) / 1024.0, 1),
                    })
            except Exception:
                continue

    # Sort newest matches first (m40 -> m01), map_no ascending
    def sort_key(e):
        num = int(e["match_id"][1:]) if e["match_id"].startswith("m") and e["match_id"][1:].isdigit() else 0
        return (-num, e["map_no"])

    entries.sort(key=sort_key)
    by_match = defaultdict(list)
    for e in entries:
        by_match[e["match_id"]].append({
            "replay_id": e["replay_id"],
            "map_no": e["map_no"],
            "map": e["map"],
            "map_name": e["map_name"],
            "map_name_zh": e["map_name_zh"],
            "score_a": e["score_a"],
            "score_b": e["score_b"],
            "rounds_count": e["rounds_count"],
            "pauses_count": e["pauses_count"],
            "nades_count": e["nades_count"],
        })

    os.makedirs(args.out_dir, exist_ok=True)
    index_obj = {
        "ver": REPLAY_SCHEMA_VER,
        "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "replays_count": len(entries),
        "total_size_mb": round(sum(e["size_kb"] for e in entries) / 1024.0, 2),
        "replays": entries,
        "by_match": dict(by_match),
    }
    with open(os.path.join(args.out_dir, "index.json"), "w", encoding="utf-8") as f:
        json.dump(index_obj, f, ensure_ascii=False, separators=(",", ":"))

    print(
        f"[REPLAY DONE] 共 {len(entries)} 张 2D 动态回放 -> {args.out_dir} | "
        f"总计 {index_obj['total_size_mb']} MB | 耗时 {time.time() - t_start:.1f}s"
    )


if __name__ == "__main__":
    main()
