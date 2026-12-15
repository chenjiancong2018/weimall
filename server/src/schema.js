// 建表 + 种子数据。价格单位：分。
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { run, get, all, UPLOAD_DIR } from './db.js';

// 本地演示图片缓存目录（由 scripts/fetch-demo-images.js 下载填充）
export const DEMO_IMAGES_DIR = path.join(UPLOAD_DIR, 'demo');

import {initDeals} from './deals.js';
import {initInbox} from './inbox.js';
export function initSchema() {
  run('CREATE TABLE IF NOT EXISTS storefront(id INTEGER PRIMARY KEY, content TEXT NOT NULL)');
  // 管理员表
  run(`CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    avatar TEXT,
    created_at TEXT DEFAULT (datetime('now','localtime'))
  )`);

  // 前台用户表
  run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    avatar TEXT,
    points INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now','localtime'))
  )`);

  // 旧账号初始版本为 0，改密后所有旧会话失效。
  for (const table of ['users', 'admins']) {
    if (!all(`PRAGMA table_info(${table})`).some(col => col.name === 'session_version')) {
      run(`ALTER TABLE ${table} ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0`);
    }
  }

  // 迁移：为旧库 users 补充 points 列（幂等）
  const userCols = all(`PRAGMA table_info(users)`).map((c) => c.name);
  if (!userCols.includes('points')) {
    run('ALTER TABLE users ADD COLUMN points INTEGER NOT NULL DEFAULT 0');
  }

  // 商品分类
  run(`CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now','localtime'))
  )`);

  // 商品
  run(`CREATE TABLE IF NOT EXISTS goods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category_id INTEGER NOT NULL,
    price INTEGER NOT NULL DEFAULT 0,
    original_price INTEGER NOT NULL DEFAULT 0,
    stock INTEGER NOT NULL DEFAULT 0,
    spec TEXT,
    intro TEXT,
    cover TEXT,
    album TEXT,
    detail_images TEXT,
    ship_from TEXT,
    guarantee TEXT,
    params TEXT,
    freight INTEGER NOT NULL DEFAULT 0,
    is_new INTEGER NOT NULL DEFAULT 0,
    is_hot INTEGER NOT NULL DEFAULT 0,
    sales INTEGER NOT NULL DEFAULT 0,
    on_sale INTEGER NOT NULL DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (category_id) REFERENCES categories(id)
  )`);

  // 轮播图
  run(`CREATE TABLE IF NOT EXISTS banners (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    image TEXT NOT NULL,
    goods_id INTEGER,
    title TEXT,
    link TEXT,
    sort INTEGER NOT NULL DEFAULT 0
  )`);

  // 迁移：为旧库 banners 补充 title/link 列（幂等）
  const bannerCols = all(`PRAGMA table_info(banners)`).map((c) => c.name);
  if (!bannerCols.includes('title')) run('ALTER TABLE banners ADD COLUMN title TEXT');
  if (!bannerCols.includes('link')) run('ALTER TABLE banners ADD COLUMN link TEXT');

  // 购物车
  run(`CREATE TABLE IF NOT EXISTS cart_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    goods_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    checked INTEGER NOT NULL DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (goods_id) REFERENCES goods(id)
  )`);

  // 订单（含地址快照、优惠金额、使用的优惠券）
  run(`CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_no TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    total INTEGER NOT NULL DEFAULT 0,
    discount INTEGER NOT NULL DEFAULT 0,
    coupon_id INTEGER,
    address_snapshot TEXT,
    created_at TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`);

  // 迁移：为旧库 orders 补充 coupon_id 列（幂等）
  const orderCols = all(`PRAGMA table_info(orders)`).map((c) => c.name);
  run(`CREATE TABLE IF NOT EXISTS refunds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id),
    original_status TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    amount INTEGER NOT NULL,
    reason TEXT NOT NULL,
    note TEXT NOT NULL,
    reply TEXT,
    reviewer_id INTEGER,
    restocked INTEGER,
    created_at TEXT DEFAULT (datetime('now','localtime')),
    resolved_at TEXT
  )`);
  run("CREATE UNIQUE INDEX IF NOT EXISTS idx_open_refund ON refunds(order_id) WHERE status='pending'");
  run('CREATE INDEX IF NOT EXISTS idx_refund_order ON refunds(order_id,id)');

  run('CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at)');
  // 不为历史订单推算付款期限。
  if (!orderCols.includes('expires_at')) run('ALTER TABLE orders ADD COLUMN expires_at INTEGER');
  if (!orderCols.includes('cancel_reason')) run('ALTER TABLE orders ADD COLUMN cancel_reason TEXT');
  run("CREATE INDEX IF NOT EXISTS idx_pending_expiry ON orders(expires_at) WHERE status = 'pending'");
  run(`CREATE TABLE IF NOT EXISTS order_requests (
    user_id INTEGER NOT NULL, request_id TEXT NOT NULL, fingerprint TEXT NOT NULL,
    order_id INTEGER NOT NULL REFERENCES orders(id), PRIMARY KEY(user_id, request_id)
  )`);
  if (!orderCols.includes('coupon_id')) {
    run('ALTER TABLE orders ADD COLUMN coupon_id INTEGER');
  }

  // 订单项
  run(`CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    goods_id INTEGER NOT NULL,
    price INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id)
  )`);

  run('CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id)');
  // 编号 0 表示原商品的默认规格，旧订单无需改写。
  run(`CREATE TABLE IF NOT EXISTS goods_variants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    goods_id INTEGER NOT NULL REFERENCES goods(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    price INTEGER NOT NULL CHECK(price > 0),
    stock INTEGER NOT NULL CHECK(stock >= 0)
  )`);
  run('CREATE INDEX IF NOT EXISTS idx_variants_goods ON goods_variants(goods_id)');
  for (const table of ['cart_items', 'order_items']) {
    if (!all(`PRAGMA table_info(${table})`).some(c => c.name === 'variant_id'))
      run(`ALTER TABLE ${table} ADD COLUMN variant_id INTEGER NOT NULL DEFAULT 0`);
  }
  if (!all('PRAGMA table_info(order_items)').some(c => c.name === 'spec'))
    run("ALTER TABLE order_items ADD COLUMN spec TEXT NOT NULL DEFAULT ''");


  // 收货地址
  run(`CREATE TABLE IF NOT EXISTS addresses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    province TEXT,
    city TEXT,
    district TEXT,
    detail TEXT,
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`);

  // 商品评价
  run(`CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    goods_id INTEGER NOT NULL,
    rating INTEGER NOT NULL DEFAULT 5,
    content TEXT,
    created_at TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (order_id) REFERENCES orders(id),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (goods_id) REFERENCES goods(id)
  )`);

  // 收藏
  run(`CREATE TABLE IF NOT EXISTS favorites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    goods_id INTEGER NOT NULL,
    created_at TEXT DEFAULT (datetime('now','localtime')),
    UNIQUE (user_id, goods_id),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (goods_id) REFERENCES goods(id)
  )`);

  // 浏览足迹
  run(`CREATE TABLE IF NOT EXISTS footprints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    goods_id INTEGER NOT NULL,
    created_at TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (goods_id) REFERENCES goods(id)
  )`);

  // 优惠券模板（可领取）
  run(`CREATE TABLE IF NOT EXISTS coupon_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    amount INTEGER NOT NULL DEFAULT 0,
    min_amount INTEGER NOT NULL DEFAULT 0,
    total INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now','localtime'))
  )`);

  // 用户已领优惠券
  run(`CREATE TABLE IF NOT EXISTS user_coupons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    template_id INTEGER NOT NULL,
    status INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (template_id) REFERENCES coupon_templates(id)
  )`);

  if (!all('PRAGMA table_info(coupon_templates)').some(c => c.name === 'enabled'))
    run('ALTER TABLE coupon_templates ADD COLUMN enabled INTEGER NOT NULL DEFAULT 1');
  run('CREATE INDEX IF NOT EXISTS idx_claims_template ON user_coupons(template_id,user_id)');
  run(`CREATE TABLE IF NOT EXISTS promotions (
    id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, kind TEXT NOT NULL,
    value INTEGER NOT NULL, minimum INTEGER NOT NULL, starts INTEGER NOT NULL,
    ends INTEGER NOT NULL, enabled INTEGER NOT NULL DEFAULT 1
  )`);
  run(`CREATE TABLE IF NOT EXISTS order_promotions (
    order_id INTEGER PRIMARY KEY REFERENCES orders(id),
    promotion_id INTEGER NOT NULL REFERENCES promotions(id), saving INTEGER NOT NULL
  )`);
  run('CREATE INDEX IF NOT EXISTS idx_promotion_orders ON order_promotions(promotion_id)');

  // 签到记录
  run(`CREATE TABLE IF NOT EXISTS checkins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    points INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`);

  if(!all('PRAGMA table_info(users)').some(c=>c.name==='disabled'))
    run('ALTER TABLE users ADD COLUMN disabled INTEGER NOT NULL DEFAULT 0');
  if(!all('PRAGMA table_info(admins)').some(c=>c.name==='role'))
    run("ALTER TABLE admins ADD COLUMN role TEXT NOT NULL DEFAULT 'owner'");
  initInbox();
  initDeals();
  run(`CREATE TABLE IF NOT EXISTS coupon_batches(id INTEGER PRIMARY KEY,admin_id INTEGER,segment TEXT,
    template_id INTEGER,title TEXT,quantity INTEGER,created_at TEXT DEFAULT(datetime('now','localtime')))`);
  run(`CREATE TABLE IF NOT EXISTS tracking(id INTEGER PRIMARY KEY,order_id INTEGER NOT NULL,
    carrier TEXT NOT NULL,number TEXT NOT NULL,note TEXT NOT NULL,refund_id INTEGER DEFAULT 0,
    created_at TEXT DEFAULT(datetime('now','localtime')))`);
  run('CREATE INDEX IF NOT EXISTS track_order ON tracking(order_id,id)');
  // 搜索历史（存用户 id 或匿名，本处按用户维度）
  run(`CREATE TABLE IF NOT EXISTS search_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    keyword TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now','localtime'))
  )`);

  // 积分 / 红包（保留原演示数据表；优惠券见 coupon_templates / user_coupons）
  run(`CREATE TABLE IF NOT EXISTS points (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT,
    amount INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now','localtime'))
  )`);
  run(`CREATE TABLE IF NOT EXISTS red_packets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT,
    amount INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now','localtime'))
  )`);
}

// 图片素材：
//  - 有本地缓存（uploads/demo/<seed>.jpg）时优先用本地，教室断网也能正常演示；
//  - 没有缓存则回退到免费图源 picsum（用户授权用其临时填充，后续可替换教材图）。
// seed 由「业务 id」哈希成纯 ASCII，保证同一商品每次生成的 seed 一致。
function img(id, w = 600, h = 600) {
  const seed = 'weimall-' + createHash('md5').update(String(id)).digest('hex').slice(0, 10);
  if (fs.existsSync(path.join(DEMO_IMAGES_DIR, seed + '.jpg'))) {
    return `/uploads/demo/${seed}.jpg`;
  }
  return `https://picsum.photos/seed/${seed}/${w}/${h}`;
}

