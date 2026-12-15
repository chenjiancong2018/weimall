// 路由配置 + 登录守卫
import { createRouter, createWebHistory } from 'vue-router';
import {useAdminStore} from '../store/admin';
import { tokenStore } from '../api/request';

const routes = [
  {
    path: '/login',
    name: 'login',
    component: () => import('../views/Login.vue'),
    meta: { title: '登录' },
  },
  {
    path: '/',
    component: () => import('../layout/Layout.vue'),
    redirect: '/home',
    children: [
      {
        path: 'home',
        name: 'home',
        component: () => import('../views/Home.vue'),
        meta: { title: '首页' },
      },
      {
        path: 'operations',
        name: 'operations',
        component: () => import('../views/Operations.vue'),
        meta: { title: '经营分析' },
      },
      {
        path: 'categories',
        name: 'categories',
        component: () => import('../views/Categories.vue'),
        meta: { title: '分类管理' },
      },
      {
        path: 'goods',
        name: 'goods',
        component: () => import('../views/Goods.vue'),
        meta: { title: '商品管理' },
      },
      {
        path: 'orders',
        name: 'orders',
        component: () => import('../views/Orders.vue'),
        meta: { title: '订单管理' },
      },
      {
        path: 'marketing',
        name: 'marketing',
        component: () => import('../views/Marketing.vue'),
        meta: { title: '营销活动' },
      },
      {
        path: 'banners',
        name: 'banners',
        component: () => import('../views/Banners.vue'),
        meta: { title: '首页装修与广告' },
      },
      {
        path:'staff',component:()=>import('../views/Staff.vue'),meta:{title:'角色权限'}
      },
      {
        path:'users',component:()=>import('../views/Customers.vue'),meta:{title:'用户管理'}
      },
      {
        path: 'profile',
        name: 'profile',
        component: () => import('../views/Profile.vue'),
        meta: { title: '个人中心' },
      },
    ],
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/',
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

// 路由守卫：未登录访问非登录页跳转 /login
router.beforeEach(async (to, from, next) => {
  document.title = to.meta?.title
    ? `${to.meta.title} - 微商城后台管理系统`
    : '微商城后台管理系统';
  const token = tokenStore.get();
  if (to.path === '/login') {
    // 已登录访问登录页则跳首页
    if (token) return next('/');
    return next();
  }
  if (!token) {
    return next('/login');
  }
  try{
    const {pages}=await useAdminStore().fetchProfile();
    if(!pages.includes(to.path.slice(1)))return next('/'+pages[0]);
    next();
  }catch{
    tokenStore.clear();
    useAdminStore().clear();
    next('/login');
  }
});

export default router;
