#!/bin/bash

cd "$(dirname "$0")"

git checkout dev
git add .
git commit -m "自动同步：$(date '+%Y-%m-%d %H:%M')" 2>/dev/null || true

bash deploy-git.sh dev

echo ""
echo "🔄 自动同步完成 $(date '+%Y-%m-%d %H:%M:%S')"
