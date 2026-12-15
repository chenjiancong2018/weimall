// 公共工具函数

// 图片 url 相对路径 -> 可访问地址：同域下保持相对路径
// （开发时由 vite 代理 /uploads，线上由 nginx 反代，不能写死 localhost）
export function fullImageUrl(url) {
  if (!url) return '';
  if (/^https?:\/\//.test(url) || /^data:/.test(url)) return url;
  return url.startsWith('/') ? url : '/' + url;
}

// 元（number）转分（整数），用于提交价格
export function yuanToFen(yuan) {
  const n = Number(yuan);
  if (Number.isNaN(n)) return 0;
  return Math.round(n * 100);
}
