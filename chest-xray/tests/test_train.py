import json
import sys

from chest_xray import model as chest, train
from chest_xray.predict import ChestReader
from chest_xray.phantoms import CLASSES, phantom


def test_training_on_a_folder_writes_everything_the_app_needs(tmp_path, monkeypatch):
    monkeypatch.setattr(chest, "SIZE", 64)
    for index in range(60):
        image, label = phantom("app", index)
        (tmp_path / "set" / CLASSES[label]).mkdir(parents=True, exist_ok=True)
        image.save(tmp_path / "set" / CLASSES[label] / f"p{index}_left.png")
    out = tmp_path / "models"
    monkeypatch.setattr(sys, "argv", ["train", "--data", str(tmp_path / "set"), "--out", str(out), "--epochs", "1"])
    train.main()

    report = json.loads((out / "metrics.json").read_text())
    assert report["trained_on"] == "folder"
    assert report["pictures"] == {"train": 42, "val": 8, "test": 10}
    assert ChestReader(out).read(phantom("app", 0)[0])["result"] in CLASSES
