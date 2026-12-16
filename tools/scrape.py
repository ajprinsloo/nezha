#!/usr/bin/env python3
"""Build data/builds.json from the Elecfreaks wiki sources (Nezha Inventor's Kit).

Reads the Markdown sources of the wiki (github.com/elecfreaks/learn.elecfreaks.com)
and pulls out, per case: title, cover picture, parts picture, build-step pictures,
wiring diagram, MakeCode link and result picture.

Usage:  python3 tools/scrape.py [folder-with-cached-md]
"""
import json, os, re, sys, urllib.request

RAW = ("https://raw.githubusercontent.com/elecfreaks/learn.elecfreaks.com/main/i18n/en/"
       "docusaurus-plugin-content-docs/current/microbit/building-blocks/nezha-inventors-kit/")
WIKI = "https://wiki.elecfreaks.com/en/microbit/building-blocks/nezha-inventors-kit/"
COUNT = 76

IMG = re.compile(r"!\[[^\]]*\]\((\S+?)\)")
HEAD = re.compile(r"^(#{1,4})\s*(.*?)\s*$")
MAKECODE = re.compile(r"https://makecode\.microbit\.org/_[A-Za-z0-9]+")

# Words that hint at what a build uses, for the filter chips in the app.
TAGS = {
    "car": ["car", "vehicle", "bus", "cart", "forklift", "motorcycle", "sweeper"],
    "animal": ["shrimp", "crab", "springtail", "crawler", "walking robot", "boxing"],
    "light": ["lamp", "light", "led", "rainbow", "dazzling"],
    "music": ["music", "tone", "drum", "guitar", "volume"],
    "fan": ["fan", "dryer"],
}


def load(i, cache):
    name = f"Nezha_Inventor_s_kit_for_microbit_case_{i:02d}.md"
    local = cache and os.path.join(cache, f"case_{i:02d}.md")
    if local and os.path.exists(local):
        return open(local, encoding="utf-8-sig").read()
    with urllib.request.urlopen(RAW + name) as r:
        return r.read().decode("utf-8-sig")


def sections(md):
    """Split into (heading-path, lines) chunks."""
    out, path, buf = [], [], []
    for line in md.splitlines():
        m = HEAD.match(line)
        if m and not line.startswith("#####"):
            out.append((list(path), buf))
            level, text = len(m.group(1)), m.group(2)
            path = path[: level - 1] + [""] * max(0, level - 1 - len(path)) + [text]
            path = path[:level]
            buf = []
        else:
            buf.append(line)
    out.append((list(path), buf))
    return out


def clean_title(t):
    t = re.sub(r"^\s*case\s*\d+\s*[:：]?\s*", "", t, flags=re.I).strip()
    t = re.sub(r"^(The|A|An)\s+", "", t)
    return t[:1].upper() + t[1:]


def parse(i, md):
    secs = sections(md)
    title = clean_title(secs[1][0][0] if len(secs) > 1 else f"Case {i}")
    cover = parts = wiring = result = None
    steps, materials, code = [], [], []
    intro = ""
    for path, lines in secs:
        p = " / ".join(path).lower()
        text = "\n".join(lines)
        imgs = IMG.findall(text)
        top = path[1].lower() if len(path) > 1 else ""
        sub = path[-1].lower()
        if "introduction" in top:
            if imgs and not cover:
                cover = imgs[0]
            if not intro:
                intro = " ".join(l.strip() for l in lines if l.strip() and not l.strip().startswith("!"))
                intro = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", intro)
        elif "makecode" in top or "programming" in top:
            if "result" in sub:
                result = result or (imgs[-1] if imgs else None)
            elif imgs:
                code = imgs  # last group of code pictures wins (the full program)
        elif "result" in sub:
            result = result or (imgs[-1] if imgs else None)
        elif "connection" in sub or "wiring" in sub:
            wiring = wiring or (imgs[0] if imgs else None)
        elif "material" in sub:
            for l in lines:
                l = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", l).strip()
                if l and not l.startswith("!") and "×" in l or (l and "x " in l.lower() and re.search(r"\d", l)):
                    materials.append(l)
        else:
            for u in imgs:
                fn = u.rsplit("/", 1)[-1].lower()
                if "step" in fn:
                    steps.append(u)
                elif not parts and ("assembly" in p or "structure" in p or "build" in p):
                    parts = u
    link = MAKECODE.search(md)
    blob = title.lower()
    tags = [t for t, words in TAGS.items() if any(w in blob for w in words)]
    return {
        "id": f"case-{i:02d}",
        "number": i,
        "title": title,
        "intro": intro[:300],
        "cover": cover,
        "parts": parts,
        "steps": steps,
        "wiring": wiring,
        "materials": materials,
        "code": code[-1] if code else None,
        "makecode": link.group(0) if link else None,
        "result": result,
        "wiki": f"{WIKI}Nezha_Inventor_s_kit_for_microbit_case_{i:02d}",
        "tags": tags,
    }


def main():
    cache = sys.argv[1] if len(sys.argv) > 1 else None
    builds = [parse(i, load(i, cache)) for i in range(1, COUNT + 1)]
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    os.makedirs(os.path.join(root, "data"), exist_ok=True)
    with open(os.path.join(root, "data", "builds.json"), "w") as f:
        json.dump({"kit": "Nezha Inventor's Kit", "source": WIKI, "builds": builds}, f, indent=1)
    for b in builds:
        print(f'{b["number"]:2d} {len(b["steps"]):2d} steps  parts={"y" if b["parts"] else "-"} '
              f'wire={"y" if b["wiring"] else "-"} mc={"y" if b["makecode"] else "-"} '
              f'res={"y" if b["result"] else "-"} {b["title"]} {b["tags"]}')


if __name__ == "__main__":
    main()
