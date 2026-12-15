<script setup>
import {ref,onMounted} from 'vue'
import {ElMessage,ElMessageBox} from 'element-plus'
import {audienceApi} from '../api/admin'
const data=ref(null),segment=ref('first'),coupon=ref(null),busy=ref(false)
const names={first:'未成交',once:'单次购买',repeat:'复购客户'}
async function load(){data.value=(await audienceApi.list()).data}
async function send(){
  if(busy.value)return
  busy.value=true
  const body={segment:segment.value,template_id:coupon.value}
  try{
    const {count,key,left}=(await audienceApi.preview(body)).data
    if(!count)return ElMessage.info('没有可发放的客户')
    if(count>left)return ElMessage.warning('预计发放 '+count+' 张，库存仅 '+left+' 张，本次未发放')
    const t=data.value.coupons.find(c=>c.id===body.template_id)
    await ElMessageBox.confirm('向「'+names[body.segment]+'」中未领过此券的 '+count+' 人各发一张「'+t.title+'」，面值合计 ¥'+(t.amount*count/100).toFixed(2)+'。发放后不可撤回。','确认发券',{confirmButtonText:'确认发放',cancelButtonText:'取消'})
    const res=await audienceApi.send({...body,key})
    ElMessage.success('已发放 '+res.data.count+' 张并发送站内通知')
    await load()
  }catch{}finally{busy.value=false}
}
onMounted(load)
</script>
<template>
  <div v-if="data" class="audience">
    <h3>人群发券</h3>
    <p>按累计成交订单分组，排除演示账号 test。单批最多 200 人，已领取过同一券的客户自动跳过。</p>
    <div class="controls">
      <el-select style="width:180px" v-model="segment"><el-option v-for="(name,k) in names" :key="k" :value="k" :label="name+' · '+data.counts[k]+' 人'"/></el-select>
      <el-select style="width:280px" v-model="coupon" placeholder="选择启用中的优惠券"><el-option v-for="c in data.coupons" :key="c.id" :value="c.id" :label="'#'+c.id+' '+c.title+' · ¥'+(c.amount/100).toFixed(2)"/></el-select>
      <el-button type="primary" :disabled="!coupon" :loading="busy" @click="send">预览发放</el-button>
      <el-button @click="load">刷新</el-button>
    </div>
    <details><summary>最近 10 次发放</summary><p v-for="b in data.history" :key="b.id">{{b.created_at}} · {{names[b.segment]}} · {{b.title}} × {{b.quantity}} · 管理员 #{{b.admin_id}}</p></details>
  </div>
</template>
<style scoped>
.audience{border-radius:14px;border:1px solid #dce6ed;background:#fff;padding:16px;margin-bottom:16px}.controls{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:14px}.audience h3{margin:0}.audience p,details{font-size:13px;color:#52657b}summary{cursor:pointer}
</style>
