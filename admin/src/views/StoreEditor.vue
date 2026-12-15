<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage, ElSwitch, ElDatePicker } from 'element-plus'
import { getLayout, saveLayout, getGoods } from '../api/admin'
const config=ref(null), products=ref([]), busy=ref(false)
onMounted(async()=>{
  const {data}=await getLayout()
  const rows=[]
  for(let page=1;;page++){
    const {data:batch}=await getGoods({page,pageSize:100})
    rows.push(...batch.list)
    if(!batch.list.length || rows.length>=batch.total) break
  }
  products.value=rows
  config.value=data
})
function add(){
  config.value.topics.push({title:'',ids:[],enabled:true,start:null,end:null})
}
function move(i){
  const list=config.value.topics
  list.splice(i-1,0,...list.splice(i,1))
}
async function publish(){
  if(busy.value)return
  busy.value=true
  try{
    await saveLayout(config.value)
    ElMessage.success('首页已发布，刷新商城查看')
  }catch{ /* 接口统一提示 */ }
  finally{busy.value=false}
}
</script>
<template>
  <section v-if="config" class="editor">
    <div class="row">
      <h3>首页布局</h3>
      <el-button type="primary" :loading="busy" @click="publish">发布首页</el-button>
    </div>
    <div class="row">
      <el-switch v-model="config.hero" active-text="首屏主图" />
      <el-input style="width:210px" v-model="config.headline" maxlength="8" show-word-limit />
      <el-switch v-model="config.hot" active-text="人气热榜" />
      <el-switch v-model="config.fresh" active-text="每周上新" />
      <label>轮播间隔（秒） <el-input-number v-model="config.seconds" :min="3" :max="15" size="small"/></label>
    </div>
    <div class="row">
      <h3>商品专题</h3>
      <el-button :disabled="config.topics.length>=8" @click="add">新增专题</el-button>
      <small>按选品顺序展示，最多 8 组。时间按本机时区填写，留空不限。专题不改变商品价格。</small>
    </div>
    <article v-for="(t,i) in config.topics" :key="i">
      <div class="row">
        <el-input style="width:240px" v-model="t.title" placeholder="专题名称" maxlength="18" show-word-limit />
        <el-switch v-model="t.enabled" active-text="启用" />
        <el-button :disabled="!i" @click="move(i)">上移</el-button>
        <el-button type="danger" link @click="config.topics.splice(i,1)">移除</el-button>
      </div>
      <div class="row">
        <el-date-picker type="datetime" placeholder="开始时间" :model-value="t.start" @update:model-value="d=>t.start=d ? +d : null" />
        <el-date-picker type="datetime" placeholder="结束时间" :model-value="t.end" @update:model-value="d=>t.end=d ? +d : null" />
      </div>
      <el-select v-model="t.ids" multiple filterable :multiple-limit="12" placeholder="按名称搜索并选择 1 至 12 件商品">
        <el-option v-for="g in products" :key="g.id" :value="g.id" :disabled="!g.on_sale && !t.ids.includes(g.id)" :label="g.name+(g.on_sale?'':'（已下架）')"/>
      </el-select>
    </article>
    <h3>轮播广告</h3>
    <small>广告独立保存，支持商品、分类、热销榜（/category?sort=sales）和领券中心。关联商品下架时自动隐藏。</small>
  </section>
</template>
<style scoped>
.editor{padding-bottom:18px;margin-bottom:18px;border-bottom:1px solid #e6ebf1}
.row{display:flex;gap:16px;align-items:center;flex-wrap:wrap;margin:12px 0}
h3{margin:16px 0 8px;font-size:16px}
.row h3{margin:0}
article{background:#f4f8fc;padding:5px 18px 18px;border-radius:12px;margin-bottom:12px}
small{color:#52657b}
</style>
