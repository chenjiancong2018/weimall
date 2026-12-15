# -*- coding: utf-8 -*-
"""从 360 图片搜索抓取商品实拍图，处理成 750×750 封面/相册图 + 750×1000 详情图。

为什么是 360 图片：京东/淘宝搜索页有反爬（只回 2KB 校验页），百度图片接口需要 Cookie，
必应结果相关性差；360 的 j 接口返回的是「标题 + 原图地址 + 尺寸」，且大量结果直接来自
alicdn.com（天猫/淘宝）和 360buyimg.com（京东），最贴近真实商品图。

用法：
    python server/scripts/fetch-goods-photos.py --only 1,20,31
    python server/scripts/fetch-goods-photos.py --min-score 6
"""
import argparse
import io
import json
import os
import re
import sqlite3
import sys
import time
import urllib.parse
import urllib.request

from PIL import Image, ImageDraw, ImageFont

UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/122.0 Safari/537.36')

FONT_BD = r'C:\Windows\Fonts\msyhbd.ttc'
FONT_RG = r'C:\Windows\Fonts\msyh.ttc'
FONT_LT = r'C:\Windows\Fonts\msyhl.ttc'

EBI = ('alicdn.com', '360buyimg.com', 'jd.com', 'suning', 'vip.com')
STOP = ('logo', 'icon', 'banner', 'advert', 'sprite')


def http_get(url, timeout=20, referer='https://image.so.com/'):
    req = urllib.request.Request(url, headers={
        'User-Agent': UA,
        'Accept': 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        'Referer': referer,
    })
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def so_images(query, count=60):
    url = 'https://image.so.com/j?q=%s&src=srp&sn=0&pn=%d' % (urllib.parse.quote(query), count)
    raw = http_get(url, referer='https://image.so.com/')
    d = json.loads(raw.decode('utf-8', 'ignore'))
    out = []
    for it in d.get('list') or []:
        img = it.get('img') or it.get('thumb')
        if not img:
            continue
        out.append({
            'url': img,
            'title': str(it.get('title') or ''),
            'w': int(it.get('width') or 0),
            'h': int(it.get('height') or 0),
        })
    return out


def tokens(name):
    raw = re.sub(r'[《》（）()【】\[\]、，,。·\s]+', ' ', name)
    words = [w for w in raw.split(' ') if len(w) >= 2]
    latin = re.findall(r'[A-Za-z][A-Za-z0-9+]{1,}', name)
    return [w.lower() for w in words + latin]


def score(item, name):
    t = item['title'].lower()
    s = 0
    for w in tokens(name):
        if w in t:
            s += 4 if len(w) >= 4 else 2
    host = item['url'].lower()
    if any(h in host for h in EBI):
        s += 2
    w, h = item['w'], item['h']
    if w and h:
        r = w / h
        if 0.85 <= r <= 1.18:
            s += 2
        if min(w, h) >= 800:
            s += 1
    if any(b in host for b in STOP):
        s -= 20
    return s


