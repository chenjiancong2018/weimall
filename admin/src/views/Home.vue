<template>
  <div class="home-page" v-loading="loading">
    <!-- 第一行：管理员卡（固定宽） + 统计卡（自适应） -->
    <div class="top-row">
      <div class="panel admin-card">
        <div class="admin-head">
          <el-avatar :size="50" :src="adminAvatar" class="admin-avatar">
            <el-icon v-if="!adminAvatar" :size="30"><user-filled /></el-icon>
          </el-avatar>
          <div class="admin-meta">
            <div class="admin-name">{{ admin.username || '-' }}</div>
            <div class="admin-role">{{ admin.role || '超级管理员' }}</div>
          </div>
        </div>
        <div class="admin-body">
          <div class="admin-line">登录时间: {{ admin.loginTime || '-' }}</div>
          <div class="admin-line">登录地点: {{ admin.loginPlace || '-' }}</div>
        </div>
      </div>

      <div class="panel stat-card">
        <div class="panel-head">{{ statTitle }}</div>
        <div class="stat-list">
          <div v-for="s in statItems" :key="s.label" class="stat-item">
            <div class="stat-icon" :style="{ background: s.color }">
              <el-icon :size="42"><document /></el-icon>
            </div>
            <div class="stat-info">
              <div class="stat-value">{{ s.value }}</div>
              <div class="stat-label">{{ s.label }}</div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 第二行：两张图表 -->
    <div class="chart-row">
      <div class="panel chart-card">
        <div class="chart-head">
          <span class="chart-title">{{ year }}年度成交额</span>
          <span class="chart-legend">
            <i class="legend-line"></i>
            <span>成交额</span>
          </span>
        </div>
        <div class="chart-unit">单位（千元）</div>
        <div ref="salesRef" class="chart"></div>
      </div>

      <div class="panel chart-card">
        <div class="chart-head">
          <span class="chart-title">{{ year }}年订单数量</span>
          <span class="chart-legend">
            <i class="legend-bar"></i>
            <span>订单总数</span>
          </span>
        </div>
        <div class="chart-unit">单位（个）</div>
        <div ref="ordersRef" class="chart"></div>
      </div>
    </div>  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onBeforeUnmount } from 'vue';
import * as echarts from 'echarts/core';
import { LineChart, BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([LineChart, BarChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer]);
import { Document, UserFilled } from '@element-plus/icons-vue';
import { getDashboard } from '../api/admin';
import { fullImageUrl } from '../utils';

const loading = ref(false);
const admin = reactive({});
const stats = reactive({ goodsCount: 0, catCount: 0, visitCount: 0 });
const monthSales = ref([]);
const monthOrders = ref([]);

const salesRef = ref();
const ordersRef = ref();
let salesChart = null;
let ordersChart = null;

const adminAvatar = computed(() => fullImageUrl(admin.avatar));
const year = new Date().getFullYear();
const statTitle = `${new Date().getMonth() + 1}月统计信息`;

// 三个统计项：颜色取自参考图的黄 / 紫 / 蓝
const statItems = computed(() => [
  { label: '商品数量(个)', value: stats.goodsCount, color: '#eead0e' },
  { label: '商品分类个数', value: stats.catCount, color: '#ab82ff' },
  { label: '用户访问次数', value: stats.visitCount, color: '#63b8ff' },
]);

async function load() {
  loading.value = true;
  try {
    const res = await getDashboard();
    const d = res.data;
    Object.assign(admin, d.admin || {});
    stats.goodsCount = d.goodsCount ?? 0;
    stats.catCount = d.catCount ?? 0;
    stats.visitCount = d.visitCount ?? 0;
    monthSales.value = d.monthSales || [];
    monthOrders.value = d.monthOrders || [];
    // 等 DOM 更新后再初始化图表
    requestAnimationFrame(renderCharts);
  } catch {
    // 拦截器已提示
  } finally {
    loading.value = false;
  }
}

function renderCharts() {
  if (salesRef.value && !salesChart) {
    salesChart = echarts.init(salesRef.value);
  }
  if (ordersRef.value && !ordersChart) {
    ordersChart = echarts.init(ordersRef.value);
  }

  // 折线图：年度成交额
  salesChart?.setOption({
    tooltip: { trigger: 'axis' },
    grid: { left: 52, right: 34, top: 24, bottom: 40 },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: monthSales.value.map((m) => m.month),
      axisLine: { lineStyle: { color: '#c8cdd4' } },
      axisTick: { show: true, length: 6, lineStyle: { color: '#c8cdd4' } },
      // 参考图每隔一个月显示一个标签（1月份、3月份 … 11月份）
      axisLabel: { color: '#606266', fontSize: 13, interval: 1, margin: 10 },
    },
    yAxis: {
      type: 'value',
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: '#606266', fontSize: 13, margin: 10 },
      splitLine: { lineStyle: { color: '#e6e9ee' } },
    },
    series: [
      {
        name: '成交额',
        type: 'line',
        smooth: true,
        symbol: 'circle',
        symbolSize: 6,
        lineStyle: { width: 2, color: '#1494fa' },
        itemStyle: { color: '#1494fa' },
        data: monthSales.value.map((m) => m.amount),
      },
    ],
  });

  // 柱状图：年度订单数量
  ordersChart?.setOption({
    tooltip: { trigger: 'axis' },
    grid: { left: 52, right: 34, top: 24, bottom: 40 },
    xAxis: {
      type: 'category',
      data: monthOrders.value.map((m) => m.month),
      axisLine: { lineStyle: { color: '#c8cdd4' } },
      axisTick: { show: true, length: 6, lineStyle: { color: '#c8cdd4' } },
      axisLabel: { color: '#606266', fontSize: 13, interval: 1, margin: 10 },
    },
    yAxis: {
      type: 'value',
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: '#606266', fontSize: 13, margin: 10 },
      splitLine: { lineStyle: { color: '#e6e9ee' } },
    },
    series: [
      {
        name: '订单总数',
        type: 'bar',
        barWidth: '58%',
        itemStyle: { color: '#1494fa' },
        data: monthOrders.value.map((m) => m.count),
      },
    ],
  });
}

