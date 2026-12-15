<script setup>
import { ref } from 'vue';
import { showToast, showSuccessToast } from 'vant';
import { orderApi } from '../api';

const props = defineProps({ order: { type: Object, required: true }, detail: Boolean });
const emit = defineEmits(['changed']);
const visible = ref(false);
const reason = ref('');
const note = ref('');
const reasons = ['不想要了', '拍错商品', '商品质量问题', '商品与描述不符', '物流问题', '其他'];
const labels = { pending: '等待商家审核', approved: '模拟退款完成', rejected: '退款申请已驳回' };

async function submit(action) {
  if (action !== 'confirm') return true;
  if (!reason.value || (reason.value === '其他' && !note.value.trim())) {
    showToast('请选择原因，选择其他时请填写说明');
    return false;
  }
  try {
    await orderApi.refund(props.order.id, { reason: reason.value, note: note.value.trim() });
    showSuccessToast('申请已提交');
    emit('changed');
    return true;
  } catch {
    return false;
  }
}
</script>

<template>
  <details v-if="detail && order.previous_refunds?.length" class="progress">
    <summary>此前申请（{{ order.previous_refunds.length }}）</summary>
    <p v-for="r in order.previous_refunds" :key="r.id">{{ r.created_at }} · {{ r.reason }} · 驳回原因：{{ r.reply }}</p>
  </details>
  <div v-if="order.refund" class="progress" :class="order.refund.status">
    <strong>{{ labels[order.refund.status] }} · ¥{{ (order.refund.amount / 100).toFixed(2) }}</strong>
    <div v-if="detail">
      <p>{{ order.refund.created_at }} 提交 · {{ order.refund.reason }}</p>
      <p v-if="order.refund.note">{{ order.refund.note }}</p>
      <p v-if="order.refund.resolved_at">{{ order.refund.resolved_at }} 审核完成</p>
    </div>
    <p v-if="order.refund.reply">商家回复：{{ order.refund.reply }}</p>
    <p v-if="order.status === 'aftersale' && order.refund.original_status !== 'paid'">请与商家线下协调退货，商家收到商品后审核。</p>
  </div>
  <div v-if="['paid','shipping','comment','done'].includes(order.status)" class="refund-action">
    <van-button plain size="small" round @click="visible = true">{{ order.refund ? '重新申请' : '申请退款' }}</van-button>
    <van-dialog v-model:show="visible" title="申请整单退款" show-cancel-button
      confirm-button-text="提交申请" :before-close="submit">
      <div class="refund-form">
        <strong>模拟退款 ¥{{ order.payText }}</strong>
        <p>{{ order.status === 'paid' ? '审核通过后退回已用优惠券。' : '需联系商家退回整单商品，确认收回后退款。' }}</p>
        <select v-model="reason" aria-label="退款原因">
          <option value="" disabled>请选择退款原因</option>
          <option v-for="item in reasons" :key="item">{{ item }}</option>
        </select>
        <van-field v-model="note" type="textarea" maxlength="300" rows="3" show-word-limit
          placeholder="补充说明（选择其他时必填）" />
      </div>
    </van-dialog>
  </div>
</template>

<style scoped>
.refund-action { display: flex; justify-content: flex-end; padding: 8px 12px; }
.progress, .refund-form { font-size: 13px; line-height: 1.6; overflow-wrap: anywhere; }
.progress { background: #fff6e6; color: #814509; padding: 10px 12px; border-radius: 10px; margin: 8px 0; }
.approved { background: #eaf8f2; color: #116447; }
.rejected { background: #fff0ed; color: #96331f; }
p { margin: 4px 0; }
.refund-form { padding: 14px 20px; }
.refund-form strong { font-size: 18px; }
select { width: 100%; padding: 10px; margin: 8px 0; border-radius: 8px; border: 1px solid #ddd; }
</style>
