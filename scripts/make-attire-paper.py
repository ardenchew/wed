"""
Paints public/attire-paper.webp, the paper of the attire guide (AttireGuideDialog.tsx): parchment
whose edges feather out in loose washes to nothing, so it melts into the page behind it.

    pip install pillow numpy scipy && python scripts/make-attire-paper.py

The card's box is 480 x 560 in here with BLEED around it for the paint; `.attire-dialog__card::before`
stretches the picture to the card's real size.
"""
import pathlib

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom

SCALE = 2
BLEED = 60
W, H = (480 + 2 * BLEED) * SCALE, (560 + 2 * BLEED) * SCALE
PARCHMENT = np.array([243, 238, 224.0])  # --parchment-secondary
# The washes: the same parchment, a little warmer where the pigment is thick.
WASH_LIGHT = np.array([240, 234, 218.0])
WASH_DEEP = np.array([219, 207, 182.0])
rng = np.random.default_rng(12)


def noise(size_x, size_y, octaves=4, rough=0.55):
    """Smooth noise, mean 0 and deviation 1, with features about size_x by size_y (card px)."""
    total = np.zeros((H, W))
    for o in range(octaves):
        sx, sy = max(size_x * SCALE / 2**o, 1.5), max(size_y * SCALE / 2**o, 1.5)
        grid = rng.standard_normal((int(H / sy) + 4, int(W / sx) + 4))
        big = zoom(grid, ((H + 2 * sy) / grid.shape[0] * 1.1, (W + 2 * sx) / grid.shape[1] * 1.1), order=3)
        total += rough**o * big[:H, :W]
    return (total - total.mean()) / total.std()


def ramp(x, lo, hi):
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


y, x = np.mgrid[0:H, 0:W] / SCALE - BLEED
# Distance in from the card's edge (card px, negative outside), rounded at the corners.
radius = 105
qx, qy = np.abs(x - 240) - 240 + radius, np.abs(y - 280) - 280 + radius
inside = radius - np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) - np.minimum(np.maximum(qx, qy), 0)
# 1 by the sides, 0 by the top and bottom, easing over at the corners.
side = ramp(gaussian_filter(qx - qy, 8 * SCALE), -50, 50)


# Fine fibres running out across the nearest edge, as wet paint creeps into paper.
bleed = side * noise(20, 9, 3) + (1 - side) * noise(9, 20, 3)

alpha = np.zeros((H, W))
# Washes laid one over another, each ending somewhere else: (how far out, softness, strength).
for out, soft, strength in [(9, 22, 0.28), (4, 19, 0.38), (-1, 16, 0.52), (-6, 14, 0.72)]:
    edge = inside + out + 4 * noise(120, 120, 2) + 2.6 * noise(40, 40, 5, 0.6) + 0.5 * bleed
    wash = ramp(edge, -soft / 2, soft / 2)
    # Pigment gathers where a wash stops.
    rim = np.exp(-(((edge - soft * 0.45) / 3) ** 2))
    density = np.clip(strength * (1 + 0.16 * noise(55, 55, 4) + 0.06 * bleed), 0.05, 0.95)
    alpha = 1 - (1 - alpha) * (1 - np.clip(wash * density + 0.08 * rim * wash, 0, 1))

# The bare paper inside the paint.
bare = inside - 9 + 3 * noise(120, 120, 2) + 2.4 * noise(40, 40, 5, 0.6) + 0.5 * bleed
paper = np.maximum(ramp(bare, -13, 9), ramp(inside, 12, 28))

depth = np.clip(0.42 + 0.2 * noise(60, 60, 4), 0, 1)[..., None]
paint = WASH_LIGHT * (1 - depth) + WASH_DEEP * depth
color = paint * (1 - paper[..., None]) + PARCHMENT * paper[..., None]
alpha = np.maximum(alpha, paper)
# Nothing may reach the picture's own edge.
margin = np.minimum.reduce([x + BLEED, 480 + BLEED - x, y + BLEED, 560 + BLEED - y])
alpha *= ramp(margin, 1, 16)

out = np.dstack([color, alpha * 255]).clip(0, 255).round().astype(np.uint8)
path = pathlib.Path(__file__).parent.parent / "public" / "attire-paper.webp"
Image.fromarray(out, "RGBA").save(path, quality=80, method=6)
print(path, path.stat().st_size // 1024, "KB")
