<script setup>
import { ref, onMounted, onActivated } from 'vue';
import { useRouter } from 'vue-router';
import { showConfirmDialog, showToast } from 'vant';
import { useUserStore } from '../store/user';
import { meApi } from '../api';
import { resolveImage } from '../utils/format';

const router = useRouter();
const userStore = useUserStore();
const avatarFailed = ref(false);

const summary = ref({ pending: 0, shipping: 0, comment: 0, aftersale: 0 });
const loading = ref(false);
const darkMode = ref(localStorage.getItem('weimall_theme') === 'dark');

function applyTheme() {
  document.documentElement.setAttribute('data-theme', darkMode.value ? 'dark' : 'light');
  localStorage.setItem('weimall_theme', darkMode.value ? 'dark' : 'light');
}
function toggleDark() {
  darkMode.value = !darkMode.value;
  applyTheme();
}

const orderEntries = [
  { key: 'pending', name: '待付款', icon: 'balance-o' },
  { key: 'shipping', name: '待收货', icon: 'logistics' },
  { key: 'comment', name: '待评价', icon: 'chat-o' },
  { key: 'aftersale', name: '退货/售后', icon: 'exchange' },
];

// 参考图：首行为独立的「全部订单」，其余入口在其下的同一个分组内连续排列
const primaryService = { name: '全部订单', path: '/orders', icon: 'orders-o' };

const services = [
  { name: '会员与积分', path: '/points', icon: 'points' },
  { name: '我的优惠券', path: '/coupons', icon: 'coupon-o' },
  { name: '我的红包', path: '/red-packets', icon: 'gift-o' },
  { name: '收货地址', path: '/addresses', icon: 'location-o' },
  { name: '我的收藏', path: '/favorites', icon: 'star-o' },
  { name: '我的足迹', path: '/footprints', icon: 'eye-o' },
  { name: '领券中心', path: '/coupon-center', icon: 'coupon-o' },
  { name: '修改密码', path: '/password', icon: 'lock' },
  { name: '在线客服', path: '/service', icon: 'service-o' },
];

async function loadSummary() {
  if (!userStore.isLogin) return;
  loading.value = true;
  try {
    summary.value = await meApi.summary();
  } catch (e) {
    // 拦截器已处理
  } finally {
    loading.value = false;
  }
}

function goLogin() {
  router.push('/login');
}
function goRegister() {
  router.push('/register');
}

async function logout() {
  try {
    await showConfirmDialog({ title: '提示', message: '确定退出登录吗？' });
  } catch (e) {
    return;
  }
  userStore.logout();
  showToast('已退出登录');
}

function go(path) {
  router.push(path);
}
function goOrderStatus(key) {
  // 带状态筛选进入订单列表
  if (key === 'aftersale') key = 'refunds';
  router.push({ path: '/orders', query: { status: key } });
}

onMounted(() => {
  applyTheme();
  loadSummary();
});
onActivated(loadSummary);
</script>

