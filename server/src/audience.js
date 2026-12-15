import {all,get,run} from './db.js';
import {atomicWrite} from './orderLifecycle.js';
import {ok,fail} from './middleware.js';
import {createHash} from 'node:crypto';

const customers=`SELECT u.id,COUNT(o.id) purchases FROM users u LEFT JOIN orders o ON o.user_id=u.id
  AND o.status IN ('paid','shipping','comment','done','aftersale') WHERE u.disabled=0 AND u.username!='test' GROUP BY u.id`;
const groups={first:'purchases=0',once:'purchases=1',repeat:'purchases>=2'};
function preview({segment,template_id}){
  if(!Object.hasOwn(groups,segment)||!Number.isSafeInteger(template_id))return null;
  const template=get('SELECT * FROM coupon_templates WHERE id=? AND enabled=1',template_id);
  if(!template)return null;
  const people=all('SELECT id FROM ('+customers+') a WHERE '+groups[segment]+
    ' AND NOT EXISTS (SELECT 1 FROM user_coupons c WHERE c.template_id=? AND c.user_id=a.id) ORDER BY id LIMIT 201',template_id);
  const left=template.total-get('SELECT COUNT(*) n FROM user_coupons WHERE template_id=?',template_id).n;
  const key=createHash('sha256').update(JSON.stringify([segment,template,people])).digest('hex');
  return {people,template,key,left};
}
export function audienceRoutes(r){
  r.get('/audience',(req,res)=>{
    const counts=get('SELECT COUNT(*) total,COUNT(CASE WHEN purchases=0 THEN 1 END) first,COUNT(CASE WHEN purchases=1 THEN 1 END) once,COUNT(CASE WHEN purchases>=2 THEN 1 END) repeat FROM ('+customers+')');
    const coupons=all('SELECT id,title,amount,min_amount FROM coupon_templates WHERE enabled=1 ORDER BY id DESC');
    const history=all('SELECT * FROM coupon_batches ORDER BY id DESC LIMIT 10');
    return ok(res,{counts,coupons,history});
  });
  r.post('/audience/preview',(req,res)=>{
    const data=preview(req.body||{});
    if(!data)return fail(res,'请选择人群和有效券');
    const {people,key,left}=data;
    if(people.length>200)return fail(res,'符合条件人数超过单批上限 200 人');
    return ok(res,{count:people.length,key,left});
  });
  r.post('/audience/send',(req,res)=>{
    const body=req.body||{};
    const count=atomicWrite(()=>{
      const p=preview(body);
      if(!p||p.key!==body.key||p.people.length>200||!p.people.length||p.people.length>p.left)return 0;
      const {template:t,people}=p;
      for(const user of people){
        run('INSERT INTO user_coupons(user_id,template_id,status) VALUES(?,?,0)',user.id,t.id);
        run('INSERT INTO inbox(user_id,order_id,title) VALUES(?,0,?)',user.id,'优惠券到账 · '+t.title);
      }
      run('INSERT INTO coupon_batches(admin_id,segment,template_id,title,quantity) VALUES(?,?,?,?,?)',req.auth.id,body.segment,t.id,t.title,people.length);
      return people.length;
    });
    return count?ok(res,{count}):fail(res,'人群、库存或优惠券已变化，请重新预览');
  });
}
