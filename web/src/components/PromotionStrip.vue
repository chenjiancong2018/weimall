<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { promotions } from '../api';

const list = ref([]);
const money = n => (n / 100).toFixed(2);
let timer;
let revision = 0;
async function load() {
  const id = ++revision;
  try {
    const data = await promotions();
    if (id !== revision) return;
    list.value = data.campaigns.map(c => ({ ...c, left: c.ends - data.now }));
  } catch { /* 促销信息不影响商品浏览 */ }
}
onMounted(() => {
  load();
  timer = setInterval(load, 60000);
});
onBeforeUnmount(() => { revision++; clearInterval(timer); });
</script>

<template>
  <div v-if="list.length" class="campaigns">
    <div v-for="c in list" :key="c.id" class="campaign">
      <div>
        <strong>{{ c.title }}</strong>
        <div>{{ c.kind === 'new' ? '首单专享' : '全店活动' }} ·
          {{ c.minimum ? '满 ¥' + money(c.minimum) : '无门槛' }}
          {{ c.kind === 'percent' ? '减 ' + c.value + '%' : '减 ¥' + money(c.value) }}
        </div>
      </div>
      <div>距离结束<van-count-down :time="c.left" :format="c.left >= 86400000 ? 'DD 天 HH:mm:ss' : 'HH:mm:ss'" @finish="load" /></div>
    </div>
    <small>活动不叠加，结算时自动比较优惠方案</small>
  </div>
</template>

<style scoped>
.campaigns { background:linear-gradient(110deg,#fff1df,#fff7f4); padding:10px 15px; color:#95341d; }
.campaign { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:6px 0; font-size:12px; line-height:1.8; }
.campaign strong { font-size:15px; overflow-wrap:anywhere; }
.campaign > div:last-child { text-align:right; flex-shrink:0; }
.campaign :deep(.van-count-down) { color:#b12515; font-weight:700; }
</style>
