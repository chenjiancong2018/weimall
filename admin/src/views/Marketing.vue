<script setup>
import Audience from './Audience.vue';
import DealEditor from './DealEditor.vue';
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { marketingApi } from '../api/admin';

const labels = { percent: '限时折扣', full: '满减活动', new: '新人专享', coupon: '优惠券' };
const campaigns = ref([]);
const coupons = ref([]);
const form = ref(null);
const busy = ref(false);
const now = ref(Date.now());
const money = n => '¥' + (n / 100).toFixed(2);
const local = t => new Date(t - new Date(t).getTimezoneOffset()*60000).toISOString().slice(0,16);
const date = t => local(t).replace('T',' ');
const state = c => !c.enabled ? '已暂停' : c.ends <= now.value ? '已结束' : c.starts > now.value ? '未开始' : '进行中';
const active = computed(() => campaigns.value.filter(c => state(c)==='进行中').length);
let timer, offset = 0;

async function load() {
  const { data } = await marketingApi.list();
  campaigns.value = data.campaigns;
  coupons.value = data.coupons;
  now.value = data.now;
  offset = data.now - Date.now();
}
function open(kind) {
  form.value = { kind, title:'', minimum:0, value:10, total:100,
    starts:local(now.value), ends:local(now.value+7*86400000) };
}
async function create() {
  if (busy.value) return;
  const f = form.value;
  const payload = { kind:f.kind, title:f.title.trim(), minimum:Math.round(f.minimum*100),
    value:f.kind==='percent' ? f.value : Math.round(f.value*100), total:f.total,
    starts:Date.parse(f.starts), ends:Date.parse(f.ends) };
  busy.value = true;
  try {
    await marketingApi.create(payload);
    form.value = null;
    ElMessage.success('创建成功');
    await load();
  } catch { /* 接口错误由请求拦截器提示 */ }
  finally { busy.value = false; }
}
async function toggle(type, row) {
  const action = row.enabled ? '暂停' : '启用';
  try {
    await ElMessageBox.confirm('确认' + action + '「' + row.title + '」？', '调整营销状态',
      { confirmButtonText:'确认', cancelButtonText:'取消' });
    busy.value = true;
    await marketingApi.toggle(type, row.id, !row.enabled);
    await load();
  } catch { /* 放弃操作时保留原状态 */ }
  finally { busy.value = false; }
}
onMounted(() => {
  load().catch(() => {});
  timer = setInterval(() => { now.value = Date.now()+offset; }, 1000);
});
onBeforeUnmount(() => clearInterval(timer));
</script>

