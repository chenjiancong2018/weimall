import { startExpiryWorker } from './orderLifecycle.js';
// 服务入口
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { UPLOAD_DIR } from './db.js';
import { initSchema, seed } from './schema.js';
import { limitLogin } from './rateLimit.js';
import frontRoutes from './routes/front.js';
import adminRoutes from './routes/admin.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
// 部署建议：HOST=127.0.0.1 只让本机 nginx 反代，不直接暴露 3000 端口
const HOST = process.env.HOST || '0.0.0.0';

initSchema();
seed();
startExpiryWorker();

const app = express();
app.set('trust proxy', 1);
// 默认放开跨域（开发 / 前后端分域部署都可用）；
// 同域反代时可用 CORS_ORIGIN=https://shop.example.com 收紧到指定来源
const CORS_ORIGIN = process.env.CORS_ORIGIN;
app.use(cors(CORS_ORIGIN ? { origin: CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean) } : {}));
app.use(express.json({ limit: '2mb' }));
app.use('/uploads', express.static(UPLOAD_DIR));

app.get('/api/health', (req, res) => res.json({ code: 0, message: 'ok', data: { time: new Date().toISOString() } }));
app.post(['/api/admin/login', '/api/auth/login'], limitLogin);
app.use('/api', frontRoutes);
app.use('/api/admin', adminRoutes);

// 404 与统一错误
app.use((req, res) => res.status(404).json({ code: 404, message: '接口不存在', data: null }));
app.use((err, req, res, next) => {
  const msg = err.message || '服务器错误';
  if (msg.includes('仅支持') || msg.includes('File too large')) {
    return res.status(400).json({ code: 400, message: msg.includes('File too large') ? '图片不能超过 500KB' : msg, data: null });
  }
  res.status(500).json({ code: 500, message: msg, data: null });
});

app.listen(PORT, HOST, () => {
  console.log(`✅ 微商城 server 已启动：http://${HOST}:${PORT}`);
  console.log(`   后台账号：cjc（初始密码 123456，改过密码请用新密码）`);
});
