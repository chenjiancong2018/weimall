# 微商城 API 契约（server 已实现，前端按此对接）

Base URL：
- 前台 `/api`
- 后台 `/api/admin`

统一返回：`{ code, message, data }`，`code=0` 成功；`code=401` 未登录/登录过期；其他为业务错误（`message` 为中文提示）。
分页接口统一返回 `data: { list, total, page, pageSize }`。

鉴权：请求头 `Authorization: Bearer <token>`。前台用户与管理员 token 分开（JWT payload 的 `type` 字段区分：`user` / `admin`）。

金额：数据库与接口中一律以「分」为整数存储与传输；接口同时提供 `*Text` 字段为元字符串（如 `priceText: "69.99"`）。前端提交价格时传「分」。

图片：上传后返回 `url` 形如 `/uploads/xxx.jpg`，前端拼接 `http://localhost:3000` 显示。

---

## 前台 `/api`

### 认证
- `POST /auth/register` body `{username, password}` → `data:{token, user:{id, username}}`
- `POST /auth/login` body `{username, password}` → `data:{token, user:{id, username, avatar}}`

### 浏览（无需登录）
- `GET /home` → `data:{banners:[{id, image, goods_id, title}], newGoods:[...], hotGoods:[...]}`
  商品字段：`id, name, cover, price, priceText, original_price, originalPriceText, stock, spec, intro, album[], detail_images[], is_new, is_hot, sales, on_sale`
- `GET /categories` → `data:[{id, name}]`
- `GET /goods?category_id=&keyword=&sort=&page=&pageSize=` → `data:{list, total, page, pageSize}`
  - `sort`：`price_asc` | `price_desc` | `sales`；不传为综合排序（id 倒序）
  - 仅返回 `on_sale = 1` 的商品
- `GET /goods/:id` → `data: 商品对象`（含 `album[]`、`detail_images[]`）
- `GET /goods/:id/reviews` → `data:{list:[{id, rating, content, created_at, username}], total}`

### 搜索增强（历史需登录，热门词公开）
- `GET /search/hot` → `data:[{keyword, count}]`（取搜索历史聚合前 10）
- `GET /search/history` → `data:[{id, keyword, created_at}]`（需登录，最近 10 条）
- `POST /search/history` body `{keyword}`
- `DELETE /search/history` → 清空当前用户历史

### 购物车（需登录）
- `GET /cart` → `data:[{id, quantity, checked, goods_id, name, cover, price, priceText, stock, spec}]`
- `POST /cart` body `{goods_id, quantity?}` → 已存在则累加
- `PUT /cart/:id` body `{quantity?, checked?}`
- `DELETE /cart/:id`
- `POST /cart/clear`

### 收货地址（需登录）
- `GET /addresses` → `data:[{id, name, phone, province, city, district, detail, is_default}]`
- `POST /addresses` body `{name, phone, province, city, district, detail, is_default?}`
- `PUT /addresses/:id` 同上
- `DELETE /addresses/:id`

### 订单（需登录）
- `POST /orders` body `{items?:[{goods_id, quantity}], address_id?, address?, coupon_id?}`
  - 不传 `items` 时按购物车勾选项下单；`address` 为内联地址（无地址簿时用）
  - `coupon_id`：使用一张 `user_coupons` 记录，校验 `status=0` 且 `total >= min_amount`，下单后置为已使用
  - → `data:{id, order_no, total, totalText, discount, discountText, payText}`
  - 副作用：扣库存、移出购物车、`sales` 累加
- `GET /orders?status=` → `data:[{id, order_no, status, total, totalText, discount, created_at, items:[{...}]}]`
  - `status`：`pending` 待付款 / `paid` 待发货 / `shipping` 待收货 / `comment` 待评价 / `done` 已完成 / `canceled` 已取消
- `GET /orders/:id` → 单条（含 `items[]`、`address_snapshot`）
- `POST /orders/:id/pay` → 待付款 → 待发货（模拟支付）
- `POST /orders/:id/cancel` → 仅待付款可取消，回补库存
- `POST /orders/:id/receive` → 待收货 → 待评价
- `POST /orders/:id/review` body `{rating?, content?}` → 待评价 → 已完成；为该订单每个商品写入评价

