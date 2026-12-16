#!/usr/bin/env bash
# Clean launcher for headless Blender scripting.
# Strips virtual-env / uv / system Python variables so Arch's system Blender
# (linked against /usr/lib/libpython3.14) does not fail glTF export with
# "No module named 'math' / '_struct'".
set -euo pipefail

BLENDER_BIN="${BLENDER_BIN:-blender}"

exec env \
  -u PYTHONPATH \
  -u PYTHONHOME \
  -u PYTHONUSERBASE \
  -u VIRTUAL_ENV \
  -u UV_PYTHON \
  -u CONDA_PREFIX \
  -u VSSCRIPT_PATH \
  PYTHONNOUSERSITE=1 \
  "$BLENDER_BIN" --background --factory-startup --python-exit-code 1 "$@"
