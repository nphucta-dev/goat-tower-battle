"""Deterministic crop/resize only; keeps source pixels/alpha, never paints art."""
from pathlib import Path
from PIL import Image

source = Path('references/generated-03a')
target = Path('apps/web/public/assets/03a')
target.mkdir(parents=True, exist_ok=True)
for name, width in [('stadium', 1080), ('glass', 640), ('pedestal', 1024), ('hud', 1080)]:
    image = Image.open(source / f'{name}.png')
    if image.mode == 'RGBA':
        bounds = image.getchannel('A').point(lambda value: 255 if value > 32 else 0).getbbox()
        if not bounds:
            raise ValueError(f'{name}: empty alpha')
        left, top, right, bottom = bounds
        image = image.crop((max(0, left - 16), max(0, top - 16), min(image.width, right + 16), min(image.height, bottom + 16)))
    height = 1920 if name == 'stadium' else round(image.height * width / image.width)
    image = image.resize((width, height), Image.Resampling.LANCZOS)
    image.save(target / f'{name}.png', optimize=True)
    print(f'{name}: {image.size}, {image.mode}')
