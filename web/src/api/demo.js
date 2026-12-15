// 旧版本兼容入口，访客仅浏览公开数据，不再创建共享会话。
import { getToken } from '../utils/token';

export async function ensureDemoSession() {
  return Boolean(getToken());
}
