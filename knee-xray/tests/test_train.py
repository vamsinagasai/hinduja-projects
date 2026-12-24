import json
import sys

from knee_xray import models, train
from knee_xray.predict import KneeReader
from knee_xray.phantoms import phantom


def test_training_on_a_folder_writes_everything_the_app_needs(tmp_path, monkeypatch):
    monkeypatch.setattr(models, "SIZE", 64)
    for index in range(100):
        image, grade = phantom("app", index)
        (tmp_path / "set" / str(grade)).mkdir(parents=True, exist_ok=True)
        image.save(tmp_path / "set" / str(grade) / f"p{index}_left.png")
    out = tmp_path / "models"
    monkeypatch.setattr(sys, "argv", ["train", "--data", str(tmp_path / "set"), "--out", str(out), "--epochs", "1"])
    train.main()

    report = json.loads((out / "metrics.json").read_text())
    assert report["trained_on"] == "folder"
    assert report["pictures"] == {"train": 70, "val": 15, "test": 15}
    assert KneeReader(out).read(phantom("app", 0)[0])["grade"] in range(5)
