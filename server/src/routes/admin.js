import {permissions} from '../roles.js';
import {customers} from '../customers.js';
import {audienceRoutes} from '../audience.js';
import {dealAdmin,orderDeal} from '../deals.js';
import {tracking,ship,updateTracking} from '../delivery.js';
import {readLayout,saveLayout,bannerTarget} from '../storefront.js';
import marketing, { orderPromotion } from '../marketing.js';
import { operations, orderFilter, csvCell } from '../operations.js';
import { variants, validateVariants, saveVariants } from '../variants.js';
import { atomicWrite } from '../orderLifecycle.js';
import { latestRefund, previousRefunds, decideRefund } from '../refunds.js';
import { limitLogin } from '../rateLimit.js';
// 后台路由
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { run, get, all, UPLOAD_DIR } from '../db.js';
import { ok, fail, authGuard, sign } from '../middleware.js';

const r = Router();

const toYuan = (fen) => (fen / 100).toFixed(2);
function safeJson(s) { try { return s ? JSON.parse(s) : []; } catch { return []; } }
// 登录时间展示为 YYYY-MM-DD HH:mm:ss
function formatTime(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

// 图片上传（jpg/png，<= 500KB）
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, 'img-' + Date.now() + '-' + Math.round(Math.random() * 1e6) + ext);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (['.jpg', '.jpeg', '.png'].includes(ext)) cb(null, true);
    else cb(new Error('仅支持 jpg/png 图片'));
  },
});

// 登录
r.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return fail(res, '请输入用户名和密码');
  const a = get('SELECT * FROM admins WHERE username = ?', username);
  if (!a || a.role==='blocked' || !bcrypt.compareSync(String(password), a.password_hash)) {
    return fail(res, '用户名或密码错误');
  }
  const token = sign({ id: a.id, username: a.username, type: 'admin', version: a.session_version });
  return ok(res, { token, admin: { id: a.id, username: a.username, avatar: a.avatar } }, '登录成功');
});

// 以下需管理员登录
r.use(authGuard('admin'));
permissions(r);
customers(r);
dealAdmin(r);
audienceRoutes(r);

// 个人中心
r.get('/profile', (req, res) => {
  const a = get('SELECT id, username, avatar, role FROM admins WHERE id = ?', req.auth.id);
  return ok(res, {...a,pages:req.pages});
});
r.put('/profile', (req, res, next) => req.body?.password ? limitLogin(req, res, next) : next(), (req, res) => {
  const { username, password, currentPassword } = req.body || {};
  const account = get('SELECT username, password_hash FROM admins WHERE id = ?', req.auth.id);
  const name = username === undefined ? account.username : username;
  if (typeof name !== 'string' || !name.trim()) return fail(res, '用户名不能为空');
  if (get('SELECT id FROM admins WHERE username = ? AND id != ?', name, req.auth.id))
    return fail(res, '用户名已存在');
  if (password !== undefined && password !== '') {
    if (typeof password !== 'string' || password.trim().length < 8 || Buffer.byteLength(password) > 72)
      return fail(res, '新密码至少 8 位，最多 72 字节');
    if (typeof currentPassword !== 'string' || !bcrypt.compareSync(currentPassword, account.password_hash))
      return fail(res, '当前密码不正确');
    if (bcrypt.compareSync(password, account.password_hash)) return fail(res, '新密码不能与当前密码相同');
    run('UPDATE admins SET username = ?, password_hash = ?, session_version = session_version + 1 WHERE id = ?',
      name, bcrypt.hashSync(password, 10), req.auth.id);
  } else {
    run('UPDATE admins SET username = ? WHERE id = ?', name, req.auth.id);
  }
  return ok(res, null, '保存成功');
});
r.post('/avatar', upload.single('file'), (req, res) => {
  if (!req.file) return fail(res, '请选择头像图片');
  const url = `/uploads/${req.file.filename}`;
  run('UPDATE admins SET avatar = ? WHERE id = ?', url, req.auth.id);
  return ok(res, { url });
});

// 上传（通用，供商品图/相册）
r.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file) return fail(res, '请选择图片');
  const url = `/uploads/${req.file.filename}`;
  return ok(res, { url });
});

r.use('/marketing', marketing);
r.get('/operations', operations);

