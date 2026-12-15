<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { showSuccessToast, showToast } from 'vant';
import { couponApi } from '../api';
import { fenToYuan } from '../utils/format';
import SkeletonList from '../components/SkeletonList.vue';

const router = useRouter();
const list = ref([]);
const loading = ref(false);
const claiming = ref(null);

async function load() {
  loading.value = true;
  try {
    list.value = await couponApi.templates();
  } catch (e) {
    // 拦截器已处理
  } finally {
    loading.value = false;
  }
}

async function claim(t) {
  if (claiming.value) return;
  claiming.value = t.id;
  try {
    await couponApi.claim(t.id);
    showSuccessToast('领取成功');
    load();
  } catch (e) {
    // 拦截器已处理
  } finally {
    claiming.value = null;
  }
}

onMounted(load);
</script>

<template>
  <div class="page">
    <van-nav-bar title="领券中心" left-arrow fixed placeholder @click-left="router.back()" />

    <div v-if="loading" class="loading">
      <SkeletonList type="row" :count="4" />
    </div>

    <div v-else-if="list.length === 0" class="empty-wrap">
      <van-empty description="暂无可领取的优惠券" ><router-link class="empty-link" to="/">返回首页</router-link></van-empty>
    </div>

    <div v-else class="coupon-list">
      <div v-for="t in list" :key="t.id" class="coupon card">
        <div class="coupon-left">
          <div class="amount">¥{{ fenToYuan(t.amount) }}</div>
          <div class="desc">满 {{ fenToYuan(t.min_amount) }} 可用</div>
        </div>
        <div class="coupon-right">
          <div class="title">{{ t.title }}</div>
          <div class="meta">每人限领 {{ t.limit_per_user }} 张</div>
        </div>
        <van-button
          size="small"
          round
          type="primary"
          color="var(--primary)"
          :disabled="t.claimed || t.remaining <= 0"
          :loading="claiming === t.id"
          @click="claim(t)"
        >
          {{ t.claimed ? '已领取' : t.remaining <= 0 ? '已抢光' : '立即领取' }}
        </van-button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.loading {
  padding: 60px 0;
  text-align: center;
}
.coupon-list {
  padding: 8px;
}
.coupon {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px;
  margin-bottom: 10px;
}
.coupon-left {
  width: 90px;
  flex-shrink: 0;
  background: linear-gradient(135deg, var(--primary), var(--price));
  color: #fff;
  border-radius: 6px;
  text-align: center;
  padding: 14px 0;
}
.amount {
  font-size: 20px;
  font-weight: 700;
}
.desc {
  font-size: 11px;
  opacity: 0.9;
  margin-top: 4px;
}
.coupon-right {
  flex: 1;
  min-width: 0;
}
.title {
  font-size: 14px;
  font-weight: 600;
}
.meta {
  font-size: 12px;
  color: var(--text-sub);
  margin-top: 6px;
}
</style>
