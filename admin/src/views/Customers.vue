<script setup>
import {ref,onMounted} from 'vue'
import {ElMessageBox} from 'element-plus'
import {customersApi} from '../api/admin'
const keyword=ref(''),page=ref(1),data=ref({list:[],total:0}),orders=ref([]),visible=ref(false),name=ref('')
const money=n=>'¥'+(n/100).toFixed(2)
const labels={pending:'待付款',grouping:'待成团',paid:'待发货',shipping:'待收货',comment:'待评价',done:'完成',canceled:'取消',refunded:'退款',aftersale:'售后'}
let version=0
async function load(p=1){
  const id=++version
  const result=await customersApi.list({page:p,keyword:keyword.value})
  if(id===version){data.value=result.data;page.value=p}
}
async function history(row){
  orders.value=(await customersApi.history(row.id)).data
  name.value=row.username
  visible.value=true
}
async function toggle(row){
  try{
    await ElMessageBox.confirm('确认'+(row.disabled?'启用':'禁用')+'用户 '+row.username+'？原登录会话将失效。','账号状态')
    await customersApi.toggle(row.id,!row.disabled)
    await load(page.value)
  }catch{}
}
onMounted(()=>load())
</script>
<template>
  <div class="page-card">
    <h2>用户管理 · {{data.total}} 人</h2>
    <p>累计成交排除未付款、未成团、已取消和已退款订单。禁用只限制登录，保留历史订单。</p>
    <el-input style="width:280px" v-model="keyword" placeholder="搜索用户名" clearable @clear="load()" @keyup.enter="load()"/>
    <el-button type="primary" @click="load()">查询</el-button>
    <el-table :data="data.list" stripe style="margin:18px 0">
      <el-table-column prop="username" label="用户名"/>
      <el-table-column prop="points" label="积分"/>
      <el-table-column prop="orders" label="成交单数"/>
      <el-table-column label="累计成交"><template #default="{row}">{{money(row.spent)}}</template></el-table-column>
      <el-table-column label="状态"><template #default="{row}"><el-tag :type="row.disabled?'danger':'success'">{{row.disabled?'禁用':'正常'}}</el-tag></template></el-table-column>
      <el-table-column label="操作" width="200"><template #default="{row}">
        <el-button link type="primary" @click="history(row)">消费记录</el-button>
        <el-button link :type="row.disabled?'success':'danger'" @click="toggle(row)">{{row.disabled?'启用':'禁用'}}</el-button>
      </template></el-table-column>
    </el-table>
    <el-pagination :current-page="page" :page-size="15" :total="data.total" layout="prev,pager,next" @current-change="load"/>
    <el-dialog v-model="visible" :title="name+' · 最近 50 笔订单'" width="700px">
      <el-table :data="orders" max-height="420">
        <el-table-column prop="order_no" label="订单号" width="235"/>
        <el-table-column prop="created_at" label="时间" width="175"/>
        <el-table-column label="订单金额"><template #default="{row}">{{money(row.amount)}}</template></el-table-column>
        <el-table-column label="状态"><template #default="{row}">{{labels[row.status]}}</template></el-table-column>
      </el-table>
    </el-dialog>
  </div>
</template>
<style scoped>p{font-size:14px;color:#53657b;line-height:1.8}</style>
