import {liveDeals,orderDeal,dealQuote,joinTeam} from '../deals.js';
import {tracking,returnTracking} from '../delivery.js';
import {notify,inboxRoutes} from '../inbox.js';
import {member,signIn} from '../member.js';
import {readLayout,visibleTopics,bannerTarget} from '../storefront.js';
import { activePromotions, pricing, orderPromotion } from '../marketing.js';
import { variants, product, changeStock } from '../variants.js';
import { latestRefund, previousRefunds, applyRefund } from '../refunds.js';
import { createHash, randomUUID } from 'node:crypto';
import { atomicWrite, cancelPending, expireOrders, paymentWindow } from '../orderLifecycle.js';
import { limitLogin } from '../rateLimit.js';
// 前台路由
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { run, get, all } from '../db.js';
import { ok, fail, authGuard, sign, verifySession } from '../middleware.js';

const r = Router();

// 价格显示辅助：分 -> 元字符串
const toYuan = (fen) => (Number(fen) / 100).toFixed(2);

// 商品基础字段映射
function mapGoods(g) {
  if (!g) return g;
  return {
    ...g,
    priceText: toYuan(g.price),
    originalPriceText: toYuan(g.original_price),
    album: safeJson(g.album),
    detail_images: safeJson(g.detail_images),
  };
}
function safeJson(s) {
  try { return s ? JSON.parse(s) : []; } catch { return []; }
}

// 注册
r.post('/auth/register', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return fail(res, '用户名和密码不能为空');
  if (String(username).length < 2) return fail(res, '用户名至少 2 个字符');
  if (typeof password !== 'string' || Buffer.byteLength(password) > 72) return fail(res, '密码最多 72 字节');
  if (String(password).length < 6) return fail(res, '密码至少 6 位');
  const exists = get('SELECT id FROM users WHERE username = ?', username);
  if (exists) return fail(res, '用户名已存在');
  const hash = bcrypt.hashSync(String(password), 10);
  const { lastId } = run('INSERT INTO users (username, password_hash) VALUES (?, ?)', username, hash);
  const token = sign({ id: Number(lastId), username, type: 'user' });
  return ok(res, { token, user: { id: Number(lastId), username } }, '注册成功');
});

// 登录
r.post('/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return fail(res, '用户名和密码不能为空');
  const u = get('SELECT * FROM users WHERE username = ?', username);
  if (!u || u.disabled || u.username === 'test' || !bcrypt.compareSync(String(password), u.password_hash)) {
    return fail(res, '用户名或密码错误');
  }
  const token = sign({ id: u.id, username: u.username, type: 'user', version: u.session_version });
  return ok(res, { token, user: { id: u.id, username: u.username, avatar: u.avatar } }, '登录成功');
});

// 默认规格与附加规格共用最低可售价格，排序和分页都在数据库内完成。
const listing = `SELECT goods.*, COALESCE(v.n,0) AS variant_count,
  goods.stock + COALESCE(v.units,0) AS available_stock,
  CASE WHEN goods.stock > 0 THEN MIN(goods.price,COALESCE(v.low,goods.price))
       ELSE COALESCE(v.low,goods.price) END AS listing_price
  FROM goods LEFT JOIN (
    SELECT goods_id, COUNT(*) AS n, SUM(stock) AS units, MIN(CASE WHEN stock>0 THEN price END) AS low
    FROM goods_variants GROUP BY goods_id
  ) v ON v.goods_id=goods.id`;

function listGoods(row) {
  return mapGoods({ ...row, price: row.listing_price, stock: row.available_stock });
}

// 首页聚合
r.get('/promotions', (req,res) => {
  const now = Date.now();
  return ok(res, { now, campaigns: activePromotions(now) });
});

