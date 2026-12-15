import {get,all,run} from './db.js';
import {atomicWrite} from './orderLifecycle.js';
import {notify} from './inbox.js';
import {ok,fail} from './middleware.js';

export function tracking(orderId){
  return all('SELECT * FROM tracking WHERE order_id=? ORDER BY id DESC',orderId);
}
function valid({carrier,number}){
  return typeof carrier==='string' && carrier.trim() && carrier.length<=30 &&
    typeof number==='string' && /^[A-Za-z0-9-]{5,40}$/.test(number);
}
function append(id,{carrier,number},note,refund=0){
  run('INSERT INTO tracking(order_id,carrier,number,note,refund_id) VALUES(?,?,?,?,?)',id,carrier.trim(),number,note,refund);
}
export function ship(req,res){
  const data=req.body||{};
  const legacy=Object.keys(data).length===0;
  if(!legacy && !valid(data)) return fail(res,'请填写承运商和有效运单号');
  const success=atomicWrite(()=>{
    const id=req.params.id;
    if(!run("UPDATE orders SET status='shipping' WHERE id=? AND status='paid'",id).changes)return false;
    if(!legacy)append(id,data,'商家已发货');
    return true;
  });
  return success?ok(res,null,'发货成功'):fail(res,'订单状态不允许发货');
}
export function updateTracking(req,res){
  const data=req.body||{};
  if(!valid(data)||typeof data.note!=='string'||!data.note.trim()||data.note.length>120) return fail(res,'请填写运单和物流进度');
  const success=atomicWrite(()=>{
    const id=req.params.id;
    if(!get("SELECT id FROM orders WHERE id=? AND status='shipping'",id))return false;
    append(id,data,data.note.trim());
    notify(id,'物流进度更新');
    return true;
  });
  return success?ok(res,null):fail(res,'仅待收货订单可更新');
}
export function returnTracking(req,res){
  const data=req.body||{};
  if(!valid(data))return fail(res,'请填写承运商和有效运单号');
  const success=atomicWrite(()=>{
    const row=get(`SELECT r.id,r.order_id FROM refunds r JOIN orders o ON o.id=r.order_id
      WHERE o.id=? AND o.user_id=? AND r.id=? AND r.status='pending' AND r.original_status!='paid' AND o.status='aftersale'`,req.params.id,req.auth.id,data.refund_id);
    if(!row || get('SELECT id FROM tracking WHERE refund_id=?',row.id))return false;
    append(row.order_id,data,'买家已提交退货运单',row.id);
    notify(row.order_id,'退货单号已提交');
    return true;
  });
  return success?ok(res,null):fail(res,'售后状态不符或已提交退货单号');
}
