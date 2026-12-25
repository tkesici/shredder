#!/bin/bash
# Prints one line per live file: path, status, http version, content-type, content-encoding, content-length (wire), cache-control, cf-cache-status
B=https://shredder.tevfikkesici.com
for p in "" assets/index-D-_DN2VK.js assets/three-C_yWNlos.js assets/index-BZ6c3Ozg.css favicon.png \
  models/guitar_strat.glb models/guitar_sunburst.glb models/guitar_ibanez.glb models/guitar_acoustic.glb models/guitar_12string.glb models/guitar_classical.glb models/guitar_bass.glb \
  models/animations.glb models/lead_guitarist.glb models/band_bassist.glb models/band_drummer.glb models/crowd_lead.glb models/crowd_woman.glb models/crowd_casual.glb models/amp_cab.glb models/stage_floodlight.glb models/char_rocker.glb \
  textures/stage_wood_diff.webp textures/stage_wood_nor.webp textures/stage_wood_rough.webp textures/arena_concrete_diff.webp textures/arena_concrete_nor.webp textures/arena_concrete_rough.webp \
  env/music_hall_1k.hdr env/club_1k.hdr env/festival_1k.hdr; do
  for enc in "gzip, deflate, br, zstd" "identity"; do
    h=$(curl -sI --max-time 30 -H "Accept-Encoding: $enc" "$B/$p" | tr -d '\r')
    st=$(echo "$h" | grep -E '^HTTP/' | tail -1)
    g() { echo "$h" | grep -i "^$1:" | tail -1 | cut -d' ' -f2-; }
    echo "/$p|req=$enc|$st|type=$(g content-type)|enc=$(g content-encoding)|len=$(g content-length)|cc=$(g cache-control)|cf=$(g cf-cache-status)|age=$(g age)|xcache=$(g x-cache)"
  done
done
