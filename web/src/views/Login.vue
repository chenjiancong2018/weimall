<script setup>
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { showToast, showSuccessToast } from 'vant';
import { authApi } from '../api';
import { useUserStore } from '../store/user';
import { useCartStore } from '../store/cart';

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();
const cartStore = useCartStore();

const username = ref('');
const password = ref('');
const submitting = ref(false);

async function onLogin() {
  if (!username.value.trim() || !password.value) {
    showToast('请输入用户名和密码');
    return;
  }
  if (submitting.value) return;
  submitting.value = true;
  try {
    const data = await authApi.login({
      username: username.value.trim(),
      password: password.value,
    });
    userStore.setAuth(data.token, data.user);
    showSuccessToast('登录成功');
    cartStore.refreshCount();
    // 返回原页
    const redirect = route.query.redirect;
    const target = typeof redirect === 'string' && redirect ? redirect : '/mine';
    router.replace(target);
  } catch (e) {
    // 拦截器已 toast
  } finally {
    submitting.value = false;
  }
}

function goRegister() {
  router.push({ path: '/register', query: { redirect: route.query.redirect } });
}
</script>

<template>
  <div class="auth-page">
    <van-nav-bar title="登录" left-arrow @click-left="router.back()" />
    <div class="logo"><span class="mark"><i /></span>微商城</div>

    <van-form @submit="onLogin">
      <van-cell-group inset>
        <van-field
          v-model="username"
          name="username"
          label="用户名"
          placeholder="请输入用户名"
          clearable
        />
        <van-field
          v-model="password"
          name="password"
          type="password"
          label="密码"
          placeholder="请输入密码"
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
          loading-text="登录中..."
          color="var(--primary)"
        >
          登录
        </van-button>
      </div>
      <div class="link" @click="goRegister">没有账号？去注册</div>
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