r.get('/deals',(req,res)=>ok(res,{now:Date.now(),list:liveDeals()}));
r.get('/home', (req, res) => {
  const banners = all('SELECT id,image,goods_id,title,link FROM banners ORDER BY sort,id')
    .map(b=>({...b,link:bannerTarget(b)})).filter(b=>b.link!==null);
  const {topics,...layout}=readLayout();
  const active=visibleTopics(topics);
  const ids=[...new Set(active.flatMap(t=>t.ids))];
  const rows=ids.length ? all(listing+' WHERE on_sale=1 AND goods.id IN ('+ids.map(()=>'?').join(',')+')',...ids) : [];
  const products=new Map(rows.map(g=>[g.id,listGoods(g)]));
  layout.topics=active.map(t=>({title:t.title,goods:t.ids.map(id=>products.get(id)).filter(Boolean)})).filter(t=>t.goods.length);
  const newGoods = all(`${listing} WHERE is_new = 1 AND on_sale = 1 ORDER BY created_at DESC LIMIT 6`).map(listGoods);
  const hotGoods = all(`${listing} WHERE is_hot = 1 AND on_sale = 1 ORDER BY sales DESC LIMIT 5`).map(listGoods);
  return ok(res, { banners, newGoods, hotGoods, layout });
});

// 分类列表
r.get('/categories', (req, res) => {
  const cats = all('SELECT * FROM categories ORDER BY id');
  return ok(res, cats);
});

// 商品列表（支持分类、关键词、分页、排序）
r.get('/goods', (req, res) => {
  const { category_id, keyword, page = 1, pageSize = 20, sort } = req.query;
  const where = ['on_sale = 1'];
  const params = [];
  if (category_id) { where.push('category_id = ?'); params.push(category_id); }
  if (keyword) { where.push('name LIKE ?'); params.push(`%${keyword}%`); }
  let order = 'ORDER BY id DESC';
  if (sort === 'price_asc') order = 'ORDER BY listing_price ASC, id DESC';
  if (sort === 'price_desc') order = 'ORDER BY listing_price DESC, id DESC';
  if (sort === 'sales') order = 'ORDER BY sales DESC';
  const total = get(`SELECT COUNT(*) AS c FROM goods WHERE ${where.join(' AND ')}`, ...params).c;
  const list = all(`${listing} WHERE ${where.join(' AND ')} ${order} LIMIT ? OFFSET ?`,
    ...params, Number(pageSize), (Number(page) - 1) * Number(pageSize)).map(listGoods);
  return ok(res, { list, total, page: Number(page), pageSize: Number(pageSize) });
});

// 商品详情（仅上架商品对前台可见：下架后列表隐藏、详情也返回 404）
r.get('/goods/:id', (req, res) => {
  const g = get('SELECT * FROM goods WHERE id = ? AND on_sale = 1', req.params.id);
  if (!g) return fail(res, '商品不存在或已下架', 404, 404);
  return ok(res, { ...mapGoods(g), variants: variants(g.id) });
});

// 商品评价（详情页展示）
r.get('/goods/:id/reviews', (req, res) => {
  const rows = all(`SELECT rv.id, rv.rating, rv.content, rv.created_at FROM reviews rv WHERE rv.goods_id = ? ORDER BY rv.id DESC LIMIT 50`, req.params.id);
  const agg = get('SELECT COUNT(*) AS c, AVG(rating) AS avg FROM reviews WHERE goods_id = ?', req.params.id);
  return ok(res, {
    list: rows,
    count: Number(agg.c) || 0,
    avg: agg.avg ? Number(Number(agg.avg).toFixed(1)) : 0,
  });
});

