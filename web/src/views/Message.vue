<script setup>
import {ref,onMounted} from 'vue';
import {useRouter} from 'vue-router';
import {inboxApi} from '../api';
import {unread,syncUnread} from '../utils/messages';
import {useUserStore} from '../store/user';
const user=useUserStore(),router=useRouter();
const rows=ref([]),more=ref(false),busy=ref(false);
async function load(append=false){
  if(!user.isLogin || busy.value)return;
  busy.value=true;
  try{
    const {list,unread:n}=await inboxApi.list(append?{before:rows.value.at(-1).id}:{});
    rows.value=append?[...rows.value,...list]:list;
    more.value=list.length===30;
    unread.value=n;
  }catch{} finally{busy.value=false}
}
async function read(m){
  if(!m?.seen){
    try{await inboxApi.read(m?.id || 'all')}catch{return}
    if(m)m.seen=1;
    else rows.value.forEach(r=>r.seen=1);
    syncUnread();
  }
  if(m && !m.order_id)return router.push('/coupons');
  if(m)router.push({path:'/checkout',query:{orderId:m.order_id}});
}
onMounted(()=>load());
</script>

<template>
  <div class="page">
    <van-nav-bar title="消息" fixed placeholder />

    <van-empty v-if="!user.isLogin" description="登录后接收订单与售后提醒"><router-link class="empty-link" to="/login?redirect=/message">去登录</router-link></van-empty>
    <template v-else>
      <van-cell title="站内通知" :label="unread+' 条未读'">
        <van-button plain round size="small" @click="load()">刷新</van-button>
        <van-button v-if="unread" round size="small" type="primary" @click="read()">全部已读</van-button>
      </van-cell>
      <van-empty v-if="!busy && !rows.length" description="暂无订单通知" />
    <div class="msg-list">
      <div v-for="m in rows" :key="m.id" class="msg-item" role="button" tabindex="0" @click="read(m)" @keydown.enter="read(m)">
        <div class="msg-icon" style="background:var(--tint)">
          <van-icon :name="m.order_id?'orders-o':'coupon-o'"  color="var(--primary)" size="22" />
        </div>
        <div class="msg-main">
          <div class="msg-title">
            <span>{{ m.title }}</span>
            <span class="msg-time">{{ m.created_at.slice(5,16) }}</span>
          </div>
          <div class="msg-desc">{{ m.order_no ? '订单 '+m.order_no : '查看我的优惠券' }}</div>
        </div>
        <i v-if="!m.seen" class="msg-dot" />
      </div>
    </div>

    <van-button v-if="more" block :loading="busy" @click="load(true)">查看更多</van-button></template>
  </div>
</template>

<style scoped>
.msg-main { min-width:0; overflow-wrap:anywhere; }
.msg-main .msg-title { flex-wrap:wrap; gap:4px; }

.msg-list {
  background: var(--card-bg);
  padding: 0 12px;
}
.msg-item {
  display: flex;
  gap: 12px;
  padding: 14px 0;
  border-bottom: 1px solid var(--border);
  position: relative;
}
.msg-item:last-child {
  border-bottom: none;
}
.msg-icon {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.msg-main {
  flex: 1;
  min-width: 0;
}
.msg-title {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 15px;
  font-weight: 600;
  color: var(--text-main);
  margin-bottom: 4px;
}
.msg-time {
  font-size: 12px;
  font-weight: 400;
  color: var(--text-sub);
}
.msg-desc {
  font-size: 13px;
  color: var(--text-sub);
  line-height: 1.5;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.msg-dot {
  position: absolute;
  left: 30px;
  top: 10px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #ee0a24;
  border: 1.5px solid #fff;
}
.msg-foot {
  text-align: center;
  font-size: 12px;
  color: var(--text-sub);
  padding: 18px 0;
}
</style>
