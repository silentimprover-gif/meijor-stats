"""
build_weapon_icons.py — 从开源 CS2 Panorama 官方图标镜像提取购买界面/HUD 矢量武器 SVG，
优化小数精度并生成前端零依赖内联模块 web/js/components/cs2WeaponIcons.js（支持 DOM SVG + Canvas Path2D 双渲染）。
"""

import concurrent.futures
import json
import os
import re
import time
import urllib.request
import xml.etree.ElementTree as ET

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(BASE_DIR, "..", ".."))
OUT_JS = os.path.join(PROJECT_ROOT, "web", "js", "components", "cs2WeaponIcons.js")
BASE_IMG = "https://raw.githubusercontent.com/Juknum/counter-strike-icons/main/cs2/panorama/images/"
BASE_RAW = BASE_IMG + "icons/equipment/"

ICON_KEYS = [
    # Rifles & Snipers
    "ak47", "m4a1", "m4a1_silencer", "galilar", "famas", "aug", "sg556",
    "awp", "ssg08", "scar20", "g3sg1",
    # SMGs
    "mac10", "mp9", "mp7", "mp5sd", "ump45", "p90", "bizon",
    # Shotguns & LMGs
    "nova", "xm1014", "mag7", "sawedoff", "m249", "negev",
    # Pistols
    "glock", "usp_silencer", "hkp2000", "elite", "p250", "tec9",
    "fiveseven", "cz75a", "deagle", "revolver",
    # Melee & Equipment
    "knife", "knife_t", "taser", "c4", "planted_c4", "defuser",
    "kevlar", "armor_helmet",
    # Grenades & Inferno
    "hegrenade", "flashbang", "smokegrenade", "molotov", "incgrenade", "decoy", "inferno",
]

# Official CS2 In-Game Deathnotice (Killfeed) modifier icons
EXTRA_ICONS = {
    "kf_headshot": "hud/deathnotice/icon_headshot.svg",
    "kf_penetrate": "hud/deathnotice/penetrate.svg",
    "kf_smoke": "hud/deathnotice/smoke_kill.svg",
    "kf_blind": "hud/deathnotice/blind_kill.svg",
    "kf_noscope": "hud/deathnotice/noscope.svg",
    "kf_inair": "hud/deathnotice/inairkill.svg",
    "kf_flash_assist": "icons/equipment/flashbang_assist.svg",
}

FLOAT_RE = re.compile(r"(?<![eE])(-?(?:\d+\.\d+|\.\d+)(?:[eE][+-]?\d+)?|-?\d+[eE][+-]?\d+)")


def fetch_svg(key: str, url_override: str = "", retries: int = 4) -> tuple[str, str]:
    url = url_override or f"{BASE_RAW}{key}.svg"
    last_err = None
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=15) as r:
                return key, r.read().decode("utf-8", "ignore")
        except Exception as e:
            last_err = e
            time.sleep(0.7 * (i + 1))
    raise RuntimeError(f"Failed to fetch {key}.svg: {last_err}")


def strip_ns(tag: str) -> str:
    return tag.split("}", 1)[-1] if "}" in tag else tag


def round_floats(text: str, digits: int = 1) -> str:
    def _repl(m: re.Match) -> str:
        val = round(float(m.group(0)), digits)
        if val == 0:
            out = "0"
        else:
            out = f"{val:.{digits}f}".rstrip("0").rstrip(".")
            if out in ("", "-0"):
                out = "0"
        # Preserve token separation whenever a negative/decimal token collapsed and follows a digit or dot
        if m.start() > 0 and text[m.start() - 1] in "0123456789." and not out.startswith("-"):
            return " " + out
        return out
    return FLOAT_RE.sub(_repl, text)


def normalize_color(val: str) -> str:
    v = val.strip().lower()
    if v in ("#fff", "#ffffff", "white", "rgb(255,255,255)"):
        return "currentColor"
    return val


