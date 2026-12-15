<script setup>
import RefundPanel from '../components/RefundPanel.vue';
import PaymentDeadline from '../components/PaymentDeadline.vue';
import { ref, computed, onMounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { showToast, showSuccessToast } from 'vant';
import { cartApi, orderApi, addressApi } from '../api';
import { resolveImage, orderStatusText } from '../utils/format';
import { useCartStore } from '../store/cart';
import { useCheckoutStore } from '../store/checkout';
import SkeletonList from '../components/SkeletonList.vue';

const router = useRouter();
const route = useRoute();
const cartStore = useCartStore();
const checkoutStore = useCheckoutStore();

const loading = ref(false);
const submitting = ref(false);
const items = ref([]); // 待结算商品
const address = ref(null);
const addresses = ref([]);
const plans = ref([]);
const selectedCouponId = ref(null);
const chosen = computed(() => plans.value.find(p => (p.coupon?.id ?? null) === selectedCouponId.value));
const campaign = computed(() => isDetail.value ? detailOrder.value?.promotion : chosen.value?.promotion);
function selection() {
  const payload = {
    expected_items: items.value.map(({ goods_id, variant_id, spec, quantity, price }) => ({ goods_id, variant_id, spec, quantity, price })),
  };
  if (checkoutStore.mode === 'buyNow' && checkoutStore.items.length) {
    payload.items = checkoutStore.items;
    if(payload.items[0].deal_id) payload.deal_id=payload.items[0].deal_id;
  }
  return payload;
}
async function refreshQuote() {
  plans.value = [];
  const quote = await orderApi.quote(selection());
  plans.value = quote.plans;
  selectedCouponId.value = quote.plans[0].coupon?.id ?? null;
}

// 查看订单详情模式（orderId 存在时展示只读）
const isDetail = computed(() => !!route.query.orderId);
const parcel=ref({carrier:'',number:''});
async function submitReturn(){
  if(submitting.value)return;
  submitting.value=true;
  try{
    await orderApi.returns(detailOrder.value.id,{...parcel.value,refund_id:detailOrder.value.refund.id});
    showSuccessToast('退货运单已提交');
    await load();
  }catch{}finally{submitting.value=false}
}
const detailOrder = ref(null);

const totalFen = computed(() => items.value.reduce((s, i) => s + i.price * i.quantity, 0));
const discountFen = computed(() => {
  if (isDetail.value) return (detailOrder.value?.discount || 0);
  return chosen.value ? totalFen.value - chosen.value.payable : 0;
});
const payFen = computed(() => {
  if (isDetail.value) return (detailOrder.value?.total || totalFen.value) - discountFen.value;
  return Math.max(0, totalFen.value - discountFen.value);
});
const totalText = computed(() => (isDetail.value ? (detailOrder.value?.totalText) : (totalFen.value / 100).toFixed(2)));
const discountText = computed(() => (discountFen.value / 100).toFixed(2));
const payText = computed(() => (isDetail.value ? (detailOrder.value?.payText) : (payFen.value / 100).toFixed(2)));

async function load() {
  loading.value = true;
  try {
    // 订单详情模式
    if (isDetail.value) {
      detailOrder.value = await orderApi.detail(route.query.orderId);
      items.value = detailOrder.value.items.map((it) => ({ ...it, price: it.price, quantity: it.quantity }));
      address.value = detailOrder.value.address || null;
      loading.value = false;
      return;
    }
    if(route.query.deal && Number(route.query.deal)!==checkoutStore.items[0]?.deal_id){
      showToast('请重新选择活动商品');
      router.replace('/');
      return;
    }
    // 结算模式：购物车勾选 or 立即购买
    if (checkoutStore.mode === 'buyNow' && checkoutStore.items.length) {
      const arr = [];
      for (const it of checkoutStore.items) {
        const g = await import('../api').then((m) => m.goodsApi.detail(it.goods_id));
        const v = it.variant_id ? g.variants.find(row => row.id === it.variant_id) : g;
        if (!v || !g.on_sale || v.stock < it.quantity) {
          showToast('该规格库存不足，请重新选择');
          router.replace('/goods/' + g.id);
          return;
        }
        arr.push({ ...it, variant_id: it.variant_id || 0, spec: it.variant_id ? v.name : g.spec,
          name: g.name, cover: g.cover, price: v.price, priceText: (v.price / 100).toFixed(2) });
      }
      items.value = arr;
    } else {
      const cartItems = await cartApi.list();
      items.value = cartItems.filter(i => i.checked);
    }
    if (items.value.length === 0) {
      showToast('没有待结算的商品');
      router.replace('/cart');
      return;
    }
    const [addrList] = await Promise.all([addressApi.list(), refreshQuote()]);
    addresses.value = addrList || [];
    address.value = addresses.value.find(a => a.is_default) || addresses.value[0] || null;
  } catch (e) {
    if(route.query.deal && !plans.value.length)router.replace('/');
  } finally {
    loading.value = false;
  }
}

async function pay() {
  if (submitting.value || detailOrder.value?.status !== 'pending') return;
  submitting.value = true;
  try {
    await orderApi.pay(detailOrder.value.id);
    showSuccessToast(detailOrder.value.promotion?.kind==='team'?'已参团':'支付成功');
  } catch {
    // 支付结果以服务端最新订单为准。
  } finally {
    await load();
    submitting.value = false;
  }
}

function chooseAddress() {
  router.push({ path: '/addresses', query: { select:'1',redirect:'/checkout',deal:route.query.deal } });
}

// 相同结算内容的网络重试沿用编号，重新选择地址、券或商品时换号。
let attempt;
function requestId(payload) {
  const signature = JSON.stringify(payload);
  if (attempt?.signature !== signature) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    attempt = { signature, id: Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('') };
  }
  return attempt.id;
}

