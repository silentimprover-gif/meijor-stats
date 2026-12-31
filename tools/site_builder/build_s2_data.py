#!/usr/bin/env python3
"""
build_s2_data.py — 将「CS2 妹力对决 S2 (2026-06)」数据转换为妹JOR 数据台标准 JSON，
并自动生成「2026 全年汇总 (S2+S3)」与多赛季清单 web/data/seasons.json。
"""
from __future__ import annotations

import datetime
import json
import math
import os
from collections import Counter, defaultdict

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
RAW_S2_PATH = os.path.join(SCRIPT_DIR, "external", "5eplay_s2_raw.json")
WEB_DATA_DIR = os.path.join(REPO_ROOT, "web", "data")
SILHOUETTE_ASSET = "assets/avatars/silhouette_female.jpg"

# Verified S2 -> S3 player identity mapping (for local Steam avatar reuse & 2026 combined career stats)
S2_TO_S3_NAME = {
    "瓜妹": "瓜妹",
    "kumo": "帕姆kumo",
    "BBT": "BbT",
    "森宝": "森宝sen",
    "童夕": "童夕",
    "活力小秋": "活力小秋",
    "斋藤飛鸟子": "飛鸟大人666♥",
    "希文": "希文",
    "栖月": "栖月",
    "万万": "万万",
    "零斯几": "零斯几",
    "好运": "好运",
    "蓝色短裙": "蓝色短裙",
    "张乐欣": "张乐欣",
    "AKA小青青": "AKA小青青",
    "bula": "bula",
    "洛宝": "洛宝",
    "柔妹": "柔妹儿QAQ",
    "Tulip": "Tulip",
    "慌慌": "慌慌",
    "立花花": "立花花",
    "朵拉": "朵拉",
    "竹宝": "竹宝",
    "滋滋": "滋滋",
    "小笨蛋": "小笨蛋",
    "毛毛菜": "毛毛菜",
    "三吃": "吃吃",
    "小鱼籽": "小鱼",
    "爆米花": "爆米花Rice",
    "绵绵": "绵小绵",
    "溺水小龟": "小龟",
}

S2_TEAM_META = {
    "cg_tm_manual_242": {"id": "s2_didi", "slot": "A1", "group": "A", "tag": "DIDI", "color": "#f59e0b", "captain": "diyy", "coach": "diyy", "final_rank": "1", "event_rank": 1, "prize": 40000},
    "cg_tm_manual_248": {"id": "s2_nhmjc", "slot": "B1", "group": "B", "tag": "NHMJ", "color": "#38bdf8", "captain": "FG", "coach": "FG", "final_rank": "2", "event_rank": 2, "prize": 30000},
    "cg_tm_manual_241": {"id": "s2_hssg", "slot": "B2", "group": "B", "tag": "HSSG", "color": "#22c55e", "captain": "DGQ", "coach": "DGQ", "final_rank": "3", "event_rank": 3, "prize": 20000},
    "cg_tm_manual_244": {"id": "s2_mmd", "slot": "B3", "group": "B", "tag": "MMD", "color": "#f472b6", "captain": "Mr.Mao", "coach": "Mr.Mao", "final_rank": "4", "event_rank": 4, "prize": 10000},
    "cg_tm_manual_247": {"id": "s2_wyyj", "slot": "A2", "group": "A", "tag": "WYYJ", "color": "#a855f7", "captain": "师维", "coach": "师维", "final_rank": "5-6", "event_rank": 5, "prize": 0},
    "cg_tm_manual_243": {"id": "s2_nhmz", "slot": "A3", "group": "A", "tag": "NHMZ", "color": "#f97316", "captain": "QUQU", "coach": "QUQU", "final_rank": "5-6", "event_rank": 6, "prize": 0},
    "cg_tm_manual_245": {"id": "s2_bfp", "slot": "B4", "group": "B", "tag": "BFP", "color": "#2dd4bf", "captain": "exp", "coach": "exp", "final_rank": "7-8", "event_rank": 7, "prize": 0},
    "cg_tm_manual_246": {"id": "s2_xfjb", "slot": "A4", "group": "A", "tag": "XFJB", "color": "#ef4444", "captain": "XF", "coach": "XF", "final_rank": "7-8", "event_rank": 8, "prize": 0},
}

MAP_NAME_TO_CODE = {
    "Ancient": ("de_ancient", "Ancient", "远古遗迹"),
    "Mirage": ("de_mirage", "Mirage", "荒漠迷城"),
    "Inferno": ("de_inferno", "Inferno", "炼狱小镇"),
    "Dust2": ("de_dust2", "Dust II", "炙热沙城 II"),
    "Dust II": ("de_dust2", "Dust II", "炙热沙城 II"),
    "Nuke": ("de_nuke", "Nuke", "核子危机"),
    "Anubis": ("de_anubis", "Anubis", "阿努比斯"),
    "Overpass": ("de_overpass", "Overpass", "死亡游乐园"),
    "Train": ("de_train", "Train", "列车停放站"),
    "Vertigo": ("de_vertigo", "Vertigo", "陨命大厦"),
    "Cache": ("de_cache", "Cache", "死城之谜"),
}

WIN_CODE_TO_REASON = {
    1: "bomb_defused",
    2: "ct_killed",
    3: "bomb_exploded",
    4: "t_killed",
    5: "time_expired",
}


def pf(v, default=0.0) -> float:
    if v is None or v == "":
        return float(default)
    s = str(v).strip().replace("%", "").replace("+", "")
    try:
        return float(s)
    except ValueError:
        return float(default)


def pi(v, default=0) -> int:
    return int(round(pf(v, default)))


def pct(num: float, den: float) -> float:
    return round((num / den) * 100.0, 1) if den > 0 else 0.0


def map_info(raw_name: str) -> tuple[str, str, str]:
    nm = str(raw_name or "").strip()
    if nm in MAP_NAME_TO_CODE:
        return MAP_NAME_TO_CODE[nm]
    low = nm.lower()
    for k, v in MAP_NAME_TO_CODE.items():
        if k.lower() == low:
            return v
    return (f"de_{low or 'unknown'}", nm or "Unknown", nm or "未知")


def empty_tactics() -> dict:
    return {
        "t_r": 0, "t_w": 0, "ct_r": 0, "ct_w": 0,
        "pistol_r": 0, "pistol_w": 0,
        "t_def_r": 0, "t_def_w": 0, "t_set_r": 0, "t_set_w": 0, "t_frc_r": 0, "t_frc_w": 0,
        "ct_def_r": 0, "ct_def_w": 0, "ct_set_r": 0, "ct_set_w": 0, "ct_frc_r": 0, "ct_frc_w": 0,
        "plant_a": 0, "plant_a_w": 0, "plant_b": 0, "plant_b_w": 0,
        "retake_att": 0, "retake_w": 0, "t_ud": 0, "ct_ud": 0,
        "flashes": 0, "smokes": 0, "mollies": 0,
    }


def make_radar_6(rating: float, adr: float, kast: float, kpr: float, dpr: float, swing: float) -> dict:
    clamp = lambda x: max(18, min(98, int(round(x))))
    firepower = clamp((adr - 45) / 68 * 80 + 18)
    opening = clamp((kpr - 0.35) / 0.65 * 78 + 20)
    clutch = clamp((swing + 5.0) / 11.0 * 75 + 20)
    trade = clamp((kast - 52) / 34 * 78 + 18)
    utility = clamp(48 + (kast - 70) * 1.1)
    survival = clamp((1.0 - dpr) / 0.55 * 78 + 18)
    return {
        "firepower": firepower,
        "opening": opening,
        "clutch": clutch,
        "trade": trade,
        "utility": utility,
        "survival": survival,
    }


