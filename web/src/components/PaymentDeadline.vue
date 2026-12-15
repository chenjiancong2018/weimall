<script setup>
defineProps({ order: { type: Object, required: true } });
defineEmits(['expired']);
</script>

<template>
  <div v-if="order.status === 'pending' && order.remaining_ms != null" class="deadline">
    <van-icon name="clock-o" />
    剩余付款时间
    <van-count-down :time="order.remaining_ms" format="mm:ss" @finish="$emit('expired')" />
  </div>
  <div v-else-if="order.cancel_reason === 'timeout'" class="deadline closed">付款超时，订单已取消</div>
</template>

<style scoped>
.deadline {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 9px 12px;
  margin: 8px 0;
  border-radius: 8px;
  background: #fff4e8;
  color: #99400a;
  font-size: 13px;
}
.deadline :deep(.van-count-down) {
  color: inherit;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.closed { background: #f5f6f8; color: #626771; }
</style>