// 首页统计（图表基于真实订单数据）
r.get('/dashboard', (req, res) => {
  const goodsCount = get('SELECT COUNT(*) AS c FROM goods').c;
  const catCount = get('SELECT COUNT(*) AS c FROM categories').c;
  const visitCount = get('SELECT COUNT(*) AS c FROM footprints').c;

  const year = new Date().getFullYear();
  const monthSales = [];
  const monthOrders = [];
  for (let m = 1; m <= 12; m++) {
    const monthPrefix = `${year}-${String(m).padStart(2, '0')}`;
    // 成交额：已支付及之后状态的订单金额（分 -> 千元）
    const s = get(`SELECT COALESCE(SUM(total - discount), 0) AS v FROM orders
      WHERE created_at LIKE ? AND created_at <= datetime('now','localtime') AND status NOT IN ('grouping','pending', 'canceled', 'refunded')`, `${monthPrefix}%`).v;
    monthSales.push({ month: `${m}月份`, amount: Number((Number(s) / 1000 / 100).toFixed(2)) });
    const o = get(`SELECT COUNT(*) AS c FROM orders WHERE created_at LIKE ? AND created_at <= datetime('now','localtime') AND status NOT IN ('grouping','pending', 'canceled', 'refunded')`, `${monthPrefix}%`).c;
    monthOrders.push({ month: `${m}月份`, count: Number(o) });
  }

  const admin = get('SELECT id, username, avatar FROM admins WHERE id = ?', req.auth.id);
  return ok(res, {
    admin: { ...admin, role: '超级管理员', loginTime: formatTime(new Date()), loginPlace: '北京' },
    goodsCount, catCount, visitCount, monthSales, monthOrders,
  });
});

// ---- 订单管理 ----
function orderAdminDetail(o) {
  const items = all(`SELECT oi.*, g.name, g.cover FROM order_items oi JOIN goods g ON g.id = oi.goods_id WHERE oi.order_id = ?`, o.id);
  const u = get('SELECT id, username, avatar FROM users WHERE id = ?', o.user_id);
  return {
    ...o,
    promotion: orderDeal(o.id)||orderPromotion(o.id),
    refund: latestRefund(o.id),
    totalText: toYuan(o.total),
    discountText: toYuan(o.discount || 0),
    payText: toYuan((o.total || 0) - (o.discount || 0)),
    address: safeJson(o.address_snapshot),
    user: u || null,
    username: (u && u.username) || '',
    items: items.map(i => ({ ...i, priceText: toYuan(i.price) })),
  };
}
r.post('/refunds/:id/decision', decideRefund);

r.get('/orders', orderFilter, (req, res) => {
  const { sql, params } = req.orderQuery;
  const page = Math.max(1, Math.trunc(Number(req.query.page) || 1));
  const pageSize = Math.min(100, Math.max(1, Math.trunc(Number(req.query.pageSize) || 10)));
  const total = get(`SELECT COUNT(*) AS c ${sql}`, ...params).c;
  const rows = all(`SELECT o.* ${sql} ORDER BY o.id DESC LIMIT ? OFFSET ?`, ...params, pageSize, (page-1)*pageSize);
  const refunds = get(`SELECT COUNT(CASE WHEN status='pending' THEN 1 END) AS pending,
    COUNT(CASE WHEN status='approved' THEN 1 END) AS approved,
    COALESCE(SUM(CASE WHEN status='approved' THEN amount ELSE 0 END),0) AS amount FROM refunds`);
  return ok(res, { refunds, list: rows.map(orderAdminDetail), total, page: Number(page), pageSize: Number(pageSize) });
});
// 订单导出 CSV（须在 /orders/:id 之前，避免被当作 :id 匹配）
r.get('/orders/export', orderFilter, (req, res) => {
  const { sql, params } = req.orderQuery;
  const rows = all(`SELECT o.order_no,o.status,o.total,o.discount,o.created_at,u.username
    ${sql} ORDER BY o.id DESC`, ...params);
  const statusText = { grouping:'待成团', pending: '待付款', paid: '待发货', shipping: '待收货', comment: '待评价', done: '已完成', canceled: '已取消', aftersale: '售后中', refunded: '已退款' };
  const header = '\uFEFF订单号,状态,订单金额(元),优惠(元),实付(元),下单时间,用户名';
  const lines = rows.map(o => [
    o.order_no,
    statusText[o.status] || o.status,
    toYuan(o.total),
    toYuan(o.discount),
    toYuan(o.total - o.discount),
    o.created_at,
    o.username,
  ].map(csvCell).join(','));
  const csv = [header, ...lines].join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="orders.csv"');
  return res.send(csv);
});
r.get('/orders/:id', (req, res) => {
  const o = get('SELECT * FROM orders WHERE id = ?', req.params.id);
  if (!o) return fail(res, '订单不存在', 404, 404);
  return ok(res, { ...orderAdminDetail(o), tracking:tracking(o.id), previous_refunds: previousRefunds(o.id) });
});
// 发货：待发货 -> 待收货
r.post('/orders/:id/ship',ship);
r.post('/orders/:id/tracking',updateTracking);

