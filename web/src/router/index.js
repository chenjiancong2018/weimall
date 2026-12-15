import { createRouter, createWebHashHistory } from 'vue-router';
import { getToken } from '../utils/token';

const routes = [
  { path: '/', name: 'home', component: () => import('../views/Home.vue'), meta: { tab: true } },
  { path: '/category', name: 'category', component: () => import('../views/Category.vue'), meta: { tab: true } },
  { path: '/message', name: 'message', component: () => import('../views/Message.vue'), meta: { tab: true } },
  { path: '/cart', name: 'cart', component: () => import('../views/Cart.vue'), meta: { tab: true, requiresAuth: true } },
  { path: '/mine', name: 'mine', component: () => import('../views/Mine.vue'), meta: { tab: true } },
  { path: '/goods/:id', name: 'goodsDetail', component: () => import('../views/GoodsDetail.vue') },
  { path: '/login', name: 'login', component: () => import('../views/Login.vue') },
  { path: '/register', name: 'register', component: () => import('../views/Register.vue') },
  { path: '/password', name: 'password', component: () => import('../views/Password.vue'), meta: { requiresAuth: true } },
  { path: '/orders', name: 'orders', component: () => import('../views/OrderList.vue'), meta: { requiresAuth: true } },
  { path: '/checkout', name: 'checkout', component: () => import('../views/Checkout.vue'), meta: { requiresAuth: true } },
  { path: '/addresses', name: 'addresses', component: () => import('../views/AddressList.vue'), meta: { requiresAuth: true } },
  { path: '/address-edit', name: 'addressEdit', component: () => import('../views/AddressEdit.vue'), meta: { requiresAuth: true } },
  { path: '/favorites', name: 'favorites', component: () => import('../views/Favorites.vue'), meta: { requiresAuth: true } },
  { path: '/footprints', name: 'footprints', component: () => import('../views/Footprints.vue'), meta: { requiresAuth: true } },
  { path: '/coupon-center', name: 'couponCenter', component: () => import('../views/CouponCenter.vue'), meta: { requiresAuth: true } },
  { path: '/service', name: 'service', component: () => import('../views/Service.vue') },
  { path: '/points', name: 'points', component: () => import('../views/Points.vue'), meta: { requiresAuth: true } },
  { path: '/coupons', name: 'coupons', component: () => import('../views/Coupons.vue'), meta: { requiresAuth: true } },
  { path: '/red-packets', name: 'redPackets', component: () => import('../views/RedPackets.vue'), meta: { requiresAuth: true } },
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

const router = createRouter({
  history: createWebHashHistory(),
  routes,
  scrollBehavior(to, from, saved) {
    if (to.path === from.path) return false;
    if (saved) return saved;
    return { top: 0 };
  },
});

router.beforeEach(to => {
  if (to.meta.requiresAuth && !getToken()) {
    return { path: '/login', query: { redirect: to.fullPath } };
  }
});

export default router;