def parse_bout_rounds(b: dict, ta_id: str, tb_id: str) -> tuple[list[dict], dict, dict]:
    """Reconstruct round-by-round timeline and T/CT half stats from 5EPlay fh_data / sh_data / ot_data."""
    s1 = b.get("t1_stats") or {}
    s2 = b.get("t2_stats") or {}
    fh1 = s1.get("fh_data") or []
    fh2 = s2.get("fh_data") or []
    sh1 = s1.get("sh_data") or []
    sh2 = s2.get("sh_data") or []
    ot1 = s1.get("ot_data") or []
    ot2 = s2.get("ot_data") or []

    fh_role1 = (s1.get("fh_role") or "CT").upper()
    sh_role1 = (s1.get("sh_role") or ("T" if fh_role1 == "CT" else "CT")).upper()

    rounds = []
    tact = {ta_id: empty_tactics(), tb_id: empty_tactics()}
    half_scores = {}

    def process_seg(arr1, arr2, half_idx: int, r1_side: str, start_r: int):
        n = max(len(arr1), len(arr2))
        if n == 0:
            return start_r
        ha_w, hb_w = 0, 0
        for i in range(n):
            rnum = start_r + i
            c1 = int(arr1[i]) if i < len(arr1) else 0
            c2 = int(arr2[i]) if i < len(arr2) else 0
            # In OT (half 3), sides swap every 3 rounds
            if half_idx == 3:
                block = (i // 3) % 2
                side_a = r1_side if block == 0 else ("T" if r1_side == "CT" else "CT")
            else:
                side_a = r1_side
            side_b = "T" if side_a == "CT" else "CT"
            t_tid = ta_id if side_a == "T" else tb_id
            ct_tid = tb_id if side_a == "T" else ta_id

            if c1 > 0:
                w_tid, w_side, code = ta_id, side_a, c1
                ha_w += 1
            elif c2 > 0:
                w_tid, w_side, code = tb_id, side_b, c2
                hb_w += 1
            else:
                continue

            reason = WIN_CODE_TO_REASON.get(code, "ct_killed" if w_side == "T" else "t_killed")
            t_won = (w_side == "T")
            is_pistol = rnum in (1, 13)

            tact[t_tid]["t_r"] += 1
            tact[ct_tid]["ct_r"] += 1
            if t_won:
                tact[t_tid]["t_w"] += 1
            else:
                tact[ct_tid]["ct_w"] += 1
            if is_pistol:
                tact[t_tid]["pistol_r"] += 1
                tact[ct_tid]["pistol_r"] += 1
                if t_won:
                    tact[t_tid]["pistol_w"] += 1
                else:
                    tact[ct_tid]["pistol_w"] += 1
            if reason in ("bomb_exploded", "bomb_defused"):
                tact[t_tid]["plant_a"] += 1
                tact[ct_tid]["retake_att"] += 1
                if reason == "bomb_exploded":
                    tact[t_tid]["plant_a_w"] += 1
                else:
                    tact[ct_tid]["retake_w"] += 1

            rounds.append({
                "round": rnum,
                "half": half_idx,
                "t_team_id": t_tid,
                "ct_team_id": ct_tid,
                "winner_side": w_side,
                "winner_team_id": w_tid,
                "reason": reason,
                "duration_sec": 0,
                "t_buy": "—",
                "t_tier": "Pistol" if is_pistol else "FullBuy",
                "t_equip": 0,
                "ct_buy": "—",
                "ct_tier": "Pistol" if is_pistol else "FullBuy",
                "ct_equip": 0,
                "t_bucket": "Pistol" if is_pistol else "Default",
                "t_sub": "手枪局" if is_pistol else "5EPlay 公开回合记录",
                "t_form": "—",
                "ct_bucket": "Pistol" if is_pistol else "Default",
                "ct_sub": "手枪局" if is_pistol else "5EPlay 公开回合记录",
                "ct_setup": "—",
                "plant_site": "A" if reason in ("bomb_exploded", "bomb_defused") else None,
                "plant_sec": None,
                "t_ud": 0,
                "ct_ud": 0,
                "opening_kill": None,
                "clutch_win": None,
                "multi_kills": [],
            })
        half_scores[str(half_idx)] = {"a": ha_w, "b": hb_w}
        return start_r + n

    nxt = process_seg(fh1, fh2, 1, fh_role1, 1)
    nxt = process_seg(sh1, sh2, 2, sh_role1, nxt)
    process_seg(ot1, ot2, 3, sh_role1, nxt)

    if not half_scores:
        half_scores["1"] = {"a": pi(s1.get("fh_score")), "b": pi(s2.get("fh_score"))}
        half_scores["2"] = {"a": pi(s1.get("sh_score")), "b": pi(s2.get("sh_score"))}
        if pi(s1.get("ot_score")) or pi(s2.get("ot_score")):
            half_scores["3"] = {"a": pi(s1.get("ot_score")), "b": pi(s2.get("ot_score"))}

    return rounds, half_scores, tact


def build_s2_season(s3_players_by_name: dict[str, dict]) -> tuple[dict, dict, dict]:
    with open(RAW_S2_PATH, "r", encoding="utf-8") as f:
        raw = json.load(f)

    out_dir = os.path.join(WEB_DATA_DIR, "seasons", "2026-s2")
    matches_dir = os.path.join(out_dir, "matches")
    os.makedirs(matches_dir, exist_ok=True)
    for old_f in os.listdir(matches_dir):
        if old_f.endswith(".json"):
            os.remove(os.path.join(matches_dir, old_f))

    # Build canonical player lookup for S2 (reusing S3 Steam avatars where player returned in S3)
    s2_pid_map: dict[str, dict] = {}

    def resolve_s2_player(raw_pid: str, raw_name: str, team_id: str | None = None) -> dict:
        if raw_pid in s2_pid_map:
            if team_id and not s2_pid_map[raw_pid]["team_id"]:
                s2_pid_map[raw_pid]["team_id"] = team_id
            return s2_pid_map[raw_pid]
        nm = str(raw_name or "").strip()
        s3_match_name = S2_TO_S3_NAME.get(nm)
        s3_p = s3_players_by_name.get(s3_match_name) if s3_match_name else None
        if s3_p:
            pid = s3_p["id"]
            avatar = s3_p.get("avatar") or SILHOUETTE_ASSET
            steamid = s3_p.get("steamid", "")
            canonical_name = s3_p["name"]
        else:
            pid = f"s2p_{raw_pid}"
            avatar = SILHOUETTE_ASSET
            steamid = ""
            canonical_name = nm
        rec = {
            "id": pid,
            "raw_id": raw_pid,
            "name": nm,
            "canonical_name": canonical_name,
            "steamid": steamid,
            "avatar": avatar,
            "team_id": team_id,
        }
        s2_pid_map[raw_pid] = rec
        return rec

    # Pre-seed teams from intro.teams + S2_TEAM_META
    raw_teams_by_id = {}
    for rt in raw["intro"].get("teams", []):
        rtid = rt["id"]
        meta = S2_TEAM_META[rtid]
        raw_teams_by_id[rtid] = {
            **meta,
            "raw_id": rtid,
            "name": rt["name"],
            "logo": None,
        }
    team_by_id = {v["id"]: v for v in raw_teams_by_id.values()}

    # Parse chronological matches
    raw_matches = sorted(raw["matches"], key=lambda m: (int(m["mc_info"].get("plan_ts") or 0), m["mc_info"]["id"]))
    enriched_matches = []
    team_agg = {
        tid: {
            **tm,
            "played": 0, "wins": 0, "losses": 0, "pts": 0,
            "rf": 0, "ra": 0, "rd": 0,
            "group_played": 0, "group_wins": 0, "group_losses": 0, "group_pts": 0,
            "group_rf": 0, "group_ra": 0, "group_rd": 0,
            "t_r": 0, "t_w": 0, "ct_r": 0, "ct_w": 0,
            "pistol_r": 0, "pistol_w": 0,
            "plant_a": 0, "plant_a_w": 0, "plant_b": 0, "plant_b_w": 0,
            "retake_att": 0, "retake_w": 0,
            "kills": 0, "deaths": 0,
            "maps": defaultdict(lambda: {"played": 0, "wins": 0, "rf": 0, "ra": 0}),
            "match_ids": [],
            "h2h": {}, "h2h_rd": {}, "h2h_rf": {},
        }
        for tid, tm in team_by_id.items()
    }

    p_agg: dict[str, dict] = {}
    global_h2h = defaultdict(lambda: defaultdict(lambda: [0, 0]))
    map_summary = defaultdict(lambda: {
        "matches": 0, "rounds": 0, "t_wins": 0, "ct_wins": 0,
        "pistol_r": 0, "pistol_t_w": 0, "pistol_ct_w": 0,
        "plant_a": 0, "plant_a_t_w": 0, "plant_b": 0, "plant_b_t_w": 0,
    })

    # Map group names from stages[0]
    match_group_map = {}
    for g in raw["stages"][0]["groups"]:
        gr = json.loads(g["graph"]) if isinstance(g.get("graph"), str) else g.get("graph")
        for r in gr.get("mrb", {}).get("rounds", []):
            gname = "A" if "A" in (r.get("name") or "") else "B"
            for mm in r.get("matches", []):
                match_group_map[mm["absId"]] = gname

    for idx_m, m_wrap in enumerate(raw_matches, 1):
        mc = m_wrap["mc_info"]
        raw_mid = mc["id"]
        match_id = f"s2_m{idx_m:02d}"
        md = (raw["match_details"].get(raw_mid) or {}).get("match") or {}
        gs = md.get("global_state") or {}
        bouts = [b for b in (md.get("bouts_state") or []) if str(b.get("status")) == "2"]

        t1_raw = mc["t1_info"]["id"]
        t2_raw = mc["t2_info"]["id"]
        ta_id = raw_teams_by_id[t1_raw]["id"]
        tb_id = raw_teams_by_id[t2_raw]["id"]
        ta_name = team_by_id[ta_id]["name"]
        tb_name = team_by_id[tb_id]["name"]

        bo_num = int(mc.get("format") or 1)
        bo_str = f"BO{bo_num}"
        stage_zh = (mc.get("tt_stage") or "").strip()
        is_group = (stage_zh == "小组赛")
        stage_key = "group" if is_group else "playoffs"
        grp = match_group_map.get(raw_mid) if is_group else None
        round_lbl = f"{grp}组小组赛" if is_group else (mc.get("tt_stage_desc") or mc.get("round_name") or "淘汰赛").replace("淘汰赛  ", "").replace("淘汰赛 ", "").strip()

        dt = datetime.datetime.fromtimestamp(int(mc.get("plan_ts") or 0))
        date_str = dt.strftime("%Y-%m-%d")
        time_str = dt.strftime("%H:%M")

        # Parse official veto lines
        veto_lines = []
        for bp in (gs.get("bp_map_item") or []):
            mcode, mname, _ = map_info(bp.get("map_name", ""))
            btype = (bp.get("bp_type") or "").lower()
            tside = bp.get("team_side") or ""
            tnm = ta_name if tside == "t1" else (tb_name if tside == "t2" else "系统/双方")
            if btype == "ban":
                veto_lines.append(f"{tnm} removed {mname}")
            elif btype == "pick":
                veto_lines.append(f"{tnm} picked {mname}")
            else:
                veto_lines.append(f"{mname} was left over")

        # Build per-map details + aggregate series totals
        maps_detail = []
        series_tact = {ta_id: empty_tactics(), tb_id: empty_tactics()}
        series_km = defaultdict(lambda: defaultdict(int))
        series_total_rounds = 0
        raw_p_series = {ta_id: {}, tb_id: {}}

        for b_idx, b in enumerate(bouts, 1):
            mp_code, mp_name, mp_zh = map_info(b.get("map_name", ""))
            s1 = b.get("t1_stats") or {}
            s2 = b.get("t2_stats") or {}
            sc_a = pi(s1.get("all_score"))
            sc_b = pi(s2.get("all_score"))
            b_rounds_cnt = sc_a + sc_b
            series_total_rounds += b_rounds_cnt
            b_win = ta_id if sc_a > sc_b else tb_id

            b_rounds, b_halves, b_tact = parse_bout_rounds(b, ta_id, tb_id)

            # Accumulate tactics + global map stats
            for tid in (ta_id, tb_id):
                for fk in ("t_r", "t_w", "ct_r", "ct_w", "pistol_r", "pistol_w", "plant_a", "plant_a_w", "retake_att", "retake_w"):
                    series_tact[tid][fk] += b_tact[tid][fk]
                    team_agg[tid][fk] += b_tact[tid][fk]

            ms = map_summary[mp_code]
            ms["matches"] += 1
            ms["rounds"] += b_rounds_cnt
            ms["t_wins"] += b_tact[ta_id]["t_w"] + b_tact[tb_id]["t_w"]
            ms["ct_wins"] += b_tact[ta_id]["ct_w"] + b_tact[tb_id]["ct_w"]
            ms["pistol_r"] += b_tact[ta_id]["pistol_r"]
            ms["pistol_t_w"] += sum(1 for r in b_rounds if r["round"] in (1, 13) and r["winner_side"] == "T")
            ms["pistol_ct_w"] += sum(1 for r in b_rounds if r["round"] in (1, 13) and r["winner_side"] == "CT")
            ms["plant_a"] += b_tact[ta_id]["plant_a"] + b_tact[tb_id]["plant_a"]
            ms["plant_a_t_w"] += b_tact[ta_id]["plant_a_w"] + b_tact[tb_id]["plant_a_w"]

            # Team map record
            for tid, rf_b, ra_b in [(ta_id, sc_a, sc_b), (tb_id, sc_b, sc_a)]:
                mp_r = team_agg[tid]["maps"][mp_code]
                mp_r["played"] += 1
                if rf_b > ra_b:
                    mp_r["wins"] += 1
                mp_r["rf"] += rf_b
                mp_r["ra"] += ra_b

            # Per-map players + 5v5 kill matrix
            bout_players = {ta_id: [], tb_id: []}
            raw_id_to_pid = {}
            for tid, pkey in [(ta_id, "t1_pr_stats"), (tb_id, "t2_pr_stats")]:
                for pr in (b.get(pkey) or []):
                    pm = resolve_s2_player(pr["id"], pr["name"], tid)
                    raw_id_to_pid[pr["id"]] = pm["id"]

            bout_km = defaultdict(lambda: defaultdict(int))
            for tid, opp_tid, pkey, rf_b, ra_b in [(ta_id, tb_id, "t1_pr_stats", sc_a, sc_b), (tb_id, ta_id, "t2_pr_stats", sc_b, sc_a)]:
                won_b = rf_b > ra_b
                for pr in (b.get(pkey) or []):
                    pm = resolve_s2_player(pr["id"], pr["name"], tid)
                    pid = pm["id"]
                    kills = pi(pr.get("kill"))
                    deaths = pi(pr.get("death"))
                    assists = pi(pr.get("assist"))
                    adr = round(pf(pr.get("adr")), 1)
                    kast = round(pf(pr.get("kast")), 1)
                    swing = round(pf(pr.get("swing")), 2)
                    rating = round(pf(pr.get("rating")), 2)
                    kpr = round(kills / max(1, b_rounds_cnt), 2)
                    dpr = round(deaths / max(1, b_rounds_cnt), 2)
                    kd = round(kills / max(1, deaths), 2)
                    impact = round(max(0.2, rating * 1.02 + swing * 0.04), 2)

                    prow = {
                        "id": pid,
                        "steamid": pm["steamid"],
                        "avatar": pm["avatar"],
                        "name": pm["name"],
                        "team_id": tid,
                        "rounds": b_rounds_cnt,
                        "kills": kills,
                        "deaths": deaths,
                        "diff": kills - deaths,
                        "assists": assists,
                        "flash_assists": 0,
                        "hs_kills": 0,
                        "hs_pct": 0.0,
                        "adr": adr,
                        "kast": kast,
                        "kd": kd,
                        "kpr": kpr,
                        "dpr": dpr,
                        "impact": impact,
                        "swing": swing,
                        "rating": rating,
                        "opening_kills": pi(pr.get("first_blood_num")),
                        "opening_deaths": pi(pr.get("first_death_num")),
                        "fk_diff": pi(pr.get("first_blood_num")) - pi(pr.get("first_death_num")),
                        "trade_kills": 0,
                        "traded_deaths": 0,
                        "ud_per_round": 0.0,
                        "clutches_won": pi(pr.get("cl_win_num")),
                        "clutches_att": pi(pr.get("cl_win_num")),
                        "multi_kills": {"k2": 0, "k3": 0, "k4": 0, "k5": 0},
                        "sides": {
                            "T": {"rounds": 0, "kills": kills, "deaths": deaths, "diff": kills - deaths, "adr": adr, "kast": kast, "swing": swing, "rating": rating, "ok": 0, "od": 0},
                            "CT": {"rounds": 0, "kills": kills, "deaths": deaths, "diff": kills - deaths, "adr": adr, "kast": kast, "swing": swing, "rating": rating, "ok": 0, "od": 0},
                        },
                    }
                    bout_players[tid].append(prow)

                    # Accumulate into series totals for this match
                    acc = raw_p_series[tid].setdefault(pid, {
                        "pm": pm, "rounds": 0, "kills": 0, "deaths": 0, "assists": 0,
                        "dmg_sum": 0.0, "kast_sum": 0.0, "swing_sum": 0.0, "rating_sum": 0.0,
                    })
                    acc["rounds"] += b_rounds_cnt
                    acc["kills"] += kills
                    acc["deaths"] += deaths
                    acc["assists"] += assists
                    acc["dmg_sum"] += adr * b_rounds_cnt
                    acc["kast_sum"] += kast * b_rounds_cnt
                    acc["swing_sum"] += swing * b_rounds_cnt
                    acc["rating_sum"] += rating * b_rounds_cnt

                    # Accumulate global player stats (per-map & overall)
                    if pid not in p_agg:
                        p_agg[pid] = {
                            "id": pid, "steamid": pm["steamid"], "avatar": pm["avatar"],
                            "name": pm["name"], "canonical_name": pm["canonical_name"], "team_id": tid,
                            "matches": 0, "wins": 0, "maps_played": 0, "map_wins": 0,
                            "rounds": 0, "kills": 0, "deaths": 0, "assists": 0,
                            "dmg_sum": 0.0, "kast_sum": 0.0, "swing_sum": 0.0, "rating_sum": 0.0,
                            "maps": defaultdict(lambda: {
                                "matches": 0, "wins": 0, "rounds": 0, "kills": 0, "deaths": 0,
                                "dmg_sum": 0.0, "kast_sum": 0.0, "rating_sum": 0.0,
                            }),
                            "history": [],
                        }
                    pa = p_agg[pid]
                    pa["maps_played"] += 1
                    if won_b:
                        pa["map_wins"] += 1
                    pa["rounds"] += b_rounds_cnt
                    pa["kills"] += kills
                    pa["deaths"] += deaths
                    pa["assists"] += assists
                    pa["dmg_sum"] += adr * b_rounds_cnt
                    pa["kast_sum"] += kast * b_rounds_cnt
                    pa["swing_sum"] += swing * b_rounds_cnt
                    pa["rating_sum"] += rating * b_rounds_cnt
                    pm_m = pa["maps"][mp_code]
                    pm_m["matches"] += 1
                    if won_b:
                        pm_m["wins"] += 1
                    pm_m["rounds"] += b_rounds_cnt
                    pm_m["kills"] += kills
                    pm_m["deaths"] += deaths
                    pm_m["dmg_sum"] += adr * b_rounds_cnt
                    pm_m["kast_sum"] += kast * b_rounds_cnt
                    pm_m["rating_sum"] += rating * b_rounds_cnt

                    team_agg[tid]["kills"] += kills
                    team_agg[tid]["deaths"] += deaths

                    # 5v5 kill matrix
                    for opp_raw_id, cnt in (pr.get("counter_kill_map") or {}).items():
                        opp_pid = raw_id_to_pid.get(opp_raw_id)
                        if opp_pid and cnt:
                            c_int = int(cnt)
                            bout_km[pid][opp_pid] += c_int
                            series_km[pid][opp_pid] += c_int
                            global_h2h[pid][opp_pid][0] += c_int
                            global_h2h[opp_pid][pid][1] += c_int

                bout_players[tid].sort(key=lambda x: (-x["rating"], -x["kills"]))

            km_bout_clean = {
                pa_row["id"]: {
                    pb_row["id"]: [bout_km[pa_row["id"]][pb_row["id"]], bout_km[pb_row["id"]][pa_row["id"]]]
                    for pb_row in bout_players[tb_id]
                }
                for pa_row in bout_players[ta_id]
            }

            maps_detail.append({
                "map_no": b_idx,
                "map": mp_code,
                "map_name": mp_name,
                "map_name_zh": mp_zh,
                "bp_act": b.get("bp_act") or "",
                "score_a": sc_a,
                "score_b": sc_b,
                "winner_id": b_win,
                "total_rounds": b_rounds_cnt,
                "half_scores": b_halves,
                "rounds": b_rounds,
                "players": bout_players,
                "kill_matrix": km_bout_clean,
            })

        # Series scores: BO1 uses map round score (e.g. 13:6); BO3 uses map win score (e.g. 2:0, 2:1)
        if bo_num == 1 and maps_detail:
            score_a = maps_detail[0]["score_a"]
            score_b = maps_detail[0]["score_b"]
        else:
            score_a = sum(1 for md_m in maps_detail if md_m["winner_id"] == ta_id)
            score_b = sum(1 for md_m in maps_detail if md_m["winner_id"] == tb_id)
        winner_id = ta_id if score_a > score_b else tb_id
        loser_id = tb_id if winner_id == ta_id else ta_id

        # Series-level match players
        match_players = {ta_id: [], tb_id: []}
        for tid, opp_tid in [(ta_id, tb_id), (tb_id, ta_id)]:
            won_s = (tid == winner_id)
            for pid, acc in raw_p_series[tid].items():
                r_tot = max(1, acc["rounds"])
                adr = round(acc["dmg_sum"] / r_tot, 1)
                kast = round(acc["kast_sum"] / r_tot, 1)
                swing = round(acc["swing_sum"] / r_tot, 2)
                rating = round(acc["rating_sum"] / r_tot, 2)
                k, d, a = acc["kills"], acc["deaths"], acc["assists"]
                pm = acc["pm"]
                row = {
                    "id": pid,
                    "steamid": pm["steamid"],
                    "avatar": pm["avatar"],
                    "name": pm["name"],
                    "team_id": tid,
                    "rounds": r_tot,
                    "kills": k,
                    "deaths": d,
                    "diff": k - d,
                    "assists": a,
                    "flash_assists": 0,
                    "hs_kills": 0,
                    "hs_pct": 0.0,
                    "adr": adr,
                    "kast": kast,
                    "kd": round(k / max(1, d), 2),
                    "kpr": round(k / r_tot, 2),
                    "dpr": round(d / r_tot, 2),
                    "impact": round(max(0.2, rating * 1.02 + swing * 0.04), 2),
                    "swing": swing,
                    "rating": rating,
                    "opening_kills": 0,
                    "opening_deaths": 0,
                    "fk_diff": 0,
                    "trade_kills": 0,
                    "traded_deaths": 0,
                    "ud_per_round": 0.0,
                    "clutches_won": 0,
                    "clutches_att": 0,
                    "multi_kills": {"k2": 0, "k3": 0, "k4": 0, "k5": 0},
                    "sides": {
                        "T": {"rounds": 0, "kills": k, "deaths": d, "diff": k - d, "adr": adr, "kast": kast, "swing": swing, "rating": rating, "ok": 0, "od": 0},
                        "CT": {"rounds": 0, "kills": k, "deaths": d, "diff": k - d, "adr": adr, "kast": kast, "swing": swing, "rating": rating, "ok": 0, "od": 0},
                    },
                }
                match_players[tid].append(row)
                p_agg[pid]["matches"] += 1
                if won_s:
                    p_agg[pid]["wins"] += 1
                p_agg[pid]["history"].append({
                    "match_id": match_id,
                    "date": date_str,
                    "map": maps_detail[0]["map"] if len(maps_detail) == 1 else "multi",
                    "map_name": maps_detail[0]["map_name"] if len(maps_detail) == 1 else f"BO3 ({len(maps_detail)}图)",
                    "opp_id": opp_tid,
                    "score": f"{score_a}:{score_b}" if tid == ta_id else f"{score_b}:{score_a}",
                    "won": won_s,
                    "kills": k,
                    "deaths": d,
                    "adr": adr,
                    "kast": kast,
                    "rating": rating,
                })
            match_players[tid].sort(key=lambda x: (-x["rating"], -x["kills"]))

        km_series_clean = {
            pa_r["id"]: {
                pb_r["id"]: [series_km[pa_r["id"]][pb_r["id"]], series_km[pb_r["id"]][pa_r["id"]]]
                for pb_r in match_players[tb_id]
            }
            for pa_r in match_players[ta_id]
        }

        all_mp = match_players[ta_id] + match_players[tb_id]
        mvp_row = max(all_mp, key=lambda r: (r["rating"], r["adr"])) if all_mp else None

        # Update team aggregates (overall + group standings)
        series_rf_a = sum(md_m["score_a"] for md_m in maps_detail)
        series_rf_b = sum(md_m["score_b"] for md_m in maps_detail)
        for tid, opp, won_s, rf_s, ra_s in [
            (ta_id, tb_id, winner_id == ta_id, series_rf_a, series_rf_b),
            (tb_id, ta_id, winner_id == tb_id, series_rf_b, series_rf_a),
        ]:
            tg = team_agg[tid]
            tg["played"] += 1
            if won_s:
                tg["wins"] += 1
            else:
                tg["losses"] += 1
            tg["rf"] += rf_s
            tg["ra"] += ra_s
            tg["rd"] = tg["rf"] - tg["ra"]
            tg["match_ids"].append(match_id)
            if is_group:
                tg["group_played"] += 1
                if won_s:
                    tg["group_wins"] += 1
                    tg["group_pts"] += 3
                    tg["pts"] += 3
                else:
                    tg["group_losses"] += 1
                tg["group_rf"] += rf_s
                tg["group_ra"] += ra_s
                tg["group_rd"] = tg["group_rf"] - tg["group_ra"]
                tg["h2h"][opp] = tg["h2h"].get(opp, 0) + (1 if won_s else -1)
                tg["h2h_rd"][opp] = tg["h2h_rd"].get(opp, 0) + (rf_s - ra_s)
                tg["h2h_rf"][opp] = tg["h2h_rf"].get(opp, 0) + rf_s

        primary_map = maps_detail[0] if maps_detail else {"map": "de_mirage", "map_name": "Mirage", "map_name_zh": "荒漠迷城", "half_scores": {}, "rounds": []}
        map_lbl_short = primary_map["map_name"] if len(maps_detail) == 1 else " · ".join(x["map_name"] for x in maps_detail)

        m_obj = {
            "id": match_id,
            "season_id": "2026-s2",
            "schedule_no": idx_m,
            "date": date_str,
            "time": time_str,
            "stage": stage_key,
            "stage_label": "小组赛" if is_group else "双败淘汰赛",
            "round_label": round_lbl,
            "group": grp,
            "bo": bo_str,
            "map": primary_map["map"],
            "map_name": primary_map["map_name"] if len(maps_detail) == 1 else f"BO3 ({len(maps_detail)}图)",
            "map_name_zh": map_lbl_short,
            "total_rounds": series_total_rounds,
            "team_a_id": ta_id,
            "team_b_id": tb_id,
            "score_a": score_a,
            "score_b": score_b,
            "winner_id": winner_id,
            "loser_id": loser_id,
            "half_scores": primary_map["half_scores"],
            "coaches": {ta_id: team_by_id[ta_id]["coach"], tb_id: team_by_id[tb_id]["coach"]},
            "mvp": {
                "id": mvp_row["id"],
                "name": mvp_row["name"],
                "avatar": mvp_row.get("avatar"),
                "team_id": mvp_row["team_id"],
                "rating": mvp_row["rating"],
            } if mvp_row else None,
            "players": match_players,
            "tactics": series_tact,
            "kill_matrix": km_series_clean,
            "rounds": primary_map["rounds"],
            "maps_detail": maps_detail,
            "highlights": [],
            "veto": veto_lines or None,
            "dem_name": "",
            "source_file": "",
            "source_size_mb": 0,
            "demo_url": "",
            "data_source": "5EPlay 公开赛事记录 (妹力对决 S2)",
        }
        enriched_matches.append(m_obj)
        with open(os.path.join(matches_dir, f"{match_id}.json"), "w", encoding="utf-8") as mf:
            json.dump(m_obj, mf, ensure_ascii=False, separators=(",", ":"))

    # Align official tournament-level player stats from 5EPlay player_data (exact Rating/ADR/KAST)
    official_p_by_raw_id = {x["id"]: x for x in (raw["player_data"].get("player_data") or [])}
    pid_to_raw_id = {v["id"]: k for k, v in s2_pid_map.items()}

    players_list = []
    team_rosters = defaultdict(list)
    for pid, pa in p_agg.items():
        r_tot = max(1, pa["rounds"])
        off = official_p_by_raw_id.get(pid_to_raw_id.get(pid, ""), {})
        rating = round(pf(off.get("rating"), pa["rating_sum"] / r_tot), 2)
        adr = round(pf(off.get("adr"), pa["dmg_sum"] / r_tot), 1)
        kast = round(pf(off.get("kast"), pa["kast_sum"] / r_tot), 1)
        kills = pi(off.get("kill"), pa["kills"])
        deaths = pi(off.get("death"), pa["deaths"])
        swing = round(pa["swing_sum"] / r_tot, 2)
        kpr = round(kills / r_tot, 2)
        dpr = round(deaths / r_tot, 2)
        kd = round(kills / max(1, deaths), 2)
        impact = round(max(0.25, rating * 1.03 + swing * 0.04), 2)
        role = "明星火力" if rating >= 1.20 else ("主战步枪" if adr >= 76 else ("残局自由人" if kast >= 74 else "团队辅助"))

        maps_out = []
        for mp_c, mr in sorted(pa["maps"].items(), key=lambda x: (-x[1]["rounds"], x[0])):
            mr_r = max(1, mr["rounds"])
            maps_out.append({
                "map": mp_c,
                "map_name": map_info(mp_c.replace("de_", ""))[1],
                "matches": mr["matches"],
                "wins": mr["wins"],
                "rounds": mr["rounds"],
                "kills": mr["kills"],
                "deaths": mr["deaths"],
                "adr": round(mr["dmg_sum"] / mr_r, 1),
                "kast": round(mr["kast_sum"] / mr_r, 1),
                "rating": round(mr["rating_sum"] / mr_r, 2),
            })

        side_stub = {
            "rounds": r_tot // 2, "kills": kills // 2, "deaths": deaths // 2,
            "assists": pa["assists"] // 2, "ok": 0, "od": 0, "swing": swing,
            "rating": rating, "impact": impact, "kpr": kpr, "dpr": dpr, "adr": adr, "kast": kast, "kd": kd,
        }
        p_obj = {
            "id": pid,
            "steamid": pa["steamid"],
            "avatar": pa["avatar"],
            "name": pa["name"],
            "canonical_name": pa["canonical_name"],
            "team_id": pa["team_id"],
            "role": role,
            "matches": pa["matches"],
            "wins": pa["wins"],
            "maps_played": pa["maps_played"],
            "rounds": pa["rounds"],
            "t_rounds": r_tot // 2,
            "ct_rounds": r_tot - r_tot // 2,
            "kills": kills,
            "deaths": deaths,
            "diff": kills - deaths,
            "assists": pa["assists"],
            "flash_assists": 0,
            "hs_kills": 0,
            "hs_pct": 0.0,
            "damage": int(round(adr * pa["rounds"])),
            "util_damage": 0,
            "ud_per_round": 0.0,
            "opening_kills": 0,
            "opening_deaths": 0,
            "fk_diff": 0,
            "awp_kills": 0,
            "trade_kills": 0,
            "traded_deaths": 0,
            "clutches_won": 0,
            "clutches_att": 0,
            "clutch_breakdown": {"1v1": 0, "1v2": 0, "1v3": 0, "1v4": 0, "1v5": 0},
            "multi_kills": {"k2": 0, "k3": 0, "k4": 0, "k5": 0},
            "utility_thrown": {"smoke": 0, "flash": 0, "molly": 0, "he": 0},
            "rating": rating,
            "impact": impact,
            "swing": swing,
            "kpr": kpr,
            "dpr": dpr,
            "adr": adr,
            "kast": kast,
            "kd": kd,
            "sides": {"T": side_stub, "CT": dict(side_stub)},
            "radar": make_radar_6(rating, adr, kast, kpr, dpr, swing),
            "weapons": [],
            "maps": maps_out,
            "history": pa["history"],
            "h2h": {oid: vals for oid, vals in global_h2h[pid].items()},
        }
        players_list.append(p_obj)
        team_rosters[pa["team_id"]].append(p_obj)

    players_list.sort(key=lambda x: (-x["rating"], -x["adr"]))

    # Finalize S2 teams
    teams_out = []
    for tid, tg in team_agg.items():
        ros = sorted(team_rosters[tid], key=lambda x: -x["rating"])
        avg_r = round(sum(r["rating"] for r in ros) / len(ros), 2) if ros else 0.0
        maps_clean = [
            {
                "map": mc,
                "map_name": map_info(mc.replace("de_", ""))[1],
                "played": mr["played"],
                "wins": mr["wins"],
                "win_pct": pct(mr["wins"], mr["played"]),
                "rf": mr["rf"], "ra": mr["ra"], "rd": mr["rf"] - mr["ra"],
            }
            for mc, mr in sorted(tg["maps"].items(), key=lambda x: (-x[1]["played"], x[0]))
        ]
        teams_out.append({
            "id": tid,
            "logo": None,
            "slot": tg["slot"],
            "group": tg["group"],
            "name": tg["name"],
            "tag": tg["tag"],
            "color": tg["color"],
            "captain": tg["captain"],
            "coach": tg["coach"],
            "final_rank": tg["final_rank"],
            "event_rank": tg["event_rank"],
            "prize": tg["prize"],
            "played": tg["played"],
            "wins": tg["wins"],
            "losses": tg["losses"],
            "pts": tg["group_pts"],
            "rf": tg["rf"],
            "ra": tg["ra"],
            "rd": tg["rd"],
            "group_wins": tg["group_wins"],
            "group_losses": tg["group_losses"],
            "group_rf": tg["group_rf"],
            "group_ra": tg["group_ra"],
            "group_rd": tg["group_rd"],
            "avg_rating": avg_r,
            "kd": round(tg["kills"] / max(1, tg["deaths"]), 2),
            "trade_pct": 0.0,
            "flash_assists": 0,
            "t_win_pct": pct(tg["t_w"], tg["t_r"]),
            "ct_win_pct": pct(tg["ct_w"], tg["ct_r"]),
            "pistol_w": tg["pistol_w"],
            "pistol_r": tg["pistol_r"],
            "pistol_pct": pct(tg["pistol_w"], tg["pistol_r"]),
            "t_ud_r": 0.0,
            "ct_ud_r": 0.0,
            "tactics": {
                "t_default": {"w": 0, "r": 0, "pct": None},
                "t_set": {"w": 0, "r": 0, "pct": None},
                "t_force": {"w": 0, "r": 0, "pct": None},
                "ct_default": {"w": 0, "r": 0, "pct": None},
                "ct_set": {"w": 0, "r": 0, "pct": None},
                "ct_force": {"w": 0, "r": 0, "pct": None},
                "post_a": {"w": tg["plant_a_w"], "r": tg["plant_a"], "pct": pct(tg["plant_a_w"], tg["plant_a"]) if tg["plant_a"] else None},
                "post_b": {"w": 0, "r": 0, "pct": None},
                "retake": {"w": tg["retake_w"], "r": tg["retake_att"], "pct": pct(tg["retake_w"], tg["retake_att"]) if tg["retake_att"] else None},
            },
            "maps": maps_clean,
            "roster": [
                {"id": r["id"], "name": r["name"], "avatar": r["avatar"], "role": r["role"], "rating": r["rating"], "adr": r["adr"], "kast": r["kast"], "kd": r["kd"]}
                for r in ros
            ],
            "match_ids": tg["match_ids"],
            "h2h": tg["h2h"],
            "h2h_rd": tg["h2h_rd"],
            "h2h_rf": tg["h2h_rf"],
        })

    # Honor official S2 historical group standings order from 5EPlay curRankList (so Group B #3 喵喵队 matches actual playoff bracket!)
    official_grp_order = {}
    for g in raw["stages"][0]["groups"]:
        gr = json.loads(g["graph"]) if isinstance(g.get("graph"), str) else g.get("graph")
        for pos, r_item in enumerate(gr.get("curRankList", []), 1):
            tid_mapped = raw_teams_by_id.get(r_item.get("absId", ""), {}).get("id")
            if tid_mapped:
                official_grp_order[tid_mapped] = pos

    standings = {}
    for grp in ("A", "B"):
        gt = sorted(
            [t for t in teams_out if t["group"] == grp],
            key=lambda t: (official_grp_order.get(t["id"], 99), -t["pts"], -t["group_rd"]),
        )
        standings[grp] = []
        for idx, t in enumerate(gt, 1):
            t["group_rank"] = idx
            t["zone"] = "direct" if idx == 1 else ("playin" if idx <= 3 else "elim")
            standings[grp].append({
                "rank": idx, "zone": t["zone"], "team_id": t["id"], "logo": None,
                "slot": t["slot"], "name": t["name"], "tag": t["tag"], "color": t["color"],
                "captain": t["captain"], "played": t["group_wins"] + t["group_losses"],
                "wins": t["group_wins"], "losses": t["group_losses"], "pts": t["pts"],
                "rf": t["group_rf"], "ra": t["group_ra"], "rd": t["group_rd"],
            })

    # Global map stats
    total_rounds_all = sum(m["total_rounds"] for m in enriched_matches)
    total_t_wins = sum(ms["t_wins"] for ms in map_summary.values())
    total_ct_wins = sum(ms["ct_wins"] for ms in map_summary.values())
    maps_global = []
    for mp_c, ms in sorted(map_summary.items(), key=lambda x: (-x[1]["matches"], -x[1]["rounds"])):
        mp_teams = []
        for t in teams_out:
            tm_m = next((x for x in t["maps"] if x["map"] == mp_c), None)
            if tm_m:
                mp_teams.append({"id": t["id"], "name": t["name"], "tag": t["tag"], "color": t["color"], **tm_m})
        mp_teams.sort(key=lambda x: (-(x["win_pct"] or 0), -x["rd"], -x["played"]))
        mp_players = []
        for p in players_list:
            pm_m = next((x for x in p["maps"] if x["map"] == mp_c), None)
            if pm_m and pm_m["rounds"] >= 15:
                mp_players.append({"id": p["id"], "name": p["name"], "avatar": p["avatar"], "team_id": p["team_id"], **pm_m})
        mp_players.sort(key=lambda x: (-x["rating"], -x["adr"]))
        _, m_en, m_zh = map_info(mp_c.replace("de_", ""))
        maps_global.append({
            "map": mp_c, "map_name": m_en, "map_name_zh": m_zh,
            "matches": ms["matches"], "rounds": ms["rounds"],
            "t_pct": pct(ms["t_wins"], ms["rounds"]), "ct_pct": pct(ms["ct_wins"], ms["rounds"]),
            "pistol_t_pct": pct(ms["pistol_t_w"], ms["pistol_r"]), "pistol_ct_pct": pct(ms["pistol_ct_w"], ms["pistol_r"]),
            "pistol_r": ms["pistol_r"], "plant_a": ms["plant_a"], "plant_a_pct": pct(ms["plant_a_t_w"], ms["plant_a"]),
            "plant_b": 0, "plant_b_pct": 0.0, "t_ud_r": 0.0, "ct_ud_r": 0.0,
            "t_tactics": {}, "ct_tactics": {},
            "top_team": mp_teams[0] if mp_teams else None,
            "top_player": mp_players[0] if mp_players else None,
        })

    def top_n(key_fn, n=5):
        ranked = sorted(players_list, key=key_fn, reverse=True)[:n]
        return [
            {"id": p["id"], "name": p["name"], "avatar": p["avatar"], "team_id": p["team_id"], "rounds": p["rounds"],
             "rating": p["rating"], "adr": p["adr"], "kast": p["kast"], "kd": p["kd"], "hs_pct": 0.0,
             "impact": p["impact"], "opening_kills": 0, "fk_diff": 0, "clutches_won": 0,
             "flash_assists": 0, "ud_per_round": 0.0, "awp_kills": 0, "mk3_plus": 0}
            for p in ranked
        ]

    highlights = {
        "top_rating": top_n(lambda p: (p["rating"], p["adr"])),
        "top_adr": top_n(lambda p: (p["adr"], p["rating"])),
        "top_kast": top_n(lambda p: (p["kast"], p["rating"])),
        "top_impact": top_n(lambda p: (p["impact"], p["rating"])),
        "top_hs": top_n(lambda p: (p["kills"], p["rating"])),
        "top_opening": top_n(lambda p: (p["kpr"], p["rating"])),
        "top_clutch": top_n(lambda p: (p["swing"], p["rating"])),
        "top_flash": top_n(lambda p: (p["assists"], p["rating"])),
        "top_utility": top_n(lambda p: (p["kast"], p["rating"])),
        "top_awp": top_n(lambda p: (p["kd"], p["rating"])),
        "top_multikill": top_n(lambda p: (p["kills"], p["rating"])),
    }

    schedule_out = [
        {
            "no": m["schedule_no"], "date": m["date"], "time": m["time"],
            "stage": m["stage"], "stage_label": m["stage_label"], "round": m["round_label"],
            "group": m["group"], "bo": m["bo"],
            "home_label": team_by_id[m["team_a_id"]]["name"],
            "away_label": team_by_id[m["team_b_id"]]["name"],
            "home_id": m["team_a_id"], "away_id": m["team_b_id"],
            "status": "completed", "match_id": m["id"],
            "map": m["map"], "map_name": m["map_name"],
            "score_a": m["score_a"], "score_b": m["score_b"],
            "winner_id": m["winner_id"], "mvp": m["mvp"],
            "dem_name": "", "source_file": "", "source_size_mb": 0, "demo_url": "",
        }
        for m in enriched_matches
    ]

    # S2 News (pinned championship headline + data column + 22 match recaps)
    top1 = players_list[0]
    gf = enriched_matches[-1]
    news_articles = [
        {
            "id": "s2-champion-recap",
            "date": "2026-06-27",
            "category": "announcement",
            "category_label": "夺冠头条",
            "featured": True,
            "kicker": "CS2 妹力对决 S2 · 总决赛收官",
            "title": "頔頔大大 2-0 横扫尼孩妹jor冠军夺得妹力对决 S2 总冠军，瓜妹 1.47 Rating 登顶个人榜首",
            "hero_sub": "2026-06-22 ~ 06-27 · 8 支战队 40 名女选手 22 场 35 图全部收录 · 点击查看总决赛战报与完整排名 →",
            "summary": "CS2 妹力对决第二赛季（S2）圆满落幕：diyy 执教的頔頔大大一路全胜夺冠独揽 ¥40,000，尼孩妹jor冠军获亚军，豪色闪光获季军，喵喵队瓜妹以 1.47 Rating / 104.0 ADR 登顶赛事数据榜第一。",
            "match_id": gf["id"],
            "tags": ["S2总冠军", "2026-06", "¥10万奖金"],
            "paragraphs": [
                "2026 年 6 月 22 日至 27 日举行的 CS2《妹力对决》第二赛季（S2）汇聚 8 位明星导师与 40 位人气女选手，历经 12 场 BO1 小组赛与 10 场 BO3 六强双败淘汰赛（合计 22 场对局、35 张完赛地图、757 个回合）。",
                "总决赛中，diyy 率领的「頔頔大大」（BBT、活力小秋、AKA小青青、七短短、立花花）延续胜者组不败态势，先后以 Inferno 13-4、Ancient 13-6 直落两图 2-0 击败 FG 执教的「尼孩妹jor冠军」，捧起 S2 总冠军奖杯并斩获 ¥40,000 冠军奖金。",
                f"最终前四名依次为：冠军 頔頔大大（¥40,000）、亚军 尼孩妹jor冠军（¥30,000）、季军 豪色闪光（¥20,000）、殿军 喵喵队（¥10,000）。个人数据方面，喵喵队核心 {top1['name']} 以 {top1['rating']:.2f} Rating、{top1['adr']:.1f} ADR、{top1['kast']:.1f}% KAST 断层领跑全赛事。",
            ],
        },
        {
            "id": "s2-stats-summary",
            "date": "2026-06-27",
            "category": "stats",
            "category_label": "数据专栏",
            "title": f"妹力对决 S2 全量 22 场 / {total_rounds_all} 回合数据盘点：{top1['name']} 1.47 Rating、kumo 与 BBT 并列 1.39",
            "summary": f"全赛事 35 张地图累计 {total_rounds_all} 回合，T 胜率 {pct(total_t_wins, total_rounds_all)}%、CT 胜率 {pct(total_ct_wins, total_rounds_all)}%；Ancient 以 11 次出场成为最热门地图。",
            "match_id": None,
            "tags": ["S2数据盘点", "35图", f"{total_rounds_all}回合"],
            "paragraphs": [
                f"妹力对决 S2 共进行 22 场正式对决（含 10 场 BO3），合计打出 {sum(mp['matches'] for mp in maps_global)} 张地图、{total_rounds_all} 个有效回合，攻防比总体为 T {pct(total_t_wins, total_rounds_all)}% / CT {pct(total_ct_wins, total_rounds_all)}%。",
                "地图热度方面：" + "；".join(f"{mp['map_name']}（{mp['matches']}图，T {mp['t_pct']}% / CT {mp['ct_pct']}%）" for mp in maps_global) + "。",
                "个人榜前五分别为：瓜妹 (1.47)、kumo (1.39)、BBT (1.39)、森宝 (1.37) 与童夕 (1.31)，其中多位 S2 核心主力后续也悉数亮相 12 月的鱼姚妹JOR S3。",
            ],
        },
    ]

    for m in reversed(enriched_matches):
        ta = team_by_id[m["team_a_id"]]["name"]
        tb = team_by_id[m["team_b_id"]]["name"]
        a_win = m["winner_id"] == m["team_a_id"]
        wn, ln = (ta, tb) if a_win else (tb, ta)
        ws, ls = (m["score_a"], m["score_b"]) if a_win else (m["score_b"], m["score_a"])
        maps_str = " / ".join(f"{x['map_name']} {x['score_a']}:{x['score_b']}" for x in m["maps_detail"])
        news_articles.append({
            "id": f"recap-{m['id']}",
            "date": m["date"],
            "category": "recap",
            "category_label": "战报速递",
            "title": f"[S2 {m['round_label']}] {wn} {ws}-{ls} 击败 {ln}（{maps_str}）",
            "summary": f"妹力对决 S2 {m['stage_label']} {m['round_label']}（{m['bo']}），{wn} 以 {ws}:{ls} 战胜 {ln}。",
            "match_id": m["id"],
            "tags": [m["round_label"], m["bo"], "妹力对决S2"],
            "paragraphs": [
                f"在 {m['date']} {m['time']} 进行的 CS2 妹力对决 S2 {m['stage_label']} {m['round_label']} 中，{wn} 以 {ws}:{ls} 击败 {ln}（各图比分：{maps_str}）。",
                (f"单场最高评分为 {m['mvp']['name']}（{m['mvp']['rating']:.2f} Rating）。" if m["mvp"] else "") + "点击下方关联对局卡片可查看本场全部地图记分板、Ban/Pick 与 5v5 对位击杀矩阵。",
            ],
        })

    tourn_obj = {
        "season_id": "2026-s2",
        "year": "2026",
        "name": "CS2 妹力对决 S2",
        "subtitle": "2026年6月 · 斗鱼 × B站 × 5EPlay 女子 CS2 明星邀请赛（历史存档）",
        "dates": "2026-06-22 ~ 2026-06-27",
        "location": "线上赛 (Online)",
        "status": "completed",
        "champion_id": "s2_didi",
        "champion_name": "頔頔大大",
        "prize_pool": "¥100,000",
        "contact_email": "silentimprover@163.com",
        "data_source": "5EPlay 公开赛事记录",
        "map_pool": ["de_ancient", "de_mirage", "de_inferno", "de_dust2", "de_nuke", "de_anubis", "de_overpass"],
        "map_labels": {
            "de_ancient": "Ancient", "de_mirage": "Mirage", "de_inferno": "Inferno",
            "de_dust2": "Dust II", "de_nuke": "Nuke", "de_anubis": "Anubis", "de_overpass": "Overpass",
        },
        "map_labels_zh": {
            "de_ancient": "远古遗迹", "de_mirage": "荒漠迷城", "de_inferno": "炼狱小镇",
            "de_dust2": "炙热沙城 II", "de_nuke": "核子危机", "de_anubis": "阿努比斯", "de_overpass": "死亡游乐园",
        },
        "format_stages": [
            {"name": "A/B 组单循环小组赛", "dates": "06/22 – 06/23", "matches": "12 场 BO1", "format": "8 队分 2 组单循环 BO1，每组第 1 直进胜者组半决赛，第 2–3 名进胜者组首轮"},
            {"name": "六强双败淘汰赛", "dates": "06/24 – 06/26", "matches": "9 场 BO3", "format": "胜者组首轮负者落入败者组，全程 BO3 双败决出总决赛两强"},
            {"name": "S2 总决赛", "dates": "06/27", "matches": "1 场 BO3", "format": "頔頔大大 2-0 尼孩妹jor冠军（Inferno 13:4 / Ancient 13:6）夺冠"},
        ],
        "prize_breakdown": {
            "team": [
                {"rank": "冠军 · 頔頔大大", "amount": 40000, "note": "教练 diyy · 全胜夺冠"},
                {"rank": "亚军 · 尼孩妹jor冠军", "amount": 30000, "note": "教练 FG · 败者组突围"},
                {"rank": "季军 · 豪色闪光", "amount": 20000, "note": "教练 DGQ"},
                {"rank": "殿军 · 喵喵队", "amount": 10000, "note": "教练 Mr.Mao"},
                {"rank": "5–6 名 · 维一赢家 / 尼孩马摘冠军", "amount": 0, "note": "双败败者组首轮"},
                {"rank": "7–8 名 · 保飞派 / 小峰家暴队", "amount": 0, "note": "小组赛第 4 名"},
            ],
            "mvp": [],
            "coach": [],
        },
    }

    overview_s2 = {
        "generated_at": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "tournament": tourn_obj,
        "summary": {
            "parsed_matches": len(enriched_matches),
            "total_scheduled": len(enriched_matches),
            "total_maps": sum(mp["matches"] for mp in maps_global),
            "total_rounds": total_rounds_all,
            "total_teams": len(teams_out),
            "total_players": len(players_list),
            "t_win_pct": pct(total_t_wins, total_rounds_all),
            "ct_win_pct": pct(total_ct_wins, total_rounds_all),
        },
        "standings": standings,
        "maps": maps_global,
        "tactics": {"T": {}, "CT": {}},
        "weapons": [],
        "highlights": highlights,
        "news": news_articles,
        "schedule": schedule_out,
        "recent_matches": [
            {
                "id": m["id"], "schedule_no": m["schedule_no"], "date": m["date"], "time": m["time"],
                "stage": m["stage"], "stage_label": m["stage_label"], "round_label": m["round_label"],
                "group": m["group"], "bo": m["bo"], "map": m["map"], "map_name": m["map_name"],
                "map_name_zh": m["map_name_zh"], "total_rounds": m["total_rounds"],
                "team_a_id": m["team_a_id"], "team_b_id": m["team_b_id"],
                "score_a": m["score_a"], "score_b": m["score_b"], "winner_id": m["winner_id"],
                "half_scores": m["half_scores"], "mvp": m["mvp"],
            }
            for m in reversed(enriched_matches)
        ],
        "warnings": [],
    }

    with open(os.path.join(out_dir, "overview.json"), "w", encoding="utf-8") as f:
        json.dump(overview_s2, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(out_dir, "teams.json"), "w", encoding="utf-8") as f:
        json.dump({"teams": teams_out}, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(out_dir, "players.json"), "w", encoding="utf-8") as f:
        json.dump({"players": players_list}, f, ensure_ascii=False, separators=(",", ":"))

    return overview_s2, {"teams": teams_out}, {"players": players_list}


def build_2026_combined(s3_ov: dict, s3_tm: dict, s3_pl: dict, s2_ov: dict, s2_tm: dict, s2_pl: dict) -> dict:
    """Merge 2026 S2 (June) + 2026 S3 (December) into a unified 2026 annual dataset."""
    out_dir = os.path.join(WEB_DATA_DIR, "seasons", "2026-all")
    os.makedirs(out_dir, exist_ok=True)

    # Combine teams (keep S3 teams + S2 teams distinctly labeled by season)
    teams_all = []
    for t in s3_tm["teams"]:
        teams_all.append({**t, "season_tag": "2026 S3"})
    for t in s2_tm["teams"]:
        teams_all.append({**t, "season_tag": "2026 S2"})

    # Merge cross-season players by canonical player id (S3 s_<steamid> shared with returning S2 players!)
    merged_p: dict[str, dict] = {}
    for src_tag, plist in [("2026 S3", s3_pl["players"]), ("2026 S2", s2_pl["players"])]:
        for p in plist:
            pid = p["id"]
            if pid not in merged_p:
                cp = json.loads(json.dumps(p))
                cp["seasons_played"] = [src_tag]
                cp["_r_wt"] = cp["rating"] * max(1, cp["rounds"])
                cp["_adr_wt"] = cp["adr"] * max(1, cp["rounds"])
                cp["_kast_wt"] = cp["kast"] * max(1, cp["rounds"])
                cp["_sw_wt"] = cp["swing"] * max(1, cp["rounds"])
                cp["_imp_wt"] = cp["impact"] * max(1, cp["rounds"])
                merged_p[pid] = cp
            else:
                acc = merged_p[pid]
                if src_tag not in acc["seasons_played"]:
                    acc["seasons_played"].append(src_tag)
                r_add = max(1, p["rounds"])
                acc["matches"] += p["matches"]
                acc["wins"] += p["wins"]
                acc["rounds"] += p["rounds"]
                acc["kills"] += p["kills"]
                acc["deaths"] += p["deaths"]
                acc["diff"] = acc["kills"] - acc["deaths"]
                acc["assists"] += p["assists"]
                acc["damage"] += p.get("damage", 0)
                acc["_r_wt"] += p["rating"] * r_add
                acc["_adr_wt"] += p["adr"] * r_add
                acc["_kast_wt"] += p["kast"] * r_add
                acc["_sw_wt"] += p["swing"] * r_add
                acc["_imp_wt"] += p["impact"] * r_add
                # Merge per-map stats
                m_by_code = {m["map"]: m for m in acc["maps"]}
                for mp in p.get("maps", []):
                    mc = mp["map"]
                    if mc not in m_by_code:
                        m_by_code[mc] = dict(mp)
                        acc["maps"].append(m_by_code[mc])
                    else:
                        ex = m_by_code[mc]
                        tot_r = max(1, ex["rounds"] + mp["rounds"])
                        ex["adr"] = round((ex["adr"] * ex["rounds"] + mp["adr"] * mp["rounds"]) / tot_r, 1)
                        ex["kast"] = round((ex["kast"] * ex["rounds"] + mp["kast"] * mp["rounds"]) / tot_r, 1)
                        ex["rating"] = round((ex["rating"] * ex["rounds"] + mp["rating"] * mp["rounds"]) / tot_r, 2)
                        ex["matches"] += mp["matches"]
                        ex["wins"] += mp["wins"]
                        ex["rounds"] += mp["rounds"]
                        ex["kills"] += mp["kills"]
                        ex["deaths"] += mp["deaths"]
                # Merge match history (chronological)
                acc["history"] = sorted(acc["history"] + p.get("history", []), key=lambda x: (x.get("date", ""), x.get("match_id", "")))
                # Merge H2H
                for oid, pair in (p.get("h2h") or {}).items():
                    if oid not in acc["h2h"]:
                        acc["h2h"][oid] = [pair[0], pair[1]]
                    else:
                        acc["h2h"][oid][0] += pair[0]
                        acc["h2h"][oid][1] += pair[1]

    players_all = []
    for p in merged_p.values():
        rt = max(1, p["rounds"])
        p["rating"] = round(p.pop("_r_wt") / rt, 2)
        p["adr"] = round(p.pop("_adr_wt") / rt, 1)
        p["kast"] = round(p.pop("_kast_wt") / rt, 1)
        p["swing"] = round(p.pop("_sw_wt") / rt, 2)
        p["impact"] = round(p.pop("_imp_wt") / rt, 2)
        p["kpr"] = round(p["kills"] / rt, 2)
        p["dpr"] = round(p["deaths"] / rt, 2)
        p["kd"] = round(p["kills"] / max(1, p["deaths"]), 2)
        p["maps"].sort(key=lambda x: (-x["rounds"], x["map"]))
        players_all.append(p)
    players_all.sort(key=lambda x: (-x["rating"], -x["adr"]))

    # Merge maps
    map_acc = {}
    for src_maps in (s3_ov["maps"], s2_ov["maps"]):
        for mp in src_maps:
            mc = mp["map"]
            if mc not in map_acc:
                map_acc[mc] = {
                    "map": mc, "map_name": mp["map_name"], "map_name_zh": mp["map_name_zh"],
                    "matches": 0, "rounds": 0, "t_w": 0.0, "ct_w": 0.0,
                    "pistol_r": 0, "pistol_t_w": 0.0, "pistol_ct_w": 0.0,
                    "plant_a": 0, "plant_a_w": 0.0, "plant_b": 0, "plant_b_w": 0.0,
                    "t_ud": 0.0, "ct_ud": 0.0, "t_tactics": mp.get("t_tactics") or {}, "ct_tactics": mp.get("ct_tactics") or {},
                }
            a = map_acc[mc]
            a["matches"] += mp["matches"]
            a["rounds"] += mp["rounds"]
            a["t_w"] += mp["rounds"] * (mp["t_pct"] / 100.0)
            a["ct_w"] += mp["rounds"] * (mp["ct_pct"] / 100.0)
            a["pistol_r"] += mp.get("pistol_r", 0)
            a["pistol_t_w"] += mp.get("pistol_r", 0) * (mp.get("pistol_t_pct", 0) / 100.0)
            a["pistol_ct_w"] += mp.get("pistol_r", 0) * (mp.get("pistol_ct_pct", 0) / 100.0)
            a["plant_a"] += mp.get("plant_a", 0)
            a["plant_a_w"] += mp.get("plant_a", 0) * (mp.get("plant_a_pct", 0) / 100.0)
            a["plant_b"] += mp.get("plant_b", 0)
            a["plant_b_w"] += mp.get("plant_b", 0) * (mp.get("plant_b_pct", 0) / 100.0)

    maps_all = []
    for mc, a in sorted(map_acc.items(), key=lambda x: (-x[1]["matches"], -x[1]["rounds"])):
        mp_p = []
        for p in players_all:
            pm = next((x for x in p["maps"] if x["map"] == mc), None)
            if pm and pm["rounds"] >= 15:
                mp_p.append({"id": p["id"], "name": p["name"], "avatar": p["avatar"], "team_id": p["team_id"], **pm})
        mp_p.sort(key=lambda x: (-x["rating"], -x["adr"]))
        maps_all.append({
            "map": mc, "map_name": a["map_name"], "map_name_zh": a["map_name_zh"],
            "matches": a["matches"], "rounds": a["rounds"],
            "t_pct": pct(a["t_w"], a["rounds"]), "ct_pct": pct(a["ct_w"], a["rounds"]),
            "pistol_t_pct": pct(a["pistol_t_w"], a["pistol_r"]), "pistol_ct_pct": pct(a["pistol_ct_w"], a["pistol_r"]),
            "pistol_r": a["pistol_r"], "plant_a": a["plant_a"], "plant_a_pct": pct(a["plant_a_w"], a["plant_a"]),
            "plant_b": a["plant_b"], "plant_b_pct": pct(a["plant_b_w"], a["plant_b"]),
            "t_ud_r": 0.0, "ct_ud_r": 0.0, "t_tactics": a["t_tactics"], "ct_tactics": a["ct_tactics"],
            "top_team": None, "top_player": mp_p[0] if mp_p else None,
        })

    tot_r = s3_ov["summary"]["total_rounds"] + s2_ov["summary"]["total_rounds"]
    tot_tw = s3_ov["summary"]["total_rounds"] * s3_ov["summary"]["t_win_pct"] / 100.0 + s2_ov["summary"]["total_rounds"] * s2_ov["summary"]["t_win_pct"] / 100.0

    def top_n(key_fn, n=5):
        pool = [p for p in players_all if p["rounds"] >= 20] or players_all
        ranked = sorted(pool, key=key_fn, reverse=True)[:n]
        return [
            {"id": p["id"], "name": p["name"], "avatar": p["avatar"], "team_id": p["team_id"], "rounds": p["rounds"],
             "rating": p["rating"], "adr": p["adr"], "kast": p["kast"], "kd": p["kd"], "hs_pct": p.get("hs_pct", 0.0),
             "impact": p["impact"], "opening_kills": p.get("opening_kills", 0), "fk_diff": p.get("fk_diff", 0),
             "clutches_won": p.get("clutches_won", 0), "flash_assists": p.get("flash_assists", 0),
             "ud_per_round": p.get("ud_per_round", 0.0), "awp_kills": p.get("awp_kills", 0),
             "mk3_plus": sum((p.get("multi_kills") or {}).get(k, 0) for k in ("k3", "k4", "k5"))}
            for p in ranked
        ]

    # Combined schedule (S2 completed first + S3 completed & upcoming)
    sched_s2_tagged = [{**x, "no": x["no"], "round": f"S2 · {x['round']}"} for x in s2_ov["schedule"]]
    sched_s3_tagged = [{**x, "no": 100 + x["no"], "round": f"S3 · {x['round']}"} for x in s3_ov["schedule"]]
    sched_all = sched_s2_tagged + sched_s3_tagged

    news_all = [
        {
            "id": "2026-annual-overview",
            "date": "2026-12-25",
            "category": "announcement",
            "category_label": "年度汇总",
            "featured": True,
            "kicker": "2026 年度数据总览 · S2 + S3 全量汇总",
            "title": f"2026 妹JOR 全年跨届汇总：涵盖 S2 (6月) 与 S3 (12月) 共 {s3_ov['summary']['parsed_matches'] + s2_ov['summary']['parsed_matches']} 场 / {tot_r} 回合数据",
            "hero_sub": f"31 位跨届主力两届数据已自动合并 · 当前 2026 全年榜首：{players_all[0]['name']} ({players_all[0]['rating']:.2f} Rating) · 可在顶部随时切换单届查看 →",
            "summary": "本站已整合 2026 年 6 月「妹力对决 S2」（22 场 / 35 图，总冠军：頔頔大大）与 12 月「鱼姚妹JOR S3」（42 场全完赛，总冠军：十分甜）两届赛事数据，支持按年份与届次自由切换查看。",
            "match_id": None,
            "tags": ["2026全年", "S2+S3", f"{len(players_all)}位选手"],
            "paragraphs": [
                f"本视图合并统计了 2026 年全年两届女子 CS2 大赛——6 月「CS2 妹力对决 S2」（8 队 40 人，22 场 35 图，总冠军：頔頔大大）与 12 月「鱼姚妹JOR S3」（12 队 60 人，已完赛 {s3_ov['summary']['parsed_matches']} 场，总冠军：十分甜），累计覆盖 {len(players_all)} 位选手与 {tot_r} 个有效回合。",
                "31 位同时征战 S2 与 S3 的跨届选手已自动完成身份归并，进入任一选手个人主页即可查看其 2026 全年综合 Rating、ADR、KAST、分图表现及 6 月 + 12 月完整战绩曲线。",
                "如需查看单届详细积分榜、赛制对阵树与单届奖金分配，可在页面顶部的「年份 / 届次」下拉框中一键切回「2026 · 妹JOR S3 (12月)」或「2026 · 妹力对决 S2 (6月)」。",
            ],
        },
        *s3_ov["news"][:8],
        *s2_ov["news"][:8],
    ]

    overview_all = {
        "generated_at": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "tournament": {
            **s3_ov["tournament"],
            "season_id": "2026-all",
            "year": "2026",
            "name": "2026 妹JOR 全年汇总 (S2 + S3)",
            "subtitle": "2026-06 妹力对决 S2 + 2026-12 鱼姚妹JOR S3 跨届合并统计",
            "dates": "2026-06-22 ~ 2026-12-30",
            "prize_pool": "¥300,000 (S2 ¥10万 + S3 ¥20万)",
            "status": "archive",
            "is_combined": True,
        },
        "summary": {
            "parsed_matches": s3_ov["summary"]["parsed_matches"] + s2_ov["summary"]["parsed_matches"],
            "total_scheduled": s3_ov["summary"]["total_scheduled"] + s2_ov["summary"]["total_scheduled"],
            "total_rounds": tot_r,
            "total_teams": len(teams_all),
            "total_players": len(players_all),
            "t_win_pct": pct(tot_tw, tot_r),
            "ct_win_pct": round(100.0 - pct(tot_tw, tot_r), 1),
        },
        "standings": s3_ov["standings"],
        "maps": maps_all,
        "tactics": s3_ov["tactics"],
        "weapons": s3_ov["weapons"],
        "highlights": {
            "top_rating": top_n(lambda p: (p["rating"], p["adr"])),
            "top_adr": top_n(lambda p: (p["adr"], p["rating"])),
            "top_kast": top_n(lambda p: (p["kast"], p["rating"])),
            "top_impact": top_n(lambda p: (p["impact"], p["rating"])),
            "top_hs": top_n(lambda p: (p.get("hs_pct", 0), p["kills"])),
            "top_opening": top_n(lambda p: (p.get("opening_kills", 0), p["rating"])),
            "top_clutch": top_n(lambda p: (p.get("clutches_won", 0), p["rating"])),
            "top_flash": top_n(lambda p: (p.get("flash_assists", 0), p["rating"])),
            "top_utility": top_n(lambda p: (p.get("ud_per_round", 0), p["rating"])),
            "top_awp": top_n(lambda p: (p.get("awp_kills", 0), p["rating"])),
            "top_multikill": top_n(lambda p: (sum((p.get("multi_kills") or {}).get(k, 0) for k in ("k3", "k4", "k5")), p["rating"])),
        },
        "news": news_all,
        "schedule": sched_all,
        "recent_matches": s3_ov["recent_matches"] + s2_ov["recent_matches"],
        "warnings": [],
    }

    with open(os.path.join(out_dir, "overview.json"), "w", encoding="utf-8") as f:
        json.dump(overview_all, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(out_dir, "teams.json"), "w", encoding="utf-8") as f:
        json.dump({"teams": teams_all}, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(out_dir, "players.json"), "w", encoding="utf-8") as f:
        json.dump({"players": players_all}, f, ensure_ascii=False, separators=(",", ":"))

    return overview_all


def main() -> None:
    s3_ov = json.load(open(os.path.join(WEB_DATA_DIR, "overview.json"), encoding="utf-8"))
    s3_tm = json.load(open(os.path.join(WEB_DATA_DIR, "teams.json"), encoding="utf-8"))
    s3_pl = json.load(open(os.path.join(WEB_DATA_DIR, "players.json"), encoding="utf-8"))
    s3_by_name = {p["name"]: p for p in s3_pl["players"]}

    s2_ov, s2_tm, s2_pl = build_s2_season(s3_by_name)
    all_ov = build_2026_combined(s3_ov, s3_tm, s3_pl, s2_ov, s2_tm, s2_pl)

    s3_team_names = {t["id"]: t["name"] for t in s3_tm.get("teams", [])}
    s3_gf = next((sc for sc in s3_ov.get("schedule", []) if sc.get("round") == "GF"), None)
    s3_done = bool(s3_gf and s3_gf.get("series_status") == "completed" and s3_gf.get("winner_id"))
    s3_champ = s3_team_names.get(s3_gf["winner_id"], "") if s3_done else ""

    seasons_manifest = {
        "default_season": "2026-s3",
        "years": [
            {"id": "all", "label": "全部年份"},
            {"id": "2026", "label": "2026 年"},
        ],
        "seasons": [
            {
                "id": "2026-s3",
                "year": "2026",
                "label": "2026 · 鱼姚妹JOR S3 (12月)",
                "short": "2026 S3",
                "dates": s3_ov["tournament"]["dates"],
                "prize_pool": s3_ov["tournament"]["prize_pool"],
                "status": "completed" if s3_done else "live",
                "status_label": "已完赛" if s3_done else "进行中",
                "data_prefix": "data",
                "matches": s3_ov["summary"]["parsed_matches"],
                "total_scheduled": s3_ov["summary"]["total_scheduled"],
                "rounds": s3_ov["summary"]["total_rounds"],
                "teams": s3_ov["summary"]["total_teams"],
                "players": s3_ov["summary"]["total_players"],
                "champion": s3_champ,
            },
            {
                "id": "2026-s2",
                "year": "2026",
                "label": "2026 · 妹力对决 S2 (6月)",
                "short": "2026 S2",
                "dates": s2_ov["tournament"]["dates"],
                "prize_pool": s2_ov["tournament"]["prize_pool"],
                "status": "completed",
                "status_label": "已完赛",
                "data_prefix": "data/seasons/2026-s2",
                "matches": s2_ov["summary"]["parsed_matches"],
                "total_scheduled": s2_ov["summary"]["total_scheduled"],
                "rounds": s2_ov["summary"]["total_rounds"],
                "teams": s2_ov["summary"]["total_teams"],
                "players": s2_ov["summary"]["total_players"],
                "champion": "頔頔大大",
            },
            {
                "id": "2026-all",
                "year": "2026",
                "label": "2026 全年汇总 (S2 + S3)",
                "short": "2026 全年",
                "dates": "2026-06-22 ~ 2026-12-30",
                "prize_pool": "¥300,000",
                "status": "archive",
                "status_label": "年度合并",
                "data_prefix": "data/seasons/2026-all",
                "matches": all_ov["summary"]["parsed_matches"],
                "total_scheduled": all_ov["summary"]["total_scheduled"],
                "rounds": all_ov["summary"]["total_rounds"],
                "teams": all_ov["summary"]["total_teams"],
                "players": all_ov["summary"]["total_players"],
                "champion": "",
            },
        ],
    }

    with open(os.path.join(WEB_DATA_DIR, "seasons.json"), "w", encoding="utf-8") as f:
        json.dump(seasons_manifest, f, ensure_ascii=False, indent=2)

    print(
        f"[DONE] S2 & 2026 全年汇总生成完毕：\n"
        f"  - 2026-s2 : {s2_ov['summary']['parsed_matches']} 场 / {s2_ov['summary']['total_maps']} 图 / {s2_ov['summary']['total_rounds']} 回合 | {s2_ov['summary']['total_teams']} 队 / {s2_ov['summary']['total_players']} 人\n"
        f"  - 2026-all: {all_ov['summary']['parsed_matches']} 场 / {all_ov['summary']['total_rounds']} 回合 | {all_ov['summary']['total_players']} 位去重选手\n"
        f"  - 清单已写入: {os.path.join(WEB_DATA_DIR, 'seasons.json')}"
    )


if __name__ == "__main__":
    main()