<template>
  <div class="page mine-page">
    <!-- 头部 -->
    <div class="header">
      <template v-if="userStore.isLogin">
        <img v-if="userStore.user?.avatar && !avatarFailed" @error="avatarFailed = true"
          class="avatar"
          :src="resolveImage(userStore.user?.avatar)"
          alt="头像"
        />
        <span v-else class="avatar fallback">{{ userStore.user?.username?.slice(0,1) || '微' }}</span>
        <div class="user-info">
          <div class="username">{{ userStore.user?.username || '用户' }}</div>
          <div class="logout" @click="logout">退出</div>
        </div>
      </template>
      <template v-else>
        <div class="avatar placeholder">
          <van-icon name="user-o" size="30" color="#175644" />
        </div>
        <div class="user-info">
          <div class="username" @click="goLogin">登录 | 注册</div>
        </div>
      </template>
    </div>


    <div class="order-card">
      <div class="order-title"><b>我的订单</b><button @click="go(primaryService.path)">全部订单 <van-icon name="arrow" /></button></div>
      <div class="order-entries">
        <div
          v-for="o in orderEntries"
          :key="o.key"
          class="order-entry"
          @click="goOrderStatus(o.key)"
        >
          <van-badge :content="(userStore.isLogin && summary[o.key]) || ''" max="99">
            <van-icon :name="o.icon" size="24" color="#3b6ea5" />
          </van-badge>
          <span>{{ o.name }}</span>
        </div>
      </div>
    </div>

    <div class="service-card wallet">
      <div v-for="s in services.slice(0,3)" :key="s.path" @click="go(s.path)">
        <van-icon :name="s.icon" size="22" />{{ s.name }}
      </div>
    </div>
    <div class="service-card">
      <div v-for="s in services.slice(3)" :key="s.name" class="service" @click="go(s.path)">
        <van-icon :name="s.icon" size="20" color="#6b7280" class="s-icon" />
        <span>{{ s.name }}</span>
        <van-icon name="arrow" class="arrow" />
      </div>
      <div class="service" @click="toggleDark">
        <van-icon name="bulb-o" size="20" color="#6b7280" class="s-icon" />
        <span>深色模式</span>
        <van-switch :model-value="darkMode" size="18" @click.stop="toggleDark" />
      </div>
    </div>
  </div>
</template>

<style scoped>
/* 头部：参考图为红色渐变 + 几何线条纹理，头像直径 100px */
.header {
  position: relative;
  background: linear-gradient(90deg, #ff4845 0%, #f7373b 55%, #ee2631 100%);
  padding: 16px 16px 16px;
  height: 130px;
  display: flex;
  align-items: center;
  gap: 16px;
  color: #fff;
  overflow: hidden;
}
.header::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0.22;
  background-image:
    linear-gradient(115deg, transparent 42%, rgba(255, 255, 255, 0.5) 42%, rgba(255, 255, 255, 0.5) 43%, transparent 43%),
    linear-gradient(65deg, transparent 62%, rgba(255, 255, 255, 0.35) 62%, rgba(255, 255, 255, 0.35) 63%, transparent 63%),
    linear-gradient(150deg, transparent 30%, rgba(255, 255, 255, 0.25) 30%, rgba(255, 255, 255, 0.25) 31%, transparent 31%);
}
.avatar {
  position: relative;
  z-index: 1;
  width: 100px;
  height: 100px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
  background: #f5f6f7;
}
.avatar.placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f5f6f7;
}
.user-info {
  position: relative;
  z-index: 1;
}
.user-info .username {
  font-size: 21px;
  font-weight: 500;
  letter-spacing: 1px;
}
.user-info .logout {
  display: inline-block;
  font-size: 13px;
  line-height: 1;
  padding: 5px 8px;
  margin-top: 12px;
  border-radius: 2px;
  background: #fff;
  color: #ee2631;
}
/* 订单入口：白色通栏，无圆角无标题；参考图底部有一条 1px 分隔线 */
.order-card {
  background: var(--card-bg);
}
.order-entries {
  display: flex;
  padding: 16px 0 18px;
  border-bottom: 1px solid var(--border);
}
.order-entry {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  color: var(--text-main);
}
/* 服务列表：通栏白底 + 细线分隔，行高参照参考图 44px；分组之间为白色间隔 */
.service-card {
  background: var(--card-bg);
  padding: 0 12px;
}
.service-card.first + .service-card {
  padding-top: 16px;
}
.service {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 0;
  border-bottom: 1px solid var(--border);
  font-size: 15px;
  color: var(--text-main);
}
.service-card.first .service {
  border-bottom: none;
}
.service:last-child {
  border-bottom: none;
}
.service .s-icon {
  flex-shrink: 0;
}
.service .arrow {
  margin-left: auto;
  color: var(--text-sub);
}
</style>
