// 登录态相关的本地存储（不依赖 axios/router，避免模块循环）
export const TOKEN_KEY = 'weimall_user_token';
export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function removeToken() {
  localStorage.removeItem(TOKEN_KEY);
}

