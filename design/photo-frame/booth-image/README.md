# Photo booth image

`booth.html` draws its booth from `booth/booth.webp` and `booth/lip.png`, made from a reference
screenshot of someone else's design. They are kept only locally in `public/__mock/booth/` (never
committed: this repo is public).

- First the screenshot is upscaled 4× with Real-ESRGAN (`realesrgan-ncnn-vulkan -n realesrgan-x4plus -s 4`,
  from https://github.com/xinntao/Real-ESRGAN/releases/tag/v0.2.5.0).
- `warp_x4.py` straightens the upscaled image to 729 × 1578; `warp.py` is the older version that
  worked from the original screenshot. Both straighten the screenshot to a 243 × 526 rectangle at 3× (729 × 1578). The frame's
  corners in the screenshot are found by fitting lines to its four sides.
- `clean.py` removes the strip: it stretches the plain wood above the strip down over it (the grain
  runs vertically), and fills the tray row by row from its two sides.
- The page cuts the image to rounded corners (radius 82) and lays the tray's front lip
  (x 70–660, y 1418–1484) over the strip's foot. The slot opening is x 189–553, y 198–246.
- `silver.py` makes the vintage silver version: it finds the brass by hue and brightness (plus the
  slot plate and tray outlines) and turns it to cool chrome.
- Both images are cut out with rounded corners, radius 96, inset 5 × 4.
