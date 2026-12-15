<script setup>
import PromotionStrip from '../components/PromotionStrip.vue';
import { ref, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { showToast, showSuccessToast, showImagePreview } from 'vant';
import { goodsApi, cartApi, favoriteApi, footprintApi } from '../api';
import { resolveImage, fenToYuan } from '../utils/format';
import { getToken } from '../api/request';
import { useCartStore } from '../store/cart';
import { useCheckoutStore } from '../store/checkout';

const route = useRoute();
const router = useRouter();
const cartStore = useCartStore();
const checkoutStore = useCheckoutStore();

const goodsId = route.params.id;
const goods = ref(null);
const missing = ref(false);
const album = computed(()=> (goods.value?.album?.length ? goods.value.album : [goods.value?.cover]).filter(Boolean).map(resolveImage));
function preview(startPosition){
  showImagePreview({ images:album.value, startPosition, closeable:true });
}
const loading = ref(false);
const submitting = ref(false);
const favorited = ref(false);
const reviews = ref({ list: [], count: 0, avg: 0 });

const variantId = ref(0);
const quantity = ref(1);
const options = computed(() => goods.value ? [
  { id: 0, name: goods.value.spec || '默认规格', price: goods.value.price, stock: goods.value.stock },
  ...goods.value.variants,
] : []);
const selected = computed(() => options.value.find(v => v.id === variantId.value) || options.value[0]);
const soldOut = computed(() => !goods.value?.on_sale || !selected.value?.stock);

const invalidQuantity = computed(()=>!Number.isSafeInteger(quantity.value) || quantity.value<1 || quantity.value>selected.value?.stock);
function login(){
  const redirect=router.resolve({path:route.path,query:{variant:variantId.value,qty:quantity.value}}).fullPath;
  router.push({path:'/login',query:{redirect}});
}
function choose(v) {
  if (!v.stock || v.id===variantId.value) return;
  variantId.value = v.id;
  quantity.value = 1;
  router.replace({ path: route.path, query: { variant: v.id } });
}

async function share() {
  const link = new URL(location.href);
  link.search = '';
  link.hash = '/goods/' + goodsId + '?variant=' + variantId.value;
  const url = link.href;
  try {
    if (navigator.share) return await navigator.share({ title: goods.value.name, url });
    await navigator.clipboard.writeText(url);
    showSuccessToast('商品链接已复制');
  } catch (error) {
    if (error.name !== 'AbortError') window.prompt('请复制商品链接', url);
  }
}

async function load() {
  missing.value = false;
  loading.value = true;
  try {
    goods.value = await goodsApi.detail(goodsId);
    const requested = options.value.find(v => v.id === Number(route.query.variant));
    const available = options.value.filter(v => v.stock > 0).sort((a, b) => a.price - b.price);
    variantId.value = (requested || available[0] || options.value[0]).id;
    const qty=Number(route.query.qty);
    quantity.value=Number.isSafeInteger(qty) && qty>0 ? Math.min(qty,selected.value.stock || 1) : 1;
    // 记录浏览足迹
    if (getToken()) footprintApi.add(goodsId).catch(() => {});
    // 查询收藏状态
    if (getToken()) {
      try {
        favorited.value = (await favoriteApi.status(goodsId)).favorited;
      } catch (e) { /* 忽略 */ }
    }
    // 加载商品评价（评分 + 列表）
    goodsApi.reviews(goodsId).then((r) => { reviews.value = r; }).catch(() => {});
  } catch (e) {
    missing.value = e.response?.status === 404;
  } finally {
    loading.value = false;
  }
}

function goBack() {
  // 有历史则返回，否则回分类页
  if (window.history.state?.back && !window.history.state.back.startsWith("/login")) {
    router.back();
  } else {
    router.replace('/category');
  }
}

function goCart() {
  if (!getToken()) {
    router.push({ path: '/login', query: { redirect: '/cart' } });
    return;
  }
  router.push('/cart');
}

async function addToCart() {
  if (!getToken()) {
    login();
    return;
  }
  if (soldOut.value || invalidQuantity.value || submitting.value) return;
  submitting.value = true;
  try {
    await cartApi.add({ goods_id: Number(goodsId), variant_id: variantId.value, quantity: quantity.value });
    showSuccessToast('已加入购物车');
    cartStore.refreshCount();
  } catch (e) {
    // 拦截器已 toast
  } finally {
    submitting.value = false;
  }
}

async function buyNow() {
  if (!getToken()) {
    login();
    return;
  }
  if (soldOut.value || invalidQuantity.value || submitting.value) return;
  // 立即购买：进入确认订单页
  checkoutStore.setBuyNow([{ goods_id: Number(goodsId), variant_id: variantId.value, quantity: quantity.value }]);
  router.push('/checkout');
}

async function toggleFavorite() {
  if (!getToken()) {
    login();
    return;
  }
  try {
    if (favorited.value) {
      await favoriteApi.remove(goodsId);
      favorited.value = false;
      showToast('已取消收藏');
    } else {
      await favoriteApi.add(goodsId);
      favorited.value = true;
      showSuccessToast('收藏成功');
    }
  } catch (e) {
    // 拦截器已 toast
  }
}

function onService() {
  router.push('/service');
}

onMounted(load);
</script>

<template>
  <div class="detail-page">
    <van-nav-bar class="detail-nav" title="商品详情" left-arrow fixed placeholder @click-left="goBack">
      <template #right><button v-if="goods" class="share" @click="share"><van-icon name="share-o" /> 分享</button></template>
    </van-nav-bar>

    <van-loading v-if="loading" class="loading" vertical>加载中...</van-loading>

    <van-empty v-if="!loading && !goods" :description="missing ? '商品已下架或不存在' : '商品加载失败'">
      <router-link v-if="missing" class="empty-link" to="/category">看看其他商品</router-link>
      <button v-else class="empty-link" @click="load">重新加载</button>
    </van-empty>
    <template v-if="goods">
      <!-- 图片轮播 -->
      <div class="album">
        <van-swipe indicator-color="var(--primary)">
          <van-swipe-item v-for="(img, i) in album" :key="i">
            <button class="zoom" aria-label="查看商品大图" @click="preview(i)"><img v-lazy="img" :alt="goods.name" /></button>
          </van-swipe-item>
          <template #indicator="{ active, total }"><span class="photo-count">{{ active+1 }} / {{ total }}</span></template>
        </van-swipe>
      </div>

      <!-- 商品信息 -->
      <div class="goods-main">
        <van-icon
          :name="favorited ? 'star' : 'star-o'"
          :color="favorited ? '#ffb300' : '#c8c9cc'"
          size="22"
          class="fav-icon"
          @click="toggleFavorite"
        />
        <div v-if="goods.is_new || goods.is_hot" class="tag-row">
          <van-tag v-if="goods.is_new" class="goods-tag" color="#14745e">新品</van-tag>
          <van-tag v-if="goods.is_hot" class="goods-tag" color="#dc5b2a">热卖</van-tag>
        </div>
        <h2 class="title">{{ goods.name }}</h2>
        <div class="price-row">
          <span class="price big"><span class="price-symbol">¥</span>{{ (selected.price / 100).toFixed(2) }}</span>
          <span v-if="!variantId && goods.original_price > selected.price" class="price-original">¥{{ goods.originalPriceText }}</span>
        </div>
        <div class="meta-row">
          <span>运费：{{ goods.freight > 0 ? '¥' + (goods.freight / 100).toFixed(2) : '免运费' }}</span>
          <span :class="{ scarce: soldOut || selected.stock <= 5 }">{{ !goods.on_sale ? '已下架' : soldOut ? '该规格已售罄' : selected.stock <= 5 ? '仅剩 ' + selected.stock + ' 件' : '库存 ' + selected.stock + ' 件' }}</span>
        </div>
      </div>

      <PromotionStrip />
      <section class="choices card">
        <strong>商品规格</strong>
        <div class="chips">
          <button v-for="v in options" :key="v.id" :aria-pressed="variantId === v.id" :disabled="!v.stock" @click="choose(v)">
            {{ v.name }} · {{ v.stock ? '¥'+fenToYuan(v.price) : '缺货' }}
          </button>
        </div>
        <div class="meta-row">
          <span>购买数量</span>
          <van-stepper v-model="quantity" integer :min="1" :max="Math.max(1, selected.stock)" :disabled="soldOut" />
        </div>
        <div v-if="!soldOut" class="subtotal">
          <span>商品小计 · 未计优惠和运费</span>
          <b>{{ invalidQuantity ? '请检查数量' : '¥'+fenToYuan(selected.price*quantity) }}</b>
        </div>
      </section>

      <!-- 发货地 / 保障 / 参数：参考图为三行纯文字栏（无箭头） -->
      <div class="info-rows">
        <div class="info-row"><span class="k">发货</span><span class="v">{{ goods.ship_from || '广东 深圳' }}</span></div>
        <div class="info-row"><span class="k">保障</span><span class="v">{{ goods.guarantee || '支持售后申请' }}</span></div>
        <div class="info-row">
          <span class="k">参数</span>
          <span class="v">规格: {{ selected.name }}　品牌: 微商城精选</span>
        </div>
      </div>

      <!-- 商品评价 -->
      <div class="reviews card" v-if="reviews.count > 0 || reviews.list.length > 0">
        <div class="reviews-head">
          <span class="section-title">商品评价</span>
          <span class="reviews-avg">
            <van-rate :model-value="reviews.avg" readonly allow-half size="14" color="#ffb300" />
            <span class="reviews-score">{{ reviews.avg.toFixed(1) }}</span>
            <span class="reviews-count">共{{ reviews.count }} 条</span>
          </span>
        </div>
        <div v-for="rv in reviews.list.slice(0, 3)" :key="rv.id" class="review-item">
          <div class="review-user">
            <img v-if="rv.avatar" v-lazy="resolveImage(rv.avatar)" class="review-avatar" alt="头像" />
            <span class="review-name">{{ rv.username || '匿名用户' }}</span>
            <van-rate :model-value="rv.rating" readonly size="12" color="#ffb300" />
          </div>
          <div class="review-content">{{ rv.content || '此用户没有填写评价内容' }}</div>
          <div class="review-time">{{ rv.created_at }}</div>
        </div>
      </div>

      <!-- 宝贝详情长图 -->
      <div class="section-title center"><span>宝贝详情</span></div>
      <div class="detail-images">
        <img
          v-for="(img, i) in goods.detail_images"
          :key="i"
          v-lazy="resolveImage(img)"
          :alt="goods.name"
         
        />
      </div>

      <!-- 底部栏：参考图为「客服/购物车 + 一枚胶囊形的黄橙→红双色按钮」 -->
      <div class="action-bar">
        <div class="ab-icon" @click="onService">
          <van-icon name="service-o" size="20" />
          <span>客服</span>
        </div>
        <div class="ab-icon" @click="goCart">
          <van-badge :content="cartStore.count || undefined" :max="99"><van-icon name="shopping-cart-o" size="20" /></van-badge>
          <span>购物车</span>
        </div>
        <div class="ab-buttons">
          <button class="ab-btn cart" :disabled="soldOut || invalidQuantity || submitting" @click="addToCart">
            加入购物车
          </button>
          <button class="ab-btn buy" :disabled="soldOut || invalidQuantity || submitting" @click="buyNow">
            {{ !goods.on_sale ? '已下架' : soldOut ? '已售罄' : '立即购买' }}
          </button>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.zoom { display:block; width:100%; border:0; padding:0; background:white; }
.photo-count { position:absolute; right:16px; bottom:14px; color:white; background:#102922b5; font-size:12px; padding:4px 11px; border-radius:18px; }
.chips button:disabled { opacity:.6; text-decoration:line-through; }
.choices .chips button { min-height:42px; }
.subtotal { display:flex; align-items:center; flex-wrap:wrap; justify-content:space-between; gap:6px; border-top:1px solid var(--line); margin-top:14px; padding-top:14px; color:var(--text-sub); font-size:12px; }
.subtotal b { color:var(--price); font-size:18px; }

.share { border: 0; background: transparent; color: var(--primary); font-size: 14px; }
.choices { padding: 15px; margin: 10px 0; font-size: 14px; }
.chips { display: flex; flex-wrap: wrap; gap: 8px; margin: 13px 0 18px; }
.chips button { border: 1px solid transparent; border-radius: 8px; padding: 9px 12px; background: #f4f5f7; color: #394150; overflow-wrap: anywhere; }
.chips button[aria-pressed=true] { border-color: #dc432f; color: #bc321d; background: #fff2ed; }
.scarce { color: #d44922; font-weight: 600; }
.detail-page {
  padding-bottom: 56px;
  background: var(--bg);
}
.loading {
  padding: 60px 0;
  text-align: center;
}
/* 导航栏：参考图为橙底白字 */
.detail-nav :deep(.van-nav-bar) {
  background: var(--primary);
}
.detail-nav :deep(.van-nav-bar__title) {
  color: #fff;
  font-weight: 600;
}
.detail-nav :deep(.van-icon) {
  color: #fff;
}
/* 主图通栏 375px（对齐参考图） */
.album img {
  width: 100%;
  height: 375px;
  display: block;
  object-fit: cover;
}
/* 商品信息：白底通栏，无卡片圆角；字号对齐参考图（标题 15px、价格 20px 居中） */
.goods-main {
  position: relative;
  background: var(--card-bg);
  padding: 12px 12px 0;
}
.tag-row {
  display: flex;
  gap: 6px;
  margin-bottom: 8px;
}
.goods-tag {
  height: 24px;
  padding: 0 8px;
  font-size: 13px;
  line-height: 24px;
  border-radius: 4px;
}
.title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  line-height: 21px;
  color: var(--text-main);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.fav-icon {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 2;
}
/* 价格单独一行、居中（参考图 ¥26.80 居中） */
.price-row {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 8px;
  padding: 12px 0 4px;
}
.price.big {
  font-size: 18px;
}
.price-row .price-original {
  font-size: 13px;
}
/* 运费 / 剩余：左右两栏、灰字 */
.meta-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
  color: var(--text-sub);
  padding: 13px 0;
  margin-top: 6px;
  border-top: 1px solid var(--border);
}
/* 发货地 / 保障 / 参数：三行纯文字栏 */
.info-rows {
  background: var(--card-bg);
  margin-top: 8px;
  padding: 0 12px;
}
.info-row {
  display: flex;
  align-items: baseline;
  gap: 18px;
  padding: 15px 0;
  border-bottom: 1px solid var(--border);
  font-size: 14px;
}
.info-row:last-child {
  border-bottom: none;
}
.info-row .k {
  width: 44px;
  flex-shrink: 0;
  color: #4b4c52;
}
.info-row .v {
  flex: 1;
  color: #4b4c52;
  line-height: 20px;
  word-break: break-all;
}
/* “宝贝详情”标题：居中、两侧短横线 */
.section-title.center {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  margin-top: 8px;
  padding: 16px 0;
  background: var(--card-bg);
  font-size: 15px;
  font-weight: 400;
  color: var(--text-main);
}
.section-title.center::before,
.section-title.center::after {
  content: '';
  width: 34px;
  height: 1px;
  background: #c8c9cc;
}
.detail-images {
  background: var(--card-bg);
}
.detail-images img {
  width: 100%;
  display: block;
}
/* 底部操作栏：客服/购物车 + 一枚胶囊双色按钮 */
.action-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  height: 56px;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 0 8px;
  background: var(--card-bg);
  border-top: 1px solid var(--border);
  z-index: 20;
}
.ab-icon {
  width: 50px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  font-size: 11px;
  color: #555;
  flex-shrink: 0;
}
.ab-buttons {
  flex: 1;
  display: flex;
  height: 40px;
  margin-left: 8px;
  border-radius: 20px;
  overflow: hidden;
}
.ab-btn {
  flex: 1;
  height: 100%;
  border: none;
  padding: 0;
  font-size: 15px;
  font-weight: 600;
  color: #fff;
  font-family: inherit;
}
.ab-btn.cart {
  background: linear-gradient(90deg, #ffd21e, #ffa41b);
}
.ab-btn.buy {
  background: linear-gradient(90deg, #f7382d, #f01226);
}
.ab-btn:disabled {
  opacity: 0.55;
}
/* 评价区 */
.reviews {
  margin: 8px 0 0;
  border-radius: 0;
}
.reviews-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 8px;
}
.reviews-head .section-title {
  padding: 0;
  font-size: 15px;
}
.reviews-avg {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-sub);
}
.reviews-score {
  color: #ffb300;
  font-weight: 600;
  font-size: 14px;
}
.review-item {
  padding: 10px 0;
  border-top: 1px solid var(--border);
}
.review-user {
  display: flex;
  align-items: center;
  gap: 8px;
}
.review-avatar {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  object-fit: cover;
}
.review-name {
  font-size: 13px;
  color: var(--text-main);
  margin-right: auto;
}
.review-content {
  font-size: 13px;
  line-height: 20px;
  margin: 6px 0;
}
.review-time {
  font-size: 11px;
  color: var(--text-sub);
}
</style>
