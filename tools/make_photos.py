"""Make the small web copies in docs/img from the originals in photos/.

Run from the project folder:  python tools/make_photos.py
To swap a photo, change its file name below and run this again.
Originals are never changed. Camera and location data is not copied.
"""
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "img"

# web name: (original in photos/, widths to make, optional crop as left, top, right, bottom from 0 to 1)
PHOTOS = {
    "hero-wide": ("DSC02330.jpg", (1600, 2400)),
    "hero-tall": ("DSC02330.jpg", (900, 1300), (0.285, 0, 0.785, 1)),
    "laugh": ("DSC02409.jpg", (1400,)),
    "proposal": ("DSC02016-2.jpg", (800,)),
    "smile": ("DSC02427.jpg", (800,)),
    "hands": ("DSC02142.jpg", (800,)),
    "close": ("DSC02451.jpg", (800,)),
    "bridge": ("DSC02340.jpg", (800,)),
    "willow": ("DSC02111.jpg", (1400,)),
    # the venue
    "venue-wide": ("venue/walters-wedding-estates-venue-gallery-large-horizontal-1-col-camp-hosea.2400x1225.webp", (1200, 2400)),
    "venue-chapel": ("venue/modern-white-chapel-exterior-vertical-siding-arched-black-door.1120x1120.webp", (800,)),
    "venue-inside": ("venue/bright-farmhouse-wedding-chapel.1400x1308.webp", (800,)),
    "venue-courtyard": ("venue/white-modern-farmhouse-patio-1.1600x1848.webp", (800,)),
    "venue-hall": ("venue/rustic-modern-reception-wagon-wheel-chandelier-crossback-chairs.1066x1232.webp", (800,)),
}

OUT.mkdir(parents=True, exist_ok=True)
for name, (source, widths, *crop) in PHOTOS.items():
    with Image.open(ROOT / "photos" / source) as original:
        icc = original.info.get("icc_profile")
        photo = ImageOps.exif_transpose(original).convert("RGB")
    if crop:
        left, top, right, bottom = crop[0]
        w, h = photo.size
        photo = photo.crop((round(left * w), round(top * h), round(right * w), round(bottom * h)))
    for width in widths:
        small = photo.resize((width, round(photo.height * width / photo.width)), Image.LANCZOS)
        target = OUT / f"{name}-{width}.webp"
        small.save(target, quality=76, method=6, icc_profile=icc, exif=b"")
        print(f"{target.name}: {small.width}x{small.height}, {target.stat().st_size // 1024} KB")

# The twirl: six photos that fade into each other as guests scroll. The camera moved slightly between
# shots, so each is nudged to line up with the fourth. The numbers are how far the trees
# on the left and right moved, in pixels on a copy 1168 pixels wide.
TWIRL = [
    ("DSC02268.jpg", (14, 4), (9, -10)),
    ("DSC02271.jpg", (9, 18), (6, 9)),
    ("DSC02272.jpg", (9, 10), (7, 4)),
    ("DSC02274.jpg", (0, 0), (0, 0)),
    ("DSC02276.jpg", (-4, -6), (-2, -2)),
    ("DSC02277.jpg", (-5, -7), (-3, -3)),
]
LEFT, RIGHT = complex(0.16 * 1168, 0.43 * 1752), complex(0.865 * 1168, 0.30 * 1752)
CROP = (0.10, 0.335, 0.92, 0.915)
WIDTH = 820
for number, (source, left, right) in enumerate(TWIRL, 1):
    with Image.open(ROOT / "photos" / source) as original:
        icc = original.info.get("icc_profile")
        photo = ImageOps.exif_transpose(original).convert("RGB")
    # position in this photo = turn * position in the fourth photo + slide
    turn = ((RIGHT + complex(*right)) - (LEFT + complex(*left))) / (RIGHT - LEFT)
    slide = LEFT + complex(*left) - turn * LEFT
    work = photo.resize((2336, 3504), Image.LANCZOS)
    slide *= 2
    work = work.transform(work.size, Image.AFFINE, (turn.real, -turn.imag, slide.real, turn.imag, turn.real, slide.imag), Image.BICUBIC)
    work = work.crop(tuple(round(c * s) for c, s in zip(CROP, (2336, 3504, 2336, 3504))))
    work = work.resize((WIDTH, round(work.height * WIDTH / work.width)), Image.LANCZOS)
    target = OUT / f"twirl-{number}.webp"
    work.save(target, quality=64, method=6, icc_profile=icc, exif=b"")
    print(f"{target.name}: {work.width}x{work.height}, {target.stat().st_size // 1024} KB")
