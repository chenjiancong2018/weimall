import request from './request';

// 认证
export const authApi = {
  changePassword: data => request.put('/me/password', data),
  login: (data) => request.post('/auth/login', data),
  register: (data) => request.post('/auth/register', data),
};

// 首页聚合
export const homeApi = {
  get: () => request.get('/home'),
};

// 分类
export const categoryApi = {
  list: () => request.get('/categories'),
};

// 商品
export const goodsApi = {
  list: (params) => request.get('/goods', { params }),
  detail: (id) => request.get(`/goods/${id}`),
  reviews: (id) => request.get(`/goods/${id}/reviews`),
};

// 购物车
export const cartApi = {
  list: () => request.get('/cart'),
  add: (data) => request.post('/cart', data),
  update: (id, data) => request.put(`/cart/${id}`, data),
  remove: (id) => request.delete(`/cart/${id}`),
  clear: () => request.post('/cart/clear'),
};

// 订单
export const promotions = () => request.get('/promotions');
export const orderApi = {
  returns:(id,data)=>request.post('/orders/'+id+'/return',data),
  quote: data => request.post('/orders/quote', data),
  refund: (id, data) => request.post(`/orders/${id}/refund`, data),
  create: (data) => request.post('/orders', data),
  list: (params) => request.get('/orders', { params }),
  detail: (id) => request.get(`/orders/${id}`),
  pay: (id) => request.post(`/orders/${id}/pay`),
  cancel: (id) => request.post(`/orders/${id}/cancel`),
  receive: (id) => request.post(`/orders/${id}/receive`),
  review: (id, data) => request.post(`/orders/${id}/review`, data),
};

// 收货地址
export const addressApi = {
  list: () => request.get('/addresses'),
  add: (data) => request.post('/addresses', data),
  update: (id, data) => request.put(`/addresses/${id}`, data),
  remove: (id) => request.delete(`/addresses/${id}`),
};

// 收藏
export const favoriteApi = {
  list: () => request.get('/favorites'),
  status: (goodsId) => request.get(`/favorites/status/${goodsId}`),
  add: (goodsId) => request.post('/favorites', { goods_id: goodsId }),
  remove: (goodsId) => request.delete(`/favorites/${goodsId}`),
};

// 足迹
export const footprintApi = {
  list: () => request.get('/footprints'),
  add: (goodsId) => request.post('/footprints', { goods_id: goodsId }),
};

// 搜索
export const searchApi = {
  suggest: keyword => request.get('/search/suggest', { params: { keyword } }),
  hot: () => request.get('/search/hot'),
  history: () => request.get('/search/history'),
  addHistory: (keyword) => request.post('/search/history', { keyword }),
  clearHistory: () => request.delete('/search/history'),
};

// 优惠券
export const couponApi = {
  templates: () => request.get('/coupons/templates'),
  claim: (templateId) => request.post('/coupons/claim', { template_id: templateId }),
};

// 签到
export const checkinApi = {
  checkin: () => request.post('/checkin'),
};

// 客服
export const serviceApi = {
  faq: () => request.get('/service/faq'),
};

// 我的
export const meApi = {
  summary: () => request.get('/me/summary'),
  profile: () => request.get('/me/profile'),
  points: () => request.get('/me/points'),
  coupons: () => request.get('/me/coupons'),
  redPackets: () => request.get('/me/red-packets'),
};

export const inboxApi={
  list:params=>request.get('/me/messages',{params}),
  read:id=>request.put('/me/messages/'+id)
};
export const getDeals=()=>request.get('/deals');
