<script setup>
// 通用骨架屏：模拟列表加载占位，按 type 区分形态
defineProps({
  // 'card' 两列商品卡片 | 'list' 横向列表 | 'row' 单行文本
  type: { type: String, default: 'card' },
  // 骨架数量
  count: { type: Number, default: 4 },
});
</script>

<template>
  <div class="skeleton-wrap">
    <template v-if="type === 'card'">
      <div v-for="i in count" :key="i" class="skeleton-card">
        <van-skeleton class="img" />
        <div class="meta">
          <van-skeleton title :row="2" />
        </div>
      </div>
    </template>
    <template v-else-if="type === 'list'">
      <div v-for="i in count" :key="i" class="skeleton-list">
        <van-skeleton class="thumb" />
        <div class="meta">
          <van-skeleton title :row="2" />
        </div>
      </div>
    </template>
    <template v-else>
      <div v-for="i in count" :key="i" class="skeleton-row">
        <van-skeleton title :row="1" />
      </div>
    </template>
  </div>
</template>

<style scoped>
.skeleton-wrap {
  padding: 8px;
}
.skeleton-card {
  display: inline-block;
  width: calc(50% - 8px);
  margin: 4px;
  background: var(--card-bg);
  border-radius: 8px;
  overflow: hidden;
  vertical-align: top;
}
.skeleton-card .img {
  height: 0;
  padding-bottom: 100%;
}
.skeleton-card .meta {
  padding: 8px 10px 12px;
}
.skeleton-list {
  display: flex;
  gap: 10px;
  padding: 10px;
  background: var(--card-bg);
  border-radius: 8px;
  margin: 8px;
}
.skeleton-list .thumb {
  width: 80px;
  height: 80px;
  flex-shrink: 0;
}
.skeleton-list .meta,
.skeleton-row {
  flex: 1;
  min-width: 0;
}
.skeleton-row {
  margin: 12px 8px;
}
</style>
