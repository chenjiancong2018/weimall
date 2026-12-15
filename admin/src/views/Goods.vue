<template>
  <div class="page-card">
    <!-- 查询区：参考图无查询控件，但需求文档 §3.4 要求按名称/分类查询，故保留并压缩尺寸 -->
    <div class="toolbar">
      <div class="toolbar-left">
        <el-input
          v-model="query.keyword"
          placeholder="按名称查询"
          clearable
          style="width: 180px"
          @keyup.enter="handleSearch"
          @clear="handleSearch"
        />
        <el-select
          v-model="query.category_id"
          placeholder="按分类查询"
          clearable
          style="width: 160px"
          @change="handleSearch"
        >
          <el-option
            v-for="c in categoryOptions"
            :key="c.id"
            :label="c.name"
            :value="c.id"
          />
        </el-select>
        <el-button type="primary" @click="handleSearch">查询</el-button>
      </div>
      <el-button type="primary" @click="openAdd">新增商品</el-button>
    </div>

    <!-- 表格 -->
    <el-table
      v-loading="loading"
      :data="list"
      border
      class="goods-table"
      style="width: 100%"
    >
      <el-table-column prop="id" label="商品编号" width="110" align="center" />
      <el-table-column prop="name" label="商品名称" width="111" show-overflow-tooltip />
      <el-table-column label="默认价格" width="111" align="center">
        <template #default="{ row }">
          <span class="price">¥{{ row.priceYuan }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="category_name" label="商品分类" width="111" align="center" />
      <el-table-column label="默认库存" width="111" align="center">
        <template #default="{ row }">
          <span :class="{ 'low-stock': row.stock < 10 }">{{ row.stock }}</span>
          <div v-for="v in row.variants" :key="v.id" :class="{ 'low-stock': v.stock < 10 }">{{ v.name }} × {{ v.stock }}</div>
        </template>
      </el-table-column>
      <el-table-column prop="intro" label="商品简介" min-width="170" show-overflow-tooltip />
      <el-table-column label="商品图片" width="111" align="center">
        <template #default="{ row }">
          <el-image
            v-if="row.cover"
            :src="fullImageUrl(row.cover)"
            class="thumb"
            fit="cover"
            :preview-src-list="[fullImageUrl(row.cover)]"
            preview-teleported
          />
          <span v-else>-</span>
        </template>
      </el-table-column>
      <!-- 上架/下架属扩展功能（需求文档 §8 第二批），参考图只有编辑与删除两个按钮 -->
      <el-table-column label="操作" width="200" align="center">
        <template #default="{ row }">
          <div class="ops">
            <el-button type="warning" size="small" @click="openEdit(row)">编辑</el-button>
            <el-button
              :type="row.on_sale ? 'info' : 'success'"
              size="small"
              @click="handleToggleOnsale(row)"
            >
              {{ row.on_sale ? '下架' : '上架' }}
            </el-button>
            <el-button type="danger" size="small" @click="handleDelete(row)">删除</el-button>
          </div>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="暂无商品数据" />
      </template>
    </el-table>

    <!-- 分页 -->
    <div class="pagination">
      <el-pagination
        v-model:current-page="query.page"
        v-model:page-size="query.pageSize"
        :total="total"
        :page-sizes="[10, 20, 50]"
        layout="total, sizes, prev, pager, next, jumper"
        @current-change="load"
        @size-change="handleSizeChange"
      />
    </div>

    <!-- 新增/编辑弹窗 -->
    <el-dialog
      v-model="dialogVisible"
      :title="isEdit ? '编辑商品' : '新增商品'"
      width="680px"
      :close-on-click-modal="false"
      top="5vh"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <el-form-item label="商品名称" prop="name">
          <el-input v-model="form.name" placeholder="请输入商品名称" />
        </el-form-item>
        <el-form-item label="分类名称" prop="category_id">
          <el-select v-model="form.category_id" placeholder="请选择分类" style="width: 100%">
            <el-option
              v-for="c in categoryOptions"
              :key="c.id"
              :label="c.name"
              :value="c.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="默认价格" prop="price">
          <el-input-number
            v-model="form.price"
            :min="0.01"
            :precision="2"
            :step="1"
            style="width: 200px"
          />
          <span class="unit">元</span>
        </el-form-item>
        <el-form-item label="默认库存" prop="stock">
          <el-input-number
            v-model="form.stock"
            :min="0"
            :precision="0"
            :step="1"
            style="width: 200px"
          />
        </el-form-item>
        <el-form-item label="商品图片" prop="cover">
          <el-upload
            class="cover-upload"
            :show-file-list="false"
            :http-request="uploadCover"
            :before-upload="beforeUpload"
            accept=".jpg,.jpeg,.png"
          >
            <img v-if="form.cover" :src="fullImageUrl(form.cover)" class="cover-preview" />
            <el-icon v-else class="cover-placeholder"><plus /></el-icon>
          </el-upload>
          <div class="upload-tip">支持 jpg/png，单张不超过 500KB</div>
        </el-form-item>
        <el-form-item label="商品相册">
          <el-upload
            list-type="picture-card"
            :file-list="albumFileList"
            :http-request="(opt) => uploadAlbum(opt)"
            :before-upload="beforeUpload"
            :on-remove="handleAlbumRemove"
            :on-preview="handlePreview"
            accept=".jpg,.jpeg,.png"
            multiple
          >
            <el-icon><plus /></el-icon>
          </el-upload>
          <div class="upload-tip">可上传多张图片（jpg/png，单张 ≤500KB）</div>
        </el-form-item>
        <el-form-item label="默认规格">
          <el-input v-model="form.spec" placeholder="如：12GB+512GB 黑色" />
        </el-form-item>
        <el-form-item label="附加规格">
          <div style="width:100%">
            <div v-for="(v, i) in form.variants" :key="v.id || 'new'+i" class="variant-row">
              <el-input v-model="v.name" maxlength="60" placeholder="规格名称" />
              <el-input-number v-model="v.yuan" :precision="2" :min="0.01" :controls="false" placeholder="价格（元）" />
              <el-input-number v-model="v.stock" :precision="0" :min="0" :controls="false" placeholder="库存" />
              <el-button v-if="!v.id" link @click="form.variants.splice(i, 1)">移除</el-button>
            </div>
            <el-button :disabled="form.variants.length >= 30" @click="form.variants.push({ name: '', yuan: form.price, stock: 0 })">添加规格</el-button>
            <div class="upload-tip">从左至右填写规格名、价格（元）、库存。已保存规格保留编号，缺货请设库存为 0。</div>
          </div>
        </el-form-item>
        <el-form-item label="商品简介">
          <el-input
            v-model="form.intro"
            type="textarea"
            :rows="3"
            placeholder="请输入商品简介"
          />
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
import { useRoute } from 'vue-router';
import { ref, reactive, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Plus } from '@element-plus/icons-vue';
import {
  getGoods,
  addGoods,
  updateGoods,
  deleteGoods,
  getCategories,
  uploadImage,
  setGoodsOnsale,
} from '../api/admin';
import { fullImageUrl, yuanToFen } from '../utils';

const loading = ref(false);
const list = ref([]);
const total = ref(0);
const route = useRoute();
const focusedId = ref(route.query.goodsId);
const query = reactive({
  keyword: String(route.query.keyword || ''),
  category_id: '',
  page: 1,
  pageSize: 10,
});

const categoryOptions = ref([]);

const dialogVisible = ref(false);
let inventorySnapshot;
const isEdit = ref(false);
const submitting = ref(false);
const formRef = ref();

// 相册使用 file-list 形式，url 字符串数组用于提交
const albumUrls = ref([]);
const albumFileList = ref([]);

const form = reactive({
  id: null,
  name: '',
  category_id: '',
  price: null,
  stock: 0,
  cover: '',
  spec: '',
  variants: [],
  intro: '',
});

const rules = {
  name: [{ required: true, message: '请输入商品名称', trigger: 'blur' }],
  category_id: [{ required: true, message: '请选择分类', trigger: 'change' }],
  price: [
    { required: true, message: '请输入价格', trigger: 'blur' },
    {
      validator: (rule, value, cb) => {
        if (value === null || value === undefined || Number(value) <= 0) {
          cb(new Error('价格必须大于 0'));
        } else {
          cb();
        }
      },
      trigger: 'blur',
    },
  ],
  stock: [
    {
      validator: (rule, value, cb) => {
        if (
          value === null ||
          value === undefined ||
          value === '' ||
          !Number.isInteger(Number(value)) ||
          Number(value) < 0
        ) {
          cb(new Error('库存必须为非负整数'));
        } else {
          cb();
        }
      },
      trigger: 'blur',
    },
  ],
};

async function loadCategories() {
  const res = await getCategories();
  categoryOptions.value = res.data || [];
}

async function load() {
  loading.value = true;
  try {
    const res = await getGoods({
      goods_id: focusedId.value,
      keyword: focusedId.value ? undefined : query.keyword || undefined,
      category_id: query.category_id || undefined,
      page: query.page,
      pageSize: query.pageSize,
    });
    // 参考图的表价不带多余小数：20.00 -> 20，26.80 -> 26.8（仅展示层处理）
    list.value = (res.data.list || []).map((g) => ({
      ...g,
      priceYuan: String(g.priceText ?? '').replace(/\.?0+$/, '') || '0',
    }));
    total.value = res.data.total || 0;
  } catch {
    // 拦截器已提示
  } finally {
    loading.value = false;
  }
}

function handleSearch() {
  focusedId.value = undefined;
  query.page = 1;
  load();
}

function handleSizeChange() {
  query.page = 1;
  load();
}

function openAdd() {
  isEdit.value = false;
  inventorySnapshot = undefined;
  form.id = null;
  form.name = '';
  form.category_id = '';
  form.price = null;
  form.stock = 0;
  form.cover = '';
  form.spec = '';
  form.variants = [];
  form.intro = '';
  albumUrls.value = [];
  albumFileList.value = [];
  dialogVisible.value = true;
  formRef.value?.clearValidate();
}

function openEdit(row) {
  isEdit.value = true;
  inventorySnapshot = [row.stock, ...row.variants.map(v => [v.id, v.stock])];
  form.id = row.id;
  form.name = row.name;
  form.category_id = row.category_id;
  form.price = row.priceText ? Number(row.priceText) : row.price / 100;
  form.stock = row.stock;
  form.cover = row.cover || '';
  form.spec = row.spec || '';
  form.variants = row.variants.map(v => ({ ...v, yuan: v.price / 100 }));
  form.intro = row.intro || '';
  albumUrls.value = Array.isArray(row.album) ? [...row.album] : [];
  albumFileList.value = albumUrls.value.map((u, i) => ({
    name: `相册图${i + 1}`,
    url: fullImageUrl(u),
  }));
  dialogVisible.value = true;
  formRef.value?.clearValidate();
}

// 图片上传前端校验（限 jpg/png、单张 <= 500KB）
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

// 封面图上传
async function uploadCover(opt) {
  try {
    const res = await uploadImage(opt.file);
    form.cover = res.data.url;
    ElMessage.success('图片上传成功');
  } catch {
    // 拦截器已提示
  }
}

// 相册图上传：成功后加入 albumUrls
async function uploadAlbum(opt) {
  try {
    const res = await uploadImage(opt.file);
    albumUrls.value.push(res.data.url);
    albumFileList.value.push({ name: opt.file.name, url: fullImageUrl(res.data.url) });
    ElMessage.success('图片上传成功');
  } catch {
    // 拦截器已提示
  }
}

// 移除相册图（el-upload 内部移除后同步 albumUrls）
function handleAlbumRemove(file) {
  const idx = albumFileList.value.findIndex((f) => f.url === file.url);
  if (idx >= 0) {
    albumUrls.value.splice(idx, 1);
    albumFileList.value.splice(idx, 1);
  }
}

function handlePreview(file) {
  window.open(file.url, '_blank');
}

async function handleSubmit() {
  if (submitting.value) return;
  try {
    await formRef.value.validate();
  } catch {
    return;
  }
  submitting.value = true;
  const payload = {
    name: form.name,
    category_id: form.category_id,
    price: yuanToFen(form.price),
    stock: Number(form.stock),
    inventory_snapshot: inventorySnapshot,
    cover: form.cover,
    album: albumUrls.value,
    spec: form.spec,
    variants: form.variants.map(v => ({ id: v.id, name: v.name.trim(), price: yuanToFen(v.yuan), stock: v.stock })),
    intro: form.intro,
  };
  try {
    if (isEdit.value) {
      await updateGoods(form.id, payload);
      ElMessage.success('保存成功');
    } else {
      await addGoods(payload);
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
  ElMessageBox.confirm(`确定删除商品「${row.name}」吗？`, '删除确认', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning',
  })
    .then(async () => {
      try {
        const res = await deleteGoods(row.id);
        ElMessage.success(res.message || '删除成功');
        load();
      } catch {
        // 拦截器已提示
      }
    })
    .catch(() => {});
}

function handleToggleOnsale(row) {
  const target = row.on_sale ? 0 : 1;
  const action = target ? '上架' : '下架';
  ElMessageBox.confirm(`确定将「${row.name}」${action}吗？`, `${action}确认`, {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning',
  })
    .then(async () => {
      try {
        await setGoodsOnsale(row.id, target);
        ElMessage.success(`${action}成功`);
        load();
      } catch {
        // 拦截器已提示
      }
    })
    .catch(() => {});
}

onMounted(() => {
  loadCategories();
  load();
});
</script>

<style scoped>
.variant-row { display: grid; grid-template-columns: 2fr 1fr 1fr 50px; gap: 6px; margin-bottom: 8px; }
.variant-row .el-input-number { width: 100%; }
.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.toolbar-left {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}

/* 表格：对齐参考图 admin-goods.png —— 表头纯白、圆角边框、行高随内容自然撑开 */
.goods-table :deep(.el-table__header th) {
  height: 39px;
  padding: 0;
  background: #ffffff;
  font-weight: 400;
  color: #909399;
}

.goods-table :deep(.el-table__body td) {
  padding: 6px 0;
  color: #606266;
}

.goods-table :deep(.el-table__body td .cell) {
  padding: 0 12px;
  line-height: 24px;
}

.goods-table :deep(.el-table__row:hover > td) {
  background: #f5f7fa;
}

/* 操作列：三个按钮不换行 */
.ops {
  display: flex;
  gap: 10px;
  justify-content: center;
  white-space: nowrap;
}

.ops :deep(.el-button + .el-button) {
  margin-left: 0;
}

.price {
  color: #606266;
}

.low-stock {
  color: #e6a23c;
  font-weight: 600;
}

/* 列表缩略图：列宽 111，左右各留 12px */
.thumb {
  width: 86px;
  height: 86px;
  border-radius: 4px;
  display: block;
  margin: 0 auto;
}

.pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

.unit {
  margin-left: 8px;
  color: #909399;
}

.cover-upload {
  display: inline-block;
}

.cover-preview {
  width: 100px;
  height: 100px;
  object-fit: cover;
  border-radius: 6px;
  display: block;
}

.cover-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100px;
  height: 100px;
  font-size: 24px;
  color: #c0c4cc;
  border: 1px dashed #dcdfe6;
  border-radius: 6px;
}

.upload-tip {
  font-size: 12px;
  color: #909399;
  line-height: 1.6;
  margin-top: 4px;
}
</style>
