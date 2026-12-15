import { all, get } from './db.js';
import { ok, fail } from './middleware.js';

const completed = "o.status IN ('paid','shipping','comment','done','aftersale')";

export function operations(req, res) {
  const days = Number(req.query.days ?? 7);
  const threshold = Number(req.query.threshold ?? 10);
  if (![1, 7, 30].includes(days) || !Number.isInteger(threshold) || threshold < 0 || threshold > 9999)
    return fail(res, '请选择有效时段和库存预警值');
  const { start, now } = get(`SELECT date('now','localtime',?) AS start,
    datetime('now','localtime') AS now`, '-' + (days - 1) + ' days');
  const range = [start, now];
  const windowSql = `o.created_at >= ? AND o.created_at <= ? AND ${completed}`;
  const bucket = days === 1 ? 'substr(o.created_at,12,2)' : 'substr(o.created_at,1,10)';
  const rows = all(`SELECT ${bucket} AS bucket, COUNT(*) AS orders, SUM(o.total-o.discount) AS amount
    FROM orders o WHERE ${windowSql} GROUP BY bucket`, ...range);
  const series = Array.from({ length: days === 1 ? Number(now.slice(11,13)) + 1 : days }, (_, i) => {
    const key = days === 1 ? String(i).padStart(2,'0')
      : new Date(Date.parse(start) + i * 86400000).toISOString().slice(0,10);
    const row = rows.find(r => r.bucket === key);
    return { label: days === 1 ? key + ':00' : key.slice(5), orders: row?.orders || 0, amount: row?.amount || 0 };
  });
  const products = all(`WITH sold AS (
    SELECT i.goods_id, SUM(i.quantity) AS units FROM order_items i
    JOIN orders o ON i.order_id=o.id WHERE ${windowSql} GROUP BY i.goods_id
  )
  SELECT g.id,g.name,g.on_sale,COALESCE(s.units,0) AS units,
    g.stock + COALESCE((SELECT SUM(v.stock) FROM goods_variants v WHERE v.goods_id=g.id),0) AS stock
    FROM goods g LEFT JOIN sold s ON s.goods_id=g.id ORDER BY units DESC,g.id`, ...range);
  const alerts = all(`SELECT * FROM (
    SELECT id, name, 0 AS variant_id, COALESCE(NULLIF(spec,''),'默认规格') AS spec,stock FROM goods WHERE on_sale=1
    UNION ALL
    SELECT g.id,g.name,v.id,v.name,v.stock FROM goods_variants v JOIN goods g ON g.id=v.goods_id WHERE g.on_sale=1
  ) WHERE stock<=? ORDER BY stock,id,variant_id`, threshold);
  const slow = products.filter(p => p.on_sale && p.stock && !p.units).sort((a,b) => b.stock-a.stock);
  const channels=all(`SELECT COALESCE(d.kind,CASE WHEN p.order_id IS NOT NULL THEN 'campaign'
    WHEN o.coupon_id IS NOT NULL THEN 'coupon' ELSE 'regular' END) channel,
    COUNT(*) orders,COUNT(DISTINCT o.user_id) buyers,SUM(o.total-o.discount) revenue,SUM(o.discount) savings
    FROM orders o LEFT JOIN deal_orders x ON o.id=x.order_id LEFT JOIN deals d ON x.deal_id=d.id
    LEFT JOIN order_promotions p ON p.order_id=o.id WHERE ${windowSql} GROUP BY channel ORDER BY revenue DESC`,...range);
  const customers=get(`SELECT COUNT(*) buyers,COUNT(CASE WHEN n>1 THEN 1 END) repeat FROM
    (SELECT COUNT(*) n FROM orders o WHERE ${windowSql} GROUP BY user_id)`,...range);
  return ok(res, {channels,customers,
    start, now, days, threshold, series, alerts, slow,
    top: products.filter(p => p.units > 0).slice(0,10),
    units: products.reduce((sum,p) => sum + p.units,0),
    amount: series.reduce((sum,p) => sum + p.amount,0),
    orders: series.reduce((sum,p) => sum + p.orders,0),
  });
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
}

// 列表与导出复用同一组条件。金额均按优惠后的订单金额（分）筛选。
export function orderFilter(req, res, next) {
  const { status, keyword, start, end, min, max } = req.query;
  if ((start && !validDate(start)) || (end && !validDate(end)) || (start && end && start > end))
    return fail(res, '下单日期范围无效', 400, 400);
  for (const n of [min,max]) {
    if (n !== undefined && (!/^\d+$/.test(n) || !Number.isSafeInteger(Number(n))))
      return fail(res, '金额须为非负整数分', 400, 400);
  }
  if (Number(min) > Number(max)) return fail(res, '最低金额不能超过最高金额', 400, 400);
  const clauses = ['1=1'];
  const params = [];
  function add(sql, value) { clauses.push(sql); params.push(value); }
  if (status === 'completed') clauses.push(completed, "o.created_at <= datetime('now','localtime')");
  else if (status && status !== 'all') add('o.status = ?', status);
  if (keyword) add("instr(lower(o.order_no || ' ' || u.username),lower(?)) > 0", String(keyword).trim());
  if (start) add('o.created_at >= ?', start);
  if (end) add('o.created_at <= ?', end + ' 23:59:59');
  if (min !== undefined) add('o.total-o.discount >= ?', Number(min));
  if (max !== undefined) add('o.total-o.discount <= ?', Number(max));
  req.orderQuery = { sql: 'FROM orders o JOIN users u ON u.id=o.user_id WHERE ' + clauses.join(' AND '), params };
  next();
}

export function csvCell(value) {
  const text = String(value ?? '');
  const safe = /^\s*[=+@-]/.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
}
