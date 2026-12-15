import { all, get, run } from './db.js';
import { atomicWrite, releaseOrder } from './orderLifecycle.js';
import { ok, fail } from './middleware.js';

const reasons = ['不想要了', '拍错商品', '商品质量问题', '商品与描述不符', '物流问题', '其他'];

export function latestRefund(orderId) {
  return get(`SELECT id, status, original_status, amount, reason, note, reply, created_at, resolved_at, restocked
    FROM refunds WHERE order_id = ? ORDER BY id DESC LIMIT 1`, orderId) || null;
}

export function previousRefunds(orderId) {
  return all(`SELECT id, reason, note, reply, created_at, resolved_at FROM refunds
    WHERE order_id = ? ORDER BY id DESC LIMIT -1 OFFSET 1`, orderId);
}

export function applyRefund(req, res) {
  const { reason, note = '' } = req.body || {};
  if (!reasons.includes(reason)) return fail(res, '请选择退款原因');
  if (typeof note !== 'string' || note.length > 300 || (reason === '其他' && !note.trim()))
    return fail(res, '请填写有效的退款说明，最多 300 字');
  const result = atomicWrite(() => {
    const o = get('SELECT * FROM orders WHERE id = ? AND user_id = ?', req.params.id, req.auth.id);
    if (!o || !['paid', 'shipping', 'comment', 'done'].includes(o.status)) return null;
    const amount = Math.max(0, o.total - o.discount);
    run(`INSERT INTO refunds(order_id, original_status, amount, reason, note) VALUES (?,?,?,?,?)`,
      o.id, o.status, amount, reason, note.trim());
    run("UPDATE orders SET status='aftersale' WHERE id=?", o.id);
    return latestRefund(o.id);
  });
  return result ? ok(res, result, '退款申请已提交') : fail(res, '当前订单无法申请退款');
}

export function decideRefund(req, res) {
  const { action, reply = '', returned, restock } = req.body || {};
  if (!['approve', 'reject'].includes(action)) return fail(res, '审核操作无效');
  if (typeof reply !== 'string' || reply.length > 300 || (action === 'reject' && !reply.trim()))
    return fail(res, '请填写有效的审核说明，最多 300 字');
  const error = atomicWrite(() => {
    const refund = get("SELECT * FROM refunds WHERE id=? AND status='pending'", req.params.id);
    if (!refund) return '退款申请已处理或不存在';
    const o = get("SELECT * FROM orders WHERE id=? AND status='aftersale'", refund.order_id);
    if (!o) return '订单状态已变化';
    const approved = action === 'approve';
    const unshipped = refund.original_status === 'paid';
    if (approved && !unshipped && (returned !== true || typeof restock !== 'boolean'))
      return '请确认已收回商品并选择是否回库';
    const restore = approved && (unshipped || restock);
    run(`UPDATE refunds SET status=?, reply=?, reviewer_id=?, restocked=?, resolved_at=datetime('now','localtime')
      WHERE id=?`, approved ? 'approved' : 'rejected', reply.trim(), req.auth.id, restore ? 1 : 0, refund.id);
    run('UPDATE orders SET status=? WHERE id=?', approved ? 'refunded' : refund.original_status, o.id);
    if (approved) releaseOrder(o, restore);
  });
  return error ? fail(res, error) : ok(res, null, action === 'approve' ? '模拟退款完成' : '申请已驳回');
}
