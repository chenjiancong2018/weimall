# -*- coding: utf-8 -*-
"""生成商品主图卡（封面 / 规格图 / 卖点图 / 详情图）。

用途：本项目的演示图片统一由脚本本地生成，避免「图片和商品名对不上」。
依赖：Python 3 + Pillow（仅开发机需要，不影响服务器部署）。
用法：
    python server/scripts/gen-goods-cards.py [--db 路径] [--out 目录] [--only id,id]
"""
import argparse
import json
import os
import sqlite3
import sys

from PIL import Image, ImageDraw, ImageFont

FONT_BD = r'C:\Windows\Fonts\msyhbd.ttc'
FONT_RG = r'C:\Windows\Fonts\msyh.ttc'
FONT_LT = r'C:\Windows\Fonts\msyhl.ttc'

CAT_COLOR = {
    '手机数码': (63, 127, 253),
    '家用电器': (255, 122, 41),
    '服饰鞋包': (165, 101, 214),
    '美妆个护': (255, 92, 138),
    '食品生鲜': (46, 217, 163),
    '图书文娱': (247, 183, 49),
}


def mix(c, a, bg=(255, 255, 255)):
    return tuple(int(bg[i] + (c[i] - bg[i]) * a) for i in range(3))


def gradient(size, top, bottom):
    w, h = size
    strip = Image.new('RGB', (1, h))
    d = ImageDraw.Draw(strip)
    for y in range(h):
        t = y / max(1, h - 1)
        d.point((0, y), tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)))
    return strip.resize((w, h), Image.BICUBIC)


def font(path, size):
    return ImageFont.truetype(path, size)


def wrap(draw, text, f, max_width):
    lines, cur = [], ''
    for ch in text:
        if draw.textlength(cur + ch, font=f) <= max_width:
            cur += ch
        else:
            lines.append(cur)
            cur = ch
    if cur:
        lines.append(cur)
    return lines


def pill(draw, x, y, text, f, color, pad_x=None, pad_y=None, bg=None, border=True):
    pad_x = pad_x or int(f.size * 0.85)
    pad_y = pad_y or int(f.size * 0.5)
    box = draw.textbbox((0, 0), text, font=f)
    w = box[2] - box[0] + pad_x * 2
    h = box[3] - box[1] + pad_y * 2
    draw.rounded_rectangle([x, y, x + w, y + h], radius=h // 2,
                           fill=bg or (255, 255, 255, 214),
                           outline=mix(color, 0.30) + (255,) if border else None,
                           width=1)
    draw.text((x + pad_x - box[0], y + pad_y - box[1]), text, font=f, fill=color + (255,))
    return w, h