// ---- 购物车（需登录）----
r.use('/cart', authGuard('user'));
r.get('/cart', (req, res) => {
  const rows = all(`SELECT c.id, c.quantity, c.checked, c.variant_id, g.id AS goods_id, g.name, g.cover,
    COALESCE(v.price,g.price) AS price, COALESCE(v.name,g.spec) AS spec,
    CASE WHEN g.on_sale=0 THEN 0 WHEN c.variant_id=0 THEN g.stock ELSE COALESCE(v.stock,0) END AS stock
    FROM cart_items c JOIN goods g ON g.id=c.goods_id
    LEFT JOIN goods_variants v ON v.id=c.variant_id AND v.goods_id=g.id
    WHERE c.user_id=? ORDER BY c.id DESC`, req.auth.id);
  const items = rows.map(i => ({ ...i, priceText: toYuan(i.price) }));
  return ok(res, items);
});
r.post('/cart', (req, res) => {
  const { goods_id, variant_id = 0, quantity = 1 } = req.body || {};
  const g = product(goods_id, variant_id);
  if (!g) return fail(res, '商品不存在');
  const existing = get('SELECT * FROM cart_items WHERE user_id = ? AND goods_id = ? AND variant_id=?', req.auth.id, goods_id, variant_id);
  if (!Number.isSafeInteger(quantity) || quantity < 1) return fail(res, '数量必须为正整数');
  const want = quantity;
  if ((existing?.quantity || 0) + want > g.stock) return fail(res, '库存不足');
  if (existing) {
    const newQty = existing.quantity + want;
    run('UPDATE cart_items SET quantity = ? WHERE id = ?', newQty, existing.id);
  } else {
    run('INSERT INTO cart_items (user_id, goods_id, quantity, checked, variant_id) VALUES (?,?,?,1,?)', req.auth.id, goods_id, want, variant_id);
  }
  return ok(res, null, '已加入购物车');
});
r.put('/cart/:id', (req, res) => {
  const item = get('SELECT * FROM cart_items WHERE id = ? AND user_id = ?', req.params.id, req.auth.id);
  if (!item) return fail(res, '购物车项不存在');
  const g = product(item.goods_id, item.variant_id);
  const { quantity, checked } = req.body || {};
  let q = item.quantity;
  if (quantity !== undefined) {
    if (!Number.isSafeInteger(quantity) || quantity < 1) return fail(res, '数量必须为正整数');
    if (!g || quantity > g.stock) return fail(res, '库存不足');
    q = quantity;
  }
  let chk = item.checked;
  if (checked !== undefined) chk = checked ? 1 : 0;
  run('UPDATE cart_items SET quantity = ?, checked = ? WHERE id = ?', q, chk, item.id);
  return ok(res, null);
});
r.delete('/cart/:id', (req, res) => {
  run('DELETE FROM cart_items WHERE id = ? AND user_id = ?', req.params.id, req.auth.id);
  return ok(res, null, '已删除');
});
r.post('/cart/clear', (req, res) => {
  run('DELETE FROM cart_items WHERE user_id = ?', req.auth.id);
  return ok(res, null);
});

// ---- 收货地址（需登录）----
r.use('/addresses', authGuard('user'));
r.get('/addresses', (req, res) => {
  const rows = all('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC', req.auth.id);
  return ok(res, rows);
});
r.post('/addresses', (req, res) => {
  const b = req.body || {};
  const err = validateAddress(b);
  if (err) return fail(res, err);
  // 首个地址设为默认
  const cnt = get('SELECT COUNT(*) AS c FROM addresses WHERE user_id = ?', req.auth.id).c;
  const isDefault = b.is_default ? 1 : (cnt === 0 ? 1 : 0);
  if (isDefault) run('UPDATE addresses SET is_default = 0 WHERE user_id = ?', req.auth.id);
  const { lastId } = run(`INSERT INTO addresses (user_id, name, phone, province, city, district, detail, is_default)
    VALUES (?,?,?,?,?,?,?,?)`, req.auth.id, b.name, b.phone, b.province || '', b.city || '', b.district || '', b.detail || '', isDefault);
  return ok(res, { id: Number(lastId) }, '新增成功');
});
r.put('/addresses/:id', (req, res) => {
  const a = get('SELECT * FROM addresses WHERE id = ? AND user_id = ?', req.params.id, req.auth.id);
  if (!a) return fail(res, '地址不存在');
  const b = req.body || {};
  const err = validateAddress(b);
  if (err) return fail(res, err);
  if (b.is_default) run('UPDATE addresses SET is_default = 0 WHERE user_id = ?', req.auth.id);
  run(`UPDATE addresses SET name=?, phone=?, province=?, city=?, district=?, detail=?, is_default=? WHERE id=?`,
    b.name, b.phone, b.province || '', b.city || '', b.district || '', b.detail || '', b.is_default ? 1 : 0, req.params.id);
  return ok(res, null, '保存成功');
});
r.delete('/addresses/:id', (req, res) => {
  run('DELETE FROM addresses WHERE id = ? AND user_id = ?', req.params.id, req.auth.id);
  return ok(res, null, '删除成功');
});
function validateAddress(b) {
  if (!b.name) return '请填写收货人姓名';
  if (!b.phone || !/^1\d{10}$/.test(String(b.phone))) return '请填写正确的手机号';
  if (!b.detail) return '请填写详细地址';
  return null;
}

// ---- 订单（需登录）----
r.use('/orders', authGuard('user'), (req, res, next) => {
  expireOrders();
  next();
});

