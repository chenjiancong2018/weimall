<script setup>
import {useAdminStore} from '../store/admin';
const adminStore=useAdminStore();
import { ref, computed, onMounted, onBeforeUnmount, nextTick } from 'vue';
import { onBeforeRouteLeave, useRouter } from 'vue-router';
import * as echarts from 'echarts/core';
import { LineChart, BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { getOperations } from '../api/admin';

echarts.use([LineChart, BarChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer]);
const router = useRouter();
// 仅在返回这一条浏览历史时恢复筛选，避免跨账号保存查询。
const saved = window.history.state?.operations;
const days = ref(saved?.days ?? 7);
const threshold = ref(saved?.threshold ?? 10);
const data = ref(null);
const loading = ref(false);
const chartEl = ref(null);
const tab = ref(saved?.tab || 'alerts');
const page = ref(1);
const keyword = ref(saved?.keyword || '');
const period = [[1, '今日'], [7, '近 7 天'], [30, '近 30 天']];
const sections = [['alerts','库存预警'],['top','畅销前十'],['slow','零销量商品']];
const money = fen => (fen / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rows = computed(() => (data.value?.[tab.value] || []).filter(row =>
  [row.name, row.spec].join(' ').toLowerCase().includes(keyword.value.trim().toLowerCase())));
const visible = computed(() => rows.value.slice((page.value - 1) * 10, page.value * 10));
let chart, observer, revision = 0;

function select(key) {
  tab.value = key;
  page.value = 1;
  keyword.value = '';
}

async function load(n = days.value) {
  const id = ++revision;
  loading.value = true;
  try {
    const res = await getOperations({ days: n, threshold: threshold.value ?? 10 });
    if (revision !== id) return;
    const initial = !data.value;
    days.value = n;
    data.value = res.data;
    threshold.value = data.value.threshold;
    page.value = initial ? Math.min(saved?.page || 1, Math.ceil(rows.value.length / 10) || 1) : 1;
    await nextTick();
    if (!chartEl.value || revision !== id) return;
    if (!chart) {
      chart = echarts.init(chartEl.value);
      observer = new ResizeObserver(() => chart?.resize());
      observer.observe(chartEl.value);
    }
    const series = res.data.series;
    chart.setOption({
      color: ['#3577df','#07836e'],
      grid: { top: 48, right: 28, left: 12, bottom: 12, containLabel: true },
      tooltip: { trigger: 'axis', confine: true },
      legend: { right: 12, top: 4 },
      xAxis: { type: 'category', data: series.map(d => d.label), axisTick: { show: false } },
      yAxis: [
        { type: 'value', name: '元', splitLine: { lineStyle: { color: '#edf1f6' } } },
        { type: 'value', minInterval: 1, splitLine: { show: false } },
      ],
      series: [
        { name: '成交额', type: 'bar', barMaxWidth: 36, itemStyle: { borderRadius: [4,4,0,0] },
          tooltip: { valueFormatter: v => '¥' + Number(v).toFixed(2) }, data: series.map(d => d.amount / 100) },
        { name: '成交订单数', type: 'line', yAxisIndex: 1, symbolSize: 7, data: series.map(d => d.orders) },
      ],
    }, true);
  } catch {
    if (revision === id) threshold.value = data.value?.threshold ?? 10;
  } finally {
    if (revision === id) loading.value = false;
  }
}

function orders() {
  router.push({ path: '/orders', query: { status: 'completed', start: data.value.start, end: data.value.now.slice(0,10) } });
}

onBeforeRouteLeave(() => {
  const operations = { days: days.value, threshold: data.value?.threshold, tab: tab.value,
    keyword: keyword.value, page: page.value };
  window.history.replaceState({ ...window.history.state, operations }, '');
});
onMounted(() => load());
onBeforeUnmount(() => {
  revision++;
  observer?.disconnect();
  chart?.dispose();
  chart = null;
});
</script>

<template>
  <div class="operations" v-loading="loading">
    <header>
      <div>
        <h2>经营分析</h2>
        <small v-if="data">{{ data.start }} 至 {{ data.now }} · 按服务器本地时间</small>
      </div>
      <div class="controls">
        <button v-for="[n,label] in period" :key="n" :class="{active: n===days}" @click="load(n)">{{ label }}</button>
        <el-button @click="load()">刷新</el-button>
      </div>
    </header>
    <template v-if="data">
      <section class="metrics">
        <article><span>成交额（元）</span><b>{{ money(data.amount) }}</b></article>
        <article><span>成交订单</span><b>{{ data.orders }} 笔</b></article>
        <article><span>售出件数</span><b>{{ data.units }} 件</b></article>
        <article><span>平均每单（元）</span><b>{{ data.orders ? money(Math.round(data.amount / data.orders)) : '—' }}</b></article>
      </section>
      <section class="panel">
        <header><h3>成交来源与复购</h3>
          <small>成交 {{data.customers.buyers}} 人 · 期内复购 {{data.customers.repeat}} 人 · 复购率 {{data.customers.buyers ? (100*data.customers.repeat/data.customers.buyers).toFixed(1)+'%' : '—'}}</small>
        </header>
        <el-table :data="data.channels" empty-text="暂无成交">
          <el-table-column label="来源"><template #default="{row}">{{ {team:'拼团',flash:'秒杀',limited:'限时抢购',campaign:'全店活动',regular:'日常成交',coupon:'仅优惠券'}[row.channel] }}</template></el-table-column>
          <el-table-column label="成交笔数" prop="orders"/><el-table-column label="买家数" prop="buyers"/>
          <el-table-column label="优惠（元）"><template #default="{row}">{{money(row.savings)}}</template></el-table-column>
          <el-table-column label="实付（元）"><template #default="{row}">{{money(row.revenue)}}</template></el-table-column>
        </el-table>
        <small>期内成交至少两笔视为复购。活动叠券归入全店活动，跨来源买家不重复计入总人数。</small>
      </section>
      <section class="panel">
        <header><h3>{{ days === 1 ? '分时成交趋势' : '每日成交趋势' }}</h3><el-button v-if="adminStore.admin?.pages?.includes('orders')" link type="primary" @click="orders">查看成交订单 →</el-button></header>
        <div ref="chartEl" class="chart"></div>
        <small>按下单时间统计优惠后金额，排除待付款、待成团、已取消和已退款订单。售后审核中仍计入成交。</small>
      </section>
      <section class="panel">
        <header>
          <div class="controls">
            <button v-for="[key,label] in sections" :key="key" :class="{active:tab===key}" @click="select(key)">{{ label }} · {{ data[key].length }}</button>
          </div>
          <el-input v-model="keyword" clearable style="width:200px" placeholder="筛选当前列表" @input="page=1" />
        </header>
        <div v-if="tab==='alerts'" class="rule">
          当前在售规格库存 ≤
          <el-input-number v-model="threshold" :min="0" :max="9999" :precision="0" size="small" />
          件 <el-button size="small" @click="load()">应用</el-button>
          <small>当前阈值 {{ data.threshold }} 件，含缺货 {{ data.alerts.filter(r=>!r.stock).length }} 项。库存不随日期变化。</small>
        </div>
        <p v-else>{{ tab==='top' ? '按所选时段内的成交件数排名，同一商品的各规格合并计算。' : '所选时段内没有成交且当前有库存的在售商品，按库存从高到低排列。' }}</p>
        <el-table :data="visible" empty-text="当前条件下暂无商品">
          <el-table-column label="#" width="62">
            <template #default="{row}">{{ data[tab].indexOf(row)+1 }}</template>
          </el-table-column>
          <el-table-column prop="name" label="商品" min-width="200" />
          <el-table-column v-if="tab==='alerts'" prop="spec" label="规格" min-width="140" />
          <el-table-column v-else prop="units" label="成交件数" width="110" />
          <el-table-column label="当前库存" width="126">
            <template #default="{row}"><strong :class="{empty:!row.stock}">{{ row.stock || '已缺货' }}</strong></template>
          </el-table-column>
          <el-table-column label="操作" width="110">
            <template #default="{row}"><el-button link type="primary" @click="router.push({path:'/goods',query:{keyword:row.name,goodsId:row.id}})">管理商品</el-button></template>
          </el-table-column>
        </el-table>
        <el-pagination v-if="rows.length>10" v-model:current-page="page" :total="rows.length" :page-size="10" layout="total,prev,pager,next" />
      </section>
    </template>
    <el-empty v-else-if="!loading" description="未能加载经营数据，请刷新重试" />
  </div>
</template>

<style scoped>
.operations { color:#203653; min-height:300px; display:grid; gap:16px; grid-template-columns:minmax(0,1fr); }
header,.controls,.rule { display:flex; align-items:center; flex-wrap:wrap; gap:10px; }
header { justify-content:space-between; }
h2,h3 { margin:0; }
h2 { font-size:22px; margin-bottom:6px; }
h3 { font-size:16px; }
small,p,.rule { color:#63748b; font-size:13px; }
.controls button:not(.el-button) { padding:9px 14px; background:white; border:1px solid #dde5ef; border-radius:7px; color:#405471; cursor:pointer; }
.controls button.active:not(.el-button) { color:white; background:#2359ad; border-color:#2359ad; }
.metrics { display:grid; gap:14px; grid-template-columns: repeat(4,minmax(0,1fr)); }
article,.panel { background:white; padding:19px; border-radius:12px; border:1px solid #dde6ef; }
article { display:grid; gap:10px; font-size:14px; color:#536682; }
article:first-child { background:#183e74; color:#e7f2ff; }
b { font-size:clamp(18px,1.8vw,27px); font-variant-numeric:tabular-nums; overflow-wrap:anywhere; }
.chart { height:260px; }
.rule,.el-pagination { margin-top:16px; }
.empty { color:#bd4525; }
@media(max-width:1050px){ .metrics { grid-template-columns:repeat(2,minmax(0,1fr)); } }
</style>
