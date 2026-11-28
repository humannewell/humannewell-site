"""Sample flat color regions from humannewell brand PNGs into a hex table.

Each colorway dir holds 6 variants of the heart mark. We extract the
dominant flat colors per variant by exact-color frequency (the art is
flat fills, so dominant colors ARE the palette):

  icon_dark    -> ground (dark section bg), heart, ring, accent circle, dot
  icon_light   -> paper (light bg tone), same fills to cross-check
  icon_accent  -> accent-weighted variant
  icon_transparent -> fills only (no bg), used to confirm heart/accent

Besides printing the per-variant frequency report, this script is the
SINGLE SOURCE for the colorway hexes consumed by the site:

  - src/design/tokens.ts   (approved sampled values; regenerate by hand
    from the report — the TS file carries doc comments, so we don't
    overwrite it here)
  - src/styles/global.css  (the `--cw-*` :root block is GENERATED here
    between the `cw:generated` markers on every run)

Slot assignment (verified against all 7 colorways):
  heart  = icon_knockout dominant fill
  paper  = ink = icon_light background (tokens use one value for both)
  accent + ground = the two remaining icon_accent colors after heart
           and paper are excluded; ground is the DARKER of the pair
           (relative luminance), accent the brighter.

Usage: python scripts/extract-colorways.py
"""
from __future__ import annotations

import os
from collections import Counter

from PIL import Image

ROOT = os.path.expanduser(
    "~/Downloads/02 Media/humannewell-colorways"
)
COLORWAYS = [
    "original", "ocean", "violet", "emerald",
    "sunset", "bubblegum", "teal",
]
VARIANTS = [
    "icon_accent", "icon_circle", "icon_dark",
    "icon_knockout", "icon_light", "transparent",
]

GLOBAL_CSS = os.path.normpath(
    os.path.join(os.path.dirname(__file__), "..", "src", "styles", "global.css")
)
GEN_START = "/* cw:generated:start */"
GEN_END = "/* cw:generated:end */"


def hex_of(rgb: tuple[int, int, int]) -> str:
    return "#{:02X}{:02X}{:02X}".format(*rgb)


def luminance(rgb: tuple[int, int, int]) -> float:
    r, g, b = (c / 255 for c in rgb)
    lin = [(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in (r, g, b)]
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]


def load(name: str, variant: str) -> Image.Image:
    path = os.path.join(ROOT, name, f"{name}_{variant}.png")
    img = Image.open(path).convert("RGBA")
    return img


def top_colors(img: Image.Image, n: int = 8, min_count: int = 200):
    """Most frequent opaque colors, merged over tiny anti-alias noise."""
    counts: Counter[tuple[int, int, int]] = Counter()
    px = img.getdata()
    for r, g, b, a in px:
        if a < 250:
            continue
        counts[(r, g, b)] += 1
    total = sum(counts.values())
    # exact flat fills dominate; anti-alias edge pixels scatter into tiny
    # unique counts, so an exact-count floor isolates the true palette
    out = []
    for rgb, c in counts.most_common(n * 20):
        if c < min_count:
            break
        frac = c / total
        if frac < 0.002:
            break
        out.append((hex_of(rgb), frac))
        if len(out) >= n:
            break
    return out


def sample_slots(name: str) -> dict[str, str]:
    """Assign the five token slots from the sampled variants."""
    knockout = top_colors(load(name, "icon_knockout"), n=4)
    light = top_colors(load(name, "icon_light"), n=4)
    accent = top_colors(load(name, "icon_accent"), n=8)

    heart = knockout[0][0]
    paper = light[0][0]
    pool = [h for h, _ in accent if h not in (heart, paper)]
    if len(pool) < 2:
        raise SystemExit(f"{name}: could not isolate ground+accent pool: {pool}")
    def hex_rgb(h: str) -> tuple[int, int, int]:
        return tuple(int(h[i : i + 2], 16) for i in (1, 3, 5))  # type: ignore[return-value]

    ground, acc = sorted(pool, key=lambda h: luminance(hex_rgb(h)))[:2]
    return {
        "ground": ground.lower(),
        "ink": paper.lower(),
        "heart": heart.lower(),
        "accent": acc.lower(),
        "paper": paper.lower(),
    }


def css_block(slots: dict[str, dict[str, str]]) -> str:
    lines = [GEN_START]
    for name in COLORWAYS:
        cw = slots[name]
        lines.append(f"  --cw-{name}-ground: {cw['ground']};")
        lines.append(f"  --cw-{name}-ink: {cw['ink']};")
        lines.append(f"  --cw-{name}-heart: {cw['heart']};")
        lines.append(f"  --cw-{name}-accent: {cw['accent']};")
        lines.append(f"  --cw-{name}-paper: {cw['paper']};")
        if name != COLORWAYS[-1]:
            lines.append("")
    lines.append(GEN_END)
    return "\n".join(lines)


def rewrite_global_css(block: str) -> None:
    """Replace the content between the cw:generated markers in global.css."""
    with open(GLOBAL_CSS, encoding="utf-8") as f:
        css = f.read()
    start = css.find(GEN_START)
    end = css.find(GEN_END)
    if start == -1 or end == -1:
        raise SystemExit(f"{GLOBAL_CSS}: cw:generated markers missing")
    end += len(GEN_END)
    with open(GLOBAL_CSS, "w", encoding="utf-8", newline="\n") as f:
        f.write(css[:start] + block + css[end:])


def main() -> None:
    slots: dict[str, dict[str, str]] = {}
    for name in COLORWAYS:
        slots[name] = sample_slots(name)
        print(f"\n=== {name} ===")
        for variant in VARIANTS:
            try:
                img = load(name, variant)
            except FileNotFoundError:
                print(f"  [{variant}] MISSING")
                continue
            colors = top_colors(img)
            line = "  ".join(f"{h} {f * 100:4.1f}%" for h, f in colors)
            print(f"  {variant:12s} {line}")

    rewrite_global_css(css_block(slots))
    print(f"\nwrote {GEN_START}...{GEN_END} block to {GLOBAL_CSS}")


if __name__ == "__main__":
    main()