// 订单项详情组装
function orderDetail(o) {
  const items = all('SELECT oi.*, g.name, g.cover FROM order_items oi JOIN goods g ON g.id = oi.goods_id WHERE oi.order_id = ?', o.id);
  return {
    ...o,
    promotion: orderDeal(o.id)||orderPromotion(o.id),
    refund: latestRefund(o.id),
    remaining_ms: o.status === 'pending' && o.expires_at != null ? Math.max(0, o.expires_at - Date.now()) : null,
    totalText: toYuan(o.total),
    discountText: toYuan(o.discount || 0),
    payText: toYuan((o.total || 0) - (o.discount || 0)),
    address: safeJson(o.address_snapshot),
    items: items.map(i => ({ ...i, priceText: toYuan(i.price) })),
  };
}

r.post('/orders/quote', (req,res) => {
  const result = createOrder(req, true);
  return result.error ? fail(res,result.error) : ok(res,result);
});

r.post('/orders', (req, res) => {
  const result = atomicWrite(() => createOrder(req));
  if (result.error) return fail(res, result.error);
  return ok(res, result, '下单成功');
});

function createOrder(req, preview = false) {
  const { items, address_id, address, coupon_id, request_id, expected_items } = req.body || {};
  const uid = req.auth.id;
  const dealId=req.body?.deal_id;
  let fingerprint;
  if (!preview && request_id !== undefined) {
    if (typeof request_id !== 'string' || !/^[a-zA-Z0-9_-]{8,100}$/.test(request_id))
      return { error: '下单请求编号无效' };
    fingerprint = createHash('sha256').update(JSON.stringify([items, address_id, address, coupon_id, expected_items,...(dealId===undefined?[]:[dealId])])).digest('hex');
    const previous = get('SELECT * FROM order_requests WHERE user_id = ? AND request_id = ?', uid, request_id);
    if (previous) {
      if (previous.fingerprint !== fingerprint) return { error: '请求编号已使用，请重新确认订单' };
      return receipt(previous.order_id);
    }
  }
  const lines = items === undefined
    ? all('SELECT goods_id,variant_id,quantity FROM cart_items WHERE user_id=? AND checked=1', uid)
    : items;
  if (!Array.isArray(lines) || !lines.length) return { error: '请选择商品' };
  const key = (goodsId, variantId = 0) => `${goodsId}:${variantId}`;
  const seen = new Set();
  const orderItems = [];
  for (const it of lines) {
    if (!Number.isSafeInteger(Number(it?.goods_id)) || !Number.isSafeInteger(it?.quantity) || it.quantity < 1)
      return { error: '商品编号或数量无效' };
    const g = product(Number(it.goods_id), it.variant_id);
    if (!g) return { error: '商品或规格不存在，或已下架' };
    const id = key(g.id, g.variant_id);
    if (seen.has(id)) return { error: '请合并相同规格后提交' };
    seen.add(id);
    if (g.stock < it.quantity) return { error: `「${g.name} ${g.spec || ''}」库存不足` };
    orderItems.push({ g, qty: it.quantity });
  }
  // 页面确认的明细只用于比对，计价始终使用数据库。
  if (expected_items !== undefined) {
    if (!Array.isArray(expected_items)) return { error: '结算明细无效' };
    const expected = new Map(expected_items.map(item => [key(item?.goods_id, item?.variant_id), item]));
    if (expected.size !== expected_items.length || expected.size !== orderItems.length ||
        orderItems.some(({ g, qty }) => {
          const item = expected.get(key(g.id, g.variant_id));
          return !item || item.quantity !== qty || item.price !== g.price || (item.spec !== undefined && item.spec !== g.spec);
        })) {
      return { error: '商品或价格已变化，请刷新后重新确认' };
    }
  }
  const total = orderItems.reduce((s, it) => s + it.g.price * it.qty, 0);

  if(dealId!==undefined && !Array.isArray(items))return {error:'请从活动页直接购买'};
  const deal=dealId===undefined?null:dealQuote(dealId,uid,orderItems,total);
  if(deal?.error)return deal;
  const plans = deal ? deal.plans : pricing(uid, total);
  if (preview) return { total, plans };
  const plan = plans.find(p => (p.coupon?.id ?? null) === (coupon_id ?? null));
  if (!plan) return { error: '优惠券不可用，请重新确认' };
  const { expected_payable, expected_promotion } = req.body || {};
  if ((expected_payable !== undefined && expected_payable !== plan.payable) ||
      (expected_promotion !== undefined && expected_promotion !== (plan.promotion?.id ?? null))) {
    return { error: '活动已变化，请重新确认' };
  }
  const discount = total - plan.payable;
  const usedCouponId = plan.coupon?.id || null;

  // 地址快照
  let snap = address || null;
  if (!snap && address_id) {
    const a = get('SELECT * FROM addresses WHERE id = ? AND user_id = ?', address_id, req.auth.id);
    if (!a) return { error: '收货地址不可用' };
    snap = { name: a.name, phone: a.phone, address: [a.province, a.city, a.district, a.detail].filter(Boolean).join(' ') };
  }

  const orderNo = 'WM' + Date.now() + randomUUID().slice(0, 8);
  const { lastId } = run('INSERT INTO orders (order_no, user_id, status, total, discount, coupon_id, address_snapshot, expires_at) VALUES (?,?,?,?,?,?,?,?)',
    orderNo, req.auth.id, 'pending', total, discount, usedCouponId, snap ? JSON.stringify(snap) : null, Math.min(Date.now()+paymentWindow,deal?.d.ends ?? Infinity));
  const orderId = Number(lastId);
  for (const it of orderItems) {
    run('INSERT INTO order_items (order_id, goods_id, price, quantity, variant_id, spec) VALUES (?,?,?,?,?,?)',
      orderId, it.g.id, it.g.price, it.qty, it.g.variant_id, it.g.spec || '');
    changeStock(it.g.id, it.g.variant_id, -it.qty, it.qty);
  }
  if(deal) run('INSERT INTO deal_orders(order_id,deal_id,quantity) VALUES(?,?,?)',orderId,dealId,orderItems[0].qty);
  else if (plan.promotion) run('INSERT INTO order_promotions(order_id,promotion_id,saving) VALUES(?,?,?)',
    orderId, plan.promotion.id, plan.promotion.saving);
  // 核销优惠券
  if (usedCouponId) run('UPDATE user_coupons SET status = 1 WHERE id = ?', usedCouponId);
  // 立即购买不影响购物车
  if (items === undefined) run('DELETE FROM cart_items WHERE user_id = ? AND checked = 1', req.auth.id);
  if (request_id) run('INSERT INTO order_requests (user_id, request_id, fingerprint, order_id) VALUES (?,?,?,?)',
    uid, request_id, fingerprint, orderId);
  notify(orderId,'已下单，请及时付款');
  return receipt(orderId);
}

