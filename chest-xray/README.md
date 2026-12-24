# Chest X-ray

A small neural network, written from scratch, sorts chest X-rays into clear lungs or COVID-like hazy patches.

**[Open the chest app in your browser](https://hinduja-kanakala.netlify.app/chest-xray/)**, nothing to install. [How that works](../browser).

![The app finding patches in a drawn chest X-ray](../docs/images/chest-xray-app.png)

> **Demo model, not for medical use.** It was trained only on pictures drawn by a computer. Its answers on real X-rays are meaningless until it is retrained on real data. It cannot tell you if someone has COVID-19.

## What you can do

- Pick one of ten drawn X-rays, draw a new one, or drop in a picture of your own.
- See the answer, how sure the network is, and a short explanation.
- Fade in a heatmap of the places that looked hazy.
- Check the answer: every drawing knows if it was drawn with patches.

## Run it

From the repo root, with [uv](https://docs.astral.sh/uv/):

```sh
cd chest-xray
uv run --with-requirements requirements.txt uvicorn chest_xray.app:app --port 8804
```

Or with plain Python 3.11 or newer:

```sh
cd chest-xray
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
uvicorn chest_xray.app:app --port 8804
```

Open http://127.0.0.1:8804. The trained weights are in `models/`, so there is nothing to download or train first. PyTorch itself is a large install.

## How it works

`phantoms.py` draws chests with ribs, vessels, a heart and a windpipe. Half of them get one to five soft patches, mostly low and towards the outer edge. `train.py` trains the network in [`model.py`](chest_xray/model.py): four blocks of two convolutions each, an average over the picture, and one score. That is 531,033 parameters in a 1.1 MB file.

## Results on drawings

Measured by `python -m chest_xray.train` on 1,000 held-out drawings, scored once after training on 4,000 others. These numbers are for drawings only. The drawings were made harder by hand after early runs scored too easily, so the scores say nothing about real patients.

| Right overall | Patches found | Clear lungs left alone |
|---|---|---|
| 95.6% | 92.0% | 99.2% |

The full record, with the confusion matrix, is in [`models/metrics.json`](models/metrics.json).

## Decisions worth knowing

- **Both classes get the same clutter.** Exposure, vessels, noise and wide smooth shadows over the lungs vary in every drawing. Otherwise the network could win by checking which picture is brighter. Some patches are very faint, so mistakes are expected.
- **The heatmap fades with the chance of patches.** Grad-CAM is normally scaled to its own hottest spot, so even a clear lung would glow somewhere. Here a surely clear lung stays unlit.
- **The picture is sent as the raw request body, not as a form.** Form uploads are spooled to a temporary file once they grow. A raw body stays in memory, so "nothing is saved" is true, and the size limit stops the upload as it streams.
- **A simple check flags strange pictures.** It compares the overall layout with the training drawings, so it catches things like blank pages, noise and screenshots. It flagged 0 of the 1,000 test drawings by mistake. It can still miss a picture that is laid out like a chest, which is why the warning about your own pictures always shows.

## Train it on real X-rays

Put pictures in two folders named `clear` and `patches`, then:

```sh
python -m chest_xray.train --data path/to/set --out models
```

Split by patient, not by picture. Two X-rays of one person look alike, and having one in training and one in the test makes the score look better than it is. The script keeps each patient in one set by reading a patient code from the file name. By default that is everything before the first `_`. Use `--patient-pattern` for other names, and check that the patient count it prints is right. Exact copies are dropped.

Also take both classes from the same hospitals and machines. If all the patches come from one place, the network may learn the place and not the patches.

## Tests

```sh
cd chest-xray
uv run --with-requirements requirements-dev.txt python -m pytest
```

They cover the drawings (repeatable, never shared between sets), the patient split, damaged and oversized uploads, the network, the shipped weights, a tiny training run and the API.

## Limits

- It has never seen a real X-ray, and drawings are far simpler than real ones.
- Haze has many causes. Even a perfect version could not name the illness from this pattern.
- Grad-CAM shows roughly where the evidence was, on a coarse 10 by 10 grid. It does not explain why.
- Seeds are fixed, but a GPU can still give slightly different weights on each run.
