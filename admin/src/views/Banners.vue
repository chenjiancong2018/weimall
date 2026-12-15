<template>
  <div class="page-card">
    <StoreEditor />
    <div class="toolbar">
      <div class="toolbar-left">
        <span class="tip">轮播图展示在移动端首页顶部，建议尺寸 750×375</span>
      </div>
      <el-button type="primary" @click="openAdd">新增轮播图</el-button>
    </div>

    <el-table v-loading="loading" :data="list" border stripe style="width: 100%">
      <el-table-column prop="id" label="编号" width="70" align="center" />
      <el-table-column label="图片" width="200" align="center">
        <template #default="{ row }">
          <el-image
            v-if="row.image"
            :src="fullImageUrl(row.image)"
            class="banner-thumb"
            fit="cover"
            :preview-src-list="[fullImageUrl(row.image)]"
            preview-teleported
          />
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column prop="title" label="标题" min-width="160" show-overflow-tooltip />
      <el-table-column label="跳转" min-width="220" show-overflow-tooltip>
        <template #default="{ row }">
          <span v-if="row.goods_id">
            <el-tag size="small" type="success" effect="plain">商品</el-tag>
            {{ row.goods_name || '#' + row.goods_id }}
          </span>
          <span v-else>{{ row.link || '-' }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="sort" label="排序" width="90" align="center" />
      <el-table-column label="操作" width="160" align="center" fixed="right">
        <template #default="{ row }">
          <el-button type="primary" link @click="openEdit(row)">编辑</el-button>
          <el-button type="danger" link @click="handleDelete(row)">删除</el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="暂无轮播图" />
      </template>
    </el-table>

    <!-- 新增/编辑弹窗 -->
    <el-dialog
      v-model="dialogVisible"
      :title="isEdit ? '编辑轮播图' : '新增轮播图'"
      width="560px"
      :close-on-click-modal="false"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-form-item label="标题" prop="title">
          <el-input v-model="form.title" placeholder="请输入标题" />
        </el-form-item>
        <el-form-item label="图片" prop="image">
          <el-upload
            class="banner-upload"
            :show-file-list="false"
            :http-request="uploadImageFile"
            :before-upload="beforeUpload"
            accept=".jpg,.jpeg,.png"
          >
            <img v-if="form.image" :src="fullImageUrl(form.image)" class="banner-preview" />
            <el-icon v-else class="banner-placeholder"><plus /></el-icon>
          </el-upload>
          <div class="upload-tip">支持 jpg/png，单张不超过 500KB</div>
        </el-form-item>
        <el-form-item label="跳转链接">
          <el-input v-model="form.link" placeholder="/goods/1、/category 或 /coupon-center，留空仅展示" />
        </el-form-item>
        <el-form-item label="排序" prop="sort">
          <el-input-number v-model="form.sort" :min="0" :precision="0" :step="1" style="width: 160px" />
          <span class="unit">数字越小越靠前</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmit">
          {{ isEdit ? '保存' : '新增' }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import StoreEditor from './StoreEditor.vue';
import { ref, reactive, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Plus } from '@element-plus/icons-vue';
import { getBanners, addBanner, updateBanner, deleteBanner, uploadImage } from '../api/admin';
import { fullImageUrl } from '../utils';

const loading = ref(false);
const list = ref([]);
const dialogVisible = ref(false);
const isEdit = ref(false);
const submitting = ref(false);
const formRef = ref();

const form = reactive({ id: null, title: '', image: '', link: '', sort: 0 });

const rules = {
  title: [{ required: true, message: '请输入标题', trigger: 'blur' }],
  image: [{ required: true, message: '请上传图片', trigger: 'change' }],
};

async function load() {
  loading.value = true;
  try {
    const res = await getBanners();
    list.value = res.data || [];
  } catch {
    // 拦截器已提示
  } finally {
    loading.value = false;
  }
}

function openAdd() {
  isEdit.value = false;
  form.id = null;
  form.title = '';
  form.image = '';
  form.link = '';
  form.sort = 0;
  dialogVisible.value = true;
  formRef.value?.clearValidate();
}

function openEdit(row) {
  isEdit.value = true;
  form.id = row.id;
  form.title = row.title;
  form.image = row.image || '';
  form.link = row.link || (row.goods_id ? '/goods/'+row.goods_id : '');
  form.sort = row.sort || 0;
  dialogVisible.value = true;
  formRef.value?.clearValidate();
}

function beforeUpload(file) {
  const okType = ['image/jpeg', 'image/png'].includes(file.type);
  if (!okType) {
    ElMessage.error('仅支持 jpg/png 图片');
    return false;
  }
  if (file.size > 500 * 1024) {
    ElMessage.error('图片不能超过 500KB');
    return false;
  }
  return true;
}

async function uploadImageFile(opt) {
  try {
    const res = await uploadImage(opt.file);
    form.image = res.data.url;
    ElMessage.success('图片上传成功');
  } catch {
    // 拦截器已提示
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
  const payload = { title: form.title, image: form.image, link: form.link.trim(), goods_id: /^[/]goods[/][1-9]\d*$/.test(form.link.trim()) ? Number(form.link.trim().split("/")[2]) : null, sort: Number(form.sort) };
  try {
    if (isEdit.value) {
      await updateBanner(form.id, payload);
      ElMessage.success('保存成功');
    } else {
      await addBanner(payload);
      ElMessage.success('新增成功');
    }
    dialogVisible.value = false;
    load();
  } catch {
    // 拦截器已提示
  } finally {
    submitting.value = false;
  }
}

function handleDelete(row) {
  ElMessageBox.confirm(`确定删除轮播图「${row.title}」吗？`, '删除确认', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning',
  })
    .then(async () => {
      try {
        await deleteBanner(row.id);
        ElMessage.success('删除成功');
        load();
      } catch {
        // 拦截器已提示
      }
    })
    .catch(() => {});
}

onMounted(load);
</script>

<style scoped>
.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}
.toolbar-left .tip {
  font-size: 13px;
  color: #909399;
}
.banner-thumb {
  width: 150px;
  height: 60px;
  border-radius: 4px;
}
.banner-upload {
  display: inline-block;
}
.banner-preview {
  width: 180px;
  height: 72px;
  object-fit: cover;
  border-radius: 6px;
  display: block;
}
.banner-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 180px;
  height: 72px;
  font-size: 24px;
  color: #c0c4cc;
  border: 1px dashed #dcdfe6;
  border-radius: 6px;
}
.upload-tip {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
}
.unit {
  margin-left: 8px;
  color: #909399;
  font-size: 12px;
}
</style>
