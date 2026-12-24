# Knee X-ray

Two neural networks grade the wear in a knee X-ray from 0 to 4 and show where they looked.

**[Open the knee app in your browser](https://hinduja-kanakala.netlify.app/knee-xray/)**, nothing to install. [How that works](../browser).

![The app grading a drawn knee X-ray](../docs/images/knee-xray-app.png)

> **Demo model, not for medical use.** It was trained only on pictures drawn by a computer. Its answers on real X-rays are meaningless until it is retrained on real data.

## What you can do

- Pick one of ten drawn X-rays, draw a new one, or drop in a picture of your own.
- See the grade, what each network thinks on its own, and their average.
- Fade in a heatmap of the places that led to the answer.
- Check the answer: every drawing knows the grade it was drawn as.

## Run it

From the repo root, with [uv](https://docs.astral.sh/uv/):

```sh
cd knee-xray
uv run --with-requirements requirements.txt uvicorn knee_xray.app:app --port 8803
```

Or with plain Python 3.11 or newer:

```sh
cd knee-xray
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
uvicorn knee_xray.app:app --port 8803
```

Open http://127.0.0.1:8803. The trained weights are in `models/`, so there is nothing to download or train first. PyTorch itself is a large install.

## How it works

```mermaid
flowchart LR
  A[phantoms.py draws knees] --> B[train.py]
  B --> C[EfficientNet-B0]
  B --> D[DenseNet-121]
  E[Your picture] --> C & D
  C & D --> F[Average of the two] --> G[Grade]
  C & D --> H[Grad-CAM heatmap]
```

The grades follow the Kellgren-Lawrence idea. As the grade rises, the drawn joint gap narrows, bone spurs grow and the bone under the joint gets brighter. Position, tilt, size, exposure, noise and side also vary, but say nothing about the grade.

## Results on drawings

Measured by `python -m knee_xray.train` on 1,000 held-out drawings, scored once after training on 4,000 others. These numbers are for drawings only. The drawings were made harder by hand after early runs scored too easily, so the scores say nothing about real patients.

| | Exactly right | Right or one grade off |
|---|---|---|
| EfficientNet-B0 | 88.3% | 100.0% |
| DenseNet-121 | 97.5% | 100.0% |
| Average of the two | 96.0% | 100.0% |

Averaging did not win here: DenseNet-121 alone scored higher than the pair. The average is kept because it is the idea this project is about, and the app shows both opinions so you can judge.

The full record, with the confusion matrix, is in [`models/metrics.json`](models/metrics.json).

**About the paper.** Hinduja co-authored a related IEEE paper, [Prediction of Knee Osteoarthritis Severity from X-Ray Images Using Ensemble Learning](https://ieeexplore.ieee.org/document/10511177), which reports 94.76% accuracy on real X-rays. This project is a new implementation of the idea. It uses different data and does not reproduce that figure.

## Decisions worth knowing

- **Neighbouring grades overlap on purpose.** With clean gaps between grades the task would only show that a network can copy a rule. The overlap means no model can score 100% here.
- **The picture is sent as the raw request body, not as a form.** Form uploads are spooled to a temporary file once they grow. A raw body stays in memory, so "nothing is saved" is true, and the size limit stops the upload as it streams.
- **Weights are half precision safetensors.** Two networks fit in 22 MB, and unlike a pickle the file cannot run code when loaded. The scores above are measured on these saved files.
- **A simple check flags strange pictures.** It compares the overall layout with the training drawings, so it catches things like blank pages, noise and screenshots. It flagged 0 of the 1,000 test drawings by mistake. It can still miss a picture that is laid out like a knee, which is why the warning about your own pictures always shows.

## Train it on real X-rays

Put pictures in folders named `0` to `4`, then:

```sh
python -m knee_xray.train --data path/to/set --out models
```

Split by patient, not by picture. Two X-rays of one person look alike, and having one in training and one in the test makes the score look better than it is. The script keeps each patient in one set by reading a patient code from the file name. By default that is everything before the first `_`. For names like `9001695L.png`, add `--patient-pattern '^(\d+)'`, and check that the patient count it prints is right. Exact copies are dropped.

## Tests

```sh
cd knee-xray
uv run --with-requirements requirements-dev.txt python -m pytest
```

They cover the drawings (repeatable, never shared between sets), the patient split, damaged and oversized uploads, both networks, the shipped weights, a tiny training run and the API.

## Limits

- It has never seen a real X-ray, and drawings are far simpler than real ones.
- The networks start from random weights. On real data, pretrained weights would be a better start.
- Grad-CAM shows roughly where the evidence was, on a coarse 6 by 6 grid. It does not explain why.
- Seeds are fixed, but a GPU can still give slightly different weights on each run.
