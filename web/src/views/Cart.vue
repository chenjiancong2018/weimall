<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { showToast, showConfirmDialog, showSuccessToast } from 'vant';
import { cartApi } from '../api';
import { resolveImage } from '../utils/format';
import { useCartStore } from '../store/cart';
import { useCheckoutStore } from '../store/checkout';
import SkeletonList from '../components/SkeletonList.vue';

const router = useRouter();
const cartStore = useCartStore();
const checkoutStore = useCheckoutStore();

const items = ref([]);
const loading = ref(false);
const submitting = ref(false);

const checkedItems = computed(() => items.value.filter((i) => i.checked));
const checkedCount = computed(() => checkedItems.value.length);
const totalFen = computed(() =>
  checkedItems.value.reduce((s, i) => s + i.price * i.quantity, 0)
);
const totalText = computed(() => (totalFen.value / 100).toFixed(2));

async function load() {
  loading.value = true;
  try {
    items.value = await cartApi.list();
  } catch (e) {
    // 拦截器已处理
  } finally {
    loading.value = false;
  }
}

async function toggleItem(item) {
  item.checked = !item.checked;
  try {
    await cartApi.update(item.id, { checked: item.checked ? 1 : 0 });
  } catch (e) {
    item.checked = !item.checked; // 回滚
  }
}

async function changeQuantity(item, delta) {
  const next = item.quantity + delta;
  if (next < 1) return;
  if (next > item.stock) {
    showToast('已达库存上限');
    return;
  }
  const old = item.quantity;
  item.quantity = next;
  try {
    await cartApi.update(item.id, { quantity: next });
    cartStore.refreshCount();
  } catch (e) {
    item.quantity = old;
  }
}

async function removeChecked() {
  if (checkedCount.value === 0) {
    showToast('请先勾选商品');
    return;
  }
  try {
    await showConfirmDialog({
      title: '确认删除',
      message: `确定删除已勾选的 ${checkedCount.value} 项商品吗？`,
    });
  } catch (e) {
    return; // 取消
  }
  try {
    for (const i of checkedItems.value) {
      await cartApi.remove(i.id);
    }
    showSuccessToast('已删除');
    await load();
    cartStore.refreshCount();
  } catch (e) {
    // 拦截器已处理
  }
}