// 生成近 12 个月（当前年 1–12 月）真实订单，用于后台图表
function seedYearOrders(uid) {
  const goods = all('SELECT id, price, stock FROM goods');
  if (!goods.length) return;
  const now = new Date();
  const year = now.getFullYear();
  const usedOrderNos = new Set();
  for (let month = 0; month < 12; month++) {
    // 每月 8–15 笔已完成/已发货订单，金额随机组合
    const cnt = 8 + Math.floor(Math.random() * 8);
    for (let k = 0; k < cnt; k++) {
      const day = 1 + Math.floor(Math.random() * 27);
      const created = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')} ${String(9 + Math.floor(Math.random() * 12)).padStart(2, '0')}:${String(Math.floor(Math.random() * 60)).padStart(2, '0')}:00`;
      const statuses = ['done', 'done', 'done', 'comment', 'shipping', 'paid'];
      const status = statuses[Math.floor(Math.random() * statuses.length)];
      // 随机 1–3 个商品
      const itemCount = 1 + Math.floor(Math.random() * 3);
      const chosen = [];
      let total = 0;
      for (let j = 0; j < itemCount; j++) {
        const g = goods[Math.floor(Math.random() * goods.length)];
        const qty = 1 + Math.floor(Math.random() * 2);
        chosen.push({ g, qty });
        total += g.price * qty;
      }
      let orderNo = 'WM' + year + month + k + Math.floor(Math.random() * 100000);
      while (usedOrderNos.has(orderNo)) orderNo += 'x';
      usedOrderNos.add(orderNo);
      const { lastId } = run(`INSERT INTO orders (order_no, user_id, status, total, discount, address_snapshot, created_at)
        VALUES (?,?,?,?,0,?,?)`,
        orderNo, uid, status, total,
        JSON.stringify({ name: '演示用户', phone: '13800000000', address: '广东省深圳市南山区科技园' }),
        created);
      const oid = Number(lastId);
      for (const it of chosen) {
        run('INSERT INTO order_items (order_id, goods_id, price, quantity) VALUES (?,?,?,?)',
          oid, it.g.id, it.g.price, it.qty);
        run('UPDATE goods SET sales = sales + ? WHERE id = ?', it.qty, it.g.id);
      }
    }
  }
}