def base(size, color, variant=0):
    w, h = size
    img = gradient(size, (255, 255, 255), mix(color, 0.14))
    d = ImageDraw.Draw(img, 'RGBA')
    r = int(w * 0.30)
    cx = w - r // 2 + 40 + variant * 30
    d.ellipse([cx - r, -r // 2, cx + r, r * 2 - r // 2], fill=mix(color, 0.10) + (255,))
    r2 = int(w * 0.24)
    d.ellipse([-r2 // 2, h - r2, r2 * 2 - r2 // 2, h + r2 // 2], fill=mix(color, 0.08) + (255,))
    return img, d


def footer(d, w, h, price_fen, color):
    f_brand = font(FONT_LT, int(w * 0.030))
    d.text((int(w * 0.06), h - int(w * 0.10)), '微商城精选', font=f_brand, fill=(130, 140, 152, 255))
    if price_fen:
        f_price = font(FONT_BD, int(w * 0.042))
        text = '¥%.2f' % (price_fen / 100)
        tw = d.textlength(text, font=f_price)
        d.text((w - int(w * 0.06) - tw, h - int(w * 0.105)), text, font=f_price, fill=(255, 80, 0, 255))


def cover(g, size=(750, 750)):
    w, h = size
    name, cat, price = g['name'], g['cat'], g['price']
    color = CAT_COLOR.get(cat, (120, 130, 150))
    img, d = base(size, color, 0)
    f_mark = font(FONT_BD, int(w * 0.42))
    mw = d.textlength(cat[0], font=f_mark)
    d.text(((w - mw) / 2, h * 0.12), cat[0], font=f_mark, fill=mix(color, 0.10) + (255,))
    pill(d, int(w * 0.06), int(w * 0.07), cat, font(FONT_RG, int(w * 0.032)), color)
    f_name = font(FONT_BD, int(w * 0.058))
    lines = wrap(d, name, f_name, int(w * 0.78))[:3]
    line_h = int(f_name.size * 1.42)
    y = h * 0.44 - line_h * len(lines) / 2 + int(w * 0.05)
    for ln in lines:
        d.text(((w - d.textlength(ln, font=f_name)) / 2, y), ln, font=f_name, fill=(35, 48, 63, 255))
        y += line_h
    cy = y + int(w * 0.02)
    d.rounded_rectangle([w / 2 - w * 0.04, cy, w / 2 + w * 0.04, cy + 4], radius=2, fill=color + (255,))
    f_spec = font(FONT_RG, int(w * 0.030))
    d.text(((w - d.textlength(g['spec'], font=f_spec)) / 2, cy + int(w * 0.035)), g['spec'],
           font=f_spec, fill=(110, 120, 132, 255))
    footer(d, w, h, price, color)
    return img


def spec_card(g, size=(750, 750)):
    w, h = size
    color = CAT_COLOR.get(g['cat'], (120, 130, 150))
    img, d = base(size, color, 1)
    pill(d, int(w * 0.06), int(w * 0.07), g['cat'], font(FONT_RG, int(w * 0.032)), color)
    f_lbl = font(FONT_LT, int(w * 0.034))
    d.text((int(w * 0.06), h * 0.30), '规格', font=f_lbl, fill=(140, 150, 162, 255))
    f_spec = font(FONT_BD, int(w * 0.075))
    lines = wrap(d, g['spec'], f_spec, int(w * 0.82))[:2]
    y = h * 0.37
    for ln in lines:
        d.text((int(w * 0.06), y), ln, font=f_spec, fill=(35, 48, 63, 255))
        y += int(f_spec.size * 1.3)
    f_name = font(FONT_RG, int(w * 0.036))
    nlines = wrap(d, g['name'], f_name, int(w * 0.84))[:2]
    nt = nlines[0] if nlines else ''
    d.text((int(w * 0.06), y + int(w * 0.05)), nt, font=f_name, fill=(90, 100, 112, 255))
    footer(d, w, h, g['price'], color)
    return img


def point_card(g, size=(750, 750)):
    w, h = size
    color = CAT_COLOR.get(g['cat'], (120, 130, 150))
    img, d = base(size, color, 2)
    pill(d, int(w * 0.06), int(w * 0.07), '商品亮点', font(FONT_RG, int(w * 0.030)), color)

    # 内容块整体垂直居中：名称 → 规格 → 亮点 → 价格
    f_name = font(FONT_BD, int(w * 0.046))
    nlines = wrap(d, g['name'], f_name, int(w * 0.86))[:2]
    f_spec = font(FONT_RG, int(w * 0.034))
    points = [p.strip() for p in g['intro'].replace('，', '·').split('·') if p.strip()][:3]
    f_p = font(FONT_RG, int(w * 0.038))
    f_price = font(FONT_BD, int(w * 0.070))

    name_h = int(f_name.size * 1.36) * len(nlines)
    spec_h = int(f_spec.size * 1.2)
    pts_h = int(f_p.size * 2.0) * len(points)
    price_h = int(f_price.size * 1.35)
    gap = int(w * 0.035)
    block = name_h + gap + spec_h + gap + pts_h + gap + price_h
    y = (h - block) / 2 - int(w * 0.02)

    for ln in nlines:
        d.text((int(w * 0.07), y), ln, font=f_name, fill=(30, 42, 56, 255))
        y += int(f_name.size * 1.36)
    y += gap
    d.text((int(w * 0.07), y), g['spec'], font=f_spec, fill=(110, 120, 132, 255))
    y += spec_h + gap
    for p in points:
        d.ellipse([int(w * 0.07), y + int(f_p.size * 0.36), int(w * 0.07) + 10, y + int(f_p.size * 0.36) + 10],
                  fill=color + (255,))
        d.text((int(w * 0.07) + 26, y), p, font=f_p, fill=(70, 80, 94, 255))
        y += int(f_p.size * 2.0)
    y += gap
    d.text((int(w * 0.07), y), '¥%.2f' % (g['price'] / 100), font=f_price, fill=(255, 80, 0, 255))
    footer(d, w, h, 0, color)
    return img


def detail(g, size=(750, 1000)):
    w, h = size
    color = CAT_COLOR.get(g['cat'], (120, 130, 150))
    img, d = base(size, color, 0)

    # 白色内容卡
    card = [int(w * 0.05), int(h * 0.12), int(w * 0.95), int(h * 0.88)]
    d.rounded_rectangle(card, radius=int(w * 0.035), fill=(255, 255, 255, 228))
    x = card[0] + int(w * 0.05)
    inner = card[2] - card[0] - int(w * 0.10)

    pill(d, x, card[1] + int(h * 0.03), g['cat'], font(FONT_RG, int(w * 0.028)), color)

    f_name = font(FONT_BD, int(w * 0.050))
    lines = wrap(d, g['name'], f_name, inner)[:3]
    y = card[1] + int(h * 0.10)
    for ln in lines:
        d.text((x, y), ln, font=f_name, fill=(30, 42, 56, 255))
        y += int(f_name.size * 1.36)

    y += int(w * 0.02)
    f_price = font(FONT_BD, int(w * 0.056))
    ptext = '¥%.2f' % (g['price'] / 100)
    d.text((x, y), ptext, font=f_price, fill=(255, 80, 0, 255))
    y += int(f_price.size * 1.5)

    d.rectangle([x, y, card[2] - int(w * 0.05), y + 1], fill=mix(color, 0.25) + (255,))
    y += int(h * 0.03)

    f_lbl = font(FONT_LT, int(w * 0.030))
    f_val = font(FONT_RG, int(w * 0.032))
    rows = [('规格', g['spec']), ('分类', g['cat']), ('发货', g['ship_from'] or '广东深圳')]
    for k, v in rows:
        d.text((x, y), k, font=f_lbl, fill=(150, 158, 168, 255))
        d.text((x + int(w * 0.14), y), v, font=f_val, fill=(60, 72, 86, 255))
        y += int(f_val.size * 2.0)

    y += int(h * 0.02)
    f_h = font(FONT_BD, int(w * 0.034))
    d.text((x, y), '商品亮点', font=f_h, fill=(40, 52, 66, 255))
    y += int(f_h.size * 1.9)
    f_p = font(FONT_RG, int(w * 0.033))
    points = [p.strip() for p in g['intro'].replace('，', '·').split('·') if p.strip()][:4]
    for p in points:
        d.ellipse([x, y + int(f_p.size * 0.36), x + 9, y + int(f_p.size * 0.36) + 9], fill=color + (255,))
        d.text((x + 22, y), p, font=f_p, fill=(70, 80, 94, 255))
        y += int(f_p.size * 1.95)

    # 服务承诺（圆点 + 文字作为一组居中）
    y = card[3] - int(h * 0.10)
    f_s = font(FONT_RG, int(w * 0.028))
    services = ['正品保障', '48 小时发货', '7 天无理由']
    col = inner / len(services)
    for i, s in enumerate(services):
        cx = x + col * i + col / 2
        tw = d.textlength(s, font=f_s)
        total = 9 + 8 + tw
        sx = cx - total / 2
        d.ellipse([sx, y + f_s.size * 0.42, sx + 9, y + f_s.size * 0.42 + 9], fill=mix(color, 0.55) + (255,))
        d.text((sx + 17, y), s, font=f_s, fill=(120, 130, 142, 255))

    footer(d, w, h, 0, color)
    return img


def load_goods(db_path, only=None):
    con = sqlite3.connect(db_path)
    con.row_factory = sqlite3.Row
    rows = con.execute('''
        SELECT g.id, g.name, g.price, g.spec, g.intro, g.ship_from, c.name AS cat
        FROM goods g LEFT JOIN categories c ON c.id = g.category_id
        ORDER BY g.id
    ''').fetchall()
    con.close()
    out = [dict(r) for r in rows]
    if only:
        ids = {int(x) for x in only.split(',') if x.strip()}
        out = [g for g in out if g['id'] in ids]
    return out


def main():
    ap = argparse.ArgumentParser()
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # server/
    ap.add_argument('--db', default=os.path.join(root, 'data', 'weimall.db'))
    ap.add_argument('--out', default=os.path.join(root, 'uploads', 'demo', 'goods'))
    ap.add_argument('--only', default='')
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)
    goods = load_goods(args.db, args.only)
    if not goods:
        print('没有商品可生成，检查 --db 路径')
        return 1
    total = 0
    for g in goods:
        imgs = {
            '1': cover(g),
            '2': spec_card(g),
            '3': point_card(g),
            'd': detail(g),
        }
        for suffix, im in imgs.items():
            p = os.path.join(args.out, 'g%d-%s.webp' % (g['id'], suffix))
            im.convert('RGB').save(p, quality=75, method=6)
            total += 1
    size = sum(os.path.getsize(os.path.join(args.out, f)) for f in os.listdir(args.out))
    print('done: %d goods, %d files, %.1f MB' % (len(goods), total, size / 1048576))
    return 0


if __name__ == '__main__':
    sys.exit(main())
