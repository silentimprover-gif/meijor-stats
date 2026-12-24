r"""
pack_deploy_zip.py — 将 d:\cs地图\web 打包为跨平台兼容（POSIX 斜杠）的静态发布包 meijor_web_deploy.zip
可直接拖拽上传至 腾讯云 EdgeOne Pages / 阿里云 ESA Pages / Netlify / Cloudflare Pages。
"""
import os
import zipfile

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(BASE_DIR, "..", ".."))
WEB_DIR = os.path.join(PROJECT_ROOT, "web")
OUT_ZIP = os.path.join(PROJECT_ROOT, "meijor_web_deploy.zip")


def main():
    count = 0
    with zipfile.ZipFile(OUT_ZIP, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for root, dirs, files in os.walk(WEB_DIR):
            dirs.sort()
            for fn in sorted(files):
                if fn.startswith(".") or fn.lower() in ("thumbs.db", "desktop.ini"):
                    continue
                full = os.path.join(root, fn)
                rel = os.path.relpath(full, WEB_DIR).replace(os.sep, "/")
                zf.write(full, arcname=rel)
                count += 1
    size_mb = os.path.getsize(OUT_ZIP) / (1024 * 1024)
    print(f"[DONE] 已生成公网静态发布包: {OUT_ZIP} ({count} 个文件, {size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
