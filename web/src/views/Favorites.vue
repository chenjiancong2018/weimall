<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { showConfirmDialog, showSuccessToast } from 'vant';
import { favoriteApi } from '../api';
import { resolveImage } from '../utils/format';
import SkeletonList from '../components/SkeletonList.vue';

const router = useRouter();
const list = ref([]);
const loading = ref(false);

async function load() {
  loading.value = true;
  try {
    list.value = await favoriteApi.list();
  } catch (e) {
    // 拦截器已处理
  } finally {
    loading.value = false;
  }
}

function goDetail(id) {
  router.push(`/goods/${id}`);
}

async function remove(it) {
  try {
    await showConfirmDialog({ title: '提示', message: '确定取消收藏吗？' });
  } catch (e) {
    return;
  }
  try {
    await favoriteApi.remove(it.goods_id);
    showSuccessToast('已取消收藏');
    load();
  } catch (e) {
    // 拦截器已处理
  }
}

onMounted(load);
</script>

<template>
  <div class="page">
    <van-nav-bar title="我的收藏" left-arrow fixed placeholder @click-left="router.back()" />

    <div v-if="loading" class="loading">
      <SkeletonList type="row" :count="4" />
    </div>

    <div v-else-if="list.length === 0" class="empty-wrap">
      <van-empty description="还没有收藏的商品" ><router-link class="empty-link" to="/category">去挑选好物</router-link></van-empty>
    </div>

    <div v-else class="fav-list">
      <div v-for="it in list" :key="it.id" class="fav card" @click="goDetail(it.goods_id)">
        <img :src="resolveImage(it.cover)" :alt="it.name" loading="lazy" />
        <div class="fav-info">
          <div class="name">{{ it.name }}</div>
          <div class="price-row">
            <span class="price"><span class="price-symbol">¥</span>{{ it.priceText }}</span>
          </div>
        </div>
        <van-icon name="delete-o" class="del" @click.stop="remove(it)" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.loading {
  padding: 60px 0;
  text-align: center;
}
.fav-list {
  padding: 8px;
}
.fav {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px;
  margin-bottom: 8px;
}
.fav img {
  width: 70px;
  height: 70px;
  border-radius: 6px;
  object-fit: cover;
  flex-shrink: 0;
}
.fav-info {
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
.price-row {
  margin-top: 6px;
}
.del {
  color: var(--text-sub);
  font-size: 20px;
  padding: 8px;
}
</style>
