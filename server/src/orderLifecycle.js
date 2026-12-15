import { changeStock } from './variants.js';
import { all, get, run, exec } from './db.js';

export const paymentWindow = 30 * 60 * 1000;

export function atomicWrite(write) {
  exec('BEGIN IMMEDIATE');
  try {
    const result = write();
    exec('COMMIT');
    return result;
  } catch (error) {
    exec('ROLLBACK');
    throw error;
  }
}

// 先在事务中抢占待付款状态，只有成功修改状态的请求才返还库存和券。
export function cancelPending(id, userId, reason) {
  return atomicWrite(() => {
    const order = get("SELECT * FROM orders WHERE id = ? AND user_id = ? AND status = 'pending'", id, userId);
    if (!order) return false;
    const expired = order.expires_at != null && order.expires_at <= Date.now();
    if (reason === 'timeout' && !expired) return false;
    const result = run("UPDATE orders SET status = 'canceled', cancel_reason = ? WHERE id = ? AND status = 'pending'",
      expired ? 'timeout' : 'manual', id);
    if (!result.changes) return false;
    releaseOrder(order, true);
    return true;
  });
}

export function expireOrders() {
  const failed=all(`SELECT o.* FROM orders o JOIN deal_orders x ON o.id=x.order_id
    JOIN deals d ON d.id=x.deal_id WHERE o.status='grouping' AND d.ends<=?`,Date.now());
  for(const o of failed) atomicWrite(()=>{
    if(run("UPDATE orders SET status='refunded',cancel_reason='team_timeout' WHERE id=? AND status='grouping'",o.id).changes)
      releaseOrder(o,true);
  });
  const due = all("SELECT id, user_id FROM orders WHERE status = 'pending' AND expires_at <= ?", Date.now());
  for (const row of due) cancelPending(row.id, row.user_id, 'timeout');
}

export function startExpiryWorker() {
  function sweep() {
    try { expireOrders(); }
    catch (error) { console.error('超时订单处理失败', error); }
  }
  sweep();
  setInterval(sweep, 15000).unref();
}

// 调用方在订单状态变更的同一事务内执行。
export function releaseOrder(order, restock) {
  for (const item of all('SELECT goods_id, variant_id, quantity FROM order_items WHERE order_id = ?', order.id)) {
    changeStock(item.goods_id, item.variant_id, restock ? item.quantity : 0, -item.quantity);
  }
  if (order.coupon_id) {
    run('UPDATE user_coupons SET status = 0 WHERE id = ? AND user_id = ? AND status = 1', order.coupon_id, order.user_id);
  }
}