def border_whiteness(im):
    """边缘是否接近纯白：白底商品图边缘干净，带促销 banner 的图边缘有颜色。"""
    w, h = im.size
    t = max(6, w // 40)
    px = im.load()
    vals = []
    for x in range(0, w, max(1, w // 40)):
        for y in (2, h - 3):
            vals.append(px[x, y])
    for y in range(0, h, max(1, h // 40)):
        for x in (2, w - 3):
            vals.append(px[x, y])
    if not vals:
        return 0
    lum = sum(0.299 * r + 0.587 * g + 0.114 * b for r, g, b in vals) / len(vals)
    diff = sum(max(r, g, b) - min(r, g, b) for r, g, b in vals) / len(vals)
    return lum - diff * 1.5


def load_image(data):
    try:
        im = Image.open(io.BytesIO(data))
        im.load()
    except Exception:
        return None
    if im.mode in ('RGBA', 'LA', 'P'):
        im = im.convert('RGBA')
        bg = Image.new('RGB', im.size, (255, 255, 255))
        bg.paste(im, mask=im.split()[-1])
        return bg
    return im.convert('RGB')


def square(im, size=750):
    w, h = im.size
    scale = size / max(w, h)
    nw, nh = max(1, int(w * scale)), max(1, int(h * scale))
    im2 = im.resize((nw, nh), Image.LANCZOS)
    canvas = Image.new('RGB', (size, size), (255, 255, 255))
    canvas.paste(im2, ((size - nw) // 2, (size - nh) // 2))
    return canvas


def detail_image(im, g, size=(750, 1000)):
    w, h = size
    canvas = Image.new('RGB', (w, h), (255, 255, 255))
    canvas.paste(square(im, w), (0, 0))
    d = ImageDraw.Draw(canvas)
    f_name = ImageFont.truetype(FONT_BD, 32)
    f_price = ImageFont.truetype(FONT_BD, 44)
    f_spec = ImageFont.truetype(FONT_RG, 24)
    d.text((28, w + 20), g['name'][:20], font=f_name, fill=(35, 48, 63))
    d.text((28, w + 68), g['spec'][:26], font=f_spec, fill=(120, 130, 140))
    d.text((28, w + 112), '¥%.2f' % (g['price'] / 100), font=f_price, fill=(255, 80, 0))
    d.text((w - 140, h - 42), '微商城精选', font=ImageFont.truetype(FONT_LT, 22), fill=(150, 158, 168))
    return canvas


def load_goods(db_path, only=None):
    con = sqlite3.connect(db_path)
    con.row_factory = sqlite3.Row
    rows = con.execute('SELECT id, name, price, spec FROM goods ORDER BY id').fetchall()
    con.close()
    out = [dict(r) for r in rows]
    if only:
        ids = {int(x) for x in only.split(',') if x.strip()}
        out = [g for g in out if g['id'] in ids]
    return out


def clean_query(name):
    q = re.sub(r'[《》]', '', name)
    # 去掉颜色/容量/尺码等修饰，提升图库命中率（颜色词常导致图文不符）
    q = re.sub(r'\b\d+\s*(GB|G|TB|ml|L|KG|寸|码|斤|盒|袋|件|装)\b', ' ', q, flags=re.I)
    q = re.sub(r'(米白|藏青|黑色|白色|灰色|灰|黑|白|红|蓝|绿|金|银|雅丹黑|燃速金|大漠银月|星辰黑|原色钛金属)', ' ', q)
    q = re.sub(r'\s+', ' ', q).strip()
    return q[:34]


def main():
    ap = argparse.ArgumentParser()
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    ap.add_argument('--db', default=os.path.join(root, 'data', 'weimall.db'))
    ap.add_argument('--out', default=os.path.join(root, 'uploads', 'demo', 'goods'))
    ap.add_argument('--only', default='')
    ap.add_argument('--min-score', type=int, default=6)
    ap.add_argument('--white', type=int, default=205, help='边缘白净度门槛，越大越严格')
    ap.add_argument('--report', default=os.path.join(root, '.tmp', 'photos-report.json'))
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)
    os.makedirs(os.path.dirname(args.report), exist_ok=True)

    goods = load_goods(args.db, args.only)
    report = []
    ok = 0
    for i, g in enumerate(goods, 1):
        try:
            cands = so_images(clean_query(g['name']))
        except Exception as e:
            print('[%d/%d] %s 搜索失败: %s' % (i, len(goods), g['name'], type(e).__name__))
            report.append({'id': g['id'], 'name': g['name'], 'ok': False, 'reason': 'search'})
            continue
        ranked = sorted(cands, key=lambda it: score(it, g['name']), reverse=True)
        picked, urls = [], []
        for it in ranked[:8]:
            if score(it, g['name']) < args.min_score:
                break
            if any(b in it['url'].lower() for b in STOP):
                continue
            try:
                data = http_get(it['url'], timeout=15, referer='https://image.so.com/')
                im = load_image(data)
            except Exception:
                continue
            if im is None or len(data) < 8000:
                continue
            w, h = im.size
            if min(w, h) < 450:
                continue
            # 只要「白底/干净背景」的图，过滤掉带促销横幅的图片
            if border_whiteness(im) < args.white:
                continue
            picked.append(im)
            urls.append(it['url'])
            if len(picked) >= 3:
                break
        if not picked:
            print('[%d/%d] %s 无达标图（保留原卡片）' % (i, len(goods), g['name']))
            report.append({'id': g['id'], 'name': g['name'], 'ok': False, 'reason': 'below-score'})
            time.sleep(0.5)
            continue
        base = os.path.join(args.out, 'g%d-' % g['id'])
        square(picked[0]).save(base + '1.webp', quality=75, method=6)
        for n, im in enumerate(picked[1:], start=2):
            square(im).save(base + str(n) + '.webp', quality=75, method=6)
        detail_image(picked[0], g).save(base + 'd.webp', quality=75, method=6)
        ok += 1
        print('[%d/%d] %s -> %d 张' % (i, len(goods), g['name'], len(picked)))
        report.append({'id': g['id'], 'name': g['name'], 'ok': True, 'images': len(picked), 'src': urls})
        time.sleep(0.5)

    with open(args.report, 'w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    print('完成：%d/%d 个商品换成实拍图' % (ok, len(goods)))
    return 0


if __name__ == '__main__':
    sys.exit(main())
