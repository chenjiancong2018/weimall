// 一键重置演示数据：删除数据库文件后重新初始化。
// 注意：不能从 db.js 导入 DB_PATH，因为那会先打开数据库连接导致 Windows 下无法删除文件。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, '..', 'data', 'weimall.db');

for (const suffix of ['', '-wal', '-shm']) {
  const p = DB_PATH + suffix;
  if (fs.existsSync(p)) fs.unlinkSync(p);
}

// 现在再初始化（此时才打开连接）
const { initSchema, seed } = await import('../src/schema.js');
initSchema();
seed();
console.log('✅ 演示数据已重置');
console.log('   后台账号：cjc / 123456');
console.log('   前台账号：test  / 123456');