export function seed() {
  const adminCount = get('SELECT COUNT(*) AS c FROM admins').c;
  if (adminCount === 0) {
    const hash = bcrypt.hashSync('123456', 10);
    run('INSERT INTO admins (username, password_hash, avatar) VALUES (?, ?, ?)',
      'cjc', hash, null);
  } else {
    // 老库迁移：默认管理员 admin 改名为 cjc（只在目标名未被占用时动）
    const legacy = get("SELECT id FROM admins WHERE username = 'admin'");
    const taken = get("SELECT id FROM admins WHERE username = 'cjc'");
    if (legacy && !taken) {
      run("UPDATE admins SET username = 'cjc' WHERE id = ?", legacy.id);
    }
  }

  // 分类：按名称幂等补齐，新增分类对老库也会生效
  const seedCats = [
    '手机数码', '家用电器', '服饰鞋包', '美妆个护', '食品生鲜', '图书文娱',
    '运动户外', '母婴玩具', '家居家装', '汽车用品',
  ];
  seedCats.forEach((name) => {
    if (!get('SELECT id FROM categories WHERE name = ?', name)) {
      run('INSERT INTO categories (name) VALUES (?)', name);
    }
  });

  const goodsCount = get('SELECT COUNT(*) AS c FROM goods').c;
  if (goodsCount === 0) {
    const cats = all('SELECT id, name FROM categories');
    const byName = Object.fromEntries(cats.map(c => [c.name, c.id]));
    // 20+ 个真实风格商品
    const items = [
      ['华为 Mate 60 Pro 手机 12+512G 雅丹黑', '手机数码', 699900, 799900, 120, '12GB+512GB 雅丹黑', '麒麟芯片，卫星通话，超可靠玄武架构', 1, 1, 1],
      ['小米 14 Ultra 徕卡影像旗舰 16+512G', '手机数码', 599900, 649900, 200, '16GB+512GB 黑色', '徕卡光学全焦段四摄', 0, 1, 1],
      ['iPhone 15 Pro Max 256G 原色钛金属', '手机数码', 999900, 999900, 80, '256GB 原色钛金属', 'A17 Pro 芯片，钛金属设计', 1, 1, 0],
      ['荣耀 Magic6 Pro 16+512G', '手机数码', 569900, 619900, 150, '16GB+512GB 海湖青', '青海湖电池，荣耀鹰眼相机', 0, 1, 1],
      ['海尔 535 升对开门冰箱', '家用电器', 299900, 359900, 50, '535L 对开门', '一级能效，风冷无霜', 0, 0, 1],
      ['美的 1.5 匹变频空调 一级能效', '家用电器', 239900, 279900, 90, '1.5匹 挂机', '新一级能效，智能互联', 0, 0, 1],
      ['小米电视 65 英寸 4K 超高清', '家用电器', 279900, 329900, 60, '65英寸 4K', '全面屏，120Hz 高刷', 1, 1, 1],
      ['戴森 V12 无线吸尘器', '家用电器', 369900, 399900, 40, 'V12 Detect Slim', '激光探测，强劲吸力', 0, 0, 0],
      ['优衣库 男装 摇粒绒外套', '服饰鞋包', 19900, 29900, 500, '藏青色 L', '柔软保暖，秋冬百搭', 0, 0, 1],
      ['耐克 Air Force 1 小白鞋', '服饰鞋包', 79900, 89900, 300, '42码 白色', '经典百搭，舒适缓震', 1, 0, 1],
      ['阿迪达斯 三叶草 卫衣', '服饰鞋包', 39900, 49900, 260, '黑色 XL', '经典三条纹，休闲舒适', 0, 1, 1],
      ['Coach 女士手提包', '服饰鞋包', 199900, 259900, 30, '经典款 棕色', '头层牛皮，优雅大气', 0, 0, 0],
      ['SK-II 神仙水 230ml', '美妆个护', 129900, 154000, 80, '230ml', '经典精华水，保湿修护', 1, 1, 1],
      ['兰蔻 小黑瓶精华 50ml', '美妆个护', 109900, 125000, 100, '50ml', '肌底修护，紧致焕亮', 0, 0, 1],
      ['雅诗兰黛 小棕瓶眼霜', '美妆个护', 59900, 68000, 150, '15ml', '淡化细纹，紧致眼周', 0, 1, 1],
      ['飞利浦 电动剃须刀', '美妆个护', 39900, 49900, 200, 'S系列 三刀头', '干湿双剃，全身水洗', 0, 0, 0],
      ['三只松鼠 坚果大礼包', '食品生鲜', 8900, 12900, 800, '30袋装', '每日坚果，营养丰富', 1, 1, 1],
      ['五常大米 10斤装', '食品生鲜', 6900, 8900, 600, '10斤', '东北五常，香糯可口', 0, 0, 1],
      ['农夫山泉 天然水 550ml*24', '食品生鲜', 3690, 4690, 1000, '550ml*24瓶', '天然弱碱性水', 1, 0, 1],
      ['赣南脐橙 5斤装 新鲜水果', '食品生鲜', 3990, 4990, 700, '5斤', '皮薄多汁，甜度高', 0, 1, 1],
      ['《活着》余华 精装版', '图书文娱', 2900, 3900, 900, '精装版', '余华代表作，文学经典', 0, 0, 1],
      ['《三体》全集 刘慈欣', '图书文娱', 9300, 11600, 400, '全三册', '雨果奖获奖科幻巨作', 1, 1, 1],
    ];
    for (const [name, cat, price, op, stock, spec, intro, isNew, isHot, extra] of items) {
      const cid = byName[cat];
      const sales = Math.floor(Math.random() * 900) + 100;
      run(`INSERT INTO goods (name, category_id, price, original_price, stock, spec, intro, cover, album, detail_images, ship_from, guarantee, params, freight, is_new, is_hot, sales)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        name, cid, price, op, stock, spec, intro,
        img(name.slice(0, 8) + price, 600, 600),
        JSON.stringify([img(name.slice(0, 8) + price + 'a', 600, 600), img(name.slice(0, 8) + price + 'b', 600, 600)]),
        JSON.stringify([img(name.slice(0, 8) + price + 'd', 750, 1000)]),
        '广东深圳', '正品保障 · 7天无理由退换', '品牌：微商城精选', 0, isNew, isHot, sales);
    }
  }

  // 扩展商品：按名称幂等补齐（旧库也能补上），合计 46 条
  const moreItems = [
    // 手机数码
    ['荣耀 90 GT 12GB+256GB 燃速金', '手机数码', 229900, 259900, 260, '12GB+256GB', '骁龙 8 Gen2 · 100W 快充 · 5000mAh', 1, 1],
    ['小米 14 Pro 16GB+512GB 黑色', '手机数码', 469900, 499900, 180, '16GB+512GB', '徕卡光学 · 2K 屏 · 骁龙 8 Gen3', 1, 1],
    ['OPPO Find X7 12GB+256GB 大漠银月', '手机数码', 399900, 429900, 150, '12GB+256GB', '天玑 9300 · 哈苏影像', 0, 1],
    ['一加 Ace 3 16GB+256GB 星辰黑', '手机数码', 259900, 279900, 300, '16GB+256GB', '骁龙 8 Gen2 · 5500mAh 大电池', 1, 0],
    // 家用电器
    ['海尔 滚筒洗衣机 10KG 变频', '家用电器', 169900, 199900, 120, '10KG', '一级能效 · 巴氏除菌洗', 0, 1],
    ['美的 电饭煲 4L 智能预约', '家用电器', 29900, 39900, 400, '4L', '一键香糯饭 · 24 小时预约', 0, 1],
    ['戴森 V12 无绳吸尘器', '家用电器', 319900, 369900, 60, 'V12 Detect Slim', '激光探测 · 轻量 2.2kg', 1, 1],
    ['九阳 破壁机 1.75L', '家用电器', 39900, 49900, 220, '1.75L', '低音破壁 · 免手洗', 1, 0],
    // 服饰鞋包
    ['优衣库 男装 摇粒绒外套 米白', '服饰鞋包', 19900, 24900, 500, '170/88A', '摇粒绒 · 轻暖百搭', 0, 1],
    ['耐克 Air Zoom 跑鞋 黑白', '服饰鞋包', 79900, 89900, 260, '42 码', '全掌气垫 · 轻盈回弹', 1, 1],
    ['李宁 运动卫衣 灰色', '服饰鞋包', 25900, 32900, 380, 'XL', '加绒加厚 · 宽松版型', 0, 0],
    ['无印良品 双肩包 藏青', '服饰鞋包', 34900, 39900, 210, '20L', '防泼水面料 · 通勤电脑包', 0, 1],
    // 美妆个护
    ['兰蔻 小黑瓶精华 50ml', '美妆个护', 84900, 99900, 150, '50ml', '二代肌底精华 · 修护熬夜肌', 1, 1],
    ['雅诗兰黛 小棕瓶眼霜 15ml', '美妆个护', 39900, 45900, 200, '15ml', '淡化细纹 · 日夜修护', 0, 1],
    ['资生堂 洗面奶 120g', '美妆个护', 8900, 11900, 600, '120g', '氨基酸洁面 · 温和不紧绷', 0, 0],
    ['欧莱雅 玻尿酸水乳套装 2 件装', '美妆个护', 39900, 49900, 280, '水 130ml + 乳 110ml', '高保湿 · 干皮亲妈', 1, 0],
    ['飞利浦 电动牙刷 HX6730', '美妆个护', 39900, 49900, 300, 'HX6730', '声波震动 · 三档模式', 1, 0],
    // 食品生鲜
    ['伊利 金典纯牛奶 250ml*12', '食品生鲜', 4990, 6990, 1200, '250ml*12 盒', '3.6g 乳蛋白 · 整箱装', 0, 1],
    ['良品铺子 坚果大礼包 1.5kg', '食品生鲜', 12900, 15900, 500, '1.5kg 礼盒', '每日坚果 · 混合果仁', 0, 0],
    ['东北黑木耳 250g 干货', '食品生鲜', 3990, 4990, 800, '250g', '肉厚无根 · 凉拌煲汤', 1, 0],
    ['智利车厘子 JJ 级 2 斤', '食品生鲜', 8990, 12900, 300, '2 斤装', '果径 28mm+ · 顺丰冷链', 1, 1],
    // 图书文娱
    ['《百年孤独》精装 马尔克斯', '图书文娱', 5900, 6900, 700, '精装单本', '诺奖经典 · 全新译本', 0, 1],
    ['《人类简史》尤瓦尔·赫拉利', '图书文娱', 4900, 5900, 900, '平装', '从动物到上帝 · 全球畅销', 0, 1],
    ['《小王子》中英双语版', '图书文娱', 2990, 3990, 1000, '双语对照', '献给所有大人的童话', 1, 0],
    ['《平凡的世界》全三册', '图书文娱', 9900, 12800, 400, '全三册', '茅盾文学奖作品 · 路遥', 0, 1],
    ['《白夜行》东野圭吾', '图书文娱', 3900, 5200, 800, '平装', '东野圭吾巅峰之作', 0, 1],
    ['《解忧杂货店》东野圭吾', '图书文娱', 3200, 4200, 900, '平装', '写给每个迷茫的人', 1, 0],
    ['《围城》钱钟书', '图书文娱', 3500, 4500, 600, '精装', '中国现代文学经典', 0, 0],
    ['《万历十五年》黄仁宇', '图书文娱', 4200, 5600, 500, '平装', '大历史观的代表作', 1, 0],
    // —— 第二批：补齐到每类 10 件（共 100 件）——
    // 手机数码 +2
    ['三星 Galaxy S24 Ultra 12GB+256GB 钛灰', '手机数码', 949900, 1049900, 90, '12GB+256GB', '2 亿像素 · S Pen 手写', 1, 0],
    ['vivo X100 Pro 16GB+512GB 日落橙', '手机数码', 529900, 579900, 140, '16GB+512GB', '蔡司影像 · 蓝晶芯片', 0, 1],
    // 家用电器 +2
    ['格力 1.5 匹 变频 挂机空调', '家用电器', 269900, 299900, 70, '1.5 匹 一级能效', '变频冷暖 · 自清洁', 0, 0],
    ['西门子 10 套 嵌入式洗碗机', '家用电器', 429900, 499900, 40, '10 套 嵌入式', '高温除菌 · 多种洗涤程序', 1, 0],
    // 服饰鞋包 +2
    ['太平鸟 男士 休闲夹克', '服饰鞋包', 39900, 69900, 240, '黑色 XL', '防风面料 · 通勤百搭', 0, 0],
    ['新秀丽 28 寸 拉杆箱', '服饰鞋包', 89900, 129900, 90, '28 寸 磨砂黑', '万向轮 · TSA 密码锁', 0, 1],
    // 美妆个护 +2
    ['欧莱雅 男士 控油洗面奶 100ml', '美妆个护', 9900, 12900, 300, '100ml', '深层清洁 · 清爽不紧绷', 0, 0],
    ['戴森 Supersonic 吹风机', '美妆个护', 299900, 329900, 60, '紫红 标准版', '智能温控 · 快速干发', 1, 1],
    // 食品生鲜 +2
    ['五常 稻花香大米 5kg 真空装', '食品生鲜', 8900, 10900, 500, '5kg 真空装', '当季新米 · 米香浓郁', 0, 1],
    ['挪威 三文鱼 刺身 中段 500g', '食品生鲜', 9900, 12900, 120, '500g 冷冻', '富含 Omega-3 · 即食刺身', 1, 0],
    // 运动户外 +10
    ['骆驼 户外 登山鞋 男款', '运动户外', 39900, 59900, 150, '42 码 深灰', '防滑耐磨 · 透气徒步', 0, 1],
    ['迪卡侬 瑜伽垫 10mm 加厚', '运动户外', 8900, 12900, 400, '183×61cm 紫色', '加厚防滑 · 附收纳带', 0, 1],
    ['李宁 羽毛球拍 双拍套装', '运动户外', 19900, 26900, 220, '碳素 对拍', '轻量碳素 · 附带球包', 1, 0],
    ['迪卡侬 20L 轻量 双肩包', '运动户外', 4990, 6990, 600, '20L 深蓝', '轻便防泼水 · 通勤徒步', 0, 0],
    ['阿迪达斯 运动 速干 T 恤', '运动户外', 14900, 19900, 500, '白色 L', '吸湿速干 · 透气舒适', 1, 1],
    ['探路者 三合一 冲锋衣', '运动户外', 59900, 89900, 100, '男款 藏青 XL', '防风防水 · 可拆内胆', 0, 1],
    ['李宁 健身 加压护腕', '运动户外', 2990, 3990, 800, '通用 黑色', '加压护腕 · 力量训练', 0, 0],
    ['迪卡侬 便携 折叠 躺椅', '运动户外', 12900, 16900, 180, '蓝色 单人', '轻便折叠 · 露营适用', 1, 0],
    ['耐克 速干 运动 短裤', '运动户外', 19900, 25900, 300, '黑色 L', '轻薄透气 · 跑步训练', 0, 1],
    ['探路者 户外 保温水壶 1L', '运动户外', 5900, 7900, 350, '1L 不锈钢', '保温保冷 · 便携提手', 0, 0],
    // 母婴玩具 +10
    ['乐高 城市系列 警察局 60315', '母婴玩具', 39900, 49900, 120, '668 粒', '动手拼搭 · 培养专注', 1, 1],
    ['帮宝适 一级帮 纸尿裤 L 号 68 片', '母婴玩具', 18900, 22900, 300, 'L 号 68 片', '超薄透气 · 干爽整夜', 0, 0],
    ['贝亲 宽口径 玻璃奶瓶 240ml', '母婴玩具', 8900, 10900, 400, '240ml', '耐热玻璃 · 防胀气', 0, 1],
    ['婴儿 手口 湿巾 80 抽×6 包', '母婴玩具', 5900, 7900, 600, '80 抽×6 包', '无酒精 · 温和清洁', 1, 0],
    ['可优比 婴儿 折叠 浴盆', '母婴玩具', 12900, 16900, 200, '折叠款 蓝色', '可折叠收纳 · 防滑底部', 0, 0],
    ['儿童 启蒙 绘本 全套 20 册', '母婴玩具', 9900, 12900, 350, '3-6 岁 20 册', '亲子共读 · 启蒙认知', 1, 1],
    ['强生 婴儿 洗发沐浴 二合一', '母婴玩具', 4900, 6900, 500, '500ml', '温和无泪配方', 0, 0],
    ['好孩子 婴儿 推车 轻便可折叠', '母婴玩具', 69900, 89900, 80, '轻便 可折叠', '一键收车 · 可登机', 1, 0],
    ['费雪 声光 益智 玩具 琴', '母婴玩具', 12900, 15900, 260, '琴键款', '声光互动 · 启蒙音乐', 0, 1],
    ['全棉时代 婴儿 口水巾 6 条装', '母婴玩具', 3900, 4900, 700, '6 条装 白色', '纯棉亲肤 · 吸水透气', 0, 0],
    // 家居家装 +10
    ['水星家纺 全棉 四件套 1.8m', '家居家装', 29900, 39900, 150, '1.8m 床 灰蓝', '全棉磨毛 · 亲肤保暖', 1, 1],
    ['懒人 豆袋 沙发 大号', '家居家装', 25900, 32900, 120, '大号 深灰', '高回弹填充 · 可拆洗', 0, 0],
    ['欧普 护眼 台灯 国 AA 级', '家居家装', 19900, 25900, 200, '国 AA 级 触控', '无频闪 · 三档调光', 1, 0],
    ['收纳 箱 大号 66L 三只装', '家居家装', 12900, 16900, 300, '66L×3 透明', '加厚材质 · 可叠放', 0, 0],
    ['苏泊尔 不粘 炒锅 30cm', '家居家装', 15900, 19900, 180, '30cm 不粘', '少油烟 · 燃气电磁通用', 0, 1],
    ['网易严选 天然 乳胶 枕 一对', '家居家装', 14900, 19900, 260, '一对 60×40cm', '天然乳胶 · 护颈回弹', 1, 0],
    ['简约 布艺 遮光 窗帘 2×2.7m', '家居家装', 9900, 12900, 400, '2×2.7m 米白', '高遮光 · 隔热降噪', 0, 0],
    ['小熊 声波 电动 牙刷', '家居家装', 9900, 13900, 350, '白色 便携', '五档模式 · IPX7 防水', 1, 0],
    ['实木 落地 衣帽架', '家居家装', 8900, 11900, 240, '实木 原色', '稳固承重 · 多层收纳', 0, 0],
    ['洁丽雅 纯棉 毛巾 三条装', '家居家装', 4900, 6900, 600, '三条装 混色', '柔软吸水 · 不易掉毛', 0, 1],
    // 汽车用品 +10
    ['70迈 4K 行车记录仪 前后双录', '汽车用品', 39900, 49900, 150, '4K 前后双录', '夜视清晰 · 停车监控', 1, 1],
    ['车载 香薰 出风口 三只装', '汽车用品', 4900, 6900, 500, '三种香型', '持久散香 · 净化异味', 0, 0],
    ['龟牌 洗车液 2L 带蜡', '汽车用品', 5900, 7900, 400, '2L 浓缩', '清洁上光 · 不伤漆面', 0, 0],
    ['汽车 后备箱 全包围 垫', '汽车用品', 19900, 25900, 120, '通用款 黑色', '防水耐磨 · 防滑设计', 1, 0],
    ['车载 磁吸 手机 支架', '汽车用品', 3990, 5990, 700, '磁吸 出风口', '强力吸附 · 单手取放', 0, 1],
    ['米其林 车载 充气泵 数显', '汽车用品', 19900, 24900, 200, '数显 便携', '预设胎压 · 自动停机', 0, 0],
    ['汽车 除尘 蜡拖 可伸缩', '汽车用品', 3900, 5900, 500, '可伸缩 蓝色', '静电吸尘 · 不伤车漆', 0, 0],
    ['车载 垃圾桶 带盖 可折叠', '汽车用品', 2990, 3990, 600, '带盖 黑色', '防水内胆 · 可折叠', 0, 0],
    ['铁将军 内置 胎压监测', '汽车用品', 29900, 35900, 180, '内置 四轮', '实时监测 · 太阳能充电', 1, 0],
    ['车窗 双层 遮阳挡 前挡', '汽车用品', 5900, 7900, 450, '前挡 双层', '隔热防晒 · 可折叠收纳', 0, 0],
  ];
  const catRows = all('SELECT id, name FROM categories');
  const catIdOf = Object.fromEntries(catRows.map((c) => [c.name, c.id]));
  for (const [name, cat, price, op, stock, spec, intro, isNew, isHot] of moreItems) {
    const cid = catIdOf[cat];
    if (!cid) continue;
    if (get('SELECT id FROM goods WHERE name = ?', name)) continue;
    const seed = 'g' + name.slice(0, 6) + price;
    run(
      `INSERT INTO goods (name, category_id, price, original_price, stock, spec, intro,
        cover, album, detail_images, ship_from, guarantee, params, freight, is_new, is_hot, sales, on_sale, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,datetime('now','localtime'))`,
      name, cid, price, op, stock, spec, intro,
      img(seed, 600, 600),
      JSON.stringify([img(seed + 'a', 600, 600), img(seed + 'b', 600, 600)]),
      JSON.stringify([img(seed + 'd', 750, 1000)]),
      '广东深圳', '正品保障 · 7 天无理由退换', `规格：${spec}　品牌：微商城精选`, 0, isNew, isHot,
      180 + (stock % 400),
    );
  }

  // 商品主图：若已生成 WebP（server/uploads/demo/goods/g<id>-*.webp），
  // 就把「种子图」指过去，保证图片和商品名一一对应。
  // 只在封面仍是种子图时才覆盖：后台手动上传过封面的商品不会被改回。
  const cardDir = path.join(DEMO_IMAGES_DIR, 'goods');
  const isSeedCover = (cover) =>
    !cover || cover.includes('picsum.photos') || cover.startsWith('/uploads/demo/');
  for (const g of all('SELECT id, cover FROM goods')) {
    if (!fs.existsSync(path.join(cardDir, 'g' + g.id + '-1.webp'))) continue;
    if (!isSeedCover(g.cover)) continue;
    const u = (s) => '/uploads/demo/goods/g' + g.id + '-' + s + '.webp';
    const has = (s) => fs.existsSync(path.join(cardDir, 'g' + g.id + '-' + s + '.webp'));
    // 按实际存在的文件组装相册，避免引用不存在的图导致 404
    const album = [2, 3].filter(has).map(String).map(u);
    if (!album.length) album.push(u(1));
    const detail = has('d') ? [u('d')] : [];
    run('UPDATE goods SET cover = ?, album = ?, detail_images = ? WHERE id = ?',
      u(1), JSON.stringify(album), JSON.stringify(detail), g.id);
  }

  // 轮播图
  const bannerCount = get('SELECT COUNT(*) AS c FROM banners').c;
  if (bannerCount === 0) {
    const goods = all('SELECT id, name FROM goods ORDER BY sales DESC LIMIT 4');
    goods.forEach((g, i) => {
      run('INSERT INTO banners (image, goods_id, title, sort) VALUES (?,?,?,?)',
        img('banner' + i, 750, 360), g.id, g.name.slice(0, 16), i);
    });
  }

  // 优惠券模板
  const couponTplCount = get('SELECT COUNT(*) AS c FROM coupon_templates').c;
  if (couponTplCount === 0) {
    run('INSERT INTO coupon_templates (title, amount, min_amount, total) VALUES (?,?,?,?)', '满 100 减 10', 1000, 10000, 500);
    run('INSERT INTO coupon_templates (title, amount, min_amount, total) VALUES (?,?,?,?)', '满 200 减 30', 3000, 20000, 500);
    run('INSERT INTO coupon_templates (title, amount, min_amount, total) VALUES (?,?,?,?)', '满 500 减 80', 8000, 50000, 300);
    run('INSERT INTO coupon_templates (title, amount, min_amount, total) VALUES (?,?,?,?)', '无门槛减 5', 500, 0, 1000);
  }

  // 前台演示用户 + 积分/红包种子数据
  const demoUser = get("SELECT id FROM users WHERE username = 'test'");
  if (!demoUser) {
    const hash = bcrypt.hashSync('123456', 10);
    const { lastId } = run('INSERT INTO users (username, password_hash, avatar, points) VALUES (?, ?, ?, ?)', 'test', hash, img('avatar', 200, 200), 0);
    const uid = Number(lastId);
    const now = new Date();
    for (let i = 1; i <= 5; i++) {
      const d = new Date(now.getTime() - i * 86400000).toLocaleString('zh-CN');
      run('INSERT INTO points (user_id, title, amount, created_at) VALUES (?,?,?,?)', uid, '签到得积分', 10 * i, d);
      run('INSERT INTO red_packets (user_id, title, amount, created_at) VALUES (?,?,?,?)', uid, '新人红包', 500 + i * 100, d);
    }
    // 默认收货地址（is_default 已由 SQL 字面量置 1，占位符只有 7 个）
    run('INSERT INTO addresses (user_id, name, phone, province, city, district, detail, is_default) VALUES (?,?,?,?,?,?,?,1)',
      uid, '演示用户', '13800000000', '广东省', '深圳市', '南山区', '科技园南区 88 号');
    // 购物车示例数据：让购物车页与 tabbar 角标有内容（合计 5 件）
    const demoGoods = all('SELECT id FROM goods ORDER BY id DESC LIMIT 3');
    [1, 2, 2].forEach((qty, i) => {
      if (demoGoods[i]) run('INSERT INTO cart_items (user_id, goods_id, quantity, checked) VALUES (?,?,?,1)', uid, demoGoods[i].id, qty);
    });
    // 已领优惠券示例：让「确认订单」页出现可用券、可验证抵扣
    const tpls = all('SELECT id FROM coupon_templates ORDER BY amount DESC LIMIT 2');
    tpls.forEach(t => run('INSERT INTO user_coupons (user_id, template_id, status) VALUES (?,?,0)', uid, t.id));
    // 生成一年订单用于后台图表
    seedYearOrders(uid);
  }

  // 演示用补充数据（评价 / 收藏 / 足迹 / 搜索历史 / 签到 / 第二个地址）
  // 按表分别判空，旧库重启服务时也会自动补齐，不影响已有数据
  const demo = get("SELECT id FROM users WHERE username = 'test'");
  if (demo) seedDemoExtras(demo.id);
}

// 让答辩演示时「评价 / 收藏 / 足迹 / 搜索历史 / 签到」都有内容可看
function seedDemoExtras(uid) {
  // 1) 商品评价：给「有成交订单」的每件商品各补一条（取买过它的订单），
  //    这样演示时点任何一个商品都能看到评价，不出现空块
  const reviewTexts = [
    '包装完好，物流很快，和描述一致，好评！',
    '用了几天，质量不错，价格也合适，推荐。',
    '第二次回购了，家里人都说好。',
    '性价比高，客服态度也好，五星好评。',
    '东西不错，就是发货稍微慢了一天。',
  ];
  all(`SELECT id FROM goods WHERE id IN (SELECT DISTINCT goods_id FROM order_items)
       ORDER BY id`).forEach((g, i) => {
    if (get('SELECT id FROM reviews WHERE goods_id = ?', g.id)) return;
    const o = get(`SELECT o.id FROM orders o JOIN order_items oi ON oi.order_id = o.id
      WHERE o.user_id = ? AND oi.goods_id = ? LIMIT 1`, uid, g.id);
    if (!o) return;
    run('INSERT INTO reviews (order_id, user_id, goods_id, rating, content) VALUES (?,?,?,?,?)',
      o.id, uid, g.id, i % 5 === 4 ? 4 : 5, reviewTexts[i % reviewTexts.length]);
  });

  // 2) 商品收藏
  if (get('SELECT COUNT(*) AS c FROM favorites').c === 0) {
    all('SELECT id FROM goods ORDER BY sales DESC LIMIT 3').forEach((g, i) => {
      run('INSERT OR IGNORE INTO favorites (user_id, goods_id) VALUES (?, ?)', uid, g.id);
    });
  }

  // 3) 浏览足迹（不足 5 条时按最新商品补齐）
  if (get('SELECT COUNT(*) AS c FROM footprints WHERE user_id = ?', uid).c < 5) {
    all('SELECT id FROM goods ORDER BY id DESC LIMIT 5').forEach((g) => {
      if (!get('SELECT id FROM footprints WHERE user_id = ? AND goods_id = ?', uid, g.id)) {
        run('INSERT INTO footprints (user_id, goods_id) VALUES (?, ?)', uid, g.id);
      }
    });
  }

  // 4) 搜索历史（热门词由历史聚合而来）
  if (get('SELECT COUNT(*) AS c FROM search_history').c === 0) {
    ['手机', '零食', '三体'].forEach((k) => {
      run('INSERT INTO search_history (user_id, keyword) VALUES (?, ?)', uid, k);
    });
  }

  // 5) 签到记录：只补昨天，方便演示「今天签到」
  if (get('SELECT COUNT(*) AS c FROM checkins').c === 0) {
    run("INSERT INTO checkins (user_id, points, created_at) VALUES (?, 10, datetime('now','localtime','-1 day'))", uid);
    run("INSERT INTO points (user_id, title, amount, created_at) VALUES (?, '签到得积分', 10, datetime('now','localtime','-1 day'))", uid);
    run('UPDATE users SET points = points + 10 WHERE id = ?', uid);
  }

  // 6) 第二个收货地址（非默认），便于演示地址切换
  if (get('SELECT COUNT(*) AS c FROM addresses WHERE user_id = ?', uid).c <= 1) {
    run('INSERT INTO addresses (user_id, name, phone, province, city, district, detail, is_default) VALUES (?,?,?,?,?,?,?,0)',
      uid, '演示用户', '13900000000', '上海市', '上海市', '浦东新区', '张江高科 66 号 A 座');
  }
}

// 演示账号
export const DEMO_ADMIN = { username: 'cjc', password: '123456' };
export const DEMO_USER = { username: 'test', password: '123456' };
