"""Turns the trained X-ray networks into ONNX files a web page can run, with drawings to go with them.

Run from this folder, after installing requirements.txt:
    python export_xray.py
Everything lands in out/xray. It also checks that the converted networks give the same answers.
"""
import io
import json
import sys
from pathlib import Path

import numpy as np
import onnx
import onnxruntime
import torch
import torch.nn.functional as F
from onnx import TensorProto, helper, numpy_helper
from torch import nn

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path[:0] = [str(ROOT / "knee-xray"), str(ROOT / "chest-xray")]
from chest_xray import model as chest, phantoms as chests, predict as chest_predict  # noqa: E402
from knee_xray import models as knee, phantoms as knees, predict as knee_predict  # noqa: E402

DRAWINGS = 120


def heat(maps, weights):
    """Grad-CAM for a network that ends in an average and one linear layer.

    There the gradient is the same everywhere in a map and equals the layer's weight (divided by the
    map's area, which the scaling removes), so no backward pass is needed. One heatmap per output.
    """
    cams = F.relu(torch.einsum("kc,chw->khw", weights, maps[0]))
    cams = cams / cams.amax(dim=(1, 2), keepdim=True).clamp_min(1e-12)
    return F.interpolate(cams[None], (48, 48), mode="bicubic", align_corners=False)[0].clamp(0, 1)


def even(x):
    x = x / 255
    x = x - x.mean(dim=(2, 3), keepdim=True)
    return x / (x.pow(2).sum(dim=(2, 3), keepdim=True) / (x.shape[2] * x.shape[3] - 1)).sqrt().clamp_min(0.02)


class Knee(nn.Module):
    def __init__(self, nets):
        super().__init__()
        self.nets = nn.ModuleList(nets)

    def forward(self, picture):
        x = even(picture).expand(-1, 3, -1, -1)
        chances, heats = [], []
        for net in self.nets:
            maps = knee.feature_maps(net, x)
            last = net.classifier if isinstance(net.classifier, nn.Linear) else net.classifier[-1]
            chances.append(knee.from_maps(net, maps).softmax(1)[0])
            heats.append(heat(maps, last.weight))
        return torch.stack(chances), torch.stack(heats).mean(0)


class Chest(nn.Module):
    def __init__(self, net):
        super().__init__()
        self.net = net

    def forward(self, picture):
        maps = self.net.features(even(picture))
        return self.net.from_maps(maps).sigmoid(), heat(maps, self.net.score.weight)


def halve(path):
    """Store weights in half precision, as the original files do, and widen them when loading."""
    model = onnx.load(path)
    casts = []
    for tensor in model.graph.initializer:
        if tensor.data_type != TensorProto.FLOAT or np.prod(tensor.dims) < 64:
            continue
        name = tensor.name
        small = numpy_helper.from_array(numpy_helper.to_array(tensor).astype(np.float16), f"{name}_half")
        tensor.CopyFrom(small)
        casts.append(helper.make_node("Cast", [f"{name}_half"], [name], to=TensorProto.FLOAT))
    nodes = list(model.graph.node)
    del model.graph.node[:]
    model.graph.node.extend(casts + nodes)
    onnx.checker.check_model(model)
    onnx.save(model, path)


def export(name, module, size, reader, draw, label, answers):
    out = HERE / "out" / "xray" / name
    (out / "drawings").mkdir(parents=True, exist_ok=True)
    file = str(out / "model.onnx")
    module.eval()
    with torch.no_grad():
        torch.onnx.export(module, (torch.zeros(1, 1, size, size),), file, input_names=["picture"],
                          output_names=["chances", "heat"], opset_version=17, dynamo=False)
    halve(file)

    familiar = reader.familiar
    numbers = np.concatenate([familiar.mean.ravel(), familiar.patterns.ravel()]).astype("<f4")
    (out / "familiar.bin").write_bytes(numbers.tobytes())
    session = onnxruntime.InferenceSession(file)
    labels, expected, worst = [], [], 0.0
    for number in range(DRAWINGS):
        image, drawn_as = draw("app", number)
        png = io.BytesIO()
        image.save(png, "PNG", optimize=True)
        (out / "drawings" / f"{number}.png").write_bytes(png.getvalue())
        labels.append(label(drawn_as))
        right = reader.read(image)
        picture = reader_square(image, size)
        chances, heats = session.run(None, {"picture": picture[None, None].astype(np.float32)})
        mine, theirs = answers(chances, heats, right)
        worst = max(worst, float(np.abs(mine - theirs).max()))
        if number < 20:
            expected.append(right)
    assert worst < 0.01, f"{name}: the converted network differs by {worst}"
    (out / "about.json").write_text(json.dumps({"size": size, "limit": familiar.limit, "drawnAs": labels}))
    (out / "expected.json").write_text(json.dumps(expected))
    print(f"{name}: largest difference {worst:.4f}, model {Path(file).stat().st_size / 1e6:.1f} MB")


def reader_square(image, size):
    from knee_xray.images import to_square
    return to_square(image, size)


def knee_answers(chances, heats, right):
    theirs = [m["chances"] for m in right["models"]]
    return (np.concatenate([chances.ravel(), heats[right["grade"]].ravel()]),
            np.concatenate([np.ravel(theirs), np.ravel(right["heatmap"])]))


def chest_answers(chances, heats, right):
    return (np.concatenate([chances, (heats[0] * chances[0]).ravel()]),
            np.concatenate([[right["chances"]["patches"]], np.ravel(right["heatmap"])]))


if __name__ == "__main__":
    which = sys.argv[1:] or ["knee", "chest"]
    if "chest" in which:
        reader = chest_predict.ChestReader(ROOT / "chest-xray" / "models")
        export("chest-xray", Chest(reader.model), chest.SIZE, reader, chests.phantom,
               lambda label: chests.CLASSES[label], chest_answers)
    if "knee" in which:
        reader = knee_predict.KneeReader(ROOT / "knee-xray" / "models")
        export("knee-xray", Knee(list(reader.models.values())), knee.SIZE, reader, knees.phantom,
               int, knee_answers)
