import numpy as np
import pytest
import torch

from knee_xray import models
from knee_xray.app import reader
from knee_xray.familiar import Familiar
from knee_xray.images import to_square
from knee_xray.phantoms import phantom
from PIL import Image


@pytest.fixture(scope="module")
def readings():
    return [(reader.read(image), grade) for image, grade in (phantom("app", index) for index in range(20))]


@pytest.mark.parametrize("name", models.BUILDERS)
def test_shapes_and_heatmap_range(name):
    model = models.build(name).eval()
    x = models.to_input(np.random.default_rng(0).integers(0, 255, (1, models.SIZE, models.SIZE), np.uint8))
    assert x.shape == (1, 3, models.SIZE, models.SIZE)
    maps = models.feature_maps(model, x)
    assert torch.allclose(models.from_maps(model, maps), model(x), atol=1e-4), "the split pass equals the whole one"
    cam = models.grad_cam(model, maps, 2)
    assert cam.shape == maps.shape[2:] and 0 <= cam.min() and cam.max() <= 1


def test_saving_and_loading_keeps_the_answers(tmp_path):
    name = "EfficientNet-B0"
    model = models.build(name).eval()
    models.save(model, models.weight_file(tmp_path, name))
    x = models.to_input(np.random.default_rng(1).integers(0, 255, (2, 64, 64), np.uint8))
    assert torch.allclose(models.load(name, tmp_path)(x), model(x), atol=0.05)


def test_exposure_does_not_change_the_input():
    dark = np.random.default_rng(2).integers(20, 90, (1, 32, 32), np.uint8)
    assert torch.allclose(models.to_input(dark), models.to_input(dark * 2 + 30), atol=1e-4)


def test_chances_add_up_and_the_average_is_the_average(readings):
    for reading, _ in readings:
        rows = np.array([model["chances"] for model in reading["models"]])
        assert rows.shape == (2, models.GRADES)
        assert np.allclose(rows.sum(1), 1, atol=1e-3)
        assert np.allclose(rows.mean(0), reading["chances"], atol=1e-3)
        assert reading["grade"] == int(np.argmax(reading["chances"]))


def test_shipped_weights_can_grade_drawings(readings):
    """Would fail if the weights and the picture preparation ever drifted apart."""
    assert sum(abs(reading["grade"] - grade) <= 1 for reading, grade in readings) >= 18
    assert sum(reading["grade"] == grade for reading, grade in readings) >= 12


def test_reading_twice_gives_the_same_answer():
    image, _ = phantom("app", 3)
    assert reader.read(image) == reader.read(image)


def test_unlike_pictures_are_flagged(readings):
    assert sum(reading["familiar"] for reading, _ in readings) >= 18
    noise = np.random.default_rng(3).integers(0, 255, (200, 200), np.uint8)
    slope = np.tile(np.linspace(0, 255, 200).astype(np.uint8), (200, 1))
    for strange in (noise, slope, np.zeros((200, 200), np.uint8)):
        assert not reader.familiar(to_square(Image.fromarray(strange), models.SIZE))


def test_familiar_survives_saving(tmp_path):
    pictures = np.random.default_rng(4).integers(0, 255, (40, 48, 48), np.uint8)
    check = Familiar.fit(pictures[:30], pictures[30:])
    check.save(tmp_path / "check.safetensors")
    again = Familiar.load(tmp_path / "check.safetensors")
    assert again.limit == check.limit and np.isclose(again.error(pictures[0]), check.error(pictures[0]), atol=1e-4)
