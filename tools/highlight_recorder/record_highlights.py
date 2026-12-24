#!/usr/bin/env python3
"""
record_highlights.py — 妹JOR 数据台 · 本机 CS2 全自动 3K/4K/5K 第一视角 MP4 录制助手
零第三方 pip 依赖（纯 Python 标准库），专为 Windows + CS2 + OBS Studio (WebSocket v5) 打造。

核心功能：
  1. 自动读取 web/data/matches/*.json 中的全部 3K / 4K / 5K 高光（支持按击杀数/场次/回合/选手筛选）
  2. 自动从 demo/妹2 解压对应 .dem 到 CS2 的 replays/ 目录（纯 ASCII 文件名，彻底避开中文路径坑）
  3. 通过 CS2 原生 -condebug 日志 + 快捷键触发动态 .cfg 控制 playdemo / demo_gototick / spec_player / demo_resume
  4. 通过内置纯 Python OBS WebSocket v5 客户端全自动 StartRecord / StopRecord，并自动重命名归档到 highlights_mp4/
  5. 同时支持：
     - --check          : 一键环境自检（CS2、OBS、WebSocket 状态、Demo 目录、180 段高光统计）
     - --enable-obs-ws  : 一键在 OBS 配置中开启 WebSocket 服务（端口 4455）
     - --mode obs       : 全自动 CS2 + OBS 批量录屏模式（默认，推荐配合 RTX NVENC 硬件编码）
     - --mode playlist  : 免 OBS 模式，自动生成 CS2 游戏内 F8 一键顺序切镜配置文件（配合 ShadowPlay/手动录）
     - --export-csv     : 导出全部 3K/4K/5K 索引表 highlights_mp4/clips_index.csv（方便对照填 B站 BV 号）
"""
from __future__ import annotations

import argparse
import base64
import csv
import ctypes
import glob
import hashlib
import json
import os
import re
import shutil
import socket
import struct
import subprocess
import sys
import time
import zipfile
from ctypes import wintypes

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
DEFAULT_MATCHES_DIR = os.path.join(REPO_ROOT, "web", "data", "matches")
DEFAULT_DEMO_DIR = os.path.join(REPO_ROOT, "demo", "妹2")
DEFAULT_OUT_DIR = os.path.join(REPO_ROOT, "highlights_mp4")
OBS_WS_CFG_PATH = os.path.expandvars(r"%APPDATA%\obs-studio\plugin_config\obs-websocket\config.json")


# ============================================================================
# 1. Pure-Python RFC6455 + OBS WebSocket v5 Client (zero external pip packages)
# ============================================================================
class ObsWsError(RuntimeError):
    pass


class ObsWsClient:
    def __init__(self, host: str = "127.0.0.1", port: int = 4455, password: str = "", timeout: float = 8.0):
        self.host = host
        self.port = int(port)
        self.password = password or ""
        self.timeout = timeout
        self.sock: socket.socket | None = None
        self._buf = bytearray()
        self._req_seq = 0

    def connect(self) -> dict:
        self.sock = socket.create_connection((self.host, self.port), timeout=self.timeout)
        self.sock.settimeout(self.timeout)
        key = base64.b64encode(os.urandom(16)).decode("ascii")
        req = (
            f"GET / HTTP/1.1\r\n"
            f"Host: {self.host}:{self.port}\r\n"
            f"Upgrade: websocket\r\n"
            f"Connection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\n"
            f"Sec-WebSocket-Version: 13\r\n\r\n"
        )
        self.sock.sendall(req.encode("ascii"))

        header_end = -1
        while header_end < 0:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise ObsWsError("OBS WebSocket 连接在握手阶段被关闭")
            self._buf.extend(chunk)
            header_end = self._buf.find(b"\r\n\r\n")
        raw_hdr = bytes(self._buf[:header_end]).decode("iso-8859-1", errors="ignore")
        del self._buf[: header_end + 4]
        if " 101 " not in raw_hdr.splitlines()[0]:
            raise ObsWsError(f"OBS WebSocket 握手失败: {raw_hdr.splitlines()[0]}")

        hello = self._recv_json()
        if hello.get("op") != 0:
            raise ObsWsError(f"未收到 OBS Hello 包: {hello}")
        hd = hello.get("d", {})
        ident_d: dict = {"rpcVersion": 1, "eventSubscriptions": 0}
        auth_info = hd.get("authentication")
        if auth_info:
            if not self.password:
                raise ObsWsError("OBS WebSocket 已开启密码验证，但未提供密码（请检查 OBS 配置或传入 --obs-password）")
            secret = base64.b64encode(
                hashlib.sha256((self.password + auth_info["salt"]).encode("utf-8")).digest()
            ).decode("ascii")
            auth_str = base64.b64encode(
                hashlib.sha256((secret + auth_info["challenge"]).encode("utf-8")).digest()
            ).decode("ascii")
            ident_d["authentication"] = auth_str

        self._send_json({"op": 1, "d": ident_d})
        resp = self._recv_json()
        if resp.get("op") != 2:
            raise ObsWsError(f"OBS WebSocket 鉴权失败: {resp}")
        return resp.get("d", {})

    def close(self) -> None:
        if self.sock:
            try:
                self._send_frame(0x8, b"")
            except Exception:
                pass
            try:
                self.sock.close()
            except Exception:
                pass
            self.sock = None

    def _read_exact(self, n: int) -> bytes:
        assert self.sock is not None
        while len(self._buf) < n:
            chunk = self.sock.recv(max(4096, n - len(self._buf)))
            if not chunk:
                raise ObsWsError("OBS WebSocket 连接已断开")
            self._buf.extend(chunk)
        out = bytes(self._buf[:n])
        del self._buf[:n]
        return out

    def _send_frame(self, opcode: int, payload: bytes) -> None:
        assert self.sock is not None
        mask_key = os.urandom(4)
        length = len(payload)
        hdr = bytearray([0x80 | (opcode & 0x0F)])
        if length < 126:
            hdr.append(0x80 | length)
        elif length < 65536:
            hdr.append(0x80 | 126)
            hdr.extend(struct.pack("!H", length))
        else:
            hdr.append(0x80 | 127)
            hdr.extend(struct.pack("!Q", length))
        hdr.extend(mask_key)
        masked = bytes(b ^ mask_key[i & 3] for i, b in enumerate(payload))
        self.sock.sendall(bytes(hdr) + masked)

    def _send_json(self, obj: dict) -> None:
        data = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self._send_frame(0x1, data)

    def _recv_json(self) -> dict:
        fragments = bytearray()
        while True:
            b1, b2 = self._read_exact(2)
            fin = (b1 & 0x80) != 0
            opcode = b1 & 0x0F
            masked = (b2 & 0x80) != 0
            length = b2 & 0x7F
            if length == 126:
                length = struct.unpack("!H", self._read_exact(2))[0]
            elif length == 127:
                length = struct.unpack("!Q", self._read_exact(8))[0]
            mask_key = self._read_exact(4) if masked else None
            payload = self._read_exact(length)
            if mask_key:
                payload = bytes(b ^ mask_key[i & 3] for i, b in enumerate(payload))

            if opcode == 0x9:  # Ping
                self._send_frame(0xA, payload)
                continue
            if opcode == 0xA:  # Pong
                continue
            if opcode == 0x8:  # Close
                raise ObsWsError("OBS WebSocket 服务端主动关闭连接")

            fragments.extend(payload)
            if fin:
                return json.loads(fragments.decode("utf-8"))

    def call(self, request_type: str, request_data: dict | None = None) -> dict:
        self._req_seq += 1
        rid = f"meijor_{self._req_seq}"
        payload = {"op": 6, "d": {"requestType": request_type, "requestId": rid}}
        if request_data:
            payload["d"]["requestData"] = request_data
        self._send_json(payload)
        while True:
            msg = self._recv_json()
            if msg.get("op") == 7 and msg.get("d", {}).get("requestId") == rid:
                d = msg["d"]
                st = d.get("requestStatus", {})
                if not st.get("result"):
                    raise ObsWsError(f"OBS 请求 {request_type} 失败: {st}")
                return d.get("responseData") or {}


