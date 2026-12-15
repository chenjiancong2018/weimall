import {get,all,run} from './db.js';
import {ok,fail} from './middleware.js';

export function customers(r){
  r.get('/users',(req,res)=>{
    const keyword=String(req.query.keyword||'').trim();
    const page=Math.min(1000000,Math.max(1,Math.floor(Number(req.query.page)||1)));
    const where="u.username!='test' AND instr(lower(u.username),lower(?))>0";
    const total=get('SELECT count(*) n FROM users u WHERE '+where,keyword).n;
    const list=all(`SELECT u.id,u.username,u.disabled,u.points,COUNT(o.id) orders,
      COALESCE(SUM(o.total-o.discount),0) spent FROM users u
      LEFT JOIN orders o ON o.user_id=u.id AND o.status IN ('paid','shipping','comment','done','aftersale')
      WHERE ${where} GROUP BY u.id ORDER BY u.id DESC LIMIT 15 OFFSET ?`,keyword,(page-1)*15);
    return ok(res,{total,list});
  });
  r.get('/users/:id/history',(req,res)=>ok(res,all(`SELECT order_no,status,total-discount amount,created_at FROM orders
    WHERE user_id=? ORDER BY id DESC LIMIT 50`,req.params.id)));
  r.put('/users/:id',(req,res)=>{
    const flag=req.body?.disabled;
    if(typeof flag!=='boolean')return fail(res,'请指定账号状态');
    const change=run("UPDATE users SET disabled=?,session_version=session_version+1 WHERE id=? AND username!='test' AND disabled<>?",+flag,req.params.id,+flag);
    return change.changes?ok(res,null):fail(res,'用户不存在或状态已变化');
  });
}
