"""Draws made-up chest X-rays with code, so the project needs no patient data.

Half the drawings have clear lungs. The other half get soft hazy patches, mostly low down and
towards the outer edge, which is where they are often described in COVID-19 pneumonia. Both
halves get the same harmless clutter (ribs, vessels, soft tissue shadows, exposure changes), and
some patches are faint, so the network has to find the haze and not just a brighter picture.
"""
from dataclasses import dataclass

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

SIZE = 320
CLASSES = ("clear", "patches")
SEED = 2020
# Every split draws from its own random stream, so no drawing can appear in two of them.
SPLITS = {"train": 0, "val": 1, "test": 2, "app": 3}


@dataclass(frozen=True)
class View:
    """Maps chest units (half a chest is 1) to pixels."""

    scale: float
    width: float
    angle: float
    x: float
    y: float

    def __call__(self, points):
        points = np.asarray(points, float) * [self.scale * self.width, self.scale]
        cos, sin = np.cos(self.angle), np.sin(self.angle)
        return points @ np.array([[cos, sin], [-sin, cos]]) + [self.x, self.y]


def phantom(split: str, index: int) -> tuple[Image.Image, int]:
    """Return drawing number `index` of a split and its class. Same arguments, same drawing."""
    block, place = divmod(index, len(CLASSES))
    order = np.random.default_rng([SEED, SPLITS[split], 0, block]).permutation(len(CLASSES))
    label = int(order[place])
    return draw_chest(bool(label), np.random.default_rng([SEED, SPLITS[split], 1, index])), label


def draw_chest(patches: bool, rng: np.random.Generator) -> Image.Image:
    view = View(
        scale=rng.uniform(140, 166),
        width=rng.uniform(0.9, 1.06),
        angle=np.radians(rng.normal(0, 2.5)),
        x=SIZE / 2 + rng.uniform(-12, 12),
        y=SIZE / 2 + rng.uniform(-8, 16),
    )
    breath = rng.uniform(-0.08, 0.08)
    lungs = np.maximum(_shape(view, _right_lung(breath)), _shape(view, _left_lung(breath, rng)))
    body = _shape(view, [(-0.2, -1.4), (0.2, -1.4), (0.26, -1.08), (0.8, -0.96), (1.12, -0.6), (1.06, 0.3),
                         (1.08, 1.6), (-1.08, 1.6), (-1.06, 0.3), (-1.12, -0.6), (-0.8, -0.96), (-0.26, -1.08)])
    spine = _shape(view, [(-0.11, -1.6), (0.11, -1.6), (0.12, 1.6), (-0.12, 1.6)])
    heart = _shape(view, _ring(0.12, 0.2, rng.uniform(0.3, 0.38), 0.36))
    airway = _shape(view, [(-0.05, -1.5), (0.05, -1.5), (0.05, -0.36), (-0.05, -0.36)])

    picture = 0.03 + 0.55 * _blur(body, 5)
    picture -= 0.40 * _blur(lungs, 2.5)
    picture += 0.10 * _blur(spine, 3) + 0.10 * _blur(heart, 5) - 0.13 * _blur(airway, 2)
    picture += _blur(lungs, 3) * (_vessels(view, rng) + _soft_tissue(view, rng))
    picture += _ribs(view, rng) * _blur(body, 3)
    if patches:
        picture += _haze(view, lungs, rng)
    return _expose(picture, rng)


def _right_lung(breath):
    low = 0.55 + breath
    return [(-0.4, -0.9), (-0.66, -0.68), (-0.82, -0.2), (-0.9, 0.25), (-0.9, low + 0.12), (-0.7, low - 0.12),
            (-0.45, low - 0.2), (-0.2, low - 0.08), (-0.18, 0.1), (-0.17, -0.3), (-0.2, -0.72)]


def _left_lung(breath, rng):
    low = 0.6 + breath
    heart = rng.uniform(0.36, 0.48)
    return [(0.4, -0.9), (0.66, -0.68), (0.82, -0.2), (0.9, 0.25), (0.9, low + 0.12), (0.72, low - 0.1),
            (0.52, low - 0.16), (heart, low - 0.06), (heart - 0.02, 0.2), (0.22, -0.12), (0.17, -0.35), (0.2, -0.72)]


def _haze(view, lungs, rng):
    """One to five cloudy patches. Opacity runs from almost invisible to dense."""
    haze = np.zeros((SIZE, SIZE), np.float32)
    grid_y, grid_x = np.mgrid[:SIZE, :SIZE]
    first_side = rng.choice([-1, 1])
    for number in range(rng.integers(1, 6)):
        side = first_side * (-1) ** number
        x, y = view([(side * rng.uniform(0.45, 0.85), rng.triangular(-0.5, 0.3, 0.55))])[0]
        wide, tall = rng.uniform(10, 30), rng.uniform(10, 30)
        ragged = 1 + 0.55 * _cloud(rng, 14) + 0.3 * _cloud(rng, 34)
        distance = ((grid_x - x) / wide) ** 2 + ((grid_y - y) / tall) ** 2
        haze += np.exp(-0.5 * distance ** 1.3) * np.clip(ragged, 0, None)
    return rng.uniform(0.02, 0.28) * np.clip(haze, 0, 1.3) * _blur(lungs, 2)


