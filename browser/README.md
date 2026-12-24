# Browser versions

Builds PlaceShare, Knee X-ray and Chest X-ray so that they run in a web page, with no server behind them.

Try them: [PlaceShare](https://hinduja-kanakala.netlify.app/placeshare/), [Knee X-ray](https://hinduja-kanakala.netlify.app/knee-xray/), [Chest X-ray](https://hinduja-kanakala.netlify.app/chest-xray/).

## How it works

The apps' own pages and scripts are copied unchanged. One extra script sends their `api/` requests to a web worker, which plays the server.

- **PlaceShare** runs its real PHP files and SQLite database on PHP compiled to WebAssembly. The database is kept in the visitor's browser, so each person has their own copy.
- **The X-ray apps** run the same trained networks, converted to ONNX. The Python steps around them (reading, resizing and checking a picture) are written again in JavaScript, in `src/pictures.js`.

The big weights are stored as 8 bit numbers to halve the download. `export_xray.py` compares 120 drawings per app with the PyTorch version. It stops if any answer changes, or if a chance or heatmap value moves by 0.05 or more.

## Build it

You need Node 20.11 or newer and Python 3.12.

```sh
cd browser
npm ci
pip install -r requirements.txt
python export_xray.py
npm run build
python3 -m http.server 8000 -d out/site
```

Open http://127.0.0.1:8000/placeshare/, `/knee-xray/` or `/chest-xray/`.

## Limits

- The first visit downloads about 8 MB for PlaceShare, 15 MB for the knee app and 5 MB for the chest app. Browsers keep it for later visits.
- PlaceShare visitors cannot see each other's bookings. Two people racing for one desk is covered by its own tests, on a real server setup.
- "Draw a new one" picks from 120 ready drawings. The Python apps draw them on request.
- PHP comes from [WordPress Playground](https://github.com/WordPress/wordpress-playground) (GPL 2.0 or later) and the network runtime is [ONNX Runtime](https://github.com/microsoft/onnxruntime) (MIT). Both are downloaded by npm and are not part of this repository.
