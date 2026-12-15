<script setup>
import Deals from '../components/Deals.vue';
import PromotionStrip from '../components/PromotionStrip.vue';
import { ref, onMounted, watch, nextTick } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { showToast, showConfirmDialog } from 'vant';
import { homeApi, searchApi } from '../api';
import { resolveImage } from '../utils/format';
import { getToken } from '../api/request';
import GoodsCard from '../components/GoodsCard.vue';
import SkeletonList from '../components/SkeletonList.vue';

const router = useRouter();
const route = useRoute();
const searchInput = ref(null);

const loading = ref(false);
const layout = ref({});
const banners = ref([]);
const newGoods = ref([]);
const hotGoods = ref([]);
const hotWords = ref([]);

const keyword = ref('');
const keywordFocused = ref(false);

const autoplay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 6500;
const shortcuts = [
  ['热销榜', 'fire-o', '/category?sort=sales'],
  ['领优惠券', 'coupon-o', '/coupon-center'],
  ['签到积分', 'calendar-o', '/points'],
  ['我的订单', 'orders-o', '/orders'],
  ['在线客服', 'service-o', '/service'],
];

async function load() {
  loading.value = true;
  try {
    const data = await homeApi.get();
    layout.value = data.layout || {};
    banners.value = data.banners || [];
    newGoods.value = data.newGoods || [];
    hotGoods.value = data.hotGoods || [];
  } catch (e) {
    // 拦截器已 toast
  } finally {
    loading.value = false;
  }
  // 热门搜索词（失败静默）
  searchApi.hot().then((r) => { hotWords.value = Array.isArray(r) ? r : []; }).catch(() => {});
}

const suggestions = ref([]);
const history = ref([]);

async function focusSearch() {
  keywordFocused.value = true;
  if (!getToken()) return;
  try { history.value = await searchApi.history(); } catch { history.value = []; }
}

watch([keyword, keywordFocused], ([value, focused], _, cleanup) => {
  suggestions.value = [];
  if (!focused || !value.trim()) return;
  let active = true;
  const timer = setTimeout(async () => {
    try {
      const rows = await searchApi.suggest(value.trim());
      if (active) suggestions.value = rows;
    } catch { /* 请求错误由拦截器提示 */ }
  }, 220);
  cleanup(() => { active = false; clearTimeout(timer); });
});

async function clearHistory() {
  try {
    await showConfirmDialog({ title: '清空搜索历史', message: '确定清空当前账号的搜索记录吗？' });
    await searchApi.clearHistory();
    history.value = [];
  } catch { /* 取消时保留记录 */ }
}

function openSuggestion(item) {
  if (getToken()) searchApi.addHistory(keyword.value.trim()).catch(() => {});
  router.push('/goods/' + item.id);
}

function onSearch() {
  const kw = keyword.value.trim();
  if (!kw) return showToast('请输入商品名或品牌');
  // 记录搜索历史（登录用户）
  if (getToken()) searchApi.addHistory(kw).catch(() => {});
  router.push({ path: '/category', query: { keyword: kw } });
}
function onHotWord(w) {
  keyword.value = w;
  onSearch();
}
function goDetail(id) {
  router.push(`/goods/${id}`);
}
function onBannerClick(b) {
  if (b.link) return router.push(b.link);
  if (b.goods_id) goDetail(b.goods_id);
}

onMounted(async () => {
  await load();
  await nextTick();
  if (route.query.search) searchInput.value?.focus();
});
</script>