<template>
  <div class="marketing">
    <DealEditor />
    <Audience />
    <header>
      <div><h2>营销活动</h2><small>全店活动择一，优惠后满足用券门槛可再叠加一张券。</small></div>
      <div><el-button @click="load().catch(()=>{})">刷新</el-button>
        <el-button @click="open('coupon')">新建优惠券</el-button>
        <el-button type="primary" @click="open('percent')">新建活动</el-button></div>
    </header>
    <section>
      <h3>活动效果 · {{ active }} 个进行中</h3>
      <p>按已成交订单累计，排除待付款、已取消和已退款。活动让利不含优惠券。时间按本机时区显示。</p>
      <el-table :data="campaigns" empty-text="暂无活动，点击新建活动开始配置">
        <el-table-column label="活动名称" prop="title" min-width="130" />
        <el-table-column label="优惠规则" min-width="165">
          <template #default="{row}">{{ labels[row.kind] }}<br>{{ row.minimum ? '满 '+money(row.minimum) : '无门槛' }} 减 {{ row.kind==='percent'?row.value+'%':money(row.value) }}</template>
        </el-table-column>
        <el-table-column label="活动起止" width="165">
          <template #default="{row}">{{ date(row.starts) }}<br>{{ date(row.ends) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="96">
          <template #default="{row}"><el-tag :type="state(row)==='进行中'?'success':'info'">{{ state(row) }}</el-tag></template>
        </el-table-column>
        <el-table-column prop="orders" label="成交单" width="80" />
        <el-table-column label="实付成交额" min-width="118"><template #default="{row}">{{ money(row.revenue) }}</template></el-table-column>
        <el-table-column label="活动让利" min-width="108"><template #default="{row}">{{ money(row.savings) }}</template></el-table-column>
        <el-table-column label="操作" width="80" fixed="right">
          <template #default="{row}"><el-button link type="primary" :disabled="busy || row.ends<=now" @click="toggle('campaign',row)">{{ row.enabled?'暂停':'启用' }}</el-button></template>
        </el-table-column>
      </el-table>
    </section>
    <section>
      <h3>优惠券管理</h3>
      <p>每人每种券限领一张，暂停发放不影响已领取的券。已用数量含待付款占用，取消或退款后返还。</p>
      <el-table :data="coupons">
        <el-table-column prop="title" label="名称" min-width="145" />
        <el-table-column label="门槛 / 面额" min-width="150"><template #default="{row}">{{ money(row.min_amount) }} / {{ money(row.amount) }}</template></el-table-column>
        <el-table-column prop="total" label="发行总量" />
        <el-table-column prop="claimed" label="已领取" />
        <el-table-column prop="used" label="已用" />
        <el-table-column label="剩余"><template #default="{row}">{{ Math.max(0,row.total-row.claimed) }}</template></el-table-column>
        <el-table-column label="状态"><template #default="{row}">{{ !row.enabled?'已暂停':row.total<=row.claimed?'已领完':'发放中' }}</template></el-table-column>
        <el-table-column label="操作" width="110" fixed="right">
          <template #default="{row}"><el-button link type="primary" :disabled="busy" @click="toggle('coupon',row)">{{ row.enabled?'暂停发放':'恢复发放' }}</el-button></template>
        </el-table-column>
      </el-table>
    </section>
    <el-dialog :model-value="!!form" :title="form?.kind==='coupon'?'新建优惠券':'新建活动'" width="480px"
      :close-on-click-modal="false" @close="form=null">
      <form v-if="form" @submit.prevent="create">
        <label v-if="form.kind!=='coupon'">活动类型<select v-model="form.kind">
          <option value="percent">限时折扣</option><option value="full">满减活动</option><option value="new">新人专享</option>
        </select></label>
        <label>名称<input v-model="form.title" required maxlength="40" placeholder="前台展示的名称" /></label>
        <label>门槛（元）<input v-model.number="form.minimum" required type="number" :min="form.kind==='full'?0.01:0" step="0.01" /></label>
        <label>{{ form.kind==='percent'?'减免比例（%）':'减免金额（元）' }}
          <input v-model.number="form.value" required type="number" :min="form.kind==='percent'?1:0.01" :max="form.kind==='percent'?99:1000000" :step="form.kind==='percent'?1:0.01" /></label>
        <p v-if="form.kind==='percent'">填 10 表示减免 10%，即打九折。减免金额向下取整到分。</p>
        <p v-if="form.kind==='new'">适用于没有下过单或此前订单均已取消的用户。已退款订单仍计入首单。</p>
        <label v-if="form.kind==='coupon'">发行数量<input v-model.number="form.total" required type="number" min="1" /></label>
        <template v-else>
          <label>开始时间<input v-model="form.starts" type="datetime-local" required /></label>
          <label>结束时间<input v-model="form.ends" type="datetime-local" required /></label>
        </template>
        <p>创建后可暂停或恢复，金额和规则不可修改。{{ form.kind==='coupon'?'创建后立即发放，已领取的券长期有效。':'' }}</p>
        <footer><el-button @click="form=null">取消</el-button><el-button native-type="submit" type="primary" :loading="busy">确认创建</el-button></footer>
      </form>
    </el-dialog>
  </div>
</template>

<style scoped>
.marketing { display:grid; gap:18px; grid-template-columns:minmax(0,1fr); color:#213753; }
header,footer { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; }
section { background:white; padding:20px; border:1px solid #dce5f1; border-radius:12px; }
h2,h3 { margin:0 0 8px; }
p,small { font-size:13px; color:#627489; line-height:1.65; }
label { display:grid; grid-template-columns:135px 1fr; align-items:center; margin:14px 0; }
input,select { color:#203653; border:1px solid #cdd7e2; border-radius:6px; padding:9px; background:white; }
footer { justify-content:flex-end; margin-top:20px; }
</style>