async function submit() {
  if (submitting.value) return;
  if (!address.value) {
    showToast('请先选择收货地址');
    return;
  }
  submitting.value = true;
  try {
    const payload = {
      ...selection(), address_id: address.value.id, coupon_id: selectedCouponId.value || undefined,
      expected_payable: chosen.value.payable, expected_promotion: campaign.value?.id ?? null,
    };
    const order = await orderApi.create({ ...payload, request_id: requestId(payload) });
    showSuccessToast(order.status === 'pending' ? '下单成功' : '订单已处理');
    checkoutStore.reset();
    cartStore.refreshCount();
    await router.replace(order.status === 'pending' ? '/orders?status=pending' : '/orders');
  } catch (e) {
    if (e.message.includes('重新确认')) {
      try { await refreshQuote(); } catch { /* 无有效试算时禁止提交 */ }
    }
    submitting.value = false;
  }
}

onMounted(() => {
  // 从地址选择页返回时携带选中地址
  const selectedAddr = route.query.addr;
  if (selectedAddr) {
    load().then(() => {
      address.value = addresses.value.find((a) => String(a.id) === String(selectedAddr)) || address.value;
    });
  } else {
    load();
  }
});
</script>

<template>
  <div class="page checkout-page">
    <van-nav-bar :title="isDetail ? '订单详情' : '确认订单'" left-arrow fixed placeholder @click-left="router.back()" />

    <div v-if="loading" class="loading">
      <SkeletonList type="row" :count="4" />
    </div>

    <template v-else>
      <div v-if="detailOrder" class="card amount-card">{{ orderStatusText(detailOrder.status) }} · {{ detailOrder.order_no }}</div>
      <PaymentDeadline v-if="detailOrder" :order="detailOrder" @expired="load()" />
      <van-notice-bar v-if="!isDetail" text="请在订单倒计时结束前付款，超时自动取消并返券。" wrapable :scrollable="false" />
      <!-- 地址 -->
      <div class="card address-card" @click="!isDetail && chooseAddress()">
        <van-icon name="location-o" size="21" class="delivery-pin" />
        <template v-if="address">
          <div class="addr-main">
            <span class="addr-name">{{ address.name }}</span>
            <span class="addr-phone">{{ address.phone }}</span>
            <div class="addr-detail">{{ address.address || [address.province, address.city, address.district, address.detail].filter(Boolean).join(' ') }}</div>
          </div>
        </template>
        <template v-else>
          <div class="addr-empty">请选择收货地址</div>
        </template>
        <van-icon v-if="!isDetail" name="arrow" class="addr-arrow" />
      </div>

      <!-- 商品列表 -->
      <div class="card co-goods">
        <div v-for="it in items" :key="it.goods_id + ':' + it.variant_id" class="co-item">
          <img :src="resolveImage(it.cover)" :alt="it.name" />
          <div class="co-info">
            <div class="co-name">{{ it.name }}</div>
            <small>{{ it.spec }}</small>
            <div class="co-bottom">
              <span class="price"><span class="price-symbol">¥</span>{{ it.priceText }}</span>
              <span class="co-qty">×{{ it.quantity }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 优惠券 -->
      <button v-if="!isDetail && plans.length === 1 && !campaign" class="card coupon-entry" @click="router.push('/coupon-center')">
        <van-icon name="coupon-o" size="20" /> 暂无可用优惠 <span>去领券 <van-icon name="arrow" /></span>
      </button>
      <div v-else-if="!isDetail" class="card coupon-card">
        <div class="row-title">选择优惠方案</div>
        <p class="rule">全店活动择一，活动后满门槛可叠加一张券。仅显示能进一步省钱的券，按实付从低到高排列。</p>
        <div v-if="plans.length" class="coupon-select">
          <button v-for="(plan,i) in plans" :key="plan.coupon?.id || 0" class="coupon-opt"
            :disabled="submitting" :class="{ active: chosen === plan }" @click="selectedCouponId = plan.coupon?.id ?? null">
            <span>{{ i === 0 && plans.length > 1 ? '推荐 · ' : '' }}{{ plan.coupon?.title || '不用券' }}</span>
            <span class="c-min">{{ plan.promotion?.title || '无活动' }} · 实付 ¥{{ (plan.payable/100).toFixed(2) }}</span>
          </button>
        </div>
        <van-button v-else size="small" @click="load()">重新获取结算信息</van-button>
      </div>

      <!-- 金额明细 -->
      <div class="card amount-card">
        <div class="amount-row"><span>商品金额</span><span>¥{{ totalText }}</span></div>
        <div v-if="campaign" class="amount-row"><span>{{ campaign.title }}</span><span class="discount">-¥{{ (campaign.saving/100).toFixed(2) }}</span></div>
        <div v-if="discountFen > (campaign?.saving || 0)" class="amount-row"><span>优惠券抵扣</span><span class="discount">-¥{{ ((discountFen-(campaign?.saving || 0))/100).toFixed(2) }}</span></div>
        <div v-if="discountFen" class="amount-row"><span>共节省</span><span class="discount">¥{{ discountText }}</span></div>
        <div class="amount-row total"><span>实付金额</span><span class="price">¥{{ payText }}</span></div>
      </div>

      <section v-if="detailOrder && (detailOrder.tracking?.length || detailOrder.status==='shipping' || detailOrder.status==='aftersale')" class="card transit">
        <strong>物流与退货</strong>
        <p v-if="!detailOrder.tracking?.length">暂无运单信息</p>
        <article v-for="t in detailOrder.tracking" :key="t.id">
          <small>{{ t.refund_id?'买家退货':'商家更新' }} · {{ t.created_at }}</small>
          <p>{{ t.note }}</p>{{ t.carrier }}　<span>{{ t.number }}</span>
        </article>
        <template v-if="detailOrder.refund?.status==='pending' && detailOrder.refund.original_status!=='paid' && !detailOrder.tracking.some(t=>t.refund_id===detailOrder.refund.id)">
          <p>请先与商家确认退货地址，寄出后提交。每次申请只能提交一次。</p>
          <van-field v-model.trim="parcel.carrier" label="承运商" maxlength="30" />
          <van-field v-model.trim="parcel.number" label="退货单号" maxlength="40" />
          <van-button block round type="primary" :loading="submitting" @click="submitReturn">提交退货单号</van-button>
        </template>
      </section>
      <van-notice-bar v-if="detailOrder?.status==='grouping'" :text="'已参团 '+campaign.waiting+'/'+campaign.team+' 人，截止 '+new Date(campaign.ends).toLocaleString('zh-CN')+'，未成团自动模拟退款'" />
      <RefundPanel v-if="detailOrder" :order="detailOrder" detail @changed="load()" />
      <!-- 底部提交 -->
      <van-submit-bar v-if="detailOrder?.status === 'pending'" :price="payFen" button-text="去支付"
        :loading="submitting" @submit="pay" />
      <van-submit-bar v-if="!isDetail" :price="payFen" :loading="submitting" :disabled="!chosen" button-text="提交订单" @submit="submit" />
    </template>
  </div>
</template>

<style scoped>
.transit{padding:18px;font-size:14px;line-height:1.6;overflow-wrap:anywhere;margin-bottom:14px}.transit article{border-left:2px solid var(--primary);padding-left:12px;margin-top:14px}.transit small{color:var(--text-sub)}.transit p{margin:6px 0}.transit span{user-select:all}

.coupon-entry { width:calc(100% - 24px); display:flex; gap:8px; align-items:center; border:0; color:var(--text-main); font-size:14px; }
.coupon-entry span { margin-left:auto; color:var(--primary); font-size:13px; }
.rule { color: var(--van-text-color-2); font-size: 12px; line-height: 1.6; }
button.coupon-opt { background: transparent; text-align:left; color: inherit; overflow-wrap:anywhere; }
.checkout-page {
  padding-bottom: 60px;
}
.loading {
  padding: 60px 0;
  text-align: center;
}
.address-card {
  display: flex;
  align-items: center;
}
.addr-main {
  flex: 1;
}
.addr-name {
  font-size: 15px;
  font-weight: 600;
}
.addr-phone {
  font-size: 13px;
  color: var(--text-sub);
  margin-left: 8px;
}
.addr-detail {
  font-size: 13px;
  color: var(--text-sub);
  margin-top: 6px;
  line-height: 18px;
}
.addr-empty {
  color: var(--text-sub);
  font-size: 14px;
}
.addr-arrow {
  color: var(--text-sub);
}
.co-item {
  display: flex;
  gap: 10px;
  padding: 10px 0;
  border-bottom: 1px solid var(--border);
}
.co-item:last-child {
  border-bottom: none;
}
.co-item img {
  width: 64px;
  height: 64px;
  border-radius: 6px;
  object-fit: cover;
  flex-shrink: 0;
}
.co-info {
  flex: 1;
  min-width: 0;
}
.co-name {
  font-size: 14px;
  line-height: 20px;
  height: 40px;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.co-bottom {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 4px;
}
.co-qty {
  font-size: 12px;
  color: var(--text-sub);
}
.row-title {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 8px;
}
.row-sub {
  font-size: 13px;
  color: var(--text-sub);
}
.coupon-select {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.coupon-opt {
  display: flex;
  justify-content: space-between;
  padding: 10px 12px;
  border: 1px solid #ebedf0;
  border-radius: 6px;
  font-size: 13px;
}
.coupon-opt.active {
  border-color: var(--primary);
  color: var(--primary);
  background: #fff7ee;
}
.c-min {
  color: var(--text-sub);
}
.amount-row {
  display: flex;
  justify-content: space-between;
  font-size: 13px;
  padding: 6px 0;
}
.amount-row.total {
  font-size: 15px;
  font-weight: 600;
  border-top: 1px solid var(--border);
  padding-top: 10px;
  margin-top: 4px;
}
.discount {
  color: var(--danger);
}
</style>
