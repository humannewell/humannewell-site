"""Sample flat color regions from humannewell brand PNGs into a hex table.

Each colorway dir holds 6 variants of the heart mark. We extract the
dominant flat colors per variant by exact-color frequency (the art is
flat fills, so dominant colors ARE the palette):

  icon_dark    -> ground (dark section bg), heart, ring, accent circle, dot
  icon_light   -> paper (light bg tone), same fills to cross-check
  icon_accent  -> accent-weighted variant
  icon_transparent -> fills only (no bg), used to confirm heart/accent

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


def hex_of(rgb: tuple[int, int, int]) -> str:
    return "#{:02X}{:02X}{:02X}".format(*rgb)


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


def main() -> None:
    for name in COLORWAYS:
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


if __name__ == "__main__":
    main()
