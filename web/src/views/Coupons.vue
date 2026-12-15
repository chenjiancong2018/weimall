<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { meApi } from '../api';
import { fenToYuan } from '../utils/format';
import SkeletonList from '../components/SkeletonList.vue';

const router = useRouter();
const list = ref([]);
const loading = ref(false);

async function load() {
  loading.value = true;
  try {
    list.value = await meApi.coupons();
  } catch (e) {
    // 拦截器已处理
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="page">
    <van-nav-bar title="我的优惠券" left-arrow fixed placeholder @click-left="router.back()" />

    <div v-if="loading" class="loading">
      <SkeletonList type="row" :count="4" />
    </div>

    <div v-else-if="list.length === 0" class="empty-wrap">
      <van-empty description="暂无优惠券" ><router-link class="empty-link" to="/coupon-center">去领券</router-link></van-empty>
    </div>

    <div v-else class="list">
      <div class="center-entry" @click="router.push('/coupon-center')">
        <span>去领券中心领取更多优惠券</span>
        <van-icon name="arrow" />
      </div>
      <div v-for="it in list" :key="it.id" class="coupon">
        <div class="coupon-left">
          <div class="amount">¥{{ fenToYuan(it.amount) }}</div>
          <div class="desc">优惠券</div>
        </div>
        <div class="coupon-right">
          <div class="title">{{ it.title }}</div>
          <div class="time">{{ it.created_at }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.loading {
  padding: 60px 0;
  text-align: center;
}
.list {
  padding: 8px;
}
.center-entry {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: var(--card-bg);
  border-radius: 8px;
  padding: 14px 12px;
  margin-bottom: 10px;
  font-size: 14px;
  color: var(--primary);
}
.center-entry .van-icon {
  color: var(--text-sub);
}
.coupon {
  display: flex;
  background: var(--card-bg);
  border-radius: 8px;
  overflow: hidden;
  margin-bottom: 10px;
}
.coupon-left {
  width: 100px;
  background: linear-gradient(135deg, var(--primary), var(--price));
  color: #fff;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 16px 0;
}
.amount {
  font-size: 20px;
  font-weight: 700;
}
.desc {
  font-size: 12px;
  opacity: 0.9;
  margin-top: 4px;
}
.coupon-right {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 12px;
  gap: 6px;
}
.title {
  font-size: 14px;
  font-weight: 600;
}
.time {
  font-size: 12px;
  color: var(--text-sub);
}
</style>
