<template>
  <el-row :gutter="16">
    <!-- 左卡片：头像信息 -->
    <el-col :span="10">
      <div class="page-card">
        <div class="card-title">头像信息</div>
        <div class="avatar-section">
          <el-avatar :size="62" shape="square" :src="avatarPreview" class="avatar-box">
            <el-icon :size="34"><user-filled /></el-icon>
          </el-avatar>
          <div class="avatar-actions">
            <!-- 选择头像：仅本地预览，不立即上传 -->
            <el-upload
              :show-file-list="false"
              :auto-upload="false"
              :on-change="onPickAvatar"
              accept=".jpg,.jpeg,.png"
            >
              <el-button type="primary" class="avatar-btn">选择头像</el-button>
            </el-upload>
            <el-button
              type="success"
              class="avatar-btn"
              :disabled="!pickedFile"
              :loading="avatarUploading"
              @click="uploadPickedAvatar"
            >
              上传头像
            </el-button>
            <div class="upload-tip">限制上传 1 个文件，且旧文件会被新文件覆盖</div>
            <div class="upload-tip">支持 jpg/png，单张不超过 500KB</div>
          </div>
        </div>
      </div>
    </el-col>

    <!-- 右卡片：个人账户 -->
    <el-col :span="14">
      <div class="page-card">
        <div class="card-title">个人账户</div>
        <el-form
          ref="formRef"
          :model="form"
          :rules="rules"
          label-width="110px"
          hide-required-asterisk
        >
          <el-form-item label="修改用户名" prop="username">
            <el-input v-model="form.username" placeholder="请输入用户名" />
          </el-form-item>
          <el-form-item label="当前密码">
            <el-input v-model="form.currentPassword" type="password" autocomplete="current-password"
              placeholder="修改密码时必填" show-password />
          </el-form-item>
          <el-form-item label="新密码" prop="password">
            <el-input
              v-model="form.password"
              type="password"
              placeholder="至少 8 位，不修改请留空"
              show-password
            />
          </el-form-item>
          <el-form-item label="请再次输入密码" prop="confirmPassword">
            <el-input
              v-model="form.confirmPassword"
              type="password"
              placeholder="再次输入密码"
              show-password
            />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :loading="submitting" @click="handleSubmit">
              提交
            </el-button>
            <el-button @click="handleReset">重置</el-button>
          </el-form-item>
        </el-form>
      </div>
    </el-col>
  </el-row>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { UserFilled } from '@element-plus/icons-vue';
import { getProfile, updateProfile, uploadAvatar } from '../api/admin';
import { useAdminStore } from '../store/admin';
import { tokenStore } from '../api/request';
import { fullImageUrl } from '../utils';

const router = useRouter();
const adminStore = useAdminStore();

const formRef = ref();
const submitting = ref(false);
const avatarUploading = ref(false);

const username = ref('');
const avatar = ref('');
const avatarPreviewOverride = ref('');
const avatarPreview = computed(() => avatarPreviewOverride.value || fullImageUrl(avatar.value));

const form = reactive({
  username: '',
  currentPassword: '',
  password: '',
  confirmPassword: '',
});

const rules = {
  username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  confirmPassword: [
    {
      validator: (rule, value, cb) => {
        if (value !== form.password) {
          cb(new Error('两次输入的密码不一致'));
        } else {
          cb();
        }
      },
      trigger: 'blur',
    },
  ],
};

async function load() {
  try {
    const res = await getProfile();
    const p = res.data || {};
    username.value = p.username || '';
    avatar.value = p.avatar || '';
    form.username = p.username || '';
    adminStore.admin = p;
  } catch {
    // 拦截器已提示
  }
}

// 选择头像：仅本地预览，等用户点「上传头像」再提交
const pickedFile = ref(null);

function onPickAvatar(uploadFile) {
  const file = uploadFile.raw;
  if (!file) return;
  const okType = ['image/jpeg', 'image/png'].includes(file.type);
  if (!okType) {
    ElMessage.error('仅支持 jpg/png 图片');
    return;
  }
  if (file.size > 500 * 1024) {
    ElMessage.error('图片不能超过 500KB');
    return;
  }
  pickedFile.value = file;
  // 本地预览
  avatarPreviewOverride.value = URL.createObjectURL(file);
}

async function uploadPickedAvatar() {
  if (!pickedFile.value || avatarUploading.value) return;
  avatarUploading.value = true;
  try {
    const res = await uploadAvatar(pickedFile.value);
    avatar.value = res.data.url;
    avatarPreviewOverride.value = '';
    pickedFile.value = null;
    // 同步顶栏头像
    if (adminStore.admin) {
      adminStore.admin = { ...adminStore.admin, avatar: res.data.url };
    }
    ElMessage.success('头像上传成功');
  } catch {
    // 拦截器已提示
  } finally {
    avatarUploading.value = false;
  }
}

async function handleSubmit() {
  if (submitting.value) return;
  try {
    await formRef.value.validate();
  } catch {
    return;
  }
  submitting.value = true;
  const payload = { username: form.username };
  if (form.password) {
    payload.currentPassword = form.currentPassword;
    payload.password = form.password;
  }
  try {
    const res = await updateProfile(payload);
    // 修改用户名后更新本地缓存
    if (adminStore.admin) {
      adminStore.admin = { ...adminStore.admin, username: form.username };
    }
    if (form.password) {
      ElMessage.success('密码修改成功，请重新登录');
      tokenStore.clear();
      adminStore.clear();
      setTimeout(() => router.push('/login'), 800);
    } else {
      ElMessage.success(res.message || '保存成功');
      form.password = '';
      form.confirmPassword = '';
    }
  } catch {
    // 拦截器已提示
  } finally {
    submitting.value = false;
  }
}

function handleReset() {
  form.currentPassword = '';
  form.username = username.value;
  form.password = '';
  form.confirmPassword = '';
  formRef.value?.clearValidate();
}

onMounted(load);
</script>

<style scoped>
.card-title {
  font-size: 16px;
  font-weight: 600;
  margin-bottom: 20px;
  padding-bottom: 12px;
  border-bottom: 1px solid #f0f0f0;
}

.avatar-section {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding: 8px 0 4px;
}

.avatar-box {
  background: #dcdfe6;
  color: #fff;
}

.avatar-actions {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.avatar-btn {
  width: 100px;
}

.upload-tip {
  font-size: 12px;
  color: #909399;
}
</style>
