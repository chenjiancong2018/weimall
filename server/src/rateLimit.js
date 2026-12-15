import { fail } from './middleware.js';

const windowMs = 10 * 60 * 1000;
const failures = new Map();

function recent(ip, now) {
  return (failures.get(ip) || []).filter(time => time > now - windowMs);
}

setInterval(() => {
  const now = Date.now();
  for (const ip of failures.keys()) {
    if (!recent(ip, now).length) failures.delete(ip);
  }
}, 60_000).unref();

export function limitLogin(req, res, next) {
  // 前台演示账号自动登录不能重置后台失败次数。
  const scope = req.auth ? `password:${req.auth.type}:${req.auth.id}` :
    req.path.toLowerCase().startsWith('/api/admin/') ? 'admin' : 'user';
  const ip = scope + ':' + req.ip;
  if (recent(ip, Date.now()).length >= 10) {
    return fail(res, '尝试次数过多，请稍后再试', 429, 429);
  }

  // 登录失败也可能返回 HTTP 200，按业务码记录结果。
  const json = res.json.bind(res);
  res.json = body => {
    if (body.code === 0) {
      failures.delete(ip);
    } else if (res.statusCode < 500) {
      const now = Date.now();
      failures.set(ip, [...recent(ip, now), now]);
    }
    return json(body);
  };
  next();
}
