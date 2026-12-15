import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// 微商城后台管理系统 Vite 配置
export default defineConfig({
  plugins: [vue()],
  build: {
    rollupOptions: { output: { manualChunks(id) {
      if (id.includes('/node_modules/zrender/')) return 'chart-renderer';
      if (/[/]node_modules[/](@vue|vue|pinia|vue-router|axios|@element-plus)[/]/.test(id)) return 'framework';
    } } }
  },
  server: {
    port: 5173,
    // 忽略编辑器写入时产生的临时目录/文件，避免 Windows 下 watch 报 EBUSY 导致 dev server 退出
    watch: {
      ignored: ['**/*.tmpdir/**', '**/*.tmp', '**/node_modules/**'],
    },
    proxy: {
      // 接口请求代理到后端服务
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      // 上传图片静态资源代理
      '/uploads': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
});
