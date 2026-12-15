import { createApp } from 'vue';
import { createPinia } from 'pinia';
import Vant, { Lazyload } from 'vant';
import 'vant/lib/index.css';
import App from './App.vue';
import router from './router';
import { TOKEN_KEY } from './utils/token';
import './styles/index.css';

import './styles/store.css';

document.documentElement.dataset.theme = localStorage.getItem('weimall_theme') === 'dark' ? 'dark' : 'light';
const app = createApp(App);
app.use(createPinia());
app.use(router);
app.use(Vant);
app.use(Lazyload, { observer: true, preLoad: 1 });

// 同一浏览器的其他标签切换账号后，不复用前一位用户的页面状态。
window.addEventListener('storage', event => {
  if (event.key === TOKEN_KEY || event.key === null) location.reload();
});
app.mount('#app');
