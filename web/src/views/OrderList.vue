<script setup>
import RefundPanel from '../components/RefundPanel.vue';
import PaymentDeadline from '../components/PaymentDeadline.vue';
import { ref, onMounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { showToast, showSuccessToast, showConfirmDialog } from 'vant';
import { orderApi, cartApi } from '../api';
import { resolveImage, orderStatusText } from '../utils/format';
import SkeletonList from '../components/SkeletonList.vue';

const router = useRouter();
const route = useRoute();
const orders = ref([]);
const loading = ref(false); // 首屏骨架屏
const listLoading = ref(false); // van-list 触底加载
const finished = ref(false);
const page = ref(1);
const PAGE_SIZE = 10;

// 状态筛选 tab（key 与订单 status 一致，all 为全部）
const tabs = [
  { key: 'all', name: '全部' },
  { key: 'pending', name: '待付款' },
  { key:'grouping',name:'待成团' },
  { key: 'paid', name: '待发货' },
  { key: 'shipping', name: '待收货' },
  { key: 'comment', name: '待评价' },
  { key: 'done', name: '已完成' },
  { key: 'refunds', name: '售后记录' },
  { key: 'canceled', name: '已取消' },
];
const active = ref((route.query.status) || 'all');

// 分页加载：首屏取第 1 页，触底追加下一页
let requestId = 0;
async function load(reset = true) {
  const current = ++requestId;
  if (reset) {
    page.value = 1;
    finished.value = false;
    orders.value = [];
    loading.value = true;
  }
  try {
    const res = await orderApi.list({ status: active.value, page: page.value, pageSize: PAGE_SIZE });
    if (current !== requestId) return;
    const list = res.list || [];
    orders.value = page.value === 1 ? list : orders.value.concat(list);
    finished.value = !res.hasMore;
    if (res.hasMore) page.value += 1;
  } catch (e) {
    if (current === requestId) finished.value = true;
  } finally {
    if (current === requestId) {
      loading.value = false;
      listLoading.value = false;
    }
  }
}

function onLoadMore() {
  if (finished.value) {
    listLoading.value = false;
    return;
  }
  listLoading.value = true;
  load(false);
}

function onTab(key) {
  if (active.value === key) return;
  active.value = key;
  router.replace({ path: '/orders', query: key === 'all' ? {} : { status: key } });
  load();
}

function goDetail(id) {
  router.push(`/checkout?orderId=${id}`);
}

const paying = ref(null);
async function pay(o) {
  if (paying.value) return;
  paying.value = o.id;
  try {
    await orderApi.pay(o.id);
    showSuccessToast(o.promotion?.kind==='team'?'已参团，请在全部订单查看进度':'支付成功');
  } catch {
    // 请求失败后也刷新，避免继续展示已超时的支付按钮。
  } finally {
    await load();
    paying.value = null;
  }
}

async function cancel(o) {
  try {
    await showConfirmDialog({ title: '提示', message: '确定取消该订单吗？' });
  } catch (e) { return; }
  try {
    await orderApi.cancel(o.id);
    showSuccessToast('订单已取消');
    load();
  } catch (e) { /* 拦截器已处理 */ }
}

async function receive(o) {
  try {
    await showConfirmDialog({ title: '提示', message: '确认已收到货物？' });
  } catch (e) { return; }
  try {
    await orderApi.receive(o.id);
    showSuccessToast('已确认收货');
    load();
  } catch (e) { /* 拦截器已处理 */ }
}

const reviewing = ref(null);
const rating = ref(0);
const content = ref('');
const buying = ref(null);

function review(order) {
  rating.value = 0;
  content.value = '';
  reviewing.value = order;
}

async function confirmReview(action) {
  if (action !== 'confirm') return true;
  if (!rating.value) {
    showToast('请先选择星级');
    return false;
  }
  try {
    await orderApi.review(reviewing.value.id, { rating: rating.value, content: content.value.trim() });
    showSuccessToast('评价成功');
    load();
    return true;
  } catch {
    return false;
  }
}

async function repurchase(order) {
  if (buying.value !== null) return;
  buying.value = order.id;
  try {
    const results = await Promise.allSettled(order.items.map(({ goods_id, variant_id, quantity }) =>
      cartApi.add({ goods_id, variant_id, quantity })
    ));
    const count = results.filter(result => result.status === 'fulfilled').length;
    if (!count) return showToast('未能加购，请检查商品状态和库存');
    showToast(count === results.length ? '已按原数量加入购物车' : '部分商品未能加购，请核对购物车');
    await router.push('/cart');
  } finally {
    buying.value = null;
  }
}

onMounted(() => load());
</script>

<template>
  <div class="page">
    <van-nav-bar title="我的订单" left-arrow fixed placeholder @click-left="router.back()" />

    <van-dialog :show="!!reviewing" title="评价订单" show-cancel-button
      confirm-button-text="提交评价" :before-close="confirmReview"
      @update:show="visible => { if (!visible) reviewing = null }">
      <div class="review-form">
        <p>评分和评语将用于本单全部商品</p>
        <van-rate v-model="rating" :size="30" :gutter="12" color="#ed7829" />
        <van-field v-model="content" type="textarea" rows="3" maxlength="300"
          show-word-limit placeholder="分享使用感受（选填）" />
      </div>
    </van-dialog>

    <!-- 状态 tab -->
    <van-tabs :active="active" sticky @change="onTab">
      <van-tab v-for="t in tabs" :key="t.key" :name="t.key" :title="t.name" />
    </van-tabs>

    <div v-if="loading" class="loading">
      <SkeletonList type="row" :count="4" />
    </div>

    <div v-else-if="orders.length === 0" class="empty-wrap">
      <van-empty description="暂无订单" ><router-link class="empty-link" to="/category">去逛商城</router-link></van-empty>
    </div>

    <van-list
      v-else
      v-model:loading="listLoading"
      :finished="finished"
      finished-text="没有更多订单了"
      @load="onLoadMore"
    >
      <div class="order-list">
        <div v-for="o in orders" :key="o.id" class="order card">
        <div class="order-top" @click="goDetail(o.id)">
          <span class="order-no">{{ o.order_no }}</span>
          <span class="order-status">{{ orderStatusText(o.status) }}</span>
        </div>
        <PaymentDeadline :order="o" @expired="load()" />
        <div v-for="it in o.items" :key="it.id" class="order-item" @click="goDetail(o.id)">
          <img :src="resolveImage(it.cover)" :alt="it.name" loading="lazy" />
          <div class="oi-info">
            <div class="oi-name">{{ it.name }}</div>
            <small>{{ it.spec }}</small>
            <div class="oi-price">
              <span class="price"><span class="price-symbol">¥</span>{{ it.priceText }}</span>
              <span class="oi-qty">×{{ it.quantity }}</span>
            </div>
          </div>
        </div>
        <div class="order-bottom">
          <span>共{{ o.items.reduce((sum, item) => sum + item.quantity, 0) }} 件</span>
          <span>合计：<span class="price">¥{{ o.payText || o.totalText }}</span></span>
        </div>
        <RefundPanel :order="o" @changed="load()" />
        <!-- 操作按钮 -->
        <div class="order-actions">
          <template v-if="o.status === 'pending'">
            <van-button size="mini" plain type="danger" @click="cancel(o)">取消订单</van-button>
            <van-button size="mini" type="danger" :loading="paying === o.id" @click="pay(o)">去支付</van-button>
          </template>
          <template v-else-if="o.status === 'shipping'">
            <van-button size="mini" type="danger" @click="receive(o)">确认收货</van-button>
          </template>
          <template v-else-if="o.status === 'comment'">
            <van-button size="mini" type="warning" @click="review(o)">评价</van-button>
          </template>
          <template v-else-if="['done','canceled','refunded'].includes(o.status)">
            <van-button size="mini" plain :loading="buying === o.id" @click="repurchase(o)">再次购买</van-button>
          </template>
        </div>
        </div>
      </div>
    </van-list>
  </div>
</template>

<style scoped>
.review-form { text-align: center; padding: 8px 16px 12px; }
.review-form p { font-size: 13px; color: #666; }
.review-form .van-field { margin-top: 14px; background: #f7f8fa; border-radius: 10px; }
.loading {
  padding: 60px 0;
  text-align: center;
}
.order-list {
  padding: 8px;
}
.order {
  margin: 8px 0;
}
.order-top {
  display: flex;
  justify-content: space-between;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border);
  font-size: 13px;
}
.order-no {
  color: var(--text-sub);
}
.order-status {
  color: var(--primary);
  font-weight: 600;
}
.order-item {
  display: flex;
  gap: 10px;
  padding: 10px 0;
}
.order-item img {
  width: 60px;
  height: 60px;
  border-radius: 6px;
  object-fit: cover;
}
.oi-info {
  flex: 1;
  min-width: 0;
}
.oi-name {
  font-size: 13px;
  line-height: 18px;
  height: 36px;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.oi-price {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 4px;
}
.oi-qty {
  font-size: 12px;
  color: var(--text-sub);
}
.order-bottom {
  display: flex;
  justify-content: space-between;
  padding-top: 8px;
  border-top: 1px solid var(--border);
  font-size: 13px;
}
.order-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 10px;
}
</style>
