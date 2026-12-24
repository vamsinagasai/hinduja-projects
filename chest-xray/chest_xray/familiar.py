"""A simple check: is this picture laid out like the ones the model was trained on?

It shrinks the picture to a thumbnail and tries to rebuild it from the main patterns found in the
training pictures (principal components). Something unlike them rebuilds badly. This catches noise,
blank pages and drawings of other body parts. It cannot prove that a picture is a good input.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image
from safetensors import safe_open
from safetensors.numpy import save_file

SIDE = 24
PATTERNS = 24


class Familiar:
    def __init__(self, mean: np.ndarray, patterns: np.ndarray, limit: float = 0.0):
        self.mean, self.patterns, self.limit = mean, patterns, limit

    @classmethod
    def fit(cls, train: np.ndarray, val: np.ndarray) -> "Familiar":
        rows = np.stack([_thumbnail(picture) for picture in train])
        mean = rows.mean(axis=0)
        patterns = np.linalg.svd(rows - mean, full_matrices=False)[2][:PATTERNS]
        check = cls(mean, patterns)
        # Allow some room past the oddest validation picture, so that good ones are rarely flagged.
        check.limit = 1.5 * max(check.error(picture) for picture in val)
        return check

    def error(self, picture: np.ndarray) -> float:
        difference = _thumbnail(picture) - self.mean
        rebuilt = self.patterns.T @ (self.patterns @ difference)
        return float(np.mean((difference - rebuilt) ** 2))

    def __call__(self, picture: np.ndarray) -> bool:
        return self.error(picture) <= self.limit

    def save(self, path: Path) -> None:
        tensors = {"mean": self.mean.astype(np.float32), "patterns": np.ascontiguousarray(self.patterns, np.float32)}
        save_file(tensors, path, metadata={"limit": json.dumps(self.limit)})

    @classmethod
    def load(cls, path: Path) -> "Familiar":
        with safe_open(path, "numpy") as file:
            return cls(file.get_tensor("mean"), file.get_tensor("patterns"), json.loads(file.metadata()["limit"]))


def _thumbnail(picture):
    small = np.asarray(Image.fromarray(picture).resize((SIDE, SIDE), Image.Resampling.BOX), np.float32).ravel()
    return (small - small.mean()) / max(float(small.std()), 1.0)
