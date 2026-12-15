<script setup>
import {ref,onMounted,onUnmounted} from 'vue'
import {useRouter} from 'vue-router'
import {getDeals} from '../api'
import {getToken} from '../utils/token'
import {useCheckoutStore} from '../store/checkout'
import {resolveImage,fenToYuan} from '../utils/format'
const router=useRouter(),checkout=useCheckoutStore()
const rows=ref([]),qty=ref({})
let timer,revision=0
async function load(){
  const current=++revision
  try{
    const {list,now}=await getDeals()
    if(current!==revision)return
    rows.value=list.map(d=>({...d,left:d.ends-now,limit:Math.min(d.remaining,d.stock)}))
  }catch{}
}
function buy(d){
  if(!getToken())return router.push('/login?redirect=/')
  checkout.setBuyNow([{goods_id:d.goods_id,variant_id:0,quantity:d.kind==='limited'?Number(qty.value[d.id]||1):1,deal_id:d.id,deal_price:d.price}])
  router.push({path:'/checkout',query:{deal:d.id}})
}
onMounted(()=>{load();timer=setInterval(load,30000)})
onUnmounted(()=>{revision++;clearInterval(timer)})
</script>
<template>
  <section v-if="rows.length" class="deals">
    <h2>限时好价</h2>
    <article v-for="d in rows" :key="d.id">
      <button class="photo" @click="router.push('/goods/'+d.goods_id)"><img :src="resolveImage(d.cover)" :alt="d.name"></button>
      <div class="meta">
        <small>{{ {team:d.team+' 人拼团',flash:'秒杀',limited:'限时抢购'}[d.kind] }} · 剩余 {{ d.limit }} 件</small>
        <strong>{{ d.title }}</strong>
        <p>{{ d.name }} · {{ d.spec || '默认规格' }}</p>
        <div class="line"><b>¥{{ fenToYuan(d.price) }}</b><del>¥{{ fenToYuan(d.original) }}</del></div>
        <van-count-down :key="d.ends" :time="d.left" :format="d.left>=86400000?'DD 天 HH:mm:ss':'HH:mm:ss'" @finish="load"/>
        <p v-if="d.kind==='team'">已参团 {{ d.waiting }}/{{ d.team }} · 自动组团，未成团到期自动模拟退款</p>
        <div class="line">
          <van-stepper v-if="d.kind==='limited' && d.limit" v-model="qty[d.id]" integer :max="d.limit" button-size="23"/>
          <small v-else>{{ d.kind==='limited'?'名额已用完':'每人限一件' }}</small>
          <van-button type="primary" round size="small" :disabled="!d.limit" @click="buy(d)">{{ !d.limit?'已抢完':d.kind==='team'?'去参团':'立即抢购' }}</van-button>
        </div>
      </div>
    </article>
    <small>仅此处按活动价结算，默认规格，不叠加其他优惠。</small>
  </section>
</template>
<style scoped>
.deals{padding:15px;margin-top:18px;border-radius:20px;background:linear-gradient(140deg,var(--mint),var(--card-bg))}
h2{margin:0;font-size:19px}article{display:flex;gap:12px;padding:13px 0;border-bottom:1px solid var(--line)}
.photo{width:28%;border:0;background:none;padding:0;align-self:flex-start}img{width:100%;aspect-ratio:1;border-radius:14px;object-fit:contain;background:white}
.meta{flex:1;min-width:0;overflow-wrap:anywhere}small,p,del{font-size:12px;line-height:1.6;color:var(--text-sub)}p{margin:3px 0}strong{display:block;font-size:15px}b{font-size:19px;color:var(--price)}
.line{display:flex;flex-wrap:wrap;align-items:center;gap:5px;margin-top:7px;justify-content:space-between}
</style>
