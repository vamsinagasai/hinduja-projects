"""Train both networks, then score them once on pictures they have never seen.

  python -m knee_xray.train                      drawn knees (remakes the files in models/)
  python -m knee_xray.train --data path/to/set   your own X-rays, in folders named 0 to 4
"""
import argparse
import json
import random
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F

from . import models
from .data import Pictures, load_folder, load_phantoms
from .familiar import Familiar

MODELS = Path(__file__).resolve().parent.parent / "models"


def main() -> None:
    args = parse_args()
    seed_everything(args.seed)
    device = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"
    if args.data:
        grades = [str(grade) for grade in range(models.GRADES)]
        sets = load_folder(args.data, grades, models.SIZE, args.patient_pattern, args.seed)
    else:
        counts = {"train": args.count, "val": args.count // 5, "test": args.count // 4}
        sets = {split: load_phantoms(split, count, models.SIZE) for split, count in counts.items()}

    args.out.mkdir(parents=True, exist_ok=True)
    for name in models.BUILDERS:
        seed_everything(args.seed)
        fit(name, sets, args, device)

    familiar = Familiar.fit(sets["train"].pixels, sets["val"].pixels)
    familiar.save(args.out / "familiar.safetensors")
    report = {
        "trained_on": "folder" if args.data else "drawings",
        "pictures": {split: len(pictures.labels) for split, pictures in sets.items()},
        "epochs": args.epochs,
        "seed": args.seed,
        **evaluate(sets["test"], args.out, device),
        "test_pictures_flagged_unfamiliar": sum(not familiar(p) for p in sets["test"].pixels),
    }
    (args.out / "metrics.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report["average"], indent=2))


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--data", type=Path, help="folder with one subfolder of pictures per grade")
    parser.add_argument("--patient-pattern", default=r"^([^_]+)",
                        help="regular expression whose first group is the patient in a file name (default: up to the first _)")
    parser.add_argument("--out", type=Path, default=MODELS)
    parser.add_argument("--count", type=int, default=4000, help="how many training knees to draw")
    parser.add_argument("--epochs", type=int, default=8)
    parser.add_argument("--batch", type=int, default=32)
    parser.add_argument("--seed", type=int, default=7)
    return parser.parse_args()


def seed_everything(seed: int) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


def fit(name: str, sets: dict[str, Pictures], args, device: str) -> None:
    """Train one network and keep the epoch that did best on the validation set."""
    model = models.build(name).to(device)
    steps = -(-len(sets["train"].labels) // args.batch)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3, weight_decay=0.02)
    schedule = torch.optim.lr_scheduler.OneCycleLR(optimizer, 2e-3, total_steps=steps * args.epochs)
    order = np.random.default_rng(args.seed)
    best = float("inf")
    for epoch in range(1, args.epochs + 1):
        started = time.time()
        model.train()
        for batch in np.array_split(order.permutation(len(sets["train"].labels)), steps):
            x = jitter(models.to_input(sets["train"].pixels[batch], device))
            target = torch.from_numpy(sets["train"].labels[batch]).to(device)
            loss = F.cross_entropy(model(x), target, label_smoothing=0.05)
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
            schedule.step()
        chances = predict(model, sets["val"].pixels, device)
        val_loss = -np.log(chances[np.arange(len(chances)), sets["val"].labels] + 1e-9).mean()
        accuracy = (chances.argmax(1) == sets["val"].labels).mean()
        print(f"{name} epoch {epoch}: validation loss {val_loss:.3f}, accuracy {accuracy:.3f}, "
              f"{time.time() - started:.0f}s", flush=True)
        if val_loss < best:
            best = val_loss
            models.save(model, models.weight_file(args.out, name))


def jitter(x: torch.Tensor) -> torch.Tensor:
    """Mirror, turn, zoom and shift each picture a little. A mirrored left knee is a right knee."""
    count = len(x)
    turn = (torch.rand(count) - 0.5) * 0.2
    zoom = 1 + (torch.rand(count) - 0.5) * 0.16
    mirror = torch.randint(0, 2, (count,)) * 2 - 1
    move = (torch.rand(count, 2) - 0.5) * 0.12
    grid = torch.stack([
        torch.stack([mirror * zoom * turn.cos(), -zoom * turn.sin(), move[:, 0]], 1),
        torch.stack([mirror * zoom * turn.sin(), zoom * turn.cos(), move[:, 1]], 1),
    ], 1)
    return F.grid_sample(x, F.affine_grid(grid, x.shape, align_corners=False).to(x.device),
                         padding_mode="border", align_corners=False)


@torch.inference_mode()
def predict(model, pixels: np.ndarray, device: str) -> np.ndarray:
    model.eval()
    return np.concatenate([
        model(models.to_input(pixels[start:start + 64], device)).softmax(1).cpu().numpy()
        for start in range(0, len(pixels), 64)
    ])


def evaluate(test: Pictures, folder: Path, device: str) -> dict:
    """Score the saved files, not the networks in memory, so the numbers describe what is shipped."""
    chances = {name: predict(models.load(name, folder).to(device), test.pixels, device) for name in models.BUILDERS}
    average = np.mean(list(chances.values()), axis=0)
    return {"average": score(average, test.labels),
            "models": {name: score(values, test.labels) for name, values in chances.items()}}


def score(chances: np.ndarray, labels: np.ndarray) -> dict:
    guesses = chances.argmax(1)
    matrix = np.zeros((models.GRADES, models.GRADES), int)
    np.add.at(matrix, (labels, guesses), 1)
    return {
        "accuracy": round(float((guesses == labels).mean()), 4),
        "within_one_grade": round(float((abs(guesses - labels) <= 1).mean()), 4),
        "confusion_matrix": matrix.tolist(),  # rows: true grade, columns: guess
    }


if __name__ == "__main__":
    main()
