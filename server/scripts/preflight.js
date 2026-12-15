// 演示前自检：30 秒内告诉你「能不能开讲」。
//
// 用法（任意目录）：
//   node server/scripts/preflight.js
//   cd server && npm run check
//
// 检查项：Node 版本、演示数据、接口服务、两个前端端口、图片是否已本地化。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', '..');
const SERVER_DIR = path.join(ROOT, 'server');

const results = [];
const add = (ok, level, name, detail) => results.push({ ok, level, name, detail });

// 1) Node 版本（node:sqlite 需要 >= 22.5）
const major = Number(process.versions.node.split('.')[0]);
const minor = Number(process.versions.node.split('.')[1]);
const nodeOk = major > 22 || (major === 22 && minor >= 5);
add(nodeOk, nodeOk ? 'ok' : 'fail', 'Node 版本', `v${process.versions.node}（需要 >= 22.5）`);

// 2) 依赖是否安装
for (const dir of ['server', 'admin', 'web']) {
  const exists = fs.existsSync(path.join(ROOT, dir, 'node_modules'));
  add(exists, exists ? 'ok' : 'fail', `${dir}/node_modules`, exists ? '已安装' : '缺失，请先 npm install');
}

// 3) 演示数据
const dbFile = path.join(SERVER_DIR, 'data', 'weimall.db');
if (!fs.existsSync(dbFile)) {
  add(false, 'warn', '演示数据', '没有数据库文件，先执行 cd server && npm run reset');
} else {
  let info = null;
  try {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(dbFile);
    const one = (sql) => db.prepare(sql).get()?.c ?? 0;
    info = {
      goods: one('SELECT COUNT(*) AS c FROM goods'),
      orders: one('SELECT COUNT(*) AS c FROM orders'),
      reviews: one('SELECT COUNT(*) AS c FROM reviews'),
      coupons: one('SELECT COUNT(*) AS c FROM user_coupons'),
    };
    db.close();
    const enough = info.goods >= 20 && info.orders >= 100 && info.reviews > 0;
    add(enough, enough ? 'ok' : 'warn', '演示数据',
      `商品 ${info.goods}、订单 ${info.orders}、评价 ${info.reviews}、已领券 ${info.coupons}` +
      (enough ? '' : '（建议 npm run reset 复位）'));
  } catch (e) {
    add(false, 'warn', '演示数据', '读取失败：' + e.message);
  }
}

// 4) 三个服务端口
const targets = [
  ['接口服务', 'http://127.0.0.1:3000/api/health'],
  ['后台管理', 'http://127.0.0.1:5173/'],
  ['前台商城', 'http://127.0.0.1:5174/'],
];
for (const [name, url] of targets) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    add(res.ok, res.ok ? 'ok' : 'fail', name, `${url} → HTTP ${res.status}`);
  } catch {
    add(false, 'fail', name, `${url} 连不上，检查对应窗口是否启动`);
  }
}

// 5) 图片是否已本地化（断网演示的前提）
const imgDir = path.join(SERVER_DIR, 'uploads', 'demo');
let localCount = 0;
if (fs.existsSync(imgDir)) {
  localCount = fs.readdirSync(imgDir).filter((f) => f.endsWith('.jpg')).length;
}
if (localCount >= 20) {
  add(true, 'ok', '本地图片', `${localCount} 张（已离线可用）`);
} else {
  add(false, 'warn', '本地图片', `只有 ${localCount} 张；教室没网会显示裂图，联网时执行 cd server && npm run demo:offline`);
}

// 输出
const icon = { ok: '✅', warn: '⚠️ ', fail: '❌' };
console.log('\n===== 微商城演示自检 =====');
for (const r of results) console.log(`${icon[r.level]} ${r.name.padEnd(16)} ${r.detail}`);
const problems = results.filter((r) => r.level === 'fail');
const warnings = results.filter((r) => r.level === 'warn');
console.log('---------------------------');
if (problems.length === 0) {
  console.log(warnings.length ? `可以演示，但有 ${warnings.length} 条提醒。` : '全部通过，可以开讲。');
} else {
  console.log(`有 ${problems.length} 项必须先处理（见上面 ❌），${warnings.length} 条提醒。`);
  console.log('常见处理：服务没起 → 双击项目根目录「启动全部.bat」；端口被占 → 双击「停止全部.bat」后重开。');
}
console.log('');
process.exit(problems.length === 0 ? 0 : 1);
