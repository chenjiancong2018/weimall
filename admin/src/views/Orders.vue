<template>
  <div class="page-card">
    <div class="refund-summary">
      <button @click="filterRefunds('aftersale')">待审核 <b>{{ stats.pending }}</b></button>
      <button @click="filterRefunds('refunded')">已退款 <b>{{ stats.approved }}</b></button>
      <span>累计模拟退款 <b>¥{{ (stats.amount / 100).toFixed(2) }}</b></span>
    </div>
    <!-- 查询区 -->
    <div class="toolbar">
      <div class="toolbar-left">
        <el-input
          v-model="query.keyword"
          placeholder="订单号 / 用户名"
          clearable
          style="width: 200px"
          @keyup.enter="handleSearch"
          @clear="handleSearch"
        />
        <el-select
          v-model="query.status"
          placeholder="订单状态"
          clearable
          style="width: 150px"
          @change="handleSearch"
        >
          <el-option label="全部成交" value="completed" />
          <el-option
            v-for="(v, k) in statusMap"
            :key="k"
            :label="v"
            :value="k"
          />
        </el-select>
        <label>下单日期 <input v-model="query.start" type="date" aria-label="开始日期" /> 至
          <input v-model="query.end" type="date" aria-label="结束日期" /></label>
        <label>优惠后金额（元）
          <input v-model="query.min" type="number" min="0" step="0.01" placeholder="最低" /> 至
          <input v-model="query.max" type="number" min="0" step="0.01" placeholder="最高" /></label>
        <el-button type="primary" @click="handleSearch">查询</el-button>
        <el-button @click="filterRefunds('')">重置</el-button>
        <el-button :loading="exporting" :disabled="loading" @click="handleExport">按条件导出 CSV</el-button>
      </div>
    </div>

    <!-- 表格 -->
    <el-table
      v-loading="loading"
      :data="list"
      border
      stripe
      style="width: 100%"
    >
      <el-table-column prop="order_no" label="订单号" min-width="150" />
      <el-table-column prop="username" label="用户名" width="90" show-overflow-tooltip />
      <el-table-column label="商品" min-width="180">
        <template #default="{ row }">
          <div v-for="it in row.items" :key="it.id" class="order-goods">
            <span class="ellipsis">{{ it.name }} {{ it.spec }}</span>
            <span class="qty">×{{ it.quantity }}</span>
          </div>
        </template>
      </el-table-column>
      <el-table-column label="订单金额" width="105" align="right">
        <template #default="{ row }">
          <span class="price">￥{{ row.totalText }}</span>
        </template>
      </el-table-column>
      <el-table-column label="优惠" width="70" align="right">
        <template #default="{ row }">
          <span v-if="row.discount > 0" class="discount">-￥{{ row.discountText }}</span>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="实付" width="105" align="right">
        <template #default="{ row }">
          <span class="price">￥{{ row.payText }}</span>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="88" align="center">
        <template #default="{ row }">
          <el-tag :type="statusTagType(row.status)">{{ statusMap[row.status] || row.status }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="created_at" label="下单时间" width="160" />
      <el-table-column label="操作" width="110" align="center" fixed="right">
        <template #default="{ row }">
          <el-button type="primary" link @click="openDetail(row)">{{ row.status === 'aftersale' ? '审核退款' : '详情' }}</el-button>
          <el-button
            v-if="row.status === 'paid'"
            type="success"
            link
            @click="handleShip(row)"
          >
            发货
          </el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="暂无订单数据" />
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

    <!-- 详情弹窗 -->
    <el-dialog v-model="detailVisible" title="订单详情" width="720px">
      <div v-if="detail" class="order-detail">
        <el-descriptions :column="2" border>
          <el-descriptions-item v-if="detail.cancel_reason" label="取消原因">
            {{ detail.cancel_reason === 'timeout' ? '付款超时' : '用户取消' }}
          </el-descriptions-item>
          <el-descriptions-item v-if="detail.status === 'pending' && detail.expires_at" label="付款截止">
            {{ new Date(detail.expires_at).toLocaleString('zh-CN') }}
          </el-descriptions-item>
          <el-descriptions-item v-if="detail.promotion" label="活动优惠">
            {{ detail.promotion.title }} · 减 ¥{{ (detail.promotion.saving / 100).toFixed(2) }}
          </el-descriptions-item>
          <el-descriptions-item label="订单号">{{ detail.order_no }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="statusTagType(detail.status)">{{ statusMap[detail.status] || detail.status }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="用户名">{{ detail.username }}</el-descriptions-item>
          <el-descriptions-item label="下单时间">{{ detail.created_at }}</el-descriptions-item>
          <el-descriptions-item label="收货人" :span="2">
            <template v-if="detail.address">
              {{ detail.address.name }} {{ detail.address.phone }}
              {{ [detail.address.province, detail.address.city, detail.address.district, detail.address.detail].filter(Boolean).join(' ') }}
            </template>
            <span v-else>-</span>
          </el-descriptions-item>
        </el-descriptions>
        <section v-if="detail.tracking?.length || detail.status==='shipping'" class="refund-review">
          <strong>物流与退货记录</strong>
          <p v-for="t in detail.tracking" :key="t.id">{{ t.created_at }} · {{ t.refund_id ? '退货 #'+t.refund_id : '发货' }} · {{ t.carrier }} {{ t.number }} · {{ t.note }}</p>
          <el-button v-if="detail.status==='shipping'" @click="handleShip(detail)">更新物流</el-button>
        </section>
        <section v-if="detail.refund" class="refund-review">
          <details v-if="detail.previous_refunds?.length">
            <summary>此前申请（{{ detail.previous_refunds.length }}）</summary>
            <p v-for="r in detail.previous_refunds" :key="r.id">{{ r.created_at }} · {{ r.reason }} {{ r.note }} · 驳回原因：{{ r.reply }}</p>
          </details>
          <strong>整单模拟退款 ¥{{ (detail.refund.amount / 100).toFixed(2) }} ·
            {{ { pending: '待审核', approved: '已通过', rejected: '已驳回' }[detail.refund.status] }}
          </strong>
          <p>{{ detail.refund.created_at }} · {{ detail.refund.reason }} {{ detail.refund.note }}</p>
          <p v-if="detail.refund.reply">审核说明：{{ detail.refund.reply }}</p>
          <template v-if="detail.refund.status === 'pending'">
            <p v-if="detail.refund.original_status === 'paid'">未发货，退款后自动回库。</p>
            <label v-else>退货验收
              <select v-model="inspection">
                <option value="">尚未收回</option>
                <option value="stock">已收回，可重新销售</option>
                <option value="damaged">已收回，不回库</option>
              </select>
            </label>
            <el-input v-model="reply" type="textarea" maxlength="300" show-word-limit
              placeholder="审核说明（驳回时必填）" />
            <el-button :disabled="saving" @click="decide('reject')">驳回申请</el-button>
            <el-button type="primary" :loading="saving" @click="decide('approve')">同意退款</el-button>
          </template>
        </section>
        <div class="detail-items">
          <div v-for="it in detail.items" :key="it.id" class="detail-item">
            <img v-if="it.cover" :src="fullImageUrl(it.cover)" :alt="it.name" />
            <div class="di-info">
              <div class="di-name">{{ it.name }} {{ it.spec }}</div>
              <div class="di-price">￥{{ (it.price / 100).toFixed(2) }} × {{ it.quantity }}</div>
            </div>
          </div>
        </div>
        <div class="detail-total">
          <span>订单金额 ￥{{ detail.totalText }}</span>
          <span v-if="detail.discount > 0">优惠 -￥{{ detail.discountText }}</span>
          <span class="pay">实付 ￥{{ detail.payText }}</span>
        </div>
      </div>
    </el-dialog>
  </div>
  <el-dialog v-model="shipping" :title="parcel.update?'更新物流':'填写发货运单'" width="420px">
    <el-form label-width="80px">
      <el-form-item label="承运商"><el-input v-model.trim="parcel.carrier" maxlength="30" /></el-form-item>
      <el-form-item label="运单号"><el-input v-model.trim="parcel.number" maxlength="40" placeholder="5 至 40 位字母、数字或短横线" /></el-form-item>
      <el-form-item v-if="parcel.update" label="进度"><el-input v-model.trim="parcel.note" maxlength="120" placeholder="请填写已核实的实际进度" /></el-form-item>
    </el-form>
    <template #footer><el-button type="primary" :loading="sending" @click="sendParcel">{{ parcel.update?'保存并通知买家':'确认发货' }}</el-button></template>
  </el-dialog>
</template>

<script setup>
import { useRoute } from 'vue-router';
import { ref, reactive, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { trackOrder, decideRefund, getOrders, getOrderDetail, shipOrder, exportOrders } from '../api/admin';
import { fullImageUrl } from '../utils';

import {statusMap} from '../orderLabels';
function statusTagType(s) {
  const map = {
    pending: 'warning',
    paid: 'primary',
    shipping: 'primary',
    comment: 'success',
    done: 'success',
    canceled: 'info',
    aftersale: 'danger',
  };
  return map[s] || 'info';
}

const stats = ref({ pending: 0, approved: 0, amount: 0 });
const reply = ref('');
const inspection = ref('');
const saving = ref(false);

function filterRefunds(status) {
  Object.assign(query, { keyword: '', start: '', end: '', min: '', max: '', status });
  handleSearch();
}

async function decide(action) {
  if (saving.value) return;
  const refund = detail.value.refund;
  const approve = action === 'approve';
  if (!approve && !reply.value.trim()) return ElMessage.warning('请填写驳回原因');
  if (approve && refund.original_status !== 'paid' && !inspection.value)
    return ElMessage.warning('请先确认已收回商品并选择回库方式');
  saving.value = true;
  const data = { action, reply: reply.value.trim(), returned: !!inspection.value, restock: inspection.value === 'stock' };
  try {
    const message = approve ? `确认整单模拟退款 ¥${(refund.amount / 100).toFixed(2)}？` : '确认驳回申请并恢复订单状态？';
    await ElMessageBox.confirm(message, '确认审核', { confirmButtonText: '确认', cancelButtonText: '取消' });
    await decideRefund(refund.id, data);
    detailVisible.value = false;
    ElMessage.success(approve ? '模拟退款完成' : '申请已驳回');
    handleSearch();
  } catch {
    // 取消确认时保留输入，接口错误由拦截器提示。
  } finally {
    saving.value = false;
  }
}

const loading = ref(false);
const list = ref([]);
const total = ref(0);
const initial = useRoute().query;
const query = reactive({ keyword: '', status: initial.status || '', page: 1, pageSize: 10,
  start: initial.start || '', end: initial.end || '', min: '', max: '' });
const exporting = ref(false);
let revision = 0;

function filters() {
  const { keyword, status, start, end, min, max } = query;
  if (start && end && start > end) {
    ElMessage.warning('开始日期不能晚于结束日期');
    return null;
  }
  const result = { keyword: keyword.trim() || undefined, status: status || undefined,
    start: start || undefined, end: end || undefined };
  for (const [key, value] of Object.entries({ min, max })) {
    if (value === '') continue;
    if (!/^\d+(\.\d{1,2})?$/.test(String(value)) || !Number.isSafeInteger(Math.round(value * 100))) {
      ElMessage.warning('请输入非负金额，最多两位小数');
      return null;
    }
    result[key] = Math.round(value * 100);
  }
  if (result.min > result.max) {
    ElMessage.warning('最低金额不能超过最高金额');
    return null;
  }
  return result;
}

const detailVisible = ref(false);
const detail = ref(null);

async function load() {
  const params = filters();
  if (!params) return;
  const id = ++revision;
  loading.value = true;
  try {
    const res = await getOrders({ ...params, page: query.page, pageSize: query.pageSize });
    if (id !== revision) return;
    stats.value = res.data.refunds;
    list.value = res.data.list || [];
    total.value = res.data.total || 0;
  } catch {
    // 拦截器已提示
  } finally {
    if (id === revision) loading.value = false;
  }
}

function handleSearch() {
  query.page = 1;
  load();
}

function handleSizeChange() {
  query.page = 1;
  load();
}

async function openDetail(row) {
  try {
    const res = await getOrderDetail(row.id);
    reply.value = '';
    inspection.value = '';
    detail.value = res.data;
    detailVisible.value = true;
  } catch {
    // 拦截器已提示
  }
}

const parcel=ref({}),shipping=ref(false),sending=ref(false);
function handleShip(row){
  const last=row.tracking?.find(t=>!t.refund_id);
  parcel.value={id:row.id,update:row.status==='shipping',carrier:last?.carrier||'',number:last?.number||'',note:''};
  shipping.value=true;
}
async function sendParcel(){
  if(sending.value)return;
  sending.value=true;
  const {id,update,carrier,number,note}=parcel.value;
  try{
    await (update?trackOrder:shipOrder)(id,{carrier,number,note});
    ElMessage.success(update?'物流已更新':'发货成功');
    shipping.value=false;
    if(update)await openDetail({id});
    load();
  }catch{}finally{sending.value=false}
}

async function handleExport() {
  try {
    const params = filters();
    if (!params) return;
    exporting.value = true;
    const blob = await exportOrders(params);
    if (!blob.type.includes('text/csv')) return ElMessage.error('导出失败，请检查筛选条件');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `订单导出_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    ElMessage.success('导出成功');
  } catch {
    // 拦截器已提示
  } finally {
    exporting.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.toolbar-left label { display:flex; align-items:center; gap:6px; font-size:13px; color:#526078; }
.toolbar-left input { border:1px solid #dcdfe6; padding:5px 8px; border-radius:4px; height:32px; color:#49566b; }
.toolbar-left input[type=number] { width:95px; }
.refund-summary { display: flex; gap: 14px; margin-bottom: 18px; flex-wrap: wrap; }
.refund-summary > * { background: #f3f7fc; border: 0; border-radius: 8px; padding: 14px 20px; font-size: 14px; color: #475569; }
.refund-summary button { cursor: pointer; }
.refund-summary button:hover { background: #e0edff; }
.refund-summary b { margin-left: 10px; font-size: 19px; color: #24569a; }
.refund-review { padding: 16px; margin: 12px 0; background: #f4f7fb; border-radius: 8px; overflow-wrap: anywhere; }
.refund-review select { padding: 6px; }
.refund-review .el-textarea { margin: 12px 0; }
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
.price {
  color: #f56c6c;
  font-weight: 600;
  white-space: nowrap;
}
.discount {
  color: #67c23a;
  font-size: 12px;
}
.order-goods {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
  padding: 2px 0;
}
.order-goods .ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 170px;
}
.qty {
  color: #909399;
  flex-shrink: 0;
}
.pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}
.detail-items {
  margin-top: 16px;
  max-height: 280px;
  overflow-y: auto;
}
.detail-item {
  display: flex;
  gap: 10px;
  padding: 8px 0;
  border-bottom: 1px solid #ebeef5;
}
.detail-item img {
  width: 56px;
  height: 56px;
  border-radius: 4px;
  object-fit: cover;
}
.di-info {
  flex: 1;
}
.di-name {
  font-size: 14px;
}
.di-price {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
}
.detail-total {
  margin-top: 16px;
  text-align: right;
  font-size: 14px;
}
.detail-total span {
  margin-left: 16px;
}
.detail-total .pay {
  color: #f56c6c;
  font-weight: 700;
  font-size: 16px;
}
</style>

