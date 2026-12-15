# TASKS.md — 交给 Codex 的任务清单

> 先读 `AGENTS.md`（项目约定）和 `docs/项目说明.md`（架构、关键流程）。本文件只列「要做什么、怎么算完成」。

## 硬性约束（先看这段）

1. **不要改演示种子数据**：`server/src/db/schema.js` 里的 `seedCats` / 商品种子（10 个分类 × 10 件 = 100 件）是答辩演示数据，只允许改「图片路径后缀」这类逻辑，**不要增删商品、不要改名字和价格**。
2. **不要执行 `npm run reset`** 覆盖现有数据库；改完代码用现有库验证。
3. **不要提交** `deploy/weimall.env`、`server/data/*.db`、`node_modules/`、`dist/`（`.gitignore` 已排除，别用 `git add -f` 绕过）。
4. **界面文案用中文**；Vue 3 一律 `<script setup>`；接口请求放 `src/api/`；金额一律用「分」的整数。
5. 每完成一项，都要跑「通用验收命令」，并在交付说明里写：改了哪些文件、怎么验证、有没有副作用。

## 通用验收命令

```bash
cd web   && npm run build
cd admin && npm run build
cd server && npm test
```

三项全绿才算完成。

---

## 任务 1：商品图转 WebP + 列表懒加载

**现状**

- 商品图在 `server/uploads/demo/goods/`，共 375 张 JPG、10.7MB、平均 29KB（600×600 质量 72，详情图 640×854 质量 78）。
- 前台商品列表（`web/src/views/Home.vue`、`Category.vue`）用普通 `<img>`，一次性加载全部图片。
- 图片路径由 `server/src/db/schema.js` 启动时回写，形如 `/uploads/demo/goods/g<id>-1.jpg`。

**要做的**

1. `server/scripts/fetch-goods-photos.py`、`server/scripts/gen-goods-cards.py` 输出改为 `.webp`（quality 75）。
2. 写一次性转换脚本：把现有 375 张 JPG 转成 WebP 并删除 JPG（保留同名 `g<id>-<1|2|3|d>.webp`）。
3. `server/src/db/schema.js` 里图片后缀 `.jpg` → `.webp`（只改 `u()` 里的后缀与 `fs.existsSync` 判断，不动种子数据）。
4. `web/src/main.js` 注册 Vant 的 `Lazyload`；`web/src/components/GoodsCard.vue`、`Home.vue`、`Category.vue`、`GoodsDetail.vue` 的 `<img>` 换成 `<van-image lazy-load>`（或加 `v-lazy` 指令）。

**验收**

- `server/uploads/demo/goods` 总体积 ≤ 6.5MB，文件数与原来一致（375）。
- 打开分类页，Network 面板里图片是**滚动到可视区才请求**。
- 商品详情页轮播、列表图、详情长图都正常显示（无 404）。
- 三端构建通过。

---

## 任务 2：后台 ECharts 按需引入

**现状**

- `admin/dist` 构建后 JS 合计约 **2.1MB**，其中 ECharts 全量引入是大头。
- 代码在 `admin/src/views/Home.vue`（`import * as echarts from 'echarts'`）。

**要做的**

改成按需：

```js
import * as echarts from 'echarts/core'
import { LineChart, BarChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
echarts.use([LineChart, BarChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer])
```

**验收**

- `admin` 构建后 JS 合计 ≤ 1.4MB。
- 后台首页两图（年度成交额折线、订单数量柱状）正常渲染，tooltip/图例正常。
- 切换页面再回来不报错（`echarts.dispose` 逻辑保持）。

---

## 任务 3：登录接口限流

**现状**

- 登录接口：`POST /api/admin/login`（`server/src/routes/admin.js`）、`POST /api/auth/login`（`server/src/routes/front.js`）。
- 目前没有任何限制，公网可无限次尝试（后台 8080 已对外开放）。

**要做的**

在 `server/src/index.js`（或新增 `server/src/rateLimit.js`）加一个内存限流中间件，只作用于上面两个登录路由：

- 维度：客户端 IP（`req.ip`；服务端已 `app.set('trust proxy', 1)`）。
- 规则：**同一 IP 10 分钟内失败 10 次**，第 11 次起返回 `429`，中文提示「尝试次数过多，请稍后再试」。
- 成功登录后清零该 IP 计数。
- 内存实现即可（单机部署），不要引新依赖。

**验收**

- 连续输错 10 次密码后，第 11 次返回 HTTP 429 且 `message` 为中文提示。
- 正确账号登录不受影响；连续 3 次错误 + 1 次正确后，计数清零（再错 10 次才封锁）。
- `cd server && npm test` 仍全绿（测试里不要新增对 429 的依赖）。

---

## 交付说明模板

每项完成后按这个格式回复：

```
任务 N：<名称>
改动文件：<列表>
验证方式：<命令 + 结果>
副作用/注意：<有就写，没有写「无」>
```
