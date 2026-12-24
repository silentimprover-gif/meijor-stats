#!/usr/bin/env python3
"""
link_videos.py — 一键将录好的 3K/4K/5K 视频链接批量写入 tournament.json 并重建网站数据

支持 4 种最顺手的绑定方式：
  1. 单条绑定（B站 BV 号或 MP4 直链）：
     python tools/highlight_recorder/link_videos.py --set m20_r3=BV1xxxxxxxxx
  2. Cloudflare R2 / 腾讯云 COS 批量前缀绑定（自动扫描 highlights_mp4/ 下所有已录视频）：
     python tools/highlight_recorder/link_videos.py --base-url "https://pub-xxxx.r2.dev/meijor/"
  3. B站多 P 合集批量绑定（按 highlights_mp4/manifest.json 录制顺序自动映射 ?p=1, ?p=2...）：
     python tools/highlight_recorder/link_videos.py --bilibili-collection BV1xxxxxxxxx
  4. Excel / CSV 批量导入（从 highlights_mp4/clips_index.csv 读取非空 video_url 列）：
     python tools/highlight_recorder/link_videos.py --csv highlights_mp4/clips_index.csv
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import re
import subprocess
import sys
from urllib.parse import quote

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
CONFIG_PATH = os.path.join(REPO_ROOT, "tools", "site_builder", "config", "tournament.json")
BUILDER_PATH = os.path.join(REPO_ROOT, "tools", "site_builder", "build_site_data.py")
DEFAULT_OUT_DIR = os.path.join(REPO_ROOT, "highlights_mp4")


def extract_clip_key_from_filename(filename: str) -> str | None:
    # Matches e.g. m20_r3_5K_流星_AK-47.mp4 or m12_r14_流星_3K_...
    m = re.match(r"^(m\d+_r\d+(?:_[^_]+)?)_\d+K_", filename)
    if m:
        return m.group(1)
    m2 = re.match(r"^(m\d+_r\d+)\b", filename)
    if m2:
        return m2.group(1)
    return None


def main() -> None:
    ap = argparse.ArgumentParser(description="将 3K/4K/5K 视频链接写入 tournament.json 并自动重建站点数据")
    ap.add_argument("--config", default=CONFIG_PATH)
    ap.add_argument("--mp4-dir", default=DEFAULT_OUT_DIR)
    ap.add_argument("--set", action="append", default=[], help="单条绑定，格式：clip_key=BV号或URL，可重复传多次")
    ap.add_argument("--base-url", default=None, help="对象存储公网前缀（如 https://pub-xxx.r2.dev/meijor/），自动关联 highlights_mp4 内所有视频")
    ap.add_argument("--bilibili-collection", default=None, help="B站分P合集 BV 号，按 manifest.json 顺序自动绑定 ?p=1, ?p=2...")
    ap.add_argument("--csv", default=None, help="从 clips_index.csv 读取已填好的 video_url 列批量导入")
    ap.add_argument("--no-rebuild", action="store_true", help="仅修改 tournament.json，暂不重新生成 web/data")
    args = ap.parse_args()

    with open(args.config, "r", encoding="utf-8") as f:
        cfg = json.load(f)
    hv = cfg.setdefault("highlight_videos", {})
    updates: dict[str, str] = {}

    # 1. --set key=val
    for item in args.set:
        if "=" not in item:
            print(f"[WARN] 忽略格式错误的 --set 参数（应为 key=url）：{item}")
            continue
        k, v = item.split("=", 1)
        k, v = k.strip(), v.strip()
        if k and v:
            updates[k] = v

    # 2. --base-url scanning highlights_mp4
    if args.base_url:
        base = args.base_url.rstrip("/") + "/"
        manifest_path = os.path.join(args.mp4_dir, "manifest.json")
        if os.path.isfile(manifest_path):
            with open(manifest_path, "r", encoding="utf-8") as mf:
                man = json.load(mf)
            for key, rec in man.items():
                fn = rec.get("filename") or os.path.basename(rec.get("local_file", ""))
                if fn:
                    updates[key] = base + quote(fn)
        if os.path.isdir(args.mp4_dir):
            for fn in sorted(os.listdir(args.mp4_dir)):
                if fn.lower().endswith((".mp4", ".webm", ".mkv")):
                    key = extract_clip_key_from_filename(fn)
                    if key and key not in updates:
                        updates[key] = base + quote(fn)

    # 3. --bilibili-collection BV...
    if args.bilibili_collection:
        m_bv = re.search(r"(BV[0-9A-Za-z]{8,14})", args.bilibili_collection)
        if not m_bv:
            print(f"[ERR] 无效的 B站 BV 号：{args.bilibili_collection}")
            sys.exit(1)
        bvid = m_bv.group(1)
        manifest_path = os.path.join(args.mp4_dir, "manifest.json")
        if not os.path.isfile(manifest_path):
            print(f"[ERR] 未找到录制清单 {manifest_path}，无法自动对齐分 P 顺序。")
            sys.exit(1)
        with open(manifest_path, "r", encoding="utf-8") as mf:
            man = json.load(mf)
        ordered = sorted(man.values(), key=lambda x: x.get("recorded_at", ""))
        for idx, rec in enumerate(ordered, start=1):
            updates[rec["clip_key"]] = f"https://www.bilibili.com/video/{bvid}?p={idx}"

    # 4. --csv clips_index.csv
    if args.csv:
        with open(args.csv, "r", encoding="utf-8-sig") as cf:
            reader = csv.DictReader(cf)
            for row in reader:
                key = (row.get("clip_key") or "").strip()
                url = (row.get("video_url") or "").strip()
                if key and url:
                    updates[key] = url

    if not updates:
        print("[INFO] 未检测到任何待写入的视频链接。当前 tournament.json 已绑定条数：", len(hv))
        return

    hv.update(updates)
    with open(args.config, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=2)
    print(f"[OK] 已写入 {len(updates)} 条视频链接到 {args.config}（累计已绑定 {len(hv)} 条）：")
    for k, v in list(updates.items())[:15]:
        print(f"  - {k} => {v}")
    if len(updates) > 15:
        print(f"  ... 共 {len(updates)} 条")

    if not args.no_rebuild:
        print("\n[BUILD] 正在重新生成网站静态数据...")
        subprocess.check_call([sys.executable, BUILDER_PATH, "--no-avatar-sync"])
        print("[DONE] 网站数据已更新！可运行「双电脑协作同步.bat」或部署脚本推送到线上。")


if __name__ == "__main__":
    main()
