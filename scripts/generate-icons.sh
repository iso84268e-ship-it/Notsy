#!/usr/bin/env bash
set -euo pipefail

SRC="assets/brand/icon.svg"
MASKABLE="public/icon-maskable.svg"
OUT="public"

mkdir -p "$OUT"
convert -background none -density 384 "$SRC" -resize 192x192 "$OUT/pwa-192x192.png"
convert -background none -density 512 "$SRC" -resize 512x512 "$OUT/pwa-512x512.png"
convert -background none -density 512 "$MASKABLE" -resize 512x512 "$OUT/pwa-maskable-512x512.png"
convert -background none -density 384 "$SRC" -resize 180x180 "$OUT/apple-touch-icon.png"
convert -background none -density 192 "$SRC" -resize 32x32 "$OUT/favicon.png"
convert "$OUT/favicon.png" "$OUT/pwa-192x192.png" -resize 64x64 "$OUT/favicon.ico" 2>/dev/null || true

echo "Generated Notsy icons in $OUT/"
