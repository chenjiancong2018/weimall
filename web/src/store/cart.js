import { defineStore } from 'pinia';
import { getToken } from '../api/request';
import { cartApi } from '../api';

export const useCartStore = defineStore('cart', {
  state: () => ({
    count: 0,
  }),
  actions: {
    async refreshCount() {
      if (!getToken()) {
        this.count = 0;
        return;
      }
      try {
        const token = getToken();
        const items = await cartApi.list();
        if (token !== getToken()) return;
        this.count = items.reduce((s, i) => s + (Number(i.quantity) || 0), 0);
      } catch (e) {
        // 401 等错误由拦截器统一处理
      }
    },
    clear() {
      this.count = 0;
    },
  },
});
