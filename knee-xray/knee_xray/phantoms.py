"""Draws made-up knee X-rays with code, so the project needs no patient data.

Each drawing starts from a Kellgren-Lawrence style grade. As the grade goes up the joint gap
narrows, bone spurs grow at the edges and the bone under the joint gets brighter. The ranges of
neighbouring grades overlap on purpose: real grading is fuzzy, and a task with no overlap would
only prove that the network can copy a rule.
"""
from dataclasses import dataclass

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SIZE = 320
GRADES = 5
SEED = 2024
# Every split draws from its own random stream, so no drawing can appear in two of them.
SPLITS = {"train": 0, "val": 1, "test": 2, "app": 3}

# Lengths are in units of half the knee's width. One entry per grade.
GAP = (0.205, 0.172, 0.135, 0.088, 0.035)
SPUR = (0.0, 0.05, 0.11, 0.18, 0.27)
BRIGHT_BAND = (0.0, 0.03, 0.10, 0.20, 0.32)


@dataclass(frozen=True)
class View:
    """Maps knee units to pixels: size, tilt, position and left or right knee."""

    scale: float
    angle: float
    x: float
    y: float
    flip: int

    def __call__(self, points):
        points = np.asarray(points, float) * [self.flip * self.scale, self.scale]
        cos, sin = np.cos(self.angle), np.sin(self.angle)
        return points @ np.array([[cos, sin], [-sin, cos]]) + [self.x, self.y]


def phantom(split: str, index: int) -> tuple[Image.Image, int]:
    """Return drawing number `index` of a split and its grade. Same arguments, same drawing."""
    block, place = divmod(index, GRADES)
    order = np.random.default_rng([SEED, SPLITS[split], 0, block]).permutation(GRADES)
    grade = int(order[place])
    return draw_knee(grade, np.random.default_rng([SEED, SPLITS[split], 1, index])), grade


def draw_knee(grade: int, rng: np.random.Generator) -> Image.Image:
    view = View(
        scale=rng.uniform(72, 92),
        angle=np.radians(rng.normal(0, 4)),
        x=SIZE / 2 + rng.uniform(-22, 22),
        y=SIZE / 2 + rng.uniform(-24, 18),
        flip=rng.choice([-1, 1]),
    )
    gap_inner = max(0.0, rng.normal(GAP[grade], 0.02))
    gap_outer = max(0.0, rng.normal((GAP[grade] + GAP[0]) / 2, 0.024))
    spurs = np.clip(rng.normal(SPUR[grade], 0.035, 4), 0, None)

    femur = _shape(view, _femur(rng))
    tibia = _shape(view, _tibia(rng, gap_inner, gap_outer))
    for bone, tip in zip((femur, femur, tibia, tibia), _spurs(spurs, gap_inner, gap_outer)):
        np.maximum(bone, _shape(view, tip, smooth=1), out=bone)
    fibula = _shape(view, [(0.95, 0.5), (1.12, 0.42), (1.25, 0.6), (1.2, 1.0), (1.17, 3.6), (0.95, 3.6), (0.98, 1.0)])
    kneecap = _shape(view, _ring(0.04, -0.72, 0.46, 0.52))
    leg = _shape(view, _leg(rng))

    picture = 0.05 + 0.20 * _blur(leg, 4)
    picture += 0.10 * _blur(kneecap, 2)
    picture += _bone(fibula, rng) * 0.7 * (1 - 0.6 * tibia)
    picture += _bone(femur, rng) + _bone(tibia, rng)
    band = _shape(view, [(-0.98, gap_inner), (0.0, gap_inner), (0.0, gap_inner + 0.17), (-0.9, gap_inner + 0.17)])
    strength = max(0.0, rng.normal(BRIGHT_BAND[grade], 0.03))
    picture += strength * _blur(band, 4) * tibia
    return _expose(picture, rng)


