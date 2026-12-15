// 统一响应、鉴权中间件
import { get } from './db.js';
import jwt from 'jsonwebtoken';

const DEV_SECRET = 'weimall-dev-secret-change-me';

// 生产环境必须显式提供 JWT_SECRET：缺失时直接启动失败，
// 避免悄悄使用「源码里公开的」默认密钥（那等于谁都能伪造管理员 token）。
if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  throw new Error(
    '生产环境缺少 JWT_SECRET：请在 deploy/weimall.env 中设置（生成方式：openssl rand -hex 32）',
  );
}

export const JWT_SECRET = process.env.JWT_SECRET || DEV_SECRET;

// 统一响应包装
export function ok(res, data = null, message = 'ok') {
  return res.json({ code: 0, message, data });
}
export function fail(res, message = 'error', code = 1, status = 200) {
  return res.status(status).json({ code, message, data: null });
}

// 通用 token 校验工厂
export function authGuard(table) {
  return (req, res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : header;
    if (!token) return fail(res, '未登录，请先登录', 401, 401);
    try {
      req.auth = verifySession(token, table);
      res.set('Cache-Control', 'private, no-store');
    } catch (e) {
      return fail(res, '登录已过期，请重新登录', 401, 401);
    }
    next();
  };
}

export function sign(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

export function verifySession(token, role) {
  const payload = jwt.verify(token, JWT_SECRET);
  if (payload.type !== role) throw new Error('账号类型不匹配');
  const table = role === 'admin' ? 'admins' : 'users';
  const account = get(`SELECT username, session_version ${role==="user"?",disabled":""} FROM ${table} WHERE id = ?`, payload.id);
  if (!account || account.disabled || (role === 'user' && account.username === 'test') ||
      (payload.version ?? 0) !== account.session_version) {
    throw new Error('登录已失效');
  }
  return payload;
}
