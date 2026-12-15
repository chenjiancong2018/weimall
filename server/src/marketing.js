import { Router } from 'express';
import { all, get, run } from './db.js';
import { ok, fail } from './middleware.js';

export function activePromotions(now = Date.now()) {
  return all('SELECT * FROM promotions WHERE enabled=1 AND starts<=? AND ends>? ORDER BY ends,id', now, now);
}

export function orderPromotion(id) {
  return get(`SELECT p.id,p.title,p.kind,x.saving FROM order_promotions x
    JOIN promotions p ON p.id=x.promotion_id WHERE x.order_id=?`, id) || null;
}

// 固定一张券后，找到能满足券门槛且减免最高的单个活动。没有活动时也可单独用券。
export function pricing(uid, total) {
  const first = !get("SELECT 1 FROM orders WHERE user_id=? AND status!='canceled' LIMIT 1", uid);
  const offers = activePromotions().filter(p => total >= p.minimum && (p.kind !== 'new' || first))
    .map(p => ({ id: p.id, title: p.title, ends: p.ends,
      saving: p.kind === 'percent' ? Math.floor(total * p.value / 100) : Math.min(total, p.value) }))
    .filter(p => p.saving > 0).sort((a,b) => b.saving - a.saving);
  const coupons = all(`SELECT uc.id,ct.title,ct.amount,ct.min_amount FROM user_coupons uc
    JOIN coupon_templates ct ON ct.id=uc.template_id
    WHERE uc.user_id=? AND uc.status=0 AND ct.min_amount<=? ORDER BY uc.id`, uid, total);
  const plans = [null, ...coupons].map(coupon => {
    const promotion = offers.find(p => total - p.saving >= (coupon?.min_amount || 0)) || null;
    const after = total - (promotion?.saving || 0);
    const couponSaving = Math.min(coupon?.amount || 0, after);
    return { promotion, coupon, couponSaving, payable: after - couponSaving };
  });
  // 若单独参加活动已更划算或同价，不消耗用户的券。
  return plans.filter(p => !p.coupon || p.payable < plans[0].payable)
    .sort((a,b) => a.payable - b.payable || a.coupon.amount - b.coupon.amount);
}

const admin = Router();
admin.get('/', (req,res) => {
  const campaigns = all(`SELECT p.*, COUNT(o.id) AS orders, COALESCE(SUM(o.total-o.discount),0) AS revenue,
    COALESCE(SUM(CASE WHEN o.id IS NOT NULL THEN x.saving ELSE 0 END),0) AS savings
    FROM promotions p LEFT JOIN order_promotions x ON x.promotion_id=p.id
    LEFT JOIN orders o ON o.id=x.order_id AND o.status NOT IN ('pending','canceled','refunded')
    GROUP BY p.id ORDER BY p.id DESC`);
  const coupons = all(`SELECT c.*,COUNT(u.id) AS claimed,COALESCE(SUM(u.status),0) AS used
    FROM coupon_templates c LEFT JOIN user_coupons u ON u.template_id=c.id GROUP BY c.id ORDER BY c.id DESC`);
  return ok(res, { campaigns, coupons, now: Date.now() });
});

const valid = n => Number.isSafeInteger(n) && n >= 0 && n <= 100000000;
admin.post('/', (req,res) => {
  const { title, kind, value, minimum, starts, ends, total } = req.body || {};
  if (typeof title !== 'string' || !title.trim() || title.length > 40) return fail(res,'请输入 1 至 40 字的名称');
  if (!valid(value) || value === 0 || !valid(minimum)) return fail(res,'优惠值或门槛无效');
  if (kind === 'coupon') {
    if (!valid(total) || !total) return fail(res,'请填写有效的发放数量');
    const row = run('INSERT INTO coupon_templates(title,amount,min_amount,total) VALUES(?,?,?,?)',title.trim(),value,minimum,total);
    return ok(res,{ id:row.lastId },'已开始发券');
  }
  if (!['percent','full','new'].includes(kind) || (kind === 'percent' && value>=100))
    return fail(res,'请选择活动类型，减免比例为 1 至 99 的整数');
  if (kind === 'full' && !minimum) return fail(res,'满减活动需要设置门槛');
  if (![starts,ends].every(t => Number.isSafeInteger(t) && t>0 && t<8640000000000000) ||
      ends<=starts || ends<=Date.now()) return fail(res,'结束时间须晚于开始时间和当前时间');
  const row = run('INSERT INTO promotions(title,kind,value,minimum,starts,ends) VALUES(?,?,?,?,?,?)',
    title.trim(),kind,value,minimum,starts,ends);
  return ok(res,{ id:row.lastId },'活动已创建');
});

admin.put('/:type/:id', (req,res) => {
  const table = req.params.type==='coupon' ? 'coupon_templates' : req.params.type==='campaign' ? 'promotions' : null;
  if (!table || typeof req.body?.enabled !== 'boolean') return fail(res,'参数无效');
  const result = run(`UPDATE ${table} SET enabled=? WHERE id=?`,req.body.enabled?1:0,req.params.id);
  return result.changes ? ok(res) : fail(res,'记录不存在');
});

export default admin;
