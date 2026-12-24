r"""
serve_site.py — 妹JOR 数据台本地静态服务器（兼提供 /demos/<file> 安全只读下载映射）
无需将数 GB 的 .zip Demo 重复拷贝到 web/ 目录，直接映射 D:\cs地图\demo\妹2 提供下载。
"""

import argparse
import os
import urllib.parse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(BASE_DIR, "..", ".."))
DEFAULT_WEB_DIR = os.path.join(PROJECT_ROOT, "web")
DEFAULT_DEMO_DIR = os.path.join(PROJECT_ROOT, "demo", "妹2")


def make_handler(web_dir: str, demo_dir: str):
    web_root = os.path.abspath(web_dir)
    demo_root = os.path.abspath(demo_dir)

    class SiteHandler(SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=web_root, **kwargs)

        def _resolve_demo_path(self) -> str | None:
            parsed = urllib.parse.urlsplit(self.path)
            if not parsed.path.startswith("/demos/"):
                return None
            raw_name = urllib.parse.unquote(parsed.path[len("/demos/"):])
            # Strictly forbid directory traversal
            safe_name = os.path.basename(raw_name)
            if not safe_name or safe_name != raw_name or safe_name in (".", ".."):
                return None
            full = os.path.abspath(os.path.join(demo_root, safe_name))
            if not full.startswith(demo_root + os.sep) or not os.path.isfile(full):
                return None
            return full

        def _serve_demo(self, send_body: bool):
            fpath = self._resolve_demo_path()
            if not fpath:
                self.send_error(404, "Demo file not found")
                return
            fname = os.path.basename(fpath)
            fsize = os.path.getsize(fpath)
            encoded_fn = urllib.parse.quote(fname)
            self.send_response(200)
            self.send_header("Content-Type", "application/octet-stream")
            self.send_header("Content-Length", str(fsize))
            self.send_header("Content-Disposition", f"attachment; filename*=UTF-8''{encoded_fn}")
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            if send_body:
                with open(fpath, "rb") as f:
                    while True:
                        chunk = f.read(1024 * 256)
                        if not chunk:
                            break
                        try:
                            self.wfile.write(chunk)
                        except BrokenPipeError:
                            break

        def do_HEAD(self):
            if urllib.parse.urlsplit(self.path).path.startswith("/demos/"):
                self._serve_demo(send_body=False)
                return
            super().do_HEAD()

        def do_GET(self):
            if urllib.parse.urlsplit(self.path).path.startswith("/demos/"):
                self._serve_demo(send_body=True)
                return
            super().do_GET()

        def log_message(self, format, *args):
            # Keep server stdout clean
            pass

    return SiteHandler


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8088)
    ap.add_argument("--web-dir", default=DEFAULT_WEB_DIR)
    ap.add_argument("--demo-dir", default=DEFAULT_DEMO_DIR)
    args = ap.parse_args()

    handler = make_handler(args.web_dir, args.demo_dir)
    srv = ThreadingHTTPServer((args.host, args.port), handler)
    print(f"[SERVE] http://{args.host}:{args.port}/  (web={args.web_dir} | demos={args.demo_dir})", flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        srv.server_close()


if __name__ == "__main__":
    main()
