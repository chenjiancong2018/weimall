import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// 前台移动端开发配置：端口 5174，代理 /api 与 /uploads 到接口服务
export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5174,
    host: true,
    // 编辑器保存时的临时目录会让 Vite 的 watcher 抛 EBUSY 并退出，忽略掉
    watch: { ignored: ['**/.*.tmpdir/**', '**/*.tmp'] },
    proxy: {
      '/api': { target: 'http://localhost:3000', changeOrigin: true },
      '/uploads': { target: 'http://localhost:3000', changeOrigin: true }
    }
  }
});
