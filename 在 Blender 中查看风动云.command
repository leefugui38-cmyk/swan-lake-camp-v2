#!/bin/zsh
cd "$(dirname "$0")"
open -n -a /Applications/Blender.app --args --disable-autoexec "$PWD/天鹅湖_V1.2_风动云_逆光.blend" -P "$PWD/source/inspect_wind.py"
