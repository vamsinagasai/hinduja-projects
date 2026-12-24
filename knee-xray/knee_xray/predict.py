"""Reads one picture with both networks and averages what they say."""
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F
from PIL import Image

from . import models
from .familiar import Familiar
from .images import to_square

HEATMAP_SIDE = 48


class KneeReader:
    def __init__(self, folder: Path):
        self.models = {name: models.load(name, folder) for name in models.BUILDERS}
        self.familiar = Familiar.load(folder / "familiar.safetensors")

    def read(self, image: Image.Image) -> dict:
        picture = to_square(image, models.SIZE)
        x = models.to_input(picture[None])
        with torch.no_grad():
            maps = {name: models.feature_maps(model, x) for name, model in self.models.items()}
            chances = {name: models.from_maps(model, maps[name]).softmax(1)[0] for name, model in self.models.items()}
        average = torch.stack(list(chances.values())).mean(0)
        grade = int(average.argmax())
        heat = torch.stack([_enlarge(models.grad_cam(model, maps[name], grade)) for name, model in self.models.items()])
        return {
            "grade": grade,
            "chances": _rounded(average),
            "models": [{"name": name, "grade": int(c.argmax()), "chances": _rounded(c)} for name, c in chances.items()],
            "heatmap": np.round(heat.mean(0).numpy(), 3).tolist(),
            "familiar": self.familiar(picture),
        }


def _enlarge(cam: torch.Tensor) -> torch.Tensor:
    size = (HEATMAP_SIDE, HEATMAP_SIDE)
    return F.interpolate(cam[None, None], size, mode="bicubic", align_corners=False)[0, 0].clamp(0, 1)


def _rounded(chances: torch.Tensor) -> list[float]:
    return [round(float(c), 4) for c in chances]
