import { get, all, run } from './db.js';

export function variants(goodsId) {
  return all('SELECT id,name,price,stock FROM goods_variants WHERE goods_id=? ORDER BY id', goodsId);
}

export function product(goodsId, variantId = 0) {
  if (!Number.isSafeInteger(variantId) || variantId < 0) return null;
  const g = get('SELECT id,name,price,stock,spec FROM goods WHERE id=? AND on_sale=1', goodsId);
  if (!g) return null;
  if (!variantId) return { ...g, variant_id: 0 };
  const v = get('SELECT name,price,stock FROM goods_variants WHERE id=? AND goods_id=?', variantId, g.id);
  return v ? { ...g, variant_id: variantId, spec: v.name, price: v.price, stock: v.stock } : null;
}

export function changeStock(goodsId, variantId, delta, sales) {
  if (variantId) {
    const result = run('UPDATE goods_variants SET stock=stock+? WHERE id=? AND goods_id=? AND stock+?>=0',
      delta, variantId, goodsId, delta);
    if (!result.changes) throw new Error('规格库存异常');
  }
  const base = variantId ? 0 : delta;
  const result = run('UPDATE goods SET stock=stock+?,sales=MAX(0,sales+?) WHERE id=? AND stock+?>=0',
    base, sales, goodsId, base);
  if (!result.changes) throw new Error('商品库存异常');
}

export function validateVariants(body, goodsId) {
  if (body.variants === undefined) return;
  const rows = body.variants;
  if (!Array.isArray(rows) || rows.length > 30) return '最多支持 30 个附加规格';
  const names = new Set([String(body.spec || '默认规格').trim()]);
  const existing = goodsId ? variants(goodsId) : [];
  const ids = new Set(existing.map(v => v.id));
  for (const v of rows) {
    if (typeof v?.name !== 'string' || !v.name.trim() || v.name.length > 60 || names.has(v.name.trim()))
      return '规格名称需唯一且不超过 60 字';
    names.add(v.name.trim());
    if (!Number.isSafeInteger(v.price) || v.price <= 0 || !Number.isSafeInteger(v.stock) || v.stock < 0)
      return '请填写有效的规格价格和库存';
    if (v.id != null && !ids.delete(v.id)) return '规格编号无效，请刷新商品';
  }
  if (ids.size) return '已有规格需保留，停售时可将库存设为零';
}

export function saveVariants(goodsId, rows = []) {
  for (const v of rows) {
    if (v.id == null) run('INSERT INTO goods_variants(goods_id,name,price,stock) VALUES(?,?,?,?)',
      goodsId, v.name.trim(), v.price, v.stock);
    else run('UPDATE goods_variants SET name=?,price=?,stock=? WHERE goods_id=? AND id=?',
      v.name.trim(), v.price, v.stock, goodsId, v.id);
  }
}
