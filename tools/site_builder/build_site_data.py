"""
build_site_data.py — 增量 Demo 扫描、缓存、聚合与静态分片 JSON 生成器
用法：
  python build_site_data.py
  python build_site_data.py --demo-dir "D:\\cs地图\\demo\\妹2" --out-dir "D:\\cs地图\\web\\data"
"""

import argparse
import hashlib
import json
import os
import re
import shutil
import tempfile
import time
import zipfile
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor, as_completed
from datetime import datetime

from parser_core import parse_demo_file
from rating_engine import compute_mei_rating_3, compute_radar_6, infer_role
from fetch_steam_avatars import sync_steam_avatars

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(BASE_DIR, "..", ".."))
DEFAULT_CONFIG = os.path.join(BASE_DIR, "config", "tournament.json")
DEFAULT_CACHE = os.path.join(BASE_DIR, "cache")
DEFAULT_DEMO_DIR = os.path.join(PROJECT_ROOT, "demo", "妹2")
DEFAULT_OUT_DIR = os.path.join(PROJECT_ROOT, "web", "data")


def file_sha256_fast(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while True:
            chunk = f.read(1024 * 1024)
            if not chunk:
                break
            h.update(chunk)
    return h.hexdigest()[:16]


CACHE_SCHEMA_VER = 7


def discover_demos(demo_dir: str, cache_dir: str) -> tuple[list, list]:
    """
    Scan demo_dir for .zip and .dem files, then merge any additional pre-parsed
    matches from cache_dir (synced via Git across multiple PCs), deduplicating
    by both cache_key and dem_name so multi-PC incremental builds never drop matches.
    Returns (unique_items, duplicate_warnings).
    """
    items = []
    seen_keys = {}
    seen_dems = {}
    dup_warnings = []

    if os.path.isdir(demo_dir):
        for fn in sorted(os.listdir(demo_dir)):
            full = os.path.join(demo_dir, fn)
            if not os.path.isfile(full):
                continue
            low = fn.lower()
            if low.endswith(".zip"):
                try:
                    with zipfile.ZipFile(full, "r") as zf:
                        dems = [zi for zi in zf.infolist() if zi.filename.lower().endswith(".dem")]
                        for zi in dems:
                            dem_base = os.path.basename(zi.filename)
                            key = f"{dem_base}_{zi.CRC:08x}_{zi.file_size}"
                            if key in seen_keys or dem_base in seen_dems:
                                prev = seen_keys.get(key) or seen_dems.get(dem_base)
                                dup_warnings.append(f"跳过重复 Demo：{fn} ({dem_base}) 与 {prev} 完全一致")
                                continue
                            seen_keys[key] = fn
                            seen_dems[dem_base] = fn
                            items.append({
                                "cache_key": key,
                                "kind": "zip",
                                "source_path": full,
                                "source_file": fn,
                                "source_size": os.path.getsize(full),
                                "zip_member": zi.filename,
                                "dem_name": dem_base,
                            })
                except zipfile.BadZipFile:
                    dup_warnings.append(f"压缩包损坏无法读取: {fn}")
            elif low.endswith(".dem"):
                sha = file_sha256_fast(full)
                key = f"{fn}_{sha}"
                if key in seen_keys or fn in seen_dems:
                    prev = seen_keys.get(key) or seen_dems.get(fn)
                    dup_warnings.append(f"跳过重复 Demo：{fn} 与 {prev} 内容一致")
                    continue
                seen_keys[key] = fn
                seen_dems[fn] = fn
                items.append({
                    "cache_key": key,
                    "kind": "dem",
                    "source_path": full,
                    "source_file": fn,
                    "source_size": os.path.getsize(full),
                    "zip_member": None,
                    "dem_name": fn,
                })

    # Merge Git-synced cache JSONs for matches whose raw .zip/.dem lives on another PC
    if os.path.isdir(cache_dir):
        for fn in sorted(os.listdir(cache_dir)):
            if not fn.lower().endswith(".json"):
                continue
            key = fn[:-5]
            if key in seen_keys:
                continue
            cache_path = os.path.join(cache_dir, fn)
            if not os.path.isfile(cache_path):
                continue
            try:
                with open(cache_path, "r", encoding="utf-8") as f:
                    cached = json.load(f)
                if not isinstance(cached, dict) or cached.get("schema_ver") != CACHE_SCHEMA_VER:
                    continue
                dem_base = str(cached.get("dem_name") or "").strip()
                if not dem_base or not cached.get("teams"):
                    continue
                if dem_base in seen_dems:
                    continue
                seen_keys[key] = f"cache/{fn}"
                seen_dems[dem_base] = f"cache/{fn}"
                items.append({
                    "cache_key": key,
                    "kind": "cache",
                    "source_path": cache_path,
                    "source_file": cached.get("source_file", ""),
                    "source_size": cached.get("source_size", 0),
                    "zip_member": None,
                    "dem_name": dem_base,
                })
            except Exception:
                continue

    if not items and not os.path.isdir(demo_dir):
        dup_warnings.append(f"Demo 目录不存在且无可用缓存: {demo_dir}")
    return items, dup_warnings


def _parse_job(item: dict, cache_dir: str) -> dict:
    if item["kind"] == "cache":
        with open(item["source_path"], "r", encoding="utf-8") as f:
            cached = json.load(f)
        cached["_from_cache"] = True
        cached["_cache_only"] = True
        return cached

    cache_path = os.path.join(cache_dir, f"{item['cache_key']}.json")
    if os.path.isfile(cache_path):
        try:
            with open(cache_path, "r", encoding="utf-8") as f:
                cached = json.load(f)
            if cached.get("schema_ver") == CACHE_SCHEMA_VER:
                cached["source_file"] = item["source_file"]
                cached["source_size"] = item.get("source_size", 0)
                cached["_from_cache"] = True
                cached["_cache_only"] = False
                return cached
        except Exception:
            pass

    if item["kind"] == "zip":
        tmp_dir = tempfile.mkdtemp(prefix="meijor_dem_")
        try:
            with zipfile.ZipFile(item["source_path"], "r") as zf:
                extracted = zf.extract(item["zip_member"], tmp_dir)
            parsed = parse_demo_file(extracted, item["dem_name"], item["source_file"])
        finally:
            shutil.rmtree(tmp_dir, ignore_errors=True)
    else:
        parsed = parse_demo_file(item["source_path"], item["dem_name"], item["source_file"])

    parsed["source_size"] = item.get("source_size", 0)
    os.makedirs(cache_dir, exist_ok=True)
    with open(cache_path, "w", encoding="utf-8") as f:
        json.dump(parsed, f, ensure_ascii=False)
    parsed["_from_cache"] = False
    parsed["_cache_only"] = False
    return parsed


def build_alias_lookup(teams_cfg: list) -> dict:
    alias_to_id = {}
    for t in teams_cfg:
        alias_to_id[t["id"].lower()] = t["id"]
        alias_to_id[t["name"].lower()] = t["id"]
        alias_to_id[t["slot"].lower()] = t["id"]
        for al in t.get("aliases", []):
            alias_to_id[al.lower()] = t["id"]
    return alias_to_id


def resolve_team_id(raw_name: str, alias_to_id: dict) -> str:
    if not raw_name:
        return "unknown"
    low = raw_name.strip().lower()
    if low in alias_to_id:
        return alias_to_id[low]
    for al, tid in alias_to_id.items():
        if al and (al in low or low in al):
            return tid
    return low


def _extract_map_hint(source_file: str) -> tuple[int, bool]:
    """Extract optional BO3/BO5 map number (1..5) and whether filename indicates Play-In/Playoffs."""
    src = str(source_file or "")
    m = re.search(r"(?:bo|map|g|图)\s*([1-5])", src, flags=re.I)
    if m:
        return int(m.group(1)), True
    if re.search(r"附加|入围|淘汰|八强|半决|季军|总决|playin|playoff", src, flags=re.I):
        return 0, True
    return 0, False


def match_schedule_entry(
    parsed: dict,
    schedule: list,
    slot_to_tid: dict,
    team_by_id: dict,
    alias_to_id: dict,
    used_group_nos: set,
) -> dict | None:
    raw_teams = list(parsed["teams"].keys())
    if len(raw_teams) < 2:
        return None
    tids = {resolve_team_id(t, alias_to_id) for t in raw_teams}
    _, is_playoff_hint = _extract_map_hint(parsed.get("source_file", ""))
    same_group = len({team_by_id.get(tid, {}).get("group") for tid in tids if tid in team_by_id}) == 1

    # 1. Group stage BO1: only when both teams share a group & filename has no BO3/playoff map tag
    if same_group and not is_playoff_hint:
        for sc in schedule:
            if sc["stage"] != "group" or sc["no"] in used_group_nos:
                continue
            ht = slot_to_tid.get(sc["home"])
            at = slot_to_tid.get(sc["away"])
            if ht and at and {ht, at} == tids:
                return sc

    # 2. Play-In / Playoffs BO3/BO5: match explicit home_id / away_id (multiple maps share the same schedule no)
    for sc in schedule:
        if sc["stage"] == "group":
            continue
        hid, aid = sc.get("home_id"), sc.get("away_id")
        if hid and aid and {hid, aid} == tids:
            return sc

    # 3. Fallback: match non-group slot by date from source_file (e.g. 2026.12.25)
    src_date = str(parsed.get("source_file", ""))[:10].replace(".", "-")
    for sc in schedule:
        if sc["stage"] != "group" and sc.get("date") == src_date and not (sc.get("home_id") and sc.get("away_id")):
            return sc
    return None


def main():
    ap = argparse.ArgumentParser(description="Build static JSON database for 妹JOR 数据台")
    ap.add_argument("--config", default=DEFAULT_CONFIG)
    ap.add_argument("--demo-dir", default=DEFAULT_DEMO_DIR)
    ap.add_argument("--cache-dir", default=DEFAULT_CACHE)
    ap.add_argument("--out-dir", default=DEFAULT_OUT_DIR)
    ap.add_argument("--no-avatar-sync", action="store_true", help="跳过联网拉取新 Steam 头像，仅使用本地已有缓存")
    args = ap.parse_args()

    web_root = os.path.dirname(os.path.abspath(args.out_dir))
    avatar_dir = os.path.join(web_root, "assets", "avatars")
    teams_asset_dir = os.path.join(web_root, "assets", "teams")

    t_start = time.time()
    with open(args.config, "r", encoding="utf-8") as f:
        cfg = json.load(f)

    tourn = cfg["tournament"]
    teams_cfg = cfg["teams"]
    schedule_cfg = cfg["schedule"]
    vetos_cfg = cfg.get("vetos", {})
    demo_links_cfg = cfg.get("demo_links", {}) or {}
    highlight_videos_cfg = cfg.get("highlight_videos", {}) or {}
    match_overrides_cfg = cfg.get("match_overrides", {}) or {}
    custom_news_cfg = cfg.get("custom_news", []) or []
    steamid_overrides = cfg.get("steamid_overrides", {})

    team_by_id = {t["id"]: t for t in teams_cfg}
    slot_to_tid = {t["slot"]: t["id"] for t in teams_cfg}
    alias_to_id = build_alias_lookup(teams_cfg)
    map_labels = tourn["map_labels"]
    map_labels_zh = tourn["map_labels_zh"]

    items, warnings = discover_demos(args.demo_dir, args.cache_dir)
    for w in warnings:
        print(f"[WARN] {w}")
    n_local = sum(1 for it in items if it["kind"] != "cache")
    n_git_cache = sum(1 for it in items if it["kind"] == "cache")
    print(f"[INFO] 发现 {len(items)} 场唯一对局（本机录像 {n_local} 场 + Git 缓存池合并 {n_git_cache} 场），开始增量构建...")

    parsed_matches = []
    if items:
        workers = min(6, max(1, len(items)))
        with ProcessPoolExecutor(max_workers=workers) as ex:
            futs = {ex.submit(_parse_job, it, args.cache_dir): it for it in items}
            for fut in as_completed(futs):
                res = fut.result()
                is_cache_only = res.pop("_cache_only", False)
                is_from_cache = res.pop("_from_cache", False)
                tag = "GIT-CACHE" if is_cache_only else ("CACHE" if is_from_cache else f"PARSE {res['parse_sec']}s")
                print(f"  [{tag}] {res['dem_name']} | {res['map']} | {res['teams']}")
                parsed_matches.append(res)

    # Collect all SteamIDs across parsed demos and sync local in-game Steam avatars
    all_steamids = []
    for pm in parsed_matches:
        for ps in pm.get("player_stats", {}).values():
            sid = str(ps.get("steamid", "") or "").strip()
            if sid.isdigit():
                all_steamids.append(sid)

    silhouette_asset = cfg.get("silhouette_asset", "assets/avatars/silhouette_female.jpg")
    silhouette_sids = {str(x).strip() for x in cfg.get("silhouette_steamids", [])}
    avatar_overrides = {str(k).strip(): v for k, v in (cfg.get("avatar_overrides") or {}).items()}
    sync_sids = [sid for sid in all_steamids if sid not in silhouette_sids and sid not in avatar_overrides]

    if args.no_avatar_sync:
        avatar_by_sid = {
            sid: f"assets/avatars/s_{sid}.jpg"
            for sid in set(sync_sids)
            if os.path.isfile(os.path.join(avatar_dir, f"s_{sid}.jpg"))
        }
    else:
        avatar_by_sid = sync_steam_avatars(sync_sids, avatar_dir)

    for sid in set(all_steamids):
        if sid in avatar_overrides:
            avatar_by_sid[sid] = avatar_overrides[sid]
        elif sid in silhouette_sids:
            avatar_by_sid[sid] = silhouette_asset

    def resolve_team_logo(tid: str) -> str | None:
        for ext in ("svg", "webp", "png"):
            if os.path.isfile(os.path.join(teams_asset_dir, f"{tid}.{ext}")):
                return f"assets/teams/{tid}.{ext}"
        return None

    # Sort matches chronologically by schedule number (or dem_name fallback)
    used_group_nos = set()
    single_maps = []
    for pm in sorted(parsed_matches, key=lambda x: x["dem_name"]):
        sc = match_schedule_entry(pm, schedule_cfg, slot_to_tid, team_by_id, alias_to_id, used_group_nos)
        if sc and sc["stage"] == "group":
            used_group_nos.add(sc["no"])
        raw_t = list(pm["teams"].keys())
        tid_map = {rt: resolve_team_id(rt, alias_to_id) for rt in raw_t}

        # Order team_a / team_b consistently with schedule home/away when available
        if sc and sc["stage"] == "group":
            ta_id = slot_to_tid[sc["home"]]
            tb_id = slot_to_tid[sc["away"]]
        elif sc and sc.get("home_id") and sc.get("away_id"):
            ta_id = sc["home_id"]
            tb_id = sc["away_id"]
        else:
            tids_sorted = sorted(tid_map.values())
            ta_id, tb_id = tids_sorted[0], tids_sorted[1]

        inv_tid = {v: k for k, v in tid_map.items()}
        ta_raw = inv_tid.get(ta_id, raw_t[0])
        tb_raw = inv_tid.get(tb_id, raw_t[1])

        score_a = int(pm["teams"].get(ta_raw, 0))
        score_b = int(pm["teams"].get(tb_raw, 0))
        winner_id = ta_id if score_a > score_b else tb_id
        loser_id = tb_id if winner_id == ta_id else ta_id

        map_hint_idx, _ = _extract_map_hint(pm.get("source_file", ""))
        match_id = f"m{sc['no']:02d}" if sc else f"x_{pm['dem_name'].replace('.dem', '')}"
        date_str = sc["date"] if sc else pm.get("source_file", "")[:10].replace(".", "-")
        time_str = sc["time"] if sc else "--:--"
        stage_key = sc["stage"] if sc else "playin"
        stage_lbl = sc["stage_label"] if sc else "附加晋级赛"
        round_lbl = sc["round"] if sc else "附加记录"
        group_lbl = sc["group"] if sc else None

        # Half scores mapped to team_a / team_b
        hs_clean = {}
        for hk, hdict in pm.get("half_scores", {}).items():
            hs_clean[hk] = {
                "a": int(hdict.get(ta_raw, 0)),
                "b": int(hdict.get(tb_raw, 0)),
            }

        # Coaches mapped to ta_id / tb_id
        coaches_clean = {
            ta_id: pm.get("coaches", {}).get(ta_raw) or team_by_id.get(ta_id, {}).get("coach", ""),
            tb_id: pm.get("coaches", {}).get(tb_raw) or team_by_id.get(tb_id, {}).get("coach", ""),
        }

        # Normalize player rows for this match
        def player_key(ps: dict) -> str:
            sid = ps.get("steamid", "")
            return f"s_{sid}" if sid else f"n_{ps['name']}"

        match_players = {ta_id: [], tb_id: []}
        name_to_pid = {}
        for pnm, ps in pm["player_stats"].items():
            ptid = tid_map.get(ps["team"], resolve_team_id(ps["team"], alias_to_id))
            pid = player_key(ps)
            disp_name = steamid_overrides.get(ps.get("steamid", ""), ps["name"])
            name_to_pid[pnm] = (pid, disp_name, ptid)
            rmet = compute_mei_rating_3(
                rounds=ps["rounds"], kills=ps["kills"], deaths=ps["deaths"], assists=ps["assists"],
                damage=ps["damage"], kast_rounds=ps["kast_rounds"], swing_sum=ps.get("swing_sum", 0.0),
                eco_kills=ps.get("eco_kills"), eco_deaths=ps.get("eco_deaths"),
                eco_damage=ps.get("eco_damage"), eco_kast=ps.get("eco_kast"),
                mk_rounds=ps.get("mk_rounds", ps["k2"] + ps["k3"] + ps["k4"] + ps["k5"]),
                eco_mk_rounds=ps.get("eco_mk_rounds"), eco_mk_pts=ps.get("eco_mk_pts"),
                side="ALL", t_rounds=ps["t_rounds"], ct_rounds=ps["ct_rounds"],
            )
            t_met = compute_mei_rating_3(
                rounds=ps["t_rounds"], kills=ps["t_kills"], deaths=ps["t_deaths"], assists=ps["t_assists"],
                damage=ps["t_damage"], kast_rounds=ps["t_kast_rounds"], swing_sum=ps.get("t_swing_sum", 0.0),
                eco_kills=ps.get("t_eco_kills"), eco_deaths=ps.get("t_eco_deaths"),
                eco_damage=ps.get("t_eco_damage"), eco_kast=ps.get("t_eco_kast"),
                mk_rounds=ps.get("t_mk_rounds", 0),
                eco_mk_rounds=ps.get("t_eco_mk_rounds"), eco_mk_pts=ps.get("t_eco_mk_pts"),
                side="T", t_rounds=ps["t_rounds"], ct_rounds=0,
            )
            ct_met = compute_mei_rating_3(
                rounds=ps["ct_rounds"], kills=ps["ct_kills"], deaths=ps["ct_deaths"], assists=ps["ct_assists"],
                damage=ps["ct_damage"], kast_rounds=ps["ct_kast_rounds"], swing_sum=ps.get("ct_swing_sum", 0.0),
                eco_kills=ps.get("ct_eco_kills"), eco_deaths=ps.get("ct_eco_deaths"),
                eco_damage=ps.get("ct_eco_damage"), eco_kast=ps.get("ct_eco_kast"),
                mk_rounds=ps.get("ct_mk_rounds", 0),
                eco_mk_rounds=ps.get("ct_eco_mk_rounds"), eco_mk_pts=ps.get("ct_eco_mk_pts"),
                side="CT", t_rounds=0, ct_rounds=ps["ct_rounds"],
            )
            swing_all = rmet["swing"]
            swing_t = t_met["swing"]
            swing_ct = ct_met["swing"]
            row = {
                "id": pid,
                "steamid": ps.get("steamid", ""),
                "avatar": avatar_by_sid.get(ps.get("steamid", ""), None),
                "name": disp_name,
                "team_id": ptid,
                "rounds": ps["rounds"],
                "t_rounds": ps["t_rounds"],
                "ct_rounds": ps["ct_rounds"],
                "kills": ps["kills"],
                "deaths": ps["deaths"],
                "diff": ps["kills"] - ps["deaths"],
                "assists": ps["assists"],
                "flash_assists": ps["flash_assists"],
                "hs_kills": ps["hs_kills"],
                "hs_pct": round((ps["hs_kills"] / ps["kills"] * 100.0) if ps["kills"] > 0 else 0.0, 1),
                "damage": ps["damage"],
                "adr": rmet["adr"],
                "kast": rmet["kast"],
                "kd": rmet["kd"],
                "impact": rmet["impact"],
                "swing": swing_all,
                "rating": rmet["rating"],
                "t_rating": t_met["rating"],
                "ct_rating": ct_met["rating"],
                "eco": rmet["eco"],
                "sub_ratings": rmet["sub_ratings"],
                "sides": {
                    "T": {
                        "rounds": ps["t_rounds"], "kills": ps["t_kills"], "deaths": ps["t_deaths"],
                        "diff": ps["t_kills"] - ps["t_deaths"], "assists": ps["t_assists"],
                        "adr": t_met["adr"], "kast": t_met["kast"], "swing": swing_t, "rating": t_met["rating"],
                        "eco": t_met["eco"], "ok": ps["t_ok"], "od": ps["t_od"],
                    },
                    "CT": {
                        "rounds": ps["ct_rounds"], "kills": ps["ct_kills"], "deaths": ps["ct_deaths"],
                        "diff": ps["ct_kills"] - ps["ct_deaths"], "assists": ps["ct_assists"],
                        "adr": ct_met["adr"], "kast": ct_met["kast"], "swing": swing_ct, "rating": ct_met["rating"],
                        "eco": ct_met["eco"], "ok": ps["ct_ok"], "od": ps["ct_od"],
                    },
                },
                "util_damage": ps["util_damage"],
                "ud_per_round": round(ps["util_damage"] / max(1, ps["rounds"]), 1),
                "opening_kills": ps["opening_kills"],
                "opening_deaths": ps["opening_deaths"],
                "fk_diff": ps["opening_kills"] - ps["opening_deaths"],
                "awp_kills": ps["awp_kills"],
                "trade_kills": ps["trade_kills"],
                "traded_deaths": ps["traded_deaths"],
                "clutches_won": ps["clutches_won"],
                "clutches_att": ps["clutches_att"],
                "k2": ps["k2"],
                "k3": ps["k3"],
                "k4": ps["k4"],
                "k5": ps["k5"],
                "smokes": ps.get("smokes", 0),
                "flashes": ps.get("flashes", 0),
                "mollies": ps.get("mollies", 0),
                "hes": ps.get("hes", 0),
                "weapons": ps.get("weapons", {}),
                "raw_stats": ps,
            }
            if ptid in match_players:
                match_players[ptid].append(row)

        for k in match_players:
            match_players[k].sort(key=lambda r: (-r["rating"], -r["kills"]))

        # MVP of this match (highest rating on winning team, fallback overall)
        win_rows = match_players.get(winner_id) or (match_players[ta_id] + match_players[tb_id])
        mvp_row = win_rows[0] if win_rows else None

        # Normalize rounds & build per-match tactical summary
        tact = {
            ta_id: {"t_r": 0, "t_w": 0, "ct_r": 0, "ct_w": 0, "pistol_r": 0, "pistol_w": 0,
                    "t_def_r": 0, "t_def_w": 0, "t_set_r": 0, "t_set_w": 0, "t_frc_r": 0, "t_frc_w": 0,
                    "ct_def_r": 0, "ct_def_w": 0, "ct_set_r": 0, "ct_set_w": 0, "ct_frc_r": 0, "ct_frc_w": 0,
                    "plant_a": 0, "plant_a_w": 0, "plant_b": 0, "plant_b_w": 0,
                    "retake_att": 0, "retake_w": 0, "t_ud": 0, "ct_ud": 0, "flashes": 0, "smokes": 0, "mollies": 0},
            tb_id: {"t_r": 0, "t_w": 0, "ct_r": 0, "ct_w": 0, "pistol_r": 0, "pistol_w": 0,
                    "t_def_r": 0, "t_def_w": 0, "t_set_r": 0, "t_set_w": 0, "t_frc_r": 0, "t_frc_w": 0,
                    "ct_def_r": 0, "ct_def_w": 0, "ct_set_r": 0, "ct_set_w": 0, "ct_frc_r": 0, "ct_frc_w": 0,
                    "plant_a": 0, "plant_a_w": 0, "plant_b": 0, "plant_b_w": 0,
                    "retake_att": 0, "retake_w": 0, "t_ud": 0, "ct_ud": 0, "flashes": 0, "smokes": 0, "mollies": 0},
        }
        rounds_clean = []
        for rd in pm["rounds"]:
            t_tid = tid_map.get(rd["t_team"], ta_id)
            ct_tid = tid_map.get(rd["ct_team"], tb_id)
            w_tid = tid_map.get(rd["winner_team"], t_tid if rd["winner_side"] == "T" else ct_tid)
            t_won = (rd["winner_side"] == "T")

            if t_tid in tact:
                st = tact[t_tid]
                st["t_r"] += 1
                if t_won:
                    st["t_w"] += 1
                st["t_ud"] += rd["t_ud"]
                st["flashes"] += rd["t_flashes"]
                st["smokes"] += rd["t_smokes"]
                st["mollies"] += rd["t_mollies"]
                if rd["t_bucket"] == "Pistol":
                    st["pistol_r"] += 1
                    if t_won:
                        st["pistol_w"] += 1
                elif rd["t_bucket"] == "Default":
                    st["t_def_r"] += 1
                    if t_won:
                        st["t_def_w"] += 1
                elif rd["t_bucket"] == "SetStrat":
                    st["t_set_r"] += 1
                    if t_won:
                        st["t_set_w"] += 1
                elif rd["t_bucket"] == "Force_HalfBuy":
                    st["t_frc_r"] += 1
                    if t_won:
                        st["t_frc_w"] += 1
                if rd["plant_site"] == "A":
                    st["plant_a"] += 1
                    if t_won:
                        st["plant_a_w"] += 1
                elif rd["plant_site"] == "B":
                    st["plant_b"] += 1
                    if t_won:
                        st["plant_b_w"] += 1

            if ct_tid in tact:
                sc_t = tact[ct_tid]
                sc_t["ct_r"] += 1
                if not t_won:
                    sc_t["ct_w"] += 1
                sc_t["ct_ud"] += rd["ct_ud"]
                sc_t["flashes"] += rd["ct_flashes"]
                sc_t["smokes"] += rd["ct_smokes"]
                sc_t["mollies"] += rd["ct_mollies"]
                if rd["ct_bucket"] == "Pistol":
                    sc_t["pistol_r"] += 1
                    if not t_won:
                        sc_t["pistol_w"] += 1
                elif rd["ct_bucket"] == "Default":
                    sc_t["ct_def_r"] += 1
                    if not t_won:
                        sc_t["ct_def_w"] += 1
                elif rd["ct_bucket"] == "SetStrat":
                    sc_t["ct_set_r"] += 1
                    if not t_won:
                        sc_t["ct_set_w"] += 1
                elif rd["ct_bucket"] == "Force_HalfBuy":
                    sc_t["ct_frc_r"] += 1
                    if not t_won:
                        sc_t["ct_frc_w"] += 1
                if rd["plant_site"] in ("A", "B"):
                    sc_t["retake_att"] += 1
                    if not t_won:
                        sc_t["retake_w"] += 1

            ok = rd.get("opening_kill")
            ok_clean = None
            if ok:
                a_disp = name_to_pid.get(ok["atk"], (None, ok["atk"], None))[1]
                v_disp = name_to_pid.get(ok["vic"], (None, ok["vic"], None))[1]
                ok_clean = {
                    "atk": a_disp,
                    "atk_side": ok["atk_side"],
                    "vic": v_disp,
                    "wpn": ok["wpn"],
                    "hs": ok["hs"],
                    "sec": ok["sec"],
                }

            cw = rd.get("clutch_win")
            cw_clean = None
            if cw:
                c_disp = name_to_pid.get(cw["player"], (None, cw["player"], None))[1]
                cw_clean = {"player": c_disp, "side": cw["side"], "vs": cw["vs"]}

            rounds_clean.append({
                "round": rd["round"],
                "half": rd["half"],
                "t_team_id": t_tid,
                "ct_team_id": ct_tid,
                "winner_side": rd["winner_side"],
                "winner_team_id": w_tid,
                "reason": rd["reason"],
                "duration_sec": rd["duration_sec"],
                "t_buy": rd["t_buy"]["sub"],
                "t_tier": rd["t_buy"]["tier"],
                "t_equip": rd["t_buy"]["total_equip"],
                "ct_buy": rd["ct_buy"]["sub"],
                "ct_tier": rd["ct_buy"]["tier"],
                "ct_equip": rd["ct_buy"]["total_equip"],
                "t_bucket": rd["t_bucket"],
                "t_sub": rd["t_sub"],
                "t_form": rd["t_form_16"],
                "ct_bucket": rd["ct_bucket"],
                "ct_sub": rd["ct_sub"],
                "ct_setup": rd["ct_setup_16"],
                "plant_site": rd["plant_site"],
                "plant_sec": rd["plant_sec"],
                "t_ud": rd["t_ud"],
                "ct_ud": rd["ct_ud"],
                "opening_kill": ok_clean,
                "clutch_win": cw_clean,
                "multi_kills": [
                    {"player": name_to_pid.get(mk["player"], (None, mk["player"], None))[1], "kills": mk["kills"]}
                    for mk in rd.get("multi_kills", [])
                ],
            })

        # Build 5v5 kill matrix keyed by player IDs
        km_a_vs_b = {}
        for pa in match_players[ta_id]:
            pa_raw = pa["raw_stats"]["name"]
            km_a_vs_b[pa["id"]] = {}
            for pb in match_players[tb_id]:
                pb_raw = pb["raw_stats"]["name"]
                ab = int(pm.get("kill_matrix", {}).get(pa_raw, {}).get(pb_raw, 0))
                ba = int(pm.get("kill_matrix", {}).get(pb_raw, {}).get(pa_raw, 0))
                km_a_vs_b[pa["id"]][pb["id"]] = [ab, ba]

        # Build 3K / 4K / 5K highlights metadata (supports Bilibili BV / MP4 video links & local CS2 auto-recorder)
        raw_hl_list = pm.get("highlights_3k", [])
        round_hl_counts = Counter(raw_hl["round"] for raw_hl in raw_hl_list)
        hl_meta_list = []
        for idx_h, raw_hl in enumerate(raw_hl_list):
            p_raw = raw_hl["player"]
            pid_h, disp_h, ptid_h = name_to_pid.get(p_raw, (f"n_{p_raw}", p_raw, ta_id))
            rnum_h = raw_hl["round"]
            hl_id = f"{match_id}_r{rnum_h}_{idx_h}"
            clip_key = f"{match_id}_r{rnum_h}_{disp_h}" if round_hl_counts[rnum_h] > 1 else f"{match_id}_r{rnum_h}"
            v_cfg = (
                highlight_videos_cfg.get(f"{match_id}_r{rnum_h}_{disp_h}")
                or highlight_videos_cfg.get(f"{match_id}_r{rnum_h}")
                or highlight_videos_cfg.get(hl_id)
                or ""
            )
            video_url = v_cfg.get("url", "") if isinstance(v_cfg, dict) else str(v_cfg or "")
            video_title = v_cfg.get("title", "") if isinstance(v_cfg, dict) else ""
            sid_h = str(raw_hl.get("steamid", "") or "").strip()
            acc_id = int(sid_h) - 76561197960265728 if sid_h.isdigit() and int(sid_h) > 76561197960265728 else None

            kills_tl = []
            for ke in raw_hl.get("kills_timeline", []):
                v_disp = name_to_pid.get(ke["vic"], (None, ke["vic"], None))[1]
                kills_tl.append({
                    "t": ke["t"],
                    "vic": v_disp,
                    "vic_side": ke["vic_side"],
                    "wpn": ke["wpn"],
                    "hs": ke["hs"],
                    "noscope": ke.get("noscope", False),
                    "thrusmoke": ke.get("thrusmoke", False),
                    "pen": ke.get("pen", False),
                })

            hl_meta_list.append({
                "id": hl_id,
                "clip_key": clip_key,
                "round": rnum_h,
                "player_id": pid_h,
                "player_name": disp_h,
                "raw_name": p_raw,
                "steamid": sid_h,
                "account_id": acc_id,
                "avatar": avatar_by_sid.get(sid_h, None),
                "team_id": ptid_h,
                "side": raw_hl["side"],
                "kills": raw_hl["kills"],
                "weapons": raw_hl["weapons"],
                "hs_count": raw_hl["hs_count"],
                "noscope_count": raw_hl.get("noscope_count", 0),
                "thrusmoke_count": raw_hl.get("thrusmoke_count", 0),
                "pen_count": raw_hl.get("pen_count", 0),
                "is_clutch": raw_hl.get("is_clutch", False),
                "clutch_vs": raw_hl.get("clutch_vs", 0),
                "start_tick": raw_hl["start_tick"],
                "end_tick": raw_hl["end_tick"],
                "duration_sec": raw_hl["duration_sec"],
                "kills_timeline": kills_tl,
                "video_url": video_url,
                "video_title": video_title,
            })

        hl_meta_list.sort(key=lambda x: (-x["kills"], -int(bool(x["video_url"])), -int(x["is_clutch"]), x["round"]))

        raw_score_a, raw_score_b = score_a, score_b
        ruling_badge = ""
        ruling_note = ""
        ov_m = match_overrides_cfg.get(match_id)
        if isinstance(ov_m, dict):
            if "score_a" in ov_m:
                score_a = int(ov_m["score_a"])
            if "score_b" in ov_m:
                score_b = int(ov_m["score_b"])
            if ov_m.get("winner_id"):
                winner_id = ov_m["winner_id"]
                loser_id = ov_m.get("loser_id") or (tb_id if winner_id == ta_id else ta_id)
            else:
                winner_id = ta_id if score_a > score_b else tb_id
                loser_id = tb_id if winner_id == ta_id else ta_id
            if isinstance(ov_m.get("half_scores"), dict):
                hs_clean = ov_m["half_scores"]
            ruling_badge = str(ov_m.get("ruling_badge", "") or "")
            ruling_note = str(ov_m.get("ruling_note", "") or "")

        single_maps.append({
            "id": match_id,
            "schedule_no": sc["no"] if sc else 999,
            "map_hint_idx": map_hint_idx,
            "date": date_str,
            "time": time_str,
            "stage": stage_key,
            "stage_label": stage_lbl,
            "round_label": round_lbl,
            "group": group_lbl,
            "bo": sc["bo"] if sc else "BO1",
            "map": pm["map"],
            "map_name": map_labels.get(pm["map"], pm["map"]),
            "map_name_zh": map_labels_zh.get(pm["map"], pm["map"]),
            "total_rounds": pm["total_rounds"],
            "team_a_id": ta_id,
            "team_b_id": tb_id,
            "score_a": score_a,
            "score_b": score_b,
            "raw_score_a": raw_score_a if ruling_note else None,
            "raw_score_b": raw_score_b if ruling_note else None,
            "ruling_badge": ruling_badge or None,
            "ruling_note": ruling_note or None,
            "winner_id": winner_id,
            "loser_id": loser_id,
            "half_scores": hs_clean,
            "coaches": coaches_clean,
            "mvp": {
                "id": mvp_row["id"],
                "name": mvp_row["name"],
                "avatar": mvp_row.get("avatar"),
                "team_id": mvp_row["team_id"],
                "rating": mvp_row["rating"],
            } if mvp_row else None,
            "players": match_players,
            "tactics": tact,
            "kill_matrix": km_a_vs_b,
            "rounds": rounds_clean,
            "highlights": hl_meta_list,
            "veto": vetos_cfg.get(match_id) or None,
            "dem_name": pm["dem_name"],
            "source_file": pm.get("source_file", ""),
            "source_size_mb": round(pm.get("source_size", 0) / (1024 * 1024), 1),
            "demo_url": demo_links_cfg.get(match_id, ""),
            "series_status": "completed",
        })

    # Merge BO3 / BO5 Play-In & Playoff series sharing the same schedule_no into unified series objects
    grouped_series = defaultdict(list)
    for sm in single_maps:
        gkey = (sm["schedule_no"], sm["id"]) if sm["schedule_no"] < 999 else (999, sm["dem_name"])
        grouped_series[gkey].append(sm)

    enriched_matches = []
    for _, sm_list in grouped_series.items():
        if len(sm_list) == 1 and sm_list[0]["bo"] == "BO1":
            enriched_matches.append(sm_list[0])
            continue

        if all(x["map_hint_idx"] > 0 for x in sm_list):
            sm_list.sort(key=lambda x: (x["map_hint_idx"], x["dem_name"]))
        else:
            sm_list.sort(key=lambda x: x["dem_name"])
        base = sm_list[0]
        ta_id, tb_id = base["team_a_id"], base["team_b_id"]
        bo_str = base["bo"]
        win_need = 3 if bo_str == "BO5" else (2 if bo_str == "BO3" else 1)

        maps_detail = []
        demos_list = []
        series_tact = {
            ta_id: {k: 0 for k in base["tactics"][ta_id]},
            tb_id: {k: 0 for k in base["tactics"][tb_id]},
        }
        series_km = defaultdict(lambda: defaultdict(lambda: [0, 0]))
        series_hl = []
        series_p_raw = {ta_id: {}, tb_id: {}}

        int_pflds = [
            "rounds", "t_rounds", "ct_rounds", "kills", "t_kills", "ct_kills",
            "deaths", "t_deaths", "ct_deaths", "assists", "t_assists", "ct_assists",
            "flash_assists", "hs_kills", "damage", "t_damage", "ct_damage", "util_damage",
            "opening_kills", "opening_deaths", "t_ok", "t_od", "ct_ok", "ct_od",
            "awp_kills", "trade_kills", "traded_deaths",
            "clutches_won", "t_clutches_won", "ct_clutches_won", "clutches_att",
            "clutch_1v1", "clutch_1v2", "clutch_1v3", "clutch_1v4", "clutch_1v5",
            "k2", "k3", "k4", "k5", "mk_rounds", "t_mk_rounds", "ct_mk_rounds",
            "kast_rounds", "t_kast_rounds", "ct_kast_rounds",
            "smokes", "flashes", "mollies", "hes",
        ]
        flt_pflds = [
            "eco_kills", "t_eco_kills", "ct_eco_kills",
            "eco_deaths", "t_eco_deaths", "ct_eco_deaths",
            "eco_damage", "t_eco_damage", "ct_eco_damage",
            "eco_kast", "t_eco_kast", "ct_eco_kast",
            "eco_mk_rounds", "t_eco_mk_rounds", "ct_eco_mk_rounds",
            "eco_mk_pts", "t_eco_mk_pts", "ct_eco_mk_pts",
            "swing_sum", "t_swing_sum", "ct_swing_sum",
        ]

        for m_idx, sm in enumerate(sm_list, 1):
            maps_detail.append({
                "map_no": m_idx,
                "map": sm["map"],
                "map_name": sm["map_name"],
                "map_name_zh": sm["map_name_zh"],
                "bp_act": "",
                "score_a": sm["score_a"],
                "score_b": sm["score_b"],
                "winner_id": sm["winner_id"],
                "total_rounds": sm["total_rounds"],
                "half_scores": sm["half_scores"],
                "rounds": sm["rounds"],
                "players": sm["players"],
                "kill_matrix": sm["kill_matrix"],
                "dem_name": sm["dem_name"],
                "source_file": sm["source_file"],
                "source_size_mb": sm["source_size_mb"],
            })
            demos_list.append({
                "map_no": m_idx,
                "map_name": sm["map_name"],
                "dem_name": sm["dem_name"],
                "source_file": sm["source_file"],
                "source_size_mb": sm["source_size_mb"],
            })
            for tid in (ta_id, tb_id):
                for tk, tv in sm["tactics"][tid].items():
                    series_tact[tid][tk] += tv
                for pr in sm["players"][tid]:
                    pid = pr["id"]
                    raw = pr["raw_stats"]
                    if pid not in series_p_raw[tid]:
                        series_p_raw[tid][pid] = {
                            "id": pid, "steamid": pr["steamid"], "avatar": pr.get("avatar"),
                            "name": pr["name"], "team_id": tid, "weapons": Counter(),
                            **{f: 0 for f in int_pflds}, **{f: 0.0 for f in flt_pflds},
                        }
                    acc = series_p_raw[tid][pid]
                    for f in int_pflds:
                        acc[f] += int(raw.get(f, 0))
                    for f in flt_pflds:
                        acc[f] += float(raw.get(f, 0.0))
                    for wpn, cnt in raw.get("weapons", {}).items():
                        acc["weapons"][wpn] += cnt
            for pid_a, opp_d in sm["kill_matrix"].items():
                for pid_b, (ab, ba) in opp_d.items():
                    series_km[pid_a][pid_b][0] += ab
                    series_km[pid_a][pid_b][1] += ba
            for hl in sm["highlights"]:
                hl_copy = dict(hl)
                hl_copy["id"] = f"{base['id']}_m{m_idx}_r{hl['round']}_{hl['player_id']}"
                hl_copy["map_no"] = m_idx
                hl_copy["map_name"] = sm["map_name"]
                series_hl.append(hl_copy)

        series_players = {ta_id: [], tb_id: []}
        for tid in (ta_id, tb_id):
            for pid, acc in series_p_raw[tid].items():
                rmet = compute_mei_rating_3(
                    rounds=acc["rounds"], kills=acc["kills"], deaths=acc["deaths"], assists=acc["assists"],
                    damage=acc["damage"], kast_rounds=acc["kast_rounds"], swing_sum=acc["swing_sum"],
                    eco_kills=acc["eco_kills"], eco_deaths=acc["eco_deaths"],
                    eco_damage=acc["eco_damage"], eco_kast=acc["eco_kast"],
                    mk_rounds=acc["mk_rounds"], eco_mk_rounds=acc["eco_mk_rounds"], eco_mk_pts=acc["eco_mk_pts"],
                    side="ALL", t_rounds=acc["t_rounds"], ct_rounds=acc["ct_rounds"],
                )
                t_met = compute_mei_rating_3(
                    rounds=acc["t_rounds"], kills=acc["t_kills"], deaths=acc["t_deaths"], assists=acc["t_assists"],
                    damage=acc["t_damage"], kast_rounds=acc["t_kast_rounds"], swing_sum=acc["t_swing_sum"],
                    eco_kills=acc["t_eco_kills"], eco_deaths=acc["t_eco_deaths"],
                    eco_damage=acc["t_eco_damage"], eco_kast=acc["t_eco_kast"],
                    mk_rounds=acc["t_mk_rounds"], eco_mk_rounds=acc["t_eco_mk_rounds"], eco_mk_pts=acc["t_eco_mk_pts"],
                    side="T", t_rounds=acc["t_rounds"], ct_rounds=0,
                )
                ct_met = compute_mei_rating_3(
                    rounds=acc["ct_rounds"], kills=acc["ct_kills"], deaths=acc["ct_deaths"], assists=acc["ct_assists"],
                    damage=acc["ct_damage"], kast_rounds=acc["ct_kast_rounds"], swing_sum=acc["ct_swing_sum"],
                    eco_kills=acc["ct_eco_kills"], eco_deaths=acc["ct_eco_deaths"],
                    eco_damage=acc["ct_eco_damage"], eco_kast=acc["ct_eco_kast"],
                    mk_rounds=acc["ct_mk_rounds"], eco_mk_rounds=acc["ct_eco_mk_rounds"], eco_mk_pts=acc["ct_eco_mk_pts"],
                    side="CT", t_rounds=0, ct_rounds=acc["ct_rounds"],
                )
                acc_raw = dict(acc)
                acc_raw["weapons"] = dict(acc["weapons"].most_common(8))
                series_players[tid].append({
                    "id": pid, "steamid": acc["steamid"], "avatar": acc["avatar"],
                    "name": acc["name"], "team_id": tid,
                    "rounds": acc["rounds"], "t_rounds": acc["t_rounds"], "ct_rounds": acc["ct_rounds"],
                    "kills": acc["kills"], "deaths": acc["deaths"], "diff": acc["kills"] - acc["deaths"],
                    "assists": acc["assists"], "flash_assists": acc["flash_assists"],
                    "hs_kills": acc["hs_kills"],
                    "hs_pct": round((acc["hs_kills"] / acc["kills"] * 100.0) if acc["kills"] > 0 else 0.0, 1),
                    "damage": acc["damage"], "adr": rmet["adr"], "kast": rmet["kast"], "kd": rmet["kd"],
                    "impact": rmet["impact"], "swing": rmet["swing"],
                    "rating": rmet["rating"], "t_rating": t_met["rating"], "ct_rating": ct_met["rating"],
                    "eco": rmet["eco"], "sub_ratings": rmet["sub_ratings"],
                    "sides": {
                        "T": {
                            "rounds": acc["t_rounds"], "kills": acc["t_kills"], "deaths": acc["t_deaths"],
                            "diff": acc["t_kills"] - acc["t_deaths"], "assists": acc["t_assists"],
                            "adr": t_met["adr"], "kast": t_met["kast"], "swing": t_met["swing"], "rating": t_met["rating"],
                            "eco": t_met["eco"], "ok": acc["t_ok"], "od": acc["t_od"],
                        },
                        "CT": {
                            "rounds": acc["ct_rounds"], "kills": acc["ct_kills"], "deaths": acc["ct_deaths"],
                            "diff": acc["ct_kills"] - acc["ct_deaths"], "assists": acc["ct_assists"],
                            "adr": ct_met["adr"], "kast": ct_met["kast"], "swing": ct_met["swing"], "rating": ct_met["rating"],
                            "eco": ct_met["eco"], "ok": acc["ct_ok"], "od": acc["ct_od"],
                        },
                    },
                    "util_damage": acc["util_damage"],
                    "ud_per_round": round(acc["util_damage"] / max(1, acc["rounds"]), 1),
                    "opening_kills": acc["opening_kills"], "opening_deaths": acc["opening_deaths"],
                    "fk_diff": acc["opening_kills"] - acc["opening_deaths"],
                    "awp_kills": acc["awp_kills"], "trade_kills": acc["trade_kills"], "traded_deaths": acc["traded_deaths"],
                    "clutches_won": acc["clutches_won"], "clutches_att": acc["clutches_att"],
                    "k2": acc["k2"], "k3": acc["k3"], "k4": acc["k4"], "k5": acc["k5"],
                    "smokes": acc["smokes"], "flashes": acc["flashes"], "mollies": acc["mollies"], "hes": acc["hes"],
                    "weapons": acc_raw["weapons"],
                    "raw_stats": acc_raw,
                })
            series_players[tid].sort(key=lambda r: (-r["rating"], -r["kills"]))

        s_score_a = sum(1 for md in maps_detail if md["winner_id"] == ta_id)
        s_score_b = sum(1 for md in maps_detail if md["winner_id"] == tb_id)
        s_done = max(s_score_a, s_score_b) >= win_need
        if s_score_a > s_score_b:
            s_win, s_lose = ta_id, tb_id
        elif s_score_b > s_score_a:
            s_win, s_lose = tb_id, ta_id
        else:
            s_win, s_lose = None, None

        mvp_pool = series_players.get(s_win) if s_win else (series_players[ta_id] + series_players[tb_id])
        mvp_s = sorted(mvp_pool, key=lambda r: (-r["rating"], -r["kills"]))[0] if mvp_pool else None
        km_s_clean = {pa: dict(pb_d) for pa, pb_d in series_km.items()}
        series_hl.sort(key=lambda x: (-x["kills"], -int(bool(x["video_url"])), -int(x["is_clutch"]), x.get("map_no", 1), x["round"]))

        map_label_s = f"{bo_str} · 图1 {base['map_name']}" if len(maps_detail) == 1 else f"{bo_str} ({len(maps_detail)}图)"
        map_zh_s = " · ".join(f"{md['map_name']} {md['score_a']}:{md['score_b']}" for md in maps_detail)

        series_veto = vetos_cfg.get(base["id"]) or None
        planned_maps = []
        if isinstance(series_veto, list):
            for vline in series_veto:
                vlow = str(vline).lower()
                is_decider = any(k in vlow for k in ("left", "决胜图", "decider"))
                is_pick_line = is_decider or any(k in vlow for k in ("pick", "选图"))
                if not is_pick_line:
                    continue
                matched_code = None
                for mc, ml in map_labels.items():
                    ml_zh = map_labels_zh.get(mc, "")
                    if ml.lower() in vlow or (ml_zh and ml_zh in str(vline)) or mc.replace("de_", "") in vlow:
                        matched_code = mc
                        break
                if matched_code and not any(pm["map"] == matched_code for pm in planned_maps):
                    planned_maps.append({
                        "map_no": len(planned_maps) + 1,
                        "map": matched_code,
                        "map_name": map_labels.get(matched_code, matched_code),
                        "map_name_zh": map_labels_zh.get(matched_code, matched_code),
                        "bp_act": "decider" if is_decider else "pick",
                    })
            decider_codes = {pm["map"] for pm in planned_maps if pm["bp_act"] == "decider"}
            for md in maps_detail:
                if not md.get("bp_act") and md["map"] in decider_codes:
                    md["bp_act"] = "decider"

        ov_s = match_overrides_cfg.get(base["id"])
        s_ruling_badge = (str(ov_s.get("ruling_badge") or "") or None) if isinstance(ov_s, dict) else None
        s_ruling_note = (str(ov_s.get("ruling_note") or "") or None) if isinstance(ov_s, dict) else None
        if not s_done:
            s_ruling_badge = f"进行中 · 图{len(maps_detail)}完赛"

        enriched_matches.append({
            "id": base["id"],
            "schedule_no": base["schedule_no"],
            "date": base["date"],
            "time": base["time"],
            "stage": base["stage"],
            "stage_label": base["stage_label"],
            "round_label": base["round_label"],
            "group": base["group"],
            "bo": bo_str,
            "map": base["map"],
            "map_name": map_label_s,
            "map_name_zh": map_zh_s,
            "total_rounds": sum(md["total_rounds"] for md in maps_detail),
            "team_a_id": ta_id,
            "team_b_id": tb_id,
            "score_a": s_score_a,
            "score_b": s_score_b,
            "raw_score_a": None,
            "raw_score_b": None,
            "ruling_badge": s_ruling_badge,
            "ruling_note": s_ruling_note,
            "series_status": "completed" if s_done else "live",
            "winner_id": s_win,
            "loser_id": s_lose,
            "half_scores": base["half_scores"],
            "coaches": base["coaches"],
            "mvp": {
                "id": mvp_s["id"], "name": mvp_s["name"], "avatar": mvp_s.get("avatar"),
                "team_id": mvp_s["team_id"], "rating": mvp_s["rating"],
            } if mvp_s else None,
            "players": series_players,
            "tactics": series_tact,
            "kill_matrix": km_s_clean,
            "rounds": base["rounds"],
            "maps_detail": maps_detail,
            "planned_maps": planned_maps or None,
            "demos": demos_list,
            "highlights": series_hl,
            "veto": series_veto,
            "dem_name": base["dem_name"],
            "source_file": base["source_file"],
            "source_size_mb": base["source_size_mb"],
            "demo_url": demo_links_cfg.get(base["id"], ""),
        })

    enriched_matches.sort(key=lambda m: (m["schedule_no"], m["date"], m["time"], m["id"]))

    # --- AGGREGATE TEAM STANDINGS & TACTICAL PROFILES ---
    team_agg = {}
    for t in teams_cfg:
        team_agg[t["id"]] = {
            **t,
            "played": 0, "wins": 0, "losses": 0, "pts": 0,
            "rf": 0, "ra": 0, "rd": 0,
            "group_played": 0, "group_wins": 0, "group_losses": 0, "group_pts": 0,
            "group_rf": 0, "group_ra": 0, "group_rd": 0,
            "t_r": 0, "t_w": 0, "ct_r": 0, "ct_w": 0,
            "pistol_r": 0, "pistol_w": 0,
            "t_def_r": 0, "t_def_w": 0, "t_set_r": 0, "t_set_w": 0, "t_frc_r": 0, "t_frc_w": 0,
            "ct_def_r": 0, "ct_def_w": 0, "ct_set_r": 0, "ct_set_w": 0, "ct_frc_r": 0, "ct_frc_w": 0,
            "plant_a": 0, "plant_a_w": 0, "plant_b": 0, "plant_b_w": 0,
            "retake_att": 0, "retake_w": 0,
            "t_ud": 0, "ct_ud": 0, "flashes": 0, "smokes": 0, "mollies": 0,
            "kills": 0, "deaths": 0, "trade_kills": 0, "traded_deaths": 0, "flash_assists": 0,
            "maps": defaultdict(lambda: {"played": 0, "wins": 0, "rf": 0, "ra": 0}),
            "match_ids": [],
            "h2h": {},     # opponent_id -> wins - losses (group stage)
            "h2h_rd": {},  # opponent_id -> round diff against opponent (group stage)
            "h2h_rf": {},  # opponent_id -> rounds won against opponent (group stage)
        }

    # --- AGGREGATE GLOBAL PLAYER PROFILES & H2H ---
    p_agg = {}
    global_h2h = defaultdict(lambda: defaultdict(lambda: [0, 0]))  # pid1 -> pid2 -> [kills_by_1, kills_by_2]

    for m in enriched_matches:
        ta, tb = m["team_a_id"], m["team_b_id"]
        sub_maps = m.get("maps_detail") or [{
            "map": m["map"], "score_a": m["score_a"], "score_b": m["score_b"],
            "winner_id": m["winner_id"], "players": m["players"], "rounds": m["rounds"],
        }]
        s_done = m.get("series_status", "completed") == "completed"
        series_rf_a = sum(md["score_a"] for md in sub_maps)
        series_rf_b = sum(md["score_b"] for md in sub_maps)
        for tid, opp, won_series, rf_tot, ra_tot in [
            (ta, tb, m["winner_id"] == ta, series_rf_a, series_rf_b),
            (tb, ta, m["winner_id"] == tb, series_rf_b, series_rf_a),
        ]:
            if tid not in team_agg:
                continue
            tg = team_agg[tid]
            if s_done:
                tg["played"] += 1
                if won_series:
                    tg["wins"] += 1
                else:
                    tg["losses"] += 1
            tg["rf"] += rf_tot
            tg["ra"] += ra_tot
            tg["rd"] = tg["rf"] - tg["ra"]
            if m["stage"] == "group":
                tg["group_played"] += 1
                if won_series:
                    tg["group_wins"] += 1
                    tg["group_pts"] += 3
                    tg["pts"] += 3
                else:
                    tg["group_losses"] += 1
                tg["group_rf"] += rf_tot
                tg["group_ra"] += ra_tot
                tg["group_rd"] = tg["group_rf"] - tg["group_ra"]
                tg["h2h"][opp] = tg["h2h"].get(opp, 0) + (1 if won_series else -1)
                tg["h2h_rd"][opp] = tg["h2h_rd"].get(opp, 0) + (rf_tot - ra_tot)
                tg["h2h_rf"][opp] = tg["h2h_rf"].get(opp, 0) + rf_tot
            for md in sub_maps:
                m_rf = md["score_a"] if tid == ta else md["score_b"]
                m_ra = md["score_b"] if tid == ta else md["score_a"]
                mp_rec = tg["maps"][md["map"]]
                mp_rec["played"] += 1
                if md["winner_id"] == tid:
                    mp_rec["wins"] += 1
                mp_rec["rf"] += m_rf
                mp_rec["ra"] += m_ra
            tg["match_ids"].append(m["id"])

            tc = m["tactics"][tid]
            for fld in [
                "t_r", "t_w", "ct_r", "ct_w", "pistol_r", "pistol_w",
                "t_def_r", "t_def_w", "t_set_r", "t_set_w", "t_frc_r", "t_frc_w",
                "ct_def_r", "ct_def_w", "ct_set_r", "ct_set_w", "ct_frc_r", "ct_frc_w",
                "plant_a", "plant_a_w", "plant_b", "plant_b_w",
                "retake_att", "retake_w", "t_ud", "ct_ud", "flashes", "smokes", "mollies",
            ]:
                tg[fld] += tc[fld]

            for pr in m["players"][tid]:
                tg["kills"] += pr["kills"]
                tg["deaths"] += pr["deaths"]
                tg["trade_kills"] += pr["trade_kills"]
                tg["traded_deaths"] += pr["traded_deaths"]
                tg["flash_assists"] += pr["flash_assists"]

                pid = pr["id"]
                if pid not in p_agg:
                    p_agg[pid] = {
                        "id": pid,
                        "steamid": pr["steamid"],
                        "name": pr["name"],
                        "team_id": tid,
                        "matches": 0,
                        "wins": 0,
                        "rounds": 0, "t_rounds": 0, "ct_rounds": 0,
                        "kills": 0, "t_kills": 0, "ct_kills": 0,
                        "deaths": 0, "t_deaths": 0, "ct_deaths": 0,
                        "assists": 0, "t_assists": 0, "ct_assists": 0,
                        "flash_assists": 0, "hs_kills": 0,
                        "damage": 0, "t_damage": 0, "ct_damage": 0,
                        "util_damage": 0,
                        "opening_kills": 0, "opening_deaths": 0,
                        "t_ok": 0, "t_od": 0, "ct_ok": 0, "ct_od": 0,
                        "awp_kills": 0, "trade_kills": 0, "traded_deaths": 0,
                        "clutches_won": 0, "t_clutches_won": 0, "ct_clutches_won": 0, "clutches_att": 0,
                        "clutch_1v1": 0, "clutch_1v2": 0, "clutch_1v3": 0, "clutch_1v4": 0, "clutch_1v5": 0,
                        "k2": 0, "k3": 0, "k4": 0, "k5": 0,
                        "mk_rounds": 0, "t_mk_rounds": 0, "ct_mk_rounds": 0,
                        "kast_rounds": 0, "t_kast_rounds": 0, "ct_kast_rounds": 0,
                        "eco_kills": 0.0, "t_eco_kills": 0.0, "ct_eco_kills": 0.0,
                        "eco_deaths": 0.0, "t_eco_deaths": 0.0, "ct_eco_deaths": 0.0,
                        "eco_damage": 0.0, "t_eco_damage": 0.0, "ct_eco_damage": 0.0,
                        "eco_kast": 0.0, "t_eco_kast": 0.0, "ct_eco_kast": 0.0,
                        "eco_mk_rounds": 0.0, "t_eco_mk_rounds": 0.0, "ct_eco_mk_rounds": 0.0,
                        "eco_mk_pts": 0.0, "t_eco_mk_pts": 0.0, "ct_eco_mk_pts": 0.0,
                        "swing_sum": 0.0, "t_swing_sum": 0.0, "ct_swing_sum": 0.0,
                        "smokes": 0, "flashes": 0, "mollies": 0, "hes": 0,
                        "weapons": Counter(),
                        "maps": defaultdict(lambda: {
                            "matches": 0, "wins": 0, "rounds": 0, "t_rounds": 0, "ct_rounds": 0,
                            "kills": 0, "deaths": 0, "assists": 0, "damage": 0, "kast_rounds": 0,
                            "opening_kills": 0, "opening_deaths": 0, "clutches_won": 0,
                            "mk_rounds": 0, "swing_sum": 0.0, "eco_kills": 0.0, "eco_deaths": 0.0,
                            "eco_damage": 0.0, "eco_kast": 0.0, "eco_mk_rounds": 0.0, "eco_mk_pts": 0.0,
                        }),
                        "history": [],
                    }
                pa = p_agg[pid]
                raw = pr["raw_stats"]
                pa["name"] = pr["name"]
                pa["team_id"] = tid
                pa["matches"] += 1
                if won_series:
                    pa["wins"] += 1
                for fld in [
                    "rounds", "t_rounds", "ct_rounds", "kills", "t_kills", "ct_kills",
                    "deaths", "t_deaths", "ct_deaths", "assists", "t_assists", "ct_assists",
                    "flash_assists", "hs_kills", "damage", "t_damage", "ct_damage", "util_damage",
                    "opening_kills", "opening_deaths", "t_ok", "t_od", "ct_ok", "ct_od",
                    "awp_kills", "trade_kills", "traded_deaths",
                    "clutches_won", "t_clutches_won", "ct_clutches_won", "clutches_att",
                    "clutch_1v1", "clutch_1v2", "clutch_1v3", "clutch_1v4", "clutch_1v5",
                    "k2", "k3", "k4", "k5", "mk_rounds", "t_mk_rounds", "ct_mk_rounds",
                    "kast_rounds", "t_kast_rounds", "ct_kast_rounds",
                    "smokes", "flashes", "mollies", "hes",
                ]:
                    pa[fld] += int(raw.get(fld, 0))
                for ffld in [
                    "eco_kills", "t_eco_kills", "ct_eco_kills",
                    "eco_deaths", "t_eco_deaths", "ct_eco_deaths",
                    "eco_damage", "t_eco_damage", "ct_eco_damage",
                    "eco_kast", "t_eco_kast", "ct_eco_kast",
                    "eco_mk_rounds", "t_eco_mk_rounds", "ct_eco_mk_rounds",
                    "eco_mk_pts", "t_eco_mk_pts", "ct_eco_mk_pts",
                    "swing_sum", "t_swing_sum", "ct_swing_sum",
                ]:
                    pa[ffld] += float(raw.get(ffld, 0.0))
                for wpn, cnt in raw.get("weapons", {}).items():
                    pa["weapons"][wpn] += cnt
                for md in sub_maps:
                    md_pr = next((x for x in md["players"].get(tid, []) if x["id"] == pid), None)
                    if not md_pr:
                        continue
                    md_raw = md_pr["raw_stats"]
                    pm_rec = pa["maps"][md["map"]]
                    pm_rec["matches"] += 1
                    if md["winner_id"] == tid:
                        pm_rec["wins"] += 1
                    for mfld in [
                        "rounds", "t_rounds", "ct_rounds", "kills", "deaths", "assists",
                        "damage", "kast_rounds", "opening_kills", "opening_deaths", "clutches_won", "mk_rounds",
                    ]:
                        pm_rec[mfld] += int(md_raw.get(mfld, 0))
                    for mffld in [
                        "swing_sum", "eco_kills", "eco_deaths", "eco_damage",
                        "eco_kast", "eco_mk_rounds", "eco_mk_pts",
                    ]:
                        pm_rec[mffld] += float(md_raw.get(mffld, 0.0))
                hist_sc = f"{m['score_a']}:{m['score_b']}" if tid == ta else f"{m['score_b']}:{m['score_a']}"
                pa["history"].append({
                    "match_id": m["id"],
                    "date": m["date"],
                    "map": m["map"],
                    "map_name": m["map_name"],
                    "opp_id": opp,
                    "score": hist_sc,
                    "won": won_series,
                    "kills": pr["kills"],
                    "deaths": pr["deaths"],
                    "adr": pr["adr"],
                    "kast": pr["kast"],
                    "rating": pr["rating"],
                })

        # Accumulate global H2H
        for pid_a, opp_map in m["kill_matrix"].items():
            for pid_b, (ab, ba) in opp_map.items():
                if ab or ba:
                    global_h2h[pid_a][pid_b][0] += ab
                    global_h2h[pid_a][pid_b][1] += ba
                    global_h2h[pid_b][pid_a][0] += ba
                    global_h2h[pid_b][pid_a][1] += ab

    # Finalize player objects
    players_list = []
    team_rosters = defaultdict(list)
    for pid, pa in p_agg.items():
        all_m = compute_mei_rating_3(
            rounds=pa["rounds"], kills=pa["kills"], deaths=pa["deaths"], assists=pa["assists"],
            damage=pa["damage"], kast_rounds=pa["kast_rounds"], swing_sum=pa["swing_sum"],
            eco_kills=pa["eco_kills"], eco_deaths=pa["eco_deaths"],
            eco_damage=pa["eco_damage"], eco_kast=pa["eco_kast"],
            mk_rounds=pa["mk_rounds"], eco_mk_rounds=pa["eco_mk_rounds"], eco_mk_pts=pa["eco_mk_pts"],
            side="ALL", t_rounds=pa["t_rounds"], ct_rounds=pa["ct_rounds"],
        )
        t_m = compute_mei_rating_3(
            rounds=pa["t_rounds"], kills=pa["t_kills"], deaths=pa["t_deaths"], assists=pa["t_assists"],
            damage=pa["t_damage"], kast_rounds=pa["t_kast_rounds"], swing_sum=pa["t_swing_sum"],
            eco_kills=pa["t_eco_kills"], eco_deaths=pa["t_eco_deaths"],
            eco_damage=pa["t_eco_damage"], eco_kast=pa["t_eco_kast"],
            mk_rounds=pa["t_mk_rounds"], eco_mk_rounds=pa["t_eco_mk_rounds"], eco_mk_pts=pa["t_eco_mk_pts"],
            side="T", t_rounds=pa["t_rounds"], ct_rounds=0,
        )
        ct_m = compute_mei_rating_3(
            rounds=pa["ct_rounds"], kills=pa["ct_kills"], deaths=pa["ct_deaths"], assists=pa["ct_assists"],
            damage=pa["ct_damage"], kast_rounds=pa["ct_kast_rounds"], swing_sum=pa["ct_swing_sum"],
            eco_kills=pa["ct_eco_kills"], eco_deaths=pa["ct_eco_deaths"],
            eco_damage=pa["ct_eco_damage"], eco_kast=pa["ct_eco_kast"],
            mk_rounds=pa["ct_mk_rounds"], eco_mk_rounds=pa["ct_eco_mk_rounds"], eco_mk_pts=pa["ct_eco_mk_pts"],
            side="CT", t_rounds=0, ct_rounds=pa["ct_rounds"],
        )
        role = infer_role(pa)
        radar = compute_radar_6(pa)

        maps_out = []
        for mp_code, mr in sorted(pa["maps"].items(), key=lambda x: (-x[1]["rounds"], x[0])):
            mm = compute_mei_rating_3(
                rounds=mr["rounds"], kills=mr["kills"], deaths=mr["deaths"], assists=mr["assists"],
                damage=mr["damage"], kast_rounds=mr["kast_rounds"], swing_sum=mr["swing_sum"],
                eco_kills=mr["eco_kills"], eco_deaths=mr["eco_deaths"],
                eco_damage=mr["eco_damage"], eco_kast=mr["eco_kast"],
                mk_rounds=mr["mk_rounds"], eco_mk_rounds=mr["eco_mk_rounds"], eco_mk_pts=mr["eco_mk_pts"],
                side="ALL", t_rounds=mr["t_rounds"], ct_rounds=mr["ct_rounds"],
            )
            maps_out.append({
                "map": mp_code,
                "map_name": map_labels.get(mp_code, mp_code),
                "matches": mr["matches"],
                "wins": mr["wins"],
                "rounds": mr["rounds"],
                "kills": mr["kills"],
                "deaths": mr["deaths"],
                "adr": mm["adr"],
                "kast": mm["kast"],
                "rating": mm["rating"],
            })

        p_obj = {
            "id": pid,
            "steamid": pa["steamid"],
            "avatar": avatar_by_sid.get(pa["steamid"], None),
            "name": pa["name"],
            "team_id": pa["team_id"],
            "role": role,
            "matches": pa["matches"],
            "wins": pa["wins"],
            "rounds": pa["rounds"],
            "t_rounds": pa["t_rounds"],
            "ct_rounds": pa["ct_rounds"],
            "kills": pa["kills"],
            "deaths": pa["deaths"],
            "diff": pa["kills"] - pa["deaths"],
            "assists": pa["assists"],
            "flash_assists": pa["flash_assists"],
            "hs_kills": pa["hs_kills"],
            "hs_pct": round((pa["hs_kills"] / pa["kills"] * 100.0) if pa["kills"] > 0 else 0.0, 1),
            "damage": pa["damage"],
            "util_damage": pa["util_damage"],
            "ud_per_round": round(pa["util_damage"] / max(1, pa["rounds"]), 1),
            "opening_kills": pa["opening_kills"],
            "opening_deaths": pa["opening_deaths"],
            "fk_diff": pa["opening_kills"] - pa["opening_deaths"],
            "awp_kills": pa["awp_kills"],
            "trade_kills": pa["trade_kills"],
            "traded_deaths": pa["traded_deaths"],
            "clutches_won": pa["clutches_won"],
            "clutches_att": pa["clutches_att"],
            "clutch_breakdown": {
                "1v1": pa["clutch_1v1"],
                "1v2": pa["clutch_1v2"],
                "1v3": pa["clutch_1v3"],
                "1v4": pa["clutch_1v4"],
                "1v5": pa["clutch_1v5"],
            },
            "multi_kills": {"k2": pa["k2"], "k3": pa["k3"], "k4": pa["k4"], "k5": pa["k5"]},
            "utility_thrown": {"smoke": pa["smokes"], "flash": pa["flashes"], "molly": pa["mollies"], "he": pa["hes"]},
            "rating": all_m["rating"],
            "rating_version": "3.0",
            "impact": all_m["impact"],
            "swing": all_m["swing"],
            "kpr": all_m["kpr"],
            "dpr": all_m["dpr"],
            "adr": all_m["adr"],
            "kast": all_m["kast"],
            "mk_pct": all_m["mk_pct"],
            "kd": all_m["kd"],
            "eco": all_m["eco"],
            "sub_ratings": all_m["sub_ratings"],
            "sides": {
                "T": {
                    "rounds": pa["t_rounds"], "kills": pa["t_kills"], "deaths": pa["t_deaths"],
                    "assists": pa["t_assists"], "ok": pa["t_ok"], "od": pa["t_od"],
                    "clutches_won": pa["t_clutches_won"], **t_m
                },
                "CT": {
                    "rounds": pa["ct_rounds"], "kills": pa["ct_kills"], "deaths": pa["ct_deaths"],
                    "assists": pa["ct_assists"], "ok": pa["ct_ok"], "od": pa["ct_od"],
                    "clutches_won": pa["ct_clutches_won"], **ct_m
                },
            },
            "radar": radar,
            "weapons": [{"weapon": w, "kills": c} for w, c in pa["weapons"].most_common(6)],
            "maps": maps_out,
            "history": pa["history"],
            "h2h": {oid: vals for oid, vals in global_h2h[pid].items()},
        }
        players_list.append(p_obj)
        team_rosters[pa["team_id"]].append(p_obj)

    players_list.sort(key=lambda x: (-x["rating"], -x["adr"], -x["kills"]))

    # Finalize team profiles & Group A / B standings
    def pct(w: int, t: int) -> float | None:
        return round(w / t * 100.0, 1) if t > 0 else None

    teams_out = []
    for tid, tg in team_agg.items():
        ros = sorted(team_rosters.get(tid, []), key=lambda x: -x["rating"])
        avg_rating = round(sum(r["rating"] for r in ros) / len(ros), 2) if ros else 0.0
        total_r = tg["t_r"] + tg["ct_r"]
        maps_clean = []
        for mp_c, mr in sorted(tg["maps"].items(), key=lambda x: (-x[1]["played"], x[0])):
            maps_clean.append({
                "map": mp_c,
                "map_name": map_labels.get(mp_c, mp_c),
                "played": mr["played"],
                "wins": mr["wins"],
                "win_pct": pct(mr["wins"], mr["played"]),
                "rf": mr["rf"],
                "ra": mr["ra"],
                "rd": mr["rf"] - mr["ra"],
            })
        teams_out.append({
            "id": tg["id"],
            "logo": resolve_team_logo(tg["id"]),
            "slot": tg["slot"],
            "group": tg["group"],
            "name": tg["name"],
            "tag": tg["tag"],
            "color": tg["color"],
            "captain": tg["captain"],
            "coach": tg["coach"],
            "played": tg["played"],
            "wins": tg["wins"],
            "losses": tg["losses"],
            "pts": tg["pts"],
            "rf": tg["rf"],
            "ra": tg["ra"],
            "rd": tg["rd"],
            "group_played": tg["group_played"],
            "group_wins": tg["group_wins"],
            "group_losses": tg["group_losses"],
            "group_pts": tg["group_pts"],
            "group_rf": tg["group_rf"],
            "group_ra": tg["group_ra"],
            "group_rd": tg["group_rd"],
            "avg_rating": avg_rating,
            "kd": round(tg["kills"] / max(1, tg["deaths"]), 2),
            "trade_pct": pct(tg["traded_deaths"], tg["deaths"]),
            "flash_assists": tg["flash_assists"],
            "t_win_pct": pct(tg["t_w"], tg["t_r"]),
            "ct_win_pct": pct(tg["ct_w"], tg["ct_r"]),
            "pistol_w": tg["pistol_w"],
            "pistol_r": tg["pistol_r"],
            "pistol_pct": pct(tg["pistol_w"], tg["pistol_r"]),
            "t_ud_r": round(tg["t_ud"] / max(1, tg["t_r"]), 1),
            "ct_ud_r": round(tg["ct_ud"] / max(1, tg["ct_r"]), 1),
            "tactics": {
                "t_default": {"w": tg["t_def_w"], "r": tg["t_def_r"], "pct": pct(tg["t_def_w"], tg["t_def_r"])},
                "t_set": {"w": tg["t_set_w"], "r": tg["t_set_r"], "pct": pct(tg["t_set_w"], tg["t_set_r"])},
                "t_force": {"w": tg["t_frc_w"], "r": tg["t_frc_r"], "pct": pct(tg["t_frc_w"], tg["t_frc_r"])},
                "ct_default": {"w": tg["ct_def_w"], "r": tg["ct_def_r"], "pct": pct(tg["ct_def_w"], tg["ct_def_r"])},
                "ct_set": {"w": tg["ct_set_w"], "r": tg["ct_set_r"], "pct": pct(tg["ct_set_w"], tg["ct_set_r"])},
                "ct_force": {"w": tg["ct_frc_w"], "r": tg["ct_frc_r"], "pct": pct(tg["ct_frc_w"], tg["ct_frc_r"])},
                "post_a": {"w": tg["plant_a_w"], "r": tg["plant_a"], "pct": pct(tg["plant_a_w"], tg["plant_a"])},
                "post_b": {"w": tg["plant_b_w"], "r": tg["plant_b"], "pct": pct(tg["plant_b_w"], tg["plant_b"])},
                "retake": {"w": tg["retake_w"], "r": tg["retake_att"], "pct": pct(tg["retake_w"], tg["retake_att"])},
            },
            "maps": maps_clean,
            "roster": [
                {
                    "id": r["id"], "name": r["name"], "avatar": r.get("avatar"), "role": r["role"],
                    "rating": r["rating"], "adr": r["adr"], "kast": r["kast"], "kd": r["kd"]
                }
                for r in ros
            ],
            "match_ids": tg["match_ids"],
            "h2h": tg["h2h"],
            "h2h_rd": tg["h2h_rd"],
            "h2h_rf": tg["h2h_rf"],
        })

    # Rank Group A and Group B standings:
    #   Pts -> Overall RD (净胜分) -> H2H among teams tied on BOTH Pts & RD (h2h -> h2h_rd -> h2h_rf) -> Overall RF -> Avg Rating -> Slot
    def rank_group_teams(g_list: list) -> list:
        def resolve_h2h_tie(bucket: list) -> list:
            if len(bucket) <= 1:
                return bucket
            ids = {t["id"] for t in bucket}
            for field in ("h2h", "h2h_rd", "h2h_rf"):
                sub_groups = defaultdict(list)
                for t in bucket:
                    val = sum(t[field].get(o, 0) for o in ids if o != t["id"])
                    sub_groups[val].append(t)
                if len(sub_groups) > 1:
                    out = []
                    for k in sorted(sub_groups.keys(), reverse=True):
                        out.extend(resolve_h2h_tie(sub_groups[k]))
                    return out
            return sorted(bucket, key=lambda t: (-t["group_rf"], -t["avg_rating"], t["slot"]))

        pts_rd_buckets = defaultdict(list)
        for t in g_list:
            pts_rd_buckets[(t["group_pts"], t["group_rd"])].append(t)
        ranked = []
        for key in sorted(pts_rd_buckets.keys(), reverse=True):
            ranked.extend(resolve_h2h_tie(pts_rd_buckets[key]))
        return ranked

    standings = {}
    for grp in ("A", "B"):
        g_teams = rank_group_teams([t for t in teams_out if t["group"] == grp])
        standings[grp] = []
        for idx, t in enumerate(g_teams, 1):
            t["group_rank"] = idx
            t["zone"] = "direct" if idx <= 2 else "playin"
            standings[grp].append({
                "rank": idx,
                "zone": t["zone"],
                "team_id": t["id"],
                "logo": t.get("logo"),
                "slot": t["slot"],
                "name": t["name"],
                "tag": t["tag"],
                "color": t["color"],
                "captain": t["captain"],
                "played": t["group_played"],
                "wins": t["group_wins"],
                "losses": t["group_losses"],
                "pts": t["group_pts"],
                "rf": t["group_rf"],
                "ra": t["group_ra"],
                "rd": t["group_rd"],
            })

    # Map played matches onto full 42-match schedule
    match_by_no = {m["schedule_no"]: m for m in enriched_matches if m["schedule_no"] < 999}
    # Auto-resolve Play-In / Playoff seed placeholders ("A组第1".."B组第6") once all 15 matches in that group finish
    seed_to_tid = {}
    for grp in ("A", "B"):
        grp_played = sum(1 for sc in schedule_cfg if sc["stage"] == "group" and sc["group"] == grp and sc["no"] in match_by_no)
        grp_total = sum(1 for sc in schedule_cfg if sc["stage"] == "group" and sc["group"] == grp)
        if grp_total > 0 and grp_played >= grp_total:
            for row in standings[grp]:
                seed_to_tid[f"{grp}组第{row['rank']}"] = row["team_id"]

    schedule_out = []
    for sc in schedule_cfg:
        pm = match_by_no.get(sc["no"])
        if sc["stage"] == "group":
            home_tid = slot_to_tid.get(sc["home"])
            away_tid = slot_to_tid.get(sc["away"])
        else:
            home_tid = sc.get("home_id") or (pm["team_a_id"] if pm else seed_to_tid.get(sc["home"]))
            away_tid = sc.get("away_id") or (pm["team_b_id"] if pm else seed_to_tid.get(sc["away"]))
        entry = {
            "no": sc["no"],
            "date": sc["date"],
            "time": sc["time"],
            "stage": sc["stage"],
            "stage_label": sc["stage_label"],
            "round": sc["round"],
            "group": sc["group"],
            "bo": sc["bo"],
            "home_label": team_by_id[home_tid]["name"] if home_tid else sc["home"],
            "away_label": team_by_id[away_tid]["name"] if away_tid else sc["away"],
            "home_id": home_tid,
            "away_id": away_tid,
            "status": "completed" if pm else "upcoming",
            "match_id": pm["id"] if pm else None,
            "map": pm["map"] if pm else None,
            "map_name": pm["map_name"] if pm else None,
            "map_name_zh": pm["map_name_zh"] if pm else None,
            "score_a": pm["score_a"] if pm else None,
            "score_b": pm["score_b"] if pm else None,
            "series_status": pm.get("series_status") if pm else None,
            "ruling_badge": pm.get("ruling_badge") if pm else None,
            "winner_id": pm["winner_id"] if pm else None,
            "mvp": pm["mvp"] if pm else None,
            "dem_name": pm["dem_name"] if pm else None,
            "source_file": pm.get("source_file", "") if pm else "",
            "source_size_mb": pm.get("source_size_mb", 0) if pm else 0,
            "demo_url": pm.get("demo_url", "") if pm else "",
        }
        schedule_out.append(entry)

    # Global map balance, deep map stats, weapons & 3-track tactical stats
    map_summary = defaultdict(lambda: {
        "matches": 0, "rounds": 0, "t_wins": 0, "ct_wins": 0,
        "pistol_r": 0, "pistol_t_w": 0, "pistol_ct_w": 0,
        "plant_a": 0, "plant_a_t_w": 0, "plant_b": 0, "plant_b_t_w": 0,
        "t_ud": 0, "ct_ud": 0,
        "t_buckets": defaultdict(lambda: [0, 0]),   # bucket -> [wins, rounds]
        "ct_buckets": defaultdict(lambda: [0, 0]),
    })
    global_tactics = {
        "T": defaultdict(lambda: [0, 0]),
        "CT": defaultdict(lambda: [0, 0]),
    }
    global_weapons = Counter()
    total_rounds_all = 0
    total_t_wins = 0
    total_ct_wins = 0

    for p in players_list:
        for w in p["weapons"]:
            global_weapons[w["weapon"]] += w["kills"]

    for m in enriched_matches:
        sub_maps = m.get("maps_detail") or [{"map": m["map"], "rounds": m["rounds"]}]
        for sm in sub_maps:
            ms = map_summary[sm["map"]]
            ms["matches"] += 1
            for rd in sm["rounds"]:
                ms["rounds"] += 1
                total_rounds_all += 1
                t_won = (rd["winner_side"] == "T")
                if t_won:
                    ms["t_wins"] += 1
                    total_t_wins += 1
                else:
                    ms["ct_wins"] += 1
                    total_ct_wins += 1
                ms["t_ud"] += rd["t_ud"]
                ms["ct_ud"] += rd["ct_ud"]
                if rd["t_bucket"] == "Pistol":
                    ms["pistol_r"] += 1
                    if t_won:
                        ms["pistol_t_w"] += 1
                    else:
                        ms["pistol_ct_w"] += 1
                if rd["plant_site"] == "A":
                    ms["plant_a"] += 1
                    if t_won:
                        ms["plant_a_t_w"] += 1
                elif rd["plant_site"] == "B":
                    ms["plant_b"] += 1
                    if t_won:
                        ms["plant_b_t_w"] += 1

                ms["t_buckets"][rd["t_bucket"]][1] += 1
                global_tactics["T"][rd["t_bucket"]][1] += 1
                if t_won:
                    ms["t_buckets"][rd["t_bucket"]][0] += 1
                    global_tactics["T"][rd["t_bucket"]][0] += 1

                ms["ct_buckets"][rd["ct_bucket"]][1] += 1
                global_tactics["CT"][rd["ct_bucket"]][1] += 1
                if not t_won:
                    ms["ct_buckets"][rd["ct_bucket"]][0] += 1
                    global_tactics["CT"][rd["ct_bucket"]][0] += 1

    def fmt_buckets(bdict):
        res = {}
        for bk in ("Pistol", "Default", "SetStrat", "Force_HalfBuy"):
            w, r = bdict.get(bk, [0, 0])
            res[bk] = {"w": w, "r": r, "pct": pct(w, r)}
        return res

    maps_global = []
    for mp_c, ms in sorted(map_summary.items(), key=lambda x: (-x[1]["matches"], x[0])):
        # Best team & top player on this map
        mp_teams = []
        for t in teams_out:
            tm_rec = next((x for x in t["maps"] if x["map"] == mp_c), None)
            if tm_rec:
                mp_teams.append({"id": t["id"], "logo": t.get("logo"), "name": t["name"], "tag": t["tag"], "color": t["color"], **tm_rec})
        mp_teams.sort(key=lambda x: (-(x["win_pct"] or 0), -x["rd"], -x["played"]))

        mp_players = []
        for p in players_list:
            pm_rec = next((x for x in p["maps"] if x["map"] == mp_c), None)
            if pm_rec and pm_rec["rounds"] >= 15:
                mp_players.append({"id": p["id"], "name": p["name"], "avatar": p.get("avatar"), "team_id": p["team_id"], **pm_rec})
        mp_players.sort(key=lambda x: (-x["rating"], -x["adr"]))

        maps_global.append({
            "map": mp_c,
            "map_name": map_labels.get(mp_c, mp_c),
            "map_name_zh": map_labels_zh.get(mp_c, mp_c),
            "matches": ms["matches"],
            "rounds": ms["rounds"],
            "t_pct": pct(ms["t_wins"], ms["rounds"]),
            "ct_pct": pct(ms["ct_wins"], ms["rounds"]),
            "pistol_t_pct": pct(ms["pistol_t_w"], ms["pistol_r"]),
            "pistol_ct_pct": pct(ms["pistol_ct_w"], ms["pistol_r"]),
            "pistol_r": ms["pistol_r"],
            "plant_a": ms["plant_a"],
            "plant_a_pct": pct(ms["plant_a_t_w"], ms["plant_a"]),
            "plant_b": ms["plant_b"],
            "plant_b_pct": pct(ms["plant_b_t_w"], ms["plant_b"]),
            "t_ud_r": round(ms["t_ud"] / max(1, ms["rounds"]), 1),
            "ct_ud_r": round(ms["ct_ud"] / max(1, ms["rounds"]), 1),
            "t_tactics": fmt_buckets(ms["t_buckets"]),
            "ct_tactics": fmt_buckets(ms["ct_buckets"]),
            "top_team": mp_teams[0] if mp_teams else None,
            "top_player": mp_players[0] if mp_players else None,
        })

    tactics_global = {
        "T": fmt_buckets(global_tactics["T"]),
        "CT": fmt_buckets(global_tactics["CT"]),
    }

    weapons_global = [{"weapon": w, "kills": c} for w, c in global_weapons.most_common(12)]

    def top_n(key_fn, n=5, min_rounds=15):
        pool = [p for p in players_list if p["rounds"] >= min_rounds] or players_list
        ranked = sorted(pool, key=key_fn, reverse=True)[:n]
        return [
            {"id": p["id"], "name": p["name"], "avatar": p.get("avatar"), "team_id": p["team_id"], "rounds": p["rounds"],
             "rating": p["rating"], "adr": p["adr"], "kast": p["kast"], "kd": p["kd"],
             "hs_pct": p["hs_pct"], "impact": p["impact"],
             "opening_kills": p["opening_kills"], "fk_diff": p["fk_diff"],
             "clutches_won": p["clutches_won"], "flash_assists": p["flash_assists"],
             "ud_per_round": p["ud_per_round"], "awp_kills": p["awp_kills"],
             "mk3_plus": p["multi_kills"]["k3"] + p["multi_kills"]["k4"] + p["multi_kills"]["k5"]}
            for p in ranked
        ]

    highlights = {
        "top_rating": top_n(lambda p: (p["rating"], p["adr"]), 5),
        "top_adr": top_n(lambda p: (p["adr"], p["rating"]), 5),
        "top_kast": top_n(lambda p: (p["kast"], p["rating"]), 5),
        "top_impact": top_n(lambda p: (p["impact"], p["rating"]), 5),
        "top_hs": top_n(lambda p: (p["hs_pct"], p["kills"]), 5),
        "top_opening": top_n(lambda p: (p["opening_kills"], p["fk_diff"]), 5),
        "top_clutch": top_n(lambda p: (p["clutches_won"], p["rating"]), 5),
        "top_flash": top_n(lambda p: (p["flash_assists"], p["ud_per_round"]), 5),
        "top_utility": top_n(lambda p: (p["ud_per_round"], p["util_damage"]), 5),
        "top_awp": top_n(lambda p: (p["awp_kills"], p["rating"]), 5),
        "top_multikill": top_n(lambda p: (p["multi_kills"]["k3"] + p["multi_kills"]["k4"] + p["multi_kills"]["k5"], p["rating"]), 5),
    }

    # Auto-generate structured news articles purely from demo telemetry & schedule (+ pinned custom headlines)
    news_articles = []
    pinned_custom = [cn for cn in custom_news_cfg if isinstance(cn, dict) and cn.get("id") and cn.get("title")]
    pinned_custom.sort(key=lambda x: str(x.get("date") or ""), reverse=True)
    news_articles.extend(pinned_custom)

    upcoming_sched = [s for s in schedule_out if s["status"] == "upcoming"]
    if upcoming_sched:
        nd = upcoming_sched[0]["date"]
        day_u = [s for s in upcoming_sched if s["date"] == nd]
        marquee = next((s for s in day_u if s["round"] in ("A组第11场", "A组第7场")), day_u[0])
        u_stage = marquee.get("stage", "group")
        u_bo = marquee.get("bo", "BO1")
        if u_stage == "playin":
            pv_title = f"{nd[5:]} 附加晋级赛前瞻：{marquee['home_label']} vs {marquee['away_label']} 等 {len(day_u)} 场 {u_bo} 晋级生死战"
            pv_summary = f"{nd} 安排 {len(day_u)} 场 {u_bo} 附加晋级赛对决，A/B 组第 3–6 名跨组单败淘汰争夺最后 4 张八强门票。"
            pv_tags = ["赛程前瞻", "附加晋级赛", f"{len(day_u)}场{u_bo}"]
            pv_paras = [
                f"2026 鱼姚妹JOR S3 附加晋级赛将于 {nd} {marquee['time']} 继续展开，当日待赛共 {len(day_u)} 场 {u_bo} 跨组对决。",
                f"焦点对阵包括 {marquee['time']} 的 {marquee['round']}：{marquee['home_label']} vs {marquee['away_label']}，胜者将锁定八强淘汰赛席位，负者遗憾止步。",
                "附加赛决出全部 4 支晋级战队后，小组前二（Fired Up、玩赖的、PLMM、胡闹幼稚园）将通过 Roll 点“点菜”挑选各自八强对手。",
            ]
        elif u_stage == "playoffs":
            pv_title = f"{nd[5:]} {marquee['stage_label']}前瞻：{marquee['home_label']} vs {marquee['away_label']} 领衔 {len(day_u)} 场 {u_bo} 淘汰战"
            pv_summary = f"{nd} 迎来 {len(day_u)} 场 {marquee['stage_label']}（{u_bo}）关键淘汰赛对决。"
            pv_tags = ["赛程前瞻", marquee["stage_label"], f"{len(day_u)}场{u_bo}"]
            pv_paras = [
                f"2026 鱼姚妹JOR S3 {marquee['stage_label']}将于 {nd} {marquee['time']} 打响，当日共安排 {len(day_u)} 场 {u_bo} 对决。",
                f"焦点战为 {marquee['round']}：{marquee['home_label']} vs {marquee['away_label']}，完整淘汰赛对阵树可在「赛事活动 → 对阵与淘汰赛树」查看。",
            ]
        else:
            day_num = 3 if nd == "2026-12-24" else 2
            pv_title = f"{nd[5:]} 小组赛 Day {day_num} 前瞻：{marquee['home_label']} vs {marquee['away_label']} 领衔 {len(day_u)} 场收官激战"
            pv_summary = f"{nd} 共安排 {len(day_u)} 场 BO1 小组赛收官轮对决，A、B 两组前二直晋八强与点菜权归属将全面揭晓。"
            pv_tags = ["赛程前瞻", "小组赛", f"{len(day_u)}场BO1"]
            pv_paras = [
                f"2026 鱼姚妹JOR S3 小组赛将于 {nd} 18:00 继续开战，本日共安排 {len(day_u)} 场 BO1 单循环对决。",
                f"焦点战包括 {marquee['time']} 的 {marquee['home_label']} vs {marquee['away_label']}，各支战队将围绕小组前二直晋名额与附加赛顺位展开冲刺。",
                "净胜回合差与同分胜负关系（H2H）将在收官日决定最终排名。完整赛程与模拟推演可在「比赛」与「作业模拟」板块查看。",
            ]
        news_articles.append({
            "id": f"preview-{nd}",
            "date": nd,
            "category": "preview",
            "category_label": "赛程前瞻",
            "title": pv_title,
            "summary": pv_summary,
            "match_id": None,
            "tags": pv_tags,
            "paragraphs": pv_paras,
        })

    if enriched_matches:
        top1_p = highlights["top_rating"][0]
        top_adr_p = highlights["top_adr"][0]
        top_cl_p = highlights["top_clutch"][0]
        top_ud_p = highlights["top_utility"][0]
        news_articles.append({
            "id": "stats-day1-meta",
            "date": enriched_matches[-1]["date"],
            "category": "stats",
            "category_label": "数据专栏",
            "title": f"已赛 {len(enriched_matches)} 场 / {total_rounds_all} 回合数据盘点：{top1_p['name']} ({top1_p['rating']:.2f} Rating) 领跑个人榜",
            "summary": f"全赛事目前 T 胜率 {pct(total_t_wins, total_rounds_all)}%、CT 胜率 {pct(total_ct_wins, total_rounds_all)}%；{top1_p['name']} ({top1_p['rating']:.2f} Rating) 与 {top_adr_p['name']} ({top_adr_p['adr']:.1f} ADR) 领跑个人榜。",
            "match_id": None,
            "tags": ["数据专栏", "三轨战术", f"{total_rounds_all}回合"],
            "paragraphs": [
                f"基于全部 {len(enriched_matches)} 场已解析比赛录像（累计 {total_rounds_all} 个有效回合），当前全赛事攻防格局总体均衡：T 进攻方胜率 {pct(total_t_wins, total_rounds_all)}%，CT 防守方胜率 {pct(total_ct_wins, total_rounds_all)}%。",
                "分图表现差异显著：" + "；".join(
                    f"{mp['map_name']}（{mp['matches']}场）T {mp['t_pct']}% / CT {mp['ct_pct']}%"
                    for mp in maps_global
                ) + "。",
                f"个人数据方面，{top1_p['name']} 以 {top1_p['rating']:.2f} MEI Rating 暂居榜首，{top_adr_p['name']} 轰出场均 {top_adr_p['adr']:.1f} 伤害，{top_cl_p['name']} 拿下 {top_cl_p['clutches_won']} 次残局胜利，{top_ud_p['name']} 以场均 {top_ud_p['ud_per_round']:.1f} 道具伤害领跑协同榜。",
            ],
        })

    # Per-match auto recaps (sorted by total rounds desc, then reverse chronological)
    for m in sorted(enriched_matches, key=lambda x: (x["date"], x["total_rounds"], x["schedule_no"]), reverse=True):
        ta = team_by_id.get(m["team_a_id"], {"name": m["team_a_id"]})
        tb = team_by_id.get(m["team_b_id"], {"name": m["team_b_id"]})
        is_live = m.get("series_status") == "live"
        is_bo_series = m.get("bo") not in (None, "BO1")
        a_win = (m["winner_id"] == m["team_a_id"]) if m["winner_id"] else (m["score_a"] >= m["score_b"])
        w_id = m["team_a_id"] if a_win else m["team_b_id"]
        w_name = ta["name"] if a_win else tb["name"]
        l_name = tb["name"] if a_win else ta["name"]
        w_sc = m["score_a"] if a_win else m["score_b"]
        l_sc = m["score_b"] if a_win else m["score_a"]
        is_overturned = m.get("raw_score_a") is not None
        has_ruling = bool(m.get("ruling_note"))
        if is_live:
            verb = "暂领先" if w_sc > l_sc else "战平"
        elif is_bo_series:
            verb = "横扫" if l_sc == 0 else "力克"
        else:
            verb = "获判胜出" if is_overturned else ("加时激战险胜" if w_sc > 13 else ("大比分击败" if w_sc - l_sc >= 7 else "力克"))
        mvp = m["mvp"]
        mvp_str = f"，{mvp['name']} 砍下 {mvp['rating']:.2f} Rating 当选全场 MVP" if mvp else ""
        if m.get("maps_detail"):
            hs_txt = " / ".join(f"{md['map_name']} {md['score_a']}:{md['score_b']}" for md in m["maps_detail"])
        else:
            hs_txt = "、".join(
                f"{'上半场' if k == '1' else ('下半场' if k == '2' else '加时')} {v['a']}:{v['b']}"
                for k, v in m["half_scores"].items()
            )
        t_w = m["tactics"][w_id]
        recap_paras = [
            (
                f"在 {m['date']} {m['time']} 进行的鱼姚妹JOR S3 {m['stage_label']} {m['round_label']} 中，{w_name} 与 {l_name} 在 {m['map_name']}（{m['map_name_zh']}）交手，最终经赛事裁定由 {w_name} 以 {w_sc}:{l_sc} 获得本场胜利。"
                if is_overturned else
                f"在 {m['date']} {m['time']} 进行的鱼姚妹JOR S3 {m['stage_label']} {m['round_label']}（{m['bo']}）中，{w_name} 与 {l_name} 展开 {m['total_rounds']} 回合对抗，{'目前' if is_live else '最终'} {w_name} 以 {w_sc}:{l_sc} {verb} {l_name}（{hs_txt}）。"
            ),
            (m["ruling_note"] if has_ruling else f"{w_name} 全场手枪局 {t_w['pistol_w']}/{t_w['pistol_r']}，T 方拿下 {t_w['t_w']}/{t_w['t_r']} 回合，CT 方拿下 {t_w['ct_w']}/{t_w['ct_r']} 回合，回防成功 {t_w['retake_w']}/{t_w['retake_att']} 次。"),
            (f"全场发挥最亮眼的选手为 {mvp['name']}，以 {mvp['rating']:.2f} MEI Rating 荣膺单场 MVP。" if mvp else "") + "点击下方战报入口可查看逐回合双行时间轴、三视角记分板与 5v5 对位击杀矩阵。",
        ]
        news_articles.append({
            "id": f"recap-{m['id']}",
            "date": m["date"],
            "category": "recap",
            "category_label": "战报速递",
            "title": f"{w_name} {w_sc}-{l_sc} {verb} {l_name}（{m['map_name']}）{mvp_str}",
            "summary": (f"{m['stage_label']} {m['round_label']}，经赛事裁定 {w_name} 以 {w_sc}:{l_sc} 击败 {l_name}。" if is_overturned else f"{m['stage_label']} {m['round_label']}（{m['bo']}），{w_name} {w_sc}:{l_sc} {verb} {l_name}（{hs_txt}）。"),
            "match_id": m["id"],
            "tags": [m["round_label"], m["map_name"], (m.get("ruling_badge") or "赛事裁定") if has_ruling else ("进行中" if is_live else ("加时" if (not is_bo_series and w_sc > 13) else m["bo"]))],
            "paragraphs": recap_paras,
        })

    # --- WRITE OUTPUT JSON SHARDS ---
    matches_dir = os.path.join(args.out_dir, "matches")
    os.makedirs(matches_dir, exist_ok=True)

    # Clean stale match JSONs
    for old_f in os.listdir(matches_dir):
        if old_f.endswith(".json"):
            os.remove(os.path.join(matches_dir, old_f))

    def _strip_players_raw(pdict):
        return {
            tid: [{pk: pv for pk, pv in row.items() if pk != "raw_stats"} for row in rows]
            for tid, rows in pdict.items()
        }

    match_summaries = []
    for m in enriched_matches:
        # Strip raw_stats before writing match JSON (top-level players + per-map maps_detail players)
        m_clean = {k: v for k, v in m.items() if k not in ("players", "maps_detail", "map_hint_idx")}
        m_clean["players"] = _strip_players_raw(m["players"])
        if m.get("maps_detail"):
            m_clean["maps_detail"] = [
                {mk: (_strip_players_raw(mv) if mk == "players" else mv) for mk, mv in md.items()}
                for md in m["maps_detail"]
            ]
        with open(os.path.join(matches_dir, f"{m['id']}.json"), "w", encoding="utf-8") as f:
            json.dump(m_clean, f, ensure_ascii=False, separators=(",", ":"))

        match_summaries.append({
            "id": m["id"],
            "schedule_no": m["schedule_no"],
            "date": m["date"],
            "time": m["time"],
            "stage": m["stage"],
            "stage_label": m["stage_label"],
            "round_label": m["round_label"],
            "group": m["group"],
            "bo": m["bo"],
            "map": m["map"],
            "map_name": m["map_name"],
            "map_name_zh": m["map_name_zh"],
            "total_rounds": m["total_rounds"],
            "team_a_id": m["team_a_id"],
            "team_b_id": m["team_b_id"],
            "score_a": m["score_a"],
            "score_b": m["score_b"],
            "series_status": m.get("series_status"),
            "ruling_badge": m.get("ruling_badge"),
            "winner_id": m["winner_id"],
            "half_scores": m["half_scores"],
            "mvp": m["mvp"],
            "dem_name": m["dem_name"],
            "source_file": m.get("source_file", ""),
            "source_size_mb": m.get("source_size_mb", 0),
            "demo_url": m.get("demo_url", ""),
        })

    overview_json = {
        "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "tournament": tourn,
        "summary": {
            "parsed_matches": len(enriched_matches),
            "total_scheduled": len(schedule_cfg),
            "total_rounds": total_rounds_all,
            "total_teams": len(teams_out),
            "total_players": len(players_list),
            "t_win_pct": pct(total_t_wins, total_rounds_all),
            "ct_win_pct": pct(total_ct_wins, total_rounds_all),
        },
        "standings": standings,
        "maps": maps_global,
        "tactics": tactics_global,
        "weapons": weapons_global,
        "highlights": highlights,
        "news": news_articles,
        "schedule": schedule_out,
        "recent_matches": list(reversed(match_summaries)),
        "warnings": warnings,
    }

    with open(os.path.join(args.out_dir, "overview.json"), "w", encoding="utf-8") as f:
        json.dump(overview_json, f, ensure_ascii=False, separators=(",", ":"))

    with open(os.path.join(args.out_dir, "teams.json"), "w", encoding="utf-8") as f:
        json.dump({"teams": teams_out}, f, ensure_ascii=False, separators=(",", ":"))

    with open(os.path.join(args.out_dir, "players.json"), "w", encoding="utf-8") as f:
        json.dump({"players": players_list}, f, ensure_ascii=False, separators=(",", ":"))

    print(
        f"\n[DONE] 已生成全站静态数据 -> {args.out_dir}\n"
        f"  已解析对局: {len(enriched_matches)} / {len(schedule_cfg)} 场 | 总回合: {total_rounds_all} | 选手: {len(players_list)} 人\n"
        f"  总耗时: {time.time() - t_start:.1f}s"
    )

    # 若本地存在历史赛事快照（如 2026 S2），自动同步重建多届与全年汇总数据
    s2_raw = os.path.join(BASE_DIR, "external", "5eplay_s2_raw.json")
    if os.path.exists(s2_raw):
        try:
            import build_s2_data
            build_s2_data.main()
        except Exception as exc:
            print(f"[WARN] 自动同步 S2 / 全年汇总数据失败: {exc}")

    # 自动增量同步 2D 地图热力图与选手站位习惯数据
    try:
        import build_heatmaps
        build_heatmaps.main()
    except Exception as exc:
        print(f"[WARN] 自动同步 2D 地图热力图数据失败: {exc}")


if __name__ == "__main__":
    main()
