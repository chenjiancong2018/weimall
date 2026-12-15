from pathlib import Path
import sys,re,zipfile
from PIL import Image, ImageFilter

out = Path(__file__).resolve().parents[1] / 'uploads/demo/goods'
out.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(sys.argv[1]) as archive:
    names = [n for n in archive.namelist() if re.fullmatch(r'server/uploads/demo/goods/g\d+-[123d]\.jpg', n)]
    if len(set(names)) != 375:
        raise ValueError('需要 375 张商品图')
    for name in names:
        with archive.open(name) as src, Image.open(src) as img:
            target = out / Path(name).with_suffix('.webp').name
            # 轻度降噪，保留原始尺寸
            img = Image.blend(img, img.filter(ImageFilter.GaussianBlur(0.65)), 0.4)
            with target.open('xb') as dst:
                img.save(dst, 'WEBP', quality=75, method=6)
