"""A small convolutional network written from scratch, its weight file and the heatmap."""
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F
from safetensors.torch import load_file, save_file
from torch import nn

SIZE = 160
WEIGHTS = "chest-net.safetensors"


class ChestNet(nn.Module):
    """Four blocks that look for bigger and bigger shapes, then one score for "patches".

    Averaging each feature map before the last layer keeps the network small (no large dense
    layers) and lets the heatmap point back at places in the picture.
    """

    def __init__(self, widths=(24, 48, 96, 160)):
        super().__init__()
        blocks, before = [], 1
        for width in widths:
            blocks += [*_conv(before, width), *_conv(width, width), nn.MaxPool2d(2)]
            before = width
        self.features = nn.Sequential(*blocks)
        self.dropout = nn.Dropout(0.3)
        self.score = nn.Linear(before, 1)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.from_maps(self.features(x))

    def from_maps(self, maps: torch.Tensor) -> torch.Tensor:
        return self.score(self.dropout(maps.mean(dim=(2, 3))))[:, 0]


def _conv(before, after):
    return nn.Conv2d(before, after, 3, padding=1, bias=False), nn.BatchNorm2d(after), nn.ReLU(inplace=True)


def to_input(pixels: np.ndarray, device="cpu") -> torch.Tensor:
    """Grey 8 bit pictures to network input. Evening out each picture hides exposure differences."""
    x = torch.from_numpy(np.ascontiguousarray(pixels)).to(device).float()[:, None] / 255
    x = x - x.mean(dim=(2, 3), keepdim=True)
    return x / x.std(dim=(2, 3), keepdim=True).clamp_min(0.02)


def save(model: nn.Module, folder: Path) -> None:
    """Half precision halves the file and does not change the answers in practice."""
    state = {k: (v.half() if v.is_floating_point() else v).cpu().contiguous() for k, v in model.state_dict().items()}
    save_file(state, folder / WEIGHTS)


def load(folder: Path) -> ChestNet:
    """Safetensors files hold only numbers, so loading one cannot run code the way a pickle can."""
    model = ChestNet()
    state = load_file(folder / WEIGHTS)
    model.load_state_dict({k: v.float() if v.is_floating_point() else v for k, v in state.items()})
    return model.eval()


def grad_cam(model: ChestNet, maps: torch.Tensor) -> torch.Tensor:
    """Where in the picture did the evidence for "patches" come from? Values from 0 to 1.

    Only the last step is run again with gradients, so this costs almost nothing.
    """
    with torch.enable_grad():
        maps = maps.detach().requires_grad_()
        gradient, = torch.autograd.grad(model.from_maps(maps)[0], maps)
    cam = F.relu((maps * gradient.mean(dim=(2, 3), keepdim=True)).sum(dim=1)).detach()[0]
    return cam / cam.max().clamp_min(1e-6)
