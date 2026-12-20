#!/bin/bash
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Установите Node.js LTS (22+) с https://nodejs.org/"
  read -r -p "Нажмите Enter для выхода..."
  exit 1
fi
if ! node -e 'process.exit(+process.versions.node.split(".")[0]>=22?0:1)'; then
  echo "Требуется Node.js 22 или выше."
  read -r -p "Нажмите Enter для выхода..."
  exit 1
fi
if [ ! -d node_modules ]; then
  npm ci || { read -r -p "Установка не удалась. Enter для выхода..."; exit 1; }
fi
npm run web