// ---- 轮播图管理 CRUD ----
r.get('/storefront', (req,res)=>ok(res,readLayout()));
r.put('/storefront', saveLayout);
r.get('/banners', (req, res) => {
  const rows = all(`SELECT b.*, g.name AS goods_name FROM banners b
    LEFT JOIN goods g ON g.id = b.goods_id ORDER BY b.sort`);
  return ok(res, rows);
});
r.post('/banners', (req, res) => {
  const { image, goods_id, title, link, sort = 0 } = req.body || {};
  if (bannerTarget({link,goods_id})===null) return fail(res,'请填写有效的站内链接或上架商品');
  if (!image) return fail(res, '请上传轮播图');
  const { lastId } = run('INSERT INTO banners (image, goods_id, title, link, sort) VALUES (?,?,?,?,?)',
    image, goods_id || null, title || '', link || '', Number(sort) || 0);
  return ok(res, { id: Number(lastId) }, '新增成功');
});
r.put('/banners/:id', (req, res) => {
  const { image, goods_id, title, link, sort } = req.body || {};
  const b = get('SELECT * FROM banners WHERE id = ?', req.params.id);
  if (!b) return fail(res, '轮播图不存在', 404, 404);
  if (bannerTarget({link:link === undefined ? b.link : link,goods_id:goods_id===undefined?b.goods_id:goods_id})===null) return fail(res,'请填写有效的站内链接或上架商品');
  run('UPDATE banners SET image=?, goods_id=?, title=?, link=?, sort=? WHERE id=?',
    image !== undefined ? image : b.image, goods_id !== undefined ? goods_id : b.goods_id,
    title !== undefined ? title : b.title, link !== undefined ? link : b.link,
    sort !== undefined ? (Number(sort) || 0) : b.sort, req.params.id);
  return ok(res, null, '保存成功');
});
r.delete('/banners/:id', (req, res) => {
  run('DELETE FROM banners WHERE id = ?', req.params.id);
  return ok(res, null, '删除成功');
});

// 商品上下架
r.put('/goods/:id/onsale', (req, res) => {
  const { on_sale } = req.body || {};
  run('UPDATE goods SET on_sale = ? WHERE id = ?', on_sale ? 1 : 0, req.params.id);
  return ok(res, null, on_sale ? '已上架' : '已下架');
});

// 分类管理 CRUD
r.get('/categories', (req, res) => {
  const { name } = req.query;
  let rows;
  if (name) rows = all('SELECT * FROM categories WHERE name LIKE ? ORDER BY id', `%${name}%`);
  else rows = all('SELECT * FROM categories ORDER BY id');
  const list = rows.map(c => ({ ...c, goodsCount: get('SELECT COUNT(*) AS c FROM goods WHERE category_id = ?', c.id).c }));
  return ok(res, list);
});
r.post('/categories', (req, res) => {
  const { name } = req.body || {};
  if (!name) return fail(res, '分类名称不能为空');
  const exists = get('SELECT id FROM categories WHERE name = ?', name);
  if (exists) return fail(res, '分类已存在');
  const { lastId } = run('INSERT INTO categories (name) VALUES (?)', name);
  return ok(res, { id: Number(lastId) }, '新增成功');
});
r.put('/categories/:id', (req, res) => {
  const { name } = req.body || {};
  if (!name) return fail(res, '分类名称不能为空');
  run('UPDATE categories SET name = ? WHERE id = ?', name, req.params.id);
  return ok(res, null, '保存成功');
});
r.delete('/categories/:id', (req, res) => {
  const cnt = get('SELECT COUNT(*) AS c FROM goods WHERE category_id = ?', req.params.id).c;
  if (cnt > 0) return fail(res, '该分类下还有商品，无法删除');
  run('DELETE FROM categories WHERE id = ?', req.params.id);
  return ok(res, null, '删除成功');
});

