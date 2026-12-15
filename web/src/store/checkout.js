import { defineStore } from 'pinia';

// 结算上下文：区分「购物车结算」与「立即购买」，跨页面传递待结算商品
export const useCheckoutStore = defineStore('checkout', {
  state: () => ({
    mode: 'cart', // 'cart' | 'buyNow'
    items: [], // buyNow 时：[{ goods_id, quantity }]
  }),
  actions: {
    setBuyNow(items) {
      this.mode = 'buyNow';
      this.items = items;
    },
    reset() {
      this.mode = 'cart';
      this.items = [];
    },
  },
});
