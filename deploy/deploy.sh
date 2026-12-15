#!/usr/bin/env bash
# 微商城 一键部署/更新脚本（在服务器上执行，代码已放到 /opt/weimall）
#
# 用法：
#   cd /opt/weimall && sudo bash deploy/deploy.sh
#
# 环境变量（可不改，默认值就够）：
#   APP_DIR=/opt/weimall    代码目录
#   WWW_DIR=/var/www/weimall  nginx 站点目录
#   SERVICE=weimall         systemd 服务名
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/weimall}"
WWW_DIR="${WWW_DIR:-/var/www/weimall}"
SERVICE="${SERVICE:-weimall}"
RUN_USER="${RUN_USER:-www-data}"

cd "$APP_DIR"

echo "== 1/5 安装后端依赖（生产依赖） =="
(cd server && npm ci --omit=dev)

echo "== 2/5 安装前端依赖并构建 =="
(cd admin && npm ci && npm run build)
(cd web && npm ci && npm run build)

echo "== 3/5 发布静态文件到 $WWW_DIR =="
sudo mkdir -p "$WWW_DIR/admin" "$WWW_DIR/web" \
              "$APP_DIR/server/data" "$APP_DIR/server/uploads"
sudo rsync -a --delete admin/dist/ "$WWW_DIR/admin/"
sudo rsync -a --delete web/dist/   "$WWW_DIR/web/"
sudo chown -R "$RUN_USER:$RUN_USER" "$APP_DIR/server/data" "$APP_DIR/server/uploads"

echo "== 4/5 重启服务 $SERVICE =="
sudo systemctl restart "$SERVICE"

echo "== 5/5 健康检查 =="
for i in $(seq 1 20); do
  if curl -fsS http://127.0.0.1:3000/api/health >/dev/null 2>&1; then
    echo "✅ 接口健康检查通过"
    exit 0
  fi
  sleep 1
done

echo "❌ 接口在 20 秒内没有起来，查看日志："
echo "   sudo journalctl -u $SERVICE -n 80 --no-pager"
exit 1
