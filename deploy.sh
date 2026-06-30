#!/bin/bash
set -e

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'

TARGET_IP="$1"
TARGET_USER="${2:-zepp}"
TARGET_DIR="${3:-~/iso-platform}"
PORT="${4:-8899}"

if [ -z "$TARGET_IP" ]; then
  echo -e "${YELLOW}用法: bash deploy.sh <目标IP> [用户名] [目标路径] [端口]${NC}"
  echo "示例: bash deploy.sh 192.168.1.100 zepp ~/iso-platform 8899"
  exit 1
fi

echo -e "${GREEN}=== ISO9001 平台部署 ===${NC}"
echo "  目标: ${TARGET_USER}@${TARGET_IP}:${TARGET_DIR}"
echo ""

# 0. 确认目标可达
echo -e "${YELLOW}[1/5] 检查目标连接...${NC}"
if ! ssh -o ConnectTimeout=5 -o BatchMode=yes "${TARGET_USER}@${TARGET_IP}" "echo ok" 2>/dev/null; then
  echo -e "${RED}无法 SSH 到 ${TARGET_USER}@${TARGET_IP}，请检查网络或手动传输文件。${NC}"
  echo "手动方法: rsync -avz --delete --exclude '.workbuddy/' --exclude 'deploy.sh' ./ ${TARGET_USER}@${TARGET_IP}:${TARGET_DIR}/"
  exit 1
fi

# 1. 传输文件
echo -e "${YELLOW}[2/5] 同步文件...${NC}"
rsync -avz --delete \
  --exclude '.workbuddy/' \
  --exclude '.DS_Store' \
  ./ \
  "${TARGET_USER}@${TARGET_IP}:${TARGET_DIR}/"

# 2. 替换 plist 中的用户名
echo -e "${YELLOW}[3/5] 配置 launchd plist...${NC}"
ssh "${TARGET_USER}@${TARGET_IP}" "cd ${TARGET_DIR} && sed -i '' \"s|REPLACE_USER|${TARGET_USER}|g\" com.cogitosystem.iso.plist"

# 3. 停止旧服务
echo -e "${YELLOW}[4/5] 停止旧服务...${NC}"
ssh "${TARGET_USER}@${TARGET_IP}" "lsof -ti :${PORT} 2>/dev/null | xargs kill -9 2>/dev/null; echo ok"

# 4. 启动服务
echo -e "${YELLOW}[5/5] 启动服务...${NC}"
ssh "${TARGET_USER}@${TARGET_IP}" "cd ${TARGET_DIR} && nohup python3 server.py > /tmp/iso-server.log 2>&1 & sleep 2 && lsof -ti :${PORT} && echo '服务已启动' || echo '启动失败，查看 /tmp/iso-server.log'"

echo ""
echo -e "${GREEN}=================================${NC}"
echo -e "${GREEN}  部署完成！${NC}"
echo -e "${GREEN}  内网访问: http://${TARGET_IP}:${PORT}${NC}"
echo -e "${GREEN}=================================${NC}"
echo ""
echo "在目标机上设置开机自启（可选）："
echo "  ssh ${TARGET_USER}@${TARGET_IP}"
echo "  cp ${TARGET_DIR}/com.cogitosystem.iso.plist ~/Library/LaunchAgents/"
echo "  launchctl load ~/Library/LaunchAgents/com.cogitosystem.iso.plist"
