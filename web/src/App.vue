<script setup>
import { computed, onMounted, watch, onUnmounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useCartStore } from './store/cart';
import { useUserStore } from './store/user';
import { unread, syncUnread } from './utils/messages';

const route = useRoute();
const router = useRouter();
const cartStore = useCartStore();
const userStore = useUserStore();

// 底部 tabbar 相关页
watch(()=>[route.path,userStore.token],syncUnread,{immediate:true});
const timer=setInterval(()=>{ if(!document.hidden && route.path!=='/message') syncUnread(); },60000);
onUnmounted(()=>clearInterval(timer));
const tabRoutes = ['/', '/category', '/message', '/cart', '/mine'];
const showTabbar = computed(() => tabRoutes.includes(route.path));

const active = computed(() => {
  const map = {
    '/': 0,
    '/category': 1,
    '/message': 2,
    '/cart': 3,
    '/mine': 4,
  };
  return map[route.path] ?? 0;
});

const tabs = [
  { name: '首页', icon: 'wap-home-o' },
  { name: '分类', icon: 'apps-o' },
  { name: '消息', icon: 'chat-o' },
  { name: '购物车', icon: 'shopping-cart-o' },
  { name: '我的', icon: 'user-o' },
];

function onTabChange(index) {
  const paths = ['/', '/category', '/message', '/cart', '/mine'];
  const target = paths[index];
  if (target !== route.path) {
    router.replace(target);
  }
}

onMounted(() => {
  // 启动时刷新购物车角标与用户信息
  cartStore.refreshCount();
  if (userStore.isLogin) {
    userStore.fetchProfile();
  }
});
</script>

<template>
  <router-view :key="route.path" />
  <van-tabbar
    v-if="showTabbar"
    :model-value="active"
    active-color="var(--primary)"
    inactive-color="var(--text-sub)"
    fixed
    safe-area-inset-bottom
    @change="onTabChange"
  >
    <van-tabbar-item v-for="(t, i) in tabs" :key="t.name" :icon="t.icon">
      {{ t.name }}
      <template v-if="i === 3" #icon>
        <van-badge :content="cartStore.count || ''" max="99">
          <van-icon name="shopping-cart-o" />
        </van-badge>
      </template>
      <template v-if="i === 2" #icon>
        
        <van-badge :content="unread || ''" max="99">
          <van-icon name="chat-o" />
        </van-badge>
      </template>
    </van-tabbar-item>
  </van-tabbar>
</template>
