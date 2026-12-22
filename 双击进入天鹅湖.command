#!/bin/zsh
cd "$(dirname "$0")"
if [[ -d "/Applications/Google Chrome.app" ]]; then
  open -a "Google Chrome" "$PWD/Web/index.html"
else
  open "$PWD/Web/index.html"
fi
