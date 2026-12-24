"""Train the network, then score it once on pictures it has never seen.

  python -m chest_xray.train                      drawn chests (remakes the files in models/)
  python -m chest_xray.train --data path/to/set   your own X-rays, in folders "clear" and "patches"
"""
import argparse
import json
import random
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F

from . import model as chest
from .data import Pictures, load_folder, load_phantoms
from .familiar import Familiar
from .phantoms import CLASSES

MODELS = Path(__file__).resolve().parent.parent / "models"


def main() -> None:
    args = parse_args()
    random.seed(args.seed)
    np.random.seed(args.seed)
    torch.manual_seed(args.seed)
    device = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"
    if args.data:
        sets = load_folder(args.data, list(CLASSES), chest.SIZE, args.patient_pattern, args.seed)
    else:
        counts = {"train": args.count, "val": args.count // 5, "test": args.count // 4}
        sets = {split: load_phantoms(split, count, chest.SIZE) for split, count in counts.items()}

    args.out.mkdir(parents=True, exist_ok=True)
    fit(sets, args, device)

    familiar = Familiar.fit(sets["train"].pixels, sets["val"].pixels)
    familiar.save(args.out / "familiar.safetensors")
    # Score the saved file, not the network in memory, so the numbers describe what is shipped.
    chances = predict(chest.load(args.out).to(device), sets["test"].pixels, device)
    report = {
        "trained_on": "folder" if args.data else "drawings",
        "pictures": {split: len(pictures.labels) for split, pictures in sets.items()},
        "epochs": args.epochs,
        "seed": args.seed,
        "test": score(chances, sets["test"].labels),
        "test_pictures_flagged_unfamiliar": sum(not familiar(p) for p in sets["test"].pixels),
    }
    (args.out / "metrics.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report["test"], indent=2))


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--data", type=Path, help='folder with the subfolders "clear" and "patches"')
    parser.add_argument("--patient-pattern", default=r"^([^_]+)",
                        help="regular expression whose first group is the patient in a file name (default: up to the first _)")
    parser.add_argument("--out", type=Path, default=MODELS)
    parser.add_argument("--count", type=int, default=4000, help="how many training chests to draw")
    parser.add_argument("--epochs", type=int, default=10)
    parser.add_argument("--batch", type=int, default=32)
    parser.add_argument("--seed", type=int, default=7)
    return parser.parse_args()


def fit(sets: dict[str, Pictures], args, device: str) -> None:
    """Train and keep the epoch that did best on the validation set."""
    model = chest.ChestNet().to(device)
    train, val = sets["train"], sets["val"]
    steps = -(-len(train.labels) // args.batch)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3, weight_decay=0.02)
    schedule = torch.optim.lr_scheduler.OneCycleLR(optimizer, 3e-3, total_steps=steps * args.epochs)
    # Real collections are rarely half and half. This keeps the smaller class from being ignored.
    balance = torch.tensor((train.labels == 0).sum() / (train.labels == 1).sum(), dtype=torch.float32, device=device)
    order = np.random.default_rng(args.seed)
    best = float("inf")
    for epoch in range(1, args.epochs + 1):
        started = time.time()
        model.train()
        for batch in np.array_split(order.permutation(len(train.labels)), steps):
            x = jitter(chest.to_input(train.pixels[batch], device))
            target = torch.from_numpy(train.labels[batch]).to(device).float()
            loss = F.binary_cross_entropy_with_logits(model(x), target, pos_weight=balance)
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
            schedule.step()
        chances = predict(model, val.pixels, device)
        right = np.where(val.labels == 1, chances, 1 - chances)
        val_loss = -np.log(right + 1e-9).mean()
        print(f"epoch {epoch}: validation loss {val_loss:.3f}, accuracy {(right > 0.5).mean():.3f}, "
              f"{time.time() - started:.0f}s", flush=True)
        if val_loss < best:
            best = val_loss
            chest.save(model, args.out)


def jitter(x: torch.Tensor) -> torch.Tensor:
    """Turn, zoom and shift each picture a little. No mirroring: the heart belongs on one side."""
    count = len(x)
    turn = (torch.rand(count) - 0.5) * 0.14
    zoom = 1 + (torch.rand(count) - 0.5) * 0.16
    move = (torch.rand(count, 2) - 0.5) * 0.12
    grid = torch.stack([
        torch.stack([zoom * turn.cos(), -zoom * turn.sin(), move[:, 0]], 1),
        torch.stack([zoom * turn.sin(), zoom * turn.cos(), move[:, 1]], 1),
    ], 1)
    return F.grid_sample(x, F.affine_grid(grid, x.shape, align_corners=False).to(x.device),
                         padding_mode="border", align_corners=False)


@torch.inference_mode()
def predict(model, pixels: np.ndarray, device: str) -> np.ndarray:
    """The chance of patches for each picture."""
    model.eval()
    return np.concatenate([
        model(chest.to_input(pixels[start:start + 64], device)).sigmoid().cpu().numpy()
        for start in range(0, len(pixels), 64)
    ])


def score(chances: np.ndarray, labels: np.ndarray) -> dict:
    guesses = (chances >= 0.5).astype(int)
    matrix = np.zeros((2, 2), int)
    np.add.at(matrix, (labels, guesses), 1)
    return {
        "accuracy": round(float((guesses == labels).mean()), 4),
        "patches_found": round(float(matrix[1, 1] / matrix[1].sum()), 4),
        "clear_left_alone": round(float(matrix[0, 0] / matrix[0].sum()), 4),
        "confusion_matrix": matrix.tolist(),  # rows: true class, columns: guess, order as CLASSES
    }


if __name__ == "__main__":
    main()
