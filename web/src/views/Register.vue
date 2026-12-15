<script setup>
import { ref } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { showToast, showSuccessToast } from 'vant';
import { authApi } from '../api';
import { useUserStore } from '../store/user';
import { useCartStore } from '../store/cart';

const router = useRouter();
const route = useRoute();
const userStore = useUserStore();
const cartStore = useCartStore();

const username = ref('');
const password = ref('');
const confirm = ref('');
const submitting = ref(false);

async function onRegister() {
  if (!username.value.trim() || !password.value) {
    showToast('请输入用户名和密码');
    return;
  }
  if (String(username.value.trim()).length < 2) {
    showToast('用户名至少 2 个字符');
    return;
  }
  if (String(password.value).length < 6) {
    showToast('密码至少 6 位');
    return;
  }
  if (password.value !== confirm.value) {
    showToast('两次输入的密码不一致');
    return;
  }
  if (submitting.value) return;
  submitting.value = true;
  try {
    const data = await authApi.register({
      username: username.value.trim(),
      password: password.value,
    });
    userStore.setAuth(data.token, data.user);
    showSuccessToast('注册成功');
    cartStore.refreshCount();
    const target = route.query.redirect;
    router.replace(typeof target === 'string' && target.startsWith('/') ? target : '/mine');
  } catch (e) {
    // 拦截器已 toast
  } finally {
    submitting.value = false;
  }
}

function goLogin() {
  router.push({ path: '/login', query: { redirect: route.query.redirect } });
}
</script>

<template>
  <div class="auth-page">
    <van-nav-bar title="注册" left-arrow @click-left="router.back()" />
    <div class="logo"><span class="mark"><i /></span>创建账号</div>

    <van-form @submit="onRegister">
      <van-cell-group inset>
        <van-field
          v-model="username"
          name="username"
          label="用户名"
          placeholder="请输入用户名（至少 2 个字符）"
          clearable
        />
        <van-field
          v-model="password"
          name="password"
          type="password"
          label="密码"
          placeholder="请输入密码（至少 6 位）"
          clearable
        />
        <van-field
          v-model="confirm"
          name="confirm"
          type="password"
          label="确认密码"
          placeholder="请再次输入密码"
          clearable
        />
      </van-cell-group>
      <div class="submit-wrap">
        <van-button
          round
          block
          type="primary"
          native-type="submit"
          :loading="submitting"
          loading-text="注册中..."
          color="var(--primary)"
        >
          注册
        </van-button>
      </div>
      <div class="link" @click="goLogin">已有账号？去登录</div>
    </van-form>
  </div>
</template>

<style scoped>
.auth-page {
  min-height: 100vh;
  background: var(--bg);
}
.logo {
  text-align: center;
  font-size: 28px;
  font-weight: 700;
  color: var(--primary);
  padding: 40px 0 24px;
}
.submit-wrap {
  margin: 24px 16px 0;
}
.link {
  text-align: center;
  margin-top: 16px;
  font-size: 13px;
  color: var(--text-sub);
}
</style>
