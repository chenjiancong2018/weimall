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
    list.value = await meApi.redPackets();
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
    <van-nav-bar title="我的红包" left-arrow fixed placeholder @click-left="router.back()" />

    <div v-if="loading" class="loading">
      <SkeletonList type="row" :count="6" />
    </div>

    <div v-else-if="list.length === 0" class="empty-wrap">
      <van-empty description="暂无红包" ><router-link class="empty-link" to="/coupon-center">看看优惠券</router-link></van-empty>
    </div>

    <div v-else class="list card">
      <div v-for="it in list" :key="it.id" class="item">
        <div class="rp">
          <van-icon name="red-packet-o" size="24" color="#ff2d55" />
        </div>
        <div class="info">
          <div class="title">{{ it.title }}</div>
          <div class="time">{{ it.created_at }}</div>
        </div>
        <div class="amount">¥{{ fenToYuan(it.amount) }}</div>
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
  margin: 8px;
  padding: 0 12px;
}
.item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 0;
  border-bottom: 1px solid var(--border);
}
.item:last-child {
  border-bottom: none;
}
.info {
  flex: 1;
}
.title {
  font-size: 14px;
}
.time {
  font-size: 12px;
  color: var(--text-sub);
  margin-top: 4px;
}
.amount {
  font-size: 16px;
  font-weight: 600;
  color: #ff2d55;
}
</style>
