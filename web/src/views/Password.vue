<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { showToast, showSuccessToast } from 'vant';
import { authApi } from '../api';
import { useUserStore } from '../store/user';

const router = useRouter();
const user = useUserStore();
const current = ref('');
const next = ref('');
const confirm = ref('');
const saving = ref(false);

async function submit() {
  if (saving.value) return;
  if (!current.value) return showToast('请输入当前密码');
  if (next.value.trim().length < 8 || new TextEncoder().encode(next.value).length > 72)
    return showToast('新密码至少 8 位，最多 72 字节');
  if (current.value === next.value) return showToast('请设置不同的新密码');
  if (next.value !== confirm.value) return showToast('两次输入的新密码不一致');
  saving.value = true;
  try {
    await authApi.changePassword({ currentPassword: current.value, newPassword: next.value });
    user.logout();
    showSuccessToast('密码已修改，请重新登录');
    await router.replace('/login');
  } catch {
    // 请求拦截器显示服务端提示，保留表单供用户修正。
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="page">
    <van-nav-bar title="修改密码" left-arrow @click-left="router.back()" />
    <van-form @submit="submit">
      <van-cell-group inset title="验证身份">
        <van-field v-model="current" label="当前密码" type="password" autocomplete="current-password" placeholder="请输入当前密码" />
      </van-cell-group>
      <van-cell-group inset title="设置新密码">
        <van-field v-model="next" label="新密码" type="password" autocomplete="new-password" placeholder="至少 8 位，最多 72 字节" />
        <van-field v-model="confirm" label="确认密码" type="password" autocomplete="new-password" placeholder="再次输入新密码" />
      </van-cell-group>
      <div class="actions">
        <p>修改成功后，所有设备都需要重新登录。</p>
        <van-button block round type="primary" native-type="submit" :loading="saving">确认修改</van-button>
      </div>
    </van-form>
  </div>
</template>

<style scoped>
.actions { margin: 16px; }
.actions p { font-size: 13px; color: var(--van-text-color-2); margin: 0 4px 22px; }
</style>