<template>
  <div class="page storefront">
    <!-- 骨架屏：首页数据加载中 -->
    <template v-if="loading">
      <SkeletonList type="card" :count="4" />
    </template>
    <template v-else>
    <header class="mast">
      <div class="brand"><span class="mark"><i /></span>微商城</div>
      <button @click="router.push('/favorites')"><van-icon name="like-o" size="19" /> 我的收藏</button>
    </header>
    <div class="search-bar">
      <van-search ref="searchInput"
        v-model="keyword"
        placeholder="搜索商品、品牌"
        shape="round"
        background="transparent"
        :clearable="true"
        show-action
        action-text="搜索"
        @focus="focusSearch"
        @blur="keywordFocused = false"
        @search="onSearch"
        maxlength="60"
        @clear="keyword = ''"
      >
        <template #action><button class="search-submit" @click="onSearch">搜索</button></template>
      </van-search>
      <div v-if="keywordFocused && suggestions.length" class="suggestions">
        <button v-for="item in suggestions" :key="item.id" @pointerdown.prevent @click="openSuggestion(item)">
          <van-icon name="search" /> {{ item.name }}
        </button>
      </div>
      <div v-if="keywordFocused && !keyword && history.length" class="hot-words">
        <div class="history-title">搜索历史<button @pointerdown.prevent @click="clearHistory">清空</button></div>
        <button v-for="w in history" :key="w" class="hot-word" @pointerdown.prevent @click="onHotWord(w)">{{ w }}</button>
      </div>
      <!-- 热门搜索词 -->
      <div v-if="hotWords.length" class="hot-words">
        <span v-for="w in hotWords" :key="w" class="hot-word" @click="onHotWord(w)">{{ w }}</span>
      </div>
    </div>

    <van-swipe v-if="layout.hero !== false || banners.length" class="hero" indicator-color="#fff" :autoplay="autoplay ? (layout.seconds || 6)*1000 : 0" lazy-render>
      <van-swipe-item v-if="layout.hero !== false">
        <button class="feature" @click="router.push('/category?sort=sales')">
          <span class="kicker">微商城精选</span>
          <strong>{{ layout.headline || '好物正当时' }}</strong>
          <span class="explore">逛逛热销榜 <van-icon name="arrow" /></span>
        </button>
      </van-swipe-item>
      <van-swipe-item v-for="b in banners" :key="b.id" @click="onBannerClick(b)">
        <img :src="resolveImage(b.image)" :alt="b.title || '商城轮播图'"  />
      </van-swipe-item>
    </van-swipe>
    <nav class="shortcuts">
      <button v-for="[label, icon, to] in shortcuts" :key="label" @click="router.push(to)">
        <van-icon :name="icon" />{{ label }}
      </button>
    </nav>
    <Deals />
    <PromotionStrip />
    <section v-for="(topic,i) in layout.topics" :key="i" class="topic">
      <div class="shelf"><h2>{{ topic.title }}</h2><small>精选 {{ topic.goods.length }} 件</small></div>
      <div class="goods-grid"><GoodsCard v-for="g in topic.goods" :key="g.id" :goods="g" /></div>
    </section>
    <template v-if="layout.hot !== false && hotGoods.length">
      <div class="shelf"><h2>人气热榜</h2>
        <button @click="router.push('/category?sort=sales')">更多热销 <van-icon name="arrow" /></button>
      </div>
      <div class="ranking">
        <button v-for="(g,i) in hotGoods" :key="g.id" @click="goDetail(g.id)">
          <div class="photo"><img v-lazy="resolveImage(g.cover)" :alt="g.name" /><b>{{ i+1 }}</b></div>
          <div class="ellipsis">{{ g.name }}</div>
          <span class="price"><small>¥</small>{{ g.priceText }}<small v-if="!g.stock"> 已售罄</small><small v-else-if="g.variant_count"> 起</small></span>
        </button>
      </div>
    </template>
    <template v-if="layout.fresh !== false && newGoods.length">
      <div class="shelf"><h2>每周上新</h2>
        <button @click="router.push('/category')">全部分类 <van-icon name="arrow" /></button>
      </div>
      <div class="goods-grid">
        <GoodsCard v-for="g in newGoods" :key="g.id" :goods="g" />
      </div>
    </template>
    </template>
  </div>
</template>

<style scoped>
.topic { margin-top:20px; padding:1px 12px 12px; border-radius:20px; background:linear-gradient(145deg,var(--mint),var(--tint)); }
.topic :deep(.goods-card:last-child:nth-child(odd)) { grid-column:1/-1; display:flex; align-items:center; }
.topic :deep(.goods-card:last-child:nth-child(odd) img) { width:36%; object-fit:contain; background:white; }
.topic :deep(.goods-card:last-child:nth-child(odd) .info) { flex:1; min-width:0; overflow-wrap:anywhere; }
.topic h2 { overflow-wrap:anywhere; min-width:0; }
.topic small { flex:none; color:var(--ink); margin-left:8px; }
.hero .feature strong { max-width:55%; overflow-wrap:anywhere; font-size:clamp(19px,5.6vw,26px); }
:global(html[data-theme=dark] .storefront .van-field__control) { color:var(--text-main); }

