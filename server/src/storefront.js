import {get,run} from './db.js';
import {ok,fail} from './middleware.js';

const defaults = { headline:'好物正当时', hero:true, hot:true, fresh:true, seconds:6, topics:[] };
export function readLayout(){
  const row=get('SELECT content FROM storefront WHERE id=1');
  return row ? JSON.parse(row.content) : defaults;
}
export function saveLayout(req,res){
  const v=req.body;
  const valid=(s,n)=>typeof s==='string' && s.trim() && s.length<=n;
  if(!valid(v?.headline,8) || ![v.hero,v.hot,v.fresh].every(x=>typeof x==='boolean') ||
     !Number.isInteger(v.seconds) || v.seconds<3 || v.seconds>15 ||
     !Array.isArray(v.topics) || v.topics.length>8) return fail(res,'请检查首页文案、轮播时间与专题数量');
  const {headline,hero,hot,fresh,seconds}=v;
  const layout={headline,hero,hot,fresh,seconds,topics:[]};
  for(const t of v.topics){
    if(!valid(t?.title,18) || typeof t.enabled!=='boolean' ||
       !Array.isArray(t.ids) || !t.ids.length || t.ids.length>12 ||
       new Set(t.ids).size!==t.ids.length || !t.ids.every(id=>Number.isSafeInteger(id) && id>0) ||
       ![t.start,t.end].every(x=>x===null || (Number.isSafeInteger(x)&&x>=0&&x<=8640000000000000)) ||
       (t.start!==null && t.end!==null && t.start>=t.end)) return fail(res,'请检查专题名称、时间及商品（每组 1 至 12 件，不可重复）');
    if(t.enabled && t.ids.some(id=>!get('SELECT id FROM goods WHERE id=? AND on_sale=1',id)))
      return fail(res,'专题包含已下架或不存在的商品，请调整选品或暂停专题');
    const {title,enabled,ids,start,end}=t;
    layout.topics.push({title,enabled,ids,start,end});
  }
  run('INSERT INTO storefront(id,content) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET content=excluded.content',JSON.stringify(layout));
  return ok(res,layout);
}
export function visibleTopics(topics,now=Date.now()){
  return topics.filter(t=>t.enabled && (t.start===null || now>=t.start) && (t.end===null || now<t.end));
}
export function bannerTarget(b){
  const path=b.link || (b.goods_id ? '/goods/'+b.goods_id : '');
  if(['/category','/category?sort=sales','/coupon-center',''].includes(path)) return path;
  const match=typeof path==='string' && path.match(/^\/goods\/([1-9]\d*)$/);
  return match && get('SELECT id FROM goods WHERE id=? AND on_sale=1',match[1]) ? path : null;
}