// 商品管理 CRUD
r.get('/goods', (req, res) => {
  const { keyword, category_id, page = 1, pageSize = 10 } = req.query;
  const where = ['1=1'];
  const params = [];
  if (req.query.goods_id) { where.push('g.id = ?'); params.push(req.query.goods_id); }
  if (keyword) { where.push('g.name LIKE ?'); params.push(`%${keyword}%`); }
  if (category_id) { where.push('g.category_id = ?'); params.push(category_id); }
  const total = get(`SELECT COUNT(*) AS c FROM goods g WHERE ${where.join(' AND ')}`, ...params).c;
  const rows = all(`SELECT g.*, c.name AS category_name FROM goods g
    JOIN categories c ON c.id = g.category_id
    WHERE ${where.join(' AND ')} ORDER BY g.id DESC LIMIT ? OFFSET ?`,
    ...params, Number(pageSize), (Number(page) - 1) * Number(pageSize));
  const list = rows.map(g => ({ ...g, variants: variants(g.id), priceText: toYuan(g.price), originalPriceText: toYuan(g.original_price), album: safeJson(g.album), detail_images: safeJson(g.detail_images) }));
  return ok(res, { list, total, page: Number(page), pageSize: Number(pageSize) });
});
r.get('/goods/:id', (req, res) => {
  const g = get(`SELECT g.*, c.name AS category_name FROM goods g JOIN categories c ON c.id = g.category_id WHERE g.id = ?`, req.params.id);
  if (!g) return fail(res, '商品不存在', 404, 404);
  return ok(res, { ...g, variants: variants(g.id), album: safeJson(g.album), detail_images: safeJson(g.detail_images) });
});
r.post('/goods', (req, res) => {
  const b = req.body || {};
  const err = validateGoods(b) || validateVariants(b, req.params.id);
  if (err) return fail(res, err);
  const lastId = atomicWrite(() => {
    const { lastId } = run(`INSERT INTO goods (name, category_id, price, original_price, stock, spec, intro, cover, album, detail_images, ship_from, guarantee, params, freight, is_new, is_hot)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      b.name, b.category_id, b.price, b.original_price || b.price, b.stock, b.spec || '', b.intro || '',
      b.cover || '', JSON.stringify(b.album || []), JSON.stringify(b.detail_images || []),
      b.ship_from || '', b.guarantee || '', b.params || '', b.freight || 0, b.is_new ? 1 : 0, b.is_hot ? 1 : 0);
    saveVariants(lastId, b.variants);
    return lastId;
  });
  return ok(res, { id: Number(lastId) }, '新增成功');
});
r.put('/goods/:id', (req, res) => {
  const old = get('SELECT * FROM goods WHERE id=?', req.params.id);
  if (!old) return fail(res, '商品不存在');
  if (req.body?.inventory_snapshot !== undefined) {
    const current = [old.stock, ...variants(old.id).map(v => [v.id, v.stock])];
    if (JSON.stringify(current) !== JSON.stringify(req.body.inventory_snapshot))
      return fail(res, '库存已变动，请刷新商品列表后重新编辑');
  }
  const b = { ...old, album: safeJson(old.album), detail_images: safeJson(old.detail_images), ...req.body };
  const err = validateGoods(b) || validateVariants(b, req.params.id);
  if (err) return fail(res, err);
  atomicWrite(() => {
    run(`UPDATE goods SET name=?, category_id=?, price=?, original_price=?, stock=?, spec=?, intro=?, cover=?, album=?, detail_images=?, ship_from=?, guarantee=?, params=?, freight=?, is_new=?, is_hot=? WHERE id=?`,
      b.name, b.category_id, b.price, b.original_price || b.price, b.stock, b.spec || '', b.intro || '',
      b.cover || '', JSON.stringify(b.album || []), JSON.stringify(b.detail_images || []),
      b.ship_from || '', b.guarantee || '', b.params || '', b.freight || 0, b.is_new ? 1 : 0, b.is_hot ? 1 : 0, req.params.id);
    saveVariants(old.id, b.variants);
  });
  return ok(res, null, '保存成功');
});
r.delete('/goods/:id', (req, res) => {
  run('DELETE FROM goods WHERE id = ?', req.params.id);
  return ok(res, null, '删除成功');
});

function validateGoods(b) {
  if (!b.name) return '商品名称不能为空';
  if (!b.category_id) return '请选择分类';
  if (!Number.isSafeInteger(b.price) || b.price < 1) return '价格必须大于 0';
  if (b.stock === undefined || b.stock === null || b.stock === '' || Number(b.stock) < 0 || !Number.isInteger(Number(b.stock))) return '库存必须为非负整数';
  return null;
}

export default r;
