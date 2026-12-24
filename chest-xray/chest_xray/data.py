"""Loads drawn chests, or a folder of real X-rays, as train, validation and test sets."""
import hashlib
import re
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from pathlib import Path
from typing import NamedTuple

import numpy as np

from .images import read_image, to_square
from .phantoms import phantom

PICTURE_TYPES = {".png", ".jpg", ".jpeg", ".webp"}
SHARES = {"train": 0.70, "val": 0.15, "test": 0.15}


class Pictures(NamedTuple):
    pixels: np.ndarray  # count x size x size, 8 bit grey
    labels: np.ndarray


def load_phantoms(split: str, count: int, size: int) -> Pictures:
    with ProcessPoolExecutor() as pool:
        rows = list(pool.map(partial(_draw, split, size), range(count), chunksize=32))
    return _stack(rows)


def _draw(split, size, index):
    image, label = phantom(split, index)
    return to_square(image, size), label


def load_folder(folder: Path, classes: list[str], size: int, patient_pattern: str, seed: int) -> dict[str, Pictures]:
    """Read folder/<class>/<picture> and split it by patient, never by picture."""
    files = {name: sorted(p for p in (folder / name).glob("*") if p.suffix.lower() in PICTURE_TYPES) for name in classes}
    missing = [name for name, found in files.items() if not found]
    if missing:
        raise SystemExit(f"No pictures found for: {', '.join(missing)}. Expected {folder}/<class>/<picture>.")

    rows, patients, seen = [], [], {}
    for label, name in enumerate(classes):
        for path in files[name]:
            data = path.read_bytes()
            digest = hashlib.sha256(data).digest()
            if digest in seen:
                if seen[digest] != label:
                    raise SystemExit(f"{path} is a copy of a picture in another class folder.")
                continue
            seen[digest] = label
            rows.append((to_square(read_image(data), size), label))
            patients.append(patient_of(path.stem, patient_pattern))

    groups = split_patients(patients, [label for _, label in rows], seed)
    print(f"{len(rows)} pictures from {len(set(patients))} patients. Check that the patient count looks right.")
    sets = {}
    for split, members in groups.items():
        chosen = [row for row, patient in zip(rows, patients) if patient in members]
        if len({label for _, label in chosen}) < len(classes):
            raise SystemExit(f"The {split} set would miss a class. Add more patients to each class.")
        sets[split] = _stack(chosen)
    return sets


def patient_of(stem: str, pattern: str) -> str:
    match = re.search(pattern, stem)
    if not match:
        raise SystemExit(f"--patient-pattern does not match the file name {stem!r}.")
    return match.group(1)


def split_patients(patients: list[str], labels: list[int], seed: int) -> dict[str, set[str]]:
    """Share out whole patients, class by class so that small classes reach every set."""
    highest = {}
    for patient, label in zip(patients, labels):
        highest[patient] = max(label, highest.get(patient, label))
    rng = np.random.default_rng(seed)
    groups = {split: set() for split in SHARES}
    for wanted in sorted(set(highest.values())):
        names = rng.permutation(sorted(patient for patient, label in highest.items() if label == wanted)).tolist()
        first = round(len(names) * SHARES["train"])
        second = first + round(len(names) * SHARES["val"])
        for split, members in zip(SHARES, (names[:first], names[first:second], names[second:])):
            groups[split].update(members)
    return groups


def _stack(rows):
    pixels, labels = zip(*rows)
    return Pictures(np.stack(pixels), np.array(labels, np.int64))
