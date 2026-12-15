<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { showSuccessToast, showToast } from 'vant';
import { meApi, checkinApi } from '../api';
import SkeletonList from '../components/SkeletonList.vue';

const router = useRouter();
const list = ref([]);
const loading = ref(false);
const member = ref(null);
const points = ref(0);
const checkedToday = ref(false);
const checking = ref(false);

async function load() {
  loading.value = true;
  try {
    const [records, profile] = await Promise.all([meApi.points(), meApi.profile()]);
    list.value = records;
    member.value=profile.member;
    checkedToday.value=profile.member.today;
    points.value = profile.points || 0;
  } catch (e) {
    // 拦截器已处理
  } finally {
    loading.value = false;
  }
}

async function checkin() {
  if (checkedToday.value || checking.value) return;
  checking.value = true;
  try {
    const result=await checkinApi.checkin();
    showSuccessToast('签到成功 +'+result.points+' 积分');
    checkedToday.value = true;
    load();
  } catch (e) {
    // 拦截器已处理（含"今日已签到"）
    await load();
  } finally {
    checking.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="page">
    <van-nav-bar title="会员与积分" left-arrow fixed placeholder @click-left="router.back()" />

    <section v-if="member" class="tier">
      <small>我的会员 · 累计签到 {{ member.days }} 天</small>
      <h2>{{ member.level.name }} <span>{{ member.growth }} 成长值</span></h2>
      <progress :value="member.growth" :max="member.next?.min || member.growth || 1"></progress>
      <p>{{ member.next ? '再得 '+(member.next.min-member.growth)+' 成长值升级至'+member.next.name : '已达到最高等级' }}</p>
      <details><summary>成长规则与等级权益</summary>
        <p>签到每天获得 10 成长值，另按签到前等级发积分。已收货订单累计实付每满 1 元增加 1 成长值，售后中及退款订单不计入，等级随之调整。</p>
        <p v-for="t in member.tiers" :key="t.min">{{ t.name }} · {{ t.min }} 成长值 · 签到 +{{ t.reward }} 积分</p>
      </details>
    </section>
    <div class="checkin card">
      <div class="points-now">
        <div class="num">{{ points }}</div>
        <div class="label">当前积分</div>
      </div>
      <van-button
        round
        type="primary"
        color="var(--primary)"
        :disabled="checkedToday"
        :loading="checking"
        @click="checkin"
      >
        {{ checkedToday ? '今日已签到' : '每日签到 +'+(member?.level.reward || 10) }}
      </van-button>
    </div>

    <div v-if="loading" class="loading">
      <SkeletonList type="row" :count="6" />
    </div>

    <div v-else-if="list.length === 0" class="empty-wrap">
      <van-empty description="暂无积分记录" />
    </div>

    <div v-else class="list card">
      <div v-for="it in list" :key="it.id" class="item">
        <div>
          <div class="title">{{ it.title }}</div>
          <div class="time">{{ it.created_at }}</div>
        </div>
        <div class="amount">+{{ it.amount }}</div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tier{background:radial-gradient(circle at top right,#278069,transparent 68%),#123e34;color:#fff4d6;border-radius:20px;padding:21px;margin:14px 12px;line-height:1.65}
.tier h2{margin:10px 0 0;font-size:23px}.tier span{float:right;font-size:14px;margin-top:7px}.tier progress{width:100%;accent-color:#f8d090;height:10px}.tier p,.tier summary{font-size:13px;margin:6px 0}

.checkin {
  margin: 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px;
}
.points-now {
  display: flex;
  align-items: baseline;
  gap: 8px;
}
.points-now .num {
  font-size: 28px;
  font-weight: 700;
  color: var(--primary);
}
.points-now .label {
  font-size: 13px;
  color: var(--text-sub);
}
.loading {
  padding: 60px 0;
  text-align: center;
}
.list {
  margin: 8px;
  padding: 0 12px;
}
.item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 14px 0;
  border-bottom: 1px solid var(--border);
}
.item:last-child {
  border-bottom: none;
}
.title {
  font-size: 14px;
}
.time {
  font-size: 12px;
  color: var(--text-sub);
  margin-top: 4px;
}
.amount {
  font-size: 16px;
  font-weight: 600;
  color: var(--primary);
}
</style>
