import numpy as np
import pytest
from PIL import Image

from knee_xray.data import load_folder, patient_of, split_patients
from knee_xray.models import GRADES

CLASSES = [str(grade) for grade in range(GRADES)]


@pytest.fixture
def folder(tmp_path):
    """Thirty made-up patients with two pictures each."""
    rng = np.random.default_rng(0)
    for index in range(60):
        image = Image.fromarray(rng.integers(0, 255, (80, 80), np.uint8))
        target = tmp_path / CLASSES[index // 2 % len(CLASSES)]
        target.mkdir(exist_ok=True)
        image.save(target / f"p{index // 2:03}_{index % 2}.png")
    return tmp_path


def load(folder):
    return load_folder(folder, CLASSES, 64, r"^([^_]+)", seed=3)


def test_no_patient_lands_in_two_sets():
    patients = [f"p{number // 3}" for number in range(300)]
    labels = [number % 2 for number in range(300)]  # the same patient can have two different labels
    groups = split_patients(patients, labels, seed=1)
    assert sum(len(group) for group in groups.values()) == len(set.union(*groups.values())) == 100
    assert groups == split_patients(patients[::-1], labels[::-1], seed=1)


def test_folder_becomes_three_sets(folder):
    sets = load(folder)
    assert sum(len(part.labels) for part in sets.values()) == 60
    assert all(len(part.labels) % 2 == 0 for part in sets.values()), "both pictures of a patient stay together"
    assert sets["train"].pixels.shape[1:] == (64, 64)
    pictures = [p.tobytes() for part in sets.values() for p in part.pixels]
    assert len(set(pictures)) == 60


def test_copies_are_dropped_or_refused(folder):
    original = folder / CLASSES[0] / "p000_0.png"
    (folder / CLASSES[0] / "p900_0.png").write_bytes(original.read_bytes())
    assert sum(len(part.labels) for part in load(folder).values()) == 60
    (folder / CLASSES[1] / "p901_0.png").write_bytes(original.read_bytes())
    with pytest.raises(SystemExit, match="another class"):
        load(folder)


def test_an_empty_class_is_named(folder):
    for path in (folder / CLASSES[1]).iterdir():
        path.unlink()
    with pytest.raises(SystemExit, match=f"No pictures found for: {CLASSES[1]}"):
        load(folder)


def test_patient_pattern():
    assert patient_of("9001695L", r"^(\d+)") == "9001695"
    with pytest.raises(SystemExit):
        patient_of("scan", r"^(\d+)")


def test_splits_repeat_with_the_same_seed(folder):
    assert np.array_equal(load(folder)["test"].pixels, load(folder)["test"].pixels)
