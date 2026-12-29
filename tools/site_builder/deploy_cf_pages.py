#!/usr/bin/env python3
"""
deploy_cf_pages.py — 一键将 web/ 目录推送到 Cloudflare Pages (https://meijor-stats.pages.dev)
复用本机已登录的 Cloudflare 官方 cf CLI 会话（自动刷新 OAuth Token，不保存任何密钥到代码仓库）。
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
DEFAULT_WEB_DIR = os.path.join(REPO_ROOT, "web")
CF_CFG_PATH = os.path.expandvars(r"%APPDATA%\xdg.config\cloudflare\config\default.json")


def _build_env() -> dict[str, str]:
    env = os.environ.copy()
    extra_paths = [
        os.path.expandvars(r"%LOCALAPPDATA%\Programs\nodejs"),
        r"C:\Program Files\nodejs",
        os.path.expandvars(r"%APPDATA%\npm"),
        os.path.expandvars(r"%LOCALAPPDATA%\Programs\Git\cmd"),
        r"C:\Program Files\Git\cmd",
    ]
    path_key = next((k for k in env if k.lower() == "path"), "PATH")
    env[path_key] = ";".join(extra_paths) + ";" + env.get(path_key, "")
    # Honor Windows proxy if running locally (e.g. Clash 7897)
    if not env.get("HTTPS_PROXY"):
        try:
            import winreg

            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Internet Settings") as k:
                enabled, _ = winreg.QueryValueEx(k, "ProxyEnable")
                if enabled:
                    srv, _ = winreg.QueryValueEx(k, "ProxyServer")
                    if srv:
                        if not srv.startswith("http"):
                            srv = "http://" + srv
                        env["HTTPS_PROXY"] = srv
                        env["HTTP_PROXY"] = srv
                        env["NODE_USE_ENV_PROXY"] = "1"
        except Exception:
            pass
    else:
        env.setdefault("NODE_USE_ENV_PROXY", "1")
    return env


def main() -> None:
    ap = argparse.ArgumentParser(description="一键部署 web/ 目录至 Cloudflare Pages")
    ap.add_argument("--project", default="meijor-stats", help="Cloudflare Pages 项目名（默认 meijor-stats）")
    ap.add_argument("--dir", default=DEFAULT_WEB_DIR, help="待上传静态目录（默认 web）")
    ap.add_argument("--branch", default="main", help="目标分支（默认 main，即生产环境）")
    ap.add_argument("--message", default="Deploy MEIJOR S3 Stats", help="本次部署说明")
    ap.add_argument("--account-id", default="", help="可选：显式指定 Cloudflare Account ID")
    args = ap.parse_args()

    env = _build_env()
    search_path = env.get("PATH") or env.get("Path") or ""
    cf_cmd = shutil.which("cloudflare.cmd", path=search_path) or shutil.which("cf.cmd", path=search_path)
    npx_cmd = shutil.which("npx.cmd", path=search_path)
    if not cf_cmd or not npx_cmd:
        print("[ERR] 未检测到 cloudflare CLI 或 npx，请先运行：npm install --global cf")
        sys.exit(1)

    # 1. Refresh OAuth token and resolve Account ID via official cf CLI
    who = subprocess.run([cf_cmd, "auth", "whoami"], capture_output=True, text=True, env=env, encoding="utf-8", errors="ignore")
    if who.returncode != 0 or '"authenticated": true' not in who.stdout:
        print("[INFO] 本机 Cloudflare CLI 尚未登录或会话已过期，正在打开浏览器重新授权...")
        subprocess.check_call([cf_cmd, "auth", "login", "--no-use-keyring", "--no-device"], env=env)
        who = subprocess.run([cf_cmd, "auth", "whoami"], capture_output=True, text=True, env=env, encoding="utf-8", errors="ignore")
        if who.returncode != 0:
            print("[ERR] Cloudflare 登录失败，请重试。")
            sys.exit(1)

    info = json.loads(who.stdout)
    accounts = info.get("accounts") or []
    account_id = (args.account_id or "").strip() or (accounts[0]["id"] if accounts else "")
    if not account_id:
        # Fallback: query `cloudflare accounts list` directly (whoami occasionally omits accounts)
        for _attempt in range(2):
            acc_res = subprocess.run([cf_cmd, "accounts", "list"], capture_output=True, text=True, env=env, encoding="utf-8", errors="ignore")
            raw_acc = acc_res.stdout or ""
            if acc_res.returncode == 0 and "[" in raw_acc and "]" in raw_acc:
                try:
                    start = raw_acc.find("\n[")
                    start = start + 1 if start >= 0 else raw_acc.index("[")
                    end = raw_acc.rindex("]") + 1
                    parsed_acc = json.loads(raw_acc[start:end]) or []
                    if parsed_acc and isinstance(parsed_acc[0], dict) and parsed_acc[0].get("id"):
                        account_id = parsed_acc[0]["id"]
                        break
                except Exception:
                    pass
    if not account_id:
        print("[ERR] 未查到可用 Cloudflare 账号。")
        sys.exit(1)

    if not os.path.isfile(CF_CFG_PATH):
        print(f"[ERR] 未找到 Cloudflare CLI 凭据文件：{CF_CFG_PATH}")
        sys.exit(1)
    with open(CF_CFG_PATH, "r", encoding="utf-8") as f:
        cf_cfg = json.load(f)
    token = cf_cfg.get("oauth_token")
    if not token:
        print("[ERR] 凭据文件中缺少 oauth_token，请运行 cloudflare.cmd auth login --no-use-keyring --no-device")
        sys.exit(1)

    deploy_env = env.copy()
    deploy_env["CLOUDFLARE_API_TOKEN"] = token
    deploy_env["CLOUDFLARE_ACCOUNT_ID"] = account_id
    deploy_env["WRANGLER_HIDE_BANNER"] = "true"

    print(f"[CF] 正在将 {args.dir}（含 functions/ 云函数）发布至 https://{args.project}.pages.dev (branch={args.branch}) ...")
    cmd = [
        npx_cmd,
        "-y",
        "wrangler",
        "pages",
        "deploy",
        args.dir,
        f"--project-name={args.project}",
        f"--branch={args.branch}",
        "--commit-dirty=true",
        f"--commit-message={args.message}",
    ]
    subprocess.check_call(cmd, env=deploy_env, cwd=REPO_ROOT)
    print(f"\n[DONE] 发布成功！公网网址：https://{args.project}.pages.dev/")


if __name__ == "__main__":
    main()
