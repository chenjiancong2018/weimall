#!/usr/bin/env bash
# 微商城 一键部署（Ubuntu 22.04/24.04，IP + 端口方案）
#
# 用法（在服务器上、解压后的项目目录里执行）：
#   sudo bash deploy/bootstrap-ubuntu.sh
#
# 它会依次完成：装 Node 22 + nginx → 建目录 → 装依赖 → 构建前端 →
#                写 systemd 服务 → 写 nginx 配置（8080 后台 / 8081 前台）
#                → 启动 → 健康检查 → 打印访问地址
set -euo pipefail

APP_DIR=/opt/weimall
WWW_DIR=/var/www/weimall
SERVICE=weimall
SRC_ROOT="$(cd "$(dirname "$0")/.." && pwd)"

log()  { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
ok()   { printf '\033[1;32m    ✅ %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m    !  %s\033[0m\n' "$*"; }

[ "$(id -u)" -eq 0 ] || { echo "请用 root 执行：sudo bash deploy/bootstrap-ubuntu.sh"; exit 1; }

# ---------- 0. 基本环境 ----------
log "0/8 系统准备"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq curl ca-certificates gnupg git nginx rsync unzip >/dev/null
timedatectl set-timezone Asia/Shanghai 2>/dev/null || true
ok "curl / git / nginx / rsync / unzip 就绪，时区设为 Asia/Shanghai"

# 小内存机器先加 2G swap（vite 构建容易吃满内存）；失败不阻断部署
if [ ! -f /swapfile ] && [ "$(awk '/MemTotal/{print int($2/1024)}' /proc/meminfo)" -lt 2600 ]; then
  if fallocate -l 2G /swapfile 2>/dev/null || dd if=/dev/zero of=/swapfile bs=1M count=2048 status=none 2>/dev/null; then
    chmod 600 /swapfile
    if mkswap /swapfile >/dev/null 2>&1 && swapon /swapfile 2>/dev/null; then
      grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
      ok "已加 2G swap（小内存机器，构建更稳）"
    else
      warn "swap 启用失败，跳过"
    fi
  else
    warn "swap 创建失败，跳过（构建时注意内存占用）"
  fi
fi

# ---------- 1. Node 22.5+ ----------
log "1/8 检查 Node.js"
need_node=1
if command -v node >/dev/null 2>&1; then
  v="$(node -p 'process.versions.node')"
  if [ "$(printf '%s\n22.5.0\n' "$v" | sort -V | head -n1)" = "22.5.0" ]; then need_node=0; fi
fi
if [ "$need_node" -eq 1 ]; then
  warn "未检测到 ≥22.5 的 Node，开始安装 Node 22"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null
  apt-get install -y -qq nodejs >/dev/null
fi
ok "Node $(node -v)，npm $(npm -v)"

# ---------- 2. 代码就位 ----------
log "2/8 放置代码到 $APP_DIR"
mkdir -p "$APP_DIR"
if [ "$SRC_ROOT" != "$APP_DIR" ]; then
  rsync -a --delete \
    --exclude node_modules --exclude dist --exclude .tmp --exclude 'server/data/*.db' \
    "$SRC_ROOT"/ "$APP_DIR"/
fi
cd "$APP_DIR"
ok "代码已就位（$(du -sh --exclude=node_modules . | cut -f1)）"

# ---------- 3. 环境变量 ----------
log "3/8 生成环境变量"
if [ ! -f deploy/weimall.env ]; then
  cp deploy/weimall.env.example deploy/weimall.env
  sed -i "s#^JWT_SECRET=.*#JWT_SECRET=$(openssl rand -hex 32)#" deploy/weimall.env
fi
chmod 600 deploy/weimall.env
ok "deploy/weimall.env（JWT_SECRET 已随机生成）"

# ---------- 4. 依赖 ----------
log "4/8 安装依赖（首次约 2-4 分钟）"
(cd server && npm ci --omit=dev)
(cd admin && npm ci)
(cd web   && npm ci)
ok "依赖安装完成"

# ---------- 5. 构建 ----------
log "5/8 构建前端"
(cd admin && npm run build)
(cd web   && npm run build)
mkdir -p "$WWW_DIR/admin" "$WWW_DIR/web"
rsync -a --delete admin/dist/ "$WWW_DIR/admin/"
rsync -a --delete web/dist/   "$WWW_DIR/web/"
ok "静态站点已发布到 $WWW_DIR"

# ---------- 6. 目录权限 ----------
log "6/8 数据目录权限"
mkdir -p server/data server/uploads
chown -R www-data:www-data server/data server/uploads
chmod -R 750 server/data
ok "server/data、server/uploads 归属 www-data"

# ---------- 7. systemd ----------
log "7/8 注册并启动 systemd 服务"
cp deploy/weimall.service /etc/systemd/system/$SERVICE.service
systemctl daemon-reload
systemctl enable $SERVICE >/dev/null
systemctl restart $SERVICE

for i in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:3000/api/health >/dev/null 2>&1; then
    ok "接口健康检查通过"
    break
  fi
  [ "$i" -eq 30 ] && { echo "❌ 接口没起来，看日志：journalctl -u $SERVICE -n 80 --no-pager"; exit 1; }
  sleep 1
done

# ---------- 8. nginx ----------
log "8/8 配置 nginx（8080 后台 / 8081 前台）"
cp deploy/nginx-ip.conf /etc/nginx/conf.d/weimall.conf
nginx -t
systemctl reload nginx
ok "nginx 已重载"

IP="$(curl -fsS --max-time 5 https://api.ipify.org || true)"
[ -z "$IP" ] && IP="<服务器公网IP>"

cat <<EOF

\033[1;32m==============================================
  部署完成
==============================================\033[0m
  后台管理   http://$IP:8080      cjc / 123456
  前台商城   http://$IP:8081      test  / 123456

  常用命令：
    systemctl status $SERVICE      # 服务状态
    journalctl -u $SERVICE -f      # 实时日志
    cd $APP_DIR && git pull && sudo bash deploy/deploy.sh   # 以后更新

  上线前请务必：
    1) 在后台「个人中心」改掉 admin 的密码
    2) 云控制台安全组放行 8080/8081
    3) 备份 $APP_DIR/server/data/weimall.db 与 server/uploads

  数据库：$APP_DIR/server/data/weimall.db
  上传目录：$APP_DIR/server/uploads
EOF