async function checkout() {
  if (checkedCount.value === 0) return;
  if (checkedItems.value.some(item => item.quantity > item.stock)) return showToast('勾选商品库存不足，请调整数量或取消勾选');
  if (submitting.value) return;
  submitting.value = true;
  try {
    // 跳转确认订单页，由确认页发起下单
    checkoutStore.reset();
    router.push('/checkout');
  } catch (e) {
    // 拦截器已处理
  } finally {
    submitting.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="page cart-page">
    <van-nav-bar title="购物车" fixed placeholder class="cart-nav" />

    <div v-if="loading" class="loading">
      <SkeletonList type="list" :count="3" />
    </div>

    <template v-else>
      <!-- 空购物车 -->
      <div v-if="items.length === 0" class="empty-wrap">
        <van-empty description="购物车还是空的">
          <van-button round type="danger" size="small" @click="router.push('/')">
            去逛逛
          </van-button>
        </van-empty>
      </div>

      <template v-else>
        <div class="basket-summary">共 {{ items.reduce((sum,item) => sum + item.quantity, 0) }} 件商品
          <button @click="router.push('/coupon-center')"><van-icon name="coupon-o" /> 去领券</button>
        </div>
        <div class="cart-list">
          <div v-for="item in items" :key="item.id" class="cart-item">
            <van-checkbox
              :model-value="!!item.checked"
              icon-size="20px"
              @update:model-value="toggleItem(item)"
            />
            <img :src="resolveImage(item.cover)" :alt="item.name" loading="lazy" />
            <div class="c-info">
              <div class="c-name">{{ item.name }}</div>
              <div class="c-spec ellipsis">{{ item.spec || '默认规格' }}</div>
              <small v-if="item.quantity > item.stock || item.stock <= 5" class="price">{{ item.stock ? '仅剩 ' + item.stock + ' 件' : '缺货或已下架' }}</small>
              <div class="c-bottom">
                <span class="price"><span class="price-symbol">¥</span>{{ item.priceText }}</span>
                <van-stepper
                  :model-value="item.quantity"
                  :min="1"
                  :max="Math.max(1, item.stock)" :disabled="!item.stock"
                  integer
                  button-size="26px"
                  input-width="34px"
                  @change="changeQuantity(item, $event - item.quantity)"
                />
              </div>
            </div>
          </div>
        </div>

        <!-- 底部结算栏：参考图为「删除」+「合计」+「结算(n)」三段式 -->
        <div class="settle-bar">
          <div class="del-btn" @click="removeChecked">删除</div>
          <div class="settle-total">
            <span class="label">合计：</span>
            <span class="price"><span class="price-symbol">¥</span>{{ totalText }}</span>
          </div>
          <div
            class="settle-btn"
            :class="{ disabled: checkedCount === 0 || submitting }"
            @click="checkout"
          >
            结算({{ checkedItems.reduce((sum, item) => sum + item.quantity, 0) }})
          </div>
        </div>
      </template>
    </template>
  </div>
</template>

<style scoped>
.cart-page {
  padding-bottom: 110px;
}
/* 导航栏：参考图为橙底白字 */
.cart-nav :deep(.van-nav-bar) {
  background: var(--primary);
}
.cart-nav :deep(.van-nav-bar__title) {
  color: #fff;
  font-weight: 600;
}
.cart-nav :deep(.van-icon) {
  color: #fff;
}
.loading {
  padding: 60px 0;
  text-align: center;
}
/* 参考图：连续列表、白底、项间不设圆角与间距 */
.cart-list {
  background: var(--card-bg);
  padding: 0 12px;
}
.cart-item {
  display: flex;
  align-items: center;
  gap: 10px;
  background: transparent;
  border-radius: 0;
  padding: 12px 0;
  margin-bottom: 0;
  border-bottom: 1px solid var(--border);
}
.cart-item:last-child {
  border-bottom: none;
}
.cart-item img {
  width: 88px;
  height: 88px;
  border-radius: 6px;
  object-fit: cover;
  flex-shrink: 0;
}
.c-info {
  flex: 1;
  min-width: 0;
}
.c-name {
  font-size: 15px;
  font-weight: 600;
  line-height: 20px;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
}
.c-spec {
  font-size: 12px;
  color: var(--text-sub);
  margin: 5px 0 8px;
}
.c-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.c-bottom .price {
  font-size: 17px;
}
/* 步进器：参考图为白底细边框、近乎直角 */
.cart-item :deep(.van-stepper__minus),
.cart-item :deep(.van-stepper__plus) {
  background: #fff;
  border: 1px solid #e5e5e5;
  border-radius: 0;
  color: #666;
}
.cart-item :deep(.van-stepper__input) {
  background: #fff;
  border-top: 1px solid #e5e5e5;
  border-bottom: 1px solid #e5e5e5;
  border-radius: 0;
  margin: 0;
}
/* 底部结算栏 */
.settle-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 50px;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 56px;
  padding: 0 12px;
  background: var(--card-bg);
  border-top: 1px solid var(--border);
  z-index: 20;
}
.del-btn {
  height: 36px;
  line-height: 36px;
  padding: 0 18px;
  border-radius: 18px;
  font-size: 14px;
  color: #fff;
  background: linear-gradient(90deg, #2b5cf6, #4aa8f0);
}
.settle-total {
  flex: 1;
  text-align: right;
  font-size: 13px;
  color: var(--text-main);
}
.settle-total .price {
  font-size: 19px;
}
.settle-btn {
  height: 40px;
  line-height: 40px;
  padding: 0 20px;
  background: linear-gradient(90deg, #ff6034, #ee0a24);
  color: #fff;
  border-radius: 20px;
  font-size: 15px;
  font-weight: 600;
}
.settle-btn.disabled {
  opacity: 0.5;
}
</style>
