#!/usr/bin/env bash
# Renders design/link-preview/card.html to public/link-preview.jpg, the picture shown when the
# site's address is shared (og:image in index.html).
#
# Needs a Mac with Google Chrome, and a connection for the font and the cable car (Cloudinary).
#
#   ./scripts/make-link-preview.sh
#
# Apps cache the picture by its address. After changing it on the live site, rename the file (here
# and in index.html) so they fetch the new one.
set -euo pipefail
cd "$(dirname "$0")/.."
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
OUT=public/link-preview.jpg
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

"$CHROME" --headless --user-data-dir="$TMP/profile" --no-first-run --hide-scrollbars \
  --force-device-scale-factor=1 --window-size=1200,630 --virtual-time-budget=15000 \
  --screenshot="$TMP/card.png" "file://$PWD/design/link-preview/card.html"
sips -s format jpeg -s formatOptions 80 "$TMP/card.png" --out "$OUT" >/dev/null
echo "Wrote $OUT ($(($(stat -f %z "$OUT") / 1024)) KB)"
