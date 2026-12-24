r"""
fetch_steam_avatars.py — 按 Demo 提取的 SteamID64 拉取并本地缓存选手 Steam 游戏内公开头像
仅拉取本地尚未缓存的头像，避免重复请求；保存至 d:\cs地图\web\assets\avatars\s_<steamid64>.jpg
"""

import os
import re
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

DEFAULT_AVATAR_DIR = os.path.abspath(
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "web", "assets", "avatars")
)
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"


def fetch_one_steam_avatar(steamid: str, out_dir: str, force: bool = False) -> tuple[str, str, str]:
    """
    Returns (steamid, status, rel_path_or_err)
    status in {"cached", "downloaded", "failed"}
    """
    sid = str(steamid or "").strip()
    if not sid or not sid.isdigit():
        return sid, "failed", "invalid_steamid"

    fname = f"s_{sid}.jpg"
    fpath = os.path.join(out_dir, fname)
    rel = f"assets/avatars/{fname}"
    if not force and os.path.isfile(fpath) and os.path.getsize(fpath) > 200:
        return sid, "cached", rel

    xml_url = f"https://steamcommunity.com/profiles/{sid}/?xml=1"
    for attempt in range(2):
        try:
            req = urllib.request.Request(xml_url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=12) as r:
                xml_txt = r.read().decode("utf-8", errors="replace")
            m = re.search(r"<avatarFull><!\[CDATA\[([^\]]+)\]\]></avatarFull>", xml_txt)
            if not m:
                m = re.search(r"<avatarMedium><!\[CDATA\[([^\]]+)\]\]></avatarMedium>", xml_txt)
            if not m:
                return sid, "failed", "no_avatar_tag"
            img_url = m.group(1).strip()
            ireq = urllib.request.Request(img_url, headers={"User-Agent": UA})
            with urllib.request.urlopen(ireq, timeout=12) as ir:
                img_bytes = ir.read()
            if len(img_bytes) < 200:
                return sid, "failed", "empty_image"
            os.makedirs(out_dir, exist_ok=True)
            with open(fpath, "wb") as f:
                f.write(img_bytes)
            return sid, "downloaded", rel
        except Exception as e:
            if attempt == 0:
                time.sleep(0.5)
                continue
            return sid, "failed", str(e)[:80]
    return sid, "failed", "unknown"


def sync_steam_avatars(
    steamids: list[str],
    out_dir: str = DEFAULT_AVATAR_DIR,
    max_workers: int = 8,
    force: bool = False,
) -> dict[str, str]:
    """Ensure local cached Steam avatars for all given SteamID64s. Returns {steamid: rel_path}."""
    os.makedirs(out_dir, exist_ok=True)
    uniq = sorted({str(s).strip() for s in steamids if str(s).strip().isdigit()})
    result = {}
    need = []
    for sid in uniq:
        fname = f"s_{sid}.jpg"
        fpath = os.path.join(out_dir, fname)
        if not force and os.path.isfile(fpath) and os.path.getsize(fpath) > 200:
            result[sid] = f"assets/avatars/{fname}"
        else:
            need.append(sid)

    if not need:
        return result

    print(f"[INFO] 正在从 Steam 拉取 {len(need)} 位选手的游戏内头像 (已缓存 {len(result)} 位)...")
    ok_cnt = 0
    fail_cnt = 0
    with ThreadPoolExecutor(max_workers=min(max_workers, len(need))) as ex:
        futs = {ex.submit(fetch_one_steam_avatar, sid, out_dir, force): sid for sid in need}
        for fut in as_completed(futs):
            sid, st, info = fut.result()
            if st in ("cached", "downloaded"):
                result[sid] = info
                ok_cnt += 1
            else:
                fail_cnt += 1
                print(f"  [WARN] Steam头像获取失败 {sid}: {info}")
                # 若强制刷新单次网络失败但本地已有旧缓存，回退旧缓存避免掉头像
                fpath = os.path.join(out_dir, f"s_{sid}.jpg")
                if os.path.isfile(fpath) and os.path.getsize(fpath) > 200:
                    result[sid] = f"assets/avatars/s_{sid}.jpg"
    print(f"[INFO] Steam 头像同步完成：成功 {ok_cnt} / 失败 {fail_cnt} / 总可用 {len(result)}")
    return result


if __name__ == "__main__":
    import argparse
    import json
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true", help="强制重新从 Steam 刷新全部选手头像")
    a = ap.parse_args()
    players_json = os.path.abspath(
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "web", "data", "players.json")
    )
    with open(players_json, "r", encoding="utf-8") as f:
        pl = json.load(f)["players"]
    sids = [p["id"].replace("s_", "") for p in pl if p["id"].startswith("s_")]
    sync_steam_avatars(sids, force=a.force)
