"""Reads one picture with the trained network."""
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F
from PIL import Image

from . import model as chest
from .familiar import Familiar
from .images import to_square
from .phantoms import CLASSES

HEATMAP_SIDE = 48


class ChestReader:
    def __init__(self, folder: Path):
        self.model = chest.load(folder)
        self.familiar = Familiar.load(folder / "familiar.safetensors")

    def read(self, image: Image.Image) -> dict:
        picture = to_square(image, chest.SIZE)
        with torch.no_grad():
            maps = self.model.features(chest.to_input(picture[None]))
            chance = float(self.model.from_maps(maps).sigmoid()[0])
        # A heatmap is scaled to its own hottest spot, so even a clear lung would glow somewhere.
        # Fading it by the chance of patches keeps a confident "clear" looking clear.
        heat = _enlarge(chest.grad_cam(self.model, maps)) * chance
        return {
            "result": CLASSES[chance >= 0.5],
            "chances": {"clear": round(1 - chance, 4), "patches": round(chance, 4)},
            "heatmap": np.round(heat.numpy(), 3).tolist(),
            "familiar": self.familiar(picture),
        }


def _enlarge(cam: torch.Tensor) -> torch.Tensor:
    size = (HEATMAP_SIDE, HEATMAP_SIDE)
    return F.interpolate(cam[None, None], size, mode="bicubic", align_corners=False)[0, 0].clamp(0, 1)