.search-bar button { border: 0; color: inherit; background: transparent; }
.search-bar .search-submit { color: var(--primary); font-weight: 600; }
.suggestions { padding: 0 14px; }
.suggestions button { width: 100%; padding: 12px 0; text-align: left; font-size: 14px; border-bottom: 1px solid var(--border); }
.history-title { display: flex; justify-content: space-between; width: 100%; margin-top: 8px; font-size: 14px; font-weight: 600; }
.history-title button { color: var(--text-sub); }
.search-bar .hot-word { background: var(--bg, #f5f6f8); max-width: 100%; overflow-wrap: anywhere; }
button { color:inherit; background:transparent; border:0; padding:0; cursor:pointer; }
.storefront { padding:0 16px calc(86px + env(safe-area-inset-bottom)); background:linear-gradient(170deg,var(--mint),transparent 345px),var(--bg); }
.mast,.brand,.mast button,.shelf,.shelf button,.explore { display:flex; align-items:center; }
.mast,.shelf { justify-content:space-between; }
.mast { padding:19px 0 15px; }
.brand { font-size:22px; font-weight:800; gap:10px; letter-spacing:1px; color:var(--ink); }
.mast button,.shelf button { font-size:12px; gap:5px; color:var(--ink); min-height:32px; }
.search-bar :deep(.van-search) { background:var(--card-bg)!important; border:1px solid var(--line); border-radius:25px; padding:4px 4px 4px 2px; box-shadow:0 4px 14px #16443506; }
.search-bar :deep(.van-search__content) { background:none; }
.search-bar :deep(.van-search__action) { padding:0; }
.search-bar .search-submit { border-radius:20px; background:var(--solid); color:white; padding:0 20px; line-height:34px; }
.hot-words { display:flex; flex-wrap:wrap; gap:7px; margin:10px 0; }
.hot-word { padding:6px 10px; font-size:12px; border-radius:10px; }
.suggestions { background:var(--card-bg); border-radius:14px; margin-top:6px; }
.hero { margin-top:15px; border-radius:20px; overflow:hidden; height:clamp(150px,42vw,205px); background:#105449; --van-swipe-indicator-inactive-background:white; }
.hero img { width:100%; height:100%; object-fit:cover; }
.hero :deep(.van-swipe__indicators) { left:22px; bottom:12px; transform:none; }
.hero :deep(.van-swipe__indicator) { width:5px; height:5px; }
.hero :deep(.van-swipe__indicator--active) { width:16px; border-radius:5px; }
.feature { display:flex; flex-direction:column; align-items:flex-start; justify-content:center; width:100%; height:100%; padding:0 0 13px 6%; color:#fffbeb;
  background:url('../styles/bags.svg') right center / 51% auto no-repeat, radial-gradient(ellipse at 94% 20%,#318f73,transparent 65%),linear-gradient(122deg,#103e38,#106653); }
.kicker { font-size:11px; letter-spacing:3px; color:#c3e7cb; }
.feature strong { font-size:clamp(23px,7vw,34px); letter-spacing:.03em; margin:6px 0 15px; font-family:'Songti SC',SimSun,serif; }
.explore { gap:6px; border-radius:22px; background:#ffe1ac; color:#223f31; padding:7px 13px; font-weight:600; font-size:12px; }
.shortcuts { display:grid; grid-template-columns:repeat(5,1fr); margin:20px -6px 4px; }
.shortcuts button { display:grid; justify-items:center; gap:8px; font-size:12px; }
.shortcuts .van-icon { font-size:24px; border-radius:16px; display:grid; place-items:center; width:46px; height:46px; background:#ffe5d9; color:#ce512a; }
.shortcuts button:nth-child(2) i { color:#a56a14; background:#faebc7; }
.shortcuts button:nth-child(3) i { color:#1a8068; background:#d7efe5; }
.shortcuts button:nth-child(4) i { color:#4167ac; background:#e1eaff; }
.shortcuts button:nth-child(5) i { color:#835e99; background:#f0e4f5; }
.shelf { margin:21px 0 10px; }
.shelf h2 { font-size:19px; margin:0; letter-spacing:.4px; }
.shelf button { color:var(--text-sub); }
.ranking { display:flex; gap:10px; overflow-x:auto; padding:0 0 4px; scrollbar-width:none; scroll-snap-type:x mandatory; }
.ranking button { text-align:left; flex:0 0 calc((100% - 20px)/3); min-width:0; border-radius:15px; background:var(--card-bg); padding:7px 7px 11px; overflow:hidden; scroll-snap-align:start; }
.photo { position:relative; }
.photo img { width:100%; aspect-ratio:1; object-fit:contain; display:block; border-radius:10px; }
.photo b { position:absolute; top:0; left:0; background:#436859; color:white; padding:2px 7px; font-size:12px; font-style:italic; border-radius:8px 3px 8px 3px; }
.ranking button:first-child b { background:#e66035; }
.ranking button:nth-child(2) b { background:#c58832; }
.ranking .ellipsis { font-size:13px; margin:7px 1px 5px; }
.ranking .price { font-size:15px; }
.ranking small { font-size:11px; }
@media(max-width:350px){.shortcuts button { font-size:11px; } .feature strong { font-size:21px; }}
</style>
