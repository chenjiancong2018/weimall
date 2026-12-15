<script setup>
import {ref,onMounted} from 'vue'
import {ElMessage,ElDatePicker} from 'element-plus'
import {dealsApi,getGoods} from '../api/admin'
const rows=ref([]),form=ref(null),goods=ref([]),busy=ref(false)
const labels={team:'拼团',flash:'秒杀',limited:'限时抢购'}
const money=n=>'¥'+(n/100).toFixed(2)
async function load(){rows.value=(await dealsApi.list()).data}
let revision=0
async function search(keyword=''){
  const id=++revision
  const {data}=await getGoods({keyword,pageSize:50})
  if(revision===id)goods.value=data.list.filter(g=>g.on_sale)
}
function open(){
  form.value={title:'',kind:'flash',capacity:1,amount:1,team:2,range:[new Date(),new Date(Date.now()+86400000)]}
  search()
}
async function publish(){
  if(busy.value)return
  const {title,goods_id,kind,amount,team,capacity,range}=form.value
  if(!range||!goods_id)return ElMessage.warning('请选择商品和时间')
  busy.value=true
  try{
    await dealsApi.add({title,goods_id,kind,team:kind==='team'?team:1,price:Math.round(amount*100),capacity,starts:+range[0],ends:+range[1]})
    form.value=null
    ElMessage.success('活动已创建')
    await load()
  }catch{}finally{busy.value=false}
}
async function toggle(row){await dealsApi.toggle(row.id,!row.enabled);await load()}
onMounted(load)
</script>
<template>
  <div class="events">
    <h3>商品专场　<el-button type="primary" @click="open">新建专场</el-button><el-button @click="load">刷新专场</el-button></h3>
    <p>按默认规格共享实际库存，专场单独计价。拼团按付款顺序自动匹配，截止未成团自动模拟退款。秒杀和拼团每账号限一件。</p>
    <el-table :data="rows" max-height="360" empty-text="还没有商品专场">
      <el-table-column label="活动 / 商品" min-width="180"><template #default="{row}">{{labels[row.kind]}} · {{row.title}}<br>{{row.name}}</template></el-table-column>
      <el-table-column label="专场价"><template #default="{row}">{{money(row.price)}}</template></el-table-column>
      <el-table-column label="剩余 / 总量"><template #default="{row}">{{row.remaining}} / {{row.capacity}}<br><small v-if="row.team>1">待成团 {{row.waiting}} / {{row.team}}</small></template></el-table-column>
      <el-table-column label="起止时间" min-width="170"><template #default="{row}">{{new Date(row.starts).toLocaleString()}}<br>{{new Date(row.ends).toLocaleString()}}</template></el-table-column>
      <el-table-column label="管理"><template #default="{row}"><el-button link type="primary" :disabled="row.ends<=Date.now()" @click="toggle(row)">{{row.ends<=Date.now()?'已结束':row.enabled?'暂停':'恢复'}}</el-button></template></el-table-column>
    </el-table>
    <el-dialog :model-value="!!form" title="新建商品专场" width="550px" @close="form=null">
      <el-form v-if="form" label-width="100px">
        <el-form-item label="活动名称"><el-input v-model="form.title" maxlength="24"/></el-form-item>
        <el-form-item label="玩法"><el-select v-model="form.kind"><el-option v-for="(label,k) in labels" :key="k" :value="k" :label="label"/></el-select></el-form-item>
        <el-form-item label="商品"><el-select v-model="form.goods_id" placeholder="搜索商品名称" filterable remote :remote-method="search"><el-option v-for="g in goods" :key="g.id" :value="g.id" :label="g.name+' · '+money(g.price)+' · 库存 '+g.stock"/></el-select></el-form-item>
        <el-form-item label="活动价（元）"><el-input-number v-model="form.amount" :min="0.01" :precision="2"/></el-form-item>
        <el-form-item v-if="form.kind==='team'" label="成团人数"><el-input-number v-model="form.team" :min="2" :max="10"/></el-form-item>
        <el-form-item label="活动总件数"><el-input-number v-model="form.capacity" :min="1" :precision="0"/></el-form-item>
        <el-form-item label="起止时间"><el-date-picker v-model="form.range" type="datetimerange"/></el-form-item>
        <el-form-item><el-button :loading="busy" type="primary" @click="publish">发布专场</el-button></el-form-item>
      </el-form>
    </el-dialog>
  </div>
</template>
<style scoped>
.events{background:white;border:1px solid #e0e7ef;padding:16px;border-radius:14px;margin-bottom:16px}.events p{font-size:13px;color:#52657b}.events h3{margin:0}
</style>
