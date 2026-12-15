// 统一 Axios 实例：自动携带 token、统一错误处理
import axios from 'axios';
import { ElMessage } from 'element-plus';

const TOKEN_KEY = 'weimall_admin_token';

export const tokenStore = {
  get() {
    return localStorage.getItem(TOKEN_KEY) || '';
  },
  set(token) {
    localStorage.setItem(TOKEN_KEY, token);
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY);
  },
};

const request = axios.create({
  baseURL: '/api/admin',
  timeout: 15000,
});

// 请求拦截：自动加 Authorization
request.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// 响应拦截：统一处理 code
request.interceptors.response.use(
  (response) => {
    const res = response.data;
    // 非标准包装（如文件流）直接返回
    if (res === null || typeof res !== 'object' || !('code' in res)) {
      return res;
    }
    if (res.code === 0) {
      return res;
    }
    if (res.code === 401) {
      tokenStore.clear();
      ElMessage.error(res.message || '登录已过期，请重新登录');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
      return Promise.reject(new Error(res.message || '未登录'));
    }
    ElMessage.error(res.message || '请求失败');
    return Promise.reject(new Error(res.message || '请求失败'));
  },
  (error) => {
    const status = error.response?.status;
    const data = error.response?.data;
    if (status === 401) {
      tokenStore.clear();
      ElMessage.error(data?.message || '登录已过期，请重新登录');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    } else {
      ElMessage.error(data?.message || error.message || '网络异常，请稍后重试');
    }
    return Promise.reject(error);
  },
);

export default request;
