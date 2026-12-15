import {get,run,all,exec} from './db.js';
import {ok,fail} from './middleware.js';
import {product} from './variants.js';
import {atomicWrite} from './orderLifecycle.js';

export function initDeals(){
  exec(`CREATE TABLE IF NOT EXISTS deals(
    id INTEGER PRIMARY KEY,title TEXT NOT NULL,kind TEXT NOT NULL,goods_id INTEGER NOT NULL,
    price INTEGER NOT NULL,capacity INTEGER NOT NULL,team INTEGER NOT NULL,
    starts INTEGER NOT NULL,ends INTEGER NOT NULL,enabled INTEGER DEFAULT 1);
    CREATE TABLE IF NOT EXISTS deal_orders(
      order_id INTEGER PRIMARY KEY,deal_id INTEGER NOT NULL,quantity INTEGER NOT NULL,team_id INTEGER);
    CREATE INDEX IF NOT EXISTS idx_deal_orders ON deal_orders(deal_id,team_id);
    CREATE INDEX IF NOT EXISTS idx_deals_time ON deals(enabled,ends);`);
}
const query=`SELECT d.*,g.name,g.cover,g.stock,g.price original,g.spec,
  d.capacity-COALESCE((SELECT SUM(x.quantity) FROM deal_orders x JOIN orders o ON o.id=x.order_id
    WHERE x.deal_id=d.id AND o.status NOT IN ('canceled','refunded')),0) remaining,
  (SELECT COUNT(*) FROM deal_orders x JOIN orders o ON o.id=x.order_id WHERE x.deal_id=d.id AND o.status='grouping') waiting
  FROM deals d JOIN goods g ON g.id=d.goods_id`;
export function liveDeals(now=Date.now()){
  return all(query+' WHERE d.enabled=1 AND g.on_sale=1 AND d.price<g.price AND d.starts<=? AND d.ends>? ORDER BY d.ends,d.id',now,now);
}
export function dealAdmin(r){
  r.get('/deals',(req,res)=>ok(res,all(query+' ORDER BY d.id DESC')));
  r.post('/deals',(req,res)=>{
    const {title,kind,goods_id,price,capacity,team,starts,ends}=req.body||{};
    if(typeof title!=='string'||!title.trim()||title.length>24||!['team','flash','limited'].includes(kind)||
      ![goods_id,price,capacity,team,starts,ends].every(Number.isSafeInteger)||
      starts<0||ends<=Math.max(Date.now(),starts)||ends>8640000000000000||capacity<1||
      (kind==='team'?(team<2||team>10||capacity%team!==0):team!==1))
      return fail(res,'请检查活动、时间及名额，拼团数量须为团人数的整数倍');
    const g=product(goods_id);
    if(!g||price<1||price>=g.price||capacity>g.stock)return fail(res,'请检查商品上架状态、默认规格库存及活动价格');
    const id=run('INSERT INTO deals(title,kind,goods_id,price,capacity,team,starts,ends) VALUES(?,?,?,?,?,?,?,?)',
      title.trim(),kind,goods_id,price,capacity,team,starts,ends).lastId;
    return ok(res,{id});
  });
  r.put('/deals/:id',(req,res)=>{
    const d=get('SELECT * FROM deals WHERE id=?',req.params.id);
    if(!d || typeof req.body?.enabled!=='boolean')return fail(res,'无效活动');
    if(!req.body.enabled && d.kind==='team' && get("SELECT 1 FROM deal_orders x JOIN orders o ON o.id=x.order_id WHERE deal_id=? AND status IN ('pending','grouping')",d.id))
      return fail(res,'尚有待付款或待成团订单，不能暂停');
    run('UPDATE deals SET enabled=? WHERE id=?',Number(req.body.enabled),d.id);
    return ok(res,null);
  });
}
export function dealQuote(id,uid,lines,total){
  const d=liveDeals().find(row=>row.id===id);
  const {g,qty}=lines[0];
  if(!d||lines.length!==1||g.id!==d.goods_id||g.variant_id!==0||qty>d.remaining)
    return {error:'活动已结束、名额不足或规格不匹配，请重新确认'};
  if(d.kind!=='limited' && (qty!==1||get(`SELECT 1 FROM deal_orders x JOIN orders o ON o.id=x.order_id
    WHERE x.deal_id=? AND o.user_id=? AND o.status!='canceled'`,id,uid)))
    return {error:'本活动每人限购一件，请查看已有订单'};
  const payable=d.price*qty;
  return {d,plans:[{promotion:{id:-id,title:d.title,saving:total-payable},coupon:null,couponSaving:0,payable}]};
}
export function orderDeal(id){
  return get(`SELECT -d.id id,d.title,d.kind,d.team,d.ends,x.team_id,o.discount saving,
    (SELECT COUNT(*) FROM deal_orders z JOIN orders a ON a.id=z.order_id WHERE z.deal_id=d.id AND a.status='grouping') waiting
    FROM deal_orders x JOIN deals d ON d.id=x.deal_id JOIN orders o ON o.id=x.order_id WHERE x.order_id=?`,id);
}
export function joinTeam(id,uid){
  return atomicWrite(()=>{
    const d=orderDeal(id);
    const now=Date.now();
    if(!d || now>=d.ends || !run("UPDATE orders SET status='grouping' WHERE id=? AND user_id=? AND status='pending' AND expires_at>?",id,uid,now).changes)return false;
    const rows=all("SELECT o.id FROM orders o JOIN deal_orders x ON o.id=x.order_id WHERE x.deal_id=? AND o.status='grouping' ORDER BY o.id",-d.id);
    if(rows.length===d.team){
      for(const row of rows){
        run('UPDATE deal_orders SET team_id=? WHERE order_id=?',rows[0].id,row.id);
        run("UPDATE orders SET status='paid' WHERE id=?",row.id);
      }
    }
    return true;
  });
}
