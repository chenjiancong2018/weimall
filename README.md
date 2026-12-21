# 微商城课程终版

Vue 3 + Pinia + Express + SQLite。10 个分类、200 件商品，提供买家端、运营、客服及超级管理员角色。

## 本地运行

推荐 Node 26.13.1 和 npm。运行 `node classroom.mjs`，首次自动安装依赖并构建。打开 http://127.0.0.1:18781 和 http://127.0.0.1:18780 。课堂账号与权限见 00-课程提交说明.md。课堂库仅在进程内存在，使用模拟支付。修改前端后运行 `node classroom.mjs --build`。

进入 server 执行 `npm test`。课程材料见课程材料目录。先前各阶段记录仅供参考，历史包校验表只适用于原始交付 ZIP。

---

> **2026-12-14 上线测试版**　请优先阅读 [交接入口](00-DeepSeek交接.md)、[累计优化清单](01-累计优化清单.md) 和 [部署验收手册](02-部署验收手册.md)。原始任务、演示指南及历史阶段说明仅供追溯。

# 微商城前后台开发

依据《第8章 项目实战——微商城前后台开发》实现的完整项目：移动端前台商城 + 后台管理系统 + 接口服务。

## 技术栈
| 模块 | 目录 | 技术 | 端口 |
|---|---|---|---|
| 前台（移动端商城） | `web/` | Vue 3 + Vite + Vue Router + Pinia + Axios + Vant 4 | 5174 |
| 后台（管理系统） | `admin/` | Vue 3 + Vite + Vue Router + Pinia + Axios + Element Plus + ECharts | 5173 |
| 接口服务 | `server/` | Node.js + Express + SQLite + JWT + bcrypt | 3000 |

## 环境要求
- Node.js >= 22.5（server 使用 Node 内置 `node:sqlite`，`DatabaseSync` 需 22.5+；本机实测 Node 26 通过）
- npm（或 pnpm）

## 启动步骤

### 一键启动（Windows）
双击根目录 `启动全部.bat`，会自动安装依赖并依次启动 server / admin / web 三个服务。

### 手动启动（三个终端）
```bash
# 终端 1：接口服务
cd server
npm install
npm start          # http://localhost:3000

# 终端 2：后台
cd admin
npm install
npm run dev        # http://localhost:5173

# 终端 3：前台
cd web
npm install
npm run dev        # http://localhost:5174
```

## 账号
| 角色 | 账号 | 密码 |
|---|---|---|
| 后台管理员（仅新建库） | cjc | 123456 |
| 前台用户 | 自行注册 | 自行设置 |

共享演示账号已停用，旧数据保留。生产环境开放前请改掉管理员初始密码。旧版演示文档中的自动登录说明不再适用。

## 功能一览

前台（`web/`）：首页轮播与推荐、分类与排序（价格/销量）、搜索（历史/热门词）、商品详情（多图/评价/收藏）、购物车、确认订单（地址 + 优惠券抵扣）、订单闭环（下单 → 模拟支付 → 取消回补库存 → 确认收货 → 评价）、收货地址簿、我的收藏、我的足迹、积分、我的优惠券、红包、领券中心、每日签到、在线客服（常见问题）、深色模式。

后台（`admin/`）：登录、首页真实统计（商品数/分类数/访问量/年度成交额与订单量）、商品管理（查询/筛选/分页/上下架/库存预警/多图上传）、分类管理、订单管理（查询/状态筛选/详情/发货/导出 CSV）、轮播图管理（增删改查，可关联商品）、个人中心（头像上传、改用户名/密码）。

## 常用命令
```bash
# server 测试
cd server && npm test

# server 重置演示数据（删除数据库重建）
cd server && npm run reset

# 前端构建
cd admin && npm run build
cd web && npm run build
```

## 说明
- 价格在数据库与接口中以「分」为单位整数存储，仅显示层转元。
- 商品图片当前使用免费图源（picsum）临时填充，可替换为 `assets/` 教材配套素材。
- 支付为模拟支付（点击「去支付」即把待付款订单置为待发货），不接入真实支付渠道。
- 前台在桌面浏览器打开时会收窄为 480px 的居中移动端版面（`@media (min-width:760px)`）。

## 目录结构
```
weimall/
├── web/       # 前台移动端商城
├── admin/     # 后台管理系统
├── server/    # 接口服务（Express + SQLite）
│   ├── src/   # 入口、路由、数据库、鉴权
│   └── test/  # 接口测试
├── assets/    # 图片素材
├── docs/      # 需求文档、开发流程、API 契约、截图
└── 启动全部.bat
```
