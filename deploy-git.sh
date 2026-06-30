#!/bin/bash
set -e

SERVER_IP="10.2.17.243"
SERVER_USER="zepp"

ENV="$1"
if [ "$ENV" = "prod" ]; then
    BRANCH="main"
    REMOTE_DIR="~/iso-platform-prod"
    echo "📦 部署正式版 (main 分支)"
elif [ "$ENV" = "dev" ]; then
    BRANCH="dev"
    REMOTE_DIR="~/iso-platform"
    echo "🧪 部署开发版 (dev 分支)"
else
    echo "用法: bash deploy-git.sh [dev|prod]"
    echo "  dev  - 部署开发版到 ~/iso-platform"
    echo "  prod - 部署正式版到 ~/iso-platform-prod"
    exit 1
fi

cd "$(dirname "$0")"

git checkout "$BRANCH"

rsync -avz --delete -e ssh \
    --exclude='.git' \
    --exclude='.workbuddy' \
    --exclude='*.log' \
    --exclude='node_modules' \
    --exclude='deploy.sh' \
    --exclude='deploy-git.sh' \
    --exclude='auto-sync.sh' \
    ./ "$SERVER_USER@$SERVER_IP:$REMOTE_DIR/"

echo ""
echo "✅ 部署完成！$BRANCH → $SERVER_USER@$SERVER_IP:$REMOTE_DIR"
echo "  http://$SERVER_IP:8899"