# ============================================================================
# 2. Windows Auto-Detection Helpers (CS2, OBS, Win32 Focus + ScanCode Keypress)
# ============================================================================
def find_cs2_root() -> str | None:
    candidates = []
    try:
        import winreg

        for root in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
            for sub in (r"Software\Valve\Steam", r"SOFTWARE\WOW6432Node\Valve\Steam"):
                try:
                    with winreg.OpenKey(root, sub) as k:
                        val, _ = winreg.QueryValueEx(k, "SteamPath")
                        if val:
                            candidates.append(os.path.normpath(val))
                except OSError:
                    pass
    except Exception:
        pass

    steam_libs = list(dict.fromkeys(candidates))
    for sp in list(steam_libs):
        vdf = os.path.join(sp, "steamapps", "libraryfolders.vdf")
        if os.path.isfile(vdf):
            try:
                with open(vdf, "r", encoding="utf-8", errors="ignore") as f:
                    for m in re.finditer(r'"path"\s+"([^"]+)"', f.read()):
                        lib = os.path.normpath(m.group(1).replace("\\\\", "\\"))
                        if lib not in steam_libs:
                            steam_libs.append(lib)
            except OSError:
                pass

    for lib in steam_libs:
        cand = os.path.join(lib, "steamapps", "common", "Counter-Strike Global Offensive")
        if os.path.isfile(os.path.join(cand, "game", "bin", "win64", "cs2.exe")):
            return cand

    for drv in ("C:", "D:", "E:", "F:"):
        for rel in (
            r"Steam\steamapps\common\Counter-Strike Global Offensive",
            r"Program Files (x86)\Steam\steamapps\common\Counter-Strike Global Offensive",
            r"SteamLibrary\steamapps\common\Counter-Strike Global Offensive",
        ):
            cand = os.path.join(drv + "\\", rel)
            if os.path.isfile(os.path.join(cand, "game", "bin", "win64", "cs2.exe")):
                return cand
    return None


def find_obs_exe() -> str | None:
    for p in (
        r"D:\obs-studio\bin\64bit\obs64.exe",
        r"C:\Program Files\obs-studio\bin\64bit\obs64.exe",
        r"C:\Program Files (x86)\obs-studio\bin\64bit\obs64.exe",
        r"E:\obs-studio\bin\64bit\obs64.exe",
    ):
        if os.path.isfile(p):
            return p
    return shutil.which("obs64") or shutil.which("obs64.exe")


