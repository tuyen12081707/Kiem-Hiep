#!/usr/bin/env bash
# Dựng lại toàn bộ nhân vật bằng Blender rồi nén vào src/assets/models.
#   npm run models                     dựng cả 7 nhân vật
#   npm run models -- hero_f lord      chỉ dựng các nhân vật nêu tên
# Cần Blender 5.x và tệp human_base_meshes_bundle.blend (Blender Studio Human Base Meshes, giấy phép CC0),
# tải tại https://www.blender.org/download/demo-files/#assets rồi trỏ BASE_MESH tới tệp đó.
set -euo pipefail
cd "$(dirname "$0")/../.."
BLENDER="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
BASE_MESH="${BASE_MESH:-tools/blender/human_base_meshes_bundle.blend}"
[ -f "$BASE_MESH" ] || { echo "Thiếu $BASE_MESH. Xem hướng dẫn đầu tệp tools/blender/build.sh" >&2; exit 1; }
[ $# -gt 0 ] || set -- hero_m hero_f bandit archer assassin palm lord
RAW="$(mktemp -d)"
trap 'rm -rf "$RAW"' EXIT
printf '%s\0' "$@" | xargs -0 -n 1 -P 3 -I{} "$BLENDER" -b "$BASE_MESH" --factory-startup --python-exit-code 1 -P tools/blender/build_characters.py -- - "$RAW" {} > "$RAW/log.txt" 2>&1 || { tail -40 "$RAW/log.txt" >&2; exit 1; }
node tools/blender/pack.mjs "$RAW" src/assets/models 2>/dev/null
