<script setup>
// 通用商品卡片（两列网格单张卡片），首页/分类等处复用
import { useRouter } from 'vue-router';
import { resolveImage } from '../utils/format';

defineProps({
  goods: { type: Object, required: true },
});

const router = useRouter();

function goDetail(id) {
  router.push(`/goods/${id}`);
}
</script>

<template>
  <div class="goods-card" @click="goDetail(goods.id)">
    <img v-lazy="resolveImage(goods.cover)" :alt="goods.name" />
    <div class="info">
      <div class="name">{{ goods.name }}</div>
      <div class="price">
        <span class="price-symbol">¥</span>{{ goods.priceText }}<small v-if="!goods.stock"> 已售罄</small><small v-else-if="goods.variant_count"> 起</small>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* 参考图：白底无圆角、1px 灰缝拼接，图片接近方形 */
.goods-card {
  width: calc(50% - 1px);
  background: var(--card-bg);
  overflow: hidden;
}
.goods-card img {
  width: 100%;
  display: block;
  aspect-ratio: 1 / 1;
  object-fit: cover;
}
.info {
  padding: 11px 8px 14px;
  text-align: center;
}
.name {
  font-size: 15px;
  line-height: 21px;
  color: #2a2f36;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.price {
  color: var(--price);
  font-weight: 600;
  font-size: 16px;
  margin-top: 6px;
}
.price-symbol {
  font-size: 12px;
}
</style>
