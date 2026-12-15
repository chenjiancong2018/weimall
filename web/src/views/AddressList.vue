<script setup>
import { ref, onMounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { showConfirmDialog, showSuccessToast } from 'vant';
import { addressApi } from '../api';
import SkeletonList from '../components/SkeletonList.vue';

const router = useRouter();
const route = useRoute();
const list = ref([]);
const loading = ref(false);
const isSelect = route.query.select === '1';
const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/checkout';

async function load() {
  loading.value = true;
  try {
    list.value = await addressApi.list();
  } catch (e) {
    // 拦截器已处理
  } finally {
    loading.value = false;
  }
}

function choose(a) {
  if (isSelect) {
    router.replace({path:redirect,query:{addr:a.id,deal:route.query.deal}});
    return;
  }
}

function add() {
  router.push({ path: '/address-edit', query: isSelect ? { select: '1', redirect } : {} });
}

function edit(a) {
  router.push({ path: '/address-edit', query: { id: a.id, ...(isSelect ? { select: '1', redirect } : {}) } });
}

async function remove(a) {
  try {
    await showConfirmDialog({ title: '提示', message: '确定删除该地址吗？' });
  } catch (e) {
    return;
  }
  try {
    await addressApi.remove(a.id);
    showSuccessToast('已删除');
    load();
  } catch (e) {
    // 拦截器已处理
  }
}

onMounted(load);
</script>

<template>
  <div class="page">
    <van-nav-bar :title="isSelect ? '选择收货地址' : '收货地址'" left-arrow fixed placeholder @click-left="router.back()" />

    <div v-if="loading" class="loading">
      <SkeletonList type="row" :count="4" />
    </div>

    <div v-else-if="list.length === 0" class="empty-wrap">
      <van-empty description="还没有收货地址" />
    </div>

    <div v-else class="addr-list">
      <div v-for="a in list" :key="a.id" class="addr card" :class="{ selectable: isSelect }" @click="choose(a)">
        <div class="addr-info">
          <div class="addr-top">
            <span class="name">{{ a.name }}</span>
            <span class="phone">{{ a.phone }}</span>
            <van-tag v-if="a.is_default" type="danger" plain>默认</van-tag>
          </div>
          <div class="detail">{{ [a.province, a.city, a.district, a.detail].filter(Boolean).join(' ') }}</div>
        </div>
        <div class="addr-ops" @click.stop>
          <van-icon name="edit" @click="edit(a)" />
          <van-icon name="delete-o" @click="remove(a)" />
        </div>
      </div>
    </div>

    <div class="footer-btn">
      <van-button round block type="primary" color="var(--primary)" @click="add">新增收货地址</van-button>
    </div>
  </div>
</template>

<style scoped>
.loading {
  padding: 60px 0;
  text-align: center;
}
.addr-list {
  padding: 8px;
}
.addr {
  display: flex;
  align-items: center;
  padding: 14px 12px;
  margin-bottom: 8px;
}
.addr.selectable {
  cursor: pointer;
}
.addr-info {
  flex: 1;
}
.addr-top {
  display: flex;
  align-items: center;
  gap: 8px;
}
.name {
  font-size: 15px;
  font-weight: 600;
}
.phone {
  font-size: 13px;
  color: var(--text-sub);
}
.detail {
  font-size: 13px;
  color: var(--text-sub);
  margin-top: 6px;
  line-height: 18px;
}
.addr-ops {
  display: flex;
  gap: 16px;
  color: var(--text-sub);
  font-size: 20px;
  padding-left: 12px;
}
.footer-btn {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  padding: 10px 16px calc(10px + env(safe-area-inset-bottom));
  background: var(--card-bg);
}
</style>
