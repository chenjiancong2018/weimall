<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { showConfirmDialog, showSuccessToast } from 'vant';
import { footprintApi } from '../api';
import { resolveImage } from '../utils/format';
import SkeletonList from '../components/SkeletonList.vue';

const router = useRouter();
const list = ref([]);
const loading = ref(false);

async function load() {
  loading.value = true;
  try {
    list.value = await footprintApi.list();
  } catch (e) {
    // 拦截器已处理
  } finally {
    loading.value = false;
  }
}

function goDetail(id) {
  router.push(`/goods/${id}`);
}

onMounted(load);
</script>

<template>
  <div class="page">
    <van-nav-bar title="我的足迹" left-arrow fixed placeholder @click-left="router.back()" />

    <div v-if="loading" class="loading">
      <SkeletonList type="row" :count="4" />
    </div>

    <div v-else-if="list.length === 0" class="empty-wrap">
      <van-empty description="还没有浏览足迹" ><router-link class="empty-link" to="/">随便逛逛</router-link></van-empty>
    </div>

    <div v-else class="fp-list">
      <div v-for="it in list" :key="it.id" class="fp card" @click="goDetail(it.goods_id)">
        <img :src="resolveImage(it.cover)" :alt="it.name" loading="lazy" />
        <div class="fp-info">
          <div class="name">{{ it.name }}</div>
          <div class="meta">
            <span class="price"><span class="price-symbol">¥</span>{{ it.priceText }}</span>
            <span class="time">{{ it.created_at }}</span>
          </div>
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
.fp-list {
  padding: 8px;
}
.fp {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px;
  margin-bottom: 8px;
}
.fp img {
  width: 70px;
  height: 70px;
  border-radius: 6px;
  object-fit: cover;
  flex-shrink: 0;
}
.fp-info {
  flex: 1;
  min-width: 0;
}
.name {
  font-size: 14px;
  line-height: 20px;
  height: 40px;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 6px;
}
.time {
  font-size: 12px;
  color: var(--text-sub);
}
</style>
