// 通用格式化与资源工具

// 图片地址解析：完整 http(s)/data 直接用；相对路径保持相对
// （开发时由 vite 代理 /uploads，线上由 nginx 反代，都不该写死 localhost）
export function resolveImage(url) {
  if (!url) return '';
  if (/^https?:\/\//i.test(url) || /^data:/i.test(url) || /^blob:/i.test(url)) return url;
  return url.startsWith('/') ? url : '/' + url;
}

// 分 -> 元字符串（两位小数）
export function fenToYuan(fen) {
  const n = Number(fen) || 0;
  return (n / 100).toFixed(2);
}

// 分 -> 元数字（去尾零，如 10.00 -> 10）
export function fenToYuanNumber(fen) {
  const n = Number(fen) || 0;
  return n / 100;
}

// 订单状态文案
export const ORDER_STATUS = {
  pending: '待付款',
  grouping:'待成团', paid: '待发货',
  shipping: '待收货',
  comment: '待评价',
  done: '已完成',
  canceled: '已取消',
  aftersale: '售后中',
  refunded: '已退款',
};

export function orderStatusText(status) {
  return ORDER_STATUS[status] || status || '未知';
}