function handleResize() {
  salesChart?.resize();
  ordersChart?.resize();
}

onMounted(() => {
  load();
  window.addEventListener('resize', handleResize);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize);
  salesChart?.dispose();
  ordersChart?.dispose();
});
</script>

<style scoped>
/* 白色面板：细边框、直角（参考图为经典后台卡片） */
.panel {
  background: #fff;
  border: 1px solid #e4e7ed;
  box-shadow: 0 0 10px rgba(0, 0, 0, 0.04);
}

/* 第一行两张卡各自高度（参考图两者不等高，故顶部对齐） */
.top-row {
  display: flex;
  align-items: flex-start;
  gap: 20px;
  margin-bottom: 20px;
}

/* 管理员卡宽 277px */
.admin-card {
  flex: 0 0 277px;
  display: flex;
  flex-direction: column;
}

/* 头部高 84px：上下内边距 17px + 头像 50px */
.admin-head {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 17px 20px;
  border-bottom: 1px solid #e4e7ed;
}

.admin-avatar {
  background: #c0c4cc;
  color: #fff;
  font-size: 18px;
  border-radius: 2px;
  flex-shrink: 0;
}

.admin-name {
  font-size: 22px;
  font-weight: 400;
  color: #303133;
  line-height: 1.3;
}

.admin-role {
  margin-top: 2px;
  font-size: 13px;
  color: #909399;
}

/* 主体：两行信息，行距 33px（行高 20 + 间距 13） */
.admin-body {
  flex: 1;
  padding: 33px 20px;
  display: flex;
  flex-direction: column;
  gap: 13px;
}

.admin-line {
  font-size: 14px;
  line-height: 20px;
  color: #303133;
}

/* 统计卡 */
.stat-card {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

/* 卡头高 58px */
.panel-head {
  padding: 0 20px;
  height: 58px;
  line-height: 58px;
  font-size: 15px;
  color: #303133;
  border-bottom: 1px solid #e4e7ed;
}

/* 统计项区：上内边距 20、项间 20；下方留白按参考图为 30（卡片总高 211） */
.stat-list {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 20px;
  padding: 20px 20px 30px;
}

/* 每个统计项：左侧彩色图标块 + 右侧数字与文字 */
.stat-item {
  display: flex;
  align-items: stretch;
  border: 1px solid #e4e7ed;
  min-width: 0;
  height: 103px;
}

.stat-icon {
  flex: 0 0 100px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
}

.stat-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 8px;
}

.stat-value {
  font-size: 22px;
  font-weight: 700;
  color: #303133;
  line-height: 1;
}

.stat-label {
  font-size: 14px;
  color: #606266;
  white-space: nowrap;
}

/* 图表区 */
.chart-row {
  display: flex;
  gap: 20px;
}

.chart-card {
  flex: 1;
  min-width: 0;
  padding-bottom: 16px;
}

.chart-head {
  display: flex;
  align-items: center;
  padding: 20px 20px 0;
}

.chart-title {
  font-size: 18px;
  font-weight: 700;
  color: #303133;
}

/* 图例：手绘样式，位置与参考图一致（标题右侧留白后） */
.chart-legend {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: 84px;
  font-size: 13px;
  color: #606266;
}

.legend-line {
  position: relative;
  width: 22px;
  height: 2px;
  background: #1494fa;
}

.legend-line::after {
  content: '';
  position: absolute;
  left: 8px;
  top: -3px;
  width: 8px;
  height: 8px;
  border: 2px solid #1494fa;
  border-radius: 50%;
  background: #fff;
  box-sizing: border-box;
}

.legend-bar {
  width: 20px;
  height: 12px;
  background: #1494fa;
  border-radius: 1px;
}

.chart-unit {
  padding: 4px 20px 0 38px;
  font-size: 12px;
  color: #909399;
}

.chart {
  height: 360px;
}
</style>
