import {get,all,run,exec} from './db.js';
import {ok,fail} from './middleware.js';
export function initInbox(){
  exec(`CREATE TABLE IF NOT EXISTS inbox(
    id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL,order_id INTEGER NOT NULL,title TEXT NOT NULL,
    seen INTEGER DEFAULT 0,created_at TEXT DEFAULT(datetime('now','localtime')));
    CREATE INDEX IF NOT EXISTS inbox_user ON inbox(user_id,id);
    CREATE TRIGGER IF NOT EXISTS notify_status AFTER UPDATE OF status ON orders
    WHEN OLD.status<>NEW.status BEGIN
      INSERT INTO inbox(user_id,order_id,title) VALUES(NEW.user_id,NEW.id,
        CASE WHEN OLD.status='aftersale' AND NEW.status<>'refunded' THEN '售后申请已驳回'
        WHEN NEW.status='grouping' THEN '已参团，等待成团'
        WHEN OLD.status='grouping' AND NEW.status='paid' THEN '拼团成功，等待发货'
        WHEN OLD.status='grouping' AND NEW.status='refunded' THEN '未成团，已模拟退款'
        WHEN NEW.status='paid' THEN '支付成功'
        WHEN NEW.status='shipping' THEN '商品已发货'
        WHEN NEW.status='comment' THEN '已确认收货'
        WHEN NEW.status='done' THEN '评价完成'
        WHEN NEW.status='aftersale' THEN '售后申请已提交'
        WHEN NEW.status='refunded' THEN '已完成模拟退款'
        WHEN NEW.cancel_reason='timeout' THEN '超时未付，订单已关闭'
        WHEN NEW.status='canceled' THEN '订单已取消'
        ELSE '订单状态更新' END);
    END;`);
}
export function notify(id,title){
  run('INSERT INTO inbox(user_id,order_id,title) SELECT user_id,id,? FROM orders WHERE id=?',title,id);
}
export function inboxRoutes(r){
  r.get('/me/messages',(req,res)=>{
    const uid=req.auth.id;
    const unread=get('SELECT count(*) n FROM inbox WHERE user_id=? AND seen=0',uid).n;
    const list=req.query.count ? [] : all(`SELECT i.*,o.order_no FROM inbox i LEFT JOIN orders o ON o.id=i.order_id AND i.user_id=o.user_id
      WHERE i.user_id=? AND i.id<? ORDER BY i.id DESC LIMIT 30`,uid,Number(req.query.before)||Number.MAX_SAFE_INTEGER);
    return ok(res,{unread,list});
  });
  r.put('/me/messages/:id',(req,res)=>{
    const id=req.params.id;
    if(id==='all') run('UPDATE inbox SET seen=1 WHERE user_id=? AND seen=0',req.auth.id);
    else if(!run('UPDATE inbox SET seen=1 WHERE user_id=? AND id=?',req.auth.id,id).changes) return fail(res,'消息不存在',404,404);
    return ok(res,null);
  });
}