def sanitize_elem(el: ET.Element, id_map: dict, inherited_fill: str, audit: dict) -> str:
    tag = strip_ns(el.tag)
    if tag in ("metadata", "title", "desc", "switch", "foreignObject", "linearGradient", "radialGradient", "stop"):
        return ""

    # Skip dummy transparent bounding boxes like <rect width="15" height="32" fill="none"/>
    if tag == "rect":
        fill = (el.attrib.get("fill") or "").strip().lower()
        stroke = (el.attrib.get("stroke") or "").strip().lower()
        if fill == "none" and not stroke:
            return ""

    allowed_attrs = {
        "d", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry",
        "width", "height", "points", "transform",
        "fill", "fill-rule", "fill-opacity", "opacity",
        "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "stroke-opacity",
        "clip-path", "mask", "id",
    }

    attrs = {}
    for k, v in el.attrib.items():
        ak = strip_ns(k)
        if ak not in allowed_attrs:
            continue
        if ak == "id":
            if v in id_map:
                attrs["id"] = id_map[v]
            continue
        if ak in ("fill", "stroke"):
            if v.strip().lower().startswith("url(#"):
                # Replace white-fade gradient (e.g. smoke_kill bullet tail) with safe translucent currentColor (no ID collisions!)
                attrs[ak] = "currentColor"
                attrs["fill-opacity"] = "0.45"
                audit["complex"] = True
            else:
                attrs[ak] = normalize_color(v)
        elif ak in ("clip-path", "mask"):
            m = re.match(r"url\(#([^)]+)\)", v.strip())
            if m and m.group(1) in id_map:
                attrs[ak] = f"url(#{id_map[m.group(1)]})"
        elif ak in ("d", "points"):
            compact = re.sub(r"\s+", " ", v.strip())
            compact = re.sub(r"\s*,\s*", ",", compact)
            attrs[ak] = round_floats(compact, 1)
        elif ak in ("x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "width", "height"):
            attrs[ak] = round_floats(v.strip(), 1)
        else:
            attrs[ak] = v.strip()

    cur_fill = attrs.get("fill", inherited_fill)
    children_html = "".join(sanitize_elem(ch, id_map, cur_fill, audit) for ch in el)

    if tag == "g" and not attrs:
        return children_html
    if tag in ("defs", "clipPath", "mask") and not children_html:
        return ""

    if tag in ("path", "polygon", "rect", "circle", "ellipse"):
        audit["tags"].add(tag)
        if "fill" not in attrs and "stroke" not in attrs:
            attrs["fill"] = "currentColor"
        elif attrs.get("fill"):
            audit["fills"].add(attrs["fill"])
        if "transform" in attrs or "opacity" in attrs or "fill-opacity" in attrs:
            audit["has_tf"] = True
            audit["complex"] = True
        if tag == "path" and not audit["has_tf"] and attrs.get("fill") == "currentColor":
            audit["paths"].append([attrs["d"], 1 if attrs.get("fill-rule") == "evenodd" else 0])
        elif tag == "polygon" and not audit["has_tf"] and attrs.get("fill") == "currentColor":
            pts = re.findall(r"-?\d+(?:\.\d+)?", attrs["points"])
            if len(pts) >= 4:
                pairs = [f"{pts[i]} {pts[i+1]}" for i in range(0, len(pts) - 1, 2)]
                audit["paths"].append([f"M{pairs[0]}L{'L'.join(pairs[1:])}Z", 1 if attrs.get("fill-rule") == "evenodd" else 0])
        elif tag == "rect" and not audit["has_tf"] and attrs.get("fill") == "currentColor" and "rx" not in attrs:
            x = float(attrs.get("x", 0))
            y = float(attrs.get("y", 0))
            w = float(attrs.get("width", 0))
            h = float(attrs.get("height", 0))
            if w > 0 and h > 0:
                audit["paths"].append([f"M{x:g} {y:g}h{w:g}v{h:g}h{-w:g}Z", 0])
        else:
            audit["complex"] = True
    elif tag in ("g", "defs", "clipPath", "mask"):
        if tag != "g":
            audit["tags"].add(tag)
            audit["complex"] = True
        if "transform" in attrs or "opacity" in attrs or "fill-opacity" in attrs:
            audit["has_tf"] = True
            audit["complex"] = True
            audit["complex"] = True

    attr_str = "".join(f' {k}="{v}"' for k, v in attrs.items())
    if children_html:
        return f"<{tag}{attr_str}>{children_html}</{tag}>"
    return f"<{tag}{attr_str}/>"


def convert_svg(key: str, raw: str) -> tuple[dict, dict]:
    cleaned = re.sub(r"<\?xml[^?]*\?>", "", raw)
    cleaned = re.sub(r"<!DOCTYPE[^>]*>", "", cleaned)
    root = ET.fromstring(cleaned.strip())

    vb = root.attrib.get("viewBox")
    if not vb:
        w = re.sub(r"[^0-9.]", "", root.attrib.get("width", "32")) or "32"
        h = re.sub(r"[^0-9.]", "", root.attrib.get("height", "32")) or "32"
        vb = f"0 0 {w} {h}"
    vb_nums = [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", vb)]
    vb_w = round(vb_nums[2], 2) if len(vb_nums) >= 4 else 32.0
    vb_h = round(vb_nums[3], 2) if len(vb_nums) >= 4 else 32.0
    vb_str = " ".join(round_floats(str(n), 2) for n in (vb_nums[:4] if len(vb_nums) >= 4 else [0, 0, 32, 32]))

    ref_ids = set(re.findall(r"url\(#([^)]+)\)", raw))
    id_map = {rid: f"cs2i_{key}_{i}" for i, rid in enumerate(sorted(ref_ids))}
    audit = {"tags": set(), "fills": set(), "has_tf": False, "complex": False, "paths": []}
    body = "".join(sanitize_elem(ch, id_map, "", audit) for ch in root)

    # Compact representation: if pure paths (no clipPath/transform/odd colors), store ONLY paths (reconstructs both SVG & Canvas Path2D with zero duplication!)
    if not audit["complex"] and audit["paths"]:
        entry = {"vb": vb_str, "w": vb_w, "h": vb_h, "p": audit["paths"]}
    else:
        entry = {"vb": vb_str, "w": vb_w, "h": vb_h, "b": body}
    return entry, audit


def main():
    all_specs = [(k, f"{BASE_RAW}{k}.svg") for k in ICON_KEYS] + [
        (k, f"{BASE_IMG}{rel}") for k, rel in EXTRA_ICONS.items()
    ]
    print(f"[CS2 ICONS] Fetching & optimizing {len(all_specs)} official CS2 Panorama SVGs...")
    results = {}
    complex_keys = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        futs = [ex.submit(fetch_svg, k, url) for k, url in all_specs]
        for f in concurrent.futures.as_completed(futs):
            k, raw = f.result()
            entry, audit = convert_svg(k, raw)
            results[k] = entry
            if audit["complex"] or (audit["fills"] - {"currentColor"}):
                complex_keys.append((k, sorted(audit["tags"]), sorted(audit["fills"]), audit["has_tf"]))

    all_keys = ICON_KEYS + list(EXTRA_ICONS.keys())
    ordered = {k: results[k] for k in all_keys}
    if complex_keys:
        print("[AUDIT] Complex icons:")
        for row in complex_keys:
            print(" ", row)
    else:
        print("[AUDIT] ALL 49 icons are pure monochrome vector paths (100% Canvas Path2D + DOM SVG compatible!)")

    js_lines = [
        "/**",
        " * cs2WeaponIcons.js — CS2 官方购买界面 / Panorama HUD 武器与装备矢量图标库",
        " * 轮廓提取自官方 CS2 panorama/images/icons/equipment/*.svg（原生枪口朝右，支持 DOM SVG + Canvas Path2D 60fps 渲染）",
        " */",
        "",
        f"export const CS2_ICONS = {json.dumps(ordered, ensure_ascii=False, separators=(',', ':'))};",
        "",
        "const ALIAS_TO_KEY = {",
        "  // Rifles & Snipers",
        "  'ak-47': 'ak47', 'ak47': 'ak47',",
        "  'm4a4': 'm4a1', 'm4a1': 'm4a1',",
        "  'm4a1-s': 'm4a1_silencer', 'm4a1_silencer': 'm4a1_silencer',",
        "  'galil': 'galilar', 'galil ar': 'galilar', 'galilar': 'galilar',",
        "  'famas': 'famas',",
        "  'aug': 'aug',",
        "  'sg553': 'sg556', 'sg 553': 'sg556', 'sg556': 'sg556',",
        "  'awp': 'awp',",
        "  'ssg08': 'ssg08', 'ssg 08': 'ssg08', 'scout': 'ssg08',",
        "  'scar-20': 'scar20', 'scar20': 'scar20',",
        "  'g3sg1': 'g3sg1',",
        "  // SMGs",
        "  'mac-10': 'mac10', 'mac10': 'mac10',",
        "  'mp9': 'mp9',",
        "  'mp7': 'mp7',",
        "  'mp5-sd': 'mp5sd', 'mp5sd': 'mp5sd',",
        "  'ump-45': 'ump45', 'ump45': 'ump45',",
        "  'p90': 'p90',",
        "  'bizon': 'bizon', 'pp-bizon': 'bizon',",
        "  // Heavy (Shotguns & LMGs)",
        "  'nova': 'nova',",
        "  'xm1014': 'xm1014',",
        "  'mag-7': 'mag7', 'mag7': 'mag7',",
        "  'sawed-off': 'sawedoff', 'sawedoff': 'sawedoff',",
        "  'm249': 'm249',",
        "  'negev': 'negev',",
        "  // Pistols",
        "  'glock': 'glock', 'glock-18': 'glock',",
        "  'usp-s': 'usp_silencer', 'usp_silencer': 'usp_silencer',",
        "  'p2000': 'hkp2000', 'hkp2000': 'hkp2000',",
        "  'dualies': 'elite', 'dual berettas': 'elite', 'elite': 'elite',",
        "  'p250': 'p250',",
        "  'tec-9': 'tec9', 'tec9': 'tec9',",
        "  '5-7': 'fiveseven', 'five-seven': 'fiveseven', 'fiveseven': 'fiveseven',",
        "  'cz75': 'cz75a', 'cz75-auto': 'cz75a', 'cz75a': 'cz75a',",
        "  'deagle': 'deagle', 'desert eagle': 'deagle',",
        "  'r8': 'revolver', 'r8 revolver': 'revolver', 'revolver': 'revolver',",
        "  // Melee & Equipment",
        "  'zeus': 'taser', 'zeus x27': 'taser', 'taser': 'taser',",
        "  'c4': 'c4', 'planted_c4': 'planted_c4',",
        "  'defuser': 'defuser', 'kit': 'defuser',",
        "  'kevlar': 'kevlar', 'armor': 'kevlar',",
        "  'helmet': 'armor_helmet', 'armor_helmet': 'armor_helmet',",
        "  // Grenades",
        "  'he': 'hegrenade', 'he grenade': 'hegrenade', 'hegrenade': 'hegrenade',",
        "  'flash': 'flashbang', 'flashbang': 'flashbang',",
        "  'smoke': 'smokegrenade', 'smokegrenade': 'smokegrenade',",
        "  'molotov': 'molotov',",
        "  'incendiary': 'incgrenade', 'incgrenade': 'incgrenade',",
        "  'decoy': 'decoy',",
        "  'inferno': 'inferno', 'fire': 'inferno',",
        "};",
        "",
        "const _svgBodyCache = new Map();",
        "const _path2dCache = new Map();",
        "",
        "export function resolveCs2IconKey(name, isCt = false) {",
        "  const low = String(name || '').trim().toLowerCase();",
        "  if (!low) return '';",
        "  if (low === 'knife') return isCt ? 'knife' : 'knife_t';",
        "  if (CS2_ICONS[low]) return low;",
        "  return ALIAS_TO_KEY[low] || '';",
        "}",
        "",
        "function buildSvgBody(key, def) {",
        "  let body = _svgBodyCache.get(key);",
        "  if (body != null) return body;",
        "  if (def.b) {",
        "    body = def.b;",
        "  } else if (def.p) {",
        "    body = def.p.map(([d, eo]) => `<path fill=\"currentColor\"${eo ? ' fill-rule=\"evenodd\"' : ''} d=\"${d}\"/>`).join('');",
        "  } else {",
        "    body = '';",
        "  }",
        "  _svgBodyCache.set(key, body);",
        "  return body;",
        "}",
        "",
        "/**",
        " * 返回官方 CS2 购买界面 / HUD 矢量 SVG 字符串（原生枪口朝右；fill='currentColor' 随文字色自动变色）",
        " */",
        "export function renderCs2IconSvg(name, { cls = 'rp-wpn-svg', title = '', isCt = false } = {}) {",
        "  const key = resolveCs2IconKey(name, isCt);",
        "  const def = key ? CS2_ICONS[key] : null;",
        "  if (!def) return '';",
        "  const body = buildSvgBody(key, def);",
        "  const tAttr = title ? ` title=\"${String(title).replace(/\"/g, '&quot;')}\" aria-label=\"${String(title).replace(/\"/g, '&quot;')}\"` : ' aria-hidden=\"true\"';",
        "  return `<svg class=\"${cls}\" viewBox=\"${def.vb}\" preserveAspectRatio=\"xMidYMid meet\"${tAttr}>${body}</svg>`;",
        "}",
        "",
        "/**",
        " * 计算指定目标高度下该武器官方图标的绘制宽度（供 2D Canvas 排版使用）",
        " */",
        "export function measureCs2IconWidth(name, targetH, isCt = false) {",
        "  const key = resolveCs2IconKey(name, isCt);",
        "  const def = key ? CS2_ICONS[key] : null;",
        "  if (!def || !def.p || !def.h) return 0;",
        "  return (def.w / def.h) * targetH;",
        "}",
        "",
        "/**",
        " * 在 HTML5 2D Canvas 上 60fps 矢量绘制官方 CS2 武器图标（基于缓存 Path2D，零图片解码延迟）",
        " */",
        "export function drawCs2IconCanvas(ctx, name, x, y, targetH, color = '#ffffff', { isCt = false, flipX = false } = {}) {",
        "  const key = resolveCs2IconKey(name, isCt);",
        "  const def = key ? CS2_ICONS[key] : null;",
        "  if (!def || !def.p || !def.h) return 0;",
        "  let compiled = _path2dCache.get(key);",
        "  if (!compiled) {",
        "    compiled = def.p.map(([d, eo]) => [new Path2D(d), eo ? 'evenodd' : 'nonzero']);",
        "    _path2dCache.set(key, compiled);",
        "  }",
        "  const scale = targetH / def.h;",
        "  const drawW = def.w * scale;",
        "  ctx.save();",
        "  if (flipX) {",
        "    ctx.translate(x + drawW, y);",
        "    ctx.scale(-scale, scale);",
        "  } else {",
        "    ctx.translate(x, y);",
        "    ctx.scale(scale, scale);",
        "  }",
        "  ctx.fillStyle = color;",
        "  for (let i = 0; i < compiled.length; i++) {",
        "    ctx.fill(compiled[i][0], compiled[i][1]);",
        "  }",
        "  ctx.restore();",
        "  return drawW;",
        "}",
        "",
    ]

    with open(OUT_JS, "w", encoding="utf-8") as f:
        f.write("\n".join(js_lines))
    sz = os.path.getsize(OUT_JS) / 1024.0
    print(f"[DONE] Wrote {OUT_JS} ({sz:.1f} KB)")


if __name__ == "__main__":
    main()
