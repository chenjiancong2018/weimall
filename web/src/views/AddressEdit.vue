<script setup>
import { ref, onMounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { showToast, showSuccessToast } from 'vant';
import { addressApi } from '../api';

const router = useRouter();
const route = useRoute();
const editId = route.query.id;

const form = ref({ name: '', phone: '', province: '', city: '', district: '', detail: '', is_default: 0 });
const submitting = ref(false);

async function load() {
  if (!editId) return;
  try {
    const list = await addressApi.list();
    const a = list.find((x) => String(x.id) === String(editId));
    if (a) {
      form.value = { name: a.name, phone: a.phone, province: a.province || '', city: a.city || '', district: a.district || '', detail: a.detail, is_default: a.is_default };
    }
  } catch (e) {
    // 拦截器已处理
  }
}

async function submit() {
  if (!form.value.name.trim()) {
    showToast('请输入收货人姓名');
    return;
  }
  if (!/^1\d{10}$/.test(form.value.phone)) {
    showToast('请输入正确的手机号');
    return;
  }
  if (!form.value.detail.trim()) {
    showToast('请输入详细地址');
    return;
  }
  if (submitting.value) return;
  submitting.value = true;
  try {
    const payload = { ...form.value, name: form.value.name.trim(), phone: form.value.phone, detail: form.value.detail.trim(), is_default: form.value.is_default ? 1 : 0 };
    if (editId) {
      await addressApi.update(editId, payload);
      showSuccessToast('地址已更新');
    } else {
      await addressApi.add(payload);
      showSuccessToast('地址已保存');
    }
    setTimeout(() => router.back(), 400);
  } catch (e) {
    // 拦截器已处理
  } finally {
    submitting.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="page">
    <van-nav-bar :title="editId ? '编辑地址' : '新增地址'" left-arrow fixed placeholder @click-left="router.back()" />

    <van-form @submit="submit">
      <van-cell-group inset>
        <van-field v-model="form.name" label="收货人" placeholder="请输入姓名" clearable />
        <van-field v-model="form.phone" label="手机号" type="tel" maxlength="11" placeholder="请输入手机号" clearable />
        <van-field v-model="form.province" label="省份" placeholder="如：广东省" clearable />
        <van-field v-model="form.city" label="城市" placeholder="如：深圳市" clearable />
        <van-field v-model="form.district" label="区县" placeholder="如：南山区" clearable />
        <van-field v-model="form.detail" label="详细地址" type="textarea" rows="2" autosize placeholder="街道、门牌号等" />
      </van-cell-group>
      <div class="switch-row">
        <span>设为默认地址</span>
        <van-switch v-model="form.is_default" :active-value="1" :inactive-value="0" size="22" />
      </div>
      <div class="submit-wrap">
        <van-button round block type="primary" native-type="submit" :loading="submitting" loading-text="保存中..." color="var(--primary)">
          保存
        </van-button>
      </div>
    </van-form>
  </div>
</template>

<style scoped>
.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px;
  font-size: 14px;
}
.submit-wrap {
  margin: 16px;
}
</style>
