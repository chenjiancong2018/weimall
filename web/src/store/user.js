import { useCartStore } from './cart';
import { useCheckoutStore } from './checkout';
import { defineStore } from 'pinia';
import { getToken, setToken, removeToken } from '../api/request';
import { meApi } from '../api';

export const useUserStore = defineStore('user', {
  state: () => ({
    token: getToken(),
    user: null, // { id, username, avatar }
  }),
  getters: {
    isLogin: (state) => !!state.token,
  },
  actions: {
    setAuth(token, user) {
      this.token = token;
      this.user = user || null;
      setToken(token);
    },
    logout() {
      this.token = '';
      this.user = null;
      removeToken();
      useCartStore().clear();
      useCheckoutStore().reset();
    },
    async fetchProfile() {
      if (!this.token) return null;
      try {
        const token = this.token;
        const data = await meApi.profile();
        if (token !== this.token) return null;
        this.user = data;
        return data;
      } catch (e) {
        return null;
      }
    },
  },
});