def read_obs_ws_config() -> dict:
    if os.path.isfile(OBS_WS_CFG_PATH):
        try:
            with open(OBS_WS_CFG_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {}


def is_process_running(exe_name: str) -> bool:
    exe_l = exe_name.lower()
    try:
        import psutil

        return any((p.info.get("name") or "").lower() == exe_l for p in psutil.process_iter(["name"]))
    except Exception:
        try:
            out = subprocess.check_output(["tasklist", "/FI", f"IMAGENAME eq {exe_name}"], text=True, errors="ignore")
            return exe_l in out.lower()
        except Exception:
            return False


def enable_obs_websocket_config() -> None:
    if not os.path.isfile(OBS_WS_CFG_PATH):
        print(f"[ERR] 未找到 OBS WebSocket 配置文件：{OBS_WS_CFG_PATH}")
        print("      请先打开一次 OBS Studio，再重试本命令。")
        sys.exit(1)
    if is_process_running("obs64.exe"):
        print("[WARN] 检测到 OBS Studio 正在运行！修改配置前请先关闭 OBS，或在 OBS 菜单『工具 → WebSocket 服务器设置』中手动勾选『开启 WebSocket 服务器』。")
        sys.exit(1)
    with open(OBS_WS_CFG_PATH, "r", encoding="utf-8") as f:
        cfg = json.load(f)
    bak = OBS_WS_CFG_PATH + ".bak"
    if not os.path.isfile(bak):
        shutil.copy2(OBS_WS_CFG_PATH, bak)
    cfg["server_enabled"] = True
    with open(OBS_WS_CFG_PATH, "w", encoding="utf-8") as f:
        json.dump(cfg, f, indent=2, ensure_ascii=False)
    print(f"[OK] 已开启 OBS WebSocket 服务！（端口：{cfg.get('server_port', 4455)}，已备份原配置至 {bak}）")
    print("     现在启动 OBS Studio（确保场景已添加「游戏采集 / 窗口采集 CS2」），即可运行全自动录制！")


# Win32 SendInput structs for hardware scancode F10 trigger (works with SDL2 / Source 2)
class _KEYBDINPUT(ctypes.Structure):
    _fields_ = [
        ("wVk", wintypes.WORD),
        ("wScan", wintypes.WORD),
        ("dwFlags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("dwExtraInfo", ctypes.c_size_t),
    ]


class _MOUSEINPUT(ctypes.Structure):
    _fields_ = [
        ("dx", wintypes.LONG),
        ("dy", wintypes.LONG),
        ("mouseData", wintypes.DWORD),
        ("dwFlags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("dwExtraInfo", ctypes.c_size_t),
    ]


class _HARDWAREINPUT(ctypes.Structure):
    _fields_ = [("uMsg", wintypes.DWORD), ("wParamL", wintypes.WORD), ("wParamH", wintypes.WORD)]


class _INPUT_UNION(ctypes.Union):
    _fields_ = [("ki", _KEYBDINPUT), ("mi", _MOUSEINPUT), ("hi", _HARDWAREINPUT)]


class _INPUT(ctypes.Structure):
    _fields_ = [("type", wintypes.DWORD), ("union", _INPUT_UNION)]


def find_cs2_hwnd() -> int:
    user32 = ctypes.windll.user32
    found = [0]

    @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    def _enum_cb(hwnd, _lp):
        if not user32.IsWindowVisible(hwnd):
            return True
        buf = ctypes.create_unicode_buffer(256)
        user32.GetWindowTextW(hwnd, buf, 256)
        title = buf.value or ""
        if "Counter-Strike 2" in title or title.strip() == "CS2":
            found[0] = hwnd
            return False
        return True

    user32.EnumWindows(_enum_cb, 0)
    return found[0]


def focus_window_and_press_f7(hwnd: int) -> bool:
    if not hwnd:
        return False
    user32 = ctypes.windll.user32
    kernel32 = ctypes.windll.kernel32
    SW_RESTORE = 9
    if user32.IsIconic(hwnd):
        user32.ShowWindow(hwnd, SW_RESTORE)
    fg = user32.GetForegroundWindow()
    if fg != hwnd:
        cur_tid = kernel32.GetCurrentThreadId()
        fg_tid = user32.GetWindowThreadProcessId(fg, None) if fg else 0
        tgt_tid = user32.GetWindowThreadProcessId(hwnd, None)
        if fg_tid and fg_tid != cur_tid:
            user32.AttachThreadInput(fg_tid, cur_tid, True)
        if tgt_tid and tgt_tid != cur_tid:
            user32.AttachThreadInput(tgt_tid, cur_tid, True)
        user32.BringWindowToTop(hwnd)
        user32.SetForegroundWindow(hwnd)
        if fg_tid and fg_tid != cur_tid:
            user32.AttachThreadInput(fg_tid, cur_tid, False)
        if tgt_tid and tgt_tid != cur_tid:
            user32.AttachThreadInput(tgt_tid, cur_tid, False)
        time.sleep(0.18)

    # Hardware scancode for F7 is 0x41 (no OS menu-bar or CS2 quit conflict)
    INPUT_KEYBOARD = 1
    KEYEVENTF_SCANCODE = 0x0008
    KEYEVENTF_KEYUP = 0x0002
    down = _INPUT(type=INPUT_KEYBOARD, union=_INPUT_UNION(ki=_KEYBDINPUT(0, 0x41, KEYEVENTF_SCANCODE, 0, 0)))
    up = _INPUT(
        type=INPUT_KEYBOARD,
        union=_INPUT_UNION(ki=_KEYBDINPUT(0, 0x41, KEYEVENTF_SCANCODE | KEYEVENTF_KEYUP, 0, 0)),
    )
    arr = (_INPUT * 2)(down, up)
    user32.SendInput(1, ctypes.byref(arr[0]), ctypes.sizeof(_INPUT))
    time.sleep(0.06)
    user32.SendInput(1, ctypes.byref(arr[1]), ctypes.sizeof(_INPUT))
    return True


# ============================================================================
# 3. Highlight Catalog Loader
# ============================================================================
def sanitize_filename(text: str) -> str:
    s = re.sub(r'[\\/:*?"<>|\r\n\t]+', "_", str(text or "").strip())
    s = re.sub(r"\s+", "_", s).strip("._")
    return s[:40] or "clip"


def load_all_clips(matches_dir: str) -> list[dict]:
    clips = []
    for path in sorted(glob.glob(os.path.join(matches_dir, "m*.json"))):
        with open(path, "r", encoding="utf-8") as f:
            m = json.load(f)
        for h in m.get("highlights", []):
            key = h.get("clip_key") or f"{m['id']}_r{h['round']}"
            wpn_main = (h.get("weapons") or ["multi"])[0]
            suggested_name = f"{key}_{h['kills']}K_{sanitize_filename(h['player_name'])}_{sanitize_filename(wpn_main)}.mp4"
            clips.append({
                "clip_key": key,
                "id": h["id"],
                "match_id": m["id"],
                "date": m.get("date", ""),
                "round_label": m.get("round_label", ""),
                "map": m.get("map", ""),
                "map_name": m.get("map_name", ""),
                "dem_name": m.get("dem_name", ""),
                "source_file": m.get("source_file", ""),
                "round": int(h["round"]),
                "player_name": h["player_name"],
                "raw_name": h.get("raw_name") or h["player_name"],
                "steamid": h.get("steamid", ""),
                "account_id": h.get("account_id"),
                "side": h.get("side", ""),
                "kills": int(h["kills"]),
                "weapons": h.get("weapons", []),
                "hs_count": int(h.get("hs_count", 0)),
                "is_clutch": bool(h.get("is_clutch", False)),
                "clutch_vs": int(h.get("clutch_vs", 0)),
                "start_tick": int(h["start_tick"]),
                "end_tick": int(h["end_tick"]),
                "duration_sec": float(h["duration_sec"]),
                "video_url": h.get("video_url", ""),
                "suggested_mp4": suggested_name,
            })
    clips.sort(key=lambda c: (-c["kills"], c["match_id"], c["round"], c["player_name"]))
    return clips


def filter_clips(clips: list[dict], args: argparse.Namespace, manifest: dict) -> list[dict]:
    out = []
    match_set = {x.strip().lower() for x in args.match.split(",") if x.strip()} if args.match else None
    for c in clips:
        if c["kills"] < args.min_kills:
            continue
        if match_set and c["match_id"].lower() not in match_set:
            continue
        if args.round is not None and c["round"] != args.round:
            continue
        if args.player and args.player.lower() not in c["player_name"].lower() and args.player.lower() not in c["raw_name"].lower():
            continue
        if args.only_missing:
            if c["video_url"]:
                continue
            rec_item = manifest.get(c["clip_key"])
            if rec_item and os.path.isfile(rec_item.get("local_file", "")):
                continue
        out.append(c)
    if args.limit and args.limit > 0:
        out = out[: args.limit]
    return out


# ============================================================================
# 4. CS2 Console Log Watcher & CFG Command Driver
# ============================================================================
class Cs2Controller:
    def __init__(self, cs2_root: str, clean_hud: bool = False, xray: bool = False):
        self.cs2_root = cs2_root
        self.cs2_exe = os.path.join(cs2_root, "game", "bin", "win64", "cs2.exe")
        self.csgo_dir = os.path.join(cs2_root, "game", "csgo")
        self.cfg_dir = os.path.join(self.csgo_dir, "cfg")
        self.replays_dir = os.path.join(self.csgo_dir, "replays")
        self.console_log = os.path.join(self.csgo_dir, "console.log")
        self.clean_hud = clean_hud
        self.xray = xray
        self._log_pos = 0
        self._cmd_seq = 0
        self._hwnd = 0
        self.proc: subprocess.Popen | None = None

    def write_init_cfg(self) -> None:
        os.makedirs(self.cfg_dir, exist_ok=True)
        lines = [
            "// Auto-generated by 妹JOR Highlight Recorder",
            "con_enable 1",
            f"cl_draw_only_deathnotices {1 if self.clean_hud else 0}",
            f"spec_show_xray {1 if self.xray else 0}",
            "tv_nochat 1",
            "snd_mute_losefocus 0",
            "sv_cheats 1",
            'bind F7 "exec meijor_rec_cmd.cfg"',
            "echo [MEIJOR_REC] INIT_READY",
            "",
        ]
        with open(os.path.join(self.cfg_dir, "meijor_rec_init.cfg"), "w", encoding="utf-8", newline="\n") as f:
            f.write("\n".join(lines))

    def ensure_launched(self, width: int, height: int, attach_existing: bool) -> None:
        self.write_init_cfg()
        if attach_existing and is_process_running("cs2.exe"):
            self._hwnd = find_cs2_hwnd()
            if os.path.isfile(self.console_log):
                self._log_pos = os.path.getsize(self.console_log)
            print("[CS2] 已附加到正在运行的 CS2 进程（请确保已带 -condebug 且已在控制台执行 exec meijor_rec_init）。")
            return

        if is_process_running("cs2.exe"):
            print("[ERR] 检测到 CS2 已在运行。请先关闭 CS2，或加上 --attach 参数复用当前窗口。")
            sys.exit(1)

        if os.path.isfile(self.console_log):
            try:
                os.remove(self.console_log)
            except OSError:
                pass
        self._log_pos = 0

        cmd = [
            self.cs2_exe,
            "-insecure",
            "-novid",
            "-condebug",
            "-windowed",
            "-noborder",
            "-w",
            str(width),
            "-h",
            str(height),
            "+exec",
            "meijor_rec_init.cfg",
        ]
        print(f"[CS2] 正在以无边框窗口模式启动 CS2 ({width}x{height}, -insecure -condebug)...")
        self.proc = subprocess.Popen(cmd, cwd=os.path.dirname(self.cs2_exe))

        t0 = time.time()
        while time.time() - t0 < 75.0:
            self._hwnd = find_cs2_hwnd()
            chunk = self._read_log_chunk()
            if "FATAL ERROR" in chunk or "SteamAPI_Init failed" in chunk:
                raise RuntimeError("CS2 启动失败：未能连接本地 Steam 客户端（请先打开并登录 Steam 后重试）。")
            if "[MEIJOR_REC] INIT_READY" in chunk:
                print(f"[CS2] 启动完成并就绪（耗时 {time.time() - t0:.1f}s）。")
                time.sleep(2.0)
                return
            if self.proc and self.proc.poll() is not None:
                raise RuntimeError(f"CS2 进程意外退出（退出码 {self.proc.returncode}），请检查 Steam 是否已登录。")
            time.sleep(0.5)
        if not self._hwnd:
            self._hwnd = find_cs2_hwnd()
        print("[WARN] 75 秒内未在 console.log 看到 INIT_READY，将继续尝试驱动（请确认 CS2 已进主菜单）。")

    def _read_log_chunk(self) -> str:
        if not os.path.isfile(self.console_log):
            return ""
        try:
            sz = os.path.getsize(self.console_log)
            if sz < self._log_pos:
                self._log_pos = 0
            if sz == self._log_pos:
                return ""
            with open(self.console_log, "rb") as f:
                f.seek(self._log_pos)
                data = f.read()
                self._log_pos = f.tell()
            return data.decode("utf-8", errors="ignore")
        except OSError:
            return ""

    def wait_for_log(self, needles: list[str], timeout: float) -> str | None:
        t0 = time.time()
        buf = ""
        while time.time() - t0 < timeout:
            if os.path.isfile(self.console_log):
                try:
                    sz = os.path.getsize(self.console_log)
                    if sz < self._log_pos:
                        self._log_pos = 0
                    if sz > self._log_pos:
                        with open(self.console_log, "rb") as f:
                            f.seek(self._log_pos)
                            chunk = f.read().decode("utf-8", errors="ignore")
                            self._log_pos = f.tell()
                        buf += chunk
                        for nd in needles:
                            if nd in buf:
                                return nd
                except OSError:
                    pass
            time.sleep(0.15)
        return None

    def send_commands(self, commands: list[str], wait_ack: bool = True, timeout: float = 8.0) -> bool:
        self._cmd_seq += 1
        token = f"[MEIJOR_REC] ACK_{self._cmd_seq}"
        body = "\n".join(commands + [f"echo {token}", ""])
        cmd_path = os.path.join(self.cfg_dir, "meijor_rec_cmd.cfg")
        with open(cmd_path, "w", encoding="utf-8", newline="\n") as f:
            f.write(body)
        if not self._hwnd:
            self._hwnd = find_cs2_hwnd()
        focus_window_and_press_f7(self._hwnd)
        if not wait_ack:
            return True
        return self.wait_for_log([token], timeout) is not None

    def stage_demo(self, demo_dir: str, clip: dict) -> str:
        os.makedirs(self.replays_dir, exist_ok=True)
        dest_name = f"meijor_{clip['match_id']}.dem"
        dest_path = os.path.join(self.replays_dir, dest_name)
        if os.path.isfile(dest_path) and os.path.getsize(dest_path) > 1024 * 1024:
            return f"replays/{dest_name}"

        src_file = clip.get("source_file") or ""
        src_path = os.path.join(demo_dir, src_file) if src_file else ""
        if src_path and os.path.isfile(src_path):
            if src_path.lower().endswith(".zip"):
                print(f"[DEM] 正在解压 {src_file} -> replays/{dest_name} ...")
                with zipfile.ZipFile(src_path, "r") as zf:
                    dems = [n for n in zf.namelist() if n.lower().endswith(".dem")]
                    if not dems:
                        raise FileNotFoundError(f"压缩包内未找到 .dem 文件：{src_path}")
                    with zf.open(dems[0]) as src_f, open(dest_path, "wb") as dst_f:
                        shutil.copyfileobj(src_f, dst_f, length=4 * 1024 * 1024)
                return f"replays/{dest_name}"
            shutil.copy2(src_path, dest_path)
            return f"replays/{dest_name}"

        # Fallback: search by dem_name directly inside demo_dir
        alt = os.path.join(demo_dir, clip["dem_name"])
        if os.path.isfile(alt):
            shutil.copy2(alt, dest_path)
            return f"replays/{dest_name}"
        raise FileNotFoundError(f"未在 {demo_dir} 找到对局 {clip['match_id']} 的 Demo 文件（期望：{src_file or clip['dem_name']}）")

    def cleanup_demo(self, match_id: str) -> None:
        p = os.path.join(self.replays_dir, f"meijor_{match_id}.dem")
        if os.path.isfile(p):
            try:
                os.remove(p)
            except OSError:
                pass


def build_spec_commands(clip: dict, clean_hud: bool, xray: bool) -> list[str]:
    safe_name = clip["raw_name"].replace('"', "")
    cmds = [
        "spec_mode 1",
        f'spec_player "{safe_name}"',
    ]
    if clip.get("account_id"):
        cmds.append(f"spec_lock_to_accountid {clip['account_id']}")
    cmds.append(f"spec_show_xray {1 if xray else 0}")
    cmds.append(f"cl_draw_only_deathnotices {1 if clean_hud else 0}")
    return cmds


def wait_file_ready(path: str, timeout: float = 12.0) -> bool:
    t0 = time.time()
    last_sz = -1
    stable_cnt = 0
    while time.time() - t0 < timeout:
        if os.path.isfile(path):
            try:
                sz = os.path.getsize(path)
                if sz > 0 and sz == last_sz:
                    stable_cnt += 1
                    if stable_cnt >= 3:
                        return True
                else:
                    stable_cnt = 0
                    last_sz = sz
            except OSError:
                pass
        time.sleep(0.35)
    return os.path.isfile(path) and os.path.getsize(path) > 0


# ============================================================================
# 5. Mode Implementations (check / list / export-csv / playlist / obs)
# ============================================================================
def run_check(clips: list[dict], args: argparse.Namespace) -> None:
    cs2_root = args.cs2_dir or find_cs2_root()
    obs_exe = find_obs_exe()
    ws_cfg = read_obs_ws_config()
    c5 = sum(1 for c in clips if c["kills"] >= 5)
    c4 = sum(1 for c in clips if c["kills"] == 4)
    c3 = sum(1 for c in clips if c["kills"] == 3)
    dur_45 = sum(c["duration_sec"] for c in clips if c["kills"] >= 4)
    dur_all = sum(c["duration_sec"] for c in clips)

    print("=" * 68)
    print("  妹JOR 数据台 · 本机 CS2 集锦自动录制环境自检")
    print("=" * 68)
    print(f"  CS2 安装路径     : {cs2_root or '❌ 未找到（请通过 --cs2-dir 指定）'}")
    print(f"  Demo 目录        : {args.demo_dir} ({'✅ 存在' if os.path.isdir(args.demo_dir) else '❌ 不存在'})")
    print(f"  MP4 输出目录     : {args.out_dir}")
    print(f"  OBS Studio       : {obs_exe or '❌ 未找到'}")
    if ws_cfg:
        en = ws_cfg.get("server_enabled", False)
        port = ws_cfg.get("server_port", 4455)
        print(f"  OBS WebSocket    : 端口 {port} | 配置开关={'✅ 已开启' if en else '⚠ 未开启（可运行 --enable-obs-ws 一键开启）'}")
        if is_process_running("obs64.exe") and en:
            try:
                cli = ObsWsClient("127.0.0.1", port, ws_cfg.get("server_password", ""), timeout=3.0)
                cli.connect()
                ver = cli.call("GetVersion")
                rec_dir = cli.call("GetRecordDirectory").get("recordDirectory", "")
                cli.close()
                print(f"  OBS 实时握手     : ✅ 连接成功！OBS {ver.get('obsVersion')} | 录制目录: {rec_dir}")
            except Exception as e:
                print(f"  OBS 实时握手     : ⚠ 暂未连通（{e}）")
        else:
            print(f"  OBS 运行状态     : {'运行中' if is_process_running('obs64.exe') else '未启动（录制前打开 OBS 即可）'}")
    else:
        print("  OBS WebSocket    : 未找到 config.json")

    print("-" * 68)
    print(f"  已发现全部高光   : {len(clips)} 段  (5K ACE: {c5} | 4K: {c4} | 3K: {c3})")
    print(f"  已绑定视频链接   : {sum(1 for c in clips if c['video_url'])} / {len(clips)} 段")
    print(f"  预计录屏纯时长   : 仅录 5K+4K ({c5+c4}段) ≈ {dur_45/60:.1f} 分钟 | 录全量 ({len(clips)}段) ≈ {dur_all/60:.1f} 分钟")
    print("=" * 68)
    if c5:
        print("\n★ 本届 5K ACE 镜头：")
        for c in clips:
            if c["kills"] >= 5:
                print(f"  - [{c['clip_key']}] {c['map_name']} R{c['round']} | {c['player_name']} ({'/'.join(c['weapons'])}) | {c['duration_sec']}s")


def run_list(clips: list[dict]) -> None:
    print(f"{'Key':<14} {'Kills':<6} {'Map':<9} {'R':<4} {'Player':<14} {'Duration':<8} {'Weapons':<22} {'Video'}")
    print("-" * 92)
    for c in clips:
        v_lbl = c["video_url"][:22] if c["video_url"] else "—"
        print(
            f"{c['clip_key']:<14} {str(c['kills'])+'K':<6} {c['map_name']:<9} R{c['round']:<3} "
            f"{c['player_name']:<14} {str(c['duration_sec'])+'s':<8} {'/'.join(c['weapons'][:2]):<22} {v_lbl}"
        )
    print(f"\n共列出 {len(clips)} 段高光镜头。")


def run_export_csv(clips: list[dict], out_dir: str) -> None:
    os.makedirs(out_dir, exist_ok=True)
    csv_path = os.path.join(out_dir, "clips_index.csv")
    with open(csv_path, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow([
            "clip_key", "match_id", "round_label", "map", "round", "kills",
            "player_name", "side", "weapons", "hs_count", "duration_sec",
            "start_tick", "end_tick", "suggested_mp4", "video_url",
        ])
        for c in clips:
            w.writerow([
                c["clip_key"], c["match_id"], c["round_label"], c["map_name"], c["round"], c["kills"],
                c["player_name"], c["side"], "/".join(c["weapons"]), c["hs_count"], c["duration_sec"],
                c["start_tick"], c["end_tick"], c["suggested_mp4"], c["video_url"],
            ])
    print(f"[OK] 已导出 {len(clips)} 条高光清单 -> {csv_path}")
    print("     你可以直接在 Excel 里把 video_url 列填上 B站 BV 号或 MP4 直链，再运行 link_videos.py --csv 批量挂上网站！")


def run_playlist_mode(clips: list[dict], args: argparse.Namespace) -> None:
    cs2_root = args.cs2_dir or find_cs2_root()
    if not cs2_root:
        print("[ERR] 未找到 CS2 安装目录，请通过 --cs2-dir 指定。")
        sys.exit(1)
    if not clips:
        print("[INFO] 没有符合筛选条件的高光片段。")
        return

    ctrl = Cs2Controller(cs2_root, clean_hud=args.clean_hud, xray=args.xray)
    os.makedirs(ctrl.cfg_dir, exist_ok=True)

    # Group by match so playdemo only runs when match changes
    ordered = sorted(clips, key=lambda c: (c["match_id"], -c["kills"], c["round"]))
    staged_matches = set()
    if not args.dry_run:
        for c in ordered:
            if c["match_id"] not in staged_matches:
                ctrl.stage_demo(args.demo_dir, c)
                staged_matches.add(c["match_id"])

    prev_match = None
    for idx, c in enumerate(ordered, start=1):
        step_file = os.path.join(ctrl.cfg_dir, f"meijor_pl_{idx}.cfg")
        next_bind = f'bind F8 "exec meijor_pl_{idx + 1}.cfg"' if idx < len(ordered) else 'bind F8 "echo [MEIJOR] 全部高光已播放完毕！"'
        lines = [
            f"// Step {idx}/{len(ordered)}: {c['clip_key']} {c['kills']}K {c['player_name']}",
            f'echo "========================================"',
            f'echo "[MEIJOR {idx}/{len(ordered)}] {c["clip_key"]} | {c["kills"]}K | {c["player_name"]} | {c["map_name"]} R{c["round"]} ({c["duration_sec"]}s)"',
        ]
        if c["match_id"] != prev_match:
            lines.append(f'playdemo "replays/meijor_{c["match_id"]}.dem"')
            lines.append(f'echo "提示：首次加载地图后，请再按一次 F9 跳到精确时间点！"')
            prev_match = c["match_id"]
        jump_lines = [
            f"demo_gototick {max(0, c['start_tick'] - 64)}",
            *build_spec_commands(c, args.clean_hud, args.xray),
            "demo_resume",
        ]
        # F9 replays/re-jumps current clip cleanly after map finishes loading
        jump_cfg = os.path.join(ctrl.cfg_dir, f"meijor_pl_{idx}_jump.cfg")
        if not args.dry_run:
            with open(jump_cfg, "w", encoding="utf-8", newline="\n") as jf:
                jf.write("\n".join(jump_lines + [""]))
            with open(step_file, "w", encoding="utf-8", newline="\n") as sf:
                sf.write("\n".join(lines + jump_lines + [f'bind F9 "exec meijor_pl_{idx}_jump.cfg"', next_bind, ""]))

    master_path = os.path.join(ctrl.cfg_dir, "meijor_playlist.cfg")
    if not args.dry_run:
        with open(master_path, "w", encoding="utf-8", newline="\n") as mf:
            mf.write("\n".join([
                "con_enable 1",
                "tv_nochat 1",
                'bind F8 "exec meijor_pl_1.cfg"',
                f'echo "[MEIJOR] 已加载 {len(ordered)} 段高光播单！按 F8 跳下一段，按 F9 重跳当前段。"',
                "",
            ]))
    print(f"[OK] {'[DRY-RUN] 模拟' if args.dry_run else '已'}生成 {len(ordered)} 段高光游戏内播单 -> {master_path}")
    print("     使用方式：打开 CS2 控制台输入 exec meijor_playlist ，随后按 F8 顺序跳播每段高光、按 F9 重放当前镜头。")


def run_obs_auto_mode(clips: list[dict], args: argparse.Namespace, manifest: dict, manifest_path: str) -> None:
    if not clips:
        print("[INFO] 没有符合筛选条件（或尚未录制）的高光片段。")
        return

    cs2_root = args.cs2_dir or find_cs2_root()
    if not cs2_root:
        print("[ERR] 未找到 CS2 安装目录，请通过 --cs2-dir 指定。")
        sys.exit(1)

    ws_cfg = read_obs_ws_config()
    obs_port = args.obs_port or int(ws_cfg.get("server_port", 4455))
    obs_pass = args.obs_password if args.obs_password is not None else str(ws_cfg.get("server_password", ""))

    # Group clips by match_id so each demo is unzipped & loaded only ONCE
    by_match: dict[str, list[dict]] = {}
    for c in clips:
        by_match.setdefault(c["match_id"], []).append(c)

    total_sec = sum(c["duration_sec"] + args.seek_wait + args.post_pad for c in clips) + len(by_match) * args.load_wait
    print(f"[PLAN] 待录制 {len(clips)} 段高光（覆盖 {len(by_match)} 场对局），预计总耗时约 {total_sec / 60:.1f} 分钟。")

    if args.dry_run:
        for mid, mclips in by_match.items():
            print(f"  Match {mid} ({mclips[0]['map_name']}): {len(mclips)} clips")
            for c in mclips:
                print(f"    - {c['clip_key']}: {c['kills']}K {c['player_name']} R{c['round']} tick {c['start_tick']}->{c['end_tick']} ({c['duration_sec']}s) -> {c['suggested_mp4']}")
        print("[DRY-RUN] 演练完成，未启动 CS2 或 OBS。")
        return

    # 0. Verify Steam is running before launching CS2 (CS2 SteamAPI_Init requires logged-in Steam)
    if not args.attach and not is_process_running("steam.exe"):
        print("[ERR] 检测到 Steam 客户端未运行！CS2 回放 Demo 需要先打开并登录 Steam。")
        print("      请先打开 Steam 并确保已登录账号，然后重新运行录制命令。")
        sys.exit(1)

    # 1. Auto-launch OBS minimized if not running, then connect to OBS WebSocket v5
    obs_proc: subprocess.Popen | None = None
    if not is_process_running("obs64.exe"):
        obs_exe = find_obs_exe()
        if obs_exe:
            print(f"[OBS] 未检测到 OBS 运行，正在托盘静默启动 {obs_exe} ...")
            obs_proc = subprocess.Popen(
                [obs_exe, "--disable-updater", "--minimize-to-tray"],
                cwd=os.path.dirname(obs_exe),
            )
            time.sleep(4.0)

    print(f"[OBS] 正在连接 OBS WebSocket (127.0.0.1:{obs_port})...")
    obs = ObsWsClient("127.0.0.1", obs_port, obs_pass, timeout=10.0)
    connected = False
    last_obs_err = None
    for _ in range(15 if obs_proc else 2):
        try:
            obs.connect()
            connected = True
            break
        except Exception as e:
            last_obs_err = e
            time.sleep(0.8)
    if not connected:
        print(f"[ERR] 无法连接 OBS WebSocket：{last_obs_err}")
        print("      请按以下步骤检查：")
        print("      1) 如 OBS 未启动：先运行 `python tools/highlight_recorder/record_highlights.py --enable-obs-ws` 开启服务，再启动 OBS。")
        print("      2) 如 OBS 已启动：菜单栏点击『工具 → WebSocket 服务器设置』，勾选『开启 WebSocket 服务器』后点击确定。")
        print("      3) 确认 OBS 场景内已添加 CS2 画面源（推荐「显示器采集」或「游戏采集」+ 桌面音频，编码器选 NVENC H.264）。")
        if obs_proc:
            obs_proc.terminate()
        sys.exit(1)
    ver = obs.call("GetVersion")
    rec_st = obs.call("GetRecordStatus")
    if rec_st.get("outputActive"):
        print("[WARN] OBS 当前正处于录制状态，正在先停止旧录制...")
        obs.call("StopRecord")
        time.sleep(1.5)
    print(f"[OBS] 连接成功！OBS {ver.get('obsVersion')} | WebSocket {ver.get('obsWebSocketVersion')}")

    os.makedirs(args.out_dir, exist_ok=True)
    ctrl = Cs2Controller(cs2_root, clean_hud=args.clean_hud, xray=args.xray)
    recorded_ok = 0

    # Temporarily mute microphone inputs in OBS during automated recording, restore on exit
    muted_mics: list[tuple[str, bool]] = []
    try:
        sp_inps = obs.call("GetSpecialInputs")
        for mk in ("mic1", "mic2", "mic3", "mic4"):
            mname = sp_inps.get(mk)
            if mname:
                prev_m = bool(obs.call("GetInputMute", {"inputName": mname}).get("inputMuted", False))
                if not prev_m:
                    obs.call("SetInputMute", {"inputName": mname, "inputMuted": True})
                    muted_mics.append((mname, prev_m))
    except Exception:
        pass

    try:
        ctrl.ensure_launched(args.width, args.height, attach_existing=args.attach)

        for m_idx, (mid, mclips) in enumerate(by_match.items(), start=1):
            print(f"\n[{m_idx}/{len(by_match)}] 准备对局 {mid} ({mclips[0]['map_name']})，共 {len(mclips)} 段高光...")
            demo_rel = ctrl.stage_demo(args.demo_dir, mclips[0])

            # Load demo once
            ok_play = ctrl.send_commands([f'playdemo "{demo_rel}"'], wait_ack=True, timeout=10.0)
            if not ok_play:
                print("[WARN] 未收到 playdemo 回执，请确保 CS2 窗口未最小化；将等待加载完成...")
            print(f"[CS2] 正在加载录像 {demo_rel}（等待地图初始化）...")
            ctrl.wait_for_log(
                ["ChangeGameUIState: CSGO_GAME_UI_STATE_INGAME", "Playing demo", "CSGO_GAME_UI_STATE_INGAME"],
                timeout=max(18.0, args.load_wait),
            )
            time.sleep(max(4.0, args.load_wait * 0.5))

            for c_idx, c in enumerate(mclips, start=1):
                print(
                    f"  -> 录制 [{c_idx}/{len(mclips)}] {c['clip_key']} | {c['kills']}K {c['player_name']} "
                    f"({c['map_name']} R{c['round']}, {c['duration_sec']}s)..."
                )
                seek_tick = max(0, c["start_tick"] - 64)
                # Step A: pause + seek + lock POV
                ok_seek = ctrl.send_commands(
                    ["demo_pause", f"demo_gototick {seek_tick}"] + build_spec_commands(c, args.clean_hud, args.xray),
                    wait_ack=True,
                    timeout=10.0,
                )
                if not ok_seek:
                    print("     [WARN] 未收到 seek 回执，尝试重新聚焦发送 F7...")
                    ctrl.send_commands(
                        ["demo_pause", f"demo_gototick {seek_tick}"] + build_spec_commands(c, args.clean_hud, args.xray),
                        wait_ack=True,
                        timeout=8.0,
                    )
                time.sleep(args.seek_wait)

                # Step B: re-lock POV + resume + start OBS recording immediately
                ctrl.send_commands(
                    build_spec_commands(c, args.clean_hud, args.xray) + ["demo_resume"],
                    wait_ack=False,
                )
                time.sleep(0.15)
                obs.call("StartRecord")
                time.sleep(0.6)
                if not obs.call("GetRecordStatus").get("outputActive"):
                    raise ObsWsError("OBS StartRecord 未进入录制状态，请检查 OBS 编码器或输出目录设置。")

                rec_span = max(3.0, c["duration_sec"] + args.post_pad)
                thumb_saved = False
                t_rec = time.time()
                while time.time() - t_rec < rec_span:
                    elap = time.time() - t_rec
                    if args.save_thumb and not thumb_saved and elap >= min(6.0, rec_span * 0.35):
                        thumb_saved = True
                        try:
                            cur_sc = obs.call("GetCurrentProgramScene").get("currentProgramSceneName")
                            ss = obs.call(
                                "GetSourceScreenshot",
                                {"sourceName": cur_sc, "imageFormat": "jpg", "imageWidth": 960, "imageHeight": 540},
                            )
                            raw_jpg = base64.b64decode(ss["imageData"].split(",", 1)[1])
                            tp = os.path.join(args.out_dir, f"{c['clip_key']}_preview.jpg")
                            with open(tp, "wb") as tf:
                                tf.write(raw_jpg)
                            print(f"\n     [THUMB] 已截取帧检查图 -> {tp} ({len(raw_jpg)} B)")
                        except Exception as te:
                            print(f"\n     [WARN] 截帧失败: {te}")
                    rem = max(0.0, rec_span - elap)
                    print(f"\r     ● REC 录制中... 剩余 {rem:4.1f}s ", end="", flush=True)
                    time.sleep(0.25)
                print("\r     ■ 停止录制并保存文件...      ")

                stop_res = obs.call("StopRecord")
                ctrl.send_commands(["demo_pause"], wait_ack=False)

                raw_path = stop_res.get("outputPath") or ""
                if raw_path and wait_file_ready(raw_path, timeout=12.0):
                    ext = os.path.splitext(raw_path)[1] or ".mp4"
                    out_name = os.path.splitext(c["suggested_mp4"])[0] + ext
                    dest_path = os.path.join(args.out_dir, out_name)
                    if os.path.isfile(dest_path):
                        os.remove(dest_path)
                    shutil.move(raw_path, dest_path)
                    sz_mb = os.path.getsize(dest_path) / (1024 * 1024)
                    print(f"     [OK] 已保存 -> {dest_path} ({sz_mb:.2f} MB)")
                    manifest[c["clip_key"]] = {
                        "clip_key": c["clip_key"],
                        "match_id": c["match_id"],
                        "round": c["round"],
                        "kills": c["kills"],
                        "player_name": c["player_name"],
                        "map_name": c["map_name"],
                        "weapons": c["weapons"],
                        "duration_sec": c["duration_sec"],
                        "local_file": dest_path,
                        "filename": out_name,
                        "size_mb": round(sz_mb, 2),
                        "recorded_at": time.strftime("%Y-%m-%d %H:%M:%S"),
                    }
                    with open(manifest_path, "w", encoding="utf-8") as mf:
                        json.dump(manifest, mf, ensure_ascii=False, indent=2)
                    recorded_ok += 1
                else:
                    print(f"     [WARN] OBS 返回路径异常或文件未就绪：{raw_path}")

            if not args.keep_dem:
                ctrl.send_commands(["disconnect"], wait_ack=False)
                time.sleep(1.5)
                ctrl.cleanup_demo(mid)

        print(f"\n[DONE] 本次共成功录制 {recorded_ok} / {len(clips)} 段高光视频！输出目录：{args.out_dir}")
        print("       下一步：将视频上传到 B站合集 或 Cloudflare R2 后，运行 link_videos.py 一键绑定到网站！")
    finally:
        for mname, prev_m in muted_mics:
            try:
                obs.call("SetInputMute", {"inputName": mname, "inputMuted": prev_m})
            except Exception:
                pass
        try:
            st = obs.call("GetRecordStatus")
            if st.get("outputActive"):
                obs.call("StopRecord")
        except Exception:
            pass
        obs.close()
        if ctrl.proc and not args.keep_cs2:
            print("[CS2] 正在退出录制用的 CS2 进程...")
            ctrl.send_commands(["quit"], wait_ack=False)
            try:
                ctrl.proc.wait(timeout=8)
            except Exception:
                ctrl.proc.terminate()
        if obs_proc:
            print("[OBS] 正在关闭由脚本自动启动的 OBS 进程...")
            obs_proc.terminate()
            try:
                obs_proc.wait(timeout=6)
            except Exception:
                obs_proc.kill()


def main() -> None:
    ap = argparse.ArgumentParser(description="妹JOR 数据台 · 本机 CS2 全自动 3K/4K/5K 第一视角录制工具")
    ap.add_argument("--matches-dir", default=DEFAULT_MATCHES_DIR, help="web/data/matches 目录")
    ap.add_argument("--demo-dir", default=DEFAULT_DEMO_DIR, help="原始 .dem / .zip 录像目录")
    ap.add_argument("--out-dir", default=DEFAULT_OUT_DIR, help="录好的 MP4 保存目录")
    ap.add_argument("--cs2-dir", default=None, help="手动指定 CS2 安装根目录（默认自动检测）")

    # Actions / modes
    ap.add_argument("--check", action="store_true", help="环境自检并统计全部 3K/4K/5K 数量")
    ap.add_argument("--list", action="store_true", help="列出符合条件的全部高光清单")
    ap.add_argument("--export-csv", action="store_true", help="导出 highlights_mp4/clips_index.csv 清单")
    ap.add_argument("--enable-obs-ws", action="store_true", help="一键开启 OBS WebSocket 服务器配置（需先关闭 OBS）")
    ap.add_argument("--mode", choices=["obs", "playlist"], default="obs", help="obs=全自动OBS录屏 | playlist=生成游戏内F8一键切镜CFG")
    ap.add_argument("--dry-run", action="store_true", help="仅模拟打印计划，不启动 CS2/OBS")

    # Filters
    ap.add_argument("--min-kills", type=int, default=4, help="最低击杀数过滤（默认 4，即先录 5K+4K；设为 3 则含全部三杀）")
    ap.add_argument("--match", default=None, help="指定场次，如 m20 或 m20,m18")
    ap.add_argument("--round", type=int, default=None, help="指定回合号，如 3")
    ap.add_argument("--player", default=None, help="按选手名模糊筛选，如 流星")
    ap.add_argument("--only-missing", action="store_true", help="跳过已录过或网站已绑定视频的片段（支持断点续录）")
    ap.add_argument("--limit", type=int, default=0, help="最多录制条数（0 表示不限）")

    # Recording & CS2 options
    ap.add_argument("--obs-port", type=int, default=0, help="OBS WebSocket 端口（默认自动读取 OBS 配置）")
    ap.add_argument("--obs-password", default=None, help="OBS WebSocket 密码（默认自动读取 OBS 配置）")
    ap.add_argument("--width", type=int, default=1920, help="CS2 录制窗口宽度（默认 1920）")
    ap.add_argument("--height", type=int, default=1080, help="CS2 录制窗口高度（默认 1080）")
    ap.add_argument("--clean-hud", action="store_true", help="开启精简击杀提示 HUD（cl_draw_only_deathnotices 1）")
    ap.add_argument("--xray", action="store_true", help="录制时开启 X-Ray 透视轮廓（默认关闭）")
    ap.add_argument("--load-wait", type=float, default=10.0, help="每场首次 playdemo 加载地图等待秒数（默认 10）")
    ap.add_argument("--seek-wait", type=float, default=2.6, help="每次 demo_gototick 跳转后缓冲秒数（默认 2.6）")
    ap.add_argument("--post-pad", type=float, default=1.2, help="最后一杀后额外多录秒数（默认 1.2）")
    ap.add_argument("--attach", action="store_true", help="复用已打开的 CS2 窗口，不重新启动")
    ap.add_argument("--keep-cs2", action="store_true", help="录完后不自动关闭 CS2")
    ap.add_argument("--keep-dem", action="store_true", help="录完后保留 replays/ 下的临时 .dem")
    ap.add_argument("--save-thumb", action="store_true", help="录制中截取一张 960x540 画面帧保存为 *_preview.jpg 供校验")

    args = ap.parse_args()

    if args.enable_obs_ws:
        enable_obs_websocket_config()
        return

    all_clips = load_all_clips(args.matches_dir)
    if args.check:
        run_check(all_clips, args)
        return

    manifest_path = os.path.join(args.out_dir, "manifest.json")
    manifest = {}
    if os.path.isfile(manifest_path):
        try:
            with open(manifest_path, "r", encoding="utf-8") as f:
                manifest = json.load(f)
        except Exception:
            manifest = {}

    if args.export_csv:
        run_export_csv(filter_clips(all_clips, args, manifest), args.out_dir)
        return

    selected = filter_clips(all_clips, args, manifest)
    if args.list:
        run_list(selected)
        return

    if args.mode == "playlist":
        run_playlist_mode(selected, args)
    else:
        run_obs_auto_mode(selected, args, manifest, manifest_path)


if __name__ == "__main__":
    main()
