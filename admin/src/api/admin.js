// 后台管理接口封装
import request from './request';

// 登录
export const login = (data) => request.post('/login', data);

// 个人中心
export const getProfile = () => request.get('/profile');
export const updateProfile = (data) => request.put('/profile', data);
export const uploadAvatar = (file) => {
  const fd = new FormData();
  fd.append('file', file);
  return request.post('/avatar', fd);
};

// 通用图片上传（商品图 / 相册）
export const uploadImage = (file) => {
  const fd = new FormData();
  fd.append('file', file);
  return request.post('/upload', fd);
};

// 首页统计
export const getDashboard = () => request.get('/dashboard');

// 分类管理
export const getCategories = (params) => request.get('/categories', { params });
export const addCategory = (data) => request.post('/categories', data);
export const updateCategory = (id, data) => request.put(`/categories/${id}`, data);
export const deleteCategory = (id) => request.delete(`/categories/${id}`);

// 商品管理
export const getGoods = (params) => request.get('/goods', { params });
export const getGoodsDetail = (id) => request.get(`/goods/${id}`);
export const addGoods = (data) => request.post('/goods', data);
export const updateGoods = (id, data) => request.put(`/goods/${id}`, data);
export const deleteGoods = (id) => request.delete(`/goods/${id}`);
export const setGoodsOnsale = (id, onSale) => request.put(`/goods/${id}/onsale`, { on_sale: onSale });

// 订单管理
export const getOrders = (params) => request.get('/orders', { params });
export const getOrderDetail = (id) => request.get(`/orders/${id}`);
export const shipOrder = (id,data) => request.post(`/orders/${id}/ship`,data);
export const trackOrder = (id,data) => request.post(`/orders/${id}/tracking`,data);
export const getOperations = params => request.get('/operations', { params });
export const exportOrders = params => request.get('/orders/export', { params, responseType: 'blob' });

// 轮播图管理
export const getBanners = () => request.get('/banners');
export const addBanner = (data) => request.post('/banners', data);
export const updateBanner = (id, data) => request.put(`/banners/${id}`, data);
export const deleteBanner = (id) => request.delete(`/banners/${id}`);

export const decideRefund = (id, data) => request.post(`/refunds/${id}/decision`, data);

export const marketingApi = {
  list: () => request.get('/marketing'),
  create: data => request.post('/marketing', data),
  toggle: (type, id, enabled) => request.put(`/marketing/${type}/${id}`, { enabled }),
};

export const getLayout = () => request.get('/storefront');
export const saveLayout = data => request.put('/storefront',data);
export const dealsApi={
  list:()=>request.get('/deals'),
  add:data=>request.post('/deals',data),
  toggle:(id,enabled)=>request.put('/deals/'+id,{enabled})
};
export const audienceApi={
  list:()=>request.get('/audience'),
  preview:data=>request.post('/audience/preview',data),
  send:data=>request.post('/audience/send',data)
};
export const customersApi={
  list:params=>request.get('/users',{params}),
  history:id=>request.get('/users/'+id+'/history'),
  toggle:(id,disabled)=>request.put('/users/'+id,{disabled})
};
export const staffApi={
 list:()=>request.get('/staff'),
 add:data=>request.post('/staff',data),
 change:(id,role)=>request.put('/staff/'+id,{role})
};
