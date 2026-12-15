<template>
  <el-container class="layout">
    <!-- 顶部：蓝色渐变顶栏（左标题、右头像） -->
    <el-header class="layout-header" height="60px">
      <div class="header-left">
        <span class="header-title">“微商城” 后台管理系统</span>
      </div>
      <div class="header-right">
        <el-dropdown trigger="click" @command="handleCommand">
          <span class="header-user">
            <el-avatar :size="34" :src="avatarUrl" class="header-avatar">
              {{ avatarUrl ? '' : (adminStore.username || '管').slice(0, 1) }}
            </el-avatar>
            <span class="header-username">{{ {owner:'超级管理员',support:'客服',operator:'运营'}[adminStore.admin?.role] }} · {{ adminStore.username }}</span>
            <el-icon class="header-caret"><arrow-down /></el-icon>
          </span>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="profile">个人中心</el-dropdown-item>
              <el-dropdown-item command="logout" divided>退出登录</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </el-header>

    <el-container class="layout-body">
      <!-- 左侧菜单：白底，右缘投影 -->
      <el-aside width="200px" class="layout-aside">
        <el-menu
          :default-active="activeMenu"
          router
          background-color="#fff"
          text-color="#333"
          active-text-color="#fff"
          class="layout-menu"
        >
          <el-menu-item v-if="adminStore.admin?.pages?.includes('home')" index="/home" >
            <el-icon><home-filled /></el-icon>
            <span>首页</span>
          </el-menu-item>
          <el-menu-item v-if="adminStore.admin?.pages?.includes('operations')" index="/operations" >
            <el-icon><trend-charts /></el-icon>
            <span>经营分析</span>
          </el-menu-item>
          <el-menu-item v-if="adminStore.admin?.pages?.includes('categories')" index="/categories" >
            <el-icon><menu /></el-icon>
            <span>分类管理</span>
          </el-menu-item>
          <el-menu-item v-if="adminStore.admin?.pages?.includes('goods')" index="/goods" >
            <el-icon><goods /></el-icon>
            <span>商品管理</span>
          </el-menu-item>
          <el-menu-item v-if="adminStore.admin?.pages?.includes('orders')" index="/orders" >
            <el-icon><list /></el-icon>
            <span>订单管理</span>
          </el-menu-item>
          <el-menu-item v-if="adminStore.admin?.pages?.includes('marketing')" index="/marketing" >
            <el-icon><ticket /></el-icon>
            <span>营销活动</span>
          </el-menu-item>
          <el-menu-item v-if="adminStore.admin?.pages?.includes('banners')" index="/banners" >
            <el-icon><picture /></el-icon>
            <span>首页装修与广告</span>
          </el-menu-item>
          <el-menu-item v-if="adminStore.admin?.pages?.includes('users')" index="/users" >用户管理</el-menu-item>
          <el-menu-item v-if="adminStore.admin?.pages?.includes('staff')" index="/staff" >角色权限</el-menu-item>
          <el-menu-item index="/profile">
            <el-icon><user /></el-icon>
            <span>个人中心</span>
          </el-menu-item>
        </el-menu>
      </el-aside>

      <!-- 内容区：浅灰蓝底 + 内嵌白色面板（与参考图一致） -->
      <el-main class="layout-main">
        <div class="content-panel">
          <router-view />
        </div>
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup>
import { computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessageBox, ElMessage } from 'element-plus';
import {
  ArrowDown,
  HomeFilled,
  TrendCharts,
  Ticket,
  Menu,
  Goods,
  User,
  List,
  Picture,
} from '@element-plus/icons-vue';
import { useAdminStore } from '../store/admin';
import { tokenStore } from '../api/request';
import { fullImageUrl } from '../utils';

const route = useRoute();
const router = useRouter();
const adminStore = useAdminStore();

const activeMenu = computed(() => route.path);
const avatarUrl = computed(() => fullImageUrl(adminStore.avatar));

onMounted(() => {
  // 拉取管理员信息用于顶栏显示
  adminStore.fetchProfile().catch(() => {});
});

function handleCommand(cmd) {
  if (cmd === 'profile') {
    router.push('/profile');
  } else if (cmd === 'logout') {
    ElMessageBox.confirm('确定要退出登录吗？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
      .then(() => {
        tokenStore.clear();
        adminStore.clear();
        ElMessage.success('已退出登录');
        router.push('/login');
      })
      .catch(() => {});
  }
}
</script>

<style scoped>
.layout {
  height: 100vh;
}

/* 顶栏：从左到右 #1493fa → #01c5fa 的蓝色渐变 */
.layout-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 20px;
  background: linear-gradient(90deg, #1493fa 0%, #01c5fa 100%);
  color: #fff;
}

.header-left {
  display: flex;
  align-items: center;
}

.header-title {
  font-size: 20px;
  font-weight: 500;
  letter-spacing: 0.5px;
}

.header-right {
  display: flex;
  align-items: center;
}

.header-user {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  color: #fff;
  outline: none;
}

.header-avatar {
  background: #c8c9cc;
  color: #fff;
  font-size: 14px;
}

.header-username {
  font-size: 14px;
}

.header-caret {
  font-size: 12px;
}

.layout-body {
  height: calc(100vh - 60px);
}

/* 侧栏白底，右缘一条向右扩散的投影（参考图为柔和阴影而非实线） */
.layout-aside {
  background-color: #fff;
  box-shadow: 12px 0 14px -8px rgba(140, 155, 172, 0.35);
  overflow-x: hidden;
  position: relative;
  z-index: 2;
}

.layout-menu {
  border-right: none;
  height: 100%;
  padding-top: 0;
}

/* 菜单项：高 56px，图标与文字间距较宽 */
.layout-menu :deep(.el-menu-item) {
  height: 56px;
  line-height: 56px;
  font-size: 15px;
  padding-left: 26px !important;
}

.layout-menu :deep(.el-menu-item .el-icon) {
  font-size: 18px;
  margin-right: 14px;
}

/* 选中项：蓝色渐变通栏、白色文字 */
.layout-menu :deep(.el-menu-item.is-active) {
  background: linear-gradient(90deg, #1495fa 0%, #01c6fa 100%);
  color: #fff;
}

.layout-menu :deep(.el-menu-item:hover) {
  background-color: #f5f7fa;
}

.layout-menu :deep(.el-menu-item.is-active:hover) {
  background: linear-gradient(90deg, #1495fa 0%, #01c6fa 100%);
}

/* 内容区：浅灰蓝底，四周留白后嵌白色面板 */
.layout-main {
  padding: 20px;
  overflow-y: auto;
  background-color: #e8edf2;
}

.content-panel {
  background: #fff;
  border: 1px solid #e4e7ed;
  padding: 20px;
  min-height: calc(100vh - 60px - 36px);
}
</style>
