<script setup>
import {ref,onMounted} from 'vue'
import {staffApi} from '../api/admin'
import {ElMessageBox} from 'element-plus'
const roles={owner:'超级管理员',operator:'运营',support:'客服',blocked:'停用'}
const list=ref([]),form=ref({username:'',password:'',role:'operator'})
async function load(){list.value=(await staffApi.list()).data}
async function add(){
 await staffApi.add(form.value)
 form.value={username:'',password:'',role:'operator'}
 await load()
}
async function change(row,role){
 try{
   await ElMessageBox.confirm('将 '+row.username+' 调整为'+roles[role]+'，并使原会话失效？','确认变更')
   await staffApi.change(row.id,role)
   await load()
 }catch{}
}
onMounted(load)
</script>
<template>
 <div class="page-card">
  <h2>角色权限</h2>
  <p>运营负责商品、首页、经营分析和营销。客服负责订单、物流和售后。仅超级管理员可管理账号。</p>
  <el-form inline @submit.prevent="add">
   <el-input style="width:180px" v-model.trim="form.username" placeholder="新员工账号" maxlength="30"/>
   <el-input style="width:200px" type="password" autocomplete="new-password" v-model="form.password" placeholder="至少八位密码"/>
   <el-select style="width:130px" v-model="form.role"><el-option label="运营" value="operator"/><el-option label="客服" value="support"/></el-select>
   <el-button type="primary" native-type="submit">添加员工</el-button>
  </el-form>
  <el-table :data="list" stripe>
   <el-table-column prop="username" label="账号"/>
   <el-table-column label="当前角色"><template #default="{row}">{{roles[row.role]}}</template></el-table-column>
   <el-table-column label="变更角色"><template #default="{row}">
    <span v-if="row.role==='owner'">受保护</span>
    <el-select v-else :model-value="row.role" @change="v=>change(row,v)">
     <el-option v-for="k in ['operator','support','blocked']" :key="k" :value="k" :label="roles[k]"/>
    </el-select>
   </template></el-table-column>
  </el-table>
 </div>
</template>
<style scoped>p{color:#53657b;margin:18px 0}.el-form{display:flex;gap:12px;flex-wrap:wrap;margin-bottom:20px}</style>
