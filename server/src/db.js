// 数据库层：使用 Node 内置 node:sqlite（Node >= 22.5），免原生编译。
// 提供同步查询封装，价格与金额统一以「分」为单位存储。
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

// 允许通过 WEIMALL_DB 指定数据库文件，测试用独立库，避免污染演示数据
export const DB_PATH = process.env.WEIMALL_DB
  ? (process.env.WEIMALL_DB === ':memory:' ? ':memory:' : path.resolve(process.env.WEIMALL_DB))
  : path.join(DATA_DIR, 'weimall.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
export const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

// 简易封装：参数化查询
export function run(sql, ...params) {
  const stmt = db.prepare(sql);
  const r = stmt.run(...params);
  return { changes: Number(r.changes), lastId: Number(r.lastInsertRowid) };
}
export function get(sql, ...params) {
  return db.prepare(sql).get(...params);
}
export function all(sql, ...params) {
  return db.prepare(sql).all(...params);
}
export function exec(sql) {
  return db.exec(sql);
}

export default db;
