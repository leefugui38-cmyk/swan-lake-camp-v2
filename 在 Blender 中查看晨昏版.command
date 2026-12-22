#!/bin/zsh
cd "$(dirname "$0")"
open -n -a /Applications/Blender.app --args --disable-autoexec "$PWD/天鹅湖_V1.2_晨昏光影.blend" -P "$PWD/source/inspect_view.py"
