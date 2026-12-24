"""The two networks, their weight files and the heatmap."""
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F
from safetensors.torch import load_file, save_file
from torch import nn
from torchvision.models import densenet121, efficientnet_b0

GRADES = 5
SIZE = 192
BUILDERS = {"EfficientNet-B0": efficientnet_b0, "DenseNet-121": densenet121}


def build(name: str) -> nn.Module:
    return BUILDERS[name](weights=None, num_classes=GRADES)


def weight_file(folder: Path, name: str) -> Path:
    return folder / f"{name.lower()}.safetensors"


def to_input(pixels: np.ndarray, device="cpu") -> torch.Tensor:
    """Grey 8 bit pictures to network input. Evening out each picture hides exposure differences."""
    x = torch.from_numpy(np.ascontiguousarray(pixels)).to(device).float()[:, None] / 255
    x = x - x.mean(dim=(2, 3), keepdim=True)
    x = x / x.std(dim=(2, 3), keepdim=True).clamp_min(0.02)
    return x.expand(-1, 3, -1, -1)


def save(model: nn.Module, path: Path) -> None:
    """Half precision halves the file and does not change the answers in practice."""
    state = {k: (v.half() if v.is_floating_point() else v).cpu().contiguous() for k, v in model.state_dict().items()}
    save_file(state, path)


def load(name: str, folder: Path) -> nn.Module:
    """Safetensors files hold only numbers, so loading one cannot run code the way a pickle can."""
    model = build(name)
    state = load_file(weight_file(folder, name))
    model.load_state_dict({k: v.float() if v.is_floating_point() else v for k, v in state.items()})
    return model.eval()


def feature_maps(model: nn.Module, x: torch.Tensor) -> torch.Tensor:
    """The last layer that still knows where things are."""
    maps = model.features(x)
    return F.relu(maps) if hasattr(model.features, "denseblock4") else maps


def from_maps(model: nn.Module, maps: torch.Tensor) -> torch.Tensor:
    """Finish the forward pass from the feature maps."""
    return model.classifier(maps.mean(dim=(2, 3)))


def grad_cam(model: nn.Module, maps: torch.Tensor, grade: int) -> torch.Tensor:
    """Where in the picture did the evidence for this grade come from? Values from 0 to 1.

    Only the last step is run again with gradients, so this costs almost nothing.
    """
    with torch.enable_grad():
        maps = maps.detach().requires_grad_()
        gradient, = torch.autograd.grad(from_maps(model, maps)[0, grade], maps)
    cam = F.relu((maps * gradient.mean(dim=(2, 3), keepdim=True)).sum(dim=1)).detach()[0]
    return cam / cam.max().clamp_min(1e-6)