def _vessels(view, rng):
    """Branching lines that leave the middle of the chest and fade outwards."""
    canvas = Image.new("L", (SIZE, SIZE))
    pen = ImageDraw.Draw(canvas)
    for side in (-1, 1):
        for _ in range(rng.integers(9, 15)):
            point = np.array([side * 0.2, rng.uniform(-0.2, 0.12)])
            heading = rng.uniform(-1.2, 1.2)
            for step in range(7):
                heading += rng.normal(0, 0.22)
                after = point + 0.1 * np.array([side * np.cos(heading), np.sin(heading)])
                pen.line([tuple(p) for p in view([point, after])], fill=230 - 28 * step, width=max(1, 4 - step // 2))
                point = after
    return rng.uniform(0.10, 0.22) * _soften(canvas, 1.3)


def _soft_tissue(view, rng):
    """Wide smooth shadows over the lungs, each side its own strength. Harmless, and drawn for both classes."""
    shadow = np.zeros((SIZE, SIZE), np.float32)
    for side in (-1, 1):
        place = _ring(side * rng.uniform(0.4, 0.6), rng.uniform(0.0, 0.4), rng.uniform(0.25, 0.45), rng.uniform(0.2, 0.4))
        shadow += rng.uniform(0, 0.13) * _blur(_shape(view, place), 9)
    return shadow


def _ribs(view, rng):
    ribs = Image.new("L", (SIZE, SIZE))
    drop = rng.uniform(0.22, 0.34)
    for number in range(9):
        top = -0.86 + number * 0.185
        reach = min(0.93, 0.62 + number * 0.09)
        along = np.linspace(0.1, reach, 14)
        bend = top - 0.05 * np.sin(along / reach * np.pi) + drop * (along / reach) ** 2.4
        for side in (-1, 1):
            ribs = ImageChops.lighter(ribs, _tube(view, np.stack([side * along, bend], 1), 11))
    collar = Image.new("L", (SIZE, SIZE))
    for side in (-1, 1):
        bone = [(side * 0.09, -0.7), (side * 0.4, -0.8), (side * 0.86, -0.88)]
        collar = ImageChops.lighter(collar, _tube(view, bone, 13))
    return rng.uniform(0.07, 0.13) * _soften(ribs, 1) + 0.13 * _soften(collar, 1)


def _tube(view, points, width):
    """A bone seen from the side: a filled line with brighter edges."""
    canvas = Image.new("L", (SIZE, SIZE))
    pen = ImageDraw.Draw(canvas)
    line = [tuple(point) for point in view(points)]
    pen.line(line, fill=235, width=width, joint="curve")
    pen.line(line, fill=150, width=width - 5, joint="curve")
    return canvas


def _ring(x, y, width, height):
    turn = np.linspace(0, 2 * np.pi, 24, endpoint=False)
    return np.stack([x + width * np.cos(turn), y + height * np.sin(turn)], axis=1)


def _shape(view, points, smooth=3):
    """Fill a closed outline, rounding its corners first. Returns values from 0 to 1."""
    points = np.asarray(points, float)
    for _ in range(smooth):
        after = np.roll(points, -1, axis=0)
        points = np.stack([0.75 * points + 0.25 * after, 0.25 * points + 0.75 * after], axis=1).reshape(-1, 2)
    canvas = Image.new("L", (SIZE * 2, SIZE * 2))
    ImageDraw.Draw(canvas).polygon([tuple(p) for p in view(points) * 2], fill=255)
    return np.asarray(canvas.resize((SIZE, SIZE), Image.Resampling.BOX), np.float32) / 255


def _blur(values, radius):
    return _soften(Image.fromarray((np.clip(values, 0, 1) * 255).astype(np.uint8)), radius)


def _soften(image, radius):
    return np.asarray(image.filter(ImageFilter.GaussianBlur(radius)), np.float32) / 255


def _cloud(rng, cells):
    """Smooth random texture from about -1 to 1. More cells, finer grain."""
    coarse = Image.fromarray(rng.uniform(-1, 1, (cells, cells)).astype(np.float32))
    return np.asarray(coarse.resize((SIZE, SIZE), Image.Resampling.BICUBIC))


def _expose(picture, rng):
    """Things that vary between machines and rooms, and say nothing about the lungs."""
    picture = picture * (1 + rng.uniform(0.02, 0.14) * _cloud(rng, 3))
    picture = np.clip(picture * rng.uniform(0.85, 1.2) + rng.uniform(-0.03, 0.06), 0, 1)
    picture = _blur(picture ** rng.uniform(0.8, 1.35), rng.uniform(0.3, 1.1))
    picture = picture + rng.normal(0, rng.uniform(0.008, 0.045), picture.shape)
    image = Image.fromarray((np.clip(picture, 0, 1) * 255).astype(np.uint8))
    if rng.random() < 0.6:
        corner = (rng.choice([14, SIZE - 34]), 12)
        ImageDraw.Draw(image).text(corner, str(rng.choice(["L", "R"])), fill=235, font=ImageFont.load_default(24))
    return image