def _femur(rng):
    shaft = rng.uniform(0.42, 0.52)
    side = [(shaft, -3.6), (shaft, -1.9), (shaft + 0.08, -1.3), (0.86, -0.9), (1.0, -0.52),
            (0.96, -0.12), (0.6, 0.07), (0.27, -0.02), (0.14, -0.34)]
    return _mirror(side)


def _tibia(rng, gap_inner, gap_outer):
    shaft = rng.uniform(0.4, 0.5)
    middle = (gap_inner + gap_outer) / 2

    def side(gap):
        return [(0.07, middle - 0.16), (0.2, gap + 0.02), (0.56, gap + 0.04), (1.0, gap),
                (0.98, gap + 0.3), (0.74, 0.85), (shaft + 0.06, 1.5), (shaft, 3.6)]

    inner = [(-x, y) for x, y in side(gap_inner)]
    return inner[::-1] + side(gap_outer)


def _spurs(sizes, gap_inner, gap_outer):
    """Small hooks at the four corners of the joint, growing outwards."""
    a, b, c, d = sizes
    return (
        [(-0.9, -0.36), (-0.9 - 1.3 * a, -0.14), (-0.8, -0.14 + a / 3)],
        [(0.9, -0.36), (0.9 + 1.3 * b, -0.14), (0.8, -0.14 + b / 3)],
        [(-0.84, gap_inner + 0.02), (-1.0 - c, gap_inner + 0.01 - c / 6), (-0.92, gap_inner + 0.26)],
        [(0.84, gap_outer + 0.02), (1.0 + d, gap_outer + 0.01 - d / 6), (0.92, gap_outer + 0.26)],
    )


def _leg(rng):
    width = rng.uniform(1.35, 1.75)
    return _mirror([(width * 1.05, -3.8), (width, -1.6), (width * 0.96, -0.5), (width * 0.9, 0.5),
                    (width * 0.95, 1.6), (width * 0.88, 3.8)])


def _mirror(side):
    return side + [(-x, y) for x, y in side[::-1]]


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


def _bone(mask, rng):
    """Bright rim, softer inside, with a fine grain like spongy bone."""
    rim = mask * np.clip(1.5 * (1 - _blur(mask, 6)), 0, 1)
    grain = _cloud(rng, 90) * 0.5 + _cloud(rng, 30) * 0.5
    return mask * (0.27 + 0.10 * grain) + 0.36 * rim


def _blur(values, radius):
    image = Image.fromarray((np.clip(values, 0, 1) * 255).astype(np.uint8))
    return np.asarray(image.filter(ImageFilter.GaussianBlur(radius)), np.float32) / 255


def _cloud(rng, cells):
    """Smooth random texture from about -1 to 1. More cells, finer grain."""
    coarse = Image.fromarray(rng.uniform(-1, 1, (cells, cells)).astype(np.float32))
    return np.asarray(coarse.resize((SIZE, SIZE), Image.Resampling.BICUBIC))


def _expose(picture, rng):
    """Things that vary between machines and rooms, and say nothing about the grade."""
    picture = picture * (1 + rng.uniform(0.02, 0.12) * _cloud(rng, 3))
    picture = np.clip(picture * rng.uniform(0.85, 1.2) + rng.uniform(-0.03, 0.06), 0, 1)
    picture = _blur(picture ** rng.uniform(0.8, 1.35), rng.uniform(0.3, 1.1))
    picture = picture + rng.normal(0, rng.uniform(0.008, 0.045), picture.shape)
    image = Image.fromarray((np.clip(picture, 0, 1) * 255).astype(np.uint8))
    pen = ImageDraw.Draw(image)
    if rng.random() < 0.6:
        corner = (rng.choice([18, SIZE - 42]), rng.choice([16, SIZE - 46]))
        pen.text(corner, str(rng.choice(["L", "R"])), fill=235, font=ImageFont.load_default(26))
    if rng.random() < 0.4:
        edge = int(rng.uniform(5, 18))
        pen.rectangle((0, 0, SIZE - 1, SIZE - 1), outline=4, width=edge)
    return image