function receipt(id) {
  const order = get('SELECT id, order_no, total, discount, expires_at, status FROM orders WHERE id = ?', id);
  return { ...order, totalText: toYuan(order.total - order.discount) };
}

r.get('/orders', (req, res) => {
  const { status, page, pageSize } = req.query;
  // 不传 page/pageSize 时保持旧行为（返回全部，兼容脚本与测试）；传了则分页
  const paginated = page !== undefined || pageSize !== undefined;
  const size = Math.max(1, Number(pageSize) || 10);
  const pageNo = Math.max(1, Number(page) || 1);
  const where = status === 'refunds' ? 'AND EXISTS (SELECT 1 FROM refunds WHERE refunds.order_id = orders.id)' :
    status && status !== 'all' ? 'AND status = ?' : '';
  const args = status && !['all', 'refunds'].includes(status) ? [req.auth.id, status] : [req.auth.id];
  if (!paginated) {
    const rows = all(`SELECT * FROM orders WHERE user_id = ? ${where} ORDER BY id DESC`, ...args);
    return ok(res, rows.map(orderDetail));
  }
  const total = get(`SELECT COUNT(*) AS c FROM orders WHERE user_id = ? ${where}`, ...args).c;
  const rows = all(
    `SELECT * FROM orders WHERE user_id = ? ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
    ...args, size, (pageNo - 1) * size
  );
  return ok(res, { list: rows.map(orderDetail), total, page: pageNo, pageSize: size, hasMore: pageNo * size < total });
});
r.get('/orders/:id', (req, res) => {
  const o = get('SELECT * FROM orders WHERE id = ? AND user_id = ?', req.params.id, req.auth.id);
  if (!o) return fail(res, '订单不存在', 404, 404);
  return ok(res, { ...orderDetail(o), tracking:tracking(o.id), previous_refunds: previousRefunds(o.id) });
});

r.post('/orders/:id/return',returnTracking);
r.post('/orders/:id/refund', applyRefund);

// 模拟支付：待付款 -> 待发货
r.post('/orders/:id/pay', (req, res) => {
  const o = get('SELECT * FROM orders WHERE id = ? AND user_id = ?', req.params.id, req.auth.id);
  if (!o) return fail(res, '订单不存在', 404, 404);
  if(orderDeal(o.id)?.kind==='team'){
    return joinTeam(o.id,req.auth.id)?ok(res,null,'已参团'):fail(res,'已过期或订单状态不允许参团');
  }
  const paid = run(`UPDATE orders SET status = 'paid' WHERE id = ? AND user_id = ?
    AND status = 'pending' AND (expires_at IS NULL OR expires_at > ?)`, o.id, req.auth.id, Date.now());
  if (!paid.changes) {
    if (o.cancel_reason === 'timeout' || cancelPending(o.id, req.auth.id, 'timeout'))
      return fail(res, '订单已超时取消，请重新下单');
    return fail(res, '订单状态不允许支付');
  }
  return ok(res, null, '支付成功');
});

// 取消订单：待付款 -> 已取消，回补库存
r.post('/orders/:id/cancel', (req, res) => {
  const o = get('SELECT * FROM orders WHERE id = ? AND user_id = ?', req.params.id, req.auth.id);
  if (!o) return fail(res, '订单不存在', 404, 404);
  if (!cancelPending(o.id, req.auth.id, 'manual')) return fail(res, '当前状态不可取消');
  return ok(res, null, '订单已取消');
});

// 确认收货：待收货 -> 待评价
r.post('/orders/:id/receive', (req, res) => {
  const o = get('SELECT * FROM orders WHERE id = ? AND user_id = ?', req.params.id, req.auth.id);
  if (!o) return fail(res, '订单不存在', 404, 404);
  if (!run("UPDATE orders SET status='comment' WHERE id=? AND status='shipping'", o.id).changes)
    return fail(res, '订单状态不允许确认收货');
  return ok(res, null, '确认收货成功');
});

// 提交评价：待评价 -> 已完成
r.post('/orders/:id/review', (req, res) => {
  const o = get('SELECT * FROM orders WHERE id = ? AND user_id = ?', req.params.id, req.auth.id);
  if (!o) return fail(res, '订单不存在', 404, 404);
  if (o.status !== 'comment') return fail(res, '订单状态不允许评价');
  const { rating, content = '' } = req.body || {};
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return fail(res, '请选择一至五星');
  if (typeof content !== 'string' || content.length > 300) return fail(res, '评价最多 300 字');
  const reviewed = atomicWrite(() => {
    if (!run("UPDATE orders SET status='done' WHERE id=? AND status='comment'", o.id).changes) return false;
    const items = all('SELECT DISTINCT goods_id FROM order_items WHERE order_id = ?', o.id);
    for (const it of items) {
      run('INSERT INTO reviews (order_id, user_id, goods_id, rating, content) VALUES (?,?,?,?,?)',
        o.id, req.auth.id, it.goods_id, rating, content.trim());
    }
    return true;
  });
  return reviewed ? ok(res, null, '评价成功') : fail(res, '订单状态已变化');
});

// ---- 收藏与足迹（需登录）----
r.use('/favorites', authGuard('user'));
r.get('/favorites', (req, res) => {
  const rows = all(`SELECT f.id, f.goods_id, g.name, g.cover, g.price, g.sales FROM favorites f
    JOIN goods g ON g.id = f.goods_id WHERE f.user_id = ? ORDER BY f.id DESC`, req.auth.id);
  return ok(res, rows.map(i => ({ ...i, priceText: toYuan(i.price) })));
});
r.get('/favorites/status/:goodsId', (req, res) => {
  const f = get('SELECT id FROM favorites WHERE user_id = ? AND goods_id = ?', req.auth.id, req.params.goodsId);
  return ok(res, { favorited: !!f });
});
r.post('/favorites', (req, res) => {
  const { goods_id } = req.body || {};
  const g = get('SELECT id FROM goods WHERE id = ?', goods_id);
  if (!g) return fail(res, '商品不存在');
  run('INSERT OR IGNORE INTO favorites (user_id, goods_id) VALUES (?, ?)', req.auth.id, goods_id);
  return ok(res, null, '已收藏');
});
r.delete('/favorites/:goodsId', (req, res) => {
  run('DELETE FROM favorites WHERE user_id = ? AND goods_id = ?', req.auth.id, req.params.goodsId);
  return ok(res, null, '已取消收藏');
});

r.use('/footprints', authGuard('user'));
r.get('/footprints', (req, res) => {
  const rows = all(`SELECT f.id, f.goods_id, f.created_at, g.name, g.cover, g.price FROM footprints f
    JOIN goods g ON g.id = f.goods_id WHERE f.user_id = ? ORDER BY f.id DESC LIMIT 100`, req.auth.id);
  return ok(res, rows.map(i => ({ ...i, priceText: toYuan(i.price) })));
});
r.post('/footprints', (req, res) => {
  const { goods_id } = req.body || {};
  run('DELETE FROM footprints WHERE user_id = ? AND goods_id = ?', req.auth.id, goods_id);
  run('INSERT INTO footprints (user_id, goods_id) VALUES (?, ?)', req.auth.id, goods_id);
  return ok(res, null);
});

// ---- 搜索增强（历史记录；热门词公开）----
r.get('/search/suggest', (req, res) => {
  const term = String(req.query.keyword || '').trim().slice(0, 60);
  if (!term) return ok(res, []);
  const rows = all(`SELECT id,name FROM goods WHERE on_sale=1 AND instr(lower(name),lower(?))>0
    ORDER BY instr(lower(name),lower(?)), sales DESC, id LIMIT 6`, term, term);
  return ok(res, rows);
});

r.get('/search/hot', (req, res) => {
  const rows = all('SELECT keyword, COUNT(*) AS c FROM search_history GROUP BY keyword HAVING COUNT(DISTINCT user_id) >= 3 ORDER BY c DESC LIMIT 10');
  return ok(res, rows.map(x => x.keyword));
});
r.use('/search', authGuard('user'));
r.get('/search/history', (req, res) => {
  const rows = all('SELECT keyword FROM search_history WHERE user_id = ? GROUP BY keyword ORDER BY MAX(id) DESC LIMIT 10', req.auth.id);
  return ok(res, rows.map(x => x.keyword));
});
r.post('/search/history', (req, res) => {
  const { keyword } = req.body || {};
  if (typeof keyword !== 'string' || !keyword.trim() || keyword.trim().length > 60) return fail(res, '搜索词需为 1 至 60 字');
  run('INSERT INTO search_history (user_id, keyword) VALUES (?, ?)', req.auth.id, String(keyword).trim());
  return ok(res, null);
});
r.delete('/search/history', (req, res) => {
  run('DELETE FROM search_history WHERE user_id = ?', req.auth.id);
  return ok(res, null, '已清空');
});

// ---- 优惠券（领取 + 我的）----
// 公开：优惠券模板列表；带 token 时额外返回当前用户是否已领取
r.get('/coupons/templates', (req, res) => {
  const rows = all('SELECT * FROM coupon_templates WHERE enabled=1 ORDER BY id');
  // 可选认证：解析 token 得到当前用户（未登录则 claimed 恒为 false）
  let uid = null;
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : header;
  if (token) {
    try {
      const payload = verifySession(token, 'user');
      if (payload.type === 'user') uid = payload.id;
    } catch (e) { /* 忽略无效 token */ }
  }
  const list = rows.map((c) => {
    const claimed = get('SELECT COUNT(*) AS c FROM user_coupons WHERE user_id = ? AND template_id = ?', uid || 0, c.id).c;
    const taken = get('SELECT COUNT(*) AS c FROM user_coupons WHERE template_id = ?', c.id).c;
    return {
      ...c,
      amountText: toYuan(c.amount),
      minAmountText: toYuan(c.min_amount),
      claimed: uid ? claimed > 0 : false,
      remaining: Math.max(0, c.total - taken),
      limit_per_user: 1,
    };
  });
  return ok(res, list);
});
r.use('/coupons', authGuard('user'));
r.post('/coupons/claim', (req, res) => {
  const { template_id } = req.body || {};
  if (!Number.isSafeInteger(template_id)) return fail(res,'请选择优惠券');
  const error = atomicWrite(() => {
    const t = get('SELECT * FROM coupon_templates WHERE id=? AND enabled=1',template_id);
    if (!t) return '该优惠券已停止发放';
    if (get('SELECT 1 FROM user_coupons WHERE user_id=? AND template_id=?',req.auth.id,template_id))
      return '您已领取过该优惠券';
    if (get('SELECT COUNT(*) AS c FROM user_coupons WHERE template_id=?',template_id).c >= t.total)
      return '该优惠券已领完';
    run('INSERT INTO user_coupons(user_id,template_id,status) VALUES(?,?,0)',req.auth.id,template_id);
  });
  if (error) return fail(res,error);
  return ok(res, null, '领取成功');
});

// ---- 签到领积分（需登录）----
r.use('/checkin', authGuard('user'));
r.post('/checkin', (req, res) => {
  const result=signIn(req.auth.id);
  return result ? ok(res,result,'签到成功') : fail(res,'今天已经签到过了');
});

// ---- 客服常见问题自动回复（公开）----
r.get('/service/faq', (req, res) => {
  const faqs = [
    { q: '如何下单购买商品？', a: '进入商品详情页，点击「立即购买」或加入购物车后结算即可下单。' },
    { q: '如何查看物流信息？', a: '在「我的 - 全部订单」中可查看订单状态，点击订单查看商家填写的运单及物流进度。' },
    { q: '如何申请退款？', a: '在我的订单中选择申请退款，填写原因后提交。已发货的商品需与商家线下协调退回。可在退货/售后查看结果。目前仅支持整单模拟退款。' },
    { q: '优惠券如何使用？', a: '在「我的 - 我的优惠券」领取优惠券，下单结算时选择即可抵扣。' },
    { q: '如何联系人工客服？', a: '工作时间内客服在线，可在本页留言，我们会尽快回复。' },
  ];
  return ok(res, faqs);
});

// ---- 我的（需登录）----
r.use('/me', authGuard('user'));
inboxRoutes(r);
r.get('/me/summary', (req, res) => {
  const counts = {
    pending: get('SELECT COUNT(*) AS c FROM orders WHERE user_id = ? AND status = ?', req.auth.id, 'pending').c,
    shipping: get('SELECT COUNT(*) AS c FROM orders WHERE user_id = ? AND status = ?', req.auth.id, 'shipping').c,
    comment: get('SELECT COUNT(*) AS c FROM orders WHERE user_id = ? AND status = ?', req.auth.id, 'comment').c,
    aftersale: get("SELECT COUNT(*) AS c FROM orders WHERE user_id=? AND status='aftersale'", req.auth.id).c,
  };
  return ok(res, counts);
});
r.get('/me/points', (req, res) => ok(res, all('SELECT * FROM points WHERE user_id = ? ORDER BY id DESC', req.auth.id)));
r.get('/me/coupons', (req, res) => {
  const rows = all(`SELECT uc.id, uc.status, uc.created_at, ct.title, ct.amount, ct.min_amount FROM user_coupons uc
    JOIN coupon_templates ct ON ct.id = uc.template_id WHERE uc.user_id = ? ORDER BY uc.id DESC`, req.auth.id);
  return ok(res, rows.map(c => ({ ...c, amountText: toYuan(c.amount), minAmountText: toYuan(c.min_amount) })));
});
r.get('/me/red-packets', (req, res) => ok(res, all('SELECT * FROM red_packets WHERE user_id = ? ORDER BY id DESC', req.auth.id)));
r.put('/me/password', limitLogin, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (typeof currentPassword !== 'string' || !currentPassword) return fail(res, '请输入当前密码');
  if (typeof newPassword !== 'string' || newPassword.trim().length < 8 || Buffer.byteLength(newPassword) > 72)
    return fail(res, '新密码至少 8 位，最多 72 字节');
  const user = get('SELECT password_hash FROM users WHERE id = ?', req.auth.id);
  if (!bcrypt.compareSync(currentPassword, user.password_hash)) return fail(res, '当前密码不正确');
  if (bcrypt.compareSync(newPassword, user.password_hash)) return fail(res, '新密码不能与当前密码相同');
  run('UPDATE users SET password_hash = ?, session_version = session_version + 1 WHERE id = ?',
    bcrypt.hashSync(newPassword, 10), req.auth.id);
  return ok(res, null, '密码已修改，请重新登录');
});

r.get('/me/profile', (req, res) => {
  const u = get('SELECT id, username, avatar, points FROM users WHERE id = ?', req.auth.id);
  return ok(res, {...u,member:member(req.auth.id)});
});

export default r;
