import { createApp } from 'vue';
import { createPinia } from 'pinia';
import {
  provideGlobalConfig,
  ElAside, ElAvatar, ElButton, ElCol, ElContainer,
  ElDescriptions, ElDescriptionsItem, ElDialog, ElDropdown, ElDropdownItem,
  ElDropdownMenu, ElEmpty, ElForm, ElFormItem, ElHeader,
  ElIcon, ElImage, ElInput, ElInputNumber, ElMain,
  ElMenu, ElMenuItem, ElOption, ElPagination, ElRow,
  ElSelect, ElTable, ElTableColumn, ElTag, ElUpload,
  ElLoading
} from 'element-plus';
import 'element-plus/dist/index.css';
import zhCn from 'element-plus/es/locale/lang/zh-cn';
import App from './App.vue';
import router from './router';
import './styles/index.css';

const app = createApp(App);
app.use(createPinia());
app.use(router);
provideGlobalConfig({ locale: zhCn }, app, true);
for (const plugin of [
  ElAside, ElAvatar, ElButton, ElCol, ElContainer,
  ElDescriptions, ElDescriptionsItem, ElDialog, ElDropdown, ElDropdownItem,
  ElDropdownMenu, ElEmpty, ElForm, ElFormItem, ElHeader,
  ElIcon, ElImage, ElInput, ElInputNumber, ElMain,
  ElMenu, ElMenuItem, ElOption, ElPagination, ElRow,
  ElSelect, ElTable, ElTableColumn, ElTag, ElUpload,
  ElLoading
]) app.use(plugin);
app.mount('#app');