### 收藏 / 足迹（需登录）
- `GET /favorites` → `data:[{id, goods_id, name, cover, price, priceText}]`
- `GET /favorites/status/:goodsId` → `data:{favorited: true|false}`
- `POST /favorites` body `{goods_id}`
- `DELETE /favorites/:goodsId`
- `GET /footprints` → `data:[{id, goods_id, name, cover, price, priceText, created_at}]`（最近 20 条）
- `POST /footprints` body `{goods_id}`（重复浏览只保留最新一条）

### 优惠券 / 签到 / 客服（需登录）
- `GET /coupons/templates` → `data:[{id, title, amount, min_amount, total, claimed, remaining}]`
- `POST /coupons/claim` body `{template_id}` → 每人限领 1 张；领完后返回「该优惠券已领完」
- `POST /checkin` → `data:{points:10}`；同一天重复签到返回「今天已经签到过了」
- `GET /service/faq` → `data:[{id, question, answer}]`（客服常见问题，无需登录）

### 我的（需登录）
- `GET /me/summary` → `data:{pending, shipping, comment, aftersale}`（各状态订单数）
- `GET /me/profile` → `data:{id, username, avatar, points}`
- `GET /me/points` → `data:[{id, title, amount, created_at}]`
- `GET /me/coupons` → `data:[{id, template_id, title, amount, min_amount, status, created_at}]`（`status`：0 未使用 / 1 已使用）
- `GET /me/red-packets` → `data:[{id, title, amount, created_at}]`

---

## 后台 `/api/admin`

### 认证（登录接口无需 token）
- `POST /login` body `{username, password}` → `data:{token, admin:{id, username, avatar}}`（种子 `cjc / 123456`）

### 个人中心（需登录）
- `GET /profile` → `data:{id, username, avatar}`
- `PUT /profile` body `{username?, password?}`（密码至少 6 位；空串表示不改）
- `POST /avatar` multipart `file` → `data:{url}`（jpeg/png，≤500KB）
- `POST /upload` multipart `file` → `data:{url}`（通用图片上传，商品图/相册用）

### 首页
- `GET /dashboard` → `data:{admin:{id, username, avatar, role, loginTime, loginPlace}, goodsCount, catCount, visitCount, monthSales:[{month, amount}×12], monthOrders:[{month, count}×12]}`
  - `monthSales` / `monthOrders` 取自真实订单表（`paid` 及之后状态计入销售额）

### 订单管理
- `GET /orders?status=&keyword=&page=&pageSize=` → `data:{list, total, page, pageSize}`
  - `status`：订单状态或 `all`；`keyword` 匹配订单号或用户名
  - 列表项：`{id, order_no, status, total, totalText, discount, created_at, username, items:[{goods_id, name, cover, price, priceText, quantity}]}`
- `GET /orders/export` → CSV 文件下载（`text/csv`，带 BOM，Excel 直开）
  列：订单号、状态、订单金额(元)、优惠(元)、实付(元)、下单时间、用户名
- `GET /orders/:id` → 订单详情（含 `items[]`、`address`、`username`）
- `POST /orders/:id/ship` → 待发货 → 待收货；非待发货状态返回「订单状态不允许发货」

### 轮播图管理
- `GET /banners` → `data:[{id, image, goods_id, goods_name, title, link, sort}]`
- `POST /banners` body `{image, goods_id?, title?, link?, sort?}`（`image` 必填）
- `PUT /banners/:id` body 同上（字段可缺省，缺省表示不改）
- `DELETE /banners/:id`

### 分类管理
- `GET /categories?name=` → `data:[{id, name, goodsCount}]`
- `POST /categories` body `{name}`
- `PUT /categories/:id` body `{name}`
- `DELETE /categories/:id`（分类下有商品时返回错误）

### 商品管理
- `GET /goods?keyword=&category_id=&on_sale=&page=&pageSize=` → `data:{list, total, page, pageSize}`
  列表项含 `category_name, priceText, originalPriceText, album[], detail_images[], on_sale, stock`；`stock < 20` 前端标橙为库存预警
- `GET /goods/:id` → 单条
- `POST /goods` → `data:{id}`
- `PUT /goods/:id`
- `DELETE /goods/:id`
- `PUT /goods/:id/onsale` body `{on_sale: true|false}` → 上架 / 下架

商品 body 字段：`name, category_id, price(分), original_price(分), stock, spec, intro, cover, album[], detail_images[], ship_from, guarantee, params, freight(分), is_new(0/1), is_hot(0/1), on_sale(0/1)`
校验：`name` 必填、`category_id` 必填、`price > 0`、`stock` 为非负整数。
