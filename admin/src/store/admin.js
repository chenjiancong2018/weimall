// 全局状态：管理员信息
import { defineStore } from 'pinia';
import { getProfile } from '../api/admin';

export const useAdminStore = defineStore('admin', {
  state: () => ({
    admin: null, // {id, username, avatar}
  }),
  getters: {
    username: (s) => s.admin?.username || '管理员',
    avatar: (s) => s.admin?.avatar || '',
  },
  actions: {
    async fetchProfile() {
      const res = await getProfile();
      this.admin = res.data;
      return this.admin;
    },
    clear() {
      this.admin = null;
    },
  },
});
