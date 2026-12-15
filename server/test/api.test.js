// 接口测试：使用 Node 内置 test runner。
// 启动临时 HTTP 服务，验证核心业务流程。
import test from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import express from 'express';
process.env.WEIMALL_DB = ':memory:';

const { initSchema, seed } = await import('../src/schema.js');
const { default: frontRoutes } = await import('../src/routes/front.js');
const { default: adminRoutes } = await import('../src/routes/admin.js');

// 初始化 schema 与种子数据
initSchema();
seed();

function makeApp() {
  const app = express();
  app.use(express.json());
  app.get('/api/health', (req, res) => res.json({ code: 0, message: 'ok', data: {} }));
  app.use('/api', frontRoutes);
  app.use('/api/admin', adminRoutes);
  return app;
}

let server;
let base;
test.before(async () => {
  server = makeApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

function req(method, url, body, token) {
  return new Promise((resolve, reject) => {
    const headers = {};
    if (body) headers['content-type'] = 'application/json';
    if (token) headers.authorization = `Bearer ${token}`;
    const r = http.request(base + url, { method, headers }, (resp) => {
      let buf = '';
      resp.on('data', (d) => (buf += d));
      resp.on('end', () => {
        try { resolve({ status: resp.statusCode, json: JSON.parse(buf || '{}') }); }
        catch (e) { reject(e); }
      });
    });
    r.on('error', reject);
    if (body) r.write(JSON.stringify(body));
    r.end();
  });
}

test('健康检查', async () => {
  const r = await req('GET', '/api/health');
  assert.strictEqual(r.json.code, 0);
});

test('前台注册与登录', async () => {
  const uname = 'testuser_' + Date.now();
  const reg = await req('POST', '/api/auth/register', { username: uname, password: '123456' });
  assert.strictEqual(reg.json.code, 0);
  assert.ok(reg.json.data.token);
  const login = await req('POST', '/api/auth/login', { username: uname, password: '123456' });
  assert.strictEqual(login.json.code, 0);
  assert.ok(login.json.data.token);
});

test('后台登录', async () => {
  const r = await req('POST', '/api/admin/login', { username: 'cjc', password: '123456' });
  assert.strictEqual(r.json.code, 0);
  assert.ok(r.json.data.token);
});

test('商品 CRUD 流程', async () => {
  const login = await req('POST', '/api/admin/login', { username: 'cjc', password: '123456' });
  const token = login.json.data.token;
  const cats = await req('GET', '/api/admin/categories', null, token);
  const catId = cats.json.data[0].id;
  const create = await req('POST', '/api/admin/goods', { name: '测试商品A', category_id: catId, price: 250, stock: 10, intro: '简介' }, token);
  assert.strictEqual(create.json.code, 0);
  const id = create.json.data.id;
  const list = await req('GET', '/api/goods?keyword=测试商品A');
  assert.ok(list.json.data.list.length >= 1);
  const del = await req('DELETE', `/api/admin/goods/${id}`, null, token);
  assert.strictEqual(del.json.code, 0);
});

test('购物车下单合计（2.00 + 6.90 + 26.80 = 35.70）', async () => {
  const uname = 'cartuser_' + Date.now();
  const reg = await req('POST', '/api/auth/register', { username: uname, password: '123456' });
  const token = reg.json.data.token;
  const login = await req('POST', '/api/admin/login', { username: 'cjc', password: '123456' });
  const atoken = login.json.data.token;
  const cats = await req('GET', '/api/admin/categories', null, atoken);
  const catId = cats.json.data[0].id;
  const prices = [200, 690, 2680];
  const ids = [];
  for (const p of prices) {
    const c = await req('POST', '/api/admin/goods', { name: '计价商品' + p, category_id: catId, price: p, stock: 100 }, atoken);
    ids.push(c.json.data.id);
  }
  for (const id of ids) {
    await req('POST', '/api/cart', { goods_id: id, quantity: 1 }, token);
  }
  const cart = await req('GET', '/api/cart', null, token);
  assert.strictEqual(cart.json.data.length, 3);
  const order = await req('POST', '/api/orders', {}, token);
  assert.strictEqual(order.json.code, 0);
  assert.strictEqual(order.json.data.total, 3570);
  assert.strictEqual(order.json.data.totalText, '35.70');
});

test('未登录访问受限接口返回 401', async () => {
  const r = await req('GET', '/api/cart');
  assert.strictEqual(r.json.code, 401);
});

test('订单生命周期：下单扣库存 → 取消回补库存', async () => {
  const uname = 'lifeuser_' + Date.now();
  const reg = await req('POST', '/api/auth/register', { username: uname, password: '123456' });
  const token = reg.json.data.token;
  const alogin = await req('POST', '/api/admin/login', { username: 'cjc', password: '123456' });
  const atoken = alogin.json.data.token;
  const cats = await req('GET', '/api/admin/categories', null, atoken);
  const catId = cats.json.data[0].id;
  // 创建库存为 7 的商品
  const created = await req('POST', '/api/admin/goods', { name: '库存回补测试品', category_id: catId, price: 1000, stock: 7 }, atoken);
  const gid = created.json.data.id;
  // 加入购物车 2 件并下单
  await req('POST', '/api/cart', { goods_id: gid, quantity: 2 }, token);
  const order = await req('POST', '/api/orders', {}, token);
  assert.strictEqual(order.json.code, 0);
  const oid = order.json.data.id;
  // 下单后库存 = 5
  const afterOrder = await req('GET', `/api/goods/${gid}`);
  assert.strictEqual(afterOrder.json.data.stock, 5);
  // 取消订单 → 库存回补到 7
  const cancel = await req('POST', `/api/orders/${oid}/cancel`, null, token);
  assert.strictEqual(cancel.json.code, 0);
  const afterCancel = await req('GET', `/api/goods/${gid}`);
  assert.strictEqual(afterCancel.json.data.stock, 7);
  // 订单状态为已取消
  const detail = await req('GET', `/api/orders/${oid}`, null, token);
  assert.strictEqual(detail.json.data.status, 'canceled');
});

test('优惠券领取：模板返回 claimed/remaining 且可领取一次', async () => {
  const uname = 'couponuser_' + Date.now();
  const reg = await req('POST', '/api/auth/register', { username: uname, password: '123456' });
  const token = reg.json.data.token;
  const templates = await req('GET', '/api/coupons/templates', null, token);
  assert.ok(templates.json.data.length >= 1);
  const t = templates.json.data[0];
  assert.strictEqual(typeof t.claimed, 'boolean');
  assert.strictEqual(typeof t.remaining, 'number');
  assert.ok(t.remaining > 0);
  // 领取
  const claim = await req('POST', '/api/coupons/claim', { template_id: t.id }, token);
  assert.strictEqual(claim.json.code, 0);
  // 重复领取被拒
  const again = await req('POST', '/api/coupons/claim', { template_id: t.id }, token);
  assert.notStrictEqual(again.json.code, 0);
  // 领取后 claimed 变为 true
  const after = await req('GET', '/api/coupons/templates', null, token);
  const found = after.json.data.find((x) => x.id === t.id);
  assert.strictEqual(found.claimed, true);
});

test('每日签到：首次 +10 积分，同日重复被拒', async () => {
  const uname = 'checkinuser_' + Date.now();
  const reg = await req('POST', '/api/auth/register', { username: uname, password: '123456' });
  const token = reg.json.data.token;
  const first = await req('POST', '/api/checkin', {}, token);
  assert.strictEqual(first.json.code, 0);
  assert.strictEqual(first.json.data.points, 10);
  const profile = await req('GET', '/api/me/profile', null, token);
  assert.strictEqual(profile.json.data.points, 10);
  const again = await req('POST', '/api/checkin', {}, token);
  assert.notStrictEqual(again.json.code, 0);
});

test('商品评价展示：下单完成后评价，详情页 reviews 聚合更新', async () => {
  const uname = 'reviewuser_' + Date.now();
  const reg = await req('POST', '/api/auth/register', { username: uname, password: '123456' });
  const token = reg.json.data.token;
  const alogin = await req('POST', '/api/admin/login', { username: 'cjc', password: '123456' });
  const atoken = alogin.json.data.token;
  const cats = await req('GET', '/api/admin/categories', null, atoken);
  const catId = cats.json.data[0].id;
  const created = await req('POST', '/api/admin/goods', { name: '评价测试品', category_id: catId, price: 2000, stock: 5 }, atoken);
  const gid = created.json.data.id;
  // 下单 → 支付 → 发货 → 收货 → 评价
  await req('POST', '/api/cart', { goods_id: gid, quantity: 1 }, token);
  const order = await req('POST', '/api/orders', {}, token);
  const oid = order.json.data.id;
  await req('POST', `/api/orders/${oid}/pay`, null, token);
  const alist = await req('GET', '/api/admin/orders?status=paid', null, atoken);
  assert.strictEqual(alist.json.code, 0);
  await req('POST', `/api/admin/orders/${oid}/ship`, null, atoken);
  await req('POST', `/api/orders/${oid}/receive`, null, token);
  const invalid = await req('POST', `/api/orders/${oid}/review`, { rating: 6 }, token);
  assert.notEqual(invalid.json.code, 0);
  await req('POST', `/api/orders/${oid}/review`, { rating: 5, content: '很好用' }, token);
  // 详情页 reviews 返回评价
  const reviews = await req('GET', `/api/goods/${gid}/reviews`);
  assert.strictEqual(reviews.json.code, 0);
  assert.strictEqual(reviews.json.data.count, 1);
  assert.strictEqual(reviews.json.data.avg, 5);
  assert.strictEqual(reviews.json.data.list[0].content, '很好用');
  assert.deepEqual(Object.keys(reviews.json.data.list[0]).sort(), ['content', 'created_at', 'id', 'rating']);
});

test('立即购买保留购物车，拒绝非法数量与重复行，取消后库存销量还原', async () => {
  const login = await req('POST', '/api/auth/register', { username: 'quickbuyer', password: '123456' });
  const token = login.json.data.token;
  const goods = async () => (await req('GET', '/api/goods/1')).json.data;
  const before = await goods();
  const item = { goods_id: 1, quantity: 2 };
  const buy = items => req('POST', '/api/orders', { items }, token);
  for (const quantity of [-1, 0, 1.5]) {
    const bad = { ...item, quantity };
    assert.notEqual((await buy([bad])).json.code, 0);
    assert.notEqual((await req('POST', '/api/cart', bad, token)).json.code, 0);
  }
  assert.notEqual((await buy([item, item])).json.code, 0);
  await req('POST', '/api/cart', item, token);
  const order = await buy([item]);
  assert.equal(order.json.code, 0);
  assert.equal((await req('GET', '/api/cart', null, token)).json.data[0].quantity, 2);
  assert.equal((await goods()).stock, before.stock - 2);
  const cancel = () => req('POST', `/api/orders/${order.json.data.id}/cancel`, {}, token);
  assert.equal((await cancel()).json.code, 0);
  assert.notEqual((await cancel()).json.code, 0);
  assert.equal((await goods()).stock, before.stock);
  assert.equal((await goods()).sales, before.sales);
});

test('共享账号及旧凭证停用，访客可浏览商品', async () => {
  const { sign } = await import('../src/middleware.js');
  const { get } = await import('../src/db.js');
  const { id } = get("SELECT id FROM users WHERE username = 'test'");
  const legacy = sign({ id, username: 'test', type: 'user' });
  assert.notEqual((await req('POST', '/api/auth/login', { username: 'test', password: '123456' })).json.code, 0);
  assert.equal((await req('GET', '/api/orders', null, legacy)).status, 401);
  assert.equal((await req('GET', '/api/addresses')).status, 401);
  assert.equal((await req('GET', '/api/goods/1')).json.code, 0);
});

test('个人地址、购物车、订单与搜索记录隔离', async () => {
  const register = async username => (await req('POST', '/api/auth/register', { username, password: 'private123' })).json.data.token;
  const a = await register('privacyA');
  const b = await register('privacyB');
  const post = async (url, data) => {
    const result = await req('POST', '/api/' + url, data, a);
    assert.equal(result.json.code, 0);
    return result.json.data;
  };
  const address = await post('addresses', { name: '测试', phone: '13800000000', detail: '测试地址' });
  const item = { goods_id: 1, quantity: 1 };
  await post('cart', item);
  const order = await post('orders', { items: [item], address_id: address.id });
  await post('search/history', { keyword: '单人搜索词' });
  for (const path of ['orders', 'addresses', 'cart', 'search/history']) {
    assert.deepEqual((await req('GET', '/api/' + path, null, b)).json.data, []);
  }
  assert.equal((await req('GET', '/api/orders/' + order.id, null, b)).status, 404);
  assert.ok(!(await req('GET', '/api/search/hot')).json.data.includes('单人搜索词'));
});

test('改密验证原密码，两个设备旧会话同时失效，新密码可用', async () => {
  const username = 'changeuser';
  const password = 'old12345';
  const newPassword = 'new12345';
  const login = password => req('POST', '/api/auth/login', { username, password });
  const a = (await req('POST', '/api/auth/register', { username, password })).json.data.token;
  const b = (await login(password)).json.data.token;
  const change = currentPassword => req('PUT', '/api/me/password', { currentPassword, newPassword }, a);
  assert.notEqual((await change('wrong')).json.code, 0);
  assert.equal((await change(password)).json.code, 0);
  for (const token of [a, b]) assert.equal((await req('GET', '/api/me/profile', null, token)).status, 401);
  assert.notEqual((await login(password)).json.code, 0);
  const fresh = (await login(newPassword)).json.data.token;
  assert.equal((await req('GET', '/api/me/profile', null, fresh)).json.data.username, username);
});

test('后台改密失败不更改用户名，成功后旧会话失效', async () => {
  const login = password => req('POST', '/api/admin/login', { username: 'cjc', password });
  const token = (await login('123456')).json.data.token;
  const password = 'admin-changed-123';
  const profile = () => req('GET', '/api/admin/profile', null, token);
  const bad = await req('PUT', '/api/admin/profile', { username: 'changed', password, currentPassword: 'wrong' }, token);
  assert.notEqual(bad.json.code, 0);
  assert.equal((await profile()).json.data.username, 'cjc');
  assert.equal((await req('PUT', '/api/admin/profile', { password, currentPassword: '123456' }, token)).json.code, 0);
  assert.equal((await profile()).status, 401);
  assert.equal((await login(password)).json.code, 0);
});

test('下单重试只创建一单，超时返券和回补库存只执行一次', async () => {
  const { get, run } = await import('../src/db.js');
  const { expireOrders, paymentWindow } = await import('../src/orderLifecycle.js');
  const { token, user } = (await req('POST', '/api/auth/register', { username: 'expiryBuyer', password: 'test1234' })).json.data;
  const template = get('SELECT id FROM coupon_templates ORDER BY min_amount LIMIT 1');
  const coupon = run('INSERT INTO user_coupons(user_id,template_id) VALUES (?,?)', user.id, template.id).lastId;
  const couponStatus = () => get('SELECT status FROM user_coupons WHERE id=?', coupon).status;
  const goods = () => get('SELECT stock,sales FROM goods WHERE id=1');
  const before = goods();
  const data = { request_id: 'repeat-001', coupon_id: coupon, items: [{ goods_id: 1, quantity: 1 }] };
  const buy = body => req('POST', '/api/orders', body, token);
  const start = Date.now();
  const [first, second] = await Promise.all([buy(data), buy(data)]);
  assert.equal(first.json.code, 0);
  assert.deepEqual(first.json.data, second.json.data);
  const { id, expires_at } = first.json.data;
  assert.ok(expires_at >= start + paymentWindow && expires_at <= Date.now() + paymentWindow);
  assert.equal(goods().stock, before.stock - 1);
  assert.equal(couponStatus(), 1);
  assert.notEqual((await buy({ ...data, coupon_id: null })).json.code, 0);
  const path = '/api/orders/' + id;
  assert.ok((await req('GET', path, null, token)).json.data.remaining_ms > 0);
  run('UPDATE orders SET expires_at=? WHERE id=?', Date.now() - 1, id);
  const late = await req('POST', path + '/pay', {}, token);
  assert.match(late.json.message, /超时/);
  expireOrders();
  assert.notEqual((await req('POST', path + '/cancel', {}, token)).json.code, 0);
  const closed = (await req('GET', path, null, token)).json.data;
  assert.equal(closed.status, 'canceled');
  assert.equal(closed.cancel_reason, 'timeout');
  assert.deepEqual(goods(), before);
  assert.equal(couponStatus(), 0);
  assert.equal((await buy(data)).json.data.id, id);
  assert.equal(couponStatus(), 0);
});

test('购物车提交重试、已支付订单和无期限的旧订单', async () => {
  const { run, get } = await import('../src/db.js');
  const { expireOrders } = await import('../src/orderLifecycle.js');
  const token = (await req('POST', '/api/auth/register', { username: 'cartRetry', password: 'test1234' })).json.data.token;
  const post = async (path, data) => (await req('POST', '/api/' + path, data, token)).json;
  const item = { goods_id: 1, quantity: 1 };
  await post('cart', item);
  const body = { request_id: 'repeat-001' };
  const order = (await post('orders', body)).data;
  assert.equal((await post('orders', body)).data.id, order.id);
  assert.equal((await post('orders/' + order.id + '/pay', {})).code, 0);
  run('UPDATE orders SET expires_at=1 WHERE id=?', order.id);
  const legacy = (await post('orders', { items: [item] })).data;
  run('UPDATE orders SET expires_at=NULL WHERE id=?', legacy.id);
  expireOrders();
  assert.equal(get('SELECT status FROM orders WHERE id=?', order.id).status, 'paid');
  assert.equal(get('SELECT status FROM orders WHERE id=?', legacy.id).status, 'pending');
  run('UPDATE orders SET expires_at=1 WHERE id=?', legacy.id);
  expireOrders();
  assert.equal(get('SELECT status FROM orders WHERE id=?', legacy.id).status, 'canceled');
});

test('确认页与购物车不一致时不扣库存，用户重新确认后可提交', async () => {
  const { get } = await import('../src/db.js');
  const token = (await req('POST', '/api/auth/register', { username: 'snapshotBuyer', password: 'test1234' })).json.data.token;
  const before = get('SELECT stock, price FROM goods WHERE id=1');
  await req('POST', '/api/cart', { goods_id: 1, quantity: 2 }, token);
  const submit = (quantity, price) => req('POST', '/api/orders', {
    request_id: 'checkout-snapshot', expected_items: [{ goods_id: 1, quantity, price }]
  }, token);
  assert.notEqual((await submit(1, before.price)).json.code, 0);
  assert.notEqual((await submit(2, before.price + 1)).json.code, 0);
  assert.equal(get('SELECT stock FROM goods WHERE id=1').stock, before.stock);
  assert.equal((await submit(2, before.price)).json.code, 0);
  assert.equal(get('SELECT stock FROM goods WHERE id=1').stock, before.stock - 2);
});

test('整单退款：权限、优惠后金额、驳回重申、重复审核、返券与统计', async () => {
  const { get, run } = await import('../src/db.js');
  const { sign } = await import('../src/middleware.js');
  const admin = sign({ ...get('SELECT id, session_version AS version FROM admins LIMIT 1'), type: 'admin' });
  const register = async username => (await req('POST', '/api/auth/register', { username, password: 'test1234' })).json.data;
  const { token, user } = await register('buyerRefund');
  const other = await register('anotherBuyer');
  const post = async (path, data, actor = token) => (await req('POST', '/api/' + path, data, actor)).json;
  const goods = () => get('SELECT stock, sales, price FROM goods WHERE id=1');
  const before = goods();
  const template = get('SELECT * FROM coupon_templates WHERE amount>0 ORDER BY min_amount LIMIT 1');
  const coupon = run('INSERT INTO user_coupons(user_id,template_id) VALUES (?,?)', user.id, template.id).lastId;
  const order = (await post('orders', { items: [{ goods_id: 1, quantity: 1 }], coupon_id: coupon })).data;
  const path = 'orders/' + order.id;
  const apply = actor => post(path + '/refund', { reason: '拍错商品', amount: 1 }, actor);
  assert.notEqual((await apply()).code, 0);
  await post(path + '/pay', {});
  assert.notEqual((await apply(other.token)).code, 0);
  const first = (await apply()).data;
  assert.equal(first.amount, before.price - template.amount);
  assert.notEqual((await apply()).code, 0);
  assert.notEqual((await post('admin/' + path + '/ship', {}, admin)).code, 0);
  const decision = (id, body, actor = admin) => post('admin/refunds/' + id + '/decision', body, actor);
  assert.notEqual((await decision(first.id, { action: 'approve' }, token)).code, 0);
  assert.notEqual((await decision(first.id, { action: 'reject' })).code, 0);
  assert.equal((await decision(first.id, { action: 'reject', reply: '请补充说明' })).code, 0);
  const records = (await req('GET', '/api/orders?status=refunds', null, token)).json.data;
  assert.equal(records[0].status, 'paid');
  assert.equal(records[0].refund.reply, '请补充说明');
  const second = (await apply()).data;
  const detail = (await req('GET', '/api/' + path, null, token)).json.data;
  assert.equal(detail.previous_refunds[0].reply, '请补充说明');
  assert.equal(detail.refund.id, second.id);
  assert.notEqual((await decision(first.id, { action: 'approve' })).code, 0);
  const approve = () => decision(second.id, { action: 'approve' });
  const results = await Promise.all([approve(), approve()]);
  assert.equal(results.filter(r => r.code === 0).length, 1);
  assert.deepEqual(goods(), before);
  assert.equal(get('SELECT status FROM user_coupons WHERE id=?', coupon).status, 0);
  const stats = (await req('GET', '/api/admin/orders', null, admin)).json.data.refunds;
  assert.equal(stats.amount, second.amount);
  assert.equal(stats.approved, 1);
  assert.equal(stats.pending, 0);
  assert.notEqual((await apply()).code, 0);
});

test('已发货退款必须收回，受损商品不回库，可售商品回库', async () => {
  const { get } = await import('../src/db.js');
  const { sign } = await import('../src/middleware.js');
  const admin = sign({ ...get('SELECT id, session_version AS version FROM admins LIMIT 1'), type: 'admin' });
  const token = (await req('POST', '/api/auth/register', { username: 'returnbuyer', password: 'test1234' })).json.data.token;
  const post = async (path, data, actor = token) => (await req('POST', '/api/' + path, data, actor)).json;
  const goods = () => get('SELECT stock, sales FROM goods WHERE id=1');
  for (const restock of [false, true]) {
    const before = goods();
    const order = (await post('orders', { items: [{ goods_id: 1, quantity: 1 }] })).data;
    const path = 'orders/' + order.id;
    await post(path + '/pay', {});
    await post('admin/' + path + '/ship', {}, admin);
    if (restock) await post(path + '/receive', {});
    const refund = (await post(path + '/refund', { reason: '商品质量问题' })).data;
    const decide = data => post('admin/refunds/' + refund.id + '/decision', { action: 'approve', ...data }, admin);
    assert.notEqual((await decide({})).code, 0);
    assert.equal((await decide({ returned: true, restock })).code, 0);
    assert.equal(goods().stock, before.stock - (restock ? 0 : 1));
    assert.equal(goods().sales, before.sales);
  }
});

test('多规格独立计价与库存：混合购物车、取消、退款、历史快照', async () => {
  const { get } = await import('../src/db.js');
  const { sign } = await import('../src/middleware.js');
  const admin = sign({ ...get('SELECT id,session_version AS version FROM admins LIMIT 1'), type: 'admin' });
  const token = (await req('POST', '/api/auth/register', {username:'skuBuyer',password:'test1234'})).json.data.token;
  const call = async (method, path, data) => (await req(method, '/api/' + path, data, path.startsWith('admin/') ? admin : token)).json;
  const post = (path, data) => call('POST', path, data);
  const read = async path => (await call('GET', path)).data;
  const body = {name:'规格联调商品',category_id:1,spec:'白色',price:1099,stock:4,detail_images:['/demo.webp'],
    variants:[{name:'蓝色',price:2399,stock:2},{name:'绿色',price:2899,stock:0}]};
  const id = (await post('admin/goods',body)).data.id;
  const goods = () => read('goods/'+id);
  const [blue,green] = (await goods()).variants;
  const listing = async () => (await read('goods?sort=price_asc&keyword='+encodeURIComponent('规格联调'))).list[0];
  assert.equal((await listing()).stock,6);
  assert.equal((await listing()).price,1099);
  assert.ok((await read('home')).newGoods);
  const base = {goods_id:id,quantity:1};
  const two = {...base,variant_id:blue.id,quantity:2};
  assert.notEqual((await post('cart',{...two,goods_id:1})).code,0);
  assert.notEqual((await post('orders',{items:[{...base,variant_id:green.id}]})).code,0);
  assert.equal((await post('cart',base)).code,0);
  assert.equal((await post('cart',two)).code,0);
  assert.notEqual((await post('cart',two)).code,0);
  const rows = await read('cart');
  assert.equal(rows.length,2);
  const order = (await post('orders',{expected_items:rows})).data;
  assert.equal(order.total,5897);
  assert.notEqual((await call('PUT','admin/goods/'+id,{stock:4,inventory_snapshot:[4,[blue.id,2],[green.id,0]]})).code,0);
  assert.equal((await goods()).stock,3);
  assert.equal((await goods()).variants[0].stock,0);
  assert.equal((await post('orders/'+order.id+'/cancel',{})).code,0);
  assert.equal((await goods()).stock,4);
  assert.equal((await goods()).variants[0].stock,2);
  const immediate = (await post('orders',{items:[two]})).data;
  assert.equal(immediate.total,4798);
  await post('orders/'+immediate.id+'/pay',{});
  const refund = (await post('orders/'+immediate.id+'/refund',{reason:'拍错商品'})).data;
  assert.equal((await post('admin/refunds/'+refund.id+'/decision',{action:'approve'})).code,0);
  assert.equal((await goods()).variants[0].stock,2);
  assert.equal((await goods()).stock,4);
  const updated = await call('PUT','admin/goods/'+id,{variants:[{...blue,price:3000,name:'海蓝色'},green]});
  assert.equal(updated.code,0);
  assert.equal((await goods()).detail_images[0],'/demo.webp');
  const old = (await read('orders/'+immediate.id)).items[0];
  assert.equal(old.spec,'蓝色');
  assert.equal(old.price,2399);
  assert.notEqual((await post('orders',{items:[two], expected_items:[{...two,price:2399}]})).code,0);
  assert.notEqual((await call('PUT','admin/goods/'+id,{variants:[blue,{...green,name:'蓝色'}]})).code,0);
  await call('PUT','admin/goods/'+id,{stock:0});
  assert.equal((await listing()).price,3000);
  const suggest = () => read('search/suggest?keyword='+encodeURIComponent('规格联调'));
  assert.equal((await suggest())[0].id,id);
  await call('PUT','admin/goods/'+id+'/onsale',{on_sale:false});
  assert.deepEqual(await suggest(),[]);
});

async function reportAdmin() {
  const { get } = await import('../src/db.js');
  const { sign } = await import('../src/middleware.js');
  return sign({ ...get('SELECT id,session_version AS version FROM admins LIMIT 1'), type: 'admin' });
}

test('经营分析：时段边界、订单状态、最低库存、按实际售出件数统计', async () => {
  const { run, get } = await import('../src/db.js');
  const admin = await reportAdmin();
  const read = async (days, threshold=2) => (await req('GET', '/api/admin/operations?days='+days+'&threshold='+threshold, null, admin)).json.data;
  assert.equal((await req('GET','/api/admin/operations')).status,401);
  assert.notEqual((await req('GET','/api/admin/operations?days=3',null,admin)).json.code,0);
  const uid = get('SELECT id FROM users LIMIT 1').id;
  const add = async name => (await req('POST','/api/admin/goods',{ name, category_id:1, price:100, stock:8,
    variants:[{name:'小号',price:100,stock:2},{name:'大号',price:150,stock:0}] },admin)).json.data.id;
  const id = await add('经营分析商品');
  const slow = await add('零销量测试');
  const before = await Promise.all([read(1),read(7),read(30)]);
  for (const [index, [status, offset]] of [['paid',0],['aftersale',6],['done',7],['shipping',29],
    ['comment',30],['canceled',0],['refunded',0],['pending',0]].entries()) {
    const order = run("INSERT INTO orders(order_no,user_id,status,total,discount,created_at) VALUES(?,?,?,?,?,datetime('now','localtime','start of day',?))",
      'OPS'+index,uid,status,5000,100,'-'+offset+' days').lastId;
    run('INSERT INTO order_items(order_id,goods_id,price,quantity) VALUES(?,?,100,50)',order,id);
  }
  for(const [i, days] of [1,7,30].entries()){
    const result = await read(days);
    const count = [1,2,4][i];
    assert.equal(result.orders-before[i].orders,count);
    assert.equal(result.amount-before[i].amount,4900*count);
    assert.equal(result.units-before[i].units,50*count);
    assert.equal(result.top.find(p => p.id===id).units,50*count);
    assert.ok(result.slow.some(p=>p.id===slow));
    assert.ok(!result.slow.some(p=>p.id===id));
    assert.equal(result.series.length,days===1 ? Number(result.now.slice(11,13))+1 : days);
    assert.deepEqual(result.alerts.filter(p=>p.id===id).map(p=>p.stock),[0,2]);
    const orders = await req('GET','/api/admin/orders?status=completed&start='+result.start+'&end='+result.now.slice(0,10),null,admin);
    assert.equal(orders.json.data.total,result.orders);
  }
  assert.deepEqual((await read(7,0)).alerts.filter(p=>p.id===id).map(p=>p.stock),[0]);
  run('UPDATE goods SET on_sale=0 WHERE id=?',slow);
  const after = await read(7);
  assert.ok(!after.alerts.some(p=>p.id===slow) && !after.slow.some(p=>p.id===slow));
});

test('订单导出与筛选一致，跨分页、日期金额边界和 CSV 文本转义', async () => {
  const { run } = await import('../src/db.js');
  const admin = await reportAdmin();
  const uid = run('INSERT INTO users(username,password_hash) VALUES(?,?)','=报表,"测试"','unused').lastId;
  for (const [i,time] of ['2025-03-01 00:00:00','2025-03-01 23:59:59','2025-03-02 00:00:00','2025-03-01 10:00:00'].entries()) {
    run('INSERT INTO orders(order_no,user_id,status,total,discount,created_at) VALUES(?,?,?,?,?,?)',
      'CSV'+i, uid, 'paid', i===3 ? 201 : 200, 50, time);
  }
  const suffix = '?keyword=CSV&status=paid&start=2025-03-01&end=2025-03-01&min=150&max=150&pageSize=1';
  const result = (await req('GET','/api/admin/orders'+suffix,null,admin)).json.data;
  assert.equal(result.total,2);
  assert.equal(result.list.length,1);
  const response = await fetch(base+'/api/admin/orders/export'+suffix,{headers:{authorization:'Bearer '+admin}});
  const lines = (await response.text()).split('\r\n');
  assert.equal(lines.length,3);
  assert.ok(lines[1].includes('CSV1') && lines[2].includes('CSV0'));
  assert.ok(lines[1].includes("'=报表," + '""测试""'));
  for(const q of ['?min=99&max=1','?start=2025-02-30','?min=1.1','?start=2025-03-02&end=2025-03-01'])
    assert.equal((await req('GET','/api/admin/orders'+q,null,admin)).status,400);
});

test('营销：首单资格、活动择优、券门槛、变价复核、返券和成交统计', async () => {
  const { get, run } = await import('../src/db.js');
  const admin = await reportAdmin();
  const token = (await req('POST','/api/auth/register',{username:'campaignBuyer',password:'test1234'})).json.data.token;
  const api = async (path, body, method='POST') =>
    (await req(method,'/api/'+path,body,path.startsWith('admin/')?admin:token)).json;
  const campaign = async (kind,value,minimum=0) => {
    const r = await api('admin/marketing',{kind,title:kind,value,minimum,total:1,starts:Date.now()-60000,ends:Date.now()+3600000});
    assert.equal(r.code,0);
    return r.data.id;
  };
  assert.equal((await req('GET','/api/admin/marketing',null,token)).status,401);
  const id = (await api('admin/goods',{name:'活动测试',category_id:1,price:10001,stock:8})).data.id;
  const items = [{goods_id:id,quantity:1}];
  const quote = async () => (await api('orders/quote',{items})).data.plans;
  const percent = await campaign('percent',10);
  const full = await campaign('full',1500,10000);
  const newcomer = await campaign('new',2000);
  const tpl = await campaign('coupon',2500,9000);
  const claims = await Promise.all([1,2].map(()=>api('coupons/claim',{template_id:tpl})));
  assert.equal(claims.filter(x=>x.code===0).length,1);
  const other = (await req('POST','/api/auth/register',{username:'otherCampaign',password:'test1234'})).json.data.token;
  assert.notEqual((await req('POST','/api/coupons/claim',{template_id:tpl},other)).json.code,0);
  await api('admin/marketing/coupon/'+tpl,{enabled:false},'PUT');
  assert.ok(!(await api('coupons/templates',null,'GET')).data.some(c=>c.id===tpl));
  const plans = await quote();
  assert.equal(plans[0].promotion.id,percent);
  assert.equal(plans[0].payable,6501);
  assert.equal(plans[1].promotion.id,newcomer);
  assert.equal(plans[1].payable,8001);
  const data = {items,coupon_id:plans[0].coupon.id,expected_payable:6501,expected_promotion:percent,request_id:'marketing-001'};
  await api('admin/marketing/campaign/'+percent,{enabled:false},'PUT');
  assert.notEqual((await api('orders',data)).code,0);
  assert.equal(get('SELECT stock FROM goods WHERE id=?',id).stock,8);
  await api('admin/marketing/campaign/'+percent,{enabled:true},'PUT');
  const order = (await api('orders',data)).data;
  assert.equal(order.discount,3500);
  assert.equal((await api('orders',data)).data.id,order.id);
  assert.equal((await quote())[0].promotion.id,full);
  await api('orders/'+order.id+'/cancel',{});
  assert.equal((await quote())[1].promotion.id,newcomer);
  const second = (await api('orders',{...data,request_id:'marketing-002'})).data;
  await api('orders/'+second.id+'/pay',{});
  const report = async () => (await api('admin/marketing',null,'GET')).data.campaigns.find(p=>p.id===percent);
  assert.equal((await report()).orders,1);
  assert.equal((await report()).revenue,6501);
  assert.equal((await report()).savings,1000);
  const refund = (await api('orders/'+second.id+'/refund',{reason:'拍错商品'})).data;
  assert.equal(refund.amount,6501);
  await api('admin/refunds/'+refund.id+'/decision',{action:'approve'});
  assert.equal((await report()).orders,0);
  assert.equal((await quote())[0].coupon.id,data.coupon_id);
  assert.equal((await quote())[1].promotion.id,full);
  run('UPDATE promotions SET ends=? WHERE id=?',Date.now()-1,percent);
  assert.notEqual((await api('orders',{...data,request_id:'marketing-003'})).code,0);
  assert.equal((await quote())[0].payable,7501);
  assert.equal((await api('orders/'+second.id,null,'GET')).data.promotion.id,percent);
});

test('营销：预约活动不提前生效，拒绝非法金额、折扣和时段', async () => {
  const admin = await reportAdmin();
  const valid = {kind:'percent',title:'预约优惠',minimum:0,value:20,starts:Date.now()+3600000,ends:Date.now()+7200000};
  const create = async data => (await req('POST','/api/admin/marketing',{...valid,...data},admin)).json;
  for (const data of [{value:100},{value:-1},{value:1.5},{ends:valid.starts},{minimum:-1},{kind:'coupon',total:0}])
    assert.notEqual((await create(data)).code,0);
  const scheduled = (await create({})).data.id;
  const active = (await req('GET','/api/promotions')).json.data.campaigns;
  assert.ok(!active.some(c=>c.id===scheduled));
});

test('活动抵扣全额时保留优惠券，服务端拒绝无效用券', async () => {
  const admin = await reportAdmin();
  const { get } = await import('../src/db.js');
  const {token,user} = (await req('POST','/api/auth/register',{username:'noWaste',password:'test1234'})).json.data;
  const template_id = get('SELECT id FROM coupon_templates WHERE enabled=1 AND min_amount=0 LIMIT 1').id;
  assert.equal((await req('POST','/api/coupons/claim',{template_id},token)).json.code,0);
  const coupon_id = get('SELECT id FROM user_coupons WHERE user_id=?',user.id).id;
  const active = await req('POST','/api/admin/marketing',{kind:'full',title:'免单测试',minimum:1,value:9999999,
    starts:Date.now()-1000,ends:Date.now()+60000},admin);
  assert.equal(active.json.code,0);
  const items = [{goods_id:1,quantity:1}];
  const quote = (await req('POST','/api/orders/quote',{items},token)).json.data;
  assert.equal(quote.plans.length,1);
  assert.equal(quote.plans[0].payable,0);
  assert.notEqual((await req('POST','/api/orders',{items,coupon_id},token)).json.code,0);
  assert.equal(get('SELECT status FROM user_coupons WHERE id=?',coupon_id).status,0);
});

test('下架后详情及首页广告均不可达，重新上架恢复详情', async () => {
  const {run,get} = await import('../src/db.js');
  const {id} = get('SELECT id FROM goods WHERE on_sale=1 LIMIT 1');
  const url = '/api/goods/' + id;
  const {lastId} = run("INSERT INTO banners(image,goods_id) VALUES('/uploads/demo/test.jpg',?)",id);
  try {
    run('UPDATE goods SET on_sale=0 WHERE id=?',id);
    const res = await req('GET',url);
    assert.equal(res.status,404);
    assert.equal(res.json.message,'商品不存在或已下架');
    assert.ok(!(await req('GET','/api/home')).json.data.banners.some(b=>b.id===lastId));
  } finally {
    run('UPDATE goods SET on_sale=1 WHERE id=?',id);
    run('DELETE FROM banners WHERE id=?',lastId);
  }
  assert.equal((await req('GET',url)).status,200);
});

test('首页发布权限、专题时段、顺序、下架过滤和链接限制', async ()=>{
  const {visibleTopics}=await import('../src/storefront.js');
  const {get,run}=await import('../src/db.js');
  const url='/api/admin/storefront';
  assert.equal((await req('GET',url)).status,401);
  const token=(await req('POST','/api/admin/login',{username:'cjc',password:'admin-changed-123'})).json.data.token;
  const config=(await req('GET',url,null,token)).json.data;
  const topic={title:'当季精选',enabled:true,ids:[2,1],start:10,end:100};
  assert.deepEqual([9,10,99,100].map(n=>visibleTopics([topic],n).length),[0,1,1,0]);
  const save=t=>req('PUT',url,{...config,topics:[t]},token);
  for(const patch of [{ids:[1,1]},{ids:[9999999]},{start:101},{title:''}]){
    assert.notEqual((await save({...topic,...patch})).json.code,0);
  }
  assert.equal((await save({...topic,end:null})).json.code,0);
  const ids=async()=> (await req('GET','/api/home')).json.data.layout.topics[0].goods.map(g=>g.id);
  assert.deepEqual(await ids(),[2,1]);
  try{
    run('UPDATE goods SET on_sale=0 WHERE id=2');
    assert.deepEqual(await ids(),[1]);
  }finally{
    run('UPDATE goods SET on_sale=1 WHERE id=2');
    await req('PUT',url,config,token);
  }
  const ad=link=>req('POST','/api/admin/banners',{image:'/uploads/demo/goods/g1-1.webp',link},token);
  assert.notEqual((await ad('https://example.org')).json.code,0);
  assert.equal((await ad('/coupon-center')).json.code,0);
  assert.ok((await req('GET','/api/home')).json.data.banners.some(b=>b.link==='/coupon-center'));
});

async function shopper(username){
  return (await req('POST','/api/auth/register',{username,password:'localShop8'})).json.data;
}
test('会员按收货实付成长，等级签到不可重复，退款后重算',async()=>{
  const {run}=await import('../src/db.js');
  const {token,user}=await shopper('tierBuyer');
  const profile=async()=> (await req('GET','/api/me/profile',null,token)).json.data;
  const id=run("INSERT INTO orders(user_id,order_no,total,status,discount) VALUES(?,'tier01',10900,'comment',900)",user.id).lastId;
  assert.equal((await profile()).member.growth,100);
  assert.equal((await req('POST','/api/checkin',{},token)).json.data.points,12);
  assert.notEqual((await req('POST','/api/checkin',{},token)).json.code,0);
  run("UPDATE orders SET status='refunded' WHERE id=?",id);
  assert.equal((await profile()).member.growth,10);
  assert.equal((await profile()).points,12);
});

test('站内信记录下单和取消，用户间隔离，已读状态持久化',async()=>{
  const a=await shopper('mailA'), b=await shopper('mailB');
  const order=(await req('POST','/api/orders',{items:[{goods_id:1,quantity:1}]},a.token)).json.data;
  await req('POST','/api/orders/'+order.id+'/cancel',{},a.token);
  const path='/api/me/messages';
  const inbox=async t=>(await req('GET',path,null,t)).json.data;
  const {list,unread}=await inbox(a.token);
  assert.equal(unread,2);
  assert.equal(list[0].title,'订单已取消');
  assert.equal((await inbox(b.token)).unread,0);
  assert.equal((await req('PUT',path+'/'+list[0].id,{},b.token)).status,404);
  await req('PUT',path+'/'+list[0].id,{},a.token);
  assert.equal((await inbox(a.token)).unread,1);
  await req('PUT',path+'/all',{},a.token);
  assert.equal((await inbox(a.token)).unread,0);
});

async function manager(){
  return (await req('POST','/api/admin/login',{username:'cjc',password:'admin-changed-123'})).json.data.token;
}
test('发货、物流、售后寄回与重复提交保护',async()=>{
  const {token}=await shopper('delivery01'),admin=await manager();
  const post=(path,body,t=token)=>req('POST','/api/'+path,body,t);
  const order=(await post('orders',{items:[{goods_id:1,quantity:1}]})).json.data;
  const path='orders/'+order.id, data={carrier:'本地测试',number:'ABC12345'};
  await post(path+'/pay',{});
  assert.notEqual((await post('admin/'+path+'/ship',{number:'x'},admin)).json.code,0);
  assert.equal((await post('admin/'+path+'/ship',data,admin)).json.code,0);
  assert.equal((await post('admin/'+path+'/tracking',{...data,note:'已出库'},admin)).json.code,0);
  const refund=(await post(path+'/refund',{reason:'物流问题'})).json.data;
  const payload={...data,refund_id:refund.id};
  assert.notEqual((await post(path+'/return',payload,(await shopper('otherRet')).token)).json.code,0);
  assert.equal((await post(path+'/return',payload)).json.code,0);
  assert.notEqual((await post(path+'/return',payload)).json.code,0);
  assert.equal((await req('GET','/api/'+path,null,token)).json.data.tracking.length,3);
});

async function makeDeal(kind,capacity){
  const admin=await manager();
  const body={title:'夏日精选',goods_id:1,kind,price:9900,team:kind==='team'?2:1,capacity,starts:Date.now()-5000,ends:Date.now()+3600000};
  return (await req('POST','/api/admin/deals',body,admin)).json.data.id;
}
async function dealOrder(token,id,quantity=1,patch={}){
  return (await req('POST','/api/orders',{items:[{goods_id:1,quantity}],deal_id:id,...patch},token)).json;
}
test('秒杀限购、名额锁定与取消释放、限时购校价',async()=>{
  const a=await shopper('flashOne'),b=await shopper('flashTwo');
  const d=await makeDeal('flash',1);
  assert.notEqual((await dealOrder(a.token,d,2)).code,0);
  const x=await dealOrder(a.token,d);
  assert.equal(x.data.total-x.data.discount,9900);
  assert.notEqual((await dealOrder(b.token,d)).code,0);
  await req('POST','/api/orders/'+x.data.id+'/cancel',{},a.token);
  assert.equal((await dealOrder(b.token,d)).code,0);
  const limited=await makeDeal('limited',3);
  assert.notEqual((await dealOrder(a.token,limited,2,{expected_payable:1})).code,0);
  assert.equal((await dealOrder(a.token,limited,2,{expected_payable:19800})).code,0);
});
test('不同买家成团才可发货，截止后落单退款且库存仅回补一次',async()=>{
  const {get,run}=await import('../src/db.js');
  const {expireOrders}=await import('../src/orderLifecycle.js');
  const d=await makeDeal('team',4);
  const buy=async name=>{
    const {token}=await shopper(name);
    const {data}=await dealOrder(token,d);
    assert.equal((await req('POST','/api/orders/'+data.id+'/pay',{},token)).json.code,0);
    assert.notEqual((await dealOrder(token,d)).code,0);
    return data.id;
  };
  const status=id=>get('SELECT status FROM orders WHERE id=?',id).status;
  const a=await buy('teamOne');
  assert.equal(status(a),'grouping');
  assert.notEqual((await req('POST','/api/admin/orders/'+a+'/ship',{},await manager())).json.code,0);
  const b=await buy('teamTwo');
  assert.equal(status(a),'paid');assert.equal(status(b),'paid');
  const stock=()=>get('SELECT stock FROM goods WHERE id=1').stock;
  const before=stock(),c=await buy('teamThree');
  run('UPDATE deals SET ends=0 WHERE id=?',d);
  expireOrders();expireOrders();
  assert.equal(status(c),'refunded');
  assert.equal(stock(),before);
  assert.equal(status(a),'paid');
});

test('人群发券预览过期阻断、防重复、站内通知和成交渠道对账',async()=>{
  const {run,get}=await import('../src/db.js');
  const admin=await manager();
  const template_id=run("INSERT INTO coupon_templates(title,amount,min_amount,total) VALUES('专属券',100,200,1000)").lastId;
  const body={segment:'first',template_id};
  const post=(path,key)=>req('POST','/api/admin/audience/'+path,{...body,key},admin);
  const preview=async()=> (await post('preview')).json.data;
  const old=await preview();
  const customer=await shopper('newAudience');
  assert.notEqual((await post('send',old.key)).json.code,0);
  const p=await preview();
  assert.equal((await post('send',p.key)).json.data.count,p.count);
  assert.notEqual((await post('send',p.key)).json.code,0);
  assert.equal(get('SELECT COUNT(*) n FROM user_coupons WHERE template_id=?',template_id).n,p.count);
  assert.equal((await req('GET','/api/me/messages',null,customer.token)).json.data.list[0].order_id,0);
  const report=(await req('GET','/api/admin/operations',null,admin)).json.data;
  assert.equal(report.channels.reduce((sum,c)=>sum+c.revenue,0),report.amount);
  assert.equal(report.channels.reduce((sum,c)=>sum+c.orders,0),report.orders);
});
test('用户搜索、禁用和恢复后旧会话失效',async()=>{
 const {token,user}=await shopper('status_demo'),t=await manager();
 const path='/api/admin/users';
 const rows=(await req('GET',path+'?keyword=status_demo',null,t)).json.data.list;
 assert.equal(rows.length,1);
 assert.ok(!('password_hash' in rows[0]));
 const toggle=disabled=>req('PUT',path+'/'+user.id,{disabled},t);
 assert.equal((await toggle(true)).json.code,0);
 const login=()=>req('POST','/api/auth/login',{username:'status_demo',password:'localShop8'});
 assert.notEqual((await login()).json.code,0);
 await toggle(false);
 assert.equal((await req('GET','/api/me/profile',null,token)).status,401);
 assert.equal((await login()).json.code,0);
});
test('角色接口白名单、禁止越权、换岗和停用',async()=>{
 const t=await manager(),data={username:'agent',password:'operator8',role:'support'};
 const api=(method,path,body,token=t)=>req(method,'/api/admin/'+path,body,token);
 assert.equal((await api('POST','staff',data)).json.code,0);
 const login=()=>api('POST','login',data);
 const {token,admin}= (await login()).json.data;
 assert.equal((await api('GET','orders',null,token)).status,200);
 for(const path of ['staff','users','goods','audience'])assert.equal((await api('GET',path,null,token)).status,403);
 await api('PUT','staff/'+admin.id,{role:'operator'});
 assert.equal((await api('GET','profile',null,token)).status,401);
 const op=(await login()).json.data.token;
 assert.equal((await api('GET','orders',null,op)).status,403);
 assert.equal((await api('GET','goods',null,op)).status,200);
 await api('PUT','staff/'+admin.id,{role:'blocked'});
 assert.notEqual((await login()).json.code,0);
});
