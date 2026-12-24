import numpy as np
import pytest
import torch
from PIL import Image

from chest_xray import model as chest
from chest_xray.app import reader
from chest_xray.images import to_square
from chest_xray.phantoms import CLASSES, phantom


@pytest.fixture(scope="module")
def readings():
    return [(reader.read(image), CLASSES[label]) for image, label in (phantom("app", index) for index in range(20))]


def test_shapes_and_heatmap_range():
    model = chest.ChestNet().eval()
    x = chest.to_input(np.random.default_rng(0).integers(0, 255, (3, chest.SIZE, chest.SIZE), np.uint8))
    assert x.shape == (3, 1, chest.SIZE, chest.SIZE)
    maps = model.features(x)
    assert maps.shape[2:] == (chest.SIZE // 16, chest.SIZE // 16)
    assert model(x).shape == (3,)
    cam = chest.grad_cam(model, maps[:1])
    assert cam.shape == maps.shape[2:] and 0 <= cam.min() and cam.max() <= 1


def test_saving_and_loading_keeps_the_answers(tmp_path):
    model = chest.ChestNet().eval()
    chest.save(model, tmp_path)
    x = chest.to_input(np.random.default_rng(1).integers(0, 255, (2, 64, 64), np.uint8))
    assert torch.allclose(chest.load(tmp_path)(x), model(x), atol=0.01)


def test_exposure_does_not_change_the_input():
    dark = np.random.default_rng(2).integers(20, 90, (1, 32, 32), np.uint8)
    assert torch.allclose(chest.to_input(dark), chest.to_input(dark * 2 + 30), atol=1e-4)


def test_chances_add_up_and_decide_the_result(readings):
    for reading, _ in readings:
        chances = reading["chances"]
        assert sum(chances.values()) == pytest.approx(1, abs=1e-3)
        assert reading["result"] == ("patches" if chances["patches"] >= 0.5 else "clear")


def test_shipped_weights_can_sort_drawings(readings):
    """Would fail if the weights and the picture preparation ever drifted apart."""
    assert sum(reading["result"] == drawn_as for reading, drawn_as in readings) >= 17


def test_a_surely_clear_lung_does_not_glow(readings):
    clear = [reading for reading, _ in readings if reading["chances"]["patches"] < 0.05]
    assert clear and all(np.max(reading["heatmap"]) < 0.06 for reading in clear)


def test_unlike_pictures_are_flagged(readings):
    assert sum(reading["familiar"] for reading, _ in readings) >= 18
    noise = np.random.default_rng(3).integers(0, 255, (200, 200), np.uint8)
    slope = np.tile(np.linspace(0, 255, 200).astype(np.uint8), (200, 1))
    for strange in (noise, slope, np.zeros((200, 200), np.uint8)):
        assert not reader.familiar(to_square(Image.fromarray(strange), chest.SIZE))
