// 一键把演示图片下载到本地（uploads/demo/），之后断网也能正常演示。
//
// 用法：
//   cd server && npm run demo:offline
//
// 说明：
//   1. 需要先有演示数据（npm run reset 或直接启动过一次 server）；
//   2. 脚本会扫描数据库里所有 picsum 图片地址，按 seed 下载为 <seed>.jpg；
//   3. 下载完成后把数据库里的图片地址改成本地 /uploads/demo/...，无需再次 reset；
//   4. 重复执行会跳过已存在的文件，可安全多跑几次（断点续传）。
import fs from 'node:fs';
import path from 'node:path';
import { all, run, UPLOAD_DIR } from '../src/db.js';

const DIR = path.join(UPLOAD_DIR, 'demo');
fs.mkdirSync(DIR, { recursive: true });

const SEED_RE = /\/seed\/([^/?#]+)\//;

function localPathFor(seed) {
  return path.join(DIR, seed + '.jpg');
}

function localUrlFor(seed) {
  return '/uploads/demo/' + seed + '.jpg';
}

// 收集数据库里出现的所有外链图片
const goods = all('SELECT id, cover, album, detail_images FROM goods');
const banners = all('SELECT id, image FROM banners');
const users = all('SELECT id, avatar FROM users');

const targets = new Map(); // seed -> true
function collect(val) {
  if (!val) return;
  if (Array.isArray(val)) return val.forEach(collect);
  if (typeof val !== 'string') return;
  const s = val.trim();
  if (!/^https?:\/\//i.test(s)) return; // 已经是本地地址
  const m = s.match(SEED_RE);
  if (m) targets.set(m[1], true);
}

goods.forEach((g) => {
  collect(g.cover);
  try {
    collect(JSON.parse(g.album || '[]'));
    collect(JSON.parse(g.detail_images || '[]'));
  } catch {
    /* 非法 JSON 忽略 */
  }
});
banners.forEach((b) => collect(b.image));
users.forEach((u) => collect(u.avatar));

if (targets.size === 0) {
  console.log('没有找到需要下载的外链图片。');
  console.log(goods.length === 0 ? '数据库里还没有商品，请先执行：npm run reset' : '图片已全部本地化，无需处理。');
  process.exit(0);
}

console.log(`发现 ${targets.size} 张外链图片，开始下载到 ${DIR}`);

let ok = 0;
let skip = 0;
let fail = 0;
const failed = [];

for (const seed of targets.keys()) {
  const dest = localPathFor(seed);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 1024) {
    skip++;
    continue;
  }
  const url = `https://picsum.photos/seed/${seed}/800/800`;
  let done = false;
  for (let attempt = 1; attempt <= 3 && !done; attempt++) {
    try {
      const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 1024) throw new Error('文件过小，可能不是图片');
      fs.writeFileSync(dest, buf);
      done = true;
      ok++;
      process.stdout.write('.');
    } catch (e) {
      if (attempt === 3) {
        fail++;
        failed.push(seed + ' (' + e.message + ')');
      } else {
        await new Promise((r) => setTimeout(r, 800 * attempt));
      }
    }
  }
}
if (ok) console.log('');
console.log(`下载完成：新增 ${ok}，已存在 ${skip}，失败 ${fail}`);
if (failed.length) {
  console.log('失败的项（可重跑本命令补齐）：');
  failed.forEach((f) => console.log('  - ' + f));
}

// 把数据库里的外链地址替换成本地地址
const toLocal = (val) => {
  if (!val || typeof val !== 'string') return val;
  const s = val.trim();
  const m = s.match(SEED_RE);
  if (!m) return val;
  return fs.existsSync(localPathFor(m[1])) ? localUrlFor(m[1]) : val;
};
const toLocalJson = (json) => {
  try {
    const arr = JSON.parse(json || '[]');
    return JSON.stringify(arr.map((v) => toLocal(v)));
  } catch {
    return json;
  }
};

let updated = 0;
for (const g of goods) {
  const cover = toLocal(g.cover);
  const album = toLocalJson(g.album);
  const detail = toLocalJson(g.detail_images);
  if (cover !== g.cover || album !== g.album || detail !== g.detail_images) {
    run('UPDATE goods SET cover = ?, album = ?, detail_images = ? WHERE id = ?', cover, album, detail, g.id);
    updated++;
  }
}
for (const b of banners) {
  const image = toLocal(b.image);
  if (image !== b.image) {
    run('UPDATE banners SET image = ? WHERE id = ?', image, b.id);
    updated++;
  }
}
for (const u of users) {
  const avatar = toLocal(u.avatar);
  if (avatar !== u.avatar) {
    run('UPDATE users SET avatar = ? WHERE id = ?', avatar, u.id);
    updated++;
  }
}

console.log(`数据库已更新 ${updated} 条记录的图片地址（/uploads/demo/...）`);
console.log('提示：之后执行 npm run reset 重建数据时，也会自动使用本地图片。');
