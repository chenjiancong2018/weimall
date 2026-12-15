<template>
  <div class="page-card">
    <div class="toolbar">
      <div class="toolbar-left">
        <el-input
          v-model="query.name"
          placeholder="按名称查询"
          clearable
          style="width: 220px"
          @keyup.enter="handleSearch"
          @clear="handleSearch"
        />
        <el-button type="primary" @click="handleSearch">查询</el-button>
      </div>
      <el-button type="primary" @click="openAdd">新增分类</el-button>
    </div>

    <!-- 样式参照商品管理页（需求文档 §3.3）：无斑马纹、表头纯白、行高随内容 -->
    <el-table
      v-loading="loading"
      :data="list"
      border
      class="cats-table"
      style="width: 100%"
    >
      <el-table-column prop="id" label="编号" width="100" align="center" />
      <el-table-column prop="name" label="分类名称" min-width="200" />
      <el-table-column prop="goodsCount" label="商品数量" width="120" align="center" />
      <el-table-column label="操作" width="200" align="center">
        <template #default="{ row }">
          <el-button type="warning" size="small" @click="openEdit(row)">编辑</el-button>
          <el-button type="danger" size="small" @click="handleDelete(row)">删除</el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="暂无分类数据" />
      </template>
    </el-table>

    <!-- 新增/编辑弹窗 -->
    <el-dialog
      v-model="dialogVisible"
      :title="isEdit ? '编辑分类' : '新增分类'"
      width="420px"
      :close-on-click-modal="false"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="80px">
        <el-form-item label="分类名称" prop="name">
          <el-input v-model="form.name" placeholder="请输入分类名称" />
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
import { ref, reactive, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  getCategories,
  addCategory,
  updateCategory,
  deleteCategory,
} from '../api/admin';

const loading = ref(false);
const list = ref([]);
const query = reactive({ name: '' });

const dialogVisible = ref(false);
const isEdit = ref(false);
const submitting = ref(false);
const formRef = ref();
const form = reactive({ id: null, name: '' });

const rules = {
  name: [{ required: true, message: '请输入分类名称', trigger: 'blur' }],
};

async function load() {
  loading.value = true;
  try {
    const res = await getCategories({ name: query.name || undefined });
    list.value = res.data || [];
  } catch {
    // 拦截器已提示
  } finally {
    loading.value = false;
  }
}

function handleSearch() {
  load();
}

function openAdd() {
  isEdit.value = false;
  form.id = null;
  form.name = '';
  dialogVisible.value = true;
  formRef.value?.clearValidate();
}

function openEdit(row) {
  isEdit.value = true;
  form.id = row.id;
  form.name = row.name;
  dialogVisible.value = true;
  formRef.value?.clearValidate();
}

async function handleSubmit() {
  if (submitting.value) return;
  try {
    await formRef.value.validate();
  } catch {
    return;
  }
  submitting.value = true;
  try {
    if (isEdit.value) {
      await updateCategory(form.id, { name: form.name });
      ElMessage.success('保存成功');
    } else {
      await addCategory({ name: form.name });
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
  ElMessageBox.confirm(`确定删除分类「${row.name}」吗？`, '删除确认', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning',
  })
    .then(async () => {
      try {
        const res = await deleteCategory(row.id);
        ElMessage.success(res.message || '删除成功');
        load();
      } catch {
        // 分类下有商品时后端拒绝，拦截器已 toast message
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

.toolbar-left {
  display: flex;
  gap: 12px;
}

/* 与商品管理页保持一致：表头纯白、无斑马纹、行高由内容撑开 */
.cats-table :deep(.el-table__header th) {
  height: 39px;
  padding: 0;
  background: #ffffff;
  font-weight: 400;
  color: #909399;
}

.cats-table :deep(.el-table__body td) {
  padding: 6px 0;
  color: #606266;
}

.cats-table :deep(.el-table__body td .cell) {
  padding: 0 12px;
  line-height: 24px;
}

.cats-table :deep(.el-table__row:hover > td) {
  background: #f5f7fa;
}

.cats-table :deep(.el-button + .el-button) {
  margin-left: 10px;
}
</style>
