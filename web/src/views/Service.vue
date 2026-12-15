<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { serviceApi } from '../api';
import SkeletonList from '../components/SkeletonList.vue';

const router = useRouter();
const list = ref([]);
const loading = ref(false);
const active = ref([]);

async function load() {
  loading.value = true;
  try {
    list.value = await serviceApi.faq();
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
    <van-nav-bar title="在线客服" left-arrow fixed placeholder @click-left="router.back()" />

    <div class="service-banner card">
      <van-icon name="service-o" size="40" color="var(--primary)" />
      <div class="banner-text">
        <div class="title">微商城客服中心</div>
        <div class="sub">服务时间 9:00 - 22:00</div>
      </div>
    </div>

    <div v-if="loading" class="loading">
      <SkeletonList type="row" :count="4" />
    </div>

    <div v-else class="faq card">
      <div class="faq-title">常见问题</div>
      <van-collapse v-model="active">
        <van-collapse-item v-for="(it, i) in list" :key="i" :title="it.q" :name="i">
          <div class="answer">{{ it.a }}</div>
        </van-collapse-item>
      </van-collapse>
    </div>
  </div>
</template>

<style scoped>
.service-banner {
  margin: 8px;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 20px 16px;
}
.banner-text .title {
  font-size: 16px;
  font-weight: 600;
}
.banner-text .sub {
  font-size: 12px;
  color: var(--text-sub);
  margin-top: 6px;
}
.loading {
  padding: 60px 0;
  text-align: center;
}
.faq {
  margin: 8px;
  padding: 12px;
}
.faq-title {
  font-size: 15px;
  font-weight: 600;
  margin-bottom: 8px;
}
.answer {
  font-size: 13px;
  color: var(--text-sub);
  line-height: 20px;
}
</style>
