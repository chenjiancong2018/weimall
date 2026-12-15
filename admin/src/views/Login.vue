<template>
  <div class="login-page">
    <div class="bg-circle c1"></div>
    <div class="bg-circle c2"></div>
    <div class="bg-circle c3"></div>
    <div class="login-card">
      <div class="login-title">“微商城” 后台管理系统</div>
      <div class="login-divider"></div>

      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="62px"
        label-position="right"
        hide-required-asterisk
        class="login-form"
        @submit.prevent
      >
        <el-form-item label="用户名:" prop="username">
          <el-input v-model="form.username" clearable @keyup.enter="handleLogin" />
        </el-form-item>
        <el-form-item label="密　码:" prop="password">
          <el-input
            v-model="form.password"
            type="password"
            show-password
            @keyup.enter="handleLogin"
          />
        </el-form-item>

        <div class="login-actions">
          <el-button type="primary" class="login-btn" :loading="loading" @click="handleLogin">
            登录
          </el-button>
          <el-button class="reset-btn" @click="handleReset">重置</el-button>
        </div>
      </el-form>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { login } from '../api/admin';
import { tokenStore } from '../api/request';

const router = useRouter();
const formRef = ref();
const loading = ref(false);

const form = reactive({
  username: '',
  password: '',
});

const rules = {
  username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }],
};

async function handleLogin() {
  if (loading.value) return;
  try {
    await formRef.value.validate();
  } catch {
    return;
  }
  loading.value = true;
  try {
    const res = await login({ username: form.username, password: form.password });
    tokenStore.set(res.data.token);
    ElMessage.success(res.message || '登录成功');
    router.push('/');
  } catch {
    // 错误提示已在拦截器统一处理
  } finally {
    loading.value = false;
  }
}

function handleReset() {
  form.username = '';
  form.password = '';
  formRef.value?.clearValidate();
}
</script>

<style scoped>
/* 参考图：蓝色渐变背景 + 装饰圆环，白色卡片居中，标题居中并有分隔线 */
.login-page {
  position: relative;
  height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: linear-gradient(135deg, #5a9cf8 0%, #2f7ef0 45%, #1e6ae0 100%);
}

.bg-circle {
  position: absolute;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.12);
}
.c1 {
  width: 220px;
  height: 220px;
  left: -60px;
  bottom: -80px;
}
.c2 {
  width: 150px;
  height: 150px;
  right: 8%;
  bottom: 10%;
  background: rgba(255, 255, 255, 0.1);
}
.c3 {
  width: 90px;
  height: 90px;
  left: 18%;
  bottom: 14%;
  background: rgba(255, 255, 255, 0.08);
}

.login-card {
  position: relative;
  z-index: 1;
  width: 590px;
  background: #fff;
  border-radius: 6px;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.16);
  overflow: hidden;
}

.login-title {
  padding: 22px 0 14px;
  text-align: center;
  font-size: 20px;
  font-weight: 700;
  color: #303133;
  letter-spacing: 1px;
}

.login-divider {
  height: 1px;
  background: #e4e7ed;
}

.login-form {
  padding: 26px 100px 28px;
}

.login-form :deep(.el-form-item__label) {
  color: #606266;
  font-size: 14px;
}

.login-actions {
  display: flex;
  justify-content: center;
  gap: 16px;
  margin-top: 6px;
}

.login-btn,
.reset-btn {
  width: 100px;
  height: 36px;
}

.login-btn {
  background: linear-gradient(90deg, #4f9bf7 0%, #2f7ef0 100%);
  border: none;
}

.reset-btn {
  background: #909399;
  border-color: #909399;
  color: #fff;
}
.reset-btn:hover {
  background: #a6a9ad;
  border-color: #a6a9ad;
  color: #fff;
}
</style>
