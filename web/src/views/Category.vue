<script setup>
import { ref, watch, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { categoryApi, goodsApi } from '../api';
import { resolveImage } from '../utils/format';

const route = useRoute();
const router = useRouter();

const categories = ref([]);
const activeCategory = ref(0); // 0 表示「全部」或默认第一个分类
const goods = ref([]);
const loading = ref(true);
const content = ref(null);
let revision = 0;
const finished = ref(false);
const page = ref(1);
const pageSize = 20;
const total = ref(0);

const keyword = ref(route.query.keyword || '');
// 首页宫格可直接带排序进来：?sort=sales / price_asc / price_desc
const SORT_VALUES = ['sales', 'price_asc', 'price_desc'];
const sort = ref(SORT_VALUES.includes(route.query.sort) ? route.query.sort : '');

// 排序选项
const sortOptions = [
  { label: '综合', value: '' },
  { label: '销量', value: 'sales' },
  { label: '价格', value: 'price' },
];

// 是否搜索模式
const isSearch = () => !!keyword.value;

async function loadCategories() {
  try {
    const cats = await categoryApi.list();
    categories.value = [{ id: 0, name: '全部商品' }, ...(cats || [])];
    // 无 keyword 时默认选中第一个分类
    if (cats.length && activeCategory.value === 0 && !isSearch() && !sort.value) {
      activeCategory.value = cats[0].id;
    }
  } catch (e) {
    // 拦截器已处理
  }
}

async function loadGoods(reset = true) {
  if (reset) {
    revision++;
    if (content.value) content.value.scrollTop = 0;
    page.value = 1;
    finished.value = false;
    goods.value = [];
  }
  const current = revision;
  if (finished.value) return;
  loading.value = true;
  try {
    const params = { page: page.value, pageSize };
    if (isSearch()) {
      params.keyword = keyword.value;
    } else if (activeCategory.value) {
      params.category_id = activeCategory.value;
    }
    if (sort.value) params.sort = sort.value;
    const data = await goodsApi.list(params);
    if (current !== revision) return;
    const list = data.list || [];
    if (reset) {
      goods.value = list;
    } else {
      goods.value = goods.value.concat(list);
    }
    total.value = data.total || 0;
    if (goods.value.length >= total.value || list.length < pageSize) {
      finished.value = true;
    } else {
      page.value += 1;
    }
  } catch (e) {
    if (current === revision) finished.value = true;
  } finally {
    if (current === revision) loading.value = false;
  }
}

function onLoad() {
  loadGoods(false);
}

function selectCategory(id) {
  if (activeCategory.value === id && !keyword.value) return;
  activeCategory.value = id;
  // 切换分类时清空搜索关键词
  if (keyword.value) {
    keyword.value = '';
    router.replace('/category');
  }
  loadGoods(true);
}

// 切换排序（价格点击切换升降序）
function selectSort(val) {
  if (val === 'price') {
    sort.value = sort.value === 'price_asc' ? 'price_desc' : 'price_asc';
  } else {
    sort.value = sort.value === val ? '' : val;
  }
  loadGoods(true);
}

function goDetail(id) {
  router.push(`/goods/${id}`);
}

// 监听路由 query 变化（从首页搜索进入）
watch(
  () => route.query.keyword,
  (kw) => {
    const next = kw || '';
    if (next !== keyword.value) {
      keyword.value = next;
      loadGoods(true);
    }
  }
);

// 监听排序参数变化（首页宫格「今日爆款」等入口）
watch(
  () => route.query.sort,
  (s) => {
    const next = SORT_VALUES.includes(s) ? s : '';
    if (next !== sort.value) {
      sort.value = next;
      loadGoods(true);
    }
  }
);

onMounted(async () => {
  await loadCategories();
  loadGoods(true);
});
</script>

<template>
  <div class="page category-page">
    <header v-if="!isSearch()" class="catalog-head"><b>全部分类</b>
      <button @click="router.push('/?search=1')"><van-icon name="search" /> 搜索商品</button>
    </header>
    <van-nav-bar
      v-if="isSearch()"
      title="搜索结果"
      left-arrow
      fixed
      placeholder
      @click-left="router.back()"
    />

    <div class="category-body">
      <!-- 左侧分类栏 -->
      <div class="sidebar">
        <div
          v-for="c in categories"
          :key="c.id"
          class="side-item"
          :class="{ active: activeCategory === c.id }"
          @click="selectCategory(c.id)"
        >
          {{ c.name }}
        </div>
      </div>

      <!-- 右侧商品列表 -->
      <div ref="content" class="content">
        <div v-if="isSearch()" class="search-tip">「{{ keyword }}」共 {{ total }} 件商品</div>

        <!-- 排序栏 -->
        <div class="sort-bar">
          <span
            v-for="s in sortOptions"
            :key="s.value"
            class="sort-item"
            :class="{ active: sort === s.value || (s.value === 'price' && sort.startsWith('price_')) }"
            @click="selectSort(s.value)"
          >
            {{ s.label }}
            <van-icon v-if="s.value === 'price'" :name="sort === 'price_desc' ? 'arrow-down' : 'arrow-up'" size="10" />
          </span>
        </div>

        <van-list
          v-model:loading="loading"
          :finished="finished"
          finished-text="没有更多了"
          @load="onLoad"
        >
          <div v-for="g in goods" :key="g.id" class="goods-item" @click="goDetail(g.id)">
            <img v-lazy="resolveImage(g.cover)" :alt="g.name" />
            <div class="g-info">
              <div class="g-name">{{ g.name }}</div>
              <div class="g-spec ellipsis">{{ g.spec || g.intro }}</div>
              <div class="g-price">
                <span class="price"><span class="price-symbol">¥</span>{{ g.priceText }}<small v-if="!g.stock"> 已售罄</small><small v-else-if="g.variant_count"> 起</small></span>
                <span class="g-sales">销量 {{ g.sales }}</span>
              </div>
            </div>
          </div>
          <div v-if="!loading && goods.length === 0" class="empty-wrap">
            <van-empty description="暂无相关商品" />
          </div>
        </van-list>
      </div>
    </div>
  </div>
</template>

<style scoped>
.category-page {
  padding-bottom: 60px;
}
.category-body {
  display: flex;
  height: calc(100vh - 60px);
}
.sidebar {
  width: 90px;
  background: var(--bg);
  overflow-y: auto;
  flex-shrink: 0;
}
.side-item {
  padding: 16px 8px;
  font-size: 13px;
  text-align: center;
  color: var(--text-main);
  position: relative;
}
.side-item.active {
  background: var(--card-bg);
  color: var(--primary);
  font-weight: 600;
}
.side-item.active::before {
  content: '';
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 3px;
  height: 20px;
  background: var(--primary);
  border-radius: 0 2px 2px 0;
}
.content {
  flex: 1;
  overflow-y: auto;
  background: var(--card-bg);
  padding: 0 10px;
}
.search-tip {
  font-size: 12px;
  color: var(--text-sub);
  padding: 10px 2px 4px;
}
.sort-bar {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 8px 2px;
  border-bottom: 1px solid var(--border);
}
.sort-item {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 13px;
  color: var(--text-main);
}
.sort-item.active {
  color: var(--primary);
  font-weight: 600;
}
.goods-item {
  display: flex;
  gap: 10px;
  padding: 10px 0;
  border-bottom: 1px solid var(--border);
}
.goods-item img {
  width: 90px;
  height: 90px;
  border-radius: 6px;
  object-fit: cover;
  flex-shrink: 0;
}
.g-info {
  flex: 1;
  min-width: 0;
}
.g-name {
  font-size: 14px;
  line-height: 20px;
  height: 40px;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.g-spec {
  font-size: 12px;
  color: var(--text-sub);
  margin: 4px 0;
}
.g-price {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}
.g-price .price {
  font-size: 16px;
}
.g-sales {
  font-size: 11px;
  color: var(--text-sub);
}
</style>
