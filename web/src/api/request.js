import axios from 'axios';
import { showToast } from 'vant';
import router from '../router';
import { TOKEN_KEY, getToken, setToken, removeToken } from '../utils/token';

export { TOKEN_KEY, getToken, setToken, removeToken };

import { useUserStore } from '../store/user';

function redirectToLogin(config) {
  if (config?.headers?.Authorization !== 'Bearer ' + getToken()) return;
  useUserStore().logout();
  const current = router.currentRoute.value;
  // 避免在登录/注册页反复跳转
  if (current.name === 'login' || current.name === 'register') return;
  showToast('请先登录');
  router.replace({ path: '/login', query: { redirect: current.fullPath } });
}

const request = axios.create({
  baseURL: '/api',
  timeout: 15000,
});

// 请求拦截：自动加 Authorization
request.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// 响应拦截：统一处理 code
request.interceptors.response.use(
  (response) => {
    const res = response.data;
    if (res && typeof res.code !== 'undefined') {
      if (res.code === 0) {
        return res.data;
      }
      if (res.code === 401) {
        redirectToLogin(response.config);
        return Promise.reject(new Error(res.message || '请先登录'));
      }
      showToast(res.message || '请求失败');
      return Promise.reject(new Error(res.message || '请求失败'));
    }
    return res;
  },
  (error) => {
    const res = error.response;
    if (res) {
      const body = res.data || {};
      if (res.status === 401 || body.code === 401) {
        redirectToLogin(error.config);
      } else {
        showToast(body.message || `请求失败(${res.status})`);
      }
    } else {
      showToast('网络异常，请稍后重试');
    }
    return Promise.reject(error);
  }
);

export default request;
